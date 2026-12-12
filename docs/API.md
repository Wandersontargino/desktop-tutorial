# API da plataforma e integração GitHub

## API do Site privado

As rotas `/api/*` pertencem à própria plataforma (Cloudflare Workers + D1). A identidade é a sessão própria do dono: login com e-mail + PIN em `/login` (cookie HttpOnly de 12h; primeiro acesso define o PIN; cinco falhas bloqueiam por 15 minutos). Sem sessão, as APIs protegidas respondem 401 e a interface redireciona para `/login`. As gravações exigem também o desbloqueio interno de 10 min (modo apresentação protegido) e conferem a origem. Rotas públicas: `/p/*` (token do link), `POST /api/leads/intake` (token de integração) e `/api/auth/*`. O GitHub guarda a fonte, não a base de clientes. Deploy: `docs/DEPLOY-CLOUDFLARE.md`.

| Método / rota | Finalidade | Contrato principal |
| --- | --- | --- |
| GET `/api/records` | Registros da conta autenticada | `{adminUnlocked, records:[{id,kind,revision,data,createdAt,updatedAt}]}`; fora do administrador remove composição interna de custos |
| POST `/api/records` | Criar/atualizar registro | `{id,kind,revision,data}`; revisão otimista; corpo até 1.000.000 de caracteres e limite de bytes declarado; dados validados por tipo |
| POST `/api/import-bill` | Criar perfil e projeto conferidos de forma atômica | `{requestId,proposal}`; UUID idempotente; vínculo com cliente da própria conta |
| GET `/api/fio-b` | Consultar componente oficial | `agent`, `group`, `at`, `social`; fonte e vigência na resposta |
| GET `/api/tariffs` | Consultar tarifa de energia | Ver parâmetros e filtragem em `app/api/tariffs/route.ts` |
| POST `/api/admin-access` | Autenticar sessão administrativa | Operação interna da interface; não enviar PIN por URL nem versioná-lo |
| POST `/api/leads/intake` | Entrada automática de leads | Token compartilhado no cabeçalho `x-coopsun-lead-token` (ou `Authorization: Bearer`); cria cliente + proposta rascunho na etapa inicial do funil; `externalId` torna o envio idempotente |
| GET/POST `/api/proposal-share` | Link público da proposta | Sessão administrativa; cria/regenera/revoga o link somente-leitura e lista aberturas (total e última) |
| POST `/api/crm/stage` | Mover proposta no funil | `{proposalId,stage,revision}`; revisão otimista; entrar em `proposta_enviada` cria os follow-ups |
| GET/POST/PATCH `/api/crm/tasks` | Tarefas do funil | Listar (geral ou por proposta), criar e concluir/reabrir tarefas |
| GET `/p/{token}` | Proposta pública compartilhável | Somente-leitura, sem login; registra a abertura; link revogado/expirado mostra página neutra |
| GET `/api/development/workspace` | Baixar projeto para Claude Code | ZIP de código da versão publicada; exige identidade e sessão administrativa válida; resposta privada sem cache |

Estados relevantes: 400 para validação, 401 sem sessão de login, 403 sem desbloqueio interno/origem recusada, 409 para conflito de revisão, 413 para tamanho excedido e 429 para bloqueio por tentativas de PIN. Os endpoints de alteração não são uma API pública aberta a terceiros. Integrações externas exigem autenticação e autorização próprias; não reutilizar cookies ou credenciais em código-fonte.

## Entrada automática de leads

`POST /api/leads/intake` recebe leads do simulador, do quiz, do Direct ou de cadastro manual. A autenticação usa um token compartilhado configurado **somente no ambiente do servidor**:

