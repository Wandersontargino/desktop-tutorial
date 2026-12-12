# Deploy na Cloudflare (Workers + D1, plano gratuito)

A plataforma CoopSun roda na Cloudflare com autenticação própria do dono
(e-mail + PIN, sessão de 12h). O ChatGPT Sites foi abandonado: o plano
gratuito bloqueava a publicação. Este guia é o passo a passo completo do
deploy, do zero até a verificação.

## Pré-requisitos

- Conta Cloudflare gratuita.
- Token de API da Cloudflare com permissões de Workers e D1
  (My Profile → API Tokens → Create Token → modelo "Edit Cloudflare Workers"
  mais D1 Edit), guardado no cofre seguro — nunca no repositório.
- Node 22.13+ e pnpm (versão do `package.json`).
- O token de integração de leads (secret), gerado fora do repositório.

## 1. Criar o banco D1 e aplicar as migrations

```sh
export CLOUDFLARE_API_TOKEN=<token>
export CLOUDFLARE_ACCOUNT_ID=<account-id>

pnpm install --frozen-lockfile
npx wrangler d1 create coopsun-solar
```

O comando devolve o `database_id`. Preencha esse ID em `wrangler.jsonc`
(campo `database_id`) e aplique as migrations:

```sh
npx wrangler d1 migrations apply coopsun-solar --remote
```

## 2. Configurar o secret de leads

```sh
npx wrangler secret put COOPSUN_LEAD_INTAKE_TOKEN --config dist/server/wrangler.json
npx wrangler secret put COOPSUN_SETUP_SECRET --config dist/server/wrangler.json
npx wrangler secret put COOPSUN_HASH_SECRET --config dist/server/wrangler.json
npx wrangler secret put COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR --config dist/server/wrangler.json
npx wrangler secret put COOPSUN_LEAD_INTAKE_TOKEN_QUIZ --config dist/server/wrangler.json
npx wrangler secret put COOPSUN_LEAD_INTAKE_TOKEN_DIRECT --config dist/server/wrangler.json
npx wrangler secret put COOPSUN_LEAD_INTAKE_TOKEN_MANUAL --config dist/server/wrangler.json
```

O `COOPSUN_SETUP_SECRET` (segredo longo e aleatório, mínimo 24 caracteres)
é a prova forte exigida no primeiro acesso para definir a credencial do
dono. Sem ele, o primeiro acesso fica fechado. Ver
[SEGURANCA-AUTENTICACAO.md](SEGURANCA-AUTENTICACAO.md).

O `COOPSUN_HASH_SECRET` (mínimo 24 caracteres) é o segredo do HMAC dos
hashes de telefone/IP do intake e do WhatsApp (achado 11 da auditoria de
2026-12-12). Sem ele, os hashes caem para o legado sem sal — o deploy
funciona, mas o achado não fecha. Os tokens por origem do intake
(`..._SIMULADOR`, `..._QUIZ`, `..._DIRECT`, `..._MANUAL`) vinculam cada
token à sua origem (achado 9); sem eles, só o token legado vale. Antes de
publicar, aplique também a migration `drizzle/0007_lead_replay_alerts.sql`
(tabela de alertas de replay divergente). Ver
[SEGURANCA-INTAKE-WHATSAPP.md](SEGURANCA-INTAKE-WHATSAPP.md).

Cole o token de integração quando solicitado. Ele nunca vai para o código,
para o Git ou para variáveis em texto puro do `wrangler.jsonc`.

Variáveis não-secretas (já estão em `wrangler.jsonc` e são injetadas no
deploy pelo script de preparação):

- `COOPSUN_OWNER_ID=wanderson-targino` — ID estável do dono; todos os
  registros são filtrados por ele.
- `COOPSUN_OWNER_EMAIL=wanderson.targino@gmail.com` — e-mail do login.
- `COOPSUN_LEAD_INTAKE_OWNER_ID=wanderson-targino` — deve ser igual ao
  `COOPSUN_OWNER_ID` para os leads caírem na mesma conta.

## 3. Build e deploy

```sh
pnpm build
COOPSUN_D1_DATABASE_ID=<database-id> pnpm deploy:prepare
npx wrangler deploy --config dist/server/wrangler.json
```

Ou, com `COOPSUN_D1_DATABASE_ID` já exportado: `pnpm deploy`.

O `deploy:prepare` ajusta o `dist/server/wrangler.json` gerado pelo build:
nome `coopsun-solar`, binding D1 `DB` apontando para o banco real e as
variáveis do dono. O Worker publicado fica em
`https://coopsun-solar.<subdominio>.workers.dev` (domínio próprio pode ser
ligado depois em Workers → Settings → Domains & Routes).

