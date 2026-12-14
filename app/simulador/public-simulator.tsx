'use client';
import {useEffect,useState} from 'react';
import {MessageCircle,RotateCcw} from 'lucide-react';
import {money,num} from '@/lib/solar';
import {simulatePublicBill,type PublicSimulation} from '@/lib/public-simulator';
import {whatsappUrl,simulationShareText} from '@/lib/whatsapp-share';
import {isRegistered,markRegistered,registeredName} from '@/lib/registration-gate';
import {usageThisMonth,recordAnalysis,USAGE_LIMIT_MONTHLY} from '@/lib/usage-limit';
import LeadSignupForm from '../cadastro/lead-signup-form';
import BillUpload from './bill-upload';

// Simulador público — "Análise Gratuita da sua conta".
// Fluxo guiado (só interface; o cálculo é o mesmo de lib/solar.ts, sem
// tocar nele): 1) valor da conta → 2) cadastro (portão, fase 3) → 3) resumo
// conferível + WhatsApp. Não mostra investimento, custo, margem ou comissão
// (internos). Não depende do D1 nem de contexto do dono.
//
// Portão de cadastro (decisão do dono 14/12 ~16:41): a ferramenta é visível
// para todo mundo, mas para USAR é preciso se cadastrar primeiro. O
// visitante já cadastrado (marcador `coopsun_registrado` no navegador) vai
// direto à análise. O valor da conta já digitado é preservado: ele viaja
// como pré-preenchimento do formulário de cadastro e, após o sucesso, a
// análise roda com ele — sem o visitante digitar de novo.
//
// O portão é de funil, não de segurança: o marcador vive só no navegador e
// o cálculo é 100% no cliente. A única parte com autenticação de verdade
// continua sendo a área privada (/app).
export default function PublicSimulator({compact=false}:{compact?:boolean}){
 const [bill,setBill]=useState('');
 const [consumption,setConsumption]=useState('');
 const [city,setCity]=useState('');
 const [error,setError]=useState('');
 const [result,setResult]=useState<PublicSimulation|null>(null);
 const [name,setName]=useState('');
 const [registered,setRegistered]=useState(false);
 const [showGate,setShowGate]=useState(false);
 // "Enviar a conta de luz": mesma ferramenta, outro caminho de entrada.
 // `pendingAction` lembra para onde voltar depois do cadastro (o portão
 // serve às duas ferramentas).
 const [mode,setMode]=useState<'form'|'upload'>('form');
 const [pendingAction,setPendingAction]=useState<'simulate'|'upload'>('simulate');
 const [limitBlocked,setLimitBlocked]=useState(false);
 const [remaining,setRemaining]=useState<number|null>(null);
 useEffect(()=>{
  const storage=typeof localStorage!=='undefined'?localStorage:undefined;
  setRegistered(isRegistered(storage));
  // Nome informado no cadastro: pré-preenche o campo do resumo, para a
  // mensagem no WhatsApp chegar identificada (o visitante pode editar ou apagar).
  const stored=registeredName(storage);
  if(stored)setName(stored);
  setRemaining(usageThisMonth(storage).remaining);
 },[]);

 function runSimulation(overrides?:{billValue:number;consumptionKwh?:number}){
  setError('');
  // Limite anti-abuso: 3 análises completas por mês por cadastro. Passou
  // disso, a ferramenta pede o WhatsApp para continuar (é a conversão em
  // lead). Limite "mole" (localStorage) — ver lib/usage-limit.ts.
  const storage=typeof localStorage!=='undefined'?localStorage:undefined;
  if(usageThisMonth(storage).blocked){setLimitBlocked(true);setRemaining(0);return;}
 const parseBr=(s:string)=>{const v=s.trim();if(!v)return NaN;return v.includes(',')?Number(v.replace(/\./g,'').replace(',','.')):Number(v);};
  const billValue=overrides?.billValue??parseBr(bill);
  const consumptionKwh=overrides?.consumptionKwh??(consumption.trim()?parseBr(consumption):undefined);
  try{
   setResult(simulatePublicBill({billValue,consumptionKwh,city:city.trim()||undefined}));
   setRemaining(recordAnalysis(storage).remaining);
  }catch(e){setError(e instanceof Error?e.message:'Informe o valor da conta.');}
 }

 function simulate(){
  // Valida o valor antes do portão: sem valor válido, nem o cadastro é
  // pedido — o erro é o mesmo de antes.
  const v=bill.trim();
  const parsed=v.includes(',')?Number(v.replace(/\./g,'').replace(',','.')):Number(v);
  if(!v||!Number.isFinite(parsed)||parsed<=0){setError('Informe o valor da conta.');return;}
  if(isRegistered(typeof localStorage!=='undefined'?localStorage:undefined)){runSimulation();return;}
  setPendingAction('simulate');
  setShowGate(true);
 }

 function uploadBill(){
  // "Enviar a conta de luz" passa pelo mesmo portão de cadastro das
  // ferramentas: quem ainda não se cadastrou vê o cadastro antes da leitura da conta.
  if(isRegistered(typeof localStorage!=='undefined'?localStorage:undefined)){setMode('upload');return;}
  setPendingAction('upload');
  setShowGate(true);
 }

 function handleBillConfirmed(input:{billValue:number;consumptionKwh:number}){
  // Números reais da conta, confirmados pela pessoa: preenchem a
  // simulação (o consumo deixa de ser estimado) e a análise aparece.
  setBill(String(input.billValue).replace('.',','));
  setConsumption(String(input.consumptionKwh).replace('.',','));
  setMode('form');
  runSimulation(input);
 }

 function handleRegistered(signedName?:string){
  markRegistered(typeof localStorage!=='undefined'?localStorage:undefined);
  setRegistered(true);
  setShowGate(false);
  // Nome do cadastro vai para o campo do resumo — a mensagem no WhatsApp
  // sai identificada sem o visitante digitar de novo.
  if(signedName?.trim())setName(signedName.trim());
  if(pendingAction==='upload'){setMode('upload');return;}
  runSimulation();
 }

 if(showGate){
  return <section className="card section-card public-simulator" aria-label="Cadastre-se para ver a análise">
   <div className="section-heading"><div><h3>Cadastre-se e veja a sua análise</h3><p>{pendingAction==='upload'?'Para enviar a sua conta de luz, falta só o cadastro, grátis e sem senha. Depois dele, a leitura da conta aparece.':'Você digitou R$ '+bill.trim()+' de conta — falta só o cadastro, grátis e sem senha, para a análise aparecer. O valor já vai junto, sem digitar de novo.'}</p></div></div>
   <LeadSignupForm prefillBillValue={pendingAction==='upload'?'':bill} prefillCity={city} onRegistered={handleRegistered}/>
   <div className="button-row"><button className="btn secondary" type="button" onClick={()=>setShowGate(false)}>Voltar e corrigir o valor da conta</button></div>
   <p className="hint">Sem senha e sem conta de usuário: é só um cadastro para a CoopSun entrar em contato. Depois dele, você usa as ferramentas gratuitas direto, sem passar pelo cadastro de novo.</p>
  </section>;
 }

 if(mode==='upload'&&!result){
  return <BillUpload onConfirmed={handleBillConfirmed} onCancel={()=>setMode('form')}/>;
 }

 if(limitBlocked){
  return <section className="card section-card" aria-label="Análises gratuitas deste mês encerradas">
   <div className="section-heading"><div><h3>Análises gratuitas deste mês encerradas</h3><p>Você já usou as {USAGE_LIMIT_MONTHLY} análises gratuitas deste mês. Para continuar, fale com a CoopSun no WhatsApp — a gente faz a análise com você e já deixa a cotação encaminhada.</p></div></div>
   <div className="button-row">
    <a className="btn whatsapp" href={whatsappUrl('Olá, CoopSun! Já usei as 3 análises gratuitas deste mês e quero continuar a conversa.')} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Falar no WhatsApp</a>
    <button className="btn secondary" type="button" onClick={()=>setLimitBlocked(false)}>Voltar</button>
   </div>
  </section>;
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
   <div className="conversion-explainer" aria-label="Como a sua conta vira quilowatt">
    <h4>Como a sua conta vira quilowatt</h4>
    <p>Você paga <b>{money(result.billValue)}</b> por mês. Isso equivale a cerca de <b>{num(result.consumptionKwh,2)} kWh</b>.</p>
    <p>Desse valor, <b>{money(result.conversion.energyValue)}</b> é energia: {num(result.consumptionKwh,2)} kWh × R$ {num(result.conversion.tariff,6)}, tarifa já com ICMS, PIS e COFINS.</p>
    <p>E <b>{money(result.conversion.cipValue)}</b> é a CIP, a contribuição de iluminação pública da sua cidade.</p>
    <p>Com solar, a conta estimada cai para <b>{money(result.billWithSolar)}/mês</b>. Nela, em média <b>{money(result.conversion.fioBMonthly)}/mês</b> é o Fio B sobre a energia compensada.</p>
    <p className="hint">Valores estimados a partir da simulação. A confirmar na vistoria e na fatura.</p>
   </div>
   <p className="hint">Projeção parcial: há parcelas (Fio B e tributos) ainda a conferir na fatura. Valores estimados a partir da simulação — a confirmar na vistoria e na fatura. Tarifa efetiva de referência R$ 1,326789/kWh (Equatorial Pará); Fio B 2026 60%, 2027 75%, 2028 90%.</p>
   <label className="field"><span>Seu nome (opcional, vai junto na mensagem)</span><input value={name} onChange={e=>setName(e.target.value)} placeholder="Como a CoopSun pode te chamar?" maxLength={300}/></label>
   <div className="button-row">
    <a className="btn whatsapp" href={whatsappUrl(share)} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Enviar no WhatsApp</a>
    <button className="btn secondary" type="button" onClick={()=>{setResult(null);setError('');}}><RotateCcw size={16}/>Refazer</button>
   </div>
   <p className="hint">O resumo abre no WhatsApp da CoopSun com os valores desta simulação. Nada é enviado sem você conferir e tocar em enviar.</p>
  </section>;
 }

 return <section className="card section-card public-simulator" aria-label="Análise gratuita da sua conta">
  <div className="section-heading"><div><h3>Análise Gratuita da sua conta</h3><p>Descubra quanto a sua conta pode cair com energia solar — cadastre-se e use grátis, sem compromisso.</p></div></div>
  <div className="form-grid">
   <label className="field"><span>Quanto você paga de luz por mês? (R$)</span><input inputMode="decimal" value={bill} onChange={e=>setBill(e.target.value)} placeholder="Ex.: 613,86" required/></label>
   <label className="field"><span>Consumo em kWh/mês (opcional)</span><input inputMode="decimal" value={consumption} onChange={e=>setConsumption(e.target.value)} placeholder="Se souber, ex.: 409"/></label>
   <label className="field"><span>Cidade (opcional)</span><input value={city} onChange={e=>setCity(e.target.value)} placeholder="Ex.: Ananindeua" maxLength={300}/></label>
  </div>
  {error&&<p className="pending-note" role="alert">{error}</p>}
  <div className="button-row"><button className="btn primary" type="button" onClick={simulate}>Ver minha análise</button><button className="btn secondary" type="button" onClick={uploadBill}>Enviar a conta de luz</button></div>
  <p className="hint">{registered?'Você já está cadastrado — a análise aparece direto.':'Para ver a sua análise, cadastre-se primeiro: é grátis, sem senha e leva menos de 1 minuto. Depois do cadastro, você usa as ferramentas gratuitas direto.'} Sem o consumo, ele é estimado a partir do valor da conta e da tarifa de referência — e aparece como estimado no resumo. Ou envie a foto ou o PDF da conta: os números reais preenchem a simulação. Nenhum dado é salvo nesta simulação; só vai para a CoopSun o que você enviar no WhatsApp ou no cadastro.{remaining!==null&&` Você tem ${remaining} ${remaining===1?'análise gratuita restante':'análises gratuitas restantes'} neste mês.`}</p>
  {!compact&&<p className="hint">Caso verificado em Ananindeua (409 kWh): conta de R$ 613,86 para R$ 131,02 — economia de R$ 482,83/mês. É um exemplo real, não uma promessa: cada casa tem o seu número.</p>}
 </section>;
}
