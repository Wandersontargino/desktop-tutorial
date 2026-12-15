// Seção "Notícias" do Portal — feed estilo portal de notícias (manchete +
// fonte + data + link). Escopo desde 15/12/2026, por decisão do dono:
// TUDO do Feed do Wanderson, sem filtro por categoria — energia solar,
// conta de luz, finanças do MEI, futebol, emprego, cultura e o dia a dia
// da semana. (Antes era só energia solar e mercado elétrico.)
//
// REGRAS DURAS: (1) notícias da CoopSun: SÓ links de VERIFIED_HUB_URLS —
// o Reel "7 coisas que uma IA faz pela CoopSun" entrou em 14/12/2026,
// depois da publicação confirmada às 18:00; (2) notícias externas: SÓ notícias
// reais, verificadas na fonte, com título, resumo, fonte, data e link —
// nunca inventar manchete, data ou link. Data = dia em que a unidade saiu
// no Feed (13, 14 ou 15/12/2026 no backfill); itens da CoopSun entram
// só depois da publicação confirmada. Os itens entram por data, do mais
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
 // Backfill do Feed 13–15/12/2026 (decisão do dono, 15/12/2026: tudo do
 // Feed, sem filtro). Data = dia em que a unidade saiu no Feed.
 externa('feed-ecr-aula-20h','Energia solar','Aula gratuita hoje às 20h ensina a calcular o ECR na conta','Victor Zani, da Azume, dá hoje às 20h uma aula gratuita sobre como calcular o ECR na conta do cliente. No exemplo dele, 100 kWh de crédito valem cerca de R$ 91 sem o encargo e R$ 62 com ele em 2027.','Azume · Instagram','15/12/2026','https://www.instagram.com/reel/Dg8QzN3zSa_/'),
 externa('feed-italo-remo','Futebol','Paysandu perde o artilheiro de 19 gols para o Remo','Ítalo Carvalho assinou com o Remo até 2028, com o anúncio no sábado, 12 de dezembro de 2026. O Paysandu optou por não exercer a cláusula de compra do atacante, emprestado pelo Volta Redonda. Em 2026 ele fez 19 gols em 43 jogos pelo Papão.','PZ Notícias','15/12/2026','https://www.pznoticias.com.br/remo-anuncia-contratacao-italo-carvalho-2027/amp/'),
 externa('feed-das-mei-2027','Finanças pessoais','DAS do MEI sobe com o mínimo de R$ 1.743 em 2027','O DAS do MEI de serviços passa de R$ 86,05 para R$ 92,15 por mês em 2027, seguindo o mínimo de R$ 1.743 confirmado pelo Ministério do Planejamento; comércio e serviços vão a R$ 93,15. A guia de janeiro vence em 20/02, sem multa até 22/02.','Desenrola Work','14/12/2026','https://desenrola.work/blog/das-mei-2027-valor-salario-minimo'),
 externa('feed-poatan-revanche','MMA','Poatan confirma conversa por revanche com Gane','Alex Poatan confirmou que conversou com a direção do UFC sobre uma revanche pelo título com Ciryl Gane. No octógono, ele disse que vai ser campeão em três categorias.','Ariel Helwani · Substack','14/12/2026','https://arielhelwani.substack.com/p/lopes-and-pereira-shine-their-violent'),
 externa('feed-paysandu-8-reforcos','Futebol','Paysandu já tem oito reforços para 2027','O Paysandu já tem oito reforços contratados para a temporada 2027, com nomes para o gol, a defesa, o meio-campo e o ataque. O plano é chegar a cerca de 29 jogadores, mirando o acesso à Série B.','Papão.com.br','14/12/2026','https://papao.com.br/paysandu-ja-tem-oito-reforcos-para-2027/'),
 externa('feed-waze-belem','Trânsito','Waze mostra bloqueios e obras de Belém no mapa','O Waze passou a receber as informações do sistema viário da Prefeitura de Belém, com interdições, bloqueios, obras e desvios aparecendo direto no mapa.','Transitto','14/12/2026','https://transitto.com.br/como-ver-o-transito-em-belem-ao-vivo-cameras-apps-e-canais-oficiais/'),
 externa('feed-desenrola-voto-terca','Finanças pessoais','Comissão pode votar o Desenrola 3.0 nesta terça-feira','A reunião da comissão mista está marcada para terça-feira (15), às 14h30, no plenário 3 da ala Alexandre Costa, no Senado. O parecer em votação é o do relator, senador Cid Gomes (PSB-CE), sobre a MP 1.393/2026.','Tribuna Hoje','14/12/2026','https://tribunahoje.jor.br/noticia/26028/comissao-pode-votar-nesta-terca-feira-a-medida-provisoria-do-desenrola-brasil-3-0'),
 externa('feed-cide-digital','Transporte por aplicativo','Uber e iFood custarão mais caro com o novo imposto','O Congresso aprovou a Cide-Digital, uma contribuição de 5% sobre a receita das grandes plataformas digitais, com início da cobrança em abril de 2027. Para Uber e iFood, o tributo incide sobre a remuneração da plataforma.','Atmosfera Online','14/12/2026','https://www.atmosferaonline.com.br/pedidos-ao-ifood-ao-uber-e-seus-concorrentes-custarao-mais-caro-com-o-novo-imposto'),
 externa('feed-vila-natal-doca','Cultura','Belém ganha vila de Natal com luzes e espetáculos infantis na Nova Doca','A programação da vila de Natal segue até 27 de dezembro, com apresentações a partir das 19h. A vila estreou no sábado (12), no Parque Linear da Nova Doca, no Reduto.','Norte Urgente','14/12/2026','https://www.norteurgente.com.br/cultura/id-744995/belem_ganha_vila_de_natal_com_luzes_e_espetaculos_infantis_na_nova_doca'),
 externa('feed-caio-mello-renova','Futebol','Caio Mello renova com o Paysandu','O Paysandu acertou a renovação do volante Caio Mello, e ele segue no Papão em 2027. Em 2026, ele disputou 35 partidas pelo Papão, com 7 gols e 4 assistências.','Futebol Interior','14/12/2026','https://www.futebolinterior.com.br/e-guarani-acerta-a-renovacao-paysandu/'),
 externa('feed-ecr-gd1-para','Energia solar','No Pará, quem tem solar antigo não deve pagar o ECR','Quem pediu conexão solar até 7 de janeiro de 2023 está na GD I e, no Pará, não deverá sofrer a incidência do ECR sobre esse benefício. O fator estimado do encargo é de 52,4%, ainda sujeito à aprovação definitiva.','Portal Canaã Notícias','14/12/2026','https://portalcanaanoticias.com.br/energia-solar-uma-conta-que-ainda-nao-foi-concluida/'),
 externa('feed-unimed-aux-admin','Emprego','Unimed Belém busca auxiliar administrativo I','A Unimed Belém busca um Auxiliar Administrativo I em Belém, com contrato CLT e regime presencial. A vaga pede ensino médio completo e experiência prévia em rotinas administrativas.','Contratado Aki','14/12/2026','https://contratadoaki.com.br/pa/belem/auxiliar-administrativo-i-unimed-belem-belem-pa/'),
 externa('feed-desenrola-hoje-14h30','Finanças pessoais','Desenrola 3.0 volta à comissão hoje às 14h30','O parecer em votação é o da MP 1.393/2026, que autoriza a União a comprar dívidas de pessoas físicas. O texto cobre dívidas de até R$ 10 mil, com atraso de 720 a 1.645 dias.','MeuTudo','14/12/2026','https://meutudo.com.br/blog/noticias/2026/12/11/votacao-do-desenrola-3-0-e-adiada-novamente-para-14-12-entenda-o-impasse-na-comissao/'),
 externa('feed-hora-certa-2045','Energia solar','ANEEL garante a quem tem solar escolha até 2045','A ANEEL acolheu a proposta da ABSOLAR e garantiu a quem pediu conexão solar até janeiro de 2023 a opção de sair da Tarifa Hora Certa para a Tarifa Plana Temporária até 31 de dezembro de 2045. O prazo original para exercer essa saída terminaria em 2033.','Nidde Digital','13/12/2026','https://niddedigital.com/tarifa-hora-certa-aneel-acolhe-proposta-da-absolar-e-garante-a-consumidores-com-geracao-solar-o-direito-de-escolha-ate-2045/'),
 externa('feed-desenrola-amanha','Finanças pessoais','Desenrola 3.0 volta à comissão amanhã','A comissão mista vota na segunda-feira (14) o relatório do Desenrola 3.0. O desconto mínimo de 90% é o que o credor aceita ao vender a dívida, não o que cada pessoa vai receber.','Radar Hunter','13/12/2026','https://www.radarhunter.com.br/blog/radar-da-manha-2026-12-13'),
 externa('feed-kwh-para-104','Conta de luz','Pará paga R$ 1,04 por kWh, bem acima da mediana nacional','A tarifa residencial da Equatorial Pará é de R$ 1,043 por kWh, sem impostos. Na base de dados abertos da ANEEL de 13 de dezembro de 2026, a mediana nacional é de R$ 0,802 por kWh.','Valor Final','13/12/2026','https://valorfinal.com.br/valor-do-kwh'),
 externa('feed-aux-admin-belem','Emprego','Auxiliar administrativo em Belém','Uma vaga de auxiliar administrativo em Belém paga de R$ 1.700 a R$ 2.500. Ela pede ensino médio completo e experiência prévia em rotinas administrativas.','Vagas Empregos','13/12/2026','https://vagasempregos.net.br/vagasempregos/pa/belem/auxiliar-administrativo-295/'),
 externa('feed-pl-seguranca-apps','Transporte por aplicativo','Projeto de lei prevê mais segurança para mulheres em Uber e 99','A Comissão de Comunicação da Câmara aprovou o PL 1.011/2026, que torna obrigatórios para Uber e 99 o alerta de desvio de rota, o botão de emergência, a gravação de áudio e o bloqueio permanente de um motorista após denúncia. O texto ainda precisa passar pela Comissão de Defesa dos Direitos da Mulher e pela CCJ.','QTU','13/12/2026','https://qtu.com.br/uber-e-99-projeto-de-lei-preve-mais-seguranca-para-mulheres-nos-apps-entenda'),
 externa('feed-s25-pix-3499','Tecnologia','Galaxy S25 de 256 GB baixa para R$ 3.499,21 no Pix na Amazon','O Galaxy S25 de 256 GB está por R$ 3.499,21 à vista no Pix na Amazon, com o preço conferido em 13 de dezembro, às 13h13. A loja oficial da Samsung cobra R$ 7.299,00 pelo mesmo modelo.','TekiMobile','13/12/2026','https://tekimobile.com/promocoes/galaxy-s25-de-256-gb-sai-por-na-amazon/'),
 externa('feed-pix-mei-125bi','Finanças pessoais','Governo pede R$ 1,25 bi para o Pix MEI pagar até R$ 5 mil','Na quinta-feira (10), o governo federal pediu ao Congresso R$ 1,25 bilhão no Orçamento de 2027 para o Pix MEI. O edital com as regras é esperado até o fim de dezembro, e ainda não há inscrição aberta.','Empreendam','13/12/2026','https://empreendams.com/pix-mei-r-1-25-bi-orcamento-2027/'),
 externa('feed-vivo-assistente-admin','Emprego','Assistente administrativo na Vivo em Belém','A Vivo busca um assistente administrativo em Belém, pedindo ensino médio completo e experiência em rotinas administrativas. A candidatura é feita pela Gupy, na página da vaga.','Vivo · Gupy','13/12/2026','https://vivo.gupy.io/jobs/12953936'),
 externa('feed-paysandu-elenco-24','Futebol','Paysandu prepara elenco para 2027 com pendência no gol','O elenco do Paysandu soma 24 nomes na pré-temporada de 2027. No gol, a permanência de Matheus Nogueira depende de uma readequação salarial.','Papão.com.br','13/12/2026','https://papao.com.br/paysandu-prepara-elenco/'),
 externa('feed-psica-encerra','Música','Psica encerra hoje em Belém','Os portões do encerramento do Psica abrem às 16h no Mangueirão. A noite junta Alceu Valença, Gaby Amarantos e Criolo, e Pinduca com Eliana Pittman, os homenageados da edição.','cgemfoco.com.br','13/12/2026','https://cgemfoco.com.br/cultura/festival-psica-encerramento-domingo-belem-2026'),
 externa('feed-ufc-335','MMA','Diego Lopes e Poatan vencem por nocaute no UFC 335','Diego Lopes nocauteou Charles do Bronx aos 58 segundos do 1º round e ficou com o cinturão BMF. Alex Poatan nocauteou Sergei Pavlovich aos 2min28s do 2º round.','Portal do Vale Tudo','13/12/2026','https://www.portaldovaletudo.com.br/ufc-335-poatan-e-diego-lopes-vencem-por-nocaute-veja-os-resultados/'),
 externa('feed-hackers-do-bem','Cursos gratuitos','Hackers do Bem abre 25 mil vagas gratuitas de cibersegurança','O Hackers do Bem abriu 25 mil vagas gratuitas de cibersegurança, com inscrições já disponíveis pelo site oficial. Basta estar cursando ou ter concluído o ensino médio, sem conhecimento prévio na área.','UFCA','13/12/2026','https://www.ufca.edu.br/noticias/rede-nacional-de-ensino-e-pesquisa-oferta-25-mil-vagas-em-formacoes-de-ciberseguranca-pelo-projeto-hackers-do-bem/'),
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
