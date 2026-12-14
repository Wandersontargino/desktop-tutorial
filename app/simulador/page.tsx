import type {Metadata} from 'next';
import Link from 'next/link';
import PublicSimulator from './public-simulator';

export const metadata:Metadata={
 title:'Análise Gratuita da sua conta · CoopSun',
 description:'Simule quanto a sua conta de luz pode cair com energia solar em Ananindeua e Grande Belém. Estimativa gratuita: cadastre-se e use as ferramentas.',
};
export default function SimuladorPage(){
 return <main className="public-page">
  <header className="public-hero public-hero--small">
   <p className="public-eyebrow">CoopSun · Energia solar</p>
   <h1>Análise Gratuita da sua conta</h1>
   <p>Quanto a sua conta de luz pode cair com energia solar? Faça a conta com os seus números — é grátis: cadastre-se e use as ferramentas gratuitas, sem compromisso.</p>
  </header>
  <PublicSimulator/>
  <p className="public-note">Os valores são estimativas a partir da tarifa de referência da Equatorial Pará (R$ 1,326789/kWh) e do Fio B da transição (2026 60%, 2027 75%, 2028 90%). A confirmação é na fatura e na vistoria. <Link href="/">Voltar para a página inicial</Link> · <a href="/cadastro">Cadastre-se</a> · <Link href="/estudo">Aprenda energia solar</Link> · <Link href="/noticias">Notícias</Link> · <Link href="/produtos">Produtos</Link></p>
 </main>;
}
