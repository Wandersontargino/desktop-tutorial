# Glossário da Escola CoopSun — fontes oficiais consultadas

> Conteúdo em `lib/glossary.ts`, seção em `app/estudo/page.tsx` (atrás do
> mesmo portão de cadastro da área de estudo). Cada definição do glossário
> foi verificada numa destas fontes antes de publicar. As fontes não
> precisam aparecer na página, mas o conteúdo tem que ser rastreável — é
> este arquivo que faz a rastreabilidade. Verificado em 14/12/2026.

## Sobre "QGD" e "FUB" (pedido por voz do Wanderson, 14/12 ~17:14)

- **"FUB" não é um termo do setor elétrico.** A busca por "FUB" como sigla
  de energia elétrica não retornou nenhum termo: todos os resultados
  apontam para "Fio B". Conclusão registrada: "FUB" é a transcrição por
  voz de "Fio B". Não existe entrada "FUB" no glossário; o Fio B é a
  entrada em destaque, com o cálculo. Se o Wanderson quiser dizer outra
  coisa com "FUB", ele corrige e a entrada entra depois.
- **"QGD" é Quadro Geral de Distribuição** — o quadro de luz da casa
  (quadro de disjuntores). Verificado na definição de quadro de
  distribuição da ABNT NBR 5410 (via NBR IEC 60050): equipamento
  destinado a receber energia elétrica por uma ou mais alimentações e
  distribuí-la a um ou mais circuitos, podendo desempenhar funções de
  proteção, seccionamento, controle e/ou medição. No mercado o mesmo
  quadro também aparece como QDC (quadro de distribuição de circuitos)
  ou QDG (quadro de distribuição geral).

## Lei nº 14.300/2022 (Marco Legal) — Planalto

Texto consolidado:
https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14300.htm

Verificado no texto (mesma leitura de `docs/area-estudo-fontes.md`):

- **Art. 1º, VI** — crédito de energia elétrica: excedente não compensado
  no ciclo em que foi gerado, registrado e alocado para uso em ciclos
  subsequentes.
- **Art. 1º, XI** — microgeração distribuída: potência instalada, em
  corrente alternada, menor ou igual a 75 kW.
- **Art. 1º, XIII** — minigeração distribuída: acima de 75 kW, até 5 MW
  para fontes despacháveis e até 3 MW para as não despacháveis.
- **Art. 1º, XIV** — SCEE: energia ativa injetada por unidade consumidora
  com micro ou minigeração distribuída na rede da distribuidora local,
  cedida a título de empréstimo gratuito e posteriormente compensada com
  o consumo ou contabilizada como crédito.
- **Art. 13** — "Os créditos de energia elétrica expiram em 60 (sessenta)
  meses após a data do faturamento."
- **Art. 16** — custo de disponibilidade: para GD II e GD III, o mínimo
  só se aplica se o consumo medido, sem as compensações, ficar abaixo
  dele (§ 1º).
- **Art. 26** — direito adquirido (GD I): regras anteriores até
  31/12/2045 para unidades existentes na publicação ou com pedido de
  acesso protocolado em até 12 meses dela (até 07/01/2023).
- **Art. 27** — Fio B: incidência, sobre toda a energia compensada, dos
  percentuais das componentes de remuneração, depreciação e
  operação/manutenção da distribuição: 15% a partir de 2023; 30% a
  partir de 2024; 45% a partir de 2025; 60% a partir de 2026; 75% a
  partir de 2027; 90% a partir de 2028; regra do art. 17 a partir de
  2029. § 1º: exceção da minigeração acima de 500 kW em fonte não
  despachável, autoconsumo remoto ou geração compartilhada com um
  titular com 25% ou mais do excedente (GD III, 100% do Fio B até 2028).

## Fio B — o cálculo

Fórmula: **Fio B (R$) = energia compensada (kWh) × valor unitário do
Fio B (R$/kWh, com tributos) × percentual do ano.**

