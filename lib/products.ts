// Seção "Produtos" do Portal — equipamentos elétricos e ferramentas com
// OS NOSSOS links de afiliado do Mercado Livre (perfil "Curiosidades de
// Energia").
//
// REGRA DURA: publicar SOMENTE links de afiliado já verificados e nossos.
// Os 6 links abaixo foram conferidos nos arquivos do piloto Curiosidades
// (files/afiliados-aplicacao-pronta.md §4/§5): verificação somente-leitura
// de 07/12/2026 (os 6 abrem no perfil social do afiliado, com o produto em
// destaque e botão "Ir para produto"), lista pública "Curiosidades de
// Energia" com os 6 produtos reconferida em 08/12/2026, e comentários
// fixados verificados — Tapo P110 em 09/12 e 14/12, iCLAMPER Energia 5 em
// 11/12. NUNCA inventar um link meli.la nem um link de produto: produto
// sem link verificado entra com status 'link_pendente' e SEM link.
// Preços NÃO são publicados aqui (os valores de 07/12 estão defasados; o
// preço atual está na página do Mercado Livre).
//
// Vídeos: SÓ vídeos reais e verificados, um por produto, no formato do
// Reel 1A do piloto (vídeo + produto + link). Vídeo sem link verificado
// não entra. O Reel Raio (iCLAMPER Energia 5) foi publicado e verificado
// em 11/12/2026; os demais produtos ainda não têm Reel publicado — por
// isso ficam sem vídeo até o lançamento ser confirmado.
// Marcação: todo link de afiliado é exibido com "#publi · link de afiliado".
import {VERIFIED_HUB_URLS} from './portal-links.ts';

// Vídeos de produto verificados (Reel 1A está no hub; o Reel Raio é
// produção verificada do piloto Curiosidades, publicada em 11/12/2026).
export const VERIFIED_PRODUCT_VIDEOS=new Set([
 ...VERIFIED_HUB_URLS,
 'https://www.instagram.com/reel/Dg0AGJLii2a/',
]);

export const AFFILIATE_DISCLOSURE='#publi · link de afiliado — se você comprar por ele, apoia o canal sem pagar nada a mais';

export type AffiliateProduct={
 id:string;
 name:string;
 description:string;
 status:'publicado'|'link_pendente';
 affiliateUrl:string|null;
 videoUrl:string|null;
 videoLabel:string|null;
};

function product(p:AffiliateProduct):AffiliateProduct{
 if(p.status==='publicado'){
  if(!p.affiliateUrl||!/^https:\/\/meli\.la\/[A-Za-z0-9]+$/.test(p.affiliateUrl))throw new Error(`Produto publicado sem link de afiliado verificado: ${p.name}`);
 }else if(p.affiliateUrl!==null){
  throw new Error(`Produto com link pendente não pode ter link: ${p.name}`);
 }
 if(p.videoUrl&&!VERIFIED_PRODUCT_VIDEOS.has(p.videoUrl))throw new Error(`Vídeo de produto não verificado: ${p.name}`);
 return p;
}

export const AFFILIATE_PRODUCTS:AffiliateProduct[]=[
 product({id:'tapo-p110',name:'Tomada inteligente TP-Link Tapo P110',description:'Liga e desliga aparelhos pelo celular e corta o stand-by — o "vampiro da sua conta". No Reel 1A, o stand-by custa R$ 9,55 por mês para ficar desligado.',status:'publicado',affiliateUrl:'https://meli.la/1e127Kj',videoUrl:'https://www.instagram.com/reel/Dg7ueY_AiEh/',videoLabel:'Reel 1A: R$ 9,55 por mês para ficar desligado'}),
 product({id:'iclamper-energia-5',name:'Protetor contra surtos iCLAMPER Energia 5',description:'Proteção contra raios e surtos na tomada — o raio não avisa. Para os aparelhos que ficam ligados o tempo todo.',status:'publicado',affiliateUrl:'https://meli.la/1D21Tb1',videoUrl:'https://www.instagram.com/reel/Dg0AGJLii2a/',videoLabel:'Reel Raio: proteção contra surtos'}),
 product({id:'tuya-ty63',name:'Medidor de energia Tuya TY63',description:'Medidor para acompanhar o consumo em tempo real e descobrir onde a conta está pesando.',status:'publicado',affiliateUrl:'https://meli.la/2seoSvt',videoUrl:null,videoLabel:null}),
 product({id:'iclamper-pocket-fit',name:'Protetor iCLAMPER Pocket Fit',description:'Protetor compacto contra surtos, para quem aluga ou quer proteger um aparelho só.',status:'publicado',affiliateUrl:'https://meli.la/2oZQsWa',videoUrl:null,videoLabel:null}),
 product({id:'painel-dobravel-30w',name:'Painel solar dobrável 30W',description:'Painel portátil para carregar na rua — "sol no bolso".',status:'publicado',affiliateUrl:'https://meli.la/1X3XZEG',videoUrl:null,videoLabel:null}),
 product({id:'power-bank-solar-20000',name:'Power bank solar 20.000mAh',description:'Carregador portátil com recarga solar para o celular não morrer fora de casa.',status:'publicado',affiliateUrl:'https://meli.la/2EvsaUL',videoUrl:null,videoLabel:null}),
];
