# Segurança das propostas públicas, links e texto da fatura — achados 12 a 15

Correções da auditoria de segurança da plataforma CoopSun (2026-12-12),
branch `fix/medias-proposta-2026-12-12`. Nada aqui foi mesclado nem publicado;
a migration `drizzle/0006_issued_at_proposal_shares.sql` precisa ser aplicada
antes do deploy (ver "Deploy" no fim).

## Achado 12 — Proposta pública serializa mais do que exibe (C1)

**Problema:** `publicProposalData` copiava o objeto inteiro e apagava só os
campos listados. Vazavam: flag de Tarifa Social, histórico de consumo,
inventário de aparelhos, textos internos de fonte, anotações internas,
referência/vencimento da conta e saldos de crédito solar.

**Correção (`lib/proposal-share.ts`):** o objeto público é construído campo a
campo a partir de duas listas explícitas:

- `PUBLIC_PROPOSAL_FIELDS` — chaves copiadas (com higienização aninhada);
- `BLOCKED_PROPOSAL_DEFAULTS` — chaves com valor seguro fixo.

Toda chave de `SolarInput` precisa estar numa das duas; uma chave nova sem
decisão explícita quebra `tests/proposal-public-allowlist.test.mjs`. O mesmo
vale para a fatura (`PUBLIC_BILL_FIELDS` / `BLOCKED_BILL_DEFAULTS`).

**Fatura pública mínima:** só `total`, `consumption`, `recurringTotal`,
`nonRecurring`, `quantityKwh`, `hasSolar` e `solar.billedConsumption` — os
números que `financialComparison()` precisa para reproduzir a conta atual.
Quando a fatura é de Tarifa Social (flag bloqueada), `quantityKwh` recebe o
consumo, para a página pública não divergir da interna.

**Decisões explícitas:**

