import type {Metadata} from 'next';
import {Sun,MessageCircle,ArrowRight} from 'lucide-react';
import PublicSimulator from './simulador/public-simulator';

export const metadata:Metadata={
 title:'CoopSun · Energia solar com as contas claras',
 description:'Energia solar em Ananindeua e Grande Belém: projetos completos, limpeza e manutenção. Faça a Análise Gratuita da sua conta e veja quanto ela pode cair.',
};

// Home pública — sem login. A área privada (propostas, clientes, documentos)
// vive em /app, com requireOwnerUser. Nenhum dado de cliente, proposta ou
// documento aparece aqui: só conteúdo público e links já publicados e
// verificados (fontes em docs/frente-publica-fase-2.md).
const HUB=[
 {kind:'Instagram · Reel',date:'14/12/2026',title:'7 coisas que uma IA faz pela CoopSun',desc:'Sete coisas que uma IA faz pela CoopSun, com o placar honesto: zero leads, zero propostas enviadas, zero vendas.',url:'https://www.instagram.com/reel/Dg4xhuVsPpJ/'},
 {kind:'YouTube · vídeo longo',date:'14/12/2026',title:'Fio B a 75% em 2027: quanto sobra da sua economia com solar?',desc:'Conta ano a ano, com o caso verificado de Ananindeua e a ECR como estimativa preliminar.',url:'https://youtu.be/rLj50jEUB6I'},
 {kind:'Instagram · Reel',date:'13/12/2026',title:'Ar ligado 24h: quantas placas?',desc:'Ar de 12.000 BTUs ligado o dia todo ≈ 168 kWh/mês: 3 placas, com a conta no vídeo.',url:'https://www.instagram.com/reel/Dgmx9LDTfZn/'},
 {kind:'YouTube · Short',date:'13/12/2026',title:'Ar-condicionado ligado 24h: quantas placas solares precisa?',desc:'A mesma conta do Reel, em formato curto.',url:'https://youtube.com/shorts/IM5qRTzRz50'},
 {kind:'Facebook · Reel',date:'14/12/2026',title:'Ar ligado 24h: quantas placas seguram essa conta?',desc:'Espelho do Reel no Facebook da CoopSun.',url:'https://www.facebook.com/reel/2038506273503100'},
 {kind:'Instagram · Reel',date:'14/12/2026',title:'Curiosidades: R$ 9,55 por mês para ficar desligado',desc:'Quanto custa deixar os aparelhos em stand-by — e o que fazer a respeito.',url:'https://www.instagram.com/reel/Dg7ueY_AiEh/'},
 {kind:'Instagram · Carrossel',date:'14/12/2026',title:'Prova real: a conta antes e depois do solar',desc:'Serviço real da CoopSun, com as contas de verdade — peça 1 da série.',url:'https://www.instagram.com/p/Dg71mFSkRLb/'},
];

