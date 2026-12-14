// Glossário da Escola CoopSun — termos e siglas em tom de pergunta, como
// quem abre a conta com a pessoa: "Você sabe o que você paga hoje na sua
// conta de energia? Você sabe o que é CIP? Você sabe o que é PIS? Você
// sabe o que é GD? GD II?" Cada entrada responde a uma dessas perguntas,
// para tirar TODA a dúvida do cliente.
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
 'Você sabe o que você paga hoje na sua conta de energia? Você sabe o que é CIP? Você sabe o que é PIS? Você sabe o que é GD? GD II?';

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
   'A distribuidora é empresa privada, por isso recolhe PIS.',
  category: 'conta',
  source: 'LC 7/1970; CF/1988, art. 239; MME, "Tributos cobrados na conta de energia".',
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
 {
  id: 'uc',
  term: 'UC',
  fullName: 'Unidade Consumidora',
  question: 'Você sabe o que é UC?',
  answer:
   'É a sua ligação com a distribuidora: cada casa, comércio ou indústria é uma unidade consumidora, com um número próprio. É por esse número que a distribuidora identifica o seu medidor e a sua conta. A UC é o conjunto das instalações que recebem energia em um só ponto de conexão, com medição individualizada, de um único consumidor.',
  whereOnBill: 'No cabeçalho da conta, no campo "Unidade Consumidora" ou "UC".',
  example:
   'Quando você liga para a distribuidora, o primeiro dado que pedem é o número da UC.',
  category: 'conta',
  source: 'REN ANEEL 1.000/2021, art. 2º, inciso L (unidade consumidora).',
 },
 {
  id: 'tusd-g',
  term: 'TUSDg',
  fullName: 'Tarifa de Uso do Sistema de Distribuição para a Geração',
  question: 'Você sabe o que é TUSDg?',
  answer:
   'É a tarifa que a distribuidora cobra pelo uso da rede para a energia que o seu sistema injeta nela. Ela é calculada sobre a demanda de injeção, em kW: só há cobrança quando a injeção é maior que o consumo no momento. Não é o Fio B: o Fio B incide sobre a energia compensada, em kWh; a TUSDg é sobre a injeção, em kW.',
  whereOnBill:
   'Na conta de quem tem solar, na linha de uso da injeção ou "Demanda de Geração", quando a injeção supera o consumo.',
  example:
   'Se o sistema injeta 4 kW e a casa consome 2 kW no mesmo instante, a TUSDg incide sobre os 2 kW de diferença.',
  category: 'conta',
  source: 'Lei 14.300/2022, art. 18; REN ANEEL 1.000/2021, arts. 655-I (Grupo B) e 655-J (Grupo A).',
 },
 {
  id: 'b4a',
  term: 'B4a',
  fullName: 'Subgrupo B4a da iluminação pública',
  question: 'Você sabe o que é B4a?',
  answer:
   'É o subgrupo tarifário da iluminação pública no Grupo B, a baixa tensão: a tarifa da luz da rua na rede de distribuição. A ANEEL divide a baixa tensão em subgrupos: B1 residencial, B2 rural, B3 demais classes e B4 iluminação pública, que se divide em B4a (rede de distribuição) e B4b (bulbo da lâmpada).',
  whereOnBill:
   'Não aparece na sua conta residencial: é a tarifa da iluminação pública da cidade, definida pela ANEEL.',
  example: 'Em alguns municípios, a CIP é calculada a partir da tarifa B4a.',
  category: 'conta',
  source:
   'REN ANEEL 1.000/2021, art. 190 (classe iluminação pública, subgrupo B4a); tabelas homologadas da ANEEL.',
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
 {
  id: 'fv',
  term: 'FV',
  fullName: 'Fotovoltaico',
  question: 'Você sabe o que é FV?',
  answer:
   'É a tecnologia que transforma a luz do sol em energia elétrica: "foto" (luz) mais "voltaico" (eletricidade). O painel fotovoltaico é feito de células de silício que geram corrente contínua quando recebem luz. "FV" aparece em tudo no setor: sistema FV, usina FV, módulo FV.',
  whereOnBill: null,
  example: 'Um sistema FV de 5 kWp no telhado de uma casa é o mais comum.',
  category: 'solar',
  source: 'ABNT NBR 16690 (sistemas fotovoltaicos); IEC 61215 (módulos).',
 },
 {
  id: 'cc',
  term: 'CC',
  fullName: 'Corrente Contínua',
  question: 'Você sabe o que é CC?',
  answer:
   'É a corrente que anda sempre no mesmo sentido, com polos positivo e negativo fixos: é o que o painel gera e o que a bateria guarda. O inversor transforma a CC em CA para a casa usar.',
  whereOnBill: null,
  example: 'O painel gera em CC; a tomada da casa usa CA.',
  category: 'solar',
  source: 'ABNT NBR 5410 (corrente contínua); Sistema Internacional de Unidades.',
 },
 {
  id: 'ca',
  term: 'CA',
  fullName: 'Corrente Alternada',
  question: 'Você sabe o que é CA?',
  answer:
   'É a corrente que muda de sentido várias vezes por segundo: é o que chega na tomada da sua casa e alimenta os eletrodomésticos. No Brasil, a rede é CA de 60 Hz, ou seja, 60 ciclos por segundo.',
  whereOnBill: null,
  example: 'A energia que sai do inversor já é CA de 60 Hz, igual à da rede.',
  category: 'solar',
  source: 'ABNT NBR 5410; Sistema Internacional de Unidades (60 Hz no Brasil).',
 },
 {
  id: 'mppt',
  term: 'MPPT',
  fullName: 'Rastreamento do Ponto de Máxima Potência',
  question: 'Você sabe o que é MPPT?',
  answer:
   'É a função do inversor que busca, a cada instante, o ponto em que o painel gera o máximo de potência, ajustando tensão e corrente. O ponto muda o tempo todo: o sol muda, a temperatura muda e a sombra muda. Sem o MPPT, o painel geraria menos.',
  whereOnBill: null,
  example: 'De manhã e no fim da tarde, o MPPT ajusta o inversor para tirar o melhor do sol fraco.',
  category: 'solar',
  source:
   'Literatura técnica de inversores (MPPT: Maximum Power Point Tracking — rastreador do ponto de máxima potência).',
 },
 {
  id: 'kw',
  term: 'kW',
  fullName: 'quilowatt',
  question: 'Você sabe o que é kW?',
  answer:
   'É a unidade de potência: 1 kW é 1.000 watts. Potência é a "força" no momento: um chuveiro de 5.500 W tem 5,5 kW de potência, e um sistema de 5 kWp tem 5 kW de pico. Não confunda com kWh, que é a energia acumulada no tempo.',
  whereOnBill: 'Na potência dos aparelhos e no tamanho do sistema (não aparece como linha na conta de luz).',
  example: 'Um ar-condicionado de 12.000 BTU consome cerca de 1 kW de energia elétrica.',
  category: 'solar',
  source: 'Sistema Internacional de Unidades (1 kW = 1.000 W).',
 },
 {
  id: 'mw',
  term: 'MW',
  fullName: 'megawatt',
  question: 'Você sabe o que é MW?',
  answer:
   'É a unidade de potência para usinas: 1 MW é 1.000 kW. A casa usa kW; uma usina solar grande usa MW. Para comparar: 1 MW é a potência de pico de cerca de 200 casas com 5 kWp cada.',
  whereOnBill: null,
  example: 'Uma usina de 1 MW equivale a cerca de 200 sistemas de 5 kWp.',
  category: 'solar',
  source: 'Sistema Internacional de Unidades (1 MW = 1.000 kW).',
 },
 {
  id: 'gw',
  term: 'GW',
  fullName: 'gigawatt',
  question: 'Você sabe o que é GW?',
  answer:
   'É a unidade de potência para o país inteiro: 1 GW é 1.000 MW. A capacidade solar do Brasil se mede em GW: a geração distribuída do país passa de 55 GW instalados, segundo a ANEEL (dezembro/2026).',
  whereOnBill: null,
  example: 'A geração distribuída no Brasil passa de 55 GW, segundo a ANEEL.',
  category: 'solar',
  source: 'Sistema Internacional de Unidades (1 GW = 1.000 MW); ANEEL, dados de dezembro/2026 (GD 55.705 MW).',
 },
 {
  id: 'mwh',
  term: 'MWh',
  fullName: 'megawatt-hora',
  question: 'Você sabe o que é MWh?',
  answer:
   'É a unidade de energia para grandes quantidades: 1 MWh é 1.000 kWh. A conta da casa vem em kWh; a energia de uma usina ou de uma cidade se mede em MWh.',
  whereOnBill: null,
  example: 'Uma usina de 1 MW gerando por 1 hora produz 1 MWh.',
  category: 'solar',
  source: 'Sistema Internacional de Unidades (1 MWh = 1.000 kWh).',
 },
 {
  id: 'perc',
  term: 'PERC',
  fullName: 'Célula com emissor e traseira passivados',
  question: 'Você sabe o que é PERC?',
  answer:
   'É uma tecnologia de célula do painel: uma camada fina e refletora atrás da célula devolve para dentro a luz que passou direto, dando uma segunda chance de gerar energia. O PERC dominou o mercado por anos e ainda equipa muitos módulos instalados; nos módulos novos, o TOPCon já é a tecnologia mais usada.',
  whereOnBill: null,
  example: 'Os módulos mais antigos do mercado usam PERC; os novos já saem com TOPCon.',
  category: 'solar',
  source: 'ITRPV, 17ª edição (2026): PERC ~14% da produção de células em 2025; TOPCon ~75%.',
 },
 {
  id: 'topcon',
  term: 'TOPCon',
  fullName: 'Contato passivado por óxido em túnel',
  question: 'Você sabe o que é TOPCon?',
  answer:
   'É uma tecnologia de célula mais nova: uma camada finíssima de óxido com silício dopado atrás da célula reduz as perdas e o painel gera mais que o PERC, perdendo menos com o calor e com o tempo. É a tecnologia mais usada nos módulos novos: cerca de 75% das células produzidas em 2025 são TOPCon.',
  whereOnBill: null,
  example: 'Os módulos novos do mercado já saem de fábrica com célula TOPCon.',
  category: 'solar',
  source: 'ITRPV, 17ª edição (2026): TOPCon ~75% da produção de células em 2025.',
 },
 {
  id: 'hjt',
  term: 'HJT',
  fullName: 'Heterojunção',
  question: 'Você sabe o que é HJT?',
  answer:
   'É uma tecnologia de célula que junta uma fatia de silício cristalino com camadas finas de silício amorfo nas duas faces: ela perde menos com o calor do que o PERC e o TOPCon e mantém a eficiência melhor em dias muito quentes. É uma das tecnologias mais eficientes do mercado, mas ainda mais cara e com cerca de 5% da produção de células.',
  whereOnBill: null,
  example: 'Em telhado muito quente, o HJT mantém a eficiência melhor que as outras células.',
  category: 'solar',
  source: 'ITRPV, 17ª edição (2026): HJT ~5% da produção de células em 2025.',
 },
 {
  id: 'art',
  term: 'ART',
  fullName: 'Anotação de Responsabilidade Técnica',
  question: 'Você sabe o que é ART?',
  answer:
   'É o documento que registra quem é o engenheiro responsável por uma obra ou serviço de engenharia. O projeto, a instalação e a homologação do sistema solar têm ART: é ela que garante que um profissional habilitado responde pelo trabalho.',
  whereOnBill: null,
  example: 'A homologação do sistema na distribuidora pede a ART do projeto.',
  category: 'solar',
  source: 'Lei 6.496/1977 (ART).',
 },
 {
  id: 'crea',
  term: 'CREA',
  fullName: 'Conselho Regional de Engenharia e Agronomia',
  question: 'Você sabe o que é CREA?',
  answer:
   'É o órgão que registra e fiscaliza engenheiros, agrônomos e técnicos no seu estado. É no CREA que o engenheiro registra a ART do projeto solar e onde se confere se ele está habilitado.',
  whereOnBill: null,
  example: 'O engenheiro do projeto solar tem registro ativo no CREA do Pará.',
  category: 'solar',
  source: 'Lei 5.194/1966 (cria o CONFEA e os CREAs).',
 },
 {
  id: 'nr10',
  term: 'NR-10',
  fullName: 'Norma Regulamentadora 10',
  question: 'Você sabe o que é NR-10?',
  answer:
   'É a norma do Ministério do Trabalho que define as regras de segurança para quem trabalha com eletricidade: desligar, travar, testar e usar os equipamentos de proteção. Quem instala solar trabalha com energia e precisa seguir a NR-10.',
  whereOnBill: null,
  example: 'A equipe que instala os painéis trabalha seguindo a NR-10.',
  category: 'solar',
  source: 'MTE, NR-10 (Portaria 3.214/1978).',
 },
 {
  id: 'nr35',
  term: 'NR-35',
  fullName: 'Norma Regulamentadora 35',
  question: 'Você sabe o que é NR-35?',
  answer:
   'É a norma do Ministério do Trabalho para trabalho em altura: acima de 2 metros do chão, com risco de queda. Instalar painel no telhado é trabalho em altura, por isso a equipe usa cinto, trava-quedas e andaime seguindo a NR-35.',
  whereOnBill: null,
  example: 'Telhado com mais de 2 metros de altura: a instalação segue a NR-35.',
  category: 'solar',
  source: 'MTE, NR-35 (Portaria SIT 313/2012).',
 },
 {
  id: 'ren',
  term: 'REN',
  fullName: 'Resolução Normativa',
  question: 'Você sabe o que é REN?',
  answer:
   'É o nome das resoluções da ANEEL: as regras detalhadas do setor elétrico. A REN 1.000/2021 é a principal: ela reúne as regras do fornecimento, da conta e da geração distribuída.',
  whereOnBill: null,
  example: 'Quando o glossário cita "REN 1.000/2021", está citando a resolução da ANEEL.',
  category: 'solar',
  source: 'ANEEL (resoluções normativas); REN ANEEL 1.000/2021.',
 },
 {
  id: 'proret',
  term: 'PRORET',
  fullName: 'Procedimentos de Regulação Tarifária',
  question: 'Você sabe o que é PRORET?',
  answer:
   'É o manual da ANEEL com os procedimentos de como as tarifas são calculadas e revisadas. O Submódulo 7.1, por exemplo, define a estrutura tarifária: o que é TE, o que é TUSD e como elas se dividem.',
  whereOnBill: null,
  example: 'A definição oficial de TE e TUSD está no PRORET Submódulo 7.1.',
  category: 'solar',
  source: 'ANEEL, PRORET Submódulo 7.1 (já usado como fonte de TE e TUSD no glossário).',
 },
 {
  id: 'emuc',
  term: 'EMUC',
  fullName: 'Empreendimento com Múltiplas Unidades Consumidoras',
  question: 'Você sabe o que é EMUC?',
  answer:
   'É um conjunto de unidades consumidoras no mesmo imóvel ou em imóveis vizinhos, sem separação por rua ou por terreno de terceiro, que dividem a energia de um mesmo sistema: é o modelo da geração compartilhada. Um condomínio ou um grupo de vizinhos pode formar um EMUC, e a energia das áreas comuns usa uma unidade consumidora própria.',
  whereOnBill: null,
  example: 'Um condomínio com uma usina no telhado do salão de festas pode ser um EMUC.',
  category: 'solar',
  source: 'Lei 14.300/2022, art. 1º, VII.',
 },
 {
  id: 'ons',
  term: 'ONS',
  fullName: 'Operador Nacional do Sistema Elétrico',
  question: 'Você sabe o que é ONS?',
  answer:
   'É o órgão que opera o sistema elétrico do Brasil: ele decide, a cada instante, quais usinas geram e como a energia viaja pelas linhas de transmissão, para o sistema não faltar nem sobrar energia.',
  whereOnBill: null,
  example: 'Quando falta chuva no Sudeste, o ONS manda gerar mais nas outras regiões.',
  category: 'solar',
  source: 'Lei 9.648/1998, art. 13 (ONS).',
 },
 {
  id: 'ccee',
  term: 'CCEE',
  fullName: 'Câmara de Comercialização de Energia Elétrica',
  question: 'Você sabe o que é CCEE?',
  answer:
   'É a câmara que organiza a compra e venda de energia no mercado: ela registra os contratos, mede quem gerou e quem consumiu, e liquida as diferenças pelo PLD.',
  whereOnBill: null,
  example: 'No mercado livre, a energia é negociada e liquidada pela CCEE.',
  category: 'solar',
  source: 'Lei 10.848/2004, art. 4º (CCEE).',
 },
 {
  id: 'mme',
  term: 'MME',
  fullName: 'Ministério de Minas e Energia',
  question: 'Você sabe o que é MME?',
  answer:
   'É o ministério do governo federal que formula a política de energia e mineração do país: ele propõe as leis e os programas do setor. As regras da conta de luz e da geração distribuída começam nas políticas do MME.',
  whereOnBill: null,
  example: 'A página do MME explica os tributos cobrados na conta de energia.',
  category: 'solar',
  source: 'gov.br/mme (Ministério de Minas e Energia).',
 },
 {
  id: 'epe',
  term: 'EPE',
  fullName: 'Empresa de Pesquisa Energética',
  question: 'Você sabe o que é EPE?',
  answer:
   'É a empresa pública que faz os estudos e o planejamento da energia no Brasil: ela projeta quanto o país vai precisar de energia nos próximos anos e onde construir usinas e linhas.',
  whereOnBill: null,
  example: 'Os planos de expansão da energia solar passam pelos estudos da EPE.',
  category: 'solar',
  source: 'Lei 10.847/2004 (EPE).',
 },
 {
  id: 'cde',
  term: 'CDE',
  fullName: 'Conta de Desenvolvimento Energético',
  question: 'Você sabe o que é CDE?',
  answer:
   'É um fundo do setor elétrico que paga políticas públicas de energia: a luz no campo, a tarifa social e a energia de regiões isoladas. O dinheiro da CDE vem de encargos embutidos na conta de luz.',
  whereOnBill: 'Embutida no preço da conta, nos encargos da TUSD (não aparece em linha própria).',
  example: 'Parte do que você paga na conta vai para a CDE, que leva luz para quem está longe da rede.',
  category: 'solar',
  source: 'Lei 10.438/2002, art. 13 (CDE).',
 },
 {
  id: 'acl',
  term: 'ACL',
  fullName: 'Ambiente de Contratação Livre',
  question: 'Você sabe o que é ACL?',
  answer:
   'É o mercado em que o consumidor escolhe de quem compra a energia e negocia o preço: é o mercado livre. Hoje ele é para grandes consumidores; a abertura para os pequenos está prevista em lei.',
  whereOnBill: null,
  example: 'Uma indústria que compra energia direto de uma usina está no ACL.',
  category: 'solar',
  source: 'Lei 10.848/2004 (ACL e ACR).',
 },
 {
  id: 'acr',
  term: 'ACR',
  fullName: 'Ambiente de Contratação Regulado',
  question: 'Você sabe o que é ACR?',
  answer:
   'É o mercado em que a energia é comprada pelas distribuidoras em leilão, com preço regulado pela ANEEL: é o mercado da sua casa. A conta da casa é do ACR; o mercado livre é o ACL.',
  whereOnBill: 'É o mercado da sua conta de luz: a distribuidora compra no ACR e entrega na sua casa.',
  example: 'A energia da sua casa vem do ACR, com tarifa definida pela ANEEL.',
  category: 'solar',
  source: 'Lei 10.848/2004 (ACL e ACR).',
 },
 {
  id: 'pld',
  term: 'PLD',
  fullName: 'Preço de Liquidação das Diferenças',
  question: 'Você sabe o que é PLD?',
  answer:
   'É o preço da energia no mercado de curto prazo: quando alguém gerou mais ou consumiu mais do que contratou, a diferença é liquidada pelo PLD. Ele muda toda semana, conforme o custo de gerar energia.',
  whereOnBill: null,
  example: 'Na seca, gerar fica mais caro e o PLD sobe.',
  category: 'solar',
  source: 'CCEE (PLD: preço de liquidação das diferenças, calculado semanalmente).',
 },
 {
  id: 'abnt',
  term: 'ABNT',
  fullName: 'Associação Brasileira de Normas Técnicas',
  question: 'Você sabe o que é ABNT?',
  answer:
   'É a entidade que escreve as normas técnicas brasileiras: as NBRs. A NBR 5410, das instalações elétricas, e a NBR 16690, dos sistemas fotovoltaicos, são normas da ABNT.',
  whereOnBill: null,
  example: 'A instalação elétrica da casa segue a NBR 5410, da ABNT.',
  category: 'solar',
  source: 'ABNT (Associação Brasileira de Normas Técnicas, fundada em 1940).',
 },
 {
  id: 'nbr',
  term: 'NBR',
  fullName: 'Norma Brasileira',
  question: 'Você sabe o que é NBR?',
  answer:
   'É o nome das normas técnicas da ABNT: cada NBR é uma regra de como fazer algo com segurança e qualidade. Na energia solar, as principais são a NBR 5410 (instalações elétricas) e a NBR 16690 (sistemas fotovoltaicos).',
  whereOnBill: null,
  example: 'O quadro de luz da casa segue a NBR 5410.',
  category: 'solar',
  source: 'ABNT (NBR: Norma Brasileira).',
 },
 {
  id: 'iec',
  term: 'IEC',
  fullName: 'Comissão Eletrotécnica Internacional',
  question: 'Você sabe o que é IEC?',
  answer:
   'É a organização internacional que escreve as normas de eletricidade e eletrônica: as normas IEC valem no mundo todo. Os módulos solares são testados pela IEC 61215, e os inversores pela IEC 62109.',
  whereOnBill: null,
  example: 'A etiqueta do módulo traz a IEC 61215: é o teste internacional do painel.',
  category: 'solar',
  source: 'IEC (International Electrotechnical Commission, fundada em 1906); IEC 61215.',
 },
 {
  id: 'inmetro',
  term: 'INMETRO',
  fullName: 'Instituto Nacional de Metrologia, Qualidade e Tecnologia',
  question: 'Você sabe o que é INMETRO?',
  answer:
   'É o instituto federal que certifica produtos no Brasil: ele testa os módulos solares e coloca a etiqueta com a potência em Wp. Só entra no mercado o módulo com a certificação do INMETRO.',
  whereOnBill: null,
  example: 'A potência do módulo, em Wp, está na etiqueta do INMETRO.',
  category: 'solar',
  source: 'Lei 5.966/1973 (INMETRO); Portaria INMETRO 140/2022.',
 },
];

export function glossaryByCategory(category: GlossaryCategory): GlossaryEntry[] {
 return GLOSSARY_ENTRIES.filter((e) => e.category === category);
}
