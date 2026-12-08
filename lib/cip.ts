// Motor da CIP/COSIP (iluminação pública) por município do Pará.
// CIP = alíquota(município, classe, faixa de consumo) × B4a vigente.
// Fontes: KB 25 (levantamento municipal 2026-12-08), KB 24 (Ananindeua) e
// KB 26 (parâmetros finais). A B4a é a tarifa de iluminação pública da
// REH ANEEL vigente; atualizar a cada REH anual (agosto/setembro).
export const CIP_B4A=573.77;
export const CIP_B4A_SOURCE='B4a R$ 573,77/MWh — REH ANEEL 3.608/2026 (TUSD 414,86 + TE 158,91), vigente até 06/08/2027';
export type CipClass='residencial'|'comercial'|'industrial'|'at'|'rural';
export type CipStatus='legal'|'legal-ressalva'|'provisorio'|'estimativa'|'fatura'|'manual';
export type CipPostRule='retirado'|'consumo-total'|'mesma-faixa';
export type CipConfig={municipality:string;cipClass:CipClass;mode:'auto'|'manual';billCip?:number|null;source:string;declaredDefault?:boolean};
export type CipBandResult={value:number;rate:number|null;bandLabel:string;bandKwh:number;status:CipStatus;note:string};
export type CipResult={before:CipBandResult;after:CipBandResult;municipality:string;cipClass:CipClass;postRule:CipPostRule;status:CipStatus;source:string};

type Band=[number,number|null]; // [teto da faixa em kWh (Infinity = acima), alíquota % ou null = sem dado na fonte]
type MunicipalityTable={name:string;status:'legal'|'legal-ressalva'|'provisorio';postRule:CipPostRule;source:string;classes:Partial<Record<CipClass,Band[]>>};

const AT_GRUPO:Band[]=[[2000,133.97],[5000,161.80],[10000,217.46],[20000,291.24],[30000,361.00],[Infinity,441.39]];

