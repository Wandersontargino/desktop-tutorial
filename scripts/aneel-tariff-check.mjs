#!/usr/bin/env node
// Job mensal de conferência de tarifas ANEEL (Integração 3 — KB 30).
//
// Baixa o CSV do conjunto "Tarifas de aplicação das distribuidoras de
// energia elétrica" (Dados Abertos ANEEL), filtra a tarifa B1 residencial
// convencional vigente da Equatorial Pará via ordinaryResidentialTariffs e
// compara com os parâmetros vigentes da KB 26 (lib/aneel-tariffs.ts).
//
// - Igual: imprime "OK ..." com os valores. Saída 0.
// - Divergente: escreve o relatório em
//   ~/workspace/coopsun-kb/alertas/aneel-divergencia-AAAA-MM-DD.md,
//   imprime "ALERTA ..." e sai com código 1.
// - Download/leitura falhou: imprime o erro e sai com código 2, sem
//   relatório (nunca gera alerta falso por falha de rede).
//
// NUNCA altera parâmetros: divergência é para conferência humana.
//
// O CSV completo tem centenas de MB (o XML irmão passa de 195 MB; o CSV é
// da mesma ordem). Por isso o download é em stream, linha a linha: só as
// linhas candidatas da distribuidora viram objetos em memória; o arquivo
// inteiro nunca é carregado.
//
// Uso: node --experimental-strip-types scripts/aneel-tariff-check.mjs
// Opções: --at=AAAA-MM-DD (data de vigência; padrão: hoje)
//         --csv-file=caminho (lê um CSV local em vez de baixar; testes)
// Ambiente: ANEEL_TARIFF_CSV_URL (força a URL do CSV),
//           COOPSUN_KB_ALERTS_DIR (pasta dos relatórios).
import {createReadStream} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CURRENT_TARIFFS,ANEEL_TARIFF_DATASET,ANEEL_TARIFF_CSV_URL,ANEEL_TARIFF_SOURCE,extractTariff,compareTariffs,detectDelimiter,parseCsvLine,csvRow} from '../lib/aneel-tariffs.ts';
import {officialAgent} from '../lib/official-fio-b.ts';

const args=Object.fromEntries(process.argv.slice(2).map(a=>{const [k,v]=a.replace(/^--/,'').split('=');return [k,v??'1'];}));
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza'}).format(new Date());
const at=args.at||today;
if(!/^20\d{2}-\d{2}-\d{2}$/.test(at)){console.error(`ERRO: data inválida: ${at}`);process.exit(2);}
const repoRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const alertsDir=process.env.COOPSUN_KB_ALERTS_DIR||resolve(repoRoot,'../../coopsun-kb/alertas');

async function resolveCsvUrl(){
 if(process.env.ANEEL_TARIFF_CSV_URL)return process.env.ANEEL_TARIFF_CSV_URL;
 try{
  const meta=await fetch(`https://dadosabertos.aneel.gov.br/api/3/action/package_show?id=${ANEEL_TARIFF_DATASET}`,{signal:AbortSignal.timeout(20000)});
  if(meta.ok){
   const data=await meta.json();
   const resource=data?.result?.resources?.find(r=>String(r.format).toUpperCase()==='CSV');
   if(resource?.url)return resource.url;
  }
 }catch{/* cai para a URL conhecida */}
 return ANEEL_TARIFF_CSV_URL;
}

// Stream linha a linha (sem carregar o arquivo em memória). Aceita um
// ReadableStream web (fetch) ou um stream do Node (--csv-file).
async function collectRows(chunks){
 const decoder=new TextDecoder('utf-8');
 let buffer='',header=null,delimiter=';';
 const rows=[],wanted=officialAgent(CURRENT_TARIFFS.agent);
 const handleLine=line=>{
  if(!line.trim())return;
  if(!header){delimiter=detectDelimiter(line);header=parseCsvLine(line.replace(/^﻿/,''),delimiter);return;}
  // Pré-filtro barato: só linhas da distribuidora viram objeto.
  if(!line.toUpperCase().includes('EQUATORIAL'))return;
  const row=csvRow(header,parseCsvLine(line,delimiter));
  if(officialAgent(row.SigAgente||'')===wanted)rows.push(row);
 };
 for await(const chunk of chunks){
  buffer+=typeof chunk==='string'?chunk:decoder.decode(chunk,{stream:true});
  let idx;
  while((idx=buffer.indexOf('\n'))>=0){handleLine(buffer.slice(0,idx).replace(/\r$/,''));buffer=buffer.slice(idx+1);}
 }
 buffer+=decoder.decode();
 if(buffer.trim())handleLine(buffer.replace(/\r$/,''));
 if(!header)throw new Error('CSV sem cabeçalho (download vazio ou formato inesperado).');
 return rows;
}