- `notes` públicas são sempre o texto genérico ("Valores sujeitos à
  vistoria…"). O campo interno já carregou anotações do dono; condições
  comerciais que precisam aparecer vão em `scope` / `proposalDetails`.
- `loads` entram sem nomes (só os números), para o cálculo por cargas não mudar.
- `billAnalyses` e `solarComparison` não atravessam (a página pública usa só
  a última fatura, via `referenceBasis: 'last'`).
- `systemReference`, `billingAdjustment` e `compensationTax` entram só com
  fator/valor e confirmação; fontes e condições de pagamento ficam fora.
- `clientSafeProject` continua zerando custos/margem/comissão; a lista de
  permissão é a garantia estrutural, independente dele. Até 14/12/2026 ele
  também zerava `billAnalysis` para a leitura só com sessão (achado 6) — ver
  a alteração abaixo: desde então a fatura mínima atravessa, e a fatura
  mínima continua sendo extraída do objeto **original** em
  `publicProposalData`, não do resultado dele.
- Paridade verificada em teste: `calculate()` e `financialComparison()`
  (conta atual, totais, parcelas mensais) são idênticos entre objeto interno
  e público, inclusive para fatura com solar e para Tarifa Social.

**Alteração 14/12/2026 — contas vinculadas no documento (CS-2026-8B0827D4):**
o documento do cliente ("Ver proposta", rota pública `/p/[token]` e PDF)
não exibia as contas vinculadas: a página 2 mostrava "Fatura a informar" e
a página 3 tratava a conta real como "estimativa sem fatura", enquanto o
Raio-X interno já mostrava "Antes e depois, com as contas reais". Causa:
`clientSafeProject` zerava `billAnalysis`, e `publicProposalData` zerava
`billAnalyses`/`solarComparison` e removia o período da fatura mínima — o
documento era gerado de uma fonte que não carregava as contas. Correção:

- A fatura mínima passa a incluir `reference` (período MM/AAAA), `lighting`
  (CIP total) e `solar.compensated` — números que o Raio-X já exibe; sem
  eles não há "Você paga hoje · 08/2025" nem "999,28 kWh compensados".
  Vencimento, classificação, flag de Tarifa Social, histórico, itens,
  tributos, notas do leitor, leituras e saldos continuam fora.
- `billAnalyses` e `solarComparison` continuam sem atravessar; no lugar
  delas atravessa `billComparison`, resumo pré-calculado das faturas
  completas com só período, totais, kWh, Fio B e CIP — o documento não relê
  itens nem históricos, então não conseguiria recompor a diferença.
- `clientSafeProject` passa a manter a fatura mínima e o resumo (mesmo
  saneador da rota pública) e a zerar `solarComparison` — antes ela
  atravessava o spread com a fatura completa, incluindo conta contrato e
  unidade consumidora.
- `resolveShare` aplica `withRelatedBills` aos rascunhos do mesmo dono
  antes de sanear, o mesmo enriquecimento do editor: contas reunidas de
  outro rascunho da mesma conta contrato chegam ao documento público.
- Paridade preservada: `financialComparison()` não lê `reference`,
  `lighting` nem `solar.compensated`; os testes de paridade continuam
  verdes (ver `tests/proposal-bills-document.test.mjs`, fixture com os
  números reais do CS-2026-8B0827D4).

**Resíduo conhecido (pré-existente, fora deste lote):** o preço público
exclui taxas técnicas (`technicalFees`) e extras com custo, porque
`clientSafeProject` já os zerava antes desta correção; o preço interno os
inclui. Se um dia esses valores passarem a compor o preço exibido, a
paridade precisa ser revista.

## Achado 13 — Link público sem expiração por padrão; reativar ressuscita o token (C2)

**Correção:**

- Expiração padrão de **30 dias** (`DEFAULT_SHARE_EXPIRY_DAYS`) em
  `createShare` quando nenhum prazo é informado. Prazo explícito de 1 a 365
  dias continua valendo.
- Reativar (`setShareEnabled(..., true)`) **gera um token novo**, zera os
  contadores, fixa nova emissão e expiração de 30 dias. A rota devolve a
  nova URL ao painel. Cópias antigas do link não voltam a valer.

**Decisão sobre links existentes sem expiração:** links já compartilhados
com clientes **continuam válidos**. Expirá-los de repente quebraria links
ativos em circulação sem aviso ao dono. O expurgo futuro desses links será
feito com aviso prévio ao dono e prazo para avisar os clientes; até lá, o
painel os marca como "Sem expiração (link antigo)". A expiração padrão vale
para links novos.

## Achado 14 — Validade renova a cada abertura; conteúdo sem foto do enviado (C3)

**Correção:**

- Nova coluna `proposal_shares.issued_at` (migration `0006`; linhas antigas
  herdam `created_at`). Fixada na criação, na regeneração e na reativação;
  **aberturas nunca a atualizam** — o registro de abertura não toca mais
  `updated_at` do link.
- `resolveShare` devolve `issuedAt` (imutável) e `proposalUpdatedAt`
  (`updated_at` da proposta, ou seja, a versão do conteúdo). A página
  pública mostra "Conteúdo atualizado em … · a data de emissão não muda a
  cada abertura" e o painel mostra "EMITIDO EM".
- O PDF usa a emissão do link quando existe, senão a criação da proposta —
  nunca a data do download.

**Pendente (documentado, não forçado nesta leva):** snapshot completo do
conteúdo no compartilhamento — hoje a página mostra sempre o conteúdo atual
da proposta sob o mesmo link, com a data de atualização visível. O snapshot
exige versionamento do payload e fica para um lote próprio.

## Achado 15 — Texto integral da conta em texto puro no banco, sem expurgo (C9)

**Correção (`lib/bill-retention.ts`):**

- `purgeReviewedBillText(p)`: apaga `billText` (até 45 mil caracteres de OCR)
  quando a leitura está conferida (`billReviewed`) **e** a análise
  estruturada existe com consumo positivo. Fora disso, preserva o texto.
- Ligado nas duas gravações do servidor: importação da conta
  (`createClientAndProject`) e salvamento da proposta (`POST /api/records`).
  O texto continua visível na tela de revisão da importação (estado em
  memória) e pode ser recuperado reimportando o arquivo original da conta.
- `purgeStoredBillText(db, owner, proposalId)`: expurgo pontual de propostas
  já gravadas, com a mesma regra de segurança e revisão otimista.
- Paridade verificada em teste: após o expurgo, `calculate()`,
  `costComparison()`, `profileFromProject()`, `financialReference()` e
  `publicProposalData()` são idênticos; só o texto bruto some.

**Retenção (demais dados pessoais):**

| Dado | Retenção |
|---|---|
| Texto integral da fatura (`billText`) | Apagado na gravação após conferência |
| Análise estruturada (`billAnalysis`, `billAnalyses`) | Enquanto a proposta/cliente existir; é a evidência da conferência |
| Perfil do cliente (documento, endereço, UC) | Enquanto o cliente existir; é o cadastro do CRM |
| Aberturas do link (`proposal_views`) | Sem expurgo automático ainda — pendência (achado 11/C6) |
| Tentativas de intake / hashes de IP | Sem expurgo automático ainda — pendência (achado 11) |

## Plano de reversão por correção

- **Achado 12:** reverter `lib/proposal-share.ts` para a versão anterior
  restaura o comportamento antigo (com o vazamento). Não há migration; o
  risco é só o objeto público voltar a serializar demais. Reversão segura.
- **Achado 13:** reverter `lib/proposal-share-server.ts` + rota + painel.
  Links criados com expiração de 30 dias continuam expirando (a coluna
  `expires_at` já existe); reativações voltariam a ressuscitar o token
  antigo. Reversão segura.
- **Achado 14:** reverter o código e **não** reverter a migration (a coluna
  `issued_at` é ignorada pelo código antigo, que usa `updated_at`). Para
  remover a coluna, `ALTER TABLE proposal_shares DROP COLUMN issued_at;`
  (SQLite recente aceita; sem dados a perder, é só metadado do link).
- **Achado 15:** reverter `lib/bill-retention.ts` e os dois pontos de
  chamada. **Atenção: o expurgo é irreversível** — propostas gravadas após o
  deploy já não terão `billText`; a reversão do código não restaura o texto
  apagado (recupera-se reimportando o arquivo original da conta). Por isso
  o expurgo só acontece após a conferência, e os campos extraídos foram
  testados como suficientes antes de apagar.

## Deploy

1. Aplicar a migration antes de publicar o Worker (ordem obrigatória):
   `wrangler d1 migrations apply coopsun-solar --remote` (o arquivo é
   `drizzle/0006_issued_at_proposal_shares.sql`). Sem ela, a criação de
   link falha (coluna inexistente) — o erro é visível no painel, e nenhum
   link antigo é afetado, porque a leitura usa `issued_at ?? created_at`.
   Confirmar no primeiro deploy que `issued_at` é preenchido no D1 real
   (validado em SQLite em memória nos testes).
2. Nenhum segredo novo, nenhuma variável de ambiente nova.
3. Após o deploy, conferir: criar um link sem prazo (expira em 30 dias),
   abrir duas vezes (emissão não muda), revogar e reativar (URL nova, a
   antiga não abre), importar uma conta e salvar (texto integral some do
   registro; análise e números intactos).