export const CIP_TABLES:Record<string,MunicipalityTable>={
 ananindeua:{name:'Ananindeua',status:'legal',postRule:'retirado',source:'LC 2.352/2009 (KB 24); faixa pós-solar pelo retirado/faturado — fatura GD2 real 10/2026',classes:{
  residencial:[[80,0],[100,1.55],[200,4.14],[300,7.46],[400,9.94],[500,12.41],[750,18.66],[1000,24.84],[Infinity,31.06]],
  comercial:[[30,1.55],[80,null],[100,4.80],[200,12.41],[300,18.41],[400,24.84],[500,31.06],[750,46.60],[1000,62.14],[Infinity,93.19]],
  industrial:[[30,24.84],[80,null],[100,37.28],[200,49.70],[300,62.14],[400,77.66],[500,93.19],[750,108.73],[1000,124.26],[Infinity,139.80]],
  at:[[2000,36.96],[5000,129.48],[10000,217.46],[20000,291.24],[30000,361.00],[Infinity,441.39]],
 }},
 belem:{name:'Belém',status:'legal',postRule:'mesma-faixa',source:'Lei 10.113/2024 (KB 25); regra pós-solar não expressa — mesma faixa dos dois lados (conservador)',classes:{
  residencial:[[79,0],[100,1.29],[200,4.14],[300,6.22],[400,8.28],[500,10.34],[750,15.54],[1000,20.70],[Infinity,25.88]],
  comercial:[[30,1.29],[100,5.18],[200,10.34],[300,15.34],[400,20.70],[500,25.88],[750,38.83],[1000,51.76],[Infinity,77.88]],
  industrial:[[30,20.70],[100,31.07],[200,41.42],[300,51.78],[400,64.72],[500,77.88],[750,90.81],[1000,103.55],[Infinity,116.60]],
  at:AT_GRUPO,
 }},
 santarem:{name:'Santarém',status:'legal',postRule:'consumo-total',source:'LC 017/2025, art. 233-A, II (KB 25): GD/SCEE paga pelo consumo total, sem queda de faixa',classes:{
  residencial:[[80,0],[100,1.29],[200,4.14],[300,6.22],[400,8.28],[500,10.34],[750,13.54],[1000,16.70],[Infinity,20.88]],
  comercial:[[50,1.29],[100,5.18],[200,10.34],[300,15.34],[400,20.70],[500,25.88],[750,38.83],[1000,51.78],[Infinity,77.66]],
  industrial:[[50,20.70],[100,21.07],[200,41.40],[300,51.78],[400,64.72],[500,77.66],[750,90.61],[1000,103.55],[Infinity,116.50]],
  at:AT_GRUPO,
  rural:[[80,0],[150,1.29],[300,4.14],[Infinity,6.22]],
 }},
 maraba:{name:'Marabá',status:'legal-ressalva',postRule:'mesma-faixa',source:'Lei 17.814/2017 (KB 25) — ressalva: confirmar Lei 18.005/2020; regra pós-solar não expressa — mesma faixa (conservador)',classes:{
  residencial:[[50,0],[100,1.29],[200,4.14],[300,6.22],[400,8.28],[500,10.34],[750,15.54],[1000,20.70],[Infinity,25.88]],
  comercial:[[30,1.29],[100,5.18],[200,10.34],[300,15.34],[400,20.70],[500,25.88],[750,39.83],[1000,54.78],[5000,82.66],[Infinity,102.66]],
  industrial:[[30,5.18],[100,10.34],[200,15.34],[300,20.70],[400,25.88],[500,38.83],[750,51.78],[1000,77.66],[1500,90.91],[Infinity,116.50]],
  at:[[2000,133.97],[5000,161.80],[10000,217.46],[20000,291.24],[30000,361.00],[40000,441.39],[60000,661.00],[80000,941.39],[100000,1145.01],[Infinity,1382.22]],
 }},
 parauapebas:{name:'Parauapebas',status:'legal',postRule:'mesma-faixa',source:'LC 020/2019 (KB 25); regra pós-solar não expressa — mesma faixa (conservador); faixas 1.501–3.000 com subfaixas na lei, usada a alíquota inicial do intervalo',classes:{
  residencial:[[30,0.39],[50,1.08],[70,1.93],[100,2.65],[150,3.67],[200,4.21],[250,5.90],[300,7.29],[350,8.79],[400,10.18],[450,11.45],[500,12.71],[550,13.98],[600,15.17],[650,16.57],[700,17.59],[750,18.79],[800,19.72],[850,21.14],[900,22.35],[950,23.67],[1000,25.60],[1500,27.77],[3000,29.98],[Infinity,30.58]],
  comercial:[[30,3.86],[50,4.54],[70,5.39],[100,6.48],[150,7.93],[200,8.92],[250,10.37],[300,11.67],[350,12.95],[400,13.94],[450,15.38],[500,16.54],[550,17.52],[600,18.67],[650,19.97],[700,21.26],[750,22.49],[800,24.02],[850,25.51],[900,26.63],[950,28.23],[1000,29.79],[1500,32.05],[3000,33.81],[Infinity,37.95]],
  industrial:[[30,4.73],[50,4.89],[70,5.72],[100,6.54],[150,7.93],[200,8.92],[250,10.08],[300,11.07],[350,11.75],[400,12.89],[450,14.18],[500,14.90],[550,16.31],[600,17.47],[650,18.77],[700,20.18],[750,20.78],[800,22.38],[850,23.64],[900,24.53],[950,26.35],[1000,28.40],[1500,30.72],[3000,33.87],[Infinity,42.17]],
  at:[[500,22.26],[1000,26.09],[1500,29.92],[2000,33.74],[2500,37.57],[3000,41.39],[3500,45.22],[4000,49.05],[4500,52.87],[5000,54.55],[6000,58.26],[8000,61.96],[10000,65.66],[30000,98.37],[50000,118.04],[70000,201.33],[100000,234.92],[200000,307.21],[300000,373.63],[500000,675.99],[Infinity,1632.27]],
 }},
 'santa barbara':{name:'Santa Bárbara do Pará',status:'provisorio',postRule:'mesma-faixa',source:'Lei 119/2009 + Lei 176/2013 (KB 25) — simulação % × B4a, a confirmar com o município',classes:{
  residencial:[[30,0],[100,1.29],[200,4.14],[300,6.22],[400,8.28],[500,10.34],[750,15.54],[1000,20.70],[Infinity,25.88]],
  comercial:[[30,1.29],[100,5.18],[200,10.34],[300,15.34],[400,20.70],[500,25.88],[750,38.83],[1000,51.78],[Infinity,77.66]],
  industrial:[[30,4.07],[100,4.20],[200,6.00],[300,12.00],[400,20.00],[500,26.00],[750,34.00],[1000,45.00],[Infinity,55.00]],
  at:AT_GRUPO,
  rural:[[30,0],[100,1.29],[200,4.14],[300,6.22],[400,8.28],[500,10.34],[750,15.54],[1000,20.70],[Infinity,25.88]],
 }},
 'santa izabel':{name:'Santa Izabel do Pará',status:'provisorio',postRule:'mesma-faixa',source:'Lei 363/2018 (KB 25) — simulação % × B4a, base UFM a confirmar com a Fazenda municipal',classes:{
  residencial:[[30,0],[100,6.00],[200,9.00],[300,9.00],[400,9.00],[500,10.34],[750,13.12],[1000,17.48],[Infinity,21.88]],
  comercial:[[30,2.05],[100,9.00],[200,10.34],[300,15.00],[400,17.48],[500,21.85],[750,32.79],[1000,43.73],[Infinity,65.69]],
  industrial:[[30,11.35],[100,20.50],[200,24.70],[300,30.85],[400,37.35],[500,43.80],[750,55.30],[1000,64.75],[Infinity,81.47]],
  at:[[2000,90.00],[5000,110.00],[10000,130.47],[20000,171.85],[30000,216.60],[Infinity,264.83]],
  rural:[[30,0],[100,6.00],[200,9.00],[300,9.00],[400,9.00],[500,10.34],[750,13.12],[1000,17.48],[Infinity,21.88]],
 }},
};

