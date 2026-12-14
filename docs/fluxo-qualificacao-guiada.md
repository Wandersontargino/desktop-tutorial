# Fluxo de qualificação guiada estilo Clara — desenho pronto

> Estado: **desenho aprovado para implementação futura, não implementado em
> 14/12/2026**. Motivo: não existe fluxo guiado no código hoje
> (`app/guided-proposal.tsx`, apesar do nome, é o renderizador do documento
> da proposta — CompactProposal em 5 páginas — e não um passo a passo), e
> ligar um fluxo novo à jornada do cliente sem verificação em navegador
> arriscaria quebrar o simulador atual. Este documento é o desenho completo
> para implementar depois, sem tocar em `lib/solar.ts` nem no cálculo.

## Objetivo

Qualificar o lead em uma pergunta por vez (estilo Clara), mostrar um resumo
conferível e só então enviar — via WhatsApp para a CoopSun ou via
`POST /api/leads/intake`. O fluxo **não calcula nada novo**: ele só coleta os
mesmos dados de entrada do simulador e reaproveita `calculate()`.

## Onde entra

- Novo componente `app/guided-qualification.tsx`, renderizado na vista de
  apresentação (`activeView==='presentation'`, em `app/solar-app.tsx`) como
  **modo opcional** ("Responder perguntas" / "Preencher direto"), com o modo
  direto atual como padrão. O simulador atual não muda de comportamento.
- Estado local do componente (passo atual + respostas); ao concluir, escreve
  nos mesmos campos de `SolarInput` via o `onChange` já existente
  (`client`, `city`, `billTotal`, `consumption` estimado) e oferece o resumo
  com o botão de WhatsApp de `lib/whatsapp-share.ts`.

## Etapas (uma pergunta por vez)

| Passo | Pergunta | Campo | Validação |
|-------|----------|-------|-----------|
| 1 | "Qual é o seu nome?" | `client` | Obrigatório, 2–80 caracteres. Sem CPF/CNPJ. |
| 2 | "Em qual cidade fica o imóvel?" | `city` | Obrigatório; sugestão padrão "Ananindeua • PA" quando vazio, marcada como a confirmar. |
| 3 | "O imóvel é próprio ou alugado?" | — (só qualificação, vai para `notes`) | Uma das duas opções; não bloqueia o fluxo. |
| 4 | "Qual o valor médio da sua conta de luz?" | `billTotal` (+ `leadIntake.billValue`) | Obrigatório, R$ 30–R$ 50.000. Sem foto da fatura, o consumo em kWh é **estimativa preliminar** (regra atual do intake) e fica marcado para conferência. |
| 5 | "Quer enviar a foto da fatura? (opcional)" | fluxo de importação existente | Se enviar, usa a leitura de fatura já existente (`analyzeBills`); se pular, segue com a estimativa do passo 4. |
| 6 | Resumo conferível | — | Mostra nome, cidade, valor da conta, consumo estimado, sistema dimensionado, conta estimada com solar e economia estimada — os mesmos valores do resumo de `lib/whatsapp-share.ts`. Botões: "Voltar e corrigir" (volta ao passo) e "Enviar no WhatsApp". |

Regras de navegação: um passo por tela; "Voltar" preserva as respostas; não
avança com campo obrigatório inválido; sair no meio não apaga o que já foi
respondido (o rascunho fica no estado do componente; nada é salvo no D1 sem
confirmação).

## Texto do resumo (antes de enviar)

Usar `simulationShareText()` de `lib/whatsapp-share.ts` — o mesmo texto do
botão do simulador. Na tela, o resumo mostra os mesmos campos em lista
(nome, cidade, conta atual, consumo, kWp, conta estimada com solar, economia
estimada), com o selo "Estimativa · a confirmar na vistoria" e, quando a
projeção for parcial, "Projeção parcial: há parcelas (Fio B e tributos) ainda
a conferir."

## Mapeamento para os dados existentes

- Nome → `SolarInput.client`; cidade → `SolarInput.city`.
- Valor da conta → `POST /api/leads/intake` (`billValue`, `source: 'simulador'`,
  `externalId` único por sessão) ou `SolarInput.billTotal` no cenário local.
- Consumo em kWh sem fatura → estimativa preliminar do intake
  (`leadIntake.estimatedConsumption: true`, pendências marcadas); com fatura
  → consumo real lido (`billConsumption`, `billReference`).
- Nenhum campo novo em `lib/solar.ts`; nenhuma mudança em
  `calculate()`, `monthlyBill()` ou `financialComparison()`.

## Critérios de aceite

1. Fluxo completo (6 passos) sem tocar em `lib/solar.ts` nem alterar nenhum
   valor calculado — o resumo exibe exatamente os números do simulador.
2. Resumo conferível antes de enviar; "Voltar e corrigir" funciona em todos
   os passos.
3. Sem foto da fatura, o consumo aparece como estimativa e o lead entra no
   funil como "Novo" com as pendências (mesma regra do intake atual).
4. Com foto da fatura, o consumo real substitui a estimativa.
5. O botão de WhatsApp usa `lib/whatsapp-share.ts` (mesmo texto do simulador).
6. O simulador atual (modo direto) continua idêntico: mesmos campos, mesmos
   números, nenhum teste existente quebrado.
7. Testes novos em `tests/guided-qualification.test.mjs` para o mapeamento
   pergunta → campo, as validações e o texto do resumo.

## Próximo passo

Implementar `app/guided-qualification.tsx` + testes, com revisão em navegador
do fluxo completo antes de ligar o modo guiado como entrada padrão da
apresentação. O portal (`~/workspace/ts-spaces/portal-coopsun`) é o outro
lugar onde este fluxo pode viver — decidir com o Wanderson se a qualificação
guiada entra na plataforma ou no portal.
