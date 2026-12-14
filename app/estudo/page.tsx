import type {Metadata} from 'next';
import Link from 'next/link';
import PortalGated from '../portal-gated';
import {STUDY_TOPICS} from '@/lib/study';
import {GLOSSARY_ENTRIES, GLOSSARY_INTRO_QUESTIONS, BILL_FOUR_PARTS, glossaryByCategory} from '@/lib/glossary';

export const metadata:Metadata={
 title:'Escola CoopSun · Aprenda energia solar',
 description:'A Escola CoopSun é o lugar para tirar as suas dúvidas sobre energia solar e sobre a sua conta de luz: como funciona, o que é o Fio B, a Lei 14.300/2022, a Tarifa Hora Certa e um glossário de termos e siglas em linguagem simples.',
};

// Escola CoopSun — a área de estudo do Portal, DENTRO do Portal, atrás do
// portão de cadastro (o mesmo marcador das ferramentas). Tópicos em
// linguagem simples, só com afirmações verificadas em fonte oficial
// (Planalto, ANEEL) — fontes em docs/area-estudo-fontes.md — e o
// glossário de termos e siglas em tom de pergunta, como quem abre a
// conta com a pessoa ("Você sabe o que é CIP? Você sabe o que é PIS?
// Você sabe o que é PASEP? Você sabe o que é GD? GD II?") — fontes em
// docs/glossario-escola-fontes.md. Não promete efeito da Hora Certa; o
// ECR não entra (estimativa preliminar).
export default function EstudoPage(){
 const conta = glossaryByCategory('conta');
 const solar = glossaryByCategory('solar');
 return <main className="public-page">
  <header className="public-hero public-hero--small">
   <p className="public-eyebrow">CoopSun · Escola</p>
   <h1>Escola CoopSun</h1>
   <p>O lugar para tirar as suas dúvidas sobre energia solar e sobre a sua conta de luz. Abra a conta com a gente: você sabe o que você paga hoje? Cada termo abaixo responde a uma pergunta, para não restar nenhuma dúvida.</p>
  </header>
  <PortalGated title="Escola CoopSun" description="A Escola é para quem está dentro do Portal. Cadastre-se para ler os tópicos e o glossário.">
   {STUDY_TOPICS.map(t=><section key={t.id} id={t.id} className="public-section">
    <h2>{t.title}</h2>
    <p><strong>{t.intro}</strong></p>
    {t.paragraphs.map((p,i)=><p key={i}>{p}</p>)}
    {t.productions.length>0&&<div className="public-hub">
     {t.productions.map(p=><article key={p.url}><small>Produção da CoopSun</small><h3><a href={p.url} target="_blank" rel="noreferrer">{p.label}</a></h3></article>)}
    </div>}
   </section>)}
   <section className="public-section" id="glossario">
    <h2>Termos e siglas: tire todas as suas dúvidas</h2>
    <p><strong>{GLOSSARY_INTRO_QUESTIONS}</strong></p>
    <p>Cada cartão abaixo responde a uma dessas perguntas, em linguagem simples, com onde o termo aparece na conta e um exemplo. Se ainda restar alguma dúvida, fale com a Muse, a atendente virtual do Portal.</p>
    <article className="glossary-four-parts">
     <h3>A sua conta tem 4 partes</h3>
     <ol>
      {BILL_FOUR_PARTS.map(b=><li key={b.part}><strong>{b.part}:</strong> {b.what}</li>)}
     </ol>
     <p>Some as 4 partes e chega no total a pagar. A bandeira, quando não é verde, soma um adicional.</p>
    </article>
    <h3>Na sua conta</h3>
    <div className="public-hub">
     {conta.map(e=><article key={e.id} id={`termo-${e.id}`}>
      <small>Na sua conta</small>
      <h3>{e.term} — {e.fullName}</h3>
      <p><strong>{e.question}</strong></p>
      <p>{e.answer}</p>
      {e.formula&&<p className="glossary-formula">{e.formula}</p>}
      {e.whereOnBill&&<p className="bill-line">{e.whereOnBill}</p>}
      <p><strong>Exemplo:</strong> {e.example}</p>
     </article>)}
    </div>
    <h3>No mundo solar</h3>
    <div className="public-hub">
     {solar.map(e=><article key={e.id} id={`termo-${e.id}`}>
      <small>No mundo solar</small>
      <h3>{e.term} — {e.fullName}</h3>
      <p><strong>{e.question}</strong></p>
      <p>{e.answer}</p>
      {e.formula&&<p className="glossary-formula">{e.formula}</p>}
      {e.whereOnBill&&<p className="bill-line">{e.whereOnBill}</p>}
      <p><strong>Exemplo:</strong> {e.example}</p>
     </article>)}
    </div>
   </section>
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
