'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {isRegistered} from '@/lib/registration-gate';

// Portão de cadastro das áreas internas do Portal (estudo, notícias,
// produtos): o mesmo marcador `coopsun_registrado` das ferramentas. Sem o
// marcador, a área mostra o convite para se cadastrar — o conteúdo fica
// atrás do cadastro. É portão de funil, não autenticação: a área privada
// (/app) continua sendo a única com login + PIN.
export default function PortalGated({title,description,children}:{title:string;description:string;children:React.ReactNode}){
 const [registered,setRegistered]=useState<boolean|null>(null);
 useEffect(()=>{
  setRegistered(isRegistered(typeof localStorage!=='undefined'?localStorage:undefined));
 },[]);
 if(registered===null)return <p role="status">Carregando…</p>;
 if(!registered){
  return <section className="card section-card" aria-label="Cadastre-se para acessar">
   <div className="section-heading"><div><h3>{title} — cadastre-se para acessar</h3><p>{description}</p></div></div>
   <p>Esta área é para quem está dentro do Portal. O cadastro é grátis, sem senha e leva menos de 1 minuto — depois dele, você acessa o estudo, as notícias e os produtos direto.</p>
   <div className="button-row"><Link className="btn primary" href="/cadastro">Cadastrar e acessar</Link><Link className="btn secondary" href="/">Voltar para a página inicial</Link></div>
  </section>;
 }
 return <>{children}</>;
}
