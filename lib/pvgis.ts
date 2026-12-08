// Estimativa complementar de geração pela localização — PVGIS (Comissão
// Europeia / Joint Research Centre), API pública sem chave.
// Endpoint: PVcalc (https://re.jrc.ec.europa.eu/api/v5_2/PVcalc), sistema
// conectado à rede, montagem fixa. Documentação:
// https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/pvgis-5-tools/grid-connected-pv_en
//
// Regras desta integração (KB 30):
// - PVGIS é COMPLEMENTO exibido ao lado da simulação; NUNCA substitui o motor
//   de lib/solar.ts nem altera HSP/PR adotados no projeto.
// - Qualquer falha (rede, timeout, resposta inválida, município sem
//   coordenadas) retorna null e a simulação atual segue intacta.
// - Perdas do sistema (loss) = 14%, padrão do PVGIS para sistema fixo
//   conectado à rede (valor de referência do JRC; cobre cabos, inversor,
//   sujeira e demais perdas agregadas). Documentado, não medido no local.
// - Cache em D1 por 180 dias: a irradiação climatológica de longo prazo não
//   muda em meses; só re-busca após o TTL.
import type {ImportDB} from './bill-import-server.ts';

export const PVGIS_SOURCE='PVGIS — Comissão Europeia (Joint Research Centre)';
export const PVGIS_API='https://re.jrc.ec.europa.eu/api/v5_2/PVcalc';
export const PVGIS_DEFAULT_LOSS=14;
export const PVGIS_TIMEOUT_MS=8000;
export const PVGIS_CACHE_TTL_DAYS=180;

export type PvgisCoords={lat:number;lon:number};
export type PvgisEstimate={
 geracaoAnualKwh:number;
 geracaoMensalKwh:number[]; // 12 valores, jan..dez (E_m)
 irradiacaoAnualKwhM2:number; // H(i)_y, no plano dos módulos
 irradiacaoMensalKwhM2:number[]; // 12 valores (H(i)_m)
 kwp:number;
 lat:number;
 lon:number;
 perdaPct:number;
 fonte:string;
};
export type PvgisResult={estimate:PvgisEstimate;cache:boolean};

// Coordenadas das sedes municipais (valores públicos de referência geográfica
// municipal; conferidos em 2026-12-08 contra a tabela de cidades do INPE/CPTEC
// e páginas municipais de distância que reproduzem as coordenadas de sede:
// Ananindeua -1.3639/-48.3743, Belém -1.4554/-48.4898, Marituba
// -1.3600/-48.3421, Santa Bárbara do Pará -1.1922/-48.2380, Santa Izabel do
// Pará -1.2969/-48.1606). A grade do PVGIS tem resolução de ~5 km (SARAH3),
// portanto a coordenada da sede representa o município para fins de
// estimativa climatológica. Município fora deste mapa e sem lat/lon
// explícitos → null (nunca inventar coordenada).
export const MUNICIPALITY_COORDS:Record<string,{name:string;lat:number;lon:number}>={
 'ananindeua':{name:'Ananindeua',lat:-1.3639,lon:-48.3743},
 'belem':{name:'Belém',lat:-1.4554,lon:-48.4898},
 'marituba':{name:'Marituba',lat:-1.36,lon:-48.3421},
 'santa barbara do para':{name:'Santa Bárbara do Pará',lat:-1.1922,lon:-48.238},
 'santa izabel do para':{name:'Santa Izabel do Pará',lat:-1.2969,lon:-48.1606},
};
const normKey=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');

export function municipalityCoords(municipio?:string|null):PvgisCoords|null{
 if(!municipio)return null;
 const hit=MUNICIPALITY_COORDS[normKey(municipio)];
 return hit?{lat:hit.lat,lon:hit.lon}:null;
}
export function resolveCoords(input:{municipio?:string|null;lat?:number|null;lon?:number|null}):PvgisCoords|null{
 const {lat,lon}=input;
 if(typeof lat==='number'&&typeof lon==='number'&&Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180)return {lat,lon};
 return municipalityCoords(input.municipio);
}

// Chave de cache: lat/lon arredondados a 2 casas (~1 km; abaixo da resolução
// da grade PVGIS) + potência arredondada a 2 casas.
export function pvgisCacheKey(lat:number,lon:number,kwp:number):string{
 return `${lat.toFixed(2)}|${lon.toFixed(2)}|${kwp.toFixed(2)}`;
}
export function isCacheFresh(fetchedAt:string,now:Date=new Date()):boolean{
 const t=Date.parse(fetchedAt);
 if(!Number.isFinite(t))return false;
 return now.getTime()-t<PVGIS_CACHE_TTL_DAYS*24*60*60*1000;
}

const round2=(v:number)=>Math.round(v*100)/100;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);

