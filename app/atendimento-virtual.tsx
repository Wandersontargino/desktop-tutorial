'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {X,Send,RotateCcw,MessageCircle} from 'lucide-react';
import {money,num} from '@/lib/solar';
import {whatsappUrl} from '@/lib/whatsapp-share';
import {isRegistered,markRegistered} from '@/lib/registration-gate';
import {usageThisMonth,recordAnalysis} from '@/lib/usage-limit';
import {BOT_TEXTS,ATTENDANT_NAME,ATTENDANT_ROLE,INTEREST_LABELS,validateName,validateCity,validateBill,freeTextReply,partnerShareText,serviceShareText,chatSimulation,chatSimulationShareText,type ChatAnswers,type Interest,type Ownership} from '@/lib/virtual-attendant';
import LeadSignupForm from './cadastro/lead-signup-form';
import BillUpload from './simulador/bill-upload';

// Atendimento virtual do Portal — chat embutido com a cara do mascote.
// A atendente é a Muse (o solzinho): o avatar é o asset canônico
// public/mascote-sol.png (cópia de
// ~/workspace/targino-energiasolar/video-como-funciona-usina/mascote-face.png,
// verificado visualmente: sol sorrindo sobre o painel, sem texto). O
// mascote é só a face do atendimento (avatar estático) — não é vídeo de
// apresentador (formato rejeitado, não volta).
//
// Chat por TEXTO, guiado e baseado em regras (sem LLM, custo zero).
// Passos: intenção → nome → cidade → imóvel → conta (ou envio da conta)
// → o que precisa → resumo conferível → WhatsApp. Voz fica para fase
// posterior (precisa de serviço de voz e orçamento).
//
// Layout dos flutuantes: o botão do WhatsApp continua no canto inferior
// direito (bottom 18px); o botão do chat fica ACIMA dele (bottom 86px),
// no mesmo canto, com a cara do mascote — dois botões empilhados com
// desenho distinto, sem sobreposição. O painel abre acima dos dois.
// O chat só aparece nas páginas do Portal (home, simulador, cadastro,
// estudo, notícias, produtos) — nunca na área privada (/app) nem no login.
type Step='intencao'|'nome'|'cidade'|'imovel'|'conta'|'conta-upload'|'interesse'|'gate'|'resumo'|'b2b'|'limit';
type Msg={id:number;from:'bot'|'user';text:string;link?:{label:string;href:string}};

const WA_GENERIC='Olá, CoopSun! Quero conversar sobre energia solar.';
const WA_LIMIT='Olá, CoopSun! Já usei as 3 análises gratuitas deste mês e quero continuar a conversa.';
const WA_UNKNOWN='Olá, CoopSun! A atendente virtual não soube responder minha dúvida e me passou para cá.';

