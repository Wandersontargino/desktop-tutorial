import test from 'node:test';
import assert from 'node:assert/strict';
import {CIP_B4A,cipConfigFor,cipForBand,normalizeMunicipality,resolveCip} from '../lib/cip.ts';
import {DEFAULT_INPUT,calculate,monthlyBill} from '../lib/solar.ts';
import {inputSchema} from '../lib/validation.ts';

test('B4a vigente e tabelas legais reproduzem os valores da KB 25/26',()=>{
 assert.equal(CIP_B4A,573.77);
 assert.equal(cipForBand('Ananindeua','residencial',409).value,71.20);
 assert.equal(cipForBand('Ananindeua','residencial',727).value,107.07);
 assert.equal(cipForBand('Belém','residencial',409).value,59.33);
 assert.equal(cipForBand('Belém','comercial',409).value,148.49);
 assert.equal(cipForBand('Santarém','residencial',727).value,77.69);
 assert.equal(cipForBand('Marabá','residencial',409).value,59.33);
 assert.equal(cipForBand('Parauapebas','residencial',409).value,65.70);
 assert.equal(cipForBand('Parauapebas','comercial',409).value,88.25);
 assert.equal(cipForBand('Ananindeua','comercial',409).value,178.21);
 assert.equal(cipForBand('Ananindeua','industrial',409).value,534.70);
 assert.equal(cipForBand('Belém','at',3000).value,928.36);
 assert.equal(cipForBand('Ananindeua','residencial',409).status,'legal');
 assert.equal(cipForBand('Marabá','residencial',409).status,'legal-ressalva');
});
test('provisórios rotulados: Santa Bárbara e Santa Izabel a confirmar',()=>{
 const barbara=cipForBand('Santa Bárbara do Pará','residencial',409);
 assert.equal(barbara.value,59.33);assert.equal(barbara.status,'provisorio');assert.match(barbara.note,/a confirmar/);
 const izabel=cipForBand('Santa Izabel do Pará','residencial',409);
 assert.equal(izabel.value,59.33);assert.equal(izabel.status,'provisorio');
 assert.equal(cipForBand('Santa Izabel do Pará','comercial',409).value,125.37);
});
test('município sem tabela: estimativa declarada ou CIP da fatura do cliente',()=>{
 const proxy=cipForBand('Marituba','residencial',409);
 assert.equal(proxy.value,59.33);assert.equal(proxy.status,'estimativa');assert.match(proxy.note,/estimativa/i);
 const fatura=cipForBand('Marituba','residencial',409,88.02);
 assert.equal(fatura.value,88.02);assert.equal(fatura.status,'fatura');
 const outro=cipForBand('Município Fictício','comercial',409);
 assert.equal(outro.value,148.49);assert.equal(outro.status,'estimativa');
 for(const name of ['Benevides','Castanhal','Barcarena','Abaetetuba','Altamira','Bragança','Tucuruí'])assert.equal(cipForBand(name,'residencial',409).status,'estimativa',name);
});
test('faixa sem dado na fonte legal vira estimativa declarada, sem inventar lei',()=>{
 const band=cipForBand('Ananindeua','comercial',50);
 assert.equal(band.status,'estimativa');assert.match(band.note,/sem dado/);
 assert.equal(band.value,cipForBand('Ananindeua','comercial',100).value);
});
test('regra pós-solar por município no cálculo mensal',()=>{
 const base={...structuredClone(DEFAULT_INPUT),selfUse:35,phase:30};
 const ananindeua=monthlyBill(409,565.53,{...base,cip:cipConfigFor('Ananindeua','residencial')},2026);
 assert.equal(ananindeua.cipBefore,71.20);assert.equal(ananindeua.cipAfter,42.80);assert.equal(ananindeua.cip.postRule,'retirado');
 const santarem=monthlyBill(409,565.53,{...base,cip:cipConfigFor('Santarém','residencial')},2026);
 assert.equal(santarem.cipBefore,59.33);assert.equal(santarem.cipAfter,59.33);assert.equal(santarem.cip.postRule,'consumo-total');
 const belem=monthlyBill(409,565.53,{...base,cip:cipConfigFor('Belém','residencial')},2026);
 assert.equal(belem.cipBefore,59.33);assert.equal(belem.cipAfter,59.33);assert.equal(belem.cip.postRule,'mesma-faixa');
 const marituba=monthlyBill(409,565.53,{...base,cip:cipConfigFor('Marituba','residencial',{billCip:88.02})},2026);
 assert.equal(marituba.cipBefore,88.02);assert.equal(marituba.cipAfter,88.02);assert.equal(marituba.cip.status,'fatura');
});
test('sem configuração ou em modo manual vale o valor informado (propostas antigas)',()=>{
 const legacy=monthlyBill(409,565.53,{...structuredClone(DEFAULT_INPUT),cip:null,lighting:53.48,selfUse:35},2026);
 assert.equal(legacy.cipBefore,53.48);assert.equal(legacy.cipAfter,53.48);assert.equal(legacy.cip.status,'manual');
 const manual=monthlyBill(409,565.53,{...structuredClone(DEFAULT_INPUT),lighting:53.48,selfUse:35,cip:{municipality:'Ananindeua',cipClass:'residencial',mode:'manual',billCip:null,source:'teste'}},2026);
 assert.equal(manual.cipAfter,53.48);
});
test('município e classe ausentes assumem Ananindeua/residencial de forma declarada',()=>{
 const config=cipConfigFor('','');
 assert.equal(config.municipality,'Ananindeua');assert.equal(config.cipClass,'residencial');assert.equal(config.declaredDefault,true);
 assert.match(config.source,/assumidos/);
 assert.equal(normalizeMunicipality('belém - pa').name,'Belém');
 assert.equal(normalizeMunicipality('Santa Izabel do Pará').name,'Santa Izabel do Pará');
 assert.equal(cipConfigFor('Belém','Comercial').declaredDefault,false);
 assert.equal(cipConfigFor('Belém','Comercial').cipClass,'comercial');
 const p={...structuredClone(DEFAULT_INPUT),cip:config};
 assert.ok(calculate(p).warnings.some(w=>/assumidos por ausência/.test(w)));
});
test('avisos declaram estimativa, provisório e queda de faixa',()=>{
 const estimativa=calculate({...structuredClone(DEFAULT_INPUT),cip:cipConfigFor('Marituba','residencial')});
 assert.ok(estimativa.warnings.some(w=>/estimativa declarada/.test(w)));
 const provisorio=calculate({...structuredClone(DEFAULT_INPUT),cip:cipConfigFor('Santa Bárbara do Pará','residencial')});
 assert.ok(provisorio.warnings.some(w=>/provisória/.test(w)));
 const ananindeua=calculate(structuredClone(DEFAULT_INPUT));
 assert.ok(ananindeua.warnings.some(w=>/pode baixar a faixa/.test(w)));
});
test('schema aceita a configuração CIP e rejeita classe inválida',()=>{
 assert.equal(inputSchema.safeParse(structuredClone(DEFAULT_INPUT)).success,true);
 const invalid={...structuredClone(DEFAULT_INPUT),cip:{municipality:'Ananindeua',cipClass:'foo',mode:'auto',source:'x'}};
 assert.equal(inputSchema.safeParse(invalid).success,false);
});
