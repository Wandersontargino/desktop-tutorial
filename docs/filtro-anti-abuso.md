# Filtro anti-abuso do Portal

> Decisão do dono (14/12 ~17:01): o Portal vai atrair clientes E
> vendedores. O vendedor vai querer usar as ferramentas só para fazer
> cotação de graça, constantemente, sem virar lead no funil da CoopSun.
> Não pode dar de mão beijada.

## 1. Pergunta de intenção (filtro)

**Onde:** no pré-atendimento (chat da Muse), primeira pergunta:
"Você é cliente final ou trabalha com energia solar?"

- **Cliente final** → segue o fluxo de consumidor (nome → cidade →
  imóvel → conta → interesse → resumo → WhatsApp).
- **Trabalha com energia solar** → caminho B2B: oferta dos serviços da
  CoopSun para integradoras (limpeza e manutenção de sistemas) e contato
  via WhatsApp como parceiro (`partnerShareText`, em
  `lib/virtual-attendant.ts`). NÃO recebe a cotação gratuita de
  consumidor, nem a análise de simulação.

**No cadastro, não coube sem alongar:** o formulário de cadastro já tem
6 campos e é a captura de lead (`POST /api/leads/public` — o endpoint
não foi tocado). Adicionar a intenção ali alongaria o cadastro e mudaria
o payload do lead. A intenção fica no pré-atendimento, que é a porta de
entrada do Portal; o simulador direto fica coberto pelo limite de uso
(§2).

## 2. Limite de uso: 3 análises completas por mês por cadastro

**Regra:** 3 análises completas por mês por cadastro registrado. Passou
disso, a ferramenta pede para a pessoa falar com a CoopSun no WhatsApp
para continuar — que é justamente a conversão em lead.

**Onde conta:** `lib/usage-limit.ts` — `usageThisMonth()` e
`recordAnalysis()`. "Análise completa" = um resultado de simulação
exibido na tela. Cada vez que a análise aparece, conta 1. O contador é
por mês (`YYYY-MM`); virando o mês, zera sozinho.

**Onde é aplicado:**

- Simulador (`app/simulador/public-simulator.tsx`): antes de calcular,
  verifica o limite; se estourado, mostra o cartão de limite com o botão
  de WhatsApp. Depois de exibir o resultado, registra 1 análise. O
  formulário mostra quantas análises restam neste mês.
- Chat (`app/atendimento-virtual.tsx`): antes de mostrar a análise de
  simulação, o mesmo check; o cartão de limite aparece dentro do painel.
- Envio da conta: passa pelo mesmo `runSimulation`, então o mesmo limite
  vale.

**O que NÃO conta:** abrir a página, digitar o valor, errar a validação,
enviar a conta sem conseguir ler, pedir limpeza/manutenção no chat (o
pedido vai para o WhatsApp, que já é a conversão).

## 3. Honestidade: o limite é "mole"

O contador vive no navegador do visitante (localStorage, chave
`coopsun_analises_mes`, junto ao marcador de cadastro). Quem limpar os
dados do navegador zera o contador. Isso é declarado no código e neste
documento — **não prometer o que não foi construído**.

O limite duro, no servidor, é fase posterior, só se o abuso aparecer:
exigiria identificar o cadastro no servidor a cada análise (o cálculo
hoje é 100% no cliente, sem identificação) e gravar o contador no D1 —
uma mudança de arquitetura do simulador público, não um ajuste. Se o
abuso aparecer, o sinal será: muitas análises vindas do mesmo navegador
(não dá para medir hoje — o cálculo não deixa rastro) ou relatos de
vendedores usando a ferramenta em volume. O primeiro passo, antes do
limite duro, é o filtro de intenção (§1) + o limite mole (§2).

## 4. O detalhamento continua no WhatsApp

O detalhamento completo da análise/orçamento continua sendo entregue
pelo encaminhamento ao WhatsApp (já era o desenho); na tela fica o
resumo conferível. O limite não tira nada do resumo — ele só pede a
conversa com a CoopSun para continuar depois das 3 análises do mês.
