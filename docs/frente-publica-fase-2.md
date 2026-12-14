# Frente pública da plataforma CoopSun — fase 2 (2026-12-14)

A plataforma era fechada (login na home `/`). Nesta fase ela ganha uma frente
pública — home, simulador e cadastro — mantendo a área privada fechada em
`/app`. Branch `fix/whatsapp-simulador-proposta-2026-12-14`, após a fase 1
(commit `17b6ff2`).

## Rotas

| Rota | Acesso | O quê |
|---|---|---|
| `/` | público | Home: hero, simulador embutido, caso verificado, serviços, como funciona o solar, hub de produções |
| `/simulador` | público | "Análise Gratuita da sua conta" (página própria do simulador) |
| `/cadastro` | público | "Cadastre-se": captura de lead, sem senha, sem conta |
| `/app` | só o dono (`requireOwnerUser('/app')`) | O `SolarApp` que antes vivia em `/` |
| `/login` | público | Login; volta para `/app` por padrão (`loginPath()` e `safeReturnPath` atualizados) |
| `/p/[token]` | público por token | Proposta pública (inalterada) |
| `POST /api/leads/public` | público, sem token | Cadastro de lead (abaixo) |
| `POST /api/leads/intake` | token compartilhado | Inalterado |

O botão flutuante de WhatsApp do `app/layout.tsx` (raiz) cobre as páginas
públicas novas sem mudança — confirmado: elas usam o mesmo layout raiz.

## Simulador público (`lib/public-simulator.ts` + `app/simulador/public-simulator.tsx`)

- Reutiliza `draftProposalFromLead` + `calculate` de `lib/solar.ts` (só
  leitura): o consumo é estimado a partir do valor da conta com o mesmo
  desconto da CIP que o intake do simulador usa; com o consumo informado, ele
  é usado direto. Os números são idênticos aos do cálculo interno (teste
  `public-portal.test.mjs` compara campo a campo com `calculate()`).
- Não depende do D1 nem de contexto do dono. Não mostra investimento, custo,
  margem ou comissão (internos, cf. `CLAUDE.md`).
- A projeção é sempre parcial: tarifa e Fio B nunca estão confirmados sem a
  fatura — tudo sai rotulado como estimativa, e o resumo + botão "Enviar no
  WhatsApp" reutilizam `simulationShareText`/`whatsappUrl` da fase 1.
- Fluxo guiado em 2 passos (só interface, sem tocar no cálculo): valor da
  conta → resumo conferível + WhatsApp/cadastro. O desenho completo de
  qualificação guiada continua em `docs/fluxo-qualificacao-guiada.md`.

## Cadastro público (`lib/public-lead.ts` + `POST /api/leads/public`)

- O navegador nunca segura o token de intake. A rota valida no servidor e
  chama `createLead` direto com o `COOPSUN_LEAD_INTAKE_OWNER_ID` do ambiente;
  sem ele ou sem o D1, responde 503 e nada é gravado.
- Campos: nome, WhatsApp, cidade, interesse (simulação / limpeza / projeto /
  outro), e-mail opcional, valor da conta opcional. Sem valor da conta, o
  rascunho nasce com as pendências `fatura` e `consumo (kWh)` — nunca com
  número inventado.
- Validação por zod (`publicLeadSignupSchema`, estrito; rejeita campo extra),
  contato normalizado por `normalizeLeadPayload`. O interesse não faz parte do
  contrato estrito de intake: vai só no payload de auditoria do `lead_intakes`
  (campo opcional `interest` em `LeadInput`, sem tocar em proposta ou perfil).
- Honeypot: campo `website` invisível; preenchido, recebe o mesmo 400
  genérico da validação, sem revelar o motivo.
- Rate limit: os mesmos contadores do intake por token (`intake_attempts`):
  60 criações/hora por IP e 200/hora no total (`lib/intake-limits.ts`),
  10 falhas/15 min por IP, expurgo oportunista de 90 dias.
- Resposta de sucesso: só `{ok:true}` (201). Nunca devolve token nem dados de
  outros leads.

## Auditoria de gating (o que continua fechado)

- Todas as rotas de dados verificadas em 14/12: `/api/records`,
  `/api/proposal-share`, `/api/proposal-pdf`, `/api/import-bill`,
  `/api/crm/*`, `/api/tariffs`, `/api/fio-b`, `/api/pvgis`,
  `/api/supplier-prices`, `/api/admin-access`, `/api/auth/sessions`,
  `/api/auth/security-events`, `/api/development/workspace` exigem sessão
  (`getSessionUser` → 401 sem ela). Públicas por desenho: `/api/auth/*`
  (login/setup/logout/status/emergency-unlock/recover), `/api/leads/intake`
  (token), `/api/leads/public` (esta fase) e o webhook do WhatsApp
  (assinatura). Páginas: `/`, `/simulador`, `/cadastro`, `/login` e
  `/p/[token]` são públicas; `/app` exige sessão (`isPublicRoute` +
  `authorizeRequest` atualizados e testados).

## Hub — links incluídos e fonte de verificação de cada um

Só conteúdo já publicado e verificado; nada inventado. O Reel "7 coisas que
uma IA faz pela CoopSun" (agendado para 14/12 18:00) NÃO foi incluído: até o
fechamento desta fase (14/12 ~16:00) não havia confirmação de publicação.