- `COOPSUN_LEAD_INTAKE_TOKEN` — segredo compartilhado com o sistema de origem (longo e aleatório, mínimo 24 caracteres; token mais curto deixa a rota em 503). Nunca versionar, nunca expor no navegador. Dez falhas de token em 15 minutos bloqueiam o IP temporariamente (429). Token legado de transição: vale para qualquer origem até o chamador migrar para o token da própria origem.
- `COOPSUN_LEAD_INTAKE_TOKEN_SIMULADOR`, `_QUIZ`, `_DIRECT`, `_MANUAL` — tokens por origem (longos e aleatórios, mínimo 24 caracteres): cada um só vale para a origem do nome; origem divergente é recusada (401). Ver docs/SEGURANCA-INTAKE-WHATSAPP.md (achado 9).
- `COOPSUN_HASH_SECRET` — segredo do servidor para o HMAC dos hashes de telefone/IP (mínimo 24 caracteres). Sem ele, os hashes caem para o legado sem sal. Ver docs/SEGURANCA-INTAKE-WHATSAPP.md (achado 11).
- `COOPSUN_LEAD_INTAKE_OWNER_ID` — ID da conta proprietária dos registros criados (visível em Configurações → Integração de leads, com o administrador desbloqueado).

Sem essas variáveis a rota responde 503 e nada é gravado. O token vai no cabeçalho `x-coopsun-lead-token` ou `Authorization: Bearer <token>`. Limites (achado 8): 60 criações/hora por IP e 200 criações/hora no total (429 acima disso); replays idempotentes não contam no limite. Replay com dados divergentes (mesmo `externalId`, outro cliente/valor) devolve `replayed:true` com `replayDivergent:true` e grava um alerta em `lead_replay_alerts` (achado 9). Metadados de tentativas de intake vivem 90 dias e são expurgados (achado 11).

Corpo (aliases em português aceitos: `nome`, `cidade`, `valorConta`, `origem`, `contato`, `idExterno`):

```json
{"name":"Cliente","city":"Ananindeua • PA","billValue":450,"source":"simulador","contact":"(91) 90000-0000","externalId":"sim-123"}
```

`source` aceita `simulador`, `quiz`, `direct` ou `manual`. Efeito: reutiliza o perfil quando o contato (e-mail/telefone) já existe na conta, senão cria o cliente; cria a proposta em rascunho na etapa `novo` do funil contendo somente os dados fornecidos. Sem dados da conta, o consumo em kWh é estimado a partir do valor da conta e marcado como pendente de conferência (`leadIntake.estimatedConsumption`), junto com fatura, tarifa, custos e irradiação. A chave de idempotência inclui a origem (`source:externalId`): reenviar o mesmo par retorna os mesmos IDs com `replayed:true` e a etapa/status atuais da proposta, sem duplicar. Resposta 201 (ou 200 em replay): `{leadId,clientId,proposalId,replayed,crmStage,status}`.

Dados da conta de luz (opcionais; aliases: `consumo`, `consumoMedio`, `tarifa`, `cip`, `referencia`, `fase`, `concessionaria`, `classificacao`, `municipio`, `classe`, `historico`): quando o cliente envia foto/PDF da conta no atendimento e confirma os valores lidos, a origem pode incluir `consumptionKwh` (consumo faturado do mês), `averageConsumptionKwh`, `tariff` (preço unitário efetivo, com tributos), `lighting` (CIP), `billReference` (ex.: `11/2026`), `phase` (`30` monofásico, `50` bifásico, `100` trifásico), `distributor`, `classification`, `municipality` e `cipClass` (`residencial`, `comercial`, `industrial`, `at` ou `rural`; também derivado de `classification`) e `history` (até 12 itens `{period:"AAAA-MM",kwh}`). Município e classe alimentam o motor municipal da CIP (alíquota da faixa × B4a vigente): município com tabela legal usa a tabela; sem tabela, vale a CIP da fatura (`lighting`) ou estimativa declarada pelo molde Belém-grupo. Município/classe ausentes assumem Ananindeua/residencial de forma declarada, com pendência registrada no rascunho. Com consumo real, o rascunho dimensiona pelo consumo da conta — média e consumo detalhado por mês quando o histórico traz 12 meses consecutivos — e as pendências caem para custos e irradiação (e tarifa, se ela não vier); a tarifa lida entra como premissa com a fonte registrada, ainda não confirmada, porque a componente Fio B do projeto vem da tabela oficial. Documento, endereço e unidade consumidora não fazem parte do contrato: o esquema é estrito, rejeita campos fora da lista e a normalização descarta qualquer dado sensível antes da validação. A foto em si não é enviada nem armazenada — só os números confirmados pelo cliente.

