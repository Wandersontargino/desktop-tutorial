import {calculate,type SolarInput} from './solar.ts';
import {purgeReviewedBillText} from './bill-retention.ts';
import {profileFromProject,fullDocument,normalizeUnit,type ClientProfile} from './client-project.ts';
// Nome sem acento, caixa ou espaços duplos: a conta Equatorial mascara o
// CPF e a UC nem sempre é extraída, então o nome é o último identificador
// que resta para não duplicar o perfil. Comparação exata após a dobra —
// homônimos caem no guarda de ambiguidade (409), nunca em mescla automática.
export function normalizeClientName(name:string){return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();}
const referenceKey=(ref:string)=>{const m=(ref||'').match(/^(\d{2})\/(\d{4})$/);return m?`${m[2]}-${m[1]}`:'';};
// Enriquece o perfil reutilizado sem sobrescrever o contato: soma a UC nova,
// preenche documento/contato/cidade só quando vazios e avança a última
// fatura só quando a conta importada é mais recente (nunca regride).
function mergeProfile(old:ClientProfile,fresh:ClientProfile):ClientProfile{
 const units=Array.from(new Set([...(old.consumerUnits||[]).map(normalizeUnit),...fresh.consumerUnits].filter(Boolean)));
 const incoming=referenceKey(fresh.lastBillReference),stored=referenceKey(old.lastBillReference);
 const newer=!stored||(incoming!==''&&incoming>stored);
 return {...old,document:old.document||fresh.document,identityDocument:old.identityDocument||fresh.identityDocument,phone:old.phone||fresh.phone,email:old.email||fresh.email,city:old.city||fresh.city,address:old.address||fresh.address,consumerUnits:units,distributor:old.distributor||fresh.distributor,classification:old.classification||fresh.classification,...(newer?{lastBillReference:fresh.lastBillReference,lastBillTotal:fresh.lastBillTotal,recurringBillTotal:fresh.recurringBillTotal,lastConsumption:fresh.lastConsumption,averageConsumption:fresh.averageConsumption,peakConsumption:Math.max(old.peakConsumption||0,fresh.peakConsumption),sourceFileName:fresh.sourceFileName}:{})};
}
type Stored={id:string;owner_id:string;kind:string;payload:string;revision:number;created_at:string;updated_at:string};
type Statement={bind(...values:unknown[]):Statement;first<T=Record<string,unknown>>():Promise<T|null>;all<T=Record<string,unknown>>():Promise<{results:T[]}>};
type BatchResult={meta:{changes?:number}};
export type ImportDB={prepare(sql:string):Statement;batch(statements:Statement[]):Promise<BatchResult[]>};
export class ImportFailure extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
const expose=(r:Stored)=>({id:r.id,kind:r.kind,data:JSON.parse(r.payload),revision:r.revision,createdAt:r.created_at,updatedAt:r.updated_at});
async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(v=>v.toString(16).padStart(2,'0')).join('');}
export async function createClientAndProject(db:ImportDB,owner:string,requestId:string,input:SolarInput){
 const proposalId=`bill_${requestId}`;
 const replay=async()=>{const proposal=await db.prepare('SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind=?').bind(proposalId,owner,'proposal').first<Stored>();if(!proposal)return null;const clientId=(JSON.parse(proposal.payload) as SolarInput).clientId;const client=await db.prepare('SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind=?').bind(clientId,owner,'client').first<Stored>();if(!client)throw new ImportFailure('O perfil vinculado não foi encontrado. Recarregue a base.',409);return {proposal:expose(proposal),client:expose(client),reusedClient:true,replayed:true};};
 const prior=await replay();if(prior)return prior;
 if(!input.billReviewed||!input.billFileName||!input.billAnalysis)throw new ImportFailure('Confira a leitura da fatura antes de criar o perfil.');
 const profile=profileFromProject(input);if(!profile.name)throw new ImportFailure('Informe o nome do titular.');
 const document=fullDocument(profile.document),unit=normalizeUnit(input.consumerUnit);
 const matches=await db.prepare("SELECT * FROM solar_records WHERE owner_id=? AND kind='client' AND ((?<>'' AND json_extract(payload,'$.identityDocument')=?) OR (?<>'' AND EXISTS(SELECT 1 FROM json_each(solar_records.payload,'$.consumerUnits') WHERE value=?))) LIMIT 2").bind(owner,document,document,unit,unit).all<Stored>();
 if(matches.results.length>1)throw new ImportFailure('Mais de um perfil corresponde à conta. Revise os cadastros em Clientes antes de importar.',409);
 let existing=matches.results[0];
 if(existing){const old=JSON.parse(existing.payload) as ClientProfile;if(document&&old.identityDocument&&document!==old.identityDocument)throw new ImportFailure('A unidade consumidora já está associada a outro CPF/CNPJ. Revise o perfil antes de importar.',409);}
 if(!existing){
  // Fallback por nome exato (defeito 14/12/2026 — perfil duplicado da
  // Gizele): a chave forte falha quando o perfil guardado não tem UC nem
  // CPF completo (conta Equatorial mascara o CPF; UC nem sempre extraída)
  // e a conta importada também não traz a chave. O nome é a única ponte
  // que resta; sem ele, cada importação criava um perfil novo em silêncio.
  // Busca por id+nome e dobra em JS: o D1/SQLite não dobra acento.
  const nameRows=await db.prepare("SELECT id,json_extract(payload,'$.name') AS name FROM solar_records WHERE owner_id=? AND kind='client'").bind(owner).all<{id:string;name:string}>();
  const folded=normalizeClientName(profile.name);
  const named=nameRows.results.filter(r=>r.name&&normalizeClientName(r.name)===folded);
  if(named.length>1)throw new ImportFailure('Mais de um perfil com o mesmo nome. Revise os cadastros em Clientes antes de importar.',409);
  if(named.length===1){
   const row=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='client'").bind(named[0].id,owner).first<Stored>();
   if(row){
    const old=JSON.parse(row.payload) as ClientProfile;
    if(document&&old.identityDocument&&document!==old.identityDocument)throw new ImportFailure('O nome coincide, mas o CPF/CNPJ diverge do perfil existente. Revise o perfil antes de importar.',409);
    if(unit&&(old.consumerUnits||[]).length&&!(old.consumerUnits||[]).map(normalizeUnit).includes(unit))throw new ImportFailure('O nome coincide, mas a unidade consumidora diverge do perfil existente. Revise o perfil antes de importar.',409);
    existing=row;
   }
  }
 }
 const identity=unit?`uc:${unit}`:document?`doc:${document}`:`import:${requestId}`;
 const clientId=existing?.id||`client_${(await digest(`${owner}|${identity}`)).slice(0,40)}`;
 const count=await db.prepare('SELECT COUNT(*) AS count FROM solar_records WHERE owner_id=?').bind(owner).first<{count:number}>();
 if((count?.count||0)+(existing?1:2)>5000)throw new ImportFailure('Limite de registros atingido. Exporte e organize sua base.',400);
 const now=new Date().toISOString(),proposal=purgeReviewedBillText({...input,clientId,status:'Rascunho'});
 calculate(proposal);
 // Na reutilização o perfil é enriquecido (UC nova, CPF quando surge, última
 // fatura quando mais recente) em vez de descartado: antes, o INSERT com
 // ON CONFLICT DO NOTHING mantinha o perfil original congelado na fatura
 // antiga — o cartão continuaria mostrando 08/2025 mesmo após importar
 // 10/2026. O projeto sugerido continua sendo criado (comportamento
 // anunciado na tela e na notificação; a leitura detalhada da conta só
 // persiste dentro do payload da proposta).
 const merged=existing?mergeProfile(JSON.parse(existing.payload) as ClientProfile,profile):profile;
 const statements=[existing
  ?db.prepare('UPDATE solar_records SET payload=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND kind=?').bind(JSON.stringify(merged),now,clientId,owner,'client')
  :db.prepare('INSERT INTO solar_records (id,owner_id,kind,payload,revision,created_at,updated_at) VALUES (?,?,?,?,1,?,?) ON CONFLICT(id) DO NOTHING').bind(clientId,owner,'client',JSON.stringify(profile),now,now),
  db.prepare("INSERT INTO solar_records (id,owner_id,kind,payload,revision,created_at,updated_at) SELECT ?,?,'proposal',?,1,?,? WHERE EXISTS(SELECT 1 FROM solar_records WHERE id=? AND owner_id=? AND kind='client' AND (?='' OR COALESCE(json_extract(payload,'$.identityDocument'),'') IN ('',?)))").bind(proposalId,owner,JSON.stringify(proposal),now,now,clientId,owner,document,document)];
 try{const result=await db.batch(statements);if(!result[1]?.meta.changes)throw new ImportFailure('Os dados da unidade consumidora precisam de revisão. Nenhum projeto foi criado.',409);}catch(error){const done=await replay();if(done)return done;throw error;}
 const done=await replay();if(!done)throw new ImportFailure('Não foi possível confirmar a gravação. Tente novamente com a mesma importação.',503);
 return {...done,replayed:false,reusedClient:!!existing};
}