Base oficial da fórmula: os três fatores vêm de fontes oficiais — a
energia compensada é lida na fatura; o valor unitário do Fio B é o da
tabela homologada da distribuidora (a REN ANEEL 1.000/2021, arts.
655-O a 655-Q, manda aplicar as tarifas e os descontos da resolução
homologatória conforme o enquadramento em GD I, GD II ou GD III); o
percentual do ano é o do art. 27 da Lei 14.300/2022. A multiplicação
dos três é a forma como a cobrança é calculada na prática (confirmada
em guias do setor que citam a mesma fórmula).

Exemplo com números reais e anonimizados (conta real já usada no
portal, outubro/2026, GD II — só números, nenhum dado pessoal):
999,28 kWh compensados × R$ 0,48147 por kWh × 60% ≈ R$ 288,68 de
Fio B. O valor unitário de R$ 0,48147 por kWh é o dessa conta,
derivado por aritmética dos dois números verificados da fatura
(R$ 288,68 ÷ 999,28 kWh ÷ 60% = R$ 0,48147 por kWh), e vale para
aquela distribuidora e aquele mês — cada distribuidora tem o seu, na
tabela homologada.

## TE e TUSD — ANEEL (PRORET)

- **TE** — Tarifa de Energia: valor monetário unitário determinado pela
  ANEEL, em R$/MWh, utilizado para efetuar o faturamento mensal
  referente ao consumo de energia.
- **TUSD** — Tarifa de Uso do Sistema de Distribuição: valor monetário
  unitário determinado pela ANEEL, em R$/MWh ou em R$/kW, utilizado
  para efetuar o faturamento mensal de usuários do sistema de
  distribuição de energia elétrica pelo uso do sistema.
- Fonte: ANEEL, PRORET Submódulo 7.1 (Estrutura Tarifária), seção de
  definições; também REN ANEEL 166/2005 (definições de TE, TUSD e
  componentes, incluindo Fio A).
- **Fio A**: componente da TUSD referente à transmissão (Rede Básica).
  Verificado na REN 166/2005 (art. 14: TUSD - Fio A) e no PRORET.

## Tributos na conta — MME e Constituição

Ministério de Minas e Energia, "Tributos cobrados na conta de
energia" (gov.br, atualizado 11/08/2023):
https://www.gov.br/mme/pt-br/acesso-a-informacao/perguntas-frequentes/tributos-cobrados-na-conta-de-energia

Verificado nessa página:

- **PIS/COFINS (federais)**: Programa de Integração Social e
  Contribuição para o Financiamento da Seguridade Social, tributos
  cobrados pela União, voltados para o trabalhador e para programas
  sociais do Governo Federal.
- **ICMS (estadual)**: Imposto sobre a Circulação de Mercadorias e
  Serviços, previsto no art. 155 da Constituição Federal de 1988;
  compete a cada estado e ao Distrito Federal fixar suas alíquotas. A
  distribuidora cobra o ICMS diretamente na conta de luz e repassa o
  valor ao Governo Estadual.
- **CIP (municipal)**: Contribuição para Custeio do Serviço de
  Iluminação Pública, prevista no art. 149-A da Constituição Federal
  de 1988.
- O ICMS é cobrado "por dentro" (o imposto integra a própria base de
  cálculo — LC 87/1996): por isso a conta é maior do que consumo vezes
  tarifa sem tributos. Nenhuma alíquota estadual específica é afirmada
  no glossário — cada estado fixa a sua.

## PIS e COFINS — as leis

- **PIS** — Programa de Integração Social, LC 7/1970: trabalhadores
  da iniciativa privada, administrado pela Caixa Econômica Federal.
- **CF/1988, art. 239**: a arrecadação do PIS passou a
  financiar o seguro-desemprego e o abono salarial (via FAT — Fundo
  de Amparo ao Trabalhador), e pelo menos 40% vai para o BNDES.
