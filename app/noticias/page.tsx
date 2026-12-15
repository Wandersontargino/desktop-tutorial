import type {Metadata} from 'next';
import Link from 'next/link';
import PortalGated from '../portal-gated';
import {newsFeed} from '@/lib/news';

export const metadata:Metadata={
 title:'Notícias · CoopSun',
 description:'Notícias do Feed: energia solar, conta de luz, finanças do MEI, futebol, emprego e o dia a dia da semana — os lançamentos da CoopSun e o que sai no Feed.',
};

// Seção "Notícias" do Portal — feed estilo portal de notícias (manchete +
// fonte + data + link). Escopo desde 15/12/2026, por decisão do dono:
// TUDO do Feed, sem filtro por categoria. Atrás
// do portão de cadastro (o mesmo marcador das ferramentas): quem se
// cadastra recebe as notícias — nesta entrega, receber = ver as notícias
// dentro do Portal. Disparo em massa (WhatsApp/e-mail) NÃO construído — o
// projeto está em docs/noticias-envio-proximo-passo.md.
export default function NoticiasPage(){
 const feed=newsFeed();
 const [lead,...rest]=feed;
 return <main className="public-page">
  <header className="public-hero public-hero--small">
   <p className="public-eyebrow">CoopSun · Portal</p>
   <h1>Notícias</h1>
   <p>Energia solar, conta de luz, finanças do MEI, futebol, emprego e o dia a dia da semana: os lançamentos da CoopSun e tudo o que sai no Feed. Quem se cadastra recebe as notícias aqui no Portal.</p>
  </header>
  <PortalGated title="Notícias" description="As notícias são para quem está dentro do Portal. Cadastre-se para ler o feed.">
   <section className="public-section" aria-label="Manchete">
    <article className="news-lead">
     <small>{lead.kind==='coopsun'?'Da CoopSun':lead.label} · {lead.date}</small>
     <h2><a href={lead.url} target="_blank" rel="noreferrer">{lead.title}</a></h2>
     <p>{lead.summary}</p>
     <p><small>Fonte: {lead.source}</small></p>
    </article>
   </section>
   <section className="public-section" aria-label="Feed de notícias">
    <div className="news-feed">
     {rest.map(item=><article key={item.id}>
      <small>{item.kind==='coopsun'?'Da CoopSun':item.label} · {item.date}</small>
      <h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h3>
      <p>{item.summary}</p>
      <p><small>Fonte: {item.source}</small></p>
     </article>)}
    </div>
   </section>
   <section className="public-section">
    <p>Quer entender o que está por trás das notícias? <Link href="/estudo">Aprenda energia solar</Link> — e faça a <Link href="/simulador">Análise Gratuita da sua conta</Link>.</p>
   </section>
  </PortalGated>
  <footer className="public-footer">
   <p><Link href="/">Voltar para a página inicial</Link> · <Link href="/estudo">Aprenda energia solar</Link> · <Link href="/simulador">Análise Gratuita</Link> · <Link href="/produtos">Produtos</Link></p>
  </footer>
 </main>;
}
