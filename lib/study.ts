// Área de estudo "Aprenda energia solar" — conteúdo em linguagem simples,
// SÓ com afirmações verificadas em fonte oficial (Planalto, ANEEL).
// Fontes consultadas, item por item, em docs/area-estudo-fontes.md.
// Regras duras: nunca inventar regra, número ou efeito; nunca prometer
// efeito da Hora Certa; o ECR não entra (estimativa preliminar, sem
// confirmação oficial). Produções ligadas: SÓ links de VERIFIED_HUB_URLS.
import {VERIFIED_HUB_URLS} from './portal-links.ts';

export type StudyTopic={
 id:string;
 title:string;
 intro:string;
 paragraphs:string[];
 productions:{label:string;url:string}[];
};

function production(label:string,url:string){
 if(!VERIFIED_HUB_URLS.has(url))throw new Error(`Link de produção não verificado no hub: ${url}`);
 return {label,url};
}

export const STUDY_TOPICS:StudyTopic[]=[
 {
  id:'como-funciona',
  title:'Como funciona a energia solar',
  intro:'O sol bate no painel, o painel gera energia, e a sua casa usa essa energia — o que sobra vai para a rede e volta como crédito.',
  paragraphs:[
   'O painel (módulo) gera energia em corrente contínua quando o sol bate nele. O inversor transforma essa energia em corrente alternada, que é a energia da tomada da sua casa.',
   'O que a casa consome na hora é uso direto: a energia sai do painel e alimenta os aparelhos, sem passar pela rede. O que sobra — quando o sistema gera mais do que a casa consome naquele momento — vai para a rede da distribuidora.',
   'Essa energia que vai para a rede não se perde: ela vira crédito em quilowatt-hora (kWh), no Sistema de Compensação de Energia Elétrica (SCEE). A distribuidora não compra a sua energia nem deposita dinheiro: ela abate esses kWh do que você retira da rede quando o sistema não está gerando, como à noite ou em dia muito chuvoso. É o que diz a Lei nº 14.300/2022, que criou o SCEE.',
   'Os créditos valem por 60 meses a partir do faturamento em que foram gerados. Depois disso, expiram.',
   'Para uma casa, o sistema é de microgeração distribuída: potência instalada de até 75 kW. Acima disso, até 5 MW (ou 3 MW, conforme a fonte), é minigeração distribuída.',
  ],
  productions:[
   production('Reel: Ar ligado 24h — quantas placas?','https://www.instagram.com/reel/Dgmx9LDTfZn/'),
   production('Short: Ar-condicionado ligado 24h — quantas placas precisa?','https://youtube.com/shorts/IM5qRTzRz50'),
  ],
 },
 {
  id:'fio-b',
  title:'O que é o Fio B',
  intro:'O Fio B é a parte da conta que paga a rede da distribuidora — e ele só incide sobre a energia que vai para a rede e volta como crédito.',
  paragraphs:[
   'A tarifa de energia tem várias partes. Uma delas paga a rede da distribuidora — postes, cabos e transformadores: a remuneração dos ativos, a depreciação (quota de reintegração) e o custo de operação e manutenção do serviço de distribuição. Essa parte é o que o mercado chama de Fio B. A Lei nº 14.300/2022 descreve essas componentes sem usar o apelido.',
   'O Fio B incide só sobre a energia compensada — a energia que você injeta na rede e depois usa como crédito. A energia que você consome direto do seu sistema, sem passar pela rede, não paga Fio B.',
   'Para quem entrou no sistema depois do prazo do direito adquirido, a lei fixou uma escada, ano a ano, sobre a energia compensada: 15% em 2023, 30% em 2024, 45% em 2025, 60% em 2026, 75% em 2027 e 90% em 2028. A partir de 2029, vale a regra do art. 17 da lei, definida pela ANEEL.',
   'Quem já tinha sistema quando a lei foi publicada, ou pediu o acesso à distribuidora até 07/01/2023, fica fora dessa escada até 31/12/2045 — é o direito adquirido. Ele se perde se o contrato com a distribuidora acabar (a troca de titularidade não faz perder), se houver irregularidade no medidor atribuível ao consumidor, ou na parte de um aumento de potência pedido depois do prazo.',
  ],
  productions:[
   production('Vídeo: Fio B a 75% em 2027 — quanto sobra da sua economia com solar?','https://youtu.be/rLj50jEUB6I'),
   production('Carrossel: Prova real — a conta antes e depois do solar','https://www.instagram.com/p/Dg71mFSkRLb/'),
  ],
 },
 {
  id:'lei-14300',
  title:'Lei 14.300/2022 — o Marco Legal',
  intro:'A lei que organiza a geração distribuída no Brasil: o que ela estabeleceu, quem mantém as regras antigas e quem segue a transição.',
  paragraphs:[
   'A Lei nº 14.300, de 6 de janeiro de 2022, institui o marco legal da microgeração e minigeração distribuída, o Sistema de Compensação de Energia Elétrica (SCEE) e o Programa de Energia Renovável Social (PERS).',
   'Direito adquirido: as regras anteriores valem até 31 de dezembro de 2045 para as unidades que já existiam na data da publicação da lei ou que protocolaram o pedido de acesso na distribuidora em até 12 meses depois dela (até 07/01/2023). Nessas unidades, as componentes tarifárias incidem só sobre a diferença positiva entre o que foi consumido e a soma da energia injetada com os créditos acumulados.',
   'Transição: quem pediu acesso depois desse prazo segue a escada do Fio B (15% em 2023 até 90% em 2028), e a partir de 2029 vale a regra do art. 17, definida pela ANEEL. Quem pediu acesso entre o 13º e o 18º mês contados da publicação só entra na regra do art. 17 a partir de 2031.',
   'Prazos para começar a injetar energia, contados da emissão do parecer de acesso: 120 dias para microgeradores; 12 meses para minigeradores de fonte solar; 30 meses para minigeradores das demais fontes. Se o prazo não for cumprido pelo consumidor-gerador, o direito adquirido deixa de valer.',
   'Uma exceção para sistemas grandes: minigeração acima de 500 kW, de fonte não despachável, em autoconsumo remoto ou geração compartilhada com um único titular com 25% ou mais do excedente, paga 100% do Fio B até 2028. Isso não é o caso de uma casa comum.',
  ],
  productions:[
   production('Vídeo: Fio B a 75% em 2027 — quanto sobra da sua economia com solar?','https://youtu.be/rLj50jEUB6I'),
  ],
 },
 {
  id:'hora-certa',
  title:'Tarifa Hora Certa — o que já é oficial',
  intro:'Aprovada pela ANEEL em 11/12/2026. O preço do kWh passa a mudar conforme o horário — e os benefícios da Lei 14.300/2022 são preservados.',
  paragraphs:[
   'A Tarifa Hora Certa foi aprovada pela diretoria colegiada da ANEEL em 11 de dezembro de 2026. Ela moderniza a Tarifa Branca: o preço da energia muda conforme o horário de consumo. Nos dias úteis haverá três faixas de preço — ponta, intermediário e fora de ponta. Aos sábados, domingos e feriados nacionais, vale o valor mais barato durante todo o dia.',
   'Os benefícios e os percentuais de transição da Lei nº 14.300/2022 serão preservados. O que muda é a forma de calcular o valor da energia consumida e compensada em cada horário: a compensação passa a considerar os diferentes valores da energia ao longo do dia.',
   'O enquadramento automático é gradual, pela média dos últimos 12 meses de faturamento: a partir de abril de 2028, para quem tem média igual ou superior a 1.800 kWh/mês; a partir de abril de 2029, 1.000 kWh/mês; a partir de abril de 2031, 500 kWh/mês. Conta a energia efetivamente recebida da rede, antes de abater os créditos. A energia produzida pelos painéis e consumida direto no imóvel, sem passar pela rede, não entra nesse cálculo.',
   'Quem entrar no Sistema de Compensação a partir de 5 de abril de 2027 vai direto para a Tarifa Hora Certa, independentemente do consumo, e não terá a opção da tarifa plana temporária. Quem já está no sistema pode optar pela tarifa plana (preço único em qualquer horário): as unidades da GD I até 31/12/2045, e as da GD II e GD III por 3 anos.',
   'Antes do enquadramento automático, a distribuidora vai mostrar por pelo menos três ciclos quanto a pessoa pagaria na nova modalidade, sem cobrar esses valores.',
   'O efeito na conta de cada um depende do perfil: no estudo da ANEEL, no cenário simulado para 2028 com cerca de 730 mil unidades com geração distribuída, aproximadamente 66% teriam aumento na conta, 24% manteriam o valor e 11% teriam redução, com elevação média estimada de cerca de R$ 118 por mês — sem mudar hábitos e sem a tarifa plana. Os valores por horário de cada distribuidora ainda não foram publicados — por isso ninguém pode prometer o efeito na sua conta hoje.',
  ],
  // Nenhuma produção da CoopSun sobre a Hora Certa ainda — o tópico fica
  // sem link de produção, em vez de forçar um link de outro tema.
  productions:[],
 },
];