- **COFINS** — Contribuição para o Financiamento da Seguridade Social,
  LC 70/1991.
- **O que aparece na conta**: a fatura residencial traz as linhas
  "PIS" e "COFINS" no quadro de tributos. Fonte: LC 7/1970 e a
  página do MME citada acima.

## CIP / COSIP — iluminação pública

- **EC 39/2002** (19/12/2002) acrescentou o art. 149-A à Constituição:
  "Os Municípios e o Distrito Federal poderão instituir contribuição,
  na forma das respectivas leis, para o custeio do serviço de
  iluminação pública, observado o disposto no art. 150, I e III.
  Parágrafo único. É facultada a cobrança da contribuição a que se
  refere o caput, na fatura de consumo de energia elétrica."
- **CIP e COSIP são o mesmo tributo**: a conta pode imprimir "taxa de
  iluminação pública", "CIP" ou "COSIP"; o art. 149-A chama a matéria
  de contribuição para o custeio do serviço de iluminação pública.
  O valor é definido pela lei de cada município — não existe tabela
  nacional. Por isso o glossário não afirma nenhum valor de CIP como
  regra geral; os exemplos são de contas reais já verificadas.
- O solar não tira a CIP da conta: na conta real do portal, mesmo com
  solar, a CIP foi de R$ 142,52 (outubro/2026).

## Bandeira tarifária — ANEEL

- Sistema criado em 2015 pela ANEEL; cores definidas mês a mês pela
  previsão do custo de geração (REN ANEEL 1.000/2021, arts. 307 a
  310).
- Valores vigentes publicados pela ANEEL (sem tributos): verde, sem
  acréscimo; amarela, R$ 0,01885 por kWh (R$ 1,885 a cada 100 kWh);
  vermelha patamar 1, R$ 0,04463 por kWh (R$ 4,463 a cada 100 kWh);
  vermelha patamar 2, R$ 0,07877 por kWh (R$ 7,877 a cada 100 kWh).
- Dezembro de 2026 está com bandeira verde (terceiro mês seguido),
  conforme comunicado da ANEEL de 27/11/2026.

## Custo de disponibilidade — REN ANEEL 1.000/2021

- Valor mínimo da fatura: 30 kWh (monofásico), 50 kWh (bifásico),
  100 kWh (trifásico). Para GD II e GD III, o mínimo só se aplica se
  o consumo medido da rede, sem as compensações, ficar abaixo dele
  (Lei 14.300/2022, art. 16, § 1º).

## kWh, kWp, ANEEL, QGD

- **kWh** — quilowatt-hora: 1.000 W × 1 h. Unidade de energia do
  Sistema Internacional.
- **kWp** — quilowatt-pico: potência máxima dos módulos medida em
  condições padronizadas de teste (STC, norma IEC 61215):
  irradiância de 1.000 W/m², temperatura da célula de 25 °C, massa
  de ar AM 1,5. A potência em Wp aparece na etiqueta e no registro
  do INMETRO (Portaria INMETRO 140/2022).
- **ANEEL** — Agência Nacional de Energia Elétrica, instituída pela
  Lei 9.427/1996, art. 1º (autarquia sob regime especial, vinculada
  ao Ministério de Minas e Energia); art. 2º: regular e fiscalizar
  a produção, transmissão, distribuição e comercialização de energia
  elétrica. Texto: https://www.planalto.gov.br/ccivil_03/leis/l9427cons.htm
- **QGD** — Quadro Geral de Distribuição: definição de quadro de
  distribuição da ABNT NBR 5410 (via NBR IEC 60050), citada acima.

## Hora Certa — já verificada em `docs/area-estudo-fontes.md`

Aprovada pela ANEEL em 11/12/2026; efeitos para quem tem solar
descritos nas duas notícias gov.br/ANEEL de 11/12/2026. O glossário
traz só o resumo e aponta para o tópico da Escola; os valores por
horário por distribuidora ainda não foram publicados.

