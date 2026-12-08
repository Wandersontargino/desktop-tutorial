// Conferência de tarifas oficiais ANEEL — comparação pura, sem efeito
// colateral. Reutiliza ordinaryResidentialTariffs (lib/official-energy-tariff.ts)
// para filtrar a tarifa residencial convencional integral (B1) do conjunto
// "Tarifas de aplicação das distribuidoras de energia elétrica" (Dados
// Abertos ANEEL). Este módulo NUNCA altera parâmetros: ele só compara e
// reporta divergência para conferência humana (KB 30).
import {ordinaryResidentialTariffs,type EnergyTariffRow} from './official-energy-tariff.ts';

export const ANEEL_TARIFF_DATASET='tarifas-distribuidoras-energia-eletrica';
export const ANEEL_TARIFF_SOURCE='https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica';
// Recurso CSV do conjunto (descoberto via CKAN package_show em 2026-12-08;
// o job resolve a URL pelo CKAN a cada execução e usa esta como reserva).
export const ANEEL_TARIFF_CSV_URL='https://dadosabertos.aneel.gov.br/dataset/5a583f3e-1646-4f67-bf0f-69db4203e89e/resource/fcf2906c-7c32-4b9b-a637-054e7a5234f4/download/tarifas-homologadas-distribuidoras-energia-eletrica.csv';

// Parâmetros vigentes adotados pela plataforma (R$/kWh, sem tributos).
// Fonte: KB 26 (~/workspace/coopsun-kb/26-parametros-finais-2026-12-08.md) —
// REH 3.608/2026, B1 residencial convencional Equatorial Pará: TE 0,28892 +
// TUSD 0,75430 = 1,04322, vigente 18/09/2026–06/08/2027. Esta constante
// ESPELHA a KB; ela só muda com conferência humana e nova rodada de
// parâmetros — nunca por automação.
export const CURRENT_TARIFFS={
 agent:'Equatorial Pará',
 te:0.28892,
 tusd:0.75430,
 total:1.04322,
 vigenciaInicio:'2026-09-18',
 vigenciaFim:'2027-08-06',
 fonte:'REH 3.608/2026 (ANEEL, dados abertos) — KB 26',
} as const;
export type CurrentTariffs=typeof CURRENT_TARIFFS;

// Divergência só quando a diferença passa de 0,00001 R$/kWh (o CSV publica
// R$/MWh com 2 casas; 0,01 R$/MWh = 0,00001 R$/kWh, ou seja, 1 centavo por
// MWh não conta como divergência).
export const TARIFF_TOLERANCE=0.00001;

export type FetchedTariff={te:number;tusd:number;total:number;vigenciaInicio:string;vigenciaFim:string;ambiguous:boolean};
export type TariffDifference={campo:string;vigente:string;encontrado:string;vigencia:string};
export type TariffComparison={divergente:boolean;detalhes:TariffDifference[]};

const rate=(v:string)=>Number(String(v).replace(',','.'));

// Extrai a tarifa vigente (TE/TUSD em R$/kWh) das linhas já filtradas do CSV.
// O CSV publica VlrTE/VlrTUSD em R$/MWh (DscUnidadeTerciaria='MWh', exigido
// pelo filtro); aqui convertemos para R$/kWh. Se houver mais de um par
// TE/TUSD distinto na vigência mais recente, marca ambiguous (a comparação
// trata como divergência para conferência humana).
export function extractTariff(rows:EnergyTariffRow[],agent:string,at:string):FetchedTariff|null{
 const selected=ordinaryResidentialTariffs(rows,agent,at);
 if(!selected.length)return null;
 const latest=selected.filter(r=>r.DatInicioVigencia===selected[0].DatInicioVigencia);
 const pairs=new Set(latest.map(r=>`${rate(r.VlrTE)}|${rate(r.VlrTUSD)}`));
 const first=latest[0],te=rate(first.VlrTE)/1000,tusd=rate(first.VlrTUSD)/1000;
 return {te,tusd,total:te+tusd,vigenciaInicio:first.DatInicioVigencia,vigenciaFim:first.DatFimVigencia,ambiguous:pairs.size>1};
}

