# Segurança do acesso do dono (correções da auditoria de 2026-12-12)

Correções dos achados crítico e altos (1 a 4) da auditoria de segurança da
plataforma. Nada aqui muda o uso diário: o PIN atual continua funcionando.

## O que mudou

1. **Bloqueio de tentativas à prova de requisições paralelas.** Cada
   tentativa de login/desbloqueio reserva um lugar no contador com uma
   escrita atômica no banco antes de o PIN ser conferido. Só as primeiras
   5 reservas são avaliadas; as excedentes recebem o mesmo bloqueio
   temporário (429), acertem ou errem o PIN. Cinco falhas bloqueiam por
   15 minutos, como antes. Somado a isso, o mesmo IP que esgota as
   tentativas é recusado por 15 minutos antes de tocar o contador global
   (só o hash do IP é gravado, na tabela `auth_ip_attempts`).
2. **Primeiro acesso com prova forte.** Definir a credencial inicial exige
   o segredo de configuração do servidor (`COOPSUN_SETUP_SECRET`) além do
   e-mail do dono. Sem esse segredo configurado, o primeiro acesso fica
   fechado. A tela de login é a mesma para entrar e para o primeiro
   acesso, e o endpoint de status não revela a quem não está autenticado
   se o acesso já foi configurado.
3. **Credencial mais forte daqui em diante, sem trancar ninguém fora.**
   O PIN atual de 4 dígitos continua entrando normalmente. Ao definir ou
   trocar, a nova credencial precisa ser um PIN de 6 a 12 dígitos ou uma
   senha de pelo menos 8 caracteres, guardada com PBKDF2 de 600 mil
   iterações (as iterações ficam gravadas junto ao hash; hashes antigos
   seguem conferidos com o parâmetro antigo).
4. **Webhook do WhatsApp falha fechado.** Sem `WHATSAPP_APP_SECRET`
   configurado, o POST do webhook responde 503 e não processa nem grava
   nada. A integração continua desligada (`WHATSAPP_API_ENABLED=false`).

## Achados médios 5, 6 e 7 (lote de 2026-12-12)

5. **Bloqueio global com janela, sem contar e-mail errado.** As falhas
   só somam dentro de uma janela de 15 minutos: 1 falha a cada 15 min
   nunca bloqueia; 5 falhas dentro da mesma janela bloqueiam por 15 min,
   como antes. E-mail divergente não conta no contador do dono (conta só
   no limite por IP, com a mesma resposta genérica). Cada bloqueio é
   registrado na auditoria e aparece em Configurações → "Sessões e
   alertas de acesso".
6. **Sessões visíveis e revogáveis.** Configurações → "Sessões e alertas
   de acesso" lista as sessões de login ativas (quando nasceu, quando
   expira, qual é a deste navegador) e permite encerrar uma, as outras ou
   todas. A troca de PIN continua encerrando as outras sessões. A leitura
   de registros só com a sessão (sem desbloqueio interno) devolve o mínimo
   para a apresentação: sem telefone, e-mail, documento, endereço,
   unidade consumidora, texto integral da conta nem análises completas da
   fatura; o cadastro de cliente vira só nome e cidade. Para conferir a
   fatura, desbloqueie a área interna.
7. **Bootstrap fora do caminho de leitura.** O bootstrap de ambiente só
   cria o gate quando ainda não existe nenhum. Um gate existente nunca é
   substituído por GET de status, login ou qualquer leitura: a recuperação
   acontece só pela rota explícita, com a prova do segredo de configuração
   e um id de bootstrap novo a cada recuperação (reutilizar o id é
   recusado e registrado). O evento vai para a auditoria.

## Desbloqueio de emergência e recuperação (manual do dono)

Na tela de login, sem precisar entrar:

- **Bloqueado por tentativas?** Toque em "Bloqueado por tentativas?
  Desbloqueio de emergência", informe o segredo de configuração do
  servidor e confirme. O bloqueio é liberado sem criar sessão; depois,
  entre com seu PIN ou senha. Sem o segredo, a resposta é genérica e
  conta no limite por IP, como no login.
- **Perdeu o PIN?** Toque em "Perdeu o PIN? Recuperar acesso com
  bootstrap", informe o segredo de configuração. Exige um código de
  bootstrap novo configurado no ambiente (um id diferente do que criou
  ou recuperou o acesso atual) — reutilizar o id é recusado. Todas as
  sessões são encerradas; depois, entre com a credencial do bootstrap,
  troque o PIN em Configurações e remova a variável de bootstrap do
  ambiente (abaixo).

