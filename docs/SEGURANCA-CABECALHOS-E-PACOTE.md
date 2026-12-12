# Segurança — cabeçalhos HTTP e pacote de desenvolvimento (achados 16 e 17)

Correções dos achados médios 16 e 17 da auditoria de segurança da plataforma
de 2026-12-12. Branch: `fix/medias-headers-2026-12-12` (a partir de
`coopsun-solar`; nada mesclado nem publicado).

## Achado 16 — cabeçalhos de segurança nas páginas HTML

### O que foi feito
Conjunto padrão de cabeçalhos aplicado no Worker (`worker/index.ts`), que é
o ponto que serve **todas** as respostas em produção (páginas, API e
arquivos). A lógica vive em `lib/security-headers.ts` (`applySecurityHeaders`)
e preserva os cabeçalhos que cada rota já define (Cache-Control,
Content-Type, Content-Disposition); um CSP definido pela rota não é
sobrescrito.

Cabeçalhos aplicados:

| Cabeçalho | Valor |
|---|---|
| Content-Security-Policy | ver diretivas abaixo |
| X-Frame-Options | `DENY` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `strict-origin-when-cross-origin` |
| Strict-Transport-Security | `max-age=31536000; includeSubDomains` |
| Permissions-Policy | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |

CSP aplicado:

```
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com;
img-src 'self' data: blob:;
connect-src 'self';
worker-src 'self' blob:;
frame-ancestors 'none';
form-action 'self';
base-uri 'self';
object-src 'none'
```

### Por que cada diretiva existe
- `script-src 'unsafe-inline'`: o Next (RSC) injeta scripts inline no HTML;
  sem ele a hidratação quebra. Ver limitação abaixo.
- `style-src 'unsafe-inline' https://fonts.googleapis.com`: o gráfico
  (`components/ui/chart.tsx`) injeta `<style>` inline e o `globals.css`
  importa a folha do Google Fonts (DM Sans/Manrope).
- `font-src https://fonts.gstatic.com`: arquivos das fontes do Google Fonts.
- `img-src data: blob:`: prévia local da conta (FileReader/object URL) e
  downloads por blob:; imagens do acervo são mesma origem.
- `connect-src 'self'`: o navegador só fala com `/api/*`. ANEEL, PVGIS e
  fornecedores são buscados no servidor, nunca no navegador.
- `worker-src 'self' blob:`: tesseract.js (`/ocr/worker.min.js`) e pdf.js
  (`/pdf.worker.min.mjs`), ambos mesma origem.
- `frame-ancestors 'none'` + `X-Frame-Options: DENY`: login e proposta
  pública não podem ser embutidos em iframe de terceiros.
- `form-action 'self'`, `base-uri 'self'`, `object-src 'none'`: reduzem a
  superfície de injeção e plugins legados.

### Por que no Worker e não no next.config.ts
O build vinext serve a aplicação pelo Worker; não há garantia de que os
cabeçalhos do `next.config.ts` sejam honrados nesse caminho. Colocar nos
dois lugares criaria uma segunda fonte de verdade que pode divergir. O
Worker é o único ponto que cobre as respostas servidas em produção.

### Limitações conhecidas
- **`unsafe-inline` em scripts e estilos.** Sem nonce por enquanto:
  endurecer para nonce exige reescrever o HTML no Worker (ou o suporte a
  nonce do Next) e é trabalho futuro, fora desta leva. O CSP atual ainda
  bloqueia scripts/estilos de origens externas, framing e plugins.
- **HSTS** só tem efeito sobre HTTPS; em `http://` local o navegador o
  ignora. Sem `preload` (decisão consciente: preload é irreversível).
- **Verificação em navegador real pendente**: os cabeçalhos foram conferidos
  nas respostas HTTP do servidor de desenvolvimento (login, painel, API) e
  as páginas retornam 200, mas a ausência de erros de CSP no console do
  navegador (login, painel, proposta pública, simulador) precisa ser
  confirmada com o navegador antes do deploy.

### Verificação
- Testes: `tests/security-headers.test.mjs` (5 testes).
- Servidor de desenvolvimento: `curl -I` em `/`, `/login` e
  `/api/auth/status` mostra os seis cabeçalhos; páginas retornam 200.

