// Glossário da Escola CoopSun — termos e siglas em tom de pergunta, como
// quem abre a conta com a pessoa: "Você sabe o que você paga hoje na sua
// conta de energia? Você sabe o que é CIP? Você sabe o que é PIS? Você
// sabe o que é PASEP? Você sabe o que é GD? GD II?" Cada entrada responde
// a uma dessas perguntas, para tirar TODA a dúvida do cliente.
// Regras duras: cada definição verificada em fonte oficial antes de
// publicar (fontes em docs/glossario-escola-fontes.md); nunca inventar
// definição, número ou regra; só números reais e anonimizados já
// verificados no portal; nunca dados pessoais. "FUB" não é um termo:
// a busca em fontes oficiais não encontrou nenhum "FUB" no setor
// elétrico — é a transcrição por voz de "Fio B", que tem entrada própria
// em destaque, com o cálculo.

export type GlossaryCategory = 'conta' | 'solar';

export type GlossaryEntry = {
 id: string;
 term: string;
 fullName: string;
 question: string;
 answer: string;
 formula?: string;
 whereOnBill: string | null;
 example: string;
 category: GlossaryCategory;
 source: string;
};

export const GLOSSARY_INTRO_QUESTIONS =
 'Você sabe o que você paga hoje na sua conta de energia? Você sabe o que é CIP? Você sabe o que é PIS? Você sabe o que é PASEP? Você sabe o que é GD? GD II?';