function reportMarkdown(comparison,fetched,csvUrl){
 const lines=[
  `# Alerta ANEEL — divergência de tarifa (${at})`,
  '',
  `Conferência automática do job mensal (Integração 3, KB 30). **Nenhum parâmetro foi alterado.** A mudança, se confirmada, exige conferência humana e nova rodada de parâmetros (KB 26).`,
  '',
  `- Distribuidora: ${CURRENT_TARIFFS.agent} (B1 residencial convencional, sem tributos)`,
  `- Parâmetros vigentes adotados: TE R$ ${CURRENT_TARIFFS.te.toFixed(5).replace('.',',')} + TUSD R$ ${CURRENT_TARIFFS.tusd.toFixed(5).replace('.',',')} = R$ ${CURRENT_TARIFFS.total.toFixed(5).replace('.',',')}/kWh (${CURRENT_TARIFFS.fonte}; vigência ${CURRENT_TARIFFS.vigenciaInicio} a ${CURRENT_TARIFFS.vigenciaFim})`,
  fetched?`- Encontrado no CSV oficial: TE R$ ${fetched.te.toFixed(5).replace('.',',')} + TUSD R$ ${fetched.tusd.toFixed(5).replace('.',',')} = R$ ${fetched.total.toFixed(5).replace('.',',')}/kWh (vigência ${fetched.vigenciaInicio} a ${fetched.vigenciaFim})`:'- Encontrado no CSV oficial: nenhuma linha vigente',
  `- Fonte: ${ANEEL_TARIFF_SOURCE}`,
  `- CSV consultado: ${csvUrl}`,
  `- Data de vigência conferida: ${at}`,
  '',
  '## Divergências',
  '',
  '| Campo | Vigente adotado | Encontrado | Vigência encontrada |',
  '|---|---|---|---|',
  ...comparison.detalhes.map(d=>`| ${d.campo} | ${d.vigente} | ${d.encontrado} | ${d.vigencia} |`),
  '',
  '## Próxima ação (humana)',
  '',
  '1. Conferir a REH nova no Diário Oficial / tabela da distribuidora.',
  '2. Se confirmada: nova rodada de parâmetros (KB 26 → nova versão), recálculo do gross-up com fatura pós-REH, atualização de plataforma, simulador e conteúdos.',
  '3. Se for erro da base aberta: registrar aqui e aguardar a próxima conferência.',
  '',
 ];
 return lines.join('\n');
}

async function main(){
 let rows,csvUrl='(arquivo local)';
 if(args['csv-file']){
  rows=await collectRows(createReadStream(args['csv-file']));
 }else{
  csvUrl=await resolveCsvUrl();
  const response=await fetch(csvUrl,{signal:AbortSignal.timeout(120000)});
  if(!response.ok||!response.body)throw new Error(`download do CSV falhou (HTTP ${response.status}).`);
  rows=await collectRows(response.body);
 }
 const fetched=extractTariff(rows,CURRENT_TARIFFS.agent,at);
 const comparison=compareTariffs(CURRENT_TARIFFS,fetched);
 if(!comparison.divergente){
  console.log(`OK tarifa ANEEL confere com a KB 26 em ${at}: TE R$ ${fetched.te.toFixed(5).replace('.',',')} + TUSD R$ ${fetched.tusd.toFixed(5).replace('.',',')} = R$ ${fetched.total.toFixed(5).replace('.',',')}/kWh sem tributos (vigência ${fetched.vigenciaInicio} a ${fetched.vigenciaFim}). Nenhum parâmetro alterado.`);
  return 0;
 }
 await mkdir(alertsDir,{recursive:true});
 const reportPath=resolve(alertsDir,`aneel-divergencia-${at}.md`);
 await writeFile(reportPath,reportMarkdown(comparison,fetched,csvUrl),'utf8');
 console.log(`ALERTA divergência de tarifa ANEEL em ${at}: ${comparison.detalhes.map(d=>`${d.campo} vigente ${d.vigente} × encontrado ${d.encontrado}`).join('; ')}. Relatório: ${reportPath}. Nenhum parâmetro foi alterado.`);
 return 1;
}

main().then(code=>process.exit(code)).catch(error=>{
 console.error(`ERRO na conferência ANEEL: ${error?.message||error}. Nenhum relatório gerado e nenhum parâmetro alterado.`);
 process.exit(2);
});