## 4. Primeiro acesso (criar o PIN)

1. Abra a URL do Worker. Sem sessão, você cai em `/login`.
2. Toque em "Primeiro acesso: definir PIN ou senha": informe o e-mail do
   dono (`COOPSUN_OWNER_EMAIL`), um PIN de 6 a 12 dígitos ou senha de pelo
   menos 8 caracteres (com confirmação) e o `COOPSUN_SETUP_SECRET`.
3. O login abre a sessão de 12h e o desbloqueio interno de 10 min.
   Cinco tentativas incorretas bloqueiam novas tentativas por 15 minutos
   (contador atômico + limite por IP; a migration `0004` precisa estar
   aplicada antes do deploy).

Alternativa: configurar o secret `COOPSUN_ADMIN_PIN_BOOTSTRAP` (JSON com
`salt`, `hash`, `id` e `ownerEmail` — nunca o PIN em texto puro) antes do
primeiro acesso; o gate é criado a partir dele.

Bloqueio e recuperação (achados 5 e 7): cinco tentativas incorretas
dentro de 15 minutos bloqueiam novas tentativas por 15 minutos; falhas
esparsas não somam. Se o bloqueio impedir o login, a tela de login tem
"Desbloqueio de emergência" (com o `COOPSUN_SETUP_SECRET`, sem criar
sessão). Se perder o PIN, "Recuperar acesso com bootstrap" exige o
segredo de configuração e um bootstrap com id novo; depois, troque o PIN
em Configurações → "Sessões e alertas de acesso" (que também lista e
encerra as sessões ativas) e remova a variável de bootstrap do ambiente.
Ver [SEGURANCA-AUTENTICACAO.md](SEGURANCA-AUTENTICACAO.md).

## 5. Importar os dados do site antigo

1. No site antigo (ChatGPT), exporte o backup JSON em
   Configurações → Backup e portabilidade.
2. Na plataforma nova, já logado e com a área interna desbloqueada, use
   Configurações → Backup e portabilidade → Restaurar.
3. A restauração importa como cópias (restore-as-copies) sob o
   `COOPSUN_OWNER_ID` atual, com pré-visualização antes de gravar.
   Registros antigos mantêm conteúdo e revisões; links de proposta e
   tarefas do CRM não fazem parte do backup JSON (limitação conhecida,
   sinalizada na interface).

## 6. Verificação pós-deploy

- `/login` abre e o login com e-mail + PIN entra na plataforma.
- Sem sessão: `/` redireciona para `/login` e `/api/records` responde 401.
- `/p/<token-invalido>` mostra a página neutra "proposta indisponível"
  (sem login, sem vazar dados).
- Intake de leads:

```sh
curl -X POST https://coopsun-solar.<subdominio>.workers.dev/api/leads/intake \
  -H "Authorization: Bearer <token-de-leads>" \
  -H "Content-Type: application/json" \
  -d '{"name":"TESTE INTERNO","city":"Ananindeua • PA","billValue":450,"source":"manual","externalId":"smoke-1"}'
```

Resposta esperada: `201` com `clientId`/`proposalId`; repetir o mesmo
`externalId` devolve `200` com os mesmos IDs (idempotência). Confira no
funil que o lead entrou como rascunho na etapa "novo" e apague o registro
de teste depois.

- Gere um link de proposta (`/p/...`) em uma proposta conferida e abra em
  janela anônima: deve exibir a proposta pública sem custos internos.

## Rotas públicas e protegidas

- Públicas (sem login): `/p/*` (token do link é a credencial),
  `POST /api/leads/intake` (token de integração), `/login` e
  `/api/auth/*` (login, primeiro acesso, logout, status).
- Protegidas (sessão de 12h): toda a interface e as APIs de registros,
  CRM, compartilhamento, importação de fatura, tarifas, Fio B, preços de
  fornecedores e download do pacote de desenvolvimento.
- Escritas sensíveis continuam exigindo o desbloqueio interno de 10 min
  (modo apresentação protegido), com o mesmo PIN e o mesmo bloqueio por
  tentativas.

## Atualizações futuras

```sh
git pull
pnpm install --frozen-lockfile
pnpm test && pnpm typecheck
npx wrangler d1 migrations apply coopsun-solar --remote   # se houver migration nova
pnpm deploy
```

Rollback: `npx wrangler rollback --config dist/server/wrangler.json`
volta à versão anterior do Worker (o D1 não é revertido; migrations são
aditivas).