export const BILL_FOUR_PARTS = [
 {part: 'Energia (TE)', what: 'o que você consumiu: a energia gerada nas usinas.'},
 {part: 'Uso da rede (TUSD)', what: 'o transporte: Fio A (transmissão) e Fio B (rede local).'},
 {part: 'Tributos (ICMS, PIS e COFINS)', what: 'os impostos embutidos no preço.'},
 {part: 'Iluminação pública (CIP)', what: 'a luz da rua, da prefeitura.'},
];

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
 // ---- Na sua conta -------------------------------------------------------
 {
  id: 'kwh',
  term: 'kWh',
  fullName: 'quilowatt-hora',
  question: 'Você sabe o que é kWh?',
  answer:
   'É a unidade que mede a energia que você usa. 1 kWh é 1.000 watts ligados durante 1 hora. A conta cobra por kWh: quanto mais kWh, maior a conta. Não confunda com kW, que é potência instantânea: kW é a força no momento, kWh é a energia acumulada no tempo.',
  whereOnBill: 'Em toda a conta: no consumo do mês, no histórico de 12 meses e na energia injetada.',
  example:
   'Um chuveiro de 5.500 W ligado por 1 hora gasta 5,5 kWh. Uma casa que consome 409 kWh no mês é o caso real usado no portal.',
  category: 'conta',
  source: 'ANEEL; Sistema Internacional de Unidades (1 kWh = 1.000 W × 1 h).',
 },
 {
  id: 'te',
  term: 'TE',
  fullName: 'Tarifa de Energia',
  question: 'Você sabe o que é TE?',
  answer:
   'É o preço da energia em si, ou seja, o que custa gerar a energia que você consome. A ANEEL define esse valor em R$ por MWh, e ele entra no preço unitário da sua conta. Pense assim: a TE é o preço do produto; a TUSD é o preço da entrega.',
  whereOnBill: 'No preço unitário da conta: a tarifa por kWh é a soma de TE + TUSD.',
  example:
   'A tarifa de R$ 1,326789 por kWh, com tributos, usada no portal, é TE + TUSD juntas.',
  category: 'conta',
  source:
   'ANEEL, PRORET Submódulo 7.1 (TE: valor monetário unitário determinado pela ANEEL, em R$/MWh, para o faturamento do consumo de energia).',
 },
 {
  id: 'tusd',
  term: 'TUSD',
  fullName: 'Tarifa de Uso do Sistema de Distribuição',
  question: 'Você sabe o que é TUSD?',
  answer:
   'É o preço pelo uso da rede da distribuidora: postes, cabos, transformadores e a operação que leva a energia até a sua casa. A ANEEL define esse valor em R$ por MWh ou por kW. A TUSD se divide em partes: Fio A (transmissão), Fio B (rede local), perdas e encargos.',
  whereOnBill: 'No preço unitário da conta, junto com a TE.',
  example:
   'Quando você vê a tarifa por kWh na conta, parte dela é TE (a energia) e parte é TUSD (o uso da rede).',
  category: 'conta',
  source:
   'ANEEL, PRORET Submódulo 7.1 (TUSD: valor monetário unitário determinado pela ANEEL, pelo uso do sistema de distribuição); REN ANEEL 166/2005.',
 },
 {
  id: 'fio-a',
  term: 'Fio A',
  fullName: 'Componente de transmissão da TUSD',
  question: 'Você sabe o que é Fio A?',
  answer:
   'É a parte da TUSD que paga a transmissão: as grandes linhas de alta tensão que trazem a energia das usinas até a região. O Fio B, por outro lado, paga a rede local da distribuidora, perto da sua casa.',
  whereOnBill: 'Na conta de uma casa, o Fio A vem embutido no preço unitário (TE + TUSD); ele não aparece em linha própria.',
  example:
   'A energia viaja pela transmissão (Fio A) e depois pela distribuição local (Fio B) até chegar na sua tomada.',
  category: 'conta',
  source: 'ANEEL, REN 166/2005 e PRORET Submódulo 7.1 (componentes da TUSD).',
 },
 {
  id: 'fio-b',
  term: 'Fio B',
  fullName: 'Componente de distribuição da TUSD',
  question: 'Você sabe o que é Fio B?',
  answer:
   'É a parte da TUSD que paga a rede local da distribuidora: a remuneração dos postes, cabos e transformadores, a depreciação deles e o custo de operação e manutenção. A lei descreve essas componentes sem usar o apelido "Fio B". Ele só incide sobre a energia compensada, ou seja, a energia que o seu sistema injeta na rede e depois volta como crédito. A energia que você usa na hora, direto do seu sistema, não paga Fio B. E quem está na GD I (direito adquirido) não paga a escada do Fio B até 31/12/2045. O percentual do ano é: 60% em 2026, 75% em 2027 e 90% em 2028; a partir de 2029 vale a regra do art. 17, definida pela ANEEL.',
  formula:
   'Fio B (R$) = energia compensada (kWh) × valor unitário do Fio B (R$/kWh, com tributos) × percentual do ano',
  whereOnBill:
   'Na conta de quem tem solar, na linha "Fio B (kWh)" ou "Componente Fio B", com o valor unitário.',
  example:
   'Conta real usada no portal (outubro/2026, GD II): 999,28 kWh compensados × R$ 0,48147 por kWh × 60% (percentual de 2026) ≈ R$ 288,68 de Fio B. O valor unitário é da tabela homologada da distribuidora e muda por distribuidora; o valor de R$ 0,48147 por kWh é o dessa conta (R$ 288,68 ÷ 999,28 kWh ÷ 60%).',
  category: 'conta',
  source:
   'Lei 14.300/2022, art. 27 (componentes e percentuais 15% em 2023 a 90% em 2028); REN ANEEL 1.000/2021, arts. 655-O a 655-Q (faturamento com as tarifas homologadas por grupo GD).',
 },
 {
  id: 'icms',
  term: 'ICMS',
  fullName: 'Imposto sobre Circulação de Mercadorias e Serviços',
  question: 'Você sabe o que é ICMS?',
  answer:
   'É o imposto estadual sobre a energia. Cada estado fixa a sua alíquota (Constituição, art. 155). A distribuidora cobra o ICMS na conta e repassa o valor ao governo do estado. Ele é cobrado "por dentro": o imposto já vem embutido no preço, por isso a conta é maior do que consumo vezes tarifa sem tributos.',
  whereOnBill: 'No quadro de tributos da conta, com base de cálculo, alíquota e valor.',
  example:
   'Na tarifa de R$ 1,326789 por kWh com tributos, parte do valor é ICMS, PIS e COFINS.',
  category: 'conta',
  source: 'CF/1988, art. 155; MME, "Tributos cobrados na conta de energia" (gov.br).',
 },
 {
  id: 'pis',
  term: 'PIS',
  fullName: 'Programa de Integração Social',
  question: 'Você sabe o que é PIS?',
  answer:
   'É uma contribuição federal das empresas privadas (Lei Complementar 7/1970), administrada pela Caixa Econômica Federal. Na conta de luz, o PIS vem embutido no preço da energia, junto com a COFINS e o ICMS. A arrecadação financia o seguro-desemprego e o abono salarial (Constituição, art. 239).',
  whereOnBill: 'No quadro de tributos da conta, na linha "PIS".',
  example:
   'A distribuidora é empresa privada, por isso recolhe PIS. O PASEP, parecido com o PIS, é dos servidores públicos e não aparece na sua conta.',
  category: 'conta',
  source: 'LC 7/1970; CF/1988, art. 239; MME, "Tributos cobrados na conta de energia".',
 },
 {
  id: 'pasep',
  term: 'PASEP',
  fullName: 'Programa de Formação do Patrimônio do Servidor Público',
  question: 'Você sabe o que é PASEP?',
  answer:
   'É o "irmão" do PIS para os servidores públicos (Lei Complementar 8/1970). O PIS é dos trabalhadores de empresas privadas e é pago pela Caixa; o PASEP é dos servidores públicos e é pago pelo Banco do Brasil. Os dois foram unificados em 1975 e, desde a Constituição de 1988, a arrecadação financia o seguro-desemprego e o abono salarial. Atenção: o PASEP não aparece na sua conta de luz. Na fatura residencial, a linha é "PIS", porque a distribuidora é empresa privada. Quando alguém fala "PIS/PASEP", está falando da mesma contribuição federal.',
  whereOnBill: 'Não aparece na conta de luz residencial. O que aparece é o PIS.',
  example:
   'Um servidor público recebe o abono salarial pelo PASEP (Banco do Brasil); um trabalhador de empresa privada recebe pelo PIS (Caixa).',
  category: 'conta',
  source: 'LC 8/1970; LC 26/1975 (unificação); CF/1988, art. 239.',
 },
 {
  id: 'cofins',
  term: 'COFINS',
  fullName: 'Contribuição para o Financiamento da Seguridade Social',
  question: 'Você sabe o que é COFINS?',
  answer:
   'É uma contribuição federal sobre o faturamento das empresas (Lei Complementar 70/1991). Na conta de luz, a COFINS vem embutida no preço da energia, junto com o PIS e o ICMS. O dinheiro financia a seguridade social: saúde, previdência e assistência social.',
  whereOnBill: 'No quadro de tributos da conta, na linha "COFINS".',
  example:
   'PIS e COFINS andam juntos na conta: são os dois tributos federais embutidos no preço do kWh.',
  category: 'conta',
  source: 'LC 70/1991; MME, "Tributos cobrados na conta de energia".',
 },
 {
  id: 'cip',
  term: 'CIP / COSIP',
  fullName: 'Contribuição para Custeio do Serviço de Iluminação Pública',
  question: 'Você sabe o que é CIP?',
  answer:
   'É o valor que paga a iluminação das ruas: postes, lâmpadas, manutenção e expansão da rede de iluminação pública. Cada município cria a sua por lei própria (Emenda Constitucional 39/2002, art. 149-A da Constituição), e a cobrança pode vir na fatura de energia. CIP e COSIP são o mesmo tributo com nomes diferentes na conta. Não é dinheiro da distribuidora: é da prefeitura. E o solar não tira a CIP da conta: ela continua sendo cobrada, calculada sobre o consumo faturado.',
  whereOnBill: 'Na conta, na linha "Iluminação pública / CIP".',
  example:
   'Na conta real do portal, mesmo com solar, a CIP foi de R$ 142,52 (outubro/2026). Numa conta de 1.500 kWh, a CIP é de R$ 178,21.',
  category: 'conta',
  source: 'EC 39/2002 (art. 149-A da CF); MME, "Tributos cobrados na conta de energia".',
 },
 {
  id: 'bandeira',
  term: 'Bandeira Tarifária',
  fullName: 'Sinal mensal da ANEEL sobre o custo de geração',
  question: 'Você sabe o que é bandeira tarifária?',
  answer:
   'É o sinal que a ANEEL acende todo mês para mostrar se gerar energia está barato ou caro. Verde: sem acréscimo. Amarela: acréscimo de R$ 1,885 a cada 100 kWh. Vermelha patamar 1: R$ 4,463 a cada 100 kWh. Vermelha patamar 2: R$ 7,877 a cada 100 kWh. Os valores são sem tributos, publicados pela ANEEL. A cor é anunciada no fim do mês anterior e vale para o mês seguinte. O sistema existe desde 2015 (Resolução Normativa 1.000/2021, arts. 307 a 310).',
  whereOnBill: 'Na conta, na linha "Adicional Bandeira".',
  example:
   'Numa conta de 200 kWh, a bandeira amarela soma R$ 3,77 (200 × R$ 0,01885). Em dezembro de 2026, a bandeira está verde: nenhum acréscimo.',
  category: 'conta',
  source: 'ANEEL, bandeiras tarifárias (valores vigentes); REN ANEEL 1.000/2021, arts. 307 a 310.',
 },
 {
  id: 'disponibilidade',
  term: 'Custo de Disponibilidade',
  fullName: 'Valor mínimo da fatura',
  question: 'Você sabe o que é custo de disponibilidade?',
  answer:
   'É o valor mínimo que a conta pode ter: o custo de manter a sua ligação, mesmo que você não consuma nada no mês. Ele equivale a 30 kWh para ligação monofásica, 50 kWh para bifásica e 100 kWh para trifásica. Para quem tem solar e está na GD II ou GD III, o mínimo só vale se o consumo medido da rede, sem contar os créditos, ficar abaixo dele (Lei 14.300, art. 16).',
  whereOnBill: 'É o piso da conta: se o consumo do mês ficar abaixo do mínimo, a conta cobra o mínimo.',
  example:
   'Uma casa monofásica que consumiu 10 kWh no mês paga como se tivesse consumido 30 kWh.',
  category: 'conta',
  source: 'REN ANEEL 1.000/2021; Lei 14.300/2022, art. 16.',
 },
 {
  id: 'consumo-compensado',
  term: 'Consumo Compensado',
  fullName: 'Energia da rede abatida com os créditos',
  question: 'Você sabe o que é consumo compensado?',
  answer:
   'É a energia que você pegou de volta da rede usando os créditos do seu sistema: a energia que foi injetada e depois abatida do seu consumo. É sobre o consumo compensado que incide o Fio B (para quem está na transição).',
  whereOnBill: 'Na conta de quem tem solar, na linha "Consumo Compensado (kWh)".',
  example: '999,28 kWh compensados na conta real do portal (outubro/2026).',
  category: 'conta',
  source: 'Lei 14.300/2022, arts. 1º e 27; fatura Equatorial (linha "Consumo Compensado (kWh)").',
 },
 {
  id: 'energia-injetada',
  term: 'Energia Injetada',
  fullName: 'Energia que o sistema jogou na rede',
  question: 'Você sabe o que é energia injetada?',
  answer:
   'É a energia que o seu sistema jogou na rede quando gerou mais do que a casa consumiu na hora. Ela não se perde: vira crédito em kWh, que abate o consumo depois.',
  whereOnBill: 'Na conta de quem tem solar, na linha "Energia Ativa Injetada (kWh)".',
  example: '944 kWh injetados na conta real do portal (outubro/2026).',
  category: 'conta',
  source: 'Lei 14.300/2022, art. 1º, XIV (SCEE); fatura Equatorial (linha "Energia Ativa Injetada (kWh)").',
 },
 {
  id: 'credito-energia',
  term: 'Crédito de Energia',
  fullName: 'kWh guardado para usar depois',
  question: 'Você sabe o que é crédito de energia?',
  answer:
   'É cada kWh que você injetou na rede e não usou no mesmo mês: ele fica guardado como crédito e abate o consumo dos meses seguintes. Os créditos valem por 60 meses a partir do faturamento em que foram gerados; depois disso, expiram.',
  whereOnBill: 'No saldo de créditos da conta e no histórico de 12 meses.',
  example: 'O saldo de créditos da conta real do portal era de 492,29 kWh (outubro/2026).',
  category: 'conta',
  source: 'Lei 14.300/2022, art. 1º, VI e art. 13 (créditos expiram em 60 meses).',
 },
 {
  id: 'beneficio-tarifario',
  term: 'Benefício Tarifário',
  fullName: 'O valor que os créditos abateram da conta',
  question: 'Você sabe o que é benefício tarifário?',
  answer:
   'Na conta de quem tem solar, é a linha que mostra, em reais, quanto os seus créditos abateram da conta. O benefício bruto é o valor cheio da energia compensada; o benefício líquido é o que sobra depois de descontar o Fio B. Por isso o líquido é sempre menor que o bruto.',
  whereOnBill:
   'Na conta de quem tem solar, nas linhas "Benefício Tarifário Bruto (SCEE)" e "Benefício Tarifário Líquido (SCEE)".',
  example:
   'É o desconto que aparece na conta por causa dos créditos: o bruto antes do Fio B, o líquido depois dele.',
  category: 'conta',
  source: 'Fatura Equatorial (linhas "Benefício Tarifário Bruto/Líquido SCEE"); Lei 14.300/2022.',
 },
 // ---- No mundo solar ------------------------------------------------------
 {
  id: 'gd',
  term: 'GD',
  fullName: 'Geração Distribuída',
  question: 'Você sabe o que é GD?',
  answer:
   'É gerar a própria energia no imóvel, ou perto dele, e conectar na rede da distribuidora. O exemplo mais comum é a casa com painéis no telhado. A Lei 14.300/2022 é o marco legal da GD no Brasil.',
  whereOnBill: 'No pedido de acesso à distribuidora, no contrato e no regime indicado na conta (GD I, GD II ou GD III).',
  example: 'Uma casa com painéis no telhado é uma unidade de GD.',
  category: 'solar',
  source: 'Lei 14.300/2022.',
 },
 {
  id: 'gd1',
  term: 'GD I',
  fullName: 'Geração distribuída com direito adquirido',
  question: 'Você sabe o que é GD I?',
  answer:
   'São os sistemas que já existiam quando a Lei 14.300 foi publicada, ou que pediram acesso à distribuidora até 07/01/2023. Eles mantêm as regras antigas até 31/12/2045 (direito adquirido, art. 26): cada kWh injetado compensa 1 kWh inteiro, sem a escada do Fio B.',
  whereOnBill: 'No regime indicado na conta e no contrato com a distribuidora.',
  example: 'Um sistema ligado em 2022 é GD I e mantém a compensação integral até 2045.',
  category: 'solar',
  source: 'Lei 14.300/2022, art. 26; REN ANEEL 1.000/2021, arts. 655-O a 655-Q.',
 },
 {
  id: 'gd2',
  term: 'GD II',
  fullName: 'Geração distribuída na transição',
  question: 'Você sabe o que é GD II?',
  answer:
   'São os sistemas novos: pedido de acesso depois de 07/01/2023 e fora do GD III. Eles seguem a escada do Fio B sobre a energia compensada: 60% em 2026, 75% em 2027 e 90% em 2028; a partir de 2029 vale a regra do art. 17, definida pela ANEEL. É o grupo da maioria dos sistemas novos, incluindo casas.',
  whereOnBill: 'No regime indicado na conta ("GD 2") e no contrato.',
  example:
   'A conta real do portal é GD II: Fio B de R$ 288,68 sobre 999,28 kWh compensados (outubro/2026).',
  category: 'solar',
  source: 'Lei 14.300/2022, art. 27; REN ANEEL 1.000/2021, arts. 655-O a 655-Q.',
 },
 {
  id: 'gd3',
  term: 'GD III',
  fullName: 'Geração distribuída de usinas grandes',
  question: 'Você sabe o que é GD III?',
  answer:
   'É o grupo das usinas grandes: minigeração acima de 500 kW, de fonte não despachável (como solar sem bateria), em autoconsumo remoto ou geração compartilhada em que um único titular fica com 25% ou mais do excedente. Esse grupo paga 100% do Fio B até 2028 (art. 27, § 1º). Não é o caso de uma casa comum.',
  whereOnBill: 'No regime indicado na conta ("GD 3") e no contrato.',
  example: 'Um condomínio ou consórcio com usina acima de 500 kW pode cair no GD III.',
  category: 'solar',
  source: 'Lei 14.300/2022, art. 27, § 1º.',
 },
 {
  id: 'scee',
  term: 'SCEE',
  fullName: 'Sistema de Compensação de Energia Elétrica',
  question: 'Você sabe o que é SCEE?',
  answer:
   'É o sistema da Lei 14.300 em que a energia que você injeta na rede é cedida à distribuidora como empréstimo gratuito e depois compensada com o seu consumo, ou guardada como crédito. É o SCEE que faz o seu excedente virar desconto na conta.',
  whereOnBill:
   'Nas linhas da conta de quem tem solar (consumo compensado, energia injetada, benefício tarifário SCEE).',
  example: 'Sem o SCEE, cada kWh injetado se perderia; com ele, cada kWh vira crédito.',
  category: 'solar',
  source: 'Lei 14.300/2022, art. 1º, XIV.',
 },
 {
  id: 'micro-mini',
  term: 'Microgeração e Minigeração',
  fullName: 'Os dois tamanhos da GD',
  question: 'Você sabe a diferença entre micro e minigeração?',
  answer:
   'Microgeração é o sistema pequeno: potência instalada de até 75 kW em corrente alternada, como o de uma casa ou de um pequeno comércio. Minigeração é acima de 75 kW, até 3 MW para fontes não despacháveis (como solar sem bateria) e até 5 MW para fontes despacháveis.',
  whereOnBill: 'No pedido de acesso e no contrato com a distribuidora.',
  example: 'Uma casa com 5 kWp é microgeração; uma usina de 1 MW é minigeração.',
  category: 'solar',
  source: 'Lei 14.300/2022, art. 1º, XI e XIII.',
 },
 {
  id: 'kwp',
  term: 'kWp',
  fullName: 'quilowatt-pico',
  question: 'Você sabe o que é kWp?',
  answer:
   'É a potência máxima dos painéis, medida em condições padronizadas de teste em laboratório (STC: 1.000 W/m² de sol, célula a 25 °C, ar AM 1,5). O kWp é o "tamanho" do sistema, não o que ele gera por mês: a geração depende do sol, do telhado e das perdas. Some a potência de todos os painéis e chega no kWp do sistema.',
  whereOnBill: 'Na proposta e na ficha do sistema (não aparece na conta de luz).',
  example: '28 módulos de 610 Wp somam 17,08 kWp: é o sistema do caso de 1.500 kWh do portal.',
  category: 'solar',
  source: 'IEC 61215 (condições padrão de teste STC); INMETRO, Portaria 140/2022 (potência em Wp na etiqueta).',
 },
 {
  id: 'aneel',
  term: 'ANEEL',
  fullName: 'Agência Nacional de Energia Elétrica',
  question: 'Você sabe o que é ANEEL?',
  answer:
   'É a agência que regula e fiscaliza a energia elétrica no Brasil (Lei 9.427/1996). É ela que define as tarifas das distribuidoras, as bandeiras tarifárias e as regras da geração distribuída. Quando a ANEEL anuncia a bandeira do mês, é ela dizendo se gerar energia está mais barato ou mais caro.',
  whereOnBill: 'Nas resoluções que definem a tarifa da sua distribuidora e nas notícias da Escola CoopSun.',
  example: 'A Tarifa Hora Certa foi aprovada pela diretoria da ANEEL em 11/12/2026.',
  category: 'solar',
  source: 'Lei 9.427/1996, arts. 1º e 2º.',
 },
 {
  id: 'qgd',
  term: 'QGD',
  fullName: 'Quadro Geral de Distribuição',
  question: 'Você sabe o que é QGD?',
  answer:
   'É o quadro de luz da casa: a caixa com os disjuntores que recebe a energia do medidor e distribui para os circuitos da casa (iluminação, tomadas, chuveiro, ar-condicionado), com proteção contra sobrecarga e curto-circuito. É o "coração" da instalação elétrica. O circuito do inversor do sistema solar sai dele, com disjuntor próprio.',
  whereOnBill: 'Na parede da casa, perto do medidor (não aparece na conta de luz).',
  example: 'Desligou o disjuntor geral do QGD, desligou a casa toda.',
  category: 'solar',
  source:
   'ABNT NBR 5410 (quadro de distribuição: equipamento destinado a receber energia por uma ou mais alimentações e distribuí-la a um ou mais circuitos, com proteção, seccionamento, controle e/ou medição).',
 },
 {
  id: 'hora-certa',
  term: 'Hora Certa',
  fullName: 'Tarifa com preço por horário',
  question: 'Você sabe o que é Hora Certa?',
  answer:
   'É a tarifa aprovada pela ANEEL em 11/12/2026 em que o preço do kWh muda conforme o horário: ponta, intermediário e fora de ponta nos dias úteis, e o valor mais barato o dia todo aos sábados, domingos e feriados. Os benefícios e os percentuais da Lei 14.300 são preservados. O enquadramento é gradual, a partir de abril de 2028, pela média de consumo. Os valores por horário de cada distribuidora ainda não foram publicados, por isso ninguém pode prometer o efeito na sua conta hoje. Tem um tópico inteiro sobre ela na Escola CoopSun.',
  whereOnBill: 'Ainda não aparece na conta: os valores por horário por distribuidora ainda não foram publicados.',
  example: 'Quem entrar no SCEE a partir de 05/04/2027 vai direto para a Hora Certa, sem tarifa plana.',
  category: 'solar',
  source: 'ANEEL, notícias gov.br de 11/12/2026 (Hora Certa); Lei 14.300/2022.',
 },
];

export function glossaryByCategory(category: GlossaryCategory): GlossaryEntry[] {
 return GLOSSARY_ENTRIES.filter((e) => e.category === category);
}