// Parser puro da resposta JSON do PVcalc (outputs.monthly.fixed[] com
// month/E_m/H(i)_m e outputs.totals.fixed com E_y/H(i)_y). Retorna null para
// qualquer formato inesperado — nunca lança.
export function parsePvgisResponse(data:unknown,coords:PvgisCoords,kwp:number,loss:number=PVGIS_DEFAULT_LOSS):PvgisEstimate|null{
 try{
  const outputs=(data as {outputs?:unknown})?.outputs as {monthly?:{fixed?:unknown};totals?:{fixed?:unknown}}|undefined;
  const monthly=outputs?.monthly?.fixed,totals=outputs?.totals?.fixed as Record<string,unknown>|undefined;
  if(!Array.isArray(monthly)||monthly.length!==12||!totals)return null;
  const byMonth=new Map<number,{e:number;h:number}>();
  for(const row of monthly){
   const r=row as Record<string,unknown>;
   if(!finite(r.month)||!finite(r.E_m)||!finite(r['H(i)_m']))return null;
   byMonth.set(r.month,{e:r.E_m,h:r['H(i)_m']});
  }
  if(byMonth.size!==12)return null;
  const geracaoMensalKwh:number[]=[],irradiacaoMensalKwhM2:number[]=[];
  for(let m=1;m<=12;m++){const v=byMonth.get(m);if(!v||v.e<0||v.h<0)return null;geracaoMensalKwh.push(round2(v.e));irradiacaoMensalKwhM2.push(round2(v.h));}
  const eY=totals.E_y,hY=totals['H(i)_y'];
  if(!finite(eY)||!finite(hY)||eY<=0||hY<=0)return null;
  return {geracaoAnualKwh:round2(eY),geracaoMensalKwh,irradiacaoAnualKwhM2:round2(hY),irradiacaoMensalKwhM2,kwp:round2(kwp),lat:coords.lat,lon:coords.lon,perdaPct:loss,fonte:PVGIS_SOURCE};
 }catch{return null;}
}

type FetchImpl=(url:string,init?:{signal?:AbortSignal})=>Promise<{ok:boolean;json():Promise<unknown>}>;

// Chamada direta ao PVcalc. Qualquer falha → null (fallback silencioso).
export async function fetchPvgisEstimate(coords:PvgisCoords,kwp:number,options:{fetchImpl?:FetchImpl;loss?:number;timeoutMs?:number}={}):Promise<PvgisEstimate|null>{
 if(!(kwp>0)||!Number.isFinite(kwp))return null;
 const loss=options.loss??PVGIS_DEFAULT_LOSS;
 const url=new URL(PVGIS_API);
 url.searchParams.set('lat',String(coords.lat));
 url.searchParams.set('lon',String(coords.lon));
 url.searchParams.set('peakpower',String(kwp));
 url.searchParams.set('loss',String(loss));
 url.searchParams.set('outputformat','json');
 try{
  const doFetch=options.fetchImpl??(fetch as unknown as FetchImpl);
  const response=await doFetch(url.toString(),{signal:AbortSignal.timeout(options.timeoutMs??PVGIS_TIMEOUT_MS)});
  if(!response.ok)return null;
  return parsePvgisResponse(await response.json(),coords,kwp,loss);
 }catch{return null;}
}

type CacheRow={payload:string;fetched_at:string};

// Estimativa com cache D1 (tabela pvgis_cache; DDL pendente em
// db/migrations-pending/pvgis-aneel.sql). Sem DB (ou com DB indisponível /
// tabela ainda não migrada) cai para a chamada direta — o cache nunca pode
// derrubar a consulta.
export async function getPvgisEstimate(db:ImportDB|null,coords:PvgisCoords,kwp:number,options:{fetchImpl?:FetchImpl;loss?:number;timeoutMs?:number;now?:Date}={}):Promise<PvgisResult|null>{
 const now=options.now??new Date(),key=pvgisCacheKey(coords.lat,coords.lon,kwp);
 if(db){
  try{
   const row=await db.prepare('SELECT payload,fetched_at FROM pvgis_cache WHERE cache_key=?').bind(key).first<CacheRow>();
   if(row&&isCacheFresh(row.fetched_at,now)){
    const cached=JSON.parse(row.payload) as PvgisEstimate;
    if(cached&&Array.isArray(cached.geracaoMensalKwh)&&cached.geracaoMensalKwh.length===12)return {estimate:cached,cache:true};
   }
  }catch{/* cache indisponível: segue para a API */}
 }
 const estimate=await fetchPvgisEstimate(coords,kwp,options);
 if(!estimate)return null;
 if(db){
  try{
   await db.prepare('INSERT INTO pvgis_cache (cache_key,lat,lon,peakpower,payload,fetched_at) VALUES (?,?,?,?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,fetched_at=excluded.fetched_at')
    .bind(key,coords.lat,coords.lon,round2(kwp),JSON.stringify(estimate),now.toISOString()).all();
  }catch{/* gravar cache é best-effort */}
 }
 return {estimate,cache:false};
}
