# Notícias — envio para quem se cadastra (próximo passo, NÃO construído)

> Estado em 14/12/2026: receber as notícias = ver a seção "Notícias"
> dentro do Portal. Este documento projeta o disparo (WhatsApp) como
> próximo passo concreto. Nada aqui foi implementado.

## 1. O que já existe no repositório (viável reutilizar)

- **Envio por template (WhatsApp Business API):**
  `lib/whatsapp/send.ts` — `sendTemplate(config, waId, templateName,
  params, languageCode)` envia mensagem de template via API da Meta.
  `lib/whatsapp/templates.ts` — templates de follow-up do CRM
  (`coopsun_followup_dia{day}`, categoria UTILITY, `pt_BR`).
- **Registro de envios:** tabela D1 `whatsapp_outbound` (id, wa_id, kind,
  template_name, provider_message_id, status, error, created_at).
- **Conversas e opt-out:** tabela D1 `whatsapp_conversations` (wa_id,
  state, collected_*, lead_id, client_id, proposal_id, first/last_seen).
  O webhook (`lib/whatsapp/webhook.ts`) já trata opt-out (state
  `'optout'`) e grava eventos em `whatsapp_events` (deduplicação por
  wamid).
- **Retenção:** `lib/retention.ts` já lista `whatsapp_events` e
  `whatsapp_outbound` para expurgo por data.

Canal viável: **WhatsApp, via template da API Business** — a mesma
infraestrutura dos follow-ups do CRM. E-mail NÃO é viável sem construir
infraestrutura nova (não há remetente nem provedor de e-mail no repo).

## 2. O que falta

1. **Template novo na Meta, categoria MARKETING** (notícias não são
   utilidade — os templates UTILITY de follow-up não servem). Nome
   sugerido: `coopsun_noticias`. Precisa de aprovação da Meta antes de
   usar. Parâmetros: título da notícia + link curto (o link vai no botão
   ou no corpo, conforme o formato aprovado).
2. **Consentimento explícito no cadastro.** O texto atual do cadastro
   (`app/cadastro/lead-signup-form.tsx`) diz: "é só um cadastro para a
   CoopSun entrar em contato. Seus dados não são vendidos nem
   compartilhados." Receber notícias é OUTRA finalidade — precisa de
   aceite explícito, separado do cadastro:
   - novo campo no formulário: checkbox "Quero receber as notícias de
     energia solar no WhatsApp" (desmarcado por padrão);
   - novo campo no payload do lead público (`lib/public-lead.ts`):
     `newsOptIn: boolean` + `newsOptInAt: string` (data/hora do aceite);
   - o aceite vale para o número de WhatsApp informado no cadastro.
   - sem o aceite, a pessoa vê as notícias no Portal, mas NÃO recebe
     disparo.
3. **Ligação telefone → wa_id.** O cadastro público guarda o telefone
   (não o wa_id). O disparo precisa normalizar o telefone para o formato
   wa_id (código do país + DDD + número) e casar com
   `whatsapp_conversations.wa_id` quando existir — sem criar conversa
   nova para quem nunca falou com a CoopSun no WhatsApp (o template só
   pode ser enviado após a janela de 24h? Não: template MARKETING pode
   ser enviado sem janela, mas a Meta cobra por mensagem e o destinatário
   pode bloquear/denunciar — por isso o opt-in explícito e o opt-out são
   obrigatórios).
4. **Trabalho de disparo.** Um endpoint/trabalho agendado (cron) que:
   - lê as notícias novas (itens de `lib/news.ts` com data maior que o
     último envio registrado);
   - seleciona os leads com `newsOptIn=true` e sem opt-out em
     `whatsapp_conversations`;
   - envia o template (um por notícia, no máximo 1 por semana por
     pessoa, para não virar spam);
   - grava cada envio em `whatsapp_outbound` (kind `'noticia'`,
     template_name `'coopsun_noticias'`) e o estado do último envio por
     pessoa (para não reenviar a mesma notícia).
5. **Respeito ao opt-out.** Antes de cada envio, verificar
   `whatsapp_conversations.state`: `'optout'` nunca recebe. Cada mensagem
   precisa trazer a saída ("Responda PARAR para não receber mais") e o
   webhook precisa tratar a resposta PARAR como opt-out (o webhook já
   trata opt-out por evento — verificar se a palavra PARAR está mapeada;
   se não estiver, incluir).

## 3. Custos e riscos (honesto)

- Template MARKETING é pago por mensagem (tabela da Meta, por
  conversação). O volume é pequeno (leads cadastrados), mas não é zero —
  o custo precisa ser aprovado antes de ligar.
- Enviar notícia para quem não pediu é spam: risco de bloqueio do número
  pela Meta e de denúncia pelos destinatários. Por isso o opt-in
  explícito e o limite de 1 por semana são parte do desenho, não detalhe.
- O cadastro atual NÃO tem o aceite — nenhum lead de hoje pode receber
  disparo até aceitar de novo (o aceite precisa ser coletado numa próxima
  interação, não pode ser presumido).

## 4. Ordem de implementação (quando o dono aprovar)

1. Template `coopsun_noticias` na Meta (aprovação).
2. Checkbox de aceite no cadastro + campos no payload (testes).
3. Endpoint/trabalho de disparo + registro em `whatsapp_outbound`
   (testes com número de teste).
4. Ligar com 1 notícia de teste, para 1 número, antes de abrir para a
   base.
