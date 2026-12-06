import {newShareToken,shareTokenHash,isShareToken,shareExpired,publicProposalData} from './proposal-share.ts';
import type {ImportDB} from './bill-import-server.ts';
import type {SolarInput} from './solar.ts';

export class ShareFailure extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
type Stored={id:string;owner_id:string;kind:string;payload:string;revision:number;created_at:string;updated_at:string};
export type ShareInfo={proposalId:string;enabled:boolean;expiresAt:string|null;viewCount:number;lastViewedAt:string|null;createdAt:string;updatedAt:string};
type ShareRow={id:string;owner_id:string;proposal_id:string;token_hash:string;enabled:number;expires_at:string|null;view_count:number;last_viewed_at:string|null;created_at:string;updated_at:string};
const expose=(r:ShareRow):ShareInfo=>({proposalId:r.proposal_id,enabled:r.enabled===1,expiresAt:r.expires_at,viewCount:r.view_count,lastViewedAt:r.last_viewed_at,createdAt:r.created_at,updatedAt:r.updated_at});
async function requireProposal(db:ImportDB,owner:string,proposalId:string){
 const row=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(proposalId,owner).first<Stored>();
 if(!row)throw new ShareFailure('Proposta não encontrada nesta conta.',404);
 return row;
}
export async function getShare(db:ImportDB,owner:string,proposalId:string):Promise<ShareInfo|null>{
 const row=await db.prepare('SELECT * FROM proposal_shares WHERE owner_id=? AND proposal_id=?').bind(owner,proposalId).first<ShareRow>();
 return row?expose(row):null;
}
export async function listShares(db:ImportDB,owner:string):Promise<ShareInfo[]>{
 const rows=await db.prepare('SELECT * FROM proposal_shares WHERE owner_id=? LIMIT 5000').bind(owner).all<ShareRow>();
 return rows.results.map(expose);
}
// Cria ou regenera o link. O token em claro só aparece nesta resposta; regenerar invalida o anterior.
export async function createShare(db:ImportDB,owner:string,proposalId:string,expiresInDays:number|null){
 await requireProposal(db,owner,proposalId);
 const token=newShareToken(),hash=await shareTokenHash(token),now=new Date(),nowIso=now.toISOString();
 const expiresAt=expiresInDays?new Date(now.getTime()+expiresInDays*24*60*60*1000).toISOString():null;
 const existing=await db.prepare('SELECT * FROM proposal_shares WHERE owner_id=? AND proposal_id=?').bind(owner,proposalId).first<ShareRow>();
 if(existing){
  await db.prepare('UPDATE proposal_shares SET token_hash=?,enabled=1,expires_at=?,updated_at=? WHERE id=? AND owner_id=?').bind(hash,expiresAt,nowIso,existing.id,owner).all();
 }else{
  await db.prepare('INSERT INTO proposal_shares (id,owner_id,proposal_id,token_hash,enabled,expires_at,view_count,last_viewed_at,created_at,updated_at) VALUES (?,?,?,?,1,?,0,NULL,?,?)').bind(`share_${crypto.randomUUID()}`,owner,proposalId,hash,expiresAt,nowIso,nowIso).all();
 }
 const share=await getShare(db,owner,proposalId);
 return {token,share:share!};
}
export async function setShareEnabled(db:ImportDB,owner:string,proposalId:string,enabled:boolean){
 const existing=await getShare(db,owner,proposalId);
 if(!existing)throw new ShareFailure('Esta proposta ainda não tem link público.',404);
 await db.prepare('UPDATE proposal_shares SET enabled=?,updated_at=? WHERE owner_id=? AND proposal_id=?').bind(enabled?1:0,new Date().toISOString(),owner,proposalId).all();
 return (await getShare(db,owner,proposalId))!;
}
// Resolve o link público e registra a abertura. Qualquer estado inválido (token errado,
// link revogado/expirado, proposta arquivada ou removida) retorna null sem distinguir o motivo.
export async function resolveShare(db:ImportDB,token:string,now=new Date()){
 if(!isShareToken(token))return null;
 const hash=await shareTokenHash(token);
 const share=await db.prepare('SELECT * FROM proposal_shares WHERE token_hash=?').bind(hash).first<ShareRow>();
 if(!share||share.enabled!==1||shareExpired(share.expires_at,now))return null;
 const proposal=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(share.proposal_id,share.owner_id).first<Stored>();
 if(!proposal)return null;
 const data=JSON.parse(proposal.payload) as SolarInput;
 if(data.status==='Arquivada')return null;
 const viewedAt=now.toISOString();
 await db.batch([
  db.prepare('INSERT INTO proposal_views (id,share_id,proposal_id,viewed_at) VALUES (?,?,?,?)').bind(`view_${crypto.randomUUID()}`,share.id,share.proposal_id,viewedAt),
  db.prepare('UPDATE proposal_shares SET view_count=view_count+1,last_viewed_at=?,updated_at=? WHERE id=?').bind(viewedAt,viewedAt,share.id),
 ]);
 const settings=await db.prepare("SELECT * FROM solar_records WHERE owner_id=? AND kind='settings' LIMIT 1").bind(share.owner_id).first<Stored>();
 // Somente a identidade pública da marca vai para a página; padrões comerciais internos ficam fora.
 const raw=settings?JSON.parse(settings.payload) as Record<string,unknown>:{};
 const brand={company:String(raw.company||'CoopSun Energy'),tagline:String(raw.tagline||''),representative:String(raw.representative||''),phone:String(raw.phone||''),email:String(raw.email||''),cnpj:String(raw.cnpj||'')};
 return {proposal:publicProposalData(data),proposalId:share.proposal_id,createdAt:proposal.created_at,settings:brand,viewCount:share.view_count+1};
}
