import type {Metadata} from 'next';
import {env} from 'cloudflare:workers';
import {resolveShare} from '@/lib/proposal-share-server';
import type {ImportDB} from '@/lib/bill-import-server';
import PublicProposal,{PublicProposalUnavailable} from '@/app/public-proposal';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Proposta de energia solar · CoopSun',robots:{index:false,follow:false},referrer:'no-referrer'};
// Página pública somente-leitura acessada pelo token do link. Não exige login do Site;
// o token é a credencial. Link inválido, revogado ou expirado mostra a página neutra.
export default async function PublicProposalPage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 let resolved=null;
 try{if(env.DB)resolved=await resolveShare(env.DB as unknown as ImportDB,token);}catch{resolved=null;}
 if(!resolved)return <PublicProposalUnavailable/>;
 const settings={...resolved.settings,company:resolved.settings.company||'CoopSun Energy',representative:resolved.settings.representative||'Wanderson Targino'};
 // Mesmo código da apresentação interna; a validade conta da emissão do link.
 const code=`CS-${resolved.createdAt.slice(0,4)}-${resolved.proposalId.replace(/^bill_/,'').replace(/-/g,'').slice(0,8).toUpperCase()}`;
 return <PublicProposal p={resolved.proposal} settings={settings} code={code} date={resolved.issuedAt} updatedAt={resolved.proposalUpdatedAt}/>;
}
