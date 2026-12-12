# Correção dos achados médios 8, 9, 10 e 11 — intake e WhatsApp — 2026-12-12

Correções dos achados médios 8 (B2), 9 (B3), 10 (B4) e 11 (B5) da auditoria
de segurança da plataforma CoopSun de 2026-12-12, na branch
`fix/medias-intake-2026-12-12` (a partir de `coopsun-solar`). Nada foi
mesclado nem publicado; a migration foi criada e **não aplicada** em produção.

## Achado 8 — Intake sem limite para token válido; tabelas sem expurgo (B2)

**Problema:** o bloqueio só contava token errado; com o token válido não havia
limite de criação até o teto de 5.000 registros travar leads legítimos, e cada
tentativa gravava linha sem expurgo.

**Correção:**
- Limite também em sucesso (`lib/intake-limits.ts`, aplicado na rota
  `POST /api/leads/intake`): **60 criações/hora por IP** e **200 criações/hora
  no total** (por token), com 429 acima disso. Valores escolhidos porque o uso
  legítimo do simulador/quiz é de poucos leads por dia por visitante; 60/hora
  dá folga até para um dia de pico ou um chamador server-side atrás de um único
  IP; 200/hora no total significa que, mesmo com o token vazado, levaria mais
  de um dia de abuso contínuo no teto para chegar aos 5.000 registros — tempo
  para rotacionar o token (achado 9). Replays idempotentes não passam pelo
  limite de sucesso (a contagem usa as linhas de sucesso já gravadas em
  `intake_attempts`). Falhas de token continuam com o próprio bloqueio
  (10 falhas/15 min por IP).
- Expurgo periódico (`lib/retention.ts`, retenção de **90 dias**): remove
  `intake_attempts`, `whatsapp_events`, `whatsapp_outbound`, `proposal_views`
  e `lead_replay_alerts` com mais de 90 dias. O expurgo é oportunista e
  melhor-esforço — roda na rota de intake e a cada payload do webhook — e
  nunca derruba a requisição. Não toca em leads, clientes nem propostas
  (dados de negócio, sem expurgo automático).

**Plano de reversão:** remover a checagem de `checkIntakeSuccessLimits` na
rota (volta ao comportamento anterior, só com o bloqueio de falhas) e a
chamada a `purgeExpiredData`; as linhas já expurgadas não voltam (são
metadados, não dados de negócio).

## Achado 9 — Token de intake único, sem escopo nem rotação; origem autodeclarada (B3)

**Problema:** quem tinha o token declarava qualquer `source` e podia
pré-registrar o identificador externo de um lead futuro, fazendo a
idempotência descartar o lead real.

**Correção:**
- Token por origem (`lib/intake-tokens.ts`): cada origem pode ter o seu token,
  vinculado à origem —
  `COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR`, `_QUIZ`, `_DIRECT`, `_MANUAL`
  (mínimo 24 caracteres, comparação em tempo constante via `secretMatches`).
  Token de uma origem com `source` de outra é recusado (401 genérico, igual
  ao de token inválido, sem oráculo).
- **Compatibilidade (o chamador vive fora deste repositório):** o token legado
  `COOPSUN_LEAD_INTAKE_TOKEN` continua valendo para qualquer origem durante a
  transição. O intake legítimo não quebra: nada muda no chamador até ele
  migrar. A validação da origem contra a lista permitida já existia no schema
  (`leadIntakeSchema`: `simulador`, `quiz`, `direct`, `whatsapp`, `manual`);
  aqui se vincula o token à origem. A origem `whatsapp` é interna (o webhook
  cria o lead direto, sem passar pela rota HTTP) e não tem token próprio.
- Alerta em replay divergente (`lib/lead-intake-server.ts` + tabela
  `lead_replay_alerts`, migration `drizzle/0006_lead_replay_alerts.sql`): o
  replay agora compara cidade, valor da conta, nome e impressão do contato
  com o registro original; divergindo, grava um alerta (idempotente por
  conteúdo, sem duplicar no reenvio) e devolve `replayDivergent:true` na
  resposta, sem descartar o lead original em silêncio. O registro de entrada
  passa a guardar nome e impressão do contato (hash SHA-256 do
  telefone/e-mail normalizados, nunca o valor em claro); registros antigos,
  sem esses campos, não geram falso alerta (campos ausentes não contam como
  divergência). Sem a tabela (banco pré-migration), o alerta vai só na
  resposta — o intake nunca falha por isso.

