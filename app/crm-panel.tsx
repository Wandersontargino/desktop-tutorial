'use client';
import {useMemo,useState} from 'react';
import {CheckCircle2,Circle,AlertTriangle,Plus,ArrowUpRight,Clock} from 'lucide-react';
import {money,calculate,type SolarInput,type CrmStage} from '@/lib/solar';
import {CRM_STAGES,CRM_STAGE_LABELS,effectiveStage,funnelCounts,isOverdue} from '@/lib/crm';
import type {CrmTask} from '@/lib/crm-server';
export type ProposalRecord={id:string;revision:number;data:SolarInput;createdAt:string;updatedAt:string};
const fmtDate=(iso:string)=>new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
export function TaskList({tasks,proposals,onToggle,busy}:{tasks:CrmTask[];proposals:ProposalRecord[];onToggle:(task:CrmTask)=>void;busy:boolean}){
 const now=new Date(),byId=new Map(proposals.map(p=>[p.id,p]));
 if(!tasks.length)return <p className="hint">Nenhuma tarefa por aqui. Ao enviar uma proposta, a cadência de follow-up (dias 0, 1, 3, 7 e 14) é criada automaticamente.</p>;
 return <div className="task-list">{tasks.map(task=>{const overdue=isOverdue(task,now),proposal=byId.get(task.proposalId);return <div key={task.id} className={`task-row${overdue?' overdue':''}${task.completedAt?' done':''}`}>
  <button className="icon-btn" title={task.completedAt?'Reabrir tarefa':'Concluir tarefa'} disabled={busy} onClick={()=>onToggle(task)}>{task.completedAt?<CheckCircle2 size={18}/>:<Circle size={18}/>}</button>
  <span className="task-title">{task.title}<small className="block-muted">{proposal?`${proposal.data.client} · ${proposal.data.city}`:'Proposta removida'}{task.sourceKey?' · automática':''}</small></span>
  {overdue&&<span className="badge amber"><AlertTriangle size={12}/>Vencida</span>}
  <small><Clock size={12}/> {fmtDate(task.dueAt)}</small>
 </div>;})}</div>;
}
export default function CrmPanel({proposals,tasks,onMove,onToggleTask,onCreateTask,onOpen,busy}:{proposals:ProposalRecord[];tasks:CrmTask[];onMove:(proposal:ProposalRecord,stage:CrmStage)=>void;onToggleTask:(task:CrmTask)=>void;onCreateTask:(proposalId:string,title:string,dueAt:string)=>void;onOpen:(proposal:ProposalRecord)=>void;busy:boolean}){
 const active=proposals.filter(p=>p.data.status!=='Arquivada'),counts=funnelCounts(active.map(p=>p.data));
 const overdueByProposal=useMemo(()=>{const map=new Map<string,number>(),now=new Date();for(const task of tasks){if(isOverdue(task,now))map.set(task.proposalId,(map.get(task.proposalId)||0)+1);}return map;},[tasks]);
 const [title,setTitle]=useState(''),[due,setDue]=useState(''),[proposalId,setProposalId]=useState('');
 const pendingTasks=tasks.filter(t=>!t.completedAt),doneTasks=tasks.filter(t=>t.completedAt);
 return <>
  <section className="card section-card">
   <div className="section-heading"><div><h3>Funil de vendas</h3><p>Mova cada proposta de etapa; “proposta enviada” cria os follow-ups automaticamente.</p></div></div>
   <div className="crm-board">{CRM_STAGES.map(stage=><div key={stage} className="crm-column">
    <header><b>{CRM_STAGE_LABELS[stage]}</b><span className="badge gray">{counts[stage]}</span></header>
    {active.filter(p=>effectiveStage(p.data)===stage).map(p=>{const c=calculate(p.data),overdue=overdueByProposal.get(p.id)||0;return <article key={p.id} className="crm-card">
     <button className="row-client" onClick={()=>onOpen(p)}><span><b>{p.data.client}</b><small className="block-muted">{p.data.city}</small></span><ArrowUpRight size={15}/></button>
     <small>{money(c.price)} · {c.modules} módulos{p.data.leadIntake?` · lead via ${p.data.leadIntake.source}`:''}</small>
     {overdue>0&&<span className="badge amber"><AlertTriangle size={12}/>{overdue} tarefa(s) vencida(s)</span>}
     <select aria-label={`Etapa de ${p.data.client}`} value={stage} disabled={busy} onChange={e=>onMove(p,e.target.value as CrmStage)}>{CRM_STAGES.map(s=><option key={s} value={s}>{CRM_STAGE_LABELS[s]}</option>)}</select>
    </article>;})}
    {counts[stage]===0&&<p className="hint">Nenhuma proposta nesta etapa.</p>}
   </div>)}</div>
  </section>
  <section className="card section-card">
   <div className="section-heading"><div><h3>Tarefas e follow-ups</h3><p>{pendingTasks.length} pendente(s) · {doneTasks.length} concluída(s). Vencidas aparecem em destaque.</p></div></div>
   <TaskList tasks={tasks} proposals={proposals} onToggle={onToggleTask} busy={busy}/>
   <div className="form-grid" style={{marginTop:14}}>
    <label className="field"><span>Nova tarefa</span><input value={title} maxLength={300} placeholder="Ex.: visita técnica, ligação de retorno" onChange={e=>setTitle(e.target.value)}/></label>
    <label className="field"><span>Proposta</span><select value={proposalId} onChange={e=>setProposalId(e.target.value)}><option value="">Selecione a proposta</option>{active.map(p=><option key={p.id} value={p.id}>{p.data.client} · {CRM_STAGE_LABELS[effectiveStage(p.data)]}</option>)}</select></label>
    <label className="field"><span>Prazo</span><input type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/></label>
   </div>
   <button className="btn secondary" disabled={busy||!title.trim()||!proposalId||!due} onClick={()=>{onCreateTask(proposalId,title,new Date(due).toISOString());setTitle('');setDue('');}}><Plus size={16}/>Adicionar tarefa</button>
  </section>
 </>;
}
