// Envio de mensagens pela Graph API oficial da Meta (fetch direto).
//
// Escolha documentada: a dependência meta-cloud-api@3.14.0 está instalada, mas
// o entry "import" do pacote usa Buffer (global do Node) em trechos do bundle,
// o que é risco desnecessário no runtime de Workers. O envio aqui usa fetch
// direto à Graph API: poucas linhas, auditável, sem dependência de runtime.
// Ver coopsun-kb/28-whatsapp-api-integracao.md.
//
// Regras: a feature flag manda — sem WHATSAPP_API_ENABLED='true' nada é
// enviado. Erros da API voltam estruturados; estas funções nunca lançam.
import {GRAPH_API_BASE,canSend,type WhatsAppConfig} from './config.ts';

export type SendResult={ok:boolean;skipped?:'disabled'|'not-configured';status?:number;messageId?:string;error?:string};
type FetchLike=(url:string,init:{method:string;headers:Record<string,string>;body:string})=>Promise<{status:number;json():Promise<unknown>}>;
const defaultFetch:FetchLike=(url,init)=>fetch(url,init);

async function postMessage(config:WhatsAppConfig,payload:Record<string,unknown>,fetchFn:FetchLike):Promise<SendResult>{
 if(!config.enabled)return {ok:false,skipped:'disabled'};
 if(!canSend(config))return {ok:false,skipped:'not-configured',error:'WHATSAPP_ACCESS_TOKEN ou WHATSAPP_PHONE_NUMBER_ID ausente.'};
 try{
  const response=await fetchFn(`${GRAPH_API_BASE}/${config.phoneNumberId}/messages`,{
   method:'POST',
   headers:{'Content-Type':'application/json',Authorization:`Bearer ${config.accessToken}`},
   body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',...payload}),
  });
  let data:Record<string,unknown>={};
  try{const parsed=await response.json();if(parsed&&typeof parsed==='object')data=parsed as Record<string,unknown>;}catch{/* corpo não-JSON: o status HTTP decide */}
  if(response.status>=200&&response.status<300){
   const messages=Array.isArray(data.messages)?data.messages:[];
   const first=messages[0]&&typeof messages[0]==='object'?messages[0] as Record<string,unknown>:{};
   return {ok:true,status:response.status,messageId:typeof first.id==='string'?first.id:''};
  }
  const apiError=data.error&&typeof data.error==='object'?data.error as Record<string,unknown>:{};
  const detail=[apiError.code,apiError.message].filter(v=>v!==undefined&&v!=='').join(' · ');
  return {ok:false,status:response.status,error:detail||`Graph API respondeu ${response.status}.`};
 }catch(error){
  return {ok:false,error:error instanceof Error?error.message:'Falha de rede ao chamar a Graph API.'};
 }
}
// Texto livre: só dentro da janela de atendimento de 24h aberta pelo cliente.
export function sendText(config:WhatsAppConfig,waId:string,text:string,fetchFn:FetchLike=defaultFetch):Promise<SendResult>{
 return postMessage(config,{to:waId,type:'text',text:{body:text}},fetchFn);
}
export type TemplateParam={type:'text';text:string};
// Template aprovado pela Meta: único caminho fora da janela de 24h.
export function sendTemplate(config:WhatsAppConfig,waId:string,templateName:string,params:TemplateParam[],languageCode='pt_BR',fetchFn:FetchLike=defaultFetch):Promise<SendResult>{
 const components=params.length?[{type:'body',parameters:params}]:[];
 return postMessage(config,{to:waId,type:'template',template:{name:templateName,language:{code:languageCode},components}},fetchFn);
}