| Conteúdo | Link | Verificação |
|---|---|---|
| YouTube longo nº 2 "Fio B a 75% em 2027" (14/12 ~09:05) | https://youtu.be/rLj50jEUB6I | `~/memory/2026-12-14.md` l.809, l.845 — publicado, revisão quadro a quadro aprovada |
| Reel "Ar ligado 24h" IG (13/12 18:00) | https://www.instagram.com/reel/Dgmx9LDTfZn/ | `goals/december-instagram-posts-for-targino-energiasolar/hidden_files/verificacao-derivado-dom-13-12-18h.md` + `~/memory/2026-12-13.md` l.256 |
| Short "Ar ligado 24h" YouTube (13/12 18:00) | https://youtube.com/shorts/IM5qRTzRz50 | mesmo arquivo de verificação acima |
| Reel "Ar ligado 24h" Facebook (14/12 13:05) | https://www.facebook.com/reel/2038506273503100 | `~/memory/2026-12-14.md` l.1236 + `facebook-espelhados.json` (`video_confirmado=true`) |
| Curiosidades Reel 1A (14/12 12:01) | https://www.instagram.com/reel/Dg7ueY_AiEh/ | `~/memory/2026-12-14.md` l.1219–1220 |
| Carrossel prova real peça 1 (14/12) | https://www.instagram.com/p/Dg71mFSkRLb/ | `~/memory/2026-12-14.md` l.1229 + `goals/.../hidden_files/peca1-prova-14-12-log.md` |
| Perfis | https://www.instagram.com/coopsunenergiasolar/ · https://www.instagram.com/curiosidadesdeenergia/ · https://www.instagram.com/wanderson.targino/ | perfis oficiais da CoopSun/fundador (MEMORY.md) |

Números exibidos na home (todos verificados): caso de referência Ananindeua
409 kWh — R$ 613,86 → R$ 131,02, economia R$ 482,83/mês; tarifa R$ 1,326789/kWh;
Fio B 2026 60%, 2027 75%, 2028 90%.

## Botão "Enviar proposta no WhatsApp" (fase 1)

Confirmado intacto após a reestruturação: `app/public-proposal.tsx` (rota
`/p/[token]`, inalterada) mantém o botão com `proposalShareText`. O botão
flutuante do layout raiz também continua nas páginas públicas.

## Verificação

- Testes: 293/293 (baseline 279 + 14 novos em `tests/public-portal.test.mjs`).
- Typecheck (`tsc --noEmit`): ok. Lint nos arquivos da fase 2: limpo
  (o repo já tinha 37 problemas pré-existentes em `app/solar-app.tsx` e
  `lib/lead-intake.ts`, não tocados).
- Build (`run-framework.mjs build`): ok — rotas `/`, `/app`, `/cadastro`,
  `/simulador`, `/api/leads/public` listadas.

## Fase 3 — portão de cadastro nas ferramentas gratuitas (2026-12-14)

Decisão do dono 14/12 ~16:41: a informação (energia solar, novidades,
produções) continua aberta sem cadastro, mas para USAR as ferramentas
gratuitas (hoje o simulador / "Análise Gratuita da sua conta") a pessoa tem
que se cadastrar primeiro — "Cadastre-se e tem acesso às ferramentas
gratuitas". Branch `fix/portao-cadastro-ferramentas-2026-12-14`, a partir de
`9cde0f0`.

- O visitante VÊ a ferramenta (valor da conta, consumo, cidade), mas ao
  clicar em "Ver minha análise" sem estar cadastrado aparece primeiro o
  formulário de cadastro, embutido no fluxo (`LeadSignupForm` reutilizado,
  com `prefillBillValue`/`prefillCity` e `onRegistered`). O valor da conta
  já digitado é preservado: vai pré-preenchido no cadastro e, após o
  sucesso, a análise roda com ele — sem digitar de novo. O cálculo
  (`lib/solar.ts`) não foi tocado (diff zero); o endpoint
  `POST /api/leads/public` não mudou (mesma validação, honeypot e rate
  limit); nenhuma senha ou conta de usuário foi criada.
- Marcador no navegador: após o `201`, o formulário grava
  `localStorage['coopsun_registrado']='1'` (`lib/registration-gate.ts`:
  `isRegistered`/`markRegistered`, tolerante a storage ausente ou quebrado).
  Na visita seguinte o visitante vai direto à análise. O cadastro via
  `/cadastro` grava o mesmo marcador.
- Entrada clara na home: o botão do hero agora diz "Cadastre-se e acesse as
  ferramentas gratuitas". As páginas `/simulador` e `/cadastro` não prometem
  mais uso sem cadastro; o hub de produções e as novidades continuam
  abertos, sem portão.
- **Honestidade: o portão é de funil, não barreira de segurança.** O
  marcador vive só no navegador e o cálculo é 100% no cliente — quem apagar
  o marcador (ou trocar de navegador) vê o cadastro de novo, e nada aqui
  protege dado algum. A única parte com autenticação de verdade continua
  sendo a área privada (`/app`, login + PIN).
- Verificação: testes 298/298 (293 da fase 2 + 5 novos em
  `tests/public-portal.test.mjs`, seção (d)); typecheck limpo; build ok.
  Verificação na tela (navegador) fica para o coordenador: visitante novo
  sem marcador → cadastro primeiro; cadastro completo → análise + botão
  wa.me; visita seguinte → direto; informação/hub sem cadastro; área
  privada fechada; vista mobile.

## Próximos passos

- Verificar a publicação do Reel "7 coisas que uma IA faz pela CoopSun"
  (18:00 de 14/12) e, confirmada, incluí-lo no hub.
- Fluxo guiado completo (Clara) conforme `docs/fluxo-qualificacao-guiada.md`:
  o simulador público já tem o passo 1→2 guiado; faltam as etapas de
  qualificação (posse do imóvel, envio da conta) — sem tocar no cálculo.
- Deploy e verificação em produção ficam com o coordenador (sem push aqui).
