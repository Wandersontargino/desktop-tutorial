# Notícias — como entra um novo item no feed

> Dados em `lib/news.ts`, página em `app/noticias/page.tsx`. Feed ordenado
> do mais recente ao mais antigo (data DD/MM/AAAA). Cada item tem: título,
> resumo curto, fonte, data e link.

## 1. Lançamento da CoopSun (Instagram/YouTube/Facebook)

1. Publicar o conteúdo e CONFIRMAR a publicação na fonte (o link abre o
   post/vídeo real).
2. Adicionar o link em `lib/portal-links.ts` (VERIFIED_HUB_LINKS) — sem
   ele, `lib/news.ts` recusa o item (o construtor `coopsun()` valida).
3. Adicionar o item em `lib/news.ts` com `coopsun(id, label, título,
   resumo, data, url)`:
   - `label`: "YouTube · vídeo longo", "Instagram · Reel", "YouTube ·
     Short", "Facebook · Reel", "Instagram · Carrossel" (o mesmo rótulo
     do hub da home).
   - `title`: o título do post/vídeo, sem reescrever.
   - `summary`: uma frase, o que o conteúdo mostra.
   - `date`: a data da publicação (DD/MM/AAAA).
4. Rodar os testes (`pnpm test tests/public-portal.test.mjs`): o item
   precisa ter todos os campos e o link precisa estar no hub verificado.
5. Deploy via wrapper, como sempre.

Regra: o Reel "7 coisas que uma IA faz pela CoopSun" (agendado 14/12
18:00) só entra depois que a publicação for confirmada — verificar antes
de incluir.

## 2. Notícia externa (ANEEL, Equatorial, governo, veículo de reputação)

1. Ler a notícia NA FONTE (não reescrever manchete de terceiros nem
   inventar data ou link).
2. Adicionar o item em `lib/news.ts` com `externa(id, label, título,
   resumo, fonte, data, url)`:
   - `title`: a manchete real.
   - `summary`: resumo curto, fiel ao texto da fonte.
   - `source`: "ANEEL · gov.br", "Equatorial Pará", o nome do veículo.
   - `date`: a data da publicação na fonte (DD/MM/AAAA).
   - `url`: o link exato da matéria (https).
3. Links externos abrem em nova aba (o componente já usa
   `target="_blank"`).
4. Rodar os testes e deployar.

## 3. O que NÃO entra

- Manchete inventada, data inventada ou link inventado.
- Notícia sem fonte verificável.
- Conteúdo da CoopSun ainda não publicado (agendado não é publicado).

## 4. "Quem se cadastra recebe as notícias"

Nesta entrega, receber = ver as notícias dentro do Portal (a seção é o
canal). O disparo em massa (WhatsApp/e-mail) NÃO foi construído — o
projeto está em `docs/noticias-envio-proximo-passo.md`.

## 5. Sincronização com o Feed (escopo novo, 15/12/2026)

Decisão do dono (15/12/2026): TUDO do Feed vai para o portal, sem
filtro por categoria. Isso substitui o escopo antigo ("só energia
solar e mercado elétrico"). Backfill feito em 15/12/2026: 25 itens
externa() das unidades de 13, 14 e 15/12/2026 (uma unidade da lista
— vaga "Pioneiro abre auxiliar administrativo" — tinha sido apagada
do Feed e ficou fora).

Rotina para manter o feed em dia (manual até a automação existir):

1. Ler as unidades novas do Feed (`feed.unit_list` + `feed.unit_get`
   para o corpo completo e o link da fonte).
2. Para cada unidade, adicionar um item `externa(id, label, título,
   resumo, fonte, data, url)` em `lib/news.ts`:
   - `id`: `feed-<assunto-curto>`, único.
   - `label`: a categoria da unidade (ex.: "Energia solar",
     "Futebol", "Finanças pessoais").
   - `title`: o título da unidade, sem reescrever.
   - `summary`: 1–2 frases, pode reaproveitar o texto da unidade
     (conteúdo do próprio Wanderson).
   - `source`: o nome do veículo do link da fonte.
   - `date`: o dia em que a unidade saiu no Feed (DD/MM/AAAA) —
     nunca inventar outra data.
   - `url`: o link https exato extraído da unidade — nunca inventar.
3. Dedupe por URL/título antes de adicionar; pule unidades apagadas
   do Feed e itens já representados no portal.
4. Itens "coopsun" continuam exigindo link em VERIFIED_HUB_URLS —
   nesta rotina só entram itens externa().
5. Se a data mais recente mudar, atualizar a asserção
   `feed[0].date` em `tests/public-portal.test.mjs`.
6. Rodar os testes (`pnpm test tests/public-portal.test.mjs`) e
   deployar via wrapper.

Próximo passo (não construído): sincronização automática diária —
um cron que lê as unidades novas do Feed todo dia e abre a mesma
rotina acima sem intervenção manual.
