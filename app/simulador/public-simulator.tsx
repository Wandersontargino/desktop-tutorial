'use client';
import {useState} from 'react';
import {MessageCircle,RotateCcw} from 'lucide-react';
import {money,num} from '@/lib/solar';
import {simulatePublicBill,type PublicSimulation} from '@/lib/public-simulator';
import {whatsappUrl,simulationShareText} from '@/lib/whatsapp-share';

// Simulador público — "Análise Gratuita da sua conta".
// Fluxo guiado em 2 passos (só interface; o cálculo é o mesmo de
// lib/solar.ts, sem tocar nele): 1) valor da conta → 2) resumo conferível +
// WhatsApp. Não mostra investimento, custo, margem ou comissão (internos).
// Não depende do D1 nem de contexto do dono.
export default function PublicSimulator({compact=false}:{compact?:boolean}){
 const [bill,setBill]=useState('');
 const [consumption,setConsumption]=useState('');
 const [city,setCity]=useState('');
 const [error,setError]=useState('');
 const [result,setResult]=useState<PublicSimulation|null>(null);
 const [name,setName]=useState('');

 function simulate(){
  setError('');
 const parseBr=(s:string)=>{const v=s.trim();if(!v)return NaN;return v.includes(',')?Number(v.replace(/\./g,'').replace(',','.')):Number(v);};
  const billValue=parseBr(bill);
  const consumptionKwh=consumption.trim()?parseBr(consumption):undefined;
  try{
   setResult(simulatePublicBill({billValue,consumptionKwh,city:city.trim()||undefined}));
  }catch(e){setError(e instanceof Error?e.message:'Informe o valor da conta.');}
 }

 if(result){
  const share=simulationShareText({name:name.trim()||undefined,city:city.trim()||undefined,billValue:result.billValue,consumptionKwh:result.consumptionKwh,kwp:result.kwp,billWithSolar:result.billWithSolar,monthlySavings:result.monthlySavings,partial:result.partial});
  return <section className="card section-card whatsapp-share public-result" aria-label="Resultado da análise gratuita">
   <div className="section-heading"><div><h3>Confira o resumo da sua análise</h3><p>Estes são os números da simulação. Confira antes de enviar.</p></div><span className="badge amber">Estimativa · a confirmar</span></div>
   <div className="summary-list">
    <div><span>Conta atual</span><b>{money(result.billValue)}</b></div>
    <div><span>Consumo{result.consumptionEstimated?' estimado':''}</span><b>{num(result.consumptionKwh,2)} kWh/mês</b></div>
    <div><span>Sistema dimensionado</span><b>{num(result.kwp,2)} kWp · {result.modules} módulos</b></div>
    <div><span>Geração média estimada</span><b>{num(result.monthlyGenerationKwh,2)} kWh/mês</b></div>
    <div><span>Conta estimada com solar</span><b>Estimativa · {money(result.billWithSolar)}/mês</b></div>
    <div><span>Economia estimada</span><b>Até {money(result.monthlySavings)}/mês</b></div>
   </div>
   <p className="hint">Projeção parcial: há parcelas (Fio B e tributos) ainda a conferir na fatura. Valores estimados a partir da simulação — a confirmar na vistoria e na fatura. Tarifa efetiva de referência R$ 1,326789/kWh (Equatorial Pará); Fio B 2026 60%, 2027 75%, 2028 90%.</p>
   <label className="field"><span>Seu nome (opcional, vai junto na mensagem)</span><input value={name} onChange={e=>setName(e.target.value)} placeholder="Como a CoopSun pode te chamar?" maxLength={300}/></label>
   <div className="button-row">
    <a className="btn whatsapp" href={whatsappUrl(share)} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Enviar no WhatsApp</a>
    <a className="btn secondary" href="/cadastro">Cadastre-se e receba a análise</a>
    <button className="btn secondary" type="button" onClick={()=>{setResult(null);setError('');}}><RotateCcw size={16}/>Refazer</button>
   </div>
   <p className="hint">O resumo abre no WhatsApp da CoopSun com os valores desta simulação. Nada é enviado sem você conferir e tocar em enviar.</p>
  </section>;
 }

 return <section className="card section-card public-simulator" aria-label="Análise gratuita da sua conta">
  <div className="section-heading"><div><h3>Análise Gratuita da sua conta</h3><p>Descubra quanto a sua conta pode cair com energia solar — sem cadastro e sem compromisso.</p></div></div>
  <div className="form-grid">
   <label className="field"><span>Quanto você paga de luz por mês? (R$)</span><input inputMode="decimal" value={bill} onChange={e=>setBill(e.target.value)} placeholder="Ex.: 613,86" required/></label>
   <label className="field"><span>Consumo em kWh/mês (opcional)</span><input inputMode="decimal" value={consumption} onChange={e=>setConsumption(e.target.value)} placeholder="Se souber, ex.: 409"/></label>
   <label className="field"><span>Cidade (opcional)</span><input value={city} onChange={e=>setCity(e.target.value)} placeholder="Ex.: Ananindeua" maxLength={300}/></label>
  </div>
  {error&&<p className="pending-note" role="alert">{error}</p>}
  <div className="button-row"><button className="btn primary" type="button" onClick={simulate}>Ver minha análise</button></div>
  <p className="hint">Sem o consumo, ele é estimado a partir do valor da conta e da tarifa de referência — e aparece como estimado no resumo. Nenhum dado é salvo nesta simulação; só vai para a CoopSun o que você enviar no WhatsApp ou no cadastro.</p>
  {!compact&&<p className="hint">Caso verificado em Ananindeua (409 kWh): conta de R$ 613,86 para R$ 131,02 — economia de R$ 482,83/mês. É um exemplo real, não uma promessa: cada casa tem o seu número.</p>}
 </section>;
}