## Novas entradas 14/12/2026 (33) — fontes

Verificado em 14/12/2026. Nenhum item ficou de fora: os 33 têm
fonte oficial ou técnica confiável.

### UC, TUSDg e B4a (termos de conta)

- **UC** — REN ANEEL 1.000/2021, art. 2º, inciso L: "unidade
  consumidora: conjunto composto por instalações, ramal de entrada,
  equipamentos elétricos, condutores, acessórios e, no caso de conexão
  em tensão maior ou igual a 2,3 kV, a subestação, sendo caracterizado
  por: a) recebimento de energia elétrica em apenas um ponto de
  conexão; b) medição individualizada; c) pertencente a um único
  consumidor; e d) localizado em um mesmo imóvel ou em imóveis
  contíguos".
- **TUSDg** — Lei 14.300/2022, art. 18 (livre acesso mediante
  ressarcimento do custo de transporte pelas unidades com
  minigeração); REN ANEEL 1.000/2021, arts. 655-I (Grupo B) e 655-J
  (Grupo A): "Faturamento Uso Injeção = (Injeção − Consumo) × TUSDg",
  em que TUSDg é a Tarifa de Uso do Sistema de Distribuição aplicável
  a central geradora, em R$/kW.
- **B4a** — REN ANEEL 1.000/2021, art. 190: para a classe iluminação
  pública aplicam-se as tarifas do subgrupo B4a no Grupo B; nas
  tabelas homologadas da ANEEL, B4a é "rede de distribuição" e B4b é
  "bulbo da lâmpada".

### Do sistema: FV, CC, CA, MPPT, kW, MW, GW, MWh

- **FV, CC, CA** — ABNT NBR 5410 e NBR 16690 (sistemas
  fotovoltaicos); Sistema Internacional de Unidades (60 Hz no Brasil).
- **MPPT** — literatura técnica de inversores (Maximum Power Point
  Tracking): o controlador mantém o painel no ponto de máxima
  potência (P = V × I), ajustando tensão e corrente conforme
  irradiância, temperatura e sombra.
- **kW, MW, GW, MWh** — Sistema Internacional de Unidades
  (1 kW = 1.000 W; 1 MW = 1.000 kW; 1 GW = 1.000 MW;
  1 MWh = 1.000 kWh). O dado de 55 GW de GD no Brasil é da ANEEL,
  dezembro/2026 (GD 55.705 MW, via Editora Brasil Energia).

### Tecnologias de célula: PERC, TOPCon, HJT

- Expansões: PERC (Passivated Emitter and Rear Cell), TOPCon (Tunnel
  Oxide Passivated Contact), HJT (Heterojunction Technology).
- Participação na produção de células em 2025 (ITRPV, 17ª edição,
  2026): TOPCon ~75%, PERC ~14%, HJT ~5%. O TOPCon ultrapassou o
  PERC como tecnologia dominante em 2024; o HJT perde menos com o
  calor (coeficiente de temperatura ~-0,24%/°C, contra ~-0,26 a
  -0,29%/°C do TOPCon e ~-0,34%/°C do PERC).

### Projeto e obra: ART, CREA, NR-10, NR-35

- **ART** — Lei 6.496/1977.
- **CREA** — Lei 5.194/1966 (cria o CONFEA e os CREAs).
- **NR-10** — MTE, Portaria 3.214/1978.
- **NR-35** — MTE, Portaria SIT 313/2012 (trabalho em altura acima
  de 2 metros).

### Regulação e mercado: REN, PRORET, EMUC, ONS, CCEE, MME, EPE, CDE, ACL, ACR, PLD

- **REN** — ANEEL (resoluções normativas); REN ANEEL 1.000/2021.
- **PRORET** — ANEEL, Procedimentos de Regulação Tarifária;
  Submódulo 7.1 (estrutura tarifária: TE e TUSD).