// Proxy para municípios sem tabela localizada: molde Belém-grupo (KB 25, 5.2).
export const CIP_PROXY_CLASSES:Partial<Record<CipClass,Band[]>>={
 residencial:[[80,0],[100,1.29],[200,4.14],[300,6.22],[400,8.28],[500,10.34],[750,15.54],[1000,20.70],[Infinity,25.88]],
 comercial:[[50,1.29],[100,5.18],[200,10.34],[300,15.34],[400,20.70],[500,25.88],[750,38.83],[1000,51.78],[Infinity,77.66]],
 industrial:[[30,20.70],[100,31.07],[200,41.42],[300,51.78],[400,64.72],[500,77.88],[750,90.81],[1000,103.55],[Infinity,116.60]],
 at:AT_GRUPO,
};
export const CIP_NO_TABLE=['Marituba','Benevides','Castanhal','Barcarena','Abaetetuba','Altamira','Bragança','Tucuruí'];
export const CIP_MUNICIPALITY_OPTIONS=['Ananindeua','Belém','Santarém','Marabá','Parauapebas','Santa Bárbara do Pará','Santa Izabel do Pará',...CIP_NO_TABLE,'Outro'];

const fold=(s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const ALIASES:Record<string,string>={'santa barbara do para':'santa barbara','santa barbara':'santa barbara','santa izabel do para':'santa izabel','santa izabel':'santa izabel','braganca (pa)':'braganca','braganca':'braganca'};
export function municipalityKey(raw?:string|null):string{
 if(!raw)return '';
 let value=fold(String(raw)).replace(/\s*[•\-–\/]\s*pa$/,'').replace(/\s*-\s*pa$/,'').trim();
 value=value.replace(/\s*\(pa\)$/,'').trim();
 return ALIASES[value]??value;
}
export function normalizeMunicipality(raw?:string|null):{name:string;key:string;declaredDefault:boolean;known:boolean}{
 const key=municipalityKey(raw);
 if(!key)return {name:'Ananindeua',key:'ananindeua',declaredDefault:true,known:true};
 const table=CIP_TABLES[key];
 if(table)return {name:table.name,key,declaredDefault:false,known:true};
 const noTable=CIP_NO_TABLE.find(n=>municipalityKey(n)===key);
 if(noTable)return {name:noTable,key,declaredDefault:false,known:true};
 const display=String(raw).trim().replace(/\s*[•\-–\/]\s*PA$/i,'').trim();
 return {name:display||'Ananindeua',key,declaredDefault:false,known:false};
}
export function cipClassFromText(raw?:string|null):CipClass|null{
 if(!raw)return null;
 const value=fold(String(raw));
 if(value==='residencial'||value==='comercial'||value==='industrial'||value==='at'||value==='rural')return value;
 if(/\b(at|alta tensao|grupo a)\b/.test(value))return 'at';
 if(value.includes('rural'))return 'rural';
 if(value.includes('industrial'))return 'industrial';
 if(value.includes('comercial')||value.includes('comercio')||value.includes('servico'))return 'comercial';
 if(value.includes('resid'))return 'residencial';
 return null;
}
export function cipConfigFor(municipalityRaw?:string|null,classRaw?:string|null,options:{billCip?:number|null;mode?:'auto'|'manual';source?:string}={}):CipConfig{
 const municipality=normalizeMunicipality(municipalityRaw);
 const cipClass=cipClassFromText(classRaw);
 const declaredDefault=municipality.declaredDefault||!cipClass;
 const table=CIP_TABLES[municipality.key];
 const source=options.source??(table?`${table.source} · ${CIP_B4A_SOURCE}`:municipality.known?`Município sem tabela de CIP localizada (KB 25): valor da fatura do cliente ou estimativa pelo molde Belém-grupo · ${CIP_B4A_SOURCE}`:`Município fora das tabelas levantadas (KB 25): valor da fatura do cliente ou estimativa pelo molde Belém-grupo · ${CIP_B4A_SOURCE}`);
 return {municipality:municipality.name,cipClass:cipClass??'residencial',mode:options.mode??'auto',billCip:options.billCip??null,source:declaredDefault?`${source} · Município/classe assumidos por ausência no cadastro (Ananindeua/residencial) — confirmar`:source,declaredDefault};
}
const roundCents=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;
function bandLabel(bands:Band[],index:number):string{
 const max=bands[index][0],prev=index?bands[index-1][0]:0;
 if(max===Infinity)return `acima de ${prev} kWh`;
 return index===0?`até ${max} kWh`:`${prev+1}–${max} kWh`;
}
export function cipBand(classes:Partial<Record<CipClass,Band[]>>,cipClass:CipClass,kwh:number,status:CipStatus,baseNote:string):CipBandResult{
 const bands=classes[cipClass]??classes.residencial;
 if(!bands)return {value:0,rate:null,bandLabel:'sem tabela',bandKwh:kwh,status:'estimativa',note:'Classe sem tabela; CIP a confirmar na fatura do cliente'};
 const classFallback=!classes[cipClass];
 const index=bands.findIndex(([max])=>kwh<=max);
 const found=index<0?bands.length-1:index;
 let rate=bands[found][1],note=baseNote,bandStatus=status;
 if(rate===null){
  const next=bands.slice(found+1).find(([,r])=>r!==null);
  rate=next?next[1]:0;bandStatus='estimativa';
  note=`${baseNote} · Faixa sem dado legível na fonte legal: usada a alíquota da faixa seguinte como estimativa declarada`;
 }
 if(classFallback)note=`${note} · Classe ${cipClass} sem tabela própria neste município: usada a tabela residencial`;
 return {value:roundCents((rate??0)/100*CIP_B4A),rate,bandLabel:bandLabel(bands,found),bandKwh:kwh,status:bandStatus,note};
}
export function cipForBand(municipalityRaw:string|null|undefined,cipClass:CipClass,kwh:number,billCip?:number|null):CipBandResult{
 const municipality=normalizeMunicipality(municipalityRaw);
 const table=CIP_TABLES[municipality.key];
 if(table)return cipBand(table.classes,cipClass,kwh,table.status,table.source);
 if(billCip!==null&&billCip!==undefined&&Number.isFinite(billCip))return {value:roundCents(Math.max(0,billCip)),rate:null,bandLabel:'valor da fatura do cliente',bandKwh:kwh,status:'fatura',note:`Município sem tabela localizada (KB 25): CIP real da fatura do cliente, mantida dos dois lados`};
 return cipBand(CIP_PROXY_CLASSES,cipClass,kwh,'estimativa','Município sem tabela localizada (KB 25): estimativa pelo molde Belém-grupo — confirmar na fatura do cliente');
}
// Resolve a CIP dos dois lados da conta. Sem configuração (propostas antigas) ou
// em modo manual, vale o valor informado em `lighting`, igual dos dois lados.
export function resolveCip(config:CipConfig|null|undefined,manualLighting:number,beforeKwh:number,retiredKwh:number,totalKwh:number):CipResult{
 if(!config||config.mode==='manual'){
  const value=roundCents(Math.max(0,manualLighting||0));
  const band:CipBandResult={value,rate:null,bandLabel:'valor informado',bandKwh:beforeKwh,status:'manual',note:'CIP informada manualmente, mantida dos dois lados da conta'};
  return {before:band,after:{...band,bandKwh:retiredKwh},municipality:config?.municipality??'',cipClass:config?.cipClass??'residencial',postRule:'mesma-faixa',status:'manual',source:config?.source??'Valor municipal informado na proposta'};
 }
 const municipality=normalizeMunicipality(config.municipality);
 const table=CIP_TABLES[municipality.key];
 const postRule: CipPostRule=table?table.postRule:'mesma-faixa';
 const before=cipForBand(config.municipality,config.cipClass,beforeKwh,config.billCip);
 const afterKwh=postRule==='retirado'?retiredKwh:postRule==='consumo-total'?totalKwh:beforeKwh;
 const after=before.status==='fatura'?{...before,bandKwh:afterKwh}:cipForBand(config.municipality,config.cipClass,afterKwh,config.billCip);
 const status:CipStatus=before.status==='estimativa'||after.status==='estimativa'?'estimativa':before.status;
 return {before,after,municipality:municipality.name,cipClass:config.cipClass,postRule,status,source:config.source};
}
export function cipStatusLabel(status:CipStatus):string{
 return {legal:'tabela legal','legal-ressalva':'tabela legal com ressalva',provisorio:'provisório — a confirmar',estimativa:'estimativa declarada',fatura:'valor da fatura do cliente',manual:'valor informado'}[status];
}
export function cipPostRuleLabel(rule:CipPostRule):string{
 return {retirado:'faixa pelo consumo retirado da rede (o solar pode baixar a faixa)','consumo-total':'faixa pelo consumo total, sem queda com solar (lei expressa)','mesma-faixa':'mesma faixa dos dois lados (regra pós-solar não expressa — conservador)'}[rule];
}
