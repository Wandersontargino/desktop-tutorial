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
- `WHATSAPP_APP_SECRET` (já prevista, secreta): sem ela o webhook do
  WhatsApp responde 503. Só é necessária quando a integração for ligada.
- `COOPSUN_ADMIN_PIN_BOOTSTRAP` (já existente, opcional): alternativa de
  bootstrap por hash; remova do ambiente depois de usar.

## Ordem do deploy (importante)

A migration `drizzle/0004_auth_ip_attempts.sql` precisa ser aplicada no D1
**antes** de publicar o Worker novo. Sem a tabela, o login falha fechado
(503) em vez de aceitar tentativas sem limite por IP.

```sh
npx wrangler d1 migrations apply coopsun-solar --remote
pnpm deploy
```
