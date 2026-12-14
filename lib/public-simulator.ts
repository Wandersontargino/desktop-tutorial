// Simulador público ("Análise Gratuita da sua conta").
//
// Reutiliza SOMENTE as funções puras de lib/solar.ts (leitura) e o rascunho
// de lead de lib/lead-intake.ts — o mesmo caminho que o intake do simulador
// usa para estimar o consumo a partir do valor da conta (desconta a CIP da
// faixa antes de dividir pela tarifa). Não toca em D1, não lê dados do dono
// e não mostra investimento: o público vê só conta, consumo estimado,
// sistema dimensionado, conta estimada com solar e economia estimada.
//
// A projeção pública é sempre parcial: tarifa e Fio B nunca estão
// confirmados sem a fatura, então tudo sai rotulado como estimativa.
import {calculate,DEFAULT_INPUT,money,num} from './solar.ts';
import {draftProposalFromLead,type LeadInput} from './lead-intake.ts';

export type PublicSimulationInput={
 /** Valor mensal da conta de luz, em R$. */
 billValue:number;
 /** Consumo em kWh/mês, quando o visitante sabe. Sem ele, é estimado. */
 consumptionKwh?:number;
 /** Cidade do visitante (só afina a CIP); padrão Ananindeua • PA. */
 city?:string;
};

export type PublicSimulationConversion={
 /** Tarifa de referência com tributos (R$/kWh). */
 tariff:number;
 /** Valor da energia na conta atual: consumo × tarifa (tarifa já com tributos). */
 energyValue:number;
 /** CIP da faixa do consumo (iluminação pública) na conta atual. */
 cipValue:number;
 /** Fio B médio mensal no primeiro ano com solar (R$/mês). */
 fioBMonthly:number;
};

export type PublicSimulation={
 billValue:number;
 consumptionKwh:number;
 consumptionEstimated:boolean;
 kwp:number;
 modules:number;
 monthlyGenerationKwh:number;
 billWithSolar:number;
 monthlySavings:number;
 /** Decomposição da conta atual em linguagem simples (só valores do cálculo). */
 conversion:PublicSimulationConversion;
 /** Sempre true no simulador público: tarifa/Fio B a conferir na fatura. */
 partial:true;
 warnings:string[];
};

const round2=(v:number)=>Math.round(v*100)/100;

export function simulatePublicBill(input:PublicSimulationInput):PublicSimulation{
 const billValue=Number(input.billValue);
 if(!Number.isFinite(billValue)||billValue<=0||billValue>1e6)throw new Error('Informe o valor da conta maior que zero.');
 const consumptionKwh=input.consumptionKwh!==undefined?Number(input.consumptionKwh):undefined;
 if(consumptionKwh!==undefined&&(!Number.isFinite(consumptionKwh)||consumptionKwh<=0||consumptionKwh>1e6))throw new Error('Informe o consumo maior que zero.');
 const lead:LeadInput={
  name:'',city:(input.city?.trim()||'Ananindeua • PA').slice(0,300),billValue,
  source:'simulador',contact:'',phone:'',email:'',externalId:'',
  ...(consumptionKwh!==undefined?{consumptionKwh}:{}),
 };
 const draft=draftProposalFromLead(lead,new Date().toISOString());
 const c=calculate(draft);
 // Conversão conta → kWh em linguagem simples (caso 1.500 kWh verificado
 // 14/12/2026: R$ 2.168,39 → 1.500 kWh = R$ 1.990,18 de energia +
 // R$ 178,21 de CIP). Só valores que o cálculo já produz: a energia é o
 // consumo exibido × tarifa (já com tributos); a CIP é a média antes do
 // solar; o Fio B é a média mensal do ano 1 com solar.
 const avg=(values:number[])=>values.reduce((s,v)=>s+v,0)/values.length;
 const consumptionShown=round2(c.avgConsumption);
 const conversion:PublicSimulationConversion={
  tariff:draft.tariff,
  energyValue:round2(consumptionShown*draft.tariff),
  cipValue:round2(avg(c.bills.map((b)=>b.cipBefore))),
  fioBMonthly:round2((c.annual[1]?.fioCost??0)/12),
 };
 return {
  billValue:round2(billValue),
  consumptionKwh:round2(c.avgConsumption),
  consumptionEstimated:consumptionKwh===undefined,
  kwp:round2(c.kwp),
  modules:c.modules,
  monthlyGenerationKwh:round2(c.monthlyGeneration),
  billWithSolar:round2(c.after),
  monthlySavings:round2(c.monthlySavings),
  conversion,
  partial:true,
  warnings:c.warnings,
 };
}

export {money,num,DEFAULT_INPUT};
