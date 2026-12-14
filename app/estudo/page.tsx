import type {Metadata} from 'next';
import Link from 'next/link';
import PortalGated from '../portal-gated';
import {STUDY_TOPICS} from '@/lib/study';

export const metadata:Metadata={
 title:'Aprenda energia solar · CoopSun',
 description:'Como funciona a energia solar, o que é o Fio B, a Lei 14.300/2022 e a Tarifa Hora Certa — em linguagem simples, só com o que está verificado em fonte oficial.',
};

// Área de estudo "Aprenda energia solar" — DENTRO do Portal, atrás do
// portão de cadastro (o mesmo marcador das ferramentas). Conteúdo em
// linguagem simples, só com afirmações verificadas em fonte oficial
// (Planalto, ANEEL) — fontes em docs/area-estudo-fontes.md. Não promete
// efeito da Hora Certa; o ECR não entra (estimativa preliminar).
export default function EstudoPage(){
 return <main className="public-page">
  <header className="public-hero public-hero--small">
   <p className="public-eyebrow">CoopSun · Portal</p>
   <h1>Aprenda energia solar</h1>
   <p>Como funciona, o que é o Fio B, o que diz a lei e o que já é oficial sobre a Tarifa Hora Certa — em linguagem simples, sem promessa.</p>
  </header>
  <PortalGated title="Aprenda energia solar" description="O estudo é para quem está dentro do Portal. Cadastre-se para ler os tópicos.">
   {STUDY_TOPICS.map(t=><section key={t.id} id={t.id} className="public-section">
    <h2>{t.title}</h2>
    <p><strong>{t.intro}</strong></p>
    {t.paragraphs.map((p,i)=><p key={i}>{p}</p>)}
    {t.productions.length>0&&<div className="public-hub">
     {t.productions.map(p=><article key={p.url}><small>Produção da CoopSun</small><h3><a href={p.url} target="_blank" rel="noreferrer">{p.label}</a></h3></article>)}
    </div>}
   </section>)}
   <section className="public-section">
    <h2>Quer ver quanto a sua conta pode cair?</h2>
    <p>Faça a Análise Gratuita com os seus números — ou fale com a Muse, a atendente virtual do Portal.</p>
    <div className="button-row"><Link className="btn primary" href="/simulador">Fazer a Análise Gratuita</Link><Link className="btn secondary" href="/noticias">Ver as notícias</Link></div>
   </section>
  </PortalGated>
  <footer className="public-footer">
   <p><Link href="/">Voltar para a página inicial</Link> · <Link href="/simulador">Análise Gratuita</Link> · <Link href="/noticias">Notícias</Link> · <Link href="/produtos">Produtos</Link></p>
  </footer>
 </main>;
}
