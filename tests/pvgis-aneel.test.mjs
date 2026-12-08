import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parsePvgisResponse,fetchPvgisEstimate,getPvgisEstimate,pvgisCacheKey,isCacheFresh,municipalityCoords,resolveCoords} from '../lib/pvgis.ts';
import {CURRENT_TARIFFS,parseCsvText,extractTariff,compareTariffs} from '../lib/aneel-tariffs.ts';

// Fixture PVGIS: valores sintéticos no formato real documentado pelo JRC
// (outputs.monthly.fixed / outputs.totals.fixed) — servem para testar o
// parser, não são uma consulta real ao PVGIS.
const pvgisJson=JSON.parse(readFileSync(new URL('./fixtures/pvgis-pvcalc-exemplo.json',import.meta.url),'utf8'));
const csvText=readFileSync(new URL('./fixtures/aneel-tarifas-mini.csv',import.meta.url),'utf8');
const ANANINDEUA={lat:-1.3639,lon:-48.3743};

test('PVGIS: parser extrai geração anual, 12 meses e irradiação anual',()=>{
 const e=parsePvgisResponse(pvgisJson,ANANINDEUA,4.88);
 assert.ok(e);
 assert.equal(e.geracaoAnualKwh,6730.1);
 assert.equal(e.geracaoMensalKwh.length,12);
 assert.equal(e.geracaoMensalKwh[0],524);
 assert.equal(e.geracaoMensalKwh[7],632.4);
 assert.equal(e.irradiacaoAnualKwhM2,1830.9);
 assert.equal(e.perdaPct,14);
 assert.match(e.fonte,/PVGIS/);
});

test('PVGIS: resposta inválida ou incompleta retorna null',()=>{
 assert.equal(parsePvgisResponse(null,ANANINDEUA,4.88),null);
 assert.equal(parsePvgisResponse({},ANANINDEUA,4.88),null);
 const broken=structuredClone(pvgisJson);broken.outputs.monthly.fixed.pop();
 assert.equal(parsePvgisResponse(broken,ANANINDEUA,4.88),null);
 const nan=structuredClone(pvgisJson);nan.outputs.totals.fixed.E_y='x';
 assert.equal(parsePvgisResponse(nan,ANANINDEUA,4.88),null);
});

test('PVGIS: cliente com fetch mockado monta a URL do PVcalc e devolve a estimativa',async()=>{
 let seenUrl='';
 const fetchImpl=async url=>{seenUrl=url;return {ok:true,json:async()=>pvgisJson};};
 const e=await fetchPvgisEstimate(ANANINDEUA,4.88,{fetchImpl});
 assert.ok(e);
 assert.equal(e.geracaoAnualKwh,6730.1);
 const url=new URL(seenUrl);
 assert.equal(url.origin+url.pathname,'https://re.jrc.ec.europa.eu/api/v5_2/PVcalc');
 assert.equal(url.searchParams.get('lat'),'-1.3639');
 assert.equal(url.searchParams.get('lon'),'-48.3743');
 assert.equal(url.searchParams.get('peakpower'),'4.88');
 assert.equal(url.searchParams.get('loss'),'14');
 assert.equal(url.searchParams.get('outputformat'),'json');
});

test('PVGIS: fetch falhando, HTTP de erro ou kwp inválido retorna null (fallback silencioso)',async()=>{
 assert.equal(await fetchPvgisEstimate(ANANINDEUA,4.88,{fetchImpl:async()=>{throw new Error('rede');}}),null);
 assert.equal(await fetchPvgisEstimate(ANANINDEUA,4.88,{fetchImpl:async()=>({ok:false,json:async()=>({})})}),null);
 assert.equal(await fetchPvgisEstimate(ANANINDEUA,0,{fetchImpl:async()=>({ok:true,json:async()=>pvgisJson})}),null);
});

test('PVGIS: coordenadas dos municípios atendidos e recusa de município fora do mapa',()=>{
 assert.deepEqual(municipalityCoords('Ananindeua'),ANANINDEUA);
 assert.deepEqual(municipalityCoords('belém'),{lat:-1.4554,lon:-48.4898});
 assert.deepEqual(municipalityCoords('Santa Izabel do Pará'),{lat:-1.2969,lon:-48.1606});
 assert.equal(municipalityCoords('Santarém'),null);
 assert.deepEqual(resolveCoords({municipio:'Santarém',lat:-2.44,lon:-54.7}),{lat:-2.44,lon:-54.7});
 assert.equal(resolveCoords({municipio:'Santarém'}),null);
 assert.equal(resolveCoords({lat:999,lon:0}),null);
});

test('PVGIS: chave de cache arredonda lat/lon e potência a 2 casas; TTL de 180 dias',()=>{
 assert.equal(pvgisCacheKey(-1.3639,-48.3743,4.88),'-1.36|-48.37|4.88');
 assert.equal(pvgisCacheKey(-1.36,-48.37,4.876),'-1.36|-48.37|4.88');
 const now=new Date('2026-12-08T00:00:00Z');
 assert.equal(isCacheFresh('2026-06-15T00:00:00Z',now),true);
 assert.equal(isCacheFresh('2026-06-01T00:00:00Z',now),false);
 assert.equal(isCacheFresh('lixo',now),false);
});