```json
{"name":"Cliente","city":"Ananindeua • PA","billValue":484.9,"source":"direct","externalId":"dm-123","consumptionKwh":409,"tariff":1.1,"lighting":35,"billReference":"11/2026","phase":30,"distributor":"Equatorial Pará","history":[{"period":"2026-11","kwh":409}]}
```

## Proposta pública compartilhável

Cada proposta pode ter um link `/p/{token}` somente-leitura (token de 32 bytes aleatórios; o servidor guarda apenas o hash SHA-256). A página mostra a apresentação do cliente — sistema, conta decomposta, geração/retorno, financiamento, escopo e condições — montada por lista de permissão: custos internos, margem, comissão, documento, contatos e endereço do cliente, texto bruto da fatura, unidade consumidora, classificação da fatura, itens detalhados e anotações internas nunca entram no objeto público. Links não são gerados para propostas arquivadas, perdidas, simulações demonstrativas ou leads ainda não conferidos. Cada abertura grava uma linha em `proposal_views` (aberturas repetidas em menos de 1 minuto contam uma vez; falha no registro não derruba a página) e atualiza total/última abertura exibidos na interface interna. Regenerar invalida o token anterior e reinicia os contadores; revogar ou expirar mostra uma página neutra, idêntica para qualquer motivo de indisponibilidade; reativar limpa a expiração anterior. A validade exibida conta da emissão do link. A página é `noindex`, sem referrer, e não exige login: o token é a credencial, então trate o link como documento do cliente.

## Funil CRM e tarefas

As propostas ganham `crmStage` (`novo`, `contato`, `proposta_enviada`, `negociacao`, `ganho`, `perdido`) reconciliado com a situação comercial existente: registros antigos sem etapa derivam do status, sem migração de dados. Ao entrar em `proposta_enviada` (pelo funil ou salvando a proposta como Enviada), o servidor cria as tarefas de follow-up dos dias 0 (fim do dia), 1, 3, 7 e 14 do ciclo de envio, com chave de origem única — repetir a operação no mesmo ciclo não duplica; reenviar em outro dia abre um ciclo novo e cancela os pendentes do anterior. Ganhar, perder ou arquivar cancela os follow-ups pendentes. Tarefas manuais têm título, prazo e conclusão; vencidas são destacadas na interface.

## Campos do estudo energético

- `billAnalysis`, `billAnalyses`, `solarComparison`: documentos e comparação por competência/unidade.
- `inverterReadings`: referência, datas do ciclo, geração AC, fonte e confirmação.
- `selfUse`: percentual da geração usado diretamente, limitado ao consumo do cenário.
- `selfUseBasis`: hipótese ou perfil derivado do inversor; percentual, fonte, referência e conferência. Alterar o percentual invalida uma confirmação anterior incompatível.
- `billingAdjustment`: relação documentada entre quantidade tarifada e medição, aplicada somente por escolha explícita. Não representa uso direto.

O formulário de balanço não aceita geração menor que a energia injetada nem datas diferentes das da fatura. Reprodução da fatura e projeção dos próximos meses permanecem bases separadas.

## GitHub Git Data API

O envio da fonte usa o conector autenticado do proprietário. Sequência: verificar repositório privado e permissão, criar ramo isolado, criar blobs binários e árvore da fonte, criar commit e atualizar a referência com verificação do SHA anterior. O ramo principal não é sobrescrito e não se usa `force` para substituir trabalho existente.

O snapshot tem SHA de origem e exclui documentos, cadastros, bancos, ambientes locais e imagens de inspeção. OCR/PDF são regenerados das dependências travadas. A execução CI usa `contents: read`, testes, TypeScript e build, sem credenciais de produção. Publicação em Sites é uma etapa própria; CI não amplia a visibilidade e não recebe a base de clientes.

Referências: [Git Data API](https://docs.github.com/en/rest/git), [checkout](https://github.com/actions/checkout) e [setup-node](https://github.com/actions/setup-node).