const fmt=(v:number)=>v.toFixed(5).replace('.',',');

// Comparação pura: vigentes (KB 26) × encontrados no CSV oficial.
// Divergente quando: nenhuma linha vigente; ambiguidade de linhas; TE ou
// TUSD fora da tolerância; ou a vigência encontrada difere da vigente (nova
// REH merece conferência humana mesmo com valores iguais).
export function compareTariffs(current:CurrentTariffs,fetched:FetchedTariff|null):TariffComparison{
 const detalhes:TariffDifference[]=[];
 const vigenciaAtual=`${current.vigenciaInicio} a ${current.vigenciaFim}`;
 if(!fetched){
  detalhes.push({campo:'linha vigente',vigente:`TE ${fmt(current.te)} + TUSD ${fmt(current.tusd)}`,encontrado:'nenhuma linha B1 residencial convencional vigente encontrada',vigencia:vigenciaAtual});
  return {divergente:true,detalhes};
 }
 const vigenciaEncontrada=`${fetched.vigenciaInicio} a ${fetched.vigenciaFim}`;
 if(fetched.ambiguous)detalhes.push({campo:'linhas na mesma vigência',vigente:'um único par TE/TUSD',encontrado:'mais de um par TE/TUSD distinto na vigência mais recente',vigencia:vigenciaEncontrada});
 if(Math.abs(fetched.te-current.te)>TARIFF_TOLERANCE+1e-9)detalhes.push({campo:'TE',vigente:fmt(current.te),encontrado:fmt(fetched.te),vigencia:vigenciaEncontrada});
 if(Math.abs(fetched.tusd-current.tusd)>TARIFF_TOLERANCE+1e-9)detalhes.push({campo:'TUSD',vigente:fmt(current.tusd),encontrado:fmt(fetched.tusd),vigencia:vigenciaEncontrada});
 if(fetched.vigenciaInicio!==current.vigenciaInicio||fetched.vigenciaFim!==current.vigenciaFim)detalhes.push({campo:'vigência',vigente:vigenciaAtual,encontrado:vigenciaEncontrada,vigencia:vigenciaEncontrada});
 return {divergente:detalhes.length>0,detalhes};
}

// --- Leitura de CSV (usada pelo job mensal em stream e pelos testes) ---
// O CSV da ANEEL usa ';' como separador e aspas duplas opcionais. O parser
// é mínimo e tolerante: detecta o separador pelo cabeçalho e respeita
// campos entre aspas (inclui separador dentro das aspas).
export function detectDelimiter(headerLine:string):string{
 return headerLine.includes(';')?';':',';
}
export function parseCsvLine(line:string,delimiter:string):string[]{
 const fields:string[]=[];let current='',quoted=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(quoted){
   if(ch==='"'&&line[i+1]==='"'){current+='"';i++;}
   else if(ch==='"')quoted=false;
   else current+=ch;
  }else if(ch==='"'&&current==='')quoted=true;
  else if(ch===delimiter){fields.push(current);current='';}
  else current+=ch;
 }
 fields.push(current);
 return fields.map(f=>f.trim());
}
export function csvRow(header:string[],fields:string[]):EnergyTariffRow{
 const row:EnergyTariffRow={};
 header.forEach((name,i)=>{row[name]=fields[i]??'';});
 return row;
}
export function parseCsvText(text:string):EnergyTariffRow[]{
 const lines=text.split(/\r?\n/).filter(l=>l.trim()!=='');
 if(!lines.length)return [];
 const delimiter=detectDelimiter(lines[0]),header=parseCsvLine(lines[0],delimiter).map(h=>h.replace(/^﻿/,''));
 return lines.slice(1).map(l=>csvRow(header,parseCsvLine(l,delimiter)));
}