- **EMUC** — Lei 14.300/2022, art. 1º, VII: "empreendimento com
  múltiplas unidades consumidoras: conjunto de unidades consumidoras
  localizadas em uma mesma propriedade ou em propriedades contíguas,
  sem separação por vias públicas, passagem aérea ou subterrânea ou
  por propriedades de terceiros não integrantes do empreendimento, em
  que as instalações para atendimento das áreas de uso comum, por meio
  das quais se conecta a microgeração ou minigeração distribuída,
  constituam uma unidade consumidora distinta, com a utilização da
  energia elétrica de forma independente, de responsabilidade do
  condomínio, da administração ou do proprietário do empreendimento".
- **ONS** — Lei 9.648/1998, art. 13.
- **CCEE** — Lei 10.848/2004, art. 4º.
- **MME** — Ministério de Minas e Energia (gov.br/mme).
- **EPE** — Lei 10.847/2004.
- **CDE** — Lei 10.438/2002, art. 13.
- **ACL e ACR** — Lei 10.848/2004.
- **PLD** — CCEE (preço de liquidação das diferenças, calculado
  semanalmente).

### Normas e certificação: ABNT, NBR, IEC, INMETRO

- **ABNT** — Associação Brasileira de Normas Técnicas, fundada em
  1940.
- **NBR** — Norma Brasileira (ABNT); NBR 5410 (instalações elétricas)
  e NBR 16690 (sistemas fotovoltaicos).
- **IEC** — International Electrotechnical Commission, fundada em
  1906; IEC 61215 (módulos) e IEC 62109 (inversores).
- **INMETRO** — Lei 5.966/1973; Portaria INMETRO 140/2022 (etiqueta
  com a potência em Wp).

## Números reais usados nos exemplos (anonimizados, já verificados)

Todos já estavam no portal ou nos registros da plataforma; nenhum
dado pessoal (sem nome, CPF, endereço, UC, conta contrato):

- Caso de referência: 409 kWh, tarifa R$ 1,326789 por kWh com
  tributos, conta R$ 613,86.
- Caso de 1.500 kWh: CIP R$ 178,21; sistema 28 módulos, 17,08 kWp.
- Conta real outubro/2026 (GD II): 999,28 kWh compensados, 944 kWh
  injetados, saldo de créditos 492,29 kWh, Fio B R$ 288,68,
  CIP R$ 142,52.
- Bandeira amarela: 200 kWh × R$ 0,01885 = R$ 3,77 (aritmética dos
  valores vigentes da ANEEL).

## O que NÃO entra no glossário (e por quê)

- **"FUB" como termo próprio** — não existe no setor elétrico (ver
  seção acima). É "Fio B".
- **Alíquota de ICMS do Pará** — não verificada; cada estado fixa a
  sua. O glossário não afirma nenhuma.
- **Valor unitário do Fio B como regra geral** — muda por
  distribuidora e por mês; o glossário dá a fórmula e um exemplo
  real, e manda consultar a tabela homologada.
- **ECR 52,4%** — estimativa preliminar, sem confirmação oficial.
- **Efeito da Hora Certa na conta** — valores por horário por
  distribuidora ainda não publicados.

## Regra de manutenção

Nova entrada ou correção: verificar a afirmação na fonte oficial
ANTES de editar `lib/glossary.ts`, registrar a fonte aqui, e manter
o teste de `tests/glossary.test.mjs` passando (nenhuma afirmação
proibida; Fio B com fórmula e exemplo real). PASEP removido do
glossário em 14/12/2026 a pedido do Wanderson (não tem a ver com a
conta de luz) — não reintroduzir. "UC" como termo do glossário é
sigla do setor e pode aparecer; o que nunca pode aparecer é o número
de uma unidade consumidora — o teste proíbe `UC` seguido de dígito.
