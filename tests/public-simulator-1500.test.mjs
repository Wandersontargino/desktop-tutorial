// Calibração do simulador público no caso 1.500 kWh + seção de conversão
// conta → kWh (pedido do dono 14/12 ~16:44 e ~16:46).
//
// Caso verificado 14/12/2026: cliente residencial de Ananindeua com
// 1.500 kWh/mês paga R$ 2.168,39 (energia 1.500 × R$ 1,326789 =
// R$ 1.990,18 + CIP R$ 178,21, faixa acima de 1.000 kWh, 31,06% × B4a
// R$ 573,77 — LC 2.352/2009 + REH ANEEL 3.608/2026, corroborado pelas
// contas reais da KB 24). A conta informada tem que derivar 1.500 kWh
// e o antes do calculate() tem que reproduzir a conta informada
// ("bater com o papel de energia").
// A conversão usa SÓ valores que o cálculo já produz: energia =
// consumo × tarifa, CIP média antes, Fio B médio mensal do ano 1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatePublicBill} from '../lib/public-simulator.ts';
import {calculate} from '../lib/solar.ts';
import {draftProposalFromLead} from '../lib/lead-intake.ts';

const BILL_1500 = 2168.39;
const near = (got, want, tol = 0.02) => assert.ok(Math.abs(got - want) <= tol, `esperado ${want} ± ${tol}, obtido ${got}`);

test('calibração 1.500 kWh: conta de R$ 2.168,39 deriva exatamente 1.500 kWh', () => {
 const got = simulatePublicBill({billValue: BILL_1500});
 assert.equal(got.consumptionKwh, 1500);
 assert.equal(got.consumptionEstimated, true);
 assert.equal(got.modules, 28);
 near(got.kwp, 17.08);
 near(got.monthlyGenerationKwh, 1979.34);
 near(got.billWithSolar, 523.20);
 near(got.monthlySavings, 1645.19);
});

test('calibração 1.500 kWh: o antes reproduz a conta informada (bate com o papel)', () => {
 const draft = draftProposalFromLead({name: '', city: 'Ananindeua • PA', billValue: BILL_1500, source: 'simulador', contact: '', phone: '', email: '', externalId: ''}, new Date().toISOString());
 const c = calculate(draft);
 near(c.before, BILL_1500);
 near(c.avgConsumption, 1500);
});

test('conversão 1.500 kWh: energia + CIP somam a conta; Fio B médio do ano 1', () => {
 const got = simulatePublicBill({billValue: BILL_1500});
 assert.equal(got.conversion.tariff, 1.326789);
 near(got.conversion.energyValue, 1990.18);
 near(got.conversion.cipValue, 178.21);
 near(got.conversion.energyValue + got.conversion.cipValue, BILL_1500);
 near(got.conversion.fioBMonthly, 287.16);
});

test('conversão caso de referência 409 kWh: energia + CIP somam R$ 613,86', () => {
 const got = simulatePublicBill({billValue: 613.86});
 near(got.conversion.energyValue, 542.66);
 near(got.conversion.cipValue, 71.20);
 near(got.conversion.energyValue + got.conversion.cipValue, 613.86);
});

test('conversão com consumo informado usa o consumo informado', () => {
 const got = simulatePublicBill({billValue: BILL_1500, consumptionKwh: 1500});
 assert.equal(got.consumptionEstimated, false);
 assert.equal(got.consumptionKwh, 1500);
 near(got.conversion.energyValue, 1990.18);
 near(got.conversion.cipValue, 178.21);
});
