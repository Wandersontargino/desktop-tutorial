# Produtos com link de afiliado — manutenção

> Dados em `lib/products.ts`, página em `app/produtos/page.tsx`.

## Regra dura

Publicar SOMENTE links de afiliado já verificados e nossos (perfil
"Curiosidades de Energia" no Mercado Livre). NUNCA inventar um link
`meli.la` nem um link de produto. Produto sem link de afiliado verificado
entra com `status: 'link_pendente'` e `affiliateUrl: null` — a página
mostra "Link pendente", sem link.

## Como adicionar um produto

1. Gerar o link de afiliado no painel do Mercado Livre (perfil
   "Curiosidades de Energia") e conferir, somente-leitura, que o link
   abre o produto certo no perfil social do afiliado, com o botão "Ir
   para produto".
2. Adicionar em `lib/products.ts` com `product({...})`:
   - `status: 'publicado'` + `affiliateUrl` (o link `https://meli.la/...`
     exato) — o construtor valida o formato;
   - `description`: uma frase, o que o produto faz;
   - `videoUrl` + `videoLabel`: SÓ com vídeo real e verificado, um por
     produto, no formato do Reel 1A (vídeo + produto + link). Sem vídeo
     publicado, deixar `null` — vídeo sem link verificado não entra.
3. Preços NÃO são publicados aqui (defasam rápido; o preço atual está na
   página do Mercado Livre).
4. Todo link é exibido com `#publi · link de afiliado` (constante
   `AFFILIATE_DISCLOSURE`).
5. Rodar os testes (`pnpm test tests/public-portal.test.mjs`) e deployar.

## Produtos publicados (14/12/2026, todos com link verificado)

| Produto | Link | Vídeo |
|---------|------|-------|
| Tomada inteligente TP-Link Tapo P110 | https://meli.la/1e127Kj | Reel 1A (14/12) |
| Protetor contra surtos iCLAMPER Energia 5 | https://meli.la/1D21Tb1 | Reel Raio (11/12) |
| Medidor de energia Tuya TY63 | https://meli.la/2seoSvt | — |
| Protetor iCLAMPER Pocket Fit | https://meli.la/2oZQsWa | — (story 2B agendada 16/12) |
| Painel solar dobrável 30W | https://meli.la/1X3XZEG | — |
| Power bank solar 20.000mAh | https://meli.la/2EvsaUL | — |

Fontes da verificação: `files/afiliados-aplicacao-pronta.md` (§4/§5) e
`files/metricas-piloto.md` (piloto Curiosidades) — verificação
somente-leitura dos 6 links em 07/12/2026, lista pública reconferida em
08/12/2026, comentários fixados verificados (Tapo 09/12 e 14/12,
iCLAMPER Energia 5 em 11/12).