## Remoção do bootstrap após o uso (passo manual)

Verificado em 2026-12-12: `COOPSUN_ADMIN_PIN_BOOTSTRAP` **não está** no
`wrangler.jsonc` versionado (só há variáveis não-secretas lá) e não há
`.env`/`.dev.vars` no repositório. A presença como secret do Worker em
produção não pode ser verificada a partir do código — confira no painel
da Cloudflare (Workers → coopsun-solar → Settings → Variables) ou com
`npx wrangler secret list --config dist/server/wrangler.json` (só lista
nomes, nunca valores) e remova após o uso:

```sh
npx wrangler secret remove COOPSUN_ADMIN_PIN_BOOTSTRAP --config dist/server/wrangler.json
```

Sem a variável, a recuperação por bootstrap fica indisponível (resposta
genérica); o primeiro acesso continua pelo segredo de configuração e o
desbloqueio de emergência continua funcionando.

## Como trocar o PIN para o novo padrão (quando quiser)

1. Entre na plataforma e desbloqueie a área de administrador.
2. Abra **Configurações → Trocar PIN ou senha**.
3. Informe o PIN atual, o novo PIN de 6 a 12 dígitos (ou senha de 8+
   caracteres) e a confirmação.
4. A troca encerra as sessões de outros navegadores; a sua continua.

## Variáveis de ambiente do deploy (só nomes)

Novas ou relevantes para estas correções — valores nunca vão para o código:

- `COOPSUN_SETUP_SECRET` (nova, secreta): segredo longo e aleatório
  (mínimo 24 caracteres) exigido no primeiro acesso. Configure como secret
  do Worker antes de precisar dele; sem ele, o primeiro acesso não abre.
  É também a prova do desbloqueio de emergência e da recuperação por
  bootstrap (achados 5 e 7).
- `WHATSAPP_APP_SECRET` (já prevista, secreta): sem ela o webhook do
  WhatsApp responde 503. Só é necessária quando a integração for ligada.
- `COOPSUN_ADMIN_PIN_BOOTSTRAP` (já existente, opcional): alternativa de
  bootstrap por hash; remova do ambiente depois de usar (ver "Remoção do
  bootstrap após o uso" acima). Cada recuperação exige um id novo.

## Ordem do deploy (importante)

As migrations `drizzle/0004_auth_ip_attempts.sql` (limite por IP) e
`drizzle/0005_auth_audit_events.sql` (auditoria de segurança) precisam
ser aplicadas no D1 **antes** de publicar o Worker novo. Sem a tabela do
limite por IP, o login falha fechado (503) em vez de aceitar tentativas
sem limite por IP; sem a tabela de auditoria, os eventos de segurança
não são registrados (a autenticação continua funcionando, porque o
registro é de melhor esforço).

```sh
npx wrangler d1 migrations apply coopsun-solar --remote
pnpm deploy
```

## Plano de reversão por correção (lote dos achados 5, 6 e 7)

O deploy pode voltar com `npx wrangler rollback --config
dist/server/wrangler.json` (o D1 não é revertido; as migrations são
aditivas e as tabelas novas ficam vazias, sem efeito). Por correção:

- **Achado 5 (janela do contador + e-mail + emergência):** voltar o
  Worker restaura o contador sem janela (falhas esparsas voltam a somar)
  e o e-mail errado volta a contar; o desbloqueio de emergência some da
  tela de login. Nenhum dado é perdido: `lastFailureAt` é só um campo a
  mais no gate e a tabela de auditoria fica sem uso.
- **Achado 6 (sessões + leitura mínima):** voltar o Worker remove a tela
  de sessões e a leitura sem admin volta a devolver o cadastro completo
  (o comportamento anterior à correção). Sessões criadas com a versão
  nova continuam válidas (só ganharam `createdAt`/`ipHash`, ignorados
  pela versão antiga).
- **Achado 7 (bootstrap fora da leitura):** voltar o Worker restaura o
  reset por leitura — ou seja, reabre o achado. Se a variável de
  bootstrap ainda estiver configurada, removê-la antes do rollback
  elimina o risco; se for preciso recuperar o acesso com a versão
  antiga, o caminho é o bootstrap por leitura, como antes.
