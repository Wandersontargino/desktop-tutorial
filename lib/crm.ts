import type {SolarInput,CrmStage} from './solar.ts';

// Funil comercial sobre as propostas. A "situação comercial" (status) continua existindo;
// a etapa do funil (crmStage) acrescenta os estágios "novo" e "contato" antes do envio e
// usa os mesmos marcos depois dele. As duas visões são reconciliadas por estas funções,
// sem exigir migração dos registros antigos: proposta sem crmStage deriva a etapa do status.
export const CRM_STAGES=['novo','contato','proposta_enviada','negociacao','ganho','perdido'] as const;
export const CRM_STAGE_LABELS:Record<CrmStage,string>={novo:'Novo',contato:'Contato',proposta_enviada:'Proposta enviada',negociacao:'Negociação',ganho:'Ganho',perdido:'Perdido'};

export function stageFromStatus(status:string):CrmStage{
 switch(status){
  case 'Enviada':return 'proposta_enviada';
  case 'Negociação':return 'negociacao';
  case 'Aprovada':return 'ganho';
  case 'Perdida':return 'perdido';
  default:return 'novo';
 }
}
export function statusForStage(stage:CrmStage):string{
 switch(stage){
  case 'proposta_enviada':return 'Enviada';
  case 'negociacao':return 'Negociação';
  case 'ganho':return 'Aprovada';
  case 'perdido':return 'Perdida';
  default:return 'Rascunho';
 }
}
export function isCrmStage(value:unknown):value is CrmStage{return typeof value==='string'&&(CRM_STAGES as readonly string[]).includes(value);}

// Reconcilia status e etapa. Proposta arquivada mantém a etapa registrada (fora do funil).
// Com etapa informada, ela manda e o status acompanha; sem etapa, a etapa deriva do status.
export function reconcileCrm<T extends {status:string;crmStage?:CrmStage}>(proposal:T):T&{crmStage:CrmStage}{
 if(proposal.status==='Arquivada')return {...proposal,crmStage:isCrmStage(proposal.crmStage)?proposal.crmStage:'novo'};
 const stage=proposal.crmStage;
 if(isCrmStage(stage))return {...proposal,crmStage:stage,status:statusForStage(stage)};
 return {...proposal,crmStage:stageFromStatus(proposal.status)};
}
export function effectiveStage(proposal:{status:string;crmStage?:CrmStage}):CrmStage{
 return reconcileCrm(proposal).crmStage;
}

// Cadência de follow-up pós-proposta: dias 0, 1, 3, 7 e 14 a partir do envio.
export const FOLLOWUP_DAYS=[0,1,3,7,14] as const;
const FOLLOWUP_TITLES:Record<number,string>={
 0:'Follow-up dia 0 · confirmar o recebimento da proposta',
 1:'Follow-up dia 1 · tirar dúvidas da proposta',
 3:'Follow-up dia 3 · reforçar economia e condições',
 7:'Follow-up dia 7 · retomar a negociação',
 14:'Follow-up dia 14 · última retomada antes de arquivar',
};
export type FollowupTask={sourceKey:string;title:string;dueAt:string};
// Cada envio abre um ciclo (identificado pela data). Reenviar cria um ciclo novo e
// cancela os follow-ups pendentes do ciclo anterior. O dia 0 vence no fim do dia.
export function followupTasks(proposalId:string,sentAt:Date):FollowupTask[]{
 const cycle=sentAt.toISOString().slice(0,10);
 return FOLLOWUP_DAYS.map(day=>{
  const due=day===0?new Date(`${cycle}T23:59:59.000Z`):new Date(sentAt.getTime()+day*24*60*60*1000);
  return {sourceKey:`followup:${proposalId}:${cycle}:${day}`,title:FOLLOWUP_TITLES[day],dueAt:due.toISOString()};
 });
}
export function isOverdue(task:{dueAt:string;completedAt?:string|null},now:Date):boolean{
 return !task.completedAt&&new Date(task.dueAt).getTime()<now.getTime();
}
export function funnelCounts(proposals:{status:string;crmStage?:CrmStage}[]):Record<CrmStage,number>{
 const counts:Record<CrmStage,number>={novo:0,contato:0,proposta_enviada:0,negociacao:0,ganho:0,perdido:0};
 for(const proposal of proposals){if(proposal.status==='Arquivada')continue;counts[effectiveStage(proposal)]+=1;}
 return counts;
}
export type {SolarInput,CrmStage};
