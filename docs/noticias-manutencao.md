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
