// Follow-ups pós-proposta (dias 0/1/3/7/14) como templates da Meta.
//
// Este módulo é só o mapeamento e a função de envio. Os TEXTOS finais dos
// templates são escritos e aprovados na Meta depois (categoria Utility,
// pt_BR) — nenhum texto de venda novo nasce aqui. Os parâmetros abaixo são
// os placeholders esperados na aprovação; se a Meta aprovar com parâmetros
// diferentes, ajuste só este mapa.
//
// Fora da janela de 24h, a Meta só entrega template aprovado; dentro da
// janela, o follow-up pode ir como texto livre pelo atendimento humano.
import {FOLLOWUP_DAYS,followupTasks} from '../crm.ts';
import {sendTemplate,type SendResult,type TemplateParam} from './send.ts';
import type {WhatsAppConfig} from './config.ts';

export type FollowupTemplate={day:number;crmTitle:string;templateName:string;category:'UTILITY';languageCode:'pt_BR';params:{key:string;description:string}[]};
// Títulos vêm de lib/crm.ts (FOLLOWUP_TITLES via followupTasks) para o mapa
// nunca divergir da cadência do CRM.
const crmTitles=new Map(followupTasks('template-map',new Date('2026-01-01T12:00:00.000Z')).map((task,index)=>[FOLLOWUP_DAYS[index],task.title]));
const paramsFor=(day:number):{key:string;description:string}[]=>day===0
 ?[{key:'nome',description:'{{1}} primeiro nome do cliente'},{key:'linkProposta',description:'{{2}} link público somente-leitura da proposta'}]
 :[{key:'nome',description:'{{1}} primeiro nome do cliente'}];
export const FOLLOWUP_TEMPLATES:Record<number,FollowupTemplate>=Object.fromEntries(FOLLOWUP_DAYS.map(day=>[day,{
 day,
 crmTitle:crmTitles.get(day)||`Follow-up dia ${day}`,
 templateName:`coopsun_followup_dia${day}`,
 category:'UTILITY' as const,
 languageCode:'pt_BR' as const,
 params:paramsFor(day),
}]));
export type FollowupParams={nome:string;linkProposta?:string};
export function followupTemplateParams(day:number,values:FollowupParams):TemplateParam[]|null{
 const template=FOLLOWUP_TEMPLATES[day];
 if(!template)return null;
 const byKey:Record<string,string|undefined>={nome:values.nome,linkProposta:values.linkProposta};
 const params:TemplateParam[]=[];
 for(const param of template.params){
  const value=byKey[param.key]?.trim();
  if(!value)return null; // parâmetro obrigatório ausente: não envia template quebrado
  params.push({type:'text',text:value});
 }
 return params;
}
// Envia o follow-up do dia informado. Respeita a feature flag (via send.ts)
// e nunca lança: o chamador registra o resultado estruturado.
export async function sendFollowupTemplate(config:WhatsAppConfig,waId:string,day:number,values:FollowupParams):Promise<SendResult>{
 const template=FOLLOWUP_TEMPLATES[day];
 if(!template)return {ok:false,error:`Dia de follow-up sem template mapeado: ${day}.`};
 const params=followupTemplateParams(day,values);
 if(!params)return {ok:false,error:`Parâmetros obrigatórios ausentes para ${template.templateName}.`};
 return sendTemplate(config,waId,template.templateName,params,template.languageCode);
}