**Rotação (procedimento):** 1) gerar o token novo (longo e aleatório, 24+
caracteres); 2) configurar a variável da origem como secret do Worker;
3) atualizar o chamador para o token da origem dele; 4) só então remover o
token legado do ambiente. Enquanto o legado existir, ele aceita qualquer
origem — a correção só fecha de fato quando o legado for removido.

**Pendência (passo do chamador, fora deste repositório):** o simulador/quiz
precisa passar a enviar o token da própria origem (e, idealmente, um
`externalId` imprevisível por lead, para o pré-registro deixar de ser
trivial). Lado do servidor pronto com fallback documentado acima; o passo do
chamador fica pendente e deve ser feito antes de remover o legado.

**Plano de reversão:** remover a checagem de escopo na rota (volta a aceitar
o legado para qualquer origem) e a gravação do alerta; a tabela
`lead_replay_alerts` pode ficar (sem leituras, sem efeito) ou ser removida
com `DROP TABLE` após o deploy revertido.

## Achado 10 — Conversa comercial do WhatsApp nunca expira nem aceita opt-out (B4)

**Problema:** existindo a conversa, toda mensagem futura era tratada como
comercial para sempre, e palavras genéricas ("conta", "ar", "sol", "hora")
capturavam conversa pessoal.

**Correção:**
- Janela de expiração (`lib/whatsapp/webhook.ts`,
  `COMMERCIAL_WINDOW_MS = 24h`): a conversa só continua comercial sem nova
  palavra-chave se a última interação comercial foi há menos de 24h.
  Expirada, a mensagem é reclassificada do zero; sem intenção comercial, é
  pessoal (nada gravado além dos metadados, nada respondido) e a conversa não
  é tocada. Só uma nova intenção comercial reabre.
