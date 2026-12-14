// Ferramenta pública "Enviar a conta de luz" — extração no navegador do
// visitante (o arquivo nunca sai do aparelho dele) e SÓ com os campos da
// lista permitida.
//
// NUNCA extrai, exibe, armazena ou registra: CPF/CNPJ, endereço, unidade
// consumidora (UC/instalação), código da conta, código de barras ou chave
// de acesso. O parser interno (lib/bill.ts) lê esses identificadores para
// a importação interna, mas a projeção abaixo os descarta: só os números
// da lista permitida chegam à tela, ao estado do componente ou à simulação.
// O arquivo e o texto lido são descartados logo após a extração.
//
// As três reconciliações (tolerâncias do pedido): (1) consumo × preço
// unitário ≈ valor do item energia (R$ 0,05); (2) soma dos itens monetários
// lidos ≈ total a pagar (R$ 0,10); (3) quando há 12 meses de histórico e o
// último período é o mês de referência, o último kWh do histórico é o
// consumo faturado. Se alguma falhar, a ferramenta NÃO prossegue com número
// duvidoso: pede uma foto mais nítida da conta inteira ou o valor mensal
// digitado.
import {parseBill,type BillReading} from './bill.ts';
import {billEvidence} from './bill-evidence.ts';

export type PublicBillExtraction={
 consumptionKwh:number;
 unitTariff:number;
 energyValue:number;
 lighting:number;
 flag:number;
 total:number;
 reference:string;
 phase:number;
 distributor:string;
 classification:string;
 history:{period:string;kwh:number}[];
 averageConsumptionKwh:number|null;
 /** Soma de TODOS os itens monetários lidos (energia + CIP + bandeira +
  * outros). Existe só para rodar a reconciliação (2); não é um campo da
  * conta a exibir como dado do cliente. */
 itemsTotal:number;
};

export type PublicBillExtractResult=
 |{ok:true;extraction:PublicBillExtraction}
 |{ok:false;reason:'solar'|'missing';detail:string};

const REFERENCE_RE=/^(\d{2})\/(\d{4})$/;

export function extractPublicBill(b:BillReading):PublicBillExtractResult{
 // Conta com compensação solar: a análise pública dimensiona sistema novo;
 // a base de consumo de quem já tem solar é outro caso (ampliação) e não
 // pode ser adivinhada a partir de uma só fatura. Não prosseguir.
 if(b.hasSolar)return {ok:false,reason:'solar',detail:'Esta conta já tem compensação solar (créditos de energia injetada). A análise gratuita dimensiona um sistema novo; para quem já tem solar, o cálculo usa a conta anterior ao sistema. Envie a conta de antes do solar, ou digite o valor mensal da época sem solar.'};
 const evidence=billEvidence(b);
 const unitTariff=b.unitTariff>0?b.unitTariff:b.tariff;
 const history=(b.history??[]).slice().sort((a,c)=>a.period<c.period?-1:1);
 const last12=history.length>=12?history.slice(-12):[];
 const averageConsumptionKwh=last12.length===12?Math.round(last12.reduce((s,h)=>s+h.kwh,0)/12*100)/100:null;
 const extraction:PublicBillExtraction={
  consumptionKwh:b.consumption,
  unitTariff,
  energyValue:evidence.energy,
  lighting:b.lighting,
  flag:evidence.flag,
  total:b.total,
  reference:b.reference,
  phase:b.phase,
  distributor:b.distributor,
  classification:b.classification,
  history,
  averageConsumptionKwh,
  itemsTotal:b.reconciledTotal,
 };
 const missing=[];
 if(!(b.consumption>0))missing.push('consumo faturado');
 if(!(b.total>0))missing.push('total a pagar');
 if(!(unitTariff>0))missing.push('preço unitário com tributos');
 if(!(evidence.energy>0))missing.push('valor do item energia');
 if(!REFERENCE_RE.test(b.reference))missing.push('mês de referência');
 if(missing.length)return {ok:false,reason:'missing',detail:`Não consegui ler com segurança: ${missing.join(', ')}. Tire uma foto mais nítida da conta inteira (sem corte e sem reflexo) ou digite o valor mensal da conta.`};
 return {ok:true,extraction};
}

export type ReconciliationCheck={
 id:'energia'|'total'|'historico';
 label:string;
 status:'ok'|'falha'|'nao-aplicavel';
 detail:string;
};

export function reconcilePublicBill(e:PublicBillExtraction):{passed:boolean;checks:ReconciliationCheck[]}{
 const checks:ReconciliationCheck[]=[];
 const expectedEnergy=Math.round(e.consumptionKwh*e.unitTariff*100)/100;
 const energyDiff=Math.abs(expectedEnergy-e.energyValue);
 checks.push({id:'energia',label:'Consumo × preço unitário = valor da energia',status:energyDiff<=0.05?'ok':'falha',detail:`${e.consumptionKwh} kWh × R$ ${e.unitTariff} = R$ ${expectedEnergy.toFixed(2)}; lido na conta: R$ ${e.energyValue.toFixed(2)}`});
 const totalDiff=Math.abs(e.total-e.itemsTotal);
 checks.push({id:'total',label:'Soma dos itens = total a pagar',status:totalDiff<=0.10?'ok':'falha',detail:`itens lidos: R$ ${e.itemsTotal.toFixed(2)}; total a pagar: R$ ${e.total.toFixed(2)}`});
 const ref=REFERENCE_RE.exec(e.reference);
 const refPeriod=ref?`${ref[2]}-${ref[1]}`:'';
 const last=e.history.length?e.history[e.history.length-1]:null;
 if(e.history.length>=12&&last&&last.period===refPeriod){
  const diff=Math.abs(last.kwh-e.consumptionKwh);
  checks.push({id:'historico',label:'Último mês do histórico = consumo faturado',status:diff<0.001?'ok':'falha',detail:`histórico ${last.period}: ${last.kwh} kWh; consumo faturado: ${e.consumptionKwh} kWh`});
 }else{
  checks.push({id:'historico',label:'Último mês do histórico = consumo faturado',status:'nao-aplicavel',detail:e.history.length<12?'Histórico de 12 meses não visível na conta — conferência dispensada.':'O último mês do histórico não é o mês de referência — conferência dispensada.'});
 }
 return {passed:checks.every(c=>c.status!=='falha'),checks};
}

/** Texto da confirmação ("confere pra mim") com os números extraídos. */
export function billConfirmationText(e:PublicBillExtraction):string{
 const avg=e.averageConsumptionKwh!==null?`, média de ${e.averageConsumptionKwh} kWh nos últimos 12 meses`:'';
 return `Confere pra mim: consumo de ${e.consumptionKwh} kWh, conta de R$ ${e.total.toFixed(2)}, referência ${e.reference}${avg}.`;
}

/** Entrada da simulação a partir dos números confirmados da conta. */
export function billToSimulationInput(e:PublicBillExtraction):{billValue:number;consumptionKwh:number}{
 return {billValue:e.total,consumptionKwh:e.consumptionKwh};
}

export {parseBill};
