import type {SolarInput} from './solar.ts';
import type {ImportDB} from './bill-import-server.ts';

// Retenção do texto integral da fatura (achado 15): o texto OCR completo (até
// 45 mil caracteres) só existe para a conferência da leitura. Depois de
// conferido, os campos estruturados extraídos (billAnalysis, billAnalyses,
// totais e consumo no topo do projeto) bastam para proposta, PDF, página
// pública e perfil do cliente — o texto bruto é apagado na gravação.
// Regra de segurança: só apaga quando a conferência está marcada E a leitura
// estruturada existe com consumo positivo; fora disso, preserva o texto.
// O texto continua visível na tela de revisão da importação (estado em
// memória) e pode ser recuperado reimportando o arquivo original da conta.
export function purgeReviewedBillText(p:SolarInput):SolarInput{
 const reviewed=!!p.billReviewed&&!!p.billAnalysis&&p.billAnalysis.consumption>0;
 if(!reviewed||!p.billText)return p;
 return {...p,billText:''};
}
export function billTextPurgeable(p:SolarInput):boolean{
 return !!p.billReviewed&&!!p.billAnalysis&&p.billAnalysis.consumption>0&&p.billText.length>0;
}
type Stored={id:string;owner_id:string;kind:string;payload:string;revision:number;created_at:string;updated_at:string};
// Expurgo pontual do texto integral de uma proposta já gravada (uso do dono /
// rotina futura de retenção). Nunca apaga a proposta nem o perfil do cliente;
// só o campo billText, e só quando os campos extraídos bastam (mesma regra
// do purgeReviewedBillText). Retorna se houve expurgo.
export async function purgeStoredBillText(db:ImportDB,owner:string,proposalId:string):Promise<{purged:boolean;reason:string}>{
 const row=await db.prepare("SELECT * FROM solar_records WHERE id=? AND owner_id=? AND kind='proposal'").bind(proposalId,owner).first<Stored>();
 if(!row)return {purged:false,reason:'Proposta não encontrada nesta conta.'};
 const data=JSON.parse(row.payload) as SolarInput;
 if(!billTextPurgeable(data))return {purged:false,reason:'Texto já ausente ou leitura ainda não conferida com consumo extraído.'};
 const cleaned=purgeReviewedBillText(data),now=new Date().toISOString();
 await db.prepare('UPDATE solar_records SET payload=?,revision=revision+1,updated_at=? WHERE id=? AND owner_id=? AND kind=? AND revision=?').bind(JSON.stringify(cleaned),now,proposalId,owner,'proposal',row.revision).all();
 return {purged:true,reason:'Texto integral da fatura apagado; campos extraídos preservados.'};
}