export default function VirtualAttendant(){
 const pathname=usePathname();
 const [open,setOpen]=useState(false);
 const [started,setStarted]=useState(false);
 const [step,setStep]=useState<Step>('intencao');
 const [answers,setAnswers]=useState<ChatAnswers>({});
 const [msgs,setMsgs]=useState<Msg[]>([]);
 const [input,setInput]=useState('');
 const [error,setError]=useState('');
 const [registered,setRegistered]=useState(false);
 const [b2bName,setB2bName]=useState('');
 const [sim,setSim]=useState<ReturnType<typeof chatSimulation>|null>(null);
 const [limitState,setLimitState]=useState(false);
 const idRef=useRef(0);
 const countedRef=useRef('');
 const listRef=useRef<HTMLDivElement>(null);

 function push(from:'bot'|'user',text:string,link?:Msg['link']){
  idRef.current+=1;
  setMsgs(m=>[...m,{id:idRef.current,from,text,link}]);
 }
 function bot(text:string,link?:Msg['link']){push('bot',text,link);}

 useEffect(()=>{
  if(open&&!started){
   setStarted(true);
   setRegistered(isRegistered(typeof localStorage!=='undefined'?localStorage:undefined));
   bot(BOT_TEXTS.greeting);
  }
 },[open,started]);

 useEffect(()=>{
  listRef.current?.scrollTo({top:listRef.current.scrollHeight});
 },[msgs,step]);

 function restart(){
  setAnswers({});setSim(null);setLimitState(false);setError('');setInput('');
  setMsgs([]);idRef.current=0;countedRef.current='';
  setStep('intencao');
  bot(BOT_TEXTS.greeting);
 }

 function chooseIntent(intent:'cliente'|'solar'){
  push('user',intent==='cliente'?'Sou cliente final':'Trabalho com energia solar');
  setAnswers(a=>({...a,intent}));
  if(intent==='solar'){setStep('b2b');bot(BOT_TEXTS.b2bBody);return;}
  setStep('nome');bot(BOT_TEXTS.askName);
 }

 function submitName(value:string){
  const r=validateName(value);
  if(!r.ok){setError(r.error);return;}
  push('user',r.value);setError('');
  setAnswers(a=>({...a,name:r.value}));
  setStep('cidade');bot(BOT_TEXTS.askCity);
 }

 function submitCity(value:string){
  const r=validateCity(value);
  if(!r.ok){setError(r.error);return;}
  push('user',r.value);setError('');
  setAnswers(a=>({...a,city:r.value}));
  setStep('imovel');bot(BOT_TEXTS.askOwnership);
 }

 function chooseOwnership(o:Ownership){
  push('user',o==='proprio'?'Próprio':'Alugado');
  setAnswers(a=>({...a,ownership:o}));
  setStep('conta');bot(BOT_TEXTS.askBill);
 }

 function submitBill(value:string){
  const r=validateBill(value);
  if(!r.ok){setError(r.error);return;}
  push('user',`R$ ${r.value.toFixed(2).replace('.',',')}`);setError('');
  setAnswers(a=>({...a,billValue:r.value}));
  setStep('interesse');bot(BOT_TEXTS.askInterest);
 }

 function billUploaded(input:{billValue:number;consumptionKwh:number}){
  push('user','Enviei a conta de luz.');
  setAnswers(a=>({...a,billValue:input.billValue,consumptionKwh:input.consumptionKwh}));
  setStep('interesse');bot(BOT_TEXTS.askInterest);
 }

 function chooseInterest(interest:Interest){
  push('user',INTEREST_LABELS[interest]);
  const next={...answers,interest};
  setAnswers(next);
  if(interest!=='simulacao'){setStep('resumo');bot(BOT_TEXTS.serviceTitle);return;}
  // A análise de simulação passa pelo portão de cadastro e pelo limite
  // de 3 análises/mês — como no simulador.
  const storage=typeof localStorage!=='undefined'?localStorage:undefined;
  if(!isRegistered(storage)){setStep('gate');bot(BOT_TEXTS.gateBody);return;}
  openSimulation(next);
 }

 function openSimulation(a:ChatAnswers){
  const storage=typeof localStorage!=='undefined'?localStorage:undefined;
  const usage=usageThisMonth(storage);
  if(usage.blocked){setLimitState(true);setStep('limit');bot(BOT_TEXTS.limitBody);return;}
  try{
   const s=chatSimulation({billValue:a.billValue!,city:a.city!,consumptionKwh:a.consumptionKwh});
   setSim(s);
   const key=`${a.billValue}|${a.consumptionKwh??''}|${usage.month}`;
   if(countedRef.current!==key){countedRef.current=key;recordAnalysis(storage);}
   setStep('resumo');bot(BOT_TEXTS.summaryTitle);
  }catch(e){setError(e instanceof Error?e.message:'Não consegui calcular com esse valor.');}
 }

 function handleGateRegistered(){
  const storage=typeof localStorage!=='undefined'?localStorage:undefined;
  markRegistered(storage);setRegistered(true);
  openSimulation({...answers});
 }

 function submitFreeText(){
  const value=input.trim();
  if(!value)return;
  setInput('');
  if(step==='nome')return submitName(value);
  if(step==='cidade')return submitCity(value);
  if(step==='conta')return submitBill(value);
  push('user',value);
  const r=freeTextReply(value);
  if(r){
   bot(r.reply,r.studyAnchor?{label:'Ler na área de estudo',href:`/estudo#${r.studyAnchor}`}:undefined);
  }else{
   bot(BOT_TEXTS.unknown,{label:'Falar com o Wanderson no WhatsApp',href:whatsappUrl(WA_UNKNOWN)});
  }
 }

 const quick:Record<string,{label:string;onClick:()=>void}[]> = {
  intencao:[{label:'Sou cliente final',onClick:()=>chooseIntent('cliente')},{label:'Trabalho com energia solar',onClick:()=>chooseIntent('solar')}],
  cidade:[{label:'Ananindeua',onClick:()=>submitCity('Ananindeua')},{label:'Belém',onClick:()=>submitCity('Belém')}],
  imovel:[{label:'Próprio',onClick:()=>chooseOwnership('proprio')},{label:'Alugado',onClick:()=>chooseOwnership('alugado')}],
  conta:[{label:'Enviar a conta de luz',onClick:()=>setStep('conta-upload')}],
  interesse:(Object.keys(INTEREST_LABELS) as Interest[]).map(i=>({label:INTEREST_LABELS[i],onClick:()=>chooseInterest(i)})),
 };

 return <>
  {/* A área privada (/app) e o login não têm pré-atendimento de visitante. */}
  {!(pathname?.startsWith('/app')||pathname?.startsWith('/login'))&&<>
  {open&&<section className="chat-panel" aria-label="Atendimento virtual da CoopSun">
   <header className="chat-header">
    <img className="chat-avatar" src="/mascote-sol.png" alt="Muse, a atendente virtual da CoopSun" width={40} height={40}/>
    <div><strong>{ATTENDANT_NAME}</strong><span>{ATTENDANT_ROLE} · online</span></div>
    <div className="chat-header-actions">
     <button type="button" className="chat-icon-btn" onClick={restart} title="Recomeçar a conversa"><RotateCcw size={16}/></button>
     <button type="button" className="chat-icon-btn" onClick={()=>setOpen(false)} title="Fechar o atendimento" aria-label="Fechar o atendimento"><X size={18}/></button>
    </div>
   </header>
   <div className="chat-messages" ref={listRef}>
    {msgs.map(m=><div key={m.id} className={`chat-msg ${m.from}`}>
     {m.from==='bot'&&<img className="chat-avatar small" src="/mascote-sol.png" alt="" width={28} height={28}/>}
     <div className="chat-bubble"><p>{m.text}</p>{m.link&&<a href={m.link.href} target="_blank" rel="noreferrer">{m.link.label}</a>}</div>
    </div>)}
    {step==='b2b'&&<div className="chat-card">
     <p><strong>{BOT_TEXTS.b2bTitle}</strong></p>
     <label className="field"><span>{BOT_TEXTS.b2bName}</span><input value={b2bName} onChange={e=>setB2bName(e.target.value)} placeholder="Como a CoopSun pode te chamar?" maxLength={300}/></label>
     <div className="button-row"><a className="btn whatsapp" href={whatsappUrl(partnerShareText(b2bName.trim()||undefined))} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Falar como parceiro no WhatsApp</a></div>
    </div>}
    {step==='conta-upload'&&<BillUpload onConfirmed={billUploaded} onCancel={()=>setStep('conta')}/>}
    {step==='gate'&&<div className="chat-card">
     <p><strong>{BOT_TEXTS.gateTitle}</strong></p>
     <LeadSignupForm prefillBillValue={answers.billValue?String(answers.billValue).replace('.',','):''} prefillCity={answers.city??''} onRegistered={handleGateRegistered}/>
    </div>}
    {step==='limit'&&<div className="chat-card">
     <p><strong>{BOT_TEXTS.limitTitle}</strong></p>
     <p>{BOT_TEXTS.limitBody}</p>
     <div className="button-row"><a className="btn whatsapp" href={whatsappUrl(WA_LIMIT)} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Falar no WhatsApp</a></div>
    </div>}
    {step==='resumo'&&answers.interest==='simulacao'&&sim&&<div className="chat-card">
     <p><strong>{BOT_TEXTS.summaryTitle}</strong></p>
     <div className="summary-list">
      <div><span>Conta atual</span><b>{money(sim.billValue)}</b></div>
      <div><span>Consumo{sim.consumptionEstimated?' estimado':''}</span><b>{num(sim.consumptionKwh,2)} kWh/mês</b></div>
      <div><span>Sistema dimensionado</span><b>{num(sim.kwp,2)} kWp · {sim.modules} módulos</b></div>
      <div><span>Conta estimada com solar</span><b>Estimativa · {money(sim.billWithSolar)}/mês</b></div>
      <div><span>Economia estimada</span><b>Até {money(sim.monthlySavings)}/mês</b></div>
     </div>
     <p className="hint">Estimativa · a confirmar na vistoria. O detalhamento completo vai pelo WhatsApp.</p>
     <div className="button-row">
      <a className="btn whatsapp" href={whatsappUrl(chatSimulationShareText({name:answers.name,city:answers.city,billValue:answers.billValue!},sim))} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Enviar no WhatsApp</a>
      <button className="btn secondary" type="button" onClick={()=>{setStep('conta');bot('Sem problema — qual o valor da conta de luz por mês?');}}>{BOT_TEXTS.back}</button>
     </div>
    </div>}
    {step==='resumo'&&answers.interest&&answers.interest!=='simulacao'&&<div className="chat-card">
     <p><strong>{BOT_TEXTS.serviceTitle}</strong></p>
     <div className="summary-list">
      <div><span>Nome</span><b>{answers.name}</b></div>
      <div><span>Cidade</span><b>{answers.city}</b></div>
      <div><span>Imóvel</span><b>{answers.ownership==='alugado'?'Alugado':'Próprio'}</b></div>
      <div><span>Conta de luz</span><b>{money(answers.billValue!)}/mês</b></div>
      <div><span>Precisa de</span><b>{INTEREST_LABELS[answers.interest]}</b></div>
     </div>
     <div className="button-row">
      <a className="btn whatsapp" href={whatsappUrl(serviceShareText({name:answers.name!,city:answers.city!,billValue:answers.billValue!,interest:answers.interest,ownership:answers.ownership}))} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Enviar no WhatsApp</a>
      <button className="btn secondary" type="button" onClick={()=>{setStep('conta');bot('Sem problema — qual o valor da conta de luz por mês?');}}>{BOT_TEXTS.back}</button>
     </div>
    </div>}
   </div>
   {(quick[step]?.length??0)>0&&<div className="chat-quick">{quick[step].map(q=><button key={q.label} type="button" onClick={q.onClick}>{q.label}</button>)}</div>}
   {error&&<p className="pending-note chat-error" role="alert">{error}</p>}
   <div className="chat-input">
    <input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')submitFreeText();}} placeholder={step==='nome'?'Seu nome…':step==='cidade'?'Sua cidade…':step==='conta'?'Valor da conta em R$…':'Escreva sua mensagem…'} maxLength={300}/>
    <button type="button" onClick={submitFreeText} aria-label="Enviar mensagem"><Send size={18}/></button>
   </div>
   <p className="chat-foot">Pré-atendimento automático da CoopSun. Sem preço, desconto ou prazo por aqui — a cotação é com o Wanderson no WhatsApp.</p>
  </section>}
  <button type="button" className="chat-float" onClick={()=>setOpen(o=>!o)} aria-label={open?'Fechar o atendimento virtual':'Abrir o atendimento virtual com a Muse'} title="Atendimento virtual — fale com a Muse">
   <img src="/mascote-sol.png" alt="" width={56} height={56}/>
  </button>
  </>}
 </>;
}