- Opt-out (`lib/whatsapp/filter.ts`: `isOptOutMessage` / `isBareOptOutWord`):
  "pare", "sair", "cancelar"/"cancele", "descadastrar", "remover"/"remova" e
  "stop" (palavra isolada ou frase explícita como "quero cancelar" e "não
  quero receber") registram `state='optout'` e param o tratamento comercial.
  Regra conservadora contra falsos positivos: "vou sair daqui a pouco" não é
  opt-out. Com conversa existente, qualquer forma vale; sem conversa, só a
  palavra isolada registra o opt-out. Uma nova palavra de campanha reabre a
  conversa (nova saudação, dados já coletados mantidos).
- Palavras genéricas (`lib/whatsapp/filter.ts`): "conta", "ar", "sol" e "hora"
  saíram de `CAMPAIGN_KEYWORDS` e só valem como **mensagem isolada**
  (`BARE_KEYWORDS`) — quem responde só "CONTA" está usando a palavra-chave da
  campanha. Dentro de frases ("que horas são?", "liga o ar", "minha conta no
  banco") não capturam mais. "Conta de luz" continua comercial pela frase de
  intenção (`COMMERCIAL_PHRASES`).

**Plano de reversão:** voltar `CAMPAIGN_KEYWORDS` à lista anterior e remover
a checagem de janela/opt-out no webhook (a conversa volta a ser comercial
para sempre); o `state='optout'` gravado passa a ser ignorado pelo código
antigo, sem efeito.

## Achado 11 — Hashes de telefone/IP sem sal secreto e retenção indefinida (B5)

**Problema:** SHA-256 com prefixo público; telefones brasileiros e IPv4 são
enumeráveis offline se o banco vazar; sem expurgo de metadados.

**Correção:**
- HMAC com segredo do servidor (`lib/whatsapp/signature.ts`:
  `hashWaId(waId, secret?)`; `lib/privacy-hash.ts`: `hashIp(ip, secret?)`):
  com `COOPSUN_HASH_SECRET` configurado (mínimo 24 caracteres, só no ambiente
  do Worker, nunca em código), o hash é HMAC-SHA-256 e sai com o prefixo
  `hmac:`; o segredo é lido em `lib/whatsapp/config.ts` e usado pelo webhook
  e pela rota de intake.
- **Compatibilidade (migração gradual):** sem o segredo (ou segredo curto), o
  hash cai para o SHA-256 legado, para não quebrar o intake nem o webhook
  durante a transição. Hashes legados continuam válidos para correlação e
  somem com o expurgo de retenção (90 dias, achado 8): a correlação entre um
  evento antigo (hash legado) e um novo (HMAC) do mesmo número se perde na
  virada, o que é aceitável — o hash serve para correlacionar eventos, não
  para identificar o contato.
- **Decisão documentada (falha fechada):** o segredo ausente **não** fecha o
  intake nem o webhook. Fechar travaria leads legítimos do simulador/quiz se
  o operador esquecesse a variável no deploy — e a tarefa proíbe quebrar o
  intake legítimo. Em vez disso, a ausência degrada para o hash legado e a
  correção só está completa com o segredo configurado (item obrigatório do
  checklist de deploy abaixo). O login do dono não foi tocado: o hash de IP
  do login (`lib/owner-login.ts`, achado 5) continua como está — resíduo
  conhecido, fora deste lote.
- Retenção: 90 dias com expurgo (achado 8, `lib/retention.ts`) para
  metadados de mensagens, tentativas de intake e aberturas de proposta.

**Plano de reversão:** remover `COOPSUN_HASH_SECRET` do ambiente (os hashes
voltam ao legado) e, se preciso, reverter as chamadas para a forma de um
argumento; linhas com prefixo `hmac:` continuam legíveis como hashes
opacos, sem quebrar consultas.

## O que falta para o deploy

1. **Aplicar a migration antes de publicar o Worker** (ordem obrigatória):
   `drizzle/0006_lead_replay_alerts.sql` cria a tabela de alertas de replay.
   Sem ela, o intake e o webhook continuam funcionando (o alerta vai só na
   resposta), mas os alertas não ficam gravados. Atenção à numeração: já
   existem arquivos `0005_*` de outras frentes no mesmo repositório; conferir
   a sequência no momento do deploy e gerar a entrada correspondente no
   `drizzle/meta/_journal.json` (`drizzle-kit generate`) se ainda não existir.
2. **Configurar o segredo novo** `COOPSUN_HASH_SECRET` como secret do Worker
   (valor longo e aleatório, mínimo 24 caracteres, gerado e guardado fora do
   código). Sem ele, os hashes ficam no legado — o deploy funciona, mas o
   achado 11 não fecha.
3. **Configurar os tokens por origem** `COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR`,
   `_QUIZ`, `_DIRECT`, `_MANUAL` como secrets do Worker (cada um longo e
   aleatório, 24+ caracteres). Sem eles, só o legado vale — o intake
   funciona, mas o achado 9 não fecha.
4. Depois do deploy: migrar o chamador (simulador/quiz) para o token da
   própria origem e, só então, remover o `COOPSUN_LEAD_INTAKE_TOKEN` legado
   (ver "Pendência" do achado 9).
5. Confirmar no primeiro deploy, com uma lead de teste, que o limite de
   sucesso (60/IP/hora, 200/hora) não trava o fluxo legítimo e que o expurgo
   não apaga `lead_intakes` (não está na lista de tabelas expurgadas).

## Resíduos conhecidos

- O hash de IP do login do dono continua sem sal secreto (achado 5, fora
  deste lote).
- A detecção de opt-out dentro de uma conversa comercial é intencionalmente
  ampla ("cancelar" em qualquer frase vale); o reengajamento com palavra de
  campanha reabre, o que limita o dano de um falso positivo.
- O alerta de replay divergente não tem tela no painel nem envio automático:
  a conferência é pela tabela `lead_replay_alerts` e pelo campo
  `replayDivergent` na resposta do intake.
- A derivação determinística do id do cliente a partir do telefone
  (`lib/lead-intake-server.ts`, `digest(owner|phone:...)`) não foi alterada:
  é id funcional de vínculo do cadastro, não hash de metadado, e mudá-la
  quebraria a ligação de clientes existentes.
