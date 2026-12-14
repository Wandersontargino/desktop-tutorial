# Atendimento virtual do Portal — desenho e limites

> Componente em `app/atendimento-virtual.tsx`, motor de regras em
> `lib/virtual-attendant.ts`, testes em
> `tests/virtual-attendant.test.mjs`. Montado no layout raiz
> (`app/layout.tsx`), visível só nas páginas do Portal — nunca em `/app`
> nem em `/login`.

## 1. O que é

Chat por TEXTO, guiado e baseado em regras (árvore de decisão, sem LLM,
custo zero — nenhuma chave de API, nenhum serviço externo). Construído a
partir de `docs/fluxo-qualificacao-guiada.md`, adaptado ao Portal: a
qualificação vive no chat embutido, não na apresentação da proposta. O
simulador atual (modo direto) não muda.

## 2. A cara: o mascote

A atendente se apresenta como **Muse, a atendente virtual da CoopSun** —
o solzinho, no cabeçalho do chat, nas mensagens da atendente e no botão
flutuante. O avatar é `public/mascote-sol.png`, cópia do asset canônico
`~/workspace/targino-energiasolar/video-como-funciona-usina/mascot-face.png`
(verificado visualmente em 14/12/2026: sol sorrindo sobre o painel, sem
texto — sem risco de "CoopSur"). Nenhum mascote novo foi gerado por IA.
O mascote é só a face do atendimento (avatar estático) — não é vídeo de
apresentador (formato rejeitado, não volta).

## 3. Fluxo (uma pergunta por vez)

| Passo | Pergunta | Validação |
|-------|----------|-----------|
| Intenção | "Você é cliente final ou trabalha com energia solar?" | Filtro anti-abuso (ver §5) |
| Nome | "Qual é o seu nome?" | 2–80 caracteres; sem CPF/CNPJ |
| Cidade | "Em qual cidade fica o imóvel?" | Obrigatória; atalhos Ananindeua/Belém |
| Imóvel | "O imóvel é próprio ou alugado?" | Uma das duas; não bloqueia |
| Conta | "Qual o valor médio da sua conta de luz?" | R$ 30–R$ 50.000, ou envio da conta (foto/PDF, via `app/simulador/bill-upload.tsx`) |
| Interesse | "O que você precisa?" | Simulação, limpeza ou manutenção |
| Resumo | Conferível, com "Voltar e corrigir" | Os mesmos números do simulador (`simulationShareText`) |
| WhatsApp | Botão "Enviar no WhatsApp" | Mensagem pré-formatada, com o nome |

Texto livre: o bot responde por palavras-chave (Fio B, Hora Certa, preço,
desconto, prazo, limpeza, manutenção, cadastro, humano). O que não casa
com nenhuma regra vai para o encaminhamento ao WhatsApp.

## 4. Portão de cadastro e limite

- Para rodar a simulação e mostrar a análise, vale o mesmo portão de
  cadastro das ferramentas: sem o marcador `coopsun_registrado`, o chat
  mostra o formulário de cadastro dentro do painel; depois do cadastro,
  a análise aparece.
- Limite de 3 análises completas por mês por cadastro
  (`lib/usage-limit.ts`): passou disso, o chat mostra o cartão de limite
  com o botão de WhatsApp. O limite é "mole" (localStorage) — ver
  `docs/filtro-anti-abuso.md`.
- Pedido de limpeza/manutenção não passa pelo portão de análise: o
  resumo do pedido vai direto para o WhatsApp (a conversa com o
  Wanderson já é a conversão em lead).

## 5. Filtro anti-abuso (intenção)

Quem trabalha com energia solar é desviado para o caminho B2B: oferta
dos serviços da CoopSun para integradoras (limpeza e manutenção) e
contato via WhatsApp como parceiro — NÃO recebe a cotação gratuita de
consumidor. Detalhes em `docs/filtro-anti-abuso.md`.

## 6. Limites do bot (o que ele NÃO faz)

- Não promete preço, desconto ou prazo — nenhuma fala do bot contém
  essas promessas (os testes varrem `BOT_TEXTS`).
- Não calcula nada novo: a análise usa `simulatePublicBill` (o mesmo
  cálculo do simulador); o chat não toca em `lib/solar.ts`.
- Não cria lead no D1: o cadastro continua sendo o `POST
  /api/leads/public` existente; o chat só coleta e encaminha para o
  WhatsApp.
- Não atende por voz (fase posterior — ver §7).
- Não guarda a conversa: as mensagens vivem só no estado do componente;
  fechar o painel apaga o rascunho (nada é salvo sem confirmação).

## 7. Próximo passo: voz

Voz fica para fase posterior: precisa de serviço de voz (transcrição e
síntese) e orçamento — não foi construído. Quando for: o fluxo guiado é
o mesmo; muda só a entrada (voz → texto) e a saída (texto → voz), com o
mesmo motor de regras. Estimar custo por minuto antes de aprovar.