export default function Home(){
 return <main className="public-page">
  <header className="public-hero">
   <p className="public-eyebrow"><Sun size={16}/> CoopSun · Energia solar · Ananindeua e Grande Belém</p>
   <h1>Energia solar com as contas claras.</h1>
   <p>Projetos completos para casas e comércios, limpeza e manutenção de sistemas. Antes de qualquer proposta, a conta é feita com os seus números — e mostrada.</p>
   <div className="button-row">
    <a className="btn primary" href="#simulador">Análise Gratuita da conta <ArrowRight size={16}/></a>
    <a className="btn whatsapp" href="https://wa.me/5591988881609?text=Ol%C3%A1%2C%20CoopSun!%20Quero%20conversar%20sobre%20energia%20solar." target="_blank" rel="noreferrer"><MessageCircle size={16}/>Falar no WhatsApp</a>
    <a className="btn secondary" href="/cadastro">Cadastre-se e acesse as ferramentas gratuitas</a>
   </div>
  </header>

  <section className="public-section" id="simulador">
   <PublicSimulator compact/>
  </section>

  <section className="public-section">
   <h2>Um caso de verdade, com a conta na mão</h2>
   <p>Em Ananindeua, uma casa de 409 kWh/mês pagava <strong>R$ 613,86</strong> e passou a pagar <strong>R$ 131,02</strong> com solar — economia de <strong>R$ 482,83/mês</strong>. É um exemplo real, com fatura, não uma promessa: cada casa tem o seu número, e a simulação acima usa o seu.</p>
   <p className="hint">Tarifa efetiva de referência da Equatorial Pará: R$ 1,326789/kWh. Fio B da transição (Lei 14.300/2022): 2026 60%, 2027 75%, 2028 90%; a partir de 2029, a regra é definida pela ANEEL.</p>
  </section>

  <section className="public-section">
   <h2>O que a CoopSun faz</h2>
   <div className="public-cards">
    <div><h3>Projetos completos</h3><p>Dimensionamento, equipamentos, instalação e homologação — o sistema inteiro, com a projeção da conta antes e depois. A instalação é executada por parceiros técnicos; a CoopSun é a frente comercial e acompanha o projeto.</p></div>
    <div><h3>Limpeza e manutenção</h3><p>Limpeza e revisão de sistemas já instalados — o serviço avulso da CoopSun. Placa suja gera menos: a manutenção é também o caminho para descobrir se o sistema está entregando o que deveria.</p></div>
    <div><h3>Como funciona o solar</h3><p>O sistema gera de dia e compensa o que você retira da rede. Sobre a energia compensada incide o Fio B (parcela do fio da distribuidora), que cresce ano a ano até 2028. Por isso a conta com solar nunca é zero — e por isso a simulação mostra cada parcela, em vez de prometer economia garantida.</p></div>
   </div>
  </section>

  <section className="public-section">
   <h2>Dentro do Portal</h2>
   <p>Cadastre-se (grátis, sem senha) e acesse o estudo, as notícias e as indicações de produtos — e fale com a Muse, a atendente virtual da CoopSun.</p>
   <div className="public-cards">
    <div><h3><a href="/estudo">Escola CoopSun</a></h3><p>O lugar para tirar as suas dúvidas: como funciona, o que é o Fio B, a Lei 14.300/2022, a Tarifa Hora Certa — e um glossário de termos e siglas da conta de luz, em linguagem simples, só com o que está verificado em fonte oficial.</p></div>
    <div><h3><a href="/noticias">Notícias</a></h3><p>Os lançamentos da CoopSun e o que sai de oficial sobre energia solar e mercado elétrico, num feed só.</p></div>
    <div><h3><a href="/produtos">Produtos que a gente indica</a></h3><p>Equipamentos elétricos e ferramentas com os nossos links de afiliado do Mercado Livre — só links verificados, marcados como publicidade.</p></div>
   </div>
  </section>

  <section className="public-section">
   <h2>Novidades e produções</h2>
   <p>Vídeos e carrosséis já publicados pela CoopSun — cada link abre o conteúdo original.</p>
   <div className="public-hub">
    {HUB.map(item=><article key={item.url}>
     <small>{item.kind} · {item.date}</small>
     <h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h3>
     <p>{item.desc}</p>
    </article>)}
   </div>
   <p>Siga a CoopSun: <a href="https://www.instagram.com/coopsunenergiasolar/" target="_blank" rel="noreferrer">@coopsunenergiasolar</a> · <a href="https://www.instagram.com/curiosidadesdeenergia/" target="_blank" rel="noreferrer">@curiosidadesdeenergia</a> · fundador <a href="https://www.instagram.com/wanderson.targino/" target="_blank" rel="noreferrer">@wanderson.targino</a></p>
  </section>

  <footer className="public-footer">
   <p><strong>CoopSun Energia Solar</strong> · Ananindeua e Grande Belém · WhatsApp (91) 98888-1609</p>
   <p><a href="/simulador">Análise Gratuita</a> · <a href="/cadastro">Cadastre-se</a> · <a href="/estudo">Aprenda energia solar</a> · <a href="/noticias">Notícias</a> · <a href="/produtos">Produtos</a> · <a href="/app">Área interna</a></p>
  </footer>
 </main>;
}
