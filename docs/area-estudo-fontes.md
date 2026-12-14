# Área de estudo "Aprenda energia solar" — fontes oficiais consultadas

> Conteúdo em `lib/study.ts`, página em `app/estudo/page.tsx`. Cada
> afirmação da área de estudo foi verificada numa destas fontes antes de
> publicar. As fontes não precisam aparecer na página, mas o conteúdo tem
> que ser rastreável — é este arquivo que faz a rastreabilidade. Verificado
> em 14/12/2026.

## Lei nº 14.300/2022 (Marco Legal da Micro e Minigeração Distribuída)

Texto consolidado — Presidência da República (Planalto):
https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14300.htm

Verificado no texto, artigo por artigo:

- **Art. 1º, XIV** — SCEE: sistema no qual a energia ativa é injetada por
  unidade consumidora com micro ou minigeração distribuída na rede da
  distribuidora local, cedida a título de empréstimo gratuito e
  posteriormente compensada com o consumo ou contabilizada como crédito.
- **Art. 1º, VI** — crédito de energia elétrica: excedente não compensado
  no ciclo em que foi gerado, registrado e alocado para uso em ciclos
  subsequentes.
- **Art. 1º, XI** — microgeração distribuída: potência instalada, em
  corrente alternada, menor ou igual a 75 kW, com cogeração qualificada ou
  fontes renováveis.
- **Art. 1º, XIII** — minigeração distribuída: acima de 75 kW, até 5 MW
  para fontes despacháveis e até 3 MW para as não despacháveis.
- **Art. 13** — "Os créditos de energia elétrica expiram em 60 (sessenta)
  meses após a data do faturamento."
- **Art. 26** — as disposições do art. 17 não se aplicam até 31/12/2045
  para unidades existentes na data da publicação ou que protocolarem
  solicitação de acesso em até 12 meses dela (até 07/01/2023). § 1º: o
  faturamento incide só sobre a diferença positiva entre o consumido e a
  soma da energia injetada com os créditos acumulados. § 2º: perda do
  direito (fim do contrato, salvo troca de titularidade; irregularidade
  no medidor atribuível ao consumidor; aumento de potência pedido depois
  do prazo). § 3º: prazos para dar início à injeção — 120 dias para
  microgeradores, 12 meses para minigeradores de fonte solar, 30 meses
  para minigeradores das demais fontes.
- **Art. 27** — faturamento das unidades fora do art. 26: incidência,
  sobre toda a energia compensada, dos percentuais das componentes de
  remuneração, depreciação e operação/manutenção da distribuição: 15% a
  partir de 2023; 30% a partir de 2024; 45% a partir de 2025; 60% a partir
  de 2026; 75% a partir de 2027; 90% a partir de 2028; regra do art. 17 a
  partir de 2029. § 1º: exceção da minigeração acima de 500 kW em fonte
  não despachável, autoconsumo remoto ou geração compartilhada com um
  titular com 25% ou mais do excedente (100% do Fio B até 2028). § 2º:
  quem protocolou entre o 13º e o 18º mês só entra no art. 17 a partir de
  2031.

## Tarifa Hora Certa — aprovação e efeitos oficiais

ANEEL (gov.br), notícias de 11/12/2026:

- "Como fica a Tarifa Hora Certa para quem tem geração própria"
  (publicado 11/12/2026 18:09):
  https://www.gov.br/aneel/pt-br/assuntos/noticias/2026/como-fica-a-tarifa-hora-certa-para-quem-tem-geracao-propria
- "Entenda o que muda na sua conta de energia com a aprovação da Tarifa
  Hora Certa" (publicado 11/12/2026 13:18):
  https://www.gov.br/aneel/pt-br/assuntos/noticias/2026/entenda-o-que-muda-na-sua-conta-de-energia-com-a-aprovacao-da-tarifa-hora-certa

Verificado nestas páginas:

- Aprovada em 11/12/2026 pela diretoria colegiada da ANEEL; moderniza a
  Tarifa Branca; preços diferentes por horário (ponta, intermediário e
  fora de ponta nos dias úteis; sábados, domingos e feriados, o valor mais
  barato o dia todo).
- Benefícios e percentuais de transição da Lei 14.300/2022 preservados; a
  compensação passa a considerar os diferentes valores da energia ao
  longo do dia.
- Enquadramento automático gradual, pela média dos últimos 12 meses:
  abril/2028 ≥ 1.800 kWh/mês; abril/2029 ≥ 1.000; abril/2031 ≥ 500.
  Conta a energia recebida da rede, antes dos créditos; a energia usada
  direto do sistema não entra no cálculo.
- Novos participantes do SCEE a partir de 05/04/2027 (regra dos 90 dias
  após a publicação da resolução): enquadramento automático
  independentemente do consumo, sem opção de tarifa plana temporária.
- Tarifa plana temporária: GD I até 31/12/2045; GD II e GD III por 3
  anos. Antes do enquadramento, pelo menos 3 ciclos mostrando quanto a
  pessoa pagaria, sem cobrar.
- Estudo da ANEEL (cenário 2028, ~730 mil unidades com GD): ~66% teriam
  aumento, 24% manteriam, 11% redução; elevação média estimada de ~R$ 118
  por mês — sem mudar hábitos e sem tarifa plana.

## O que NÃO entra na área de estudo (e por quê)

- **ECR 52,4%** — estimativa preliminar, sem confirmação oficial. Não
  apresentar como fato; por isso não aparece em nenhum tópico.
- **"1,72 kWh injetados para 1 kWh no pico"** — número citado por um blog
  de terceiros, a partir de simulação; não está nas páginas oficiais da
  ANEEL lidas. Não usar.
- **Valores por horário de cada distribuidora** — ainda não publicados.
  A área de estudo diz isso explicitamente, em vez de prometer efeito.

## Regra de manutenção

Novo tópico ou correção: verificar a afirmação na fonte oficial ANTES de
editar `lib/study.ts`, registrar a fonte aqui, e manter o teste de
`tests/public-portal.test.mjs` (links de produção só do hub verificado;
nenhuma afirmação proibida) passando.
