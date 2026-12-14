import type {Metadata} from 'next';
import Link from 'next/link';
import PortalGated from '../portal-gated';
import {AFFILIATE_PRODUCTS,AFFILIATE_DISCLOSURE} from '@/lib/products';

export const metadata:Metadata={
 title:'Produtos · CoopSun',
 description:'Equipamentos elétricos e ferramentas com os links de afiliado do Mercado Livre da CoopSun — só links verificados, marcados como publicidade.',
};

// Seção "Produtos" do Portal — equipamentos elétricos e ferramentas com OS
// NOSSOS links de afiliado do Mercado Livre. Atrás do portão de cadastro
// (o mesmo marcador das ferramentas). REGRA DURA: só links verificados —
// produto sem link verificado entra como "link pendente", sem link.
// Todo link é exibido com #publi / "link de afiliado", como no piloto.
export default function ProdutosPage(){
 return <main className="public-page">
  <header className="public-hero public-hero--small">
   <p className="public-eyebrow">CoopSun · Portal</p>
   <h1>Produtos que a gente indica</h1>
   <p>Equipamentos elétricos e ferramentas que aparecem nos vídeos da CoopSun — com os nossos links de afiliado do Mercado Livre. {AFFILIATE_DISCLOSURE}.</p>
  </header>
  <PortalGated title="Produtos" description="Os produtos são para quem está dentro do Portal. Cadastre-se para ver as indicações.">
   <section className="public-section">
    <div className="public-hub">
     {AFFILIATE_PRODUCTS.map(p=><article key={p.id}>
      <small>Indicação da CoopSun · {AFFILIATE_DISCLOSURE}</small>
      <h3>{p.name}</h3>
      <p>{p.description}</p>
      {p.videoUrl&&<p><a href={p.videoUrl} target="_blank" rel="noreferrer">Ver o vídeo: {p.videoLabel}</a></p>}
      {p.status==='publicado'&&p.affiliateUrl
       ?<p><a className="btn primary" href={p.affiliateUrl} target="_blank" rel="noreferrer">Ver no Mercado Livre</a></p>
       :<p><strong>Link pendente</strong> — o link de afiliado deste produto ainda não foi verificado.</p>}
     </article>)}
    </div>
    <p className="hint">Os preços estão na página do Mercado Livre — aqui só vai o link verificado. Comprando pelo link, você apoia o canal sem pagar nada a mais.</p>
   </section>
   <section className="public-section">
    <p>Quer economizar na conta de verdade? <Link href="/simulador">Faça a Análise Gratuita</Link> — ou <Link href="/estudo">aprenda energia solar</Link>.</p>
   </section>
  </PortalGated>
  <footer className="public-footer">
   <p><Link href="/">Voltar para a página inicial</Link> · <Link href="/estudo">Aprenda energia solar</Link> · <Link href="/noticias">Notícias</Link> · <Link href="/simulador">Análise Gratuita</Link></p>
  </footer>
 </main>;
}
