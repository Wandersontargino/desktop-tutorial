// Seção "Notícias" do Portal — feed estilo portal de notícias (manchete +
// fonte + data + link), só sobre energia solar e mercado elétrico.
//
// REGRAS DURAS: (1) notícias da CoopSun: SÓ links de VERIFIED_HUB_URLS —
// o Reel "7 coisas que uma IA faz pela CoopSun" entrou em 14/12/2026,
// depois da publicação confirmada às 18:00; (2) notícias externas: SÓ notícias
// reais, verificadas na fonte, com título, resumo, fonte, data e link —
// nunca inventar manchete, data ou link. Os itens entram por data, do mais
// recente ao mais antigo. Manutenção em docs/noticias-manutencao.md.
import {VERIFIED_HUB_URLS} from './portal-links.ts';

export type NewsItem={
 id:string;
 kind:'coopsun'|'externa';
 label:string;
 title:string;
 summary:string;
 source:string;
 date:string;
 url:string;
};

function coopsun(id:string,label:string,title:string,summary:string,date:string,url:string):NewsItem{
 if(!VERIFIED_HUB_URLS.has(url))throw new Error(`Notícia da CoopSun com link não verificado no hub: ${url}`);
 return {id,kind:'coopsun',label,title,summary,source:'CoopSun',date,url};
}

function externa(id:string,label:string,title:string,summary:string,source:string,date:string,url:string):NewsItem{
 if(!/^https:\/\//.test(url))throw new Error(`Notícia externa sem URL https: ${url}`);
 return {id,kind:'externa',label,title,summary,source,date,url};
}

export const NEWS_ITEMS:NewsItem[]=[
 coopsun('7-coisas-ia','Instagram · Reel','7 coisas que uma IA faz pela CoopSun','Sete coisas que uma IA faz pela CoopSun — do atendimento à simulação — com o placar honesto: zero leads, zero propostas enviadas, zero vendas.','14/12/2026','https://www.instagram.com/reel/Dg4xhuVsPpJ/'),
 coopsun('prova-real','Instagram · Carrossel','Prova real: a conta antes e depois do solar','Serviço real da CoopSun, com as contas de verdade — peça 1 da série "Conta real, número real": 16 módulos limpos e a conta antes e depois.','14/12/2026','https://www.instagram.com/p/Dg71mFSkRLb/'),
 coopsun('ar24h-facebook','Facebook · Reel','Ar ligado 24h: quantas placas seguram essa conta?','Ar de 12.000 BTUs ligado o dia todo: quantas placas seguram essa conta? Espelho do Reel no Facebook da CoopSun.','14/12/2026','https://www.facebook.com/reel/2038506273503100'),
 coopsun('curiosidades-1a','Instagram · Reel','Curiosidades: R$ 9,55 por mês para ficar desligado','Quanto custa deixar os aparelhos em stand-by — e o que fazer a respeito. Com link de afiliado da tomada inteligente no comentário fixado.','14/12/2026','https://www.instagram.com/reel/Dg7ueY_AiEh/'),
 coopsun('fio-b-75','YouTube · vídeo longo','Fio B a 75% em 2027: quanto sobra da sua economia com solar?','Conta ano a ano do Fio B, com o caso verificado de Ananindeua e a ECR tratada como estimativa preliminar.','14/12/2026','https://youtu.be/rLj50jEUB6I'),
 coopsun('ar24h-reel','Instagram · Reel','Ar ligado 24h: quantas placas?','Ar de 12.000 BTUs ligado o dia todo consome cerca de 168 kWh/mês: 3 placas, com a conta no vídeo.','13/12/2026','https://www.instagram.com/reel/Dgmx9LDTfZn/'),
 coopsun('ar24h-short','YouTube · Short','Ar-condicionado ligado 24h: quantas placas solares precisa?','A mesma conta do Reel, em formato curto.','13/12/2026','https://youtube.com/shorts/IM5qRTzRz50'),
 externa('hora-certa-gd','ANEEL','Como fica a Tarifa Hora Certa para quem tem geração própria','A ANEEL aprovou em 11/12/2026 a Tarifa Hora Certa: os benefícios e os percentuais de transição da Lei 14.300/2022 serão preservados, mas a compensação passa a considerar os valores diferentes da energia ao longo do dia. Enquadramento gradual a partir de abril de 2028; quem entrar no SCEE a partir de 05/04/2027 vai direto para a nova tarifa.','ANEEL · gov.br','11/12/2026','https://www.gov.br/aneel/pt-br/assuntos/noticias/2026/como-fica-a-tarifa-hora-certa-para-quem-tem-geracao-propria'),
 externa('hora-certa-geral','ANEEL','Entenda o que muda na sua conta de energia com a aprovação da Tarifa Hora Certa','Nova modalidade estabelece preços diferentes para a energia conforme o horário de consumo. Enquadramento automático pela regra geral começa em 2028, com período de adaptação; cerca de 95% dos consumidores de baixa tensão estão fora do enquadramento automático pelo critério de consumo.','ANEEL · gov.br','11/12/2026','https://www.gov.br/aneel/pt-br/assuntos/noticias/2026/entenda-o-que-muda-na-sua-conta-de-energia-com-a-aprovacao-da-tarifa-hora-certa'),
 externa('gd-brasil-55gw','Setor elétrico','Geração distribuída no Brasil: 55,7 mil MW em 4,8 milhões de usinas','Consulta rápida da ANEEL de 02/12/2026: a geração distribuída soma 55.705 MW de potência, 4.824.748 usinas, em 5.567 municípios — geração na própria unidade consumidora é a maior modalidade, com 35.157 MW.','Editora Brasil Energia (dados ANEEL)','02/12/2026','https://www.editorabrasilenergia.com/cenariossolar/brasil/geracao-fotovoltaica/geracao-distribuida/brasil-geracao-distribuida'),
];

/** Feed ordenado do mais recente ao mais antigo (data DD/MM/AAAA). */
export function newsFeed():NewsItem[]{
 const key=(d:string)=>{const [dd,mm,yyyy]=d.split('/');return `${yyyy}-${mm}-${dd}`;};
 return [...NEWS_ITEMS].sort((a,b)=>key(b.date).localeCompare(key(a.date)));
}