### Reversão
Reverter o commit: o Worker volta a repassar as respostas sem os
cabeçalhos (estado anterior à correção). Nenhum dado é alterado; não há
migration nem mudança de comportamento além dos cabeçalhos. Se uma
diretiva quebrar alguma página em produção, o caminho é afrouxar só aquela
diretiva em `lib/security-headers.ts` (com teste), nunca remover o conjunto.

## Achado 17 — código-fonte embutido no Worker e baixável

### Decisão: a rota NÃO foi removida
Verificado o uso legítimo: o único consumidor é o painel de Configurações
(`app/claude-code-panel.tsx`, botão "Baixar projeto para Claude Code"),
pelo qual o dono baixa o projeto para abrir no Claude Code no Windows —
fluxo documentado em `docs/API.md` e em `CLAUDE.md` ("A cópia baixada em
Configurações é um ambiente de desenvolvimento"). Nenhuma automação além
dessa usa a rota. Removê-la quebraria o fluxo de desenvolvimento do dono.
A rota mantém suas proteções (sessão + desbloqueio admin + mesma origem) e
o pacote foi endurecido abaixo.

### O que foi feito (`scripts/claude-workspace.mjs`)
1. **Só arquivos versionados no ZIP.** Antes: `git ls-files --cached
   --others --exclude-standard` incluía arquivos não versionados. Agora:
   `git ls-files --cached` (rastreados). Se o git falhar e houver um
   `.git`, o empacotamento **falha fechado** em vez de varrer o disco;
   sem `.git` (árvore entregue sem controle de versão), usa a árvore
   presente, ainda filtrada e varrida.
2. **Varredura de segredos ampliada e com falha do build.** Antes: só
   chave privada e dois formatos de token. Agora cobre: chave privada
   (qualquer `BEGIN ... PRIVATE KEY`), tokens GitHub (`gh[pousr]_`,
   `github_pat_`), NVIDIA (`nvapi-`), OpenAI (`sk-`, `sk-proj-`), AWS
   (`AKIA...`), Stripe (`sk/rk_live|test_`), Slack (`xox[baprs]-`), JWT e
   credencial em atribuição (`api_key`, `api_token`, `access_token`,
   `client_secret`, `auth_token`, `password`, `passwd` com valor citado).
   Qualquer detecção lança erro e o build falha (`prepare-claude-workspace.mjs`
   → `pnpm build` interrompido). Valores de exemplo óbvios
   (`test`, `fake`, `synthetic`, `example`, `placeholder`, `changeme`,
   `demo`, `sample`, `dummy`, `mock`, `your-`, `xxx`, `todo`, `invalid`)
   não bloqueiam o build.
3. **Arquivos de credencial por extensão nunca entram**, mesmo versionados:
   `.pem`, `.key`, `.p12`, `.pfx`, `.kdbx`, `.ovpn`.

### Limitações conhecidas
- A varredura é por padrão textual: um segredo em formato não listado, ou
  ofuscado (ex.: concatenado, cifrado), não é detectado. É uma rede de
  segurança, não uma garantia. A varredura do histórico do Git continua
  pendente (limitação já registrada na auditoria).
- O ZIP continua embutido no bundle do Worker (base64 em
  `lib/generated/claude-workspace.ts`): é inerente ao recurso (o dono baixa
  a fonte da versão publicada). O risco restante é amplificação
  pós-comprometimento, mitigado por sessão + desbloqueio admin + mesma
  origem + pacote agora só com arquivos versionados e varridos.

### Verificação
- Testes: `tests/claude-workspace.test.mjs` (10 testes, incluindo arquivo
  não versionado fora do pacote, `.pem` fora do pacote, cada formato de
  segredo falhando o empacotamento e valores de exemplo não bloqueando).
  Nenhum segredo real foi usado nos testes; todos os valores são fictícios
  construídos por fragmentos.
- `node scripts/prepare-claude-workspace.mjs` no repositório real: gera o
  pacote sem falsos positivos (275 arquivos).

### Reversão
Reverter o commit: o empacotamento volta a incluir arquivos não
versionados e a varredura estreita. Nenhum dado é alterado; não há
migration. A rota de download continua funcionando nos dois estados.
