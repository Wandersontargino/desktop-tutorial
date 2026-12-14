'use client';
import {useState} from 'react';
import {MessageCircle} from 'lucide-react';
import {PUBLIC_LEAD_INTERESTS,PUBLIC_LEAD_INTEREST_LABELS,type PublicLeadInterest} from '@/lib/public-lead';
import {markRegistered,rememberRegisteredName} from '@/lib/registration-gate';
import {whatsappUrl} from '@/lib/whatsapp-share';

// Formulário de cadastro de lead — captura, não conta de usuário: sem senha,
// sem login, sem área. Depois do cadastro, o visitante segue para o simulador
// e para o WhatsApp. O campo `website` é o honeypot (invisível): precisa
// ficar vazio; bot que o preenche é recusado pelo servidor.
//
// Reutilizado pelo portão do simulador (fase 3): com `prefillBillValue` /
// `prefillCity` o valor já digitado na ferramenta vem junto, e com
// `onRegistered` o componente pai assume o fluxo após o sucesso (em vez da
// tela de "Cadastro registrado"). Em ambos os casos o sucesso grava o
// marcador `coopsun_registrado` no navegador, para o visitante ir direto à
// ferramenta nas próximas visitas.
export default function LeadSignupForm({prefillBillValue='',prefillCity='',onRegistered}:{prefillBillValue?:string;prefillCity?:string;onRegistered?:(name:string)=>void}){
 const [name,setName]=useState('');
 const [phone,setPhone]=useState('');
 const [city,setCity]=useState(prefillCity);
 const [interest,setInterest]=useState<PublicLeadInterest>('simulacao');
 const [email,setEmail]=useState('');
 const [billValue,setBillValue]=useState(prefillBillValue);
 const [status,setStatus]=useState<'idle'|'busy'|'ok'|'error'>('idle');
 const [error,setError]=useState('');

 async function submit(){
  setStatus('busy');setError('');
  const parseBr=(s:string)=>{const v=s.trim();if(!v)return undefined;return v.includes(',')?Number(v.replace(/\./g,'').replace(',','.')):Number(v);};
  try{
   const r=await fetch('/api/leads/public',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,phone,city,interest,email:email.trim()||'',billValue:parseBr(billValue),website:''})});
   const d=await r.json() as {error?:string;ok?:boolean};
   if(!r.ok)throw new Error(d.error||'Não foi possível registrar o cadastro.');
   setStatus('ok');
   // Cadastro concluído: marca este navegador para ir direto à ferramenta
   // nas próximas visitas (portão de funil, não autenticação) e guarda o
   // nome informado, para a mensagem no WhatsApp chegar identificada.
   const storage=typeof localStorage!=='undefined'?localStorage:undefined;
   rememberRegisteredName(storage,name);
   markRegistered(storage);
   if(onRegistered)onRegistered(name.trim());
  }catch(e){setStatus('error');setError(e instanceof Error?e.message:'Não foi possível registrar o cadastro.');}
 }

 // Texto do WhatsApp da tela de sucesso: com o nome de quem se cadastrou,
 // para a mensagem chegar identificada; sem nome, segue o texto genérico.
 const registeredWaText=`Olá, CoopSun!${name.trim()?` Meu nome é ${name.trim()}.`:''} Acabei de me cadastrar e quero conversar sobre energia solar.`;

 if(status==='ok')return <section className="card section-card" aria-label="Cadastro registrado">
  <h3>Cadastro registrado. Obrigado!</h3>
  <p>A CoopSun vai entrar em contato no seu WhatsApp. Enquanto isso, você já pode:</p>
  <div className="button-row">
   <a className="btn primary" href="/simulador">Fazer a Análise Gratuita da conta</a>
   <a className="btn whatsapp" href={whatsappUrl(registeredWaText)} target="_blank" rel="noreferrer"><MessageCircle size={16}/>Falar no WhatsApp</a>
  </div>
 </section>;

 return <section className="card section-card" aria-label="Formulário de cadastro">
  <div className="form-grid">
   <label className="field"><span>Seu nome</span><input value={name} onChange={e=>setName(e.target.value)} placeholder="Como a CoopSun pode te chamar?" maxLength={300} required/></label>
   <label className="field"><span>WhatsApp com DDD</span><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Ex.: (91) 98888-1609" maxLength={40} required/></label>
   <label className="field"><span>Cidade</span><input value={city} onChange={e=>setCity(e.target.value)} placeholder="Ex.: Ananindeua" maxLength={300} required/></label>
   <label className="field"><span>O que você procura?</span><select value={interest} onChange={e=>setInterest(e.target.value as PublicLeadInterest)}>{PUBLIC_LEAD_INTERESTS.map(i=><option key={i} value={i}>{PUBLIC_LEAD_INTEREST_LABELS[i]}</option>)}</select></label>
   <label className="field"><span>E-mail (opcional)</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="voce@email.com" maxLength={300}/></label>
   <label className="field"><span>Valor da conta de luz (opcional, R$/mês)</span><input inputMode="decimal" value={billValue} onChange={e=>setBillValue(e.target.value)} placeholder="Ex.: 613,86"/></label>
  </div>
  {/* Honeypot anti-bot: invisível para humanos; o servidor recusa se vier preenchido. */}
  <div aria-hidden="true" style={{position:'absolute',left:'-9999px',top:'auto',width:'1px',height:'1px',overflow:'hidden'}}><label>Não preencha este campo<input name="website" tabIndex={-1} autoComplete="off" defaultValue=""/></label></div>
  {status==='error'&&<p className="pending-note" role="alert">{error}</p>}
  <div className="button-row"><button className="btn primary" type="button" disabled={status==='busy'} onClick={submit}>{status==='busy'?'Enviando…':'Quero que a CoopSun me chame'}</button></div>
  <p className="hint">Sem senha e sem conta: é só um cadastro para a CoopSun entrar em contato. Seus dados não são vendidos nem compartilhados. Se informou o valor da conta, seu rascunho de simulação já fica pronto do nosso lado.</p>
 </section>;
}