// DB fake em memória no padrão ImportDB (prepare/bind/first/all), cobrindo
// só as duas consultas do cache PVGIS.
function fakeDb(){
 const store=new Map();
 return {
  store,
  prepare(sql){
   let bound=[];
   const stmt={
    bind(...values){bound=values;return stmt;},
    async first(){return store.get(bound[0])??null;},
    async all(){
     if(sql.startsWith('INSERT INTO pvgis_cache'))store.set(bound[0],{payload:bound[4],fetched_at:bound[5]});
     return {results:[]};
    },
   };
   return stmt;
  },
  async batch(){return [];},
 };
}

test('PVGIS: cache em D1 — segunda chamada não refaz fetch; após o TTL, re-busca',async()=>{
 const db=fakeDb();
 let calls=0;
 const fetchImpl=async()=>{calls++;return {ok:true,json:async()=>pvgisJson};};
 const t0=new Date('2026-12-08T00:00:00Z');
 const first=await getPvgisEstimate(db,ANANINDEUA,4.88,{fetchImpl,now:t0});
 assert.equal(first.cache,false);
 assert.equal(calls,1);
 const second=await getPvgisEstimate(db,ANANINDEUA,4.88,{fetchImpl,now:new Date('2027-03-01T00:00:00Z')});
 assert.equal(second.cache,true);
 assert.equal(second.estimate.geracaoAnualKwh,6730.1);
 assert.equal(calls,1);
 const third=await getPvgisEstimate(db,ANANINDEUA,4.88,{fetchImpl,now:new Date('2027-07-01T00:00:00Z')});
 assert.equal(third.cache,false);
 assert.equal(calls,2);
});

test('PVGIS: sem DB ou com DB falhando, a consulta direta continua funcionando',async()=>{
 const fetchImpl=async()=>({ok:true,json:async()=>pvgisJson});
 const noDb=await getPvgisEstimate(null,ANANINDEUA,4.88,{fetchImpl});
 assert.equal(noDb.cache,false);
 const brokenDb={prepare(){throw new Error('sem tabela');},async batch(){return [];}};
 const withBroken=await getPvgisEstimate(brokenDb,ANANINDEUA,4.88,{fetchImpl});
 assert.equal(withBroken.estimate.geracaoAnualKwh,6730.1);
});

test('ANEEL: fixture CSV no formato real extrai TE/TUSD da KB 26 e a comparação confirma igualdade',()=>{
 const rows=parseCsvText(csvText);
 assert.equal(rows.length,5);
 const fetched=extractTariff(rows,'Equatorial Pará','2026-12-08');
 assert.ok(fetched);
 assert.equal(fetched.te,0.28892);
 assert.equal(fetched.tusd,0.7543);
 assert.equal(fetched.vigenciaInicio,'2026-09-18');
 assert.equal(fetched.vigenciaFim,'2027-08-06');
 const comparison=compareTariffs(CURRENT_TARIFFS,fetched);
 assert.equal(comparison.divergente,false);
 assert.deepEqual(comparison.detalhes,[]);
});

test('ANEEL: TE alterado artificialmente é detectado como divergência',()=>{
 const rows=parseCsvText(csvText.replace('288,92;754,30','310,00;754,30'));
 const fetched=extractTariff(rows,'Equatorial Pará','2026-12-08');
 const comparison=compareTariffs(CURRENT_TARIFFS,fetched);
 assert.equal(comparison.divergente,true);
 assert.equal(comparison.detalhes.length,1);
 assert.equal(comparison.detalhes[0].campo,'TE');
 assert.equal(comparison.detalhes[0].vigente,'0,28892');
 assert.equal(comparison.detalhes[0].encontrado,'0,31000');
});

test('ANEEL: nova vigência com os mesmos valores também alerta (nova REH merece conferência)',()=>{
 const rows=parseCsvText(csvText.replaceAll('2026-09-18;2027-08-06','2027-08-07;2028-08-06'));
 const fetched=extractTariff(rows,'Equatorial Pará','2027-09-01');
 const comparison=compareTariffs(CURRENT_TARIFFS,fetched);
 assert.equal(comparison.divergente,true);
 assert.ok(comparison.detalhes.some(d=>d.campo==='vigência'));
});

test('ANEEL: sem linha vigente, divergência é reportada (nunca silêncio)',()=>{
 const fetched=extractTariff(parseCsvText(csvText),'Equatorial Pará','2030-01-01');
 assert.equal(fetched,null);
 const comparison=compareTariffs(CURRENT_TARIFFS,fetched);
 assert.equal(comparison.divergente,true);
 assert.equal(comparison.detalhes[0].campo,'linha vigente');
});

test('ANEEL: diferença dentro da tolerância (1 centavo por MWh) não diverge',()=>{
 const fetched={te:CURRENT_TARIFFS.te+0.00001,tusd:CURRENT_TARIFFS.tusd-0.00001,total:CURRENT_TARIFFS.total,vigenciaInicio:CURRENT_TARIFFS.vigenciaInicio,vigenciaFim:CURRENT_TARIFFS.vigenciaFim,ambiguous:false};
 assert.equal(compareTariffs(CURRENT_TARIFFS,fetched).divergente,false);
});
