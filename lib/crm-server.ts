import {followupTasks,reconcileCrm,isCrmStage,effectiveStage,type CrmStage} from './crm.ts';
import type {ImportDB} from './bill-import-server.ts';
import type {SolarInput} from './solar.ts';

export class CrmFailure extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
type Stored={id:string;owner_id:string;kind:string;payload:string;revision:number;created_at:string;updated_at:string};
export type CrmTask={id:string;proposalId:string;clientId:string|null;title:string;dueAt:string;completedAt:string|null;sourceKey:string|null;createdAt:string;updatedAt:string};
type TaskRow={id:string;proposal_id:string;client_id:string|null;title:string;due_at:string;completed_at:string|null;cancelled_at:string|null;source_key:string|null;created_at:string;updated_at:string};
const exposeTask=(r:TaskRow):CrmTask=>({id:r.id,proposalId:r.proposal_id,clientId:r.client_id,title:r.title,dueAt:r.due_at,completedAt:r.completed_at,sourceKey:r.source_key,createdAt:r.created_at,updatedAt:r.updated_at});
async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join('');}

// Cancela follow-ups automáticos pendentes (ciclo anterior, ganho/perdido ou arquivamento).
export async function cancelPendingFollowups(db:ImportDB,owner:string,proposalId:string,now=new Date()){
 await db.prepare("UPDATE crm_tasks SET cancelled_at=?,updated_at=? WHERE owner_id=? AND proposal_id=? AND source_key IS NOT NULL AND completed_at IS NULL AND cancelled_at IS NULL").bind(now.toISOString(),now.toISOString(),owner,proposalId).all();
}
// Cria a cadência de follow-up (dias 0/1/3/7/14) do ciclo de envio atual. Idempotente
// dentro do ciclo pela chave de origem; um reenvio em outro dia abre ciclo novo e
// cancela os pendentes do ciclo anterior.
export async function ensureFollowups(db:ImportDB,owner:string,proposalId:string,clientId:string|null,sentAt=new Date()){
 const now=sentAt.toISOString(),tasks=followupTasks(proposalId,sentAt),cycle=sentAt.toISOString().slice(0,10);
 await db.prepare("UPDATE crm_tasks SET cancelled_at=?,updated_at=? WHERE owner_id=? AND proposal_id=? AND source_key LIKE ? AND source_key NOT LIKE ? AND completed_at IS NULL AND cancelled_at IS NULL").bind(now,now,owner,proposalId,`followup:${proposalId}:%`,`followup:${proposalId}:${cycle}:%`).all();
 const statements=[];
 for(const task of tasks){
  const id=`task_${(await digest(`${owner}|${task.sourceKey}`)).slice(0,40)}`;
  statements.push(db.prepare('INSERT INTO crm_tasks (id,owner_id,proposal_id,client_id,title,due_at,completed_at,cancelled_at,source_key,created_at,updated_at) VALUES (?,?,?,?,?,?,NULL,NULL,?,?,?) ON CONFLICT(owner_id,source_key) DO NOTHING').bind(id,owner,proposalId,clientId,task.title,task.dueAt,task.sourceKey,now,now));
 }
 await db.batch(statements);
 return tasks.length;
}
export async function listTasks(db:ImportDB,owner:string,proposalId?:string){
 const rows=proposalId
  ?await db.prepare('SELECT * FROM crm_tasks WHERE owner_id=? AND proposal_id=? AND cancelled_at IS NULL ORDER BY due_at ASC LIMIT 500').bind(owner,proposalId).all<TaskRow>()
  :await db.prepare('SELECT * FROM crm_tasks WHERE owner_id=? AND cancelled_at IS NULL ORDER BY completed_at IS NOT NULL ASC, due_at ASC LIMIT 1000').bind(owner).all<TaskRow>();
 return rows.results.map(exposeTask);
}
export async function createTask(db:ImportDB,owner:string,input:{proposalId:string;title:string;dueAt:string}){
 const proposal=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(input.proposalId,owner).first<Stored>();
 if(!proposal)throw new CrmFailure('Proposta não encontrada nesta conta.',404);
 const data=JSON.parse(proposal.payload) as SolarInput,now=new Date().toISOString();
 const id=`task_${crypto.randomUUID()}`;
 await db.prepare('INSERT INTO crm_tasks (id,owner_id,proposal_id,client_id,title,due_at,completed_at,cancelled_at,source_key,created_at,updated_at) VALUES (?,?,?,?,?,?,NULL,NULL,NULL,?,?)').bind(id,owner,input.proposalId,data.clientId||null,input.title.trim(),new Date(input.dueAt).toISOString(),now,now).all();
 const row=await db.prepare('SELECT * FROM crm_tasks WHERE id=? AND owner_id=?').bind(id,owner).first<TaskRow>();
 return exposeTask(row!);
}
export async function setTaskCompleted(db:ImportDB,owner:string,id:string,completed:boolean){
 const now=new Date().toISOString();
 await db.prepare('UPDATE crm_tasks SET completed_at=?,updated_at=? WHERE id=? AND owner_id=? AND cancelled_at IS NULL').bind(completed?now:null,now,id,owner).all();
 const row=await db.prepare('SELECT * FROM crm_tasks WHERE id=? AND owner_id=? AND cancelled_at IS NULL').bind(id,owner).first<TaskRow>();
 if(!row)throw new CrmFailure('Tarefa não encontrada nesta conta.',404);
 return exposeTask(row);
}
// Move a proposta no funil com revisão otimista. Entrar em "proposta enviada" cria a
// cadência; ganhar/perder cancela os follow-ups pendentes. Falha ao criar follow-ups
// não desfaz a movimentação: retorna aviso junto do registro salvo.
export async function moveStage(db:ImportDB,owner:string,proposalId:string,stage:CrmStage,revision:number){
 if(!isCrmStage(stage))throw new CrmFailure('Etapa do funil inválida.');
 const row=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(proposalId,owner).first<Stored>();
 if(!row)throw new CrmFailure('Proposta não encontrada nesta conta.',404);
 if(row.revision!==revision)throw new CrmFailure('Esta proposta foi atualizada em outro aparelho. Recarregue antes de mover.',409);
 const current=JSON.parse(row.payload) as SolarInput;
 if(current.status==='Arquivada')throw new CrmFailure('Proposta arquivada não entra no funil. Restaure a situação comercial antes de mover.',409);
 const next=reconcileCrm({...current,crmStage:stage}),now=new Date().toISOString();
 const updated=await db.prepare('UPDATE solar_records SET payload=?,revision=?,updated_at=? WHERE id=? AND owner_id=? AND revision=?').bind(JSON.stringify(next),revision+1,now,proposalId,owner,revision).all() as {results:unknown[];meta?:{changes?:number}};
 if(updated.meta?.changes!==undefined&&updated.meta.changes!==1)throw new CrmFailure('Alteração simultânea. Recarregue a base.',409);
 const after=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(proposalId,owner).first<Stored>();
 if(!after||after.revision!==revision+1)throw new CrmFailure('Alteração simultânea. Recarregue a base.',409);
 const saved=JSON.parse(after.payload) as SolarInput;
 if(saved.crmStage!==stage||saved.status!==next.status)throw new CrmFailure('Alteração simultânea. Recarregue a base.',409);
 let warning='';
 try{
  if(stage==='proposta_enviada')await ensureFollowups(db,owner,proposalId,next.clientId||null,new Date(now));
  if(stage==='ganho'||stage==='perdido')await cancelPendingFollowups(db,owner,proposalId,new Date(now));
 }catch{warning='Etapa salva, mas os follow-ups não foram atualizados. Mova a etapa novamente para tentar de novo.';}
 return {record:{id:proposalId,kind:'proposal',revision:revision+1,data:next,createdAt:row.created_at,updatedAt:now},...(warning?{warning}:{})};
}
export {effectiveStage};
