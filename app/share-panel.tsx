'use client';
import {useState} from 'react';
import {Link2,Copy,RefreshCw,Ban,CheckCircle2,Eye,Clock,Download} from 'lucide-react';
import type {ShareInfo} from '@/lib/proposal-share-server';
const fmtDate=(iso:string|null)=>iso?new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
// Painel do link público da proposta selecionada. O token só aparece ao criar/regenerar.
export default function SharePanel({saved,share,busy,onAction,notify,blockedReason,warning}:{saved:boolean;share:ShareInfo|null;busy:boolean;onAction:(action:'create'|'regenerate'|'revoke'|'enable',expiresInDays:number|null)=>Promise<string|null>;notify:(message:string)=>void;blockedReason?:string|null;warning?:string|null}){
 const [url,setUrl]=useState(''),[days,setDays]=useState('');
 const run=async(action:'create'|'regenerate'|'revoke'|'enable')=>{
  const created=await onAction(action,days?Number(days):null);
  if(created)setUrl(created);else if(action==='revoke')setUrl('');
 };
 return <section className="card section-card share-panel">
  <div className="section-heading"><div><h3><Link2 size={18}/> Link público da proposta</h3><p>Página somente-leitura para o cliente, sem custos internos. Cada abertura é registrada.</p></div></div>
  {!saved?<p className="hint">Salve a proposta para gerar o link compartilhável.</p>:blockedReason?<p className="hint">{blockedReason}</p>:<>
   {warning&&<p className="hint">{warning}</p>}
   {share?<div className="invoice-summary">
    <div><small>STATUS DO LINK</small><b>{share.enabled?<span className="badge green"><CheckCircle2 size={12}/>Ativo</span>:<span className="badge gray"><Ban size={12}/>Revogado</span>}</b></div>
    <div><small>ABERTURAS</small><b><Eye size={13}/> {share.viewCount}</b></div>
    <div><small>ÚLTIMA ABERTURA</small><b><Clock size={13}/> {fmtDate(share.lastViewedAt)}</b></div>
    <div><small>EXPIRA EM</small><b>{share.expiresAt?fmtDate(share.expiresAt):'Sem expiração (link antigo)'}</b></div>
    <div><small>EMITIDO EM</small><b>{fmtDate(share.issuedAt)}</b></div>
   </div>:<p className="hint">Esta proposta ainda não tem link público.</p>}
   {url&&<div className="share-url"><input readOnly value={url} aria-label="Link público da proposta"/><button className="btn secondary small" onClick={async()=>{try{await navigator.clipboard.writeText(url);notify('Link copiado.');}catch{notify('Copie o link manualmente.');}}}><Copy size={14}/>Copiar</button></div>}
   <label className="field"><span>Expirar em (dias; padrão 30)</span><input type="number" min={1} max={365} value={days} placeholder="30 dias" onChange={e=>setDays(e.target.value)}/></label>
   <div className="button-row">
    {!share&&<button className="btn primary" disabled={busy} onClick={()=>void run('create')}><Link2 size={16}/>Gerar link</button>}
    {share&&<button className="btn secondary" disabled={busy} onClick={()=>void run('regenerate')}><RefreshCw size={16}/>Regenerar link</button>}
    {share?.enabled&&<button className="btn secondary" disabled={busy} onClick={()=>void run('revoke')}><Ban size={16}/>Revogar</button>}
    {share&&!share.enabled&&<button className="btn secondary" disabled={busy} onClick={()=>void run('enable')}><CheckCircle2 size={16}/>Reativar</button>}
    {share&&<a className="btn secondary" href={`/api/proposal-pdf?proposalId=${encodeURIComponent(share.proposalId)}${url?`&publicUrl=${encodeURIComponent(url)}`:''}`} download><Download size={16}/>Baixar PDF</a>}
   </div>
   <p className="hint">Regenerar invalida o link anterior e reinicia os contadores de abertura. Reativar gera um link novo e invalida o antigo. Sem prazo informado, o link expira em 30 dias. Revogar mostra uma página neutra, sem dados da proposta. Aberturas repetidas em menos de 1 minuto contam uma vez. O PDF é gerado na hora com os números atuais da proposta (os mesmos da página pública) e não substitui o link rastreável; baixe de novo após editar a proposta. O link público só é impresso no PDF quando ele acabou de ser gerado/regenerado nesta tela.</p>
  </>}
 </section>;
}
