# Pesquisa comparativa e decisões

Consulta em 03/12/2026. Para cada projeto foram lidos metadados, árvore e arquivos públicos no SHA indicado. A licença indicada descreve o projeto consultado. Uso de uma ideia, incorporação de código e redistribuição têm implicações diferentes. Nenhum código externo foi incorporado. Verificar termos e avisos do arquivo específico antes de reutilização.

## midday-ai/midday

Branch `main`, commit `51587319f26a0ffaa9dfccab1920373cb65689b7`, licença AGPL-3.0.

Há um processador de conciliação bidirecional e um teste dedicado ao retorno de uma sugestão falha ao estado pendente. A árvore separa dashboard, worker, jobs de transação e enriquecimento. Para LAS, adotar estados sugerido/confirmado/pendente e reprocessamento explícito em T04B. Alta compatibilidade conceitual, custo médio. Um worker distribuído e enriquecimento por IA desde o primeiro release aumentariam operação e risco de privacidade. [Árvore](https://github.com/midday-ai/midday/tree/51587319f26a0ffaa9dfccab1920373cb65689b7) · [apps/worker/src/processors/inbox/match-transactions-bidirectional.ts](https://github.com/midday-ai/midday/blob/51587319f26a0ffaa9dfccab1920373cb65689b7/apps/worker/src/processors/inbox/match-transactions-bidirectional.ts) · [apps/worker/src/processors/inbox/match-transactions-bidirectional.test.ts](https://github.com/midday-ai/midday/blob/51587319f26a0ffaa9dfccab1920373cb65689b7/apps/worker/src/processors/inbox/match-transactions-bidirectional.test.ts)

## actualbudget/actual

Branch `master`, commit `9ab36c243329d60b66716e211c053e6ff212613f`, licença MIT.

Testes confrontam saldo conciliado com saldo efetivamente apresentado e travam a conciliação apenas quando coincidem. Os E2E criam recorrências e verificam a outra ponta de transferência. As regras e cronogramas têm testes próprios; AGENTS documenta comandos de qualidade. Adotar saldo de abertura datado, diferença explicada ao usuário e testes de importação/regras no LAS. Custo médio de domínio e baixo de documentação; a experiência de orçamento completa exigiria retrabalho. Conferir onboarding em pesquisa com usuários antes de replicar interfaces. [Árvore](https://github.com/actualbudget/actual/tree/9ab36c243329d60b66716e211c053e6ff212613f) · [packages/desktop-client/src/accounts/reconciliation.test.ts](https://github.com/actualbudget/actual/blob/9ab36c243329d60b66716e211c053e6ff212613f/packages/desktop-client/src/accounts/reconciliation.test.ts) · [packages/desktop-client/e2e/schedules.test.ts](https://github.com/actualbudget/actual/blob/9ab36c243329d60b66716e211c053e6ff212613f/packages/desktop-client/e2e/schedules.test.ts) · [AGENTS.md](https://github.com/actualbudget/actual/blob/9ab36c243329d60b66716e211c053e6ff212613f/AGENTS.md)

## firefly-iii/firefly-iii

Branch `main`, commit `18542db456d7324d2572e9e8d6f5974f463d1960`, licença AGPL-3.0.

TransactionJournal contém relações com movimentos, anexos e auditoria. O serviço atualiza recorrências e suas repetições explicitamente. Adotar relação entre conta de origem e destino, incluindo cartão/passivo, e separar operação de parcelas e do orçamento mensal. Modelagem de cartões e reserva é trabalho de T03; transpor PHP/Eloquent para Next teria custo alto e sem benefício demonstrado. [Árvore](https://github.com/firefly-iii/firefly-iii/tree/18542db456d7324d2572e9e8d6f5974f463d1960) · [app/Services/Internal/Update/RecurrenceUpdateService.php](https://github.com/firefly-iii/firefly-iii/blob/18542db456d7324d2572e9e8d6f5974f463d1960/app/Services/Internal/Update/RecurrenceUpdateService.php) · [app/Models/TransactionJournal.php](https://github.com/firefly-iii/firefly-iii/blob/18542db456d7324d2572e9e8d6f5974f463d1960/app/Models/TransactionJournal.php)

## alan2207/bulletproof-react

Branch `master`, commit `9506629ed003a561c6627735480cce4994244bb4`, licença MIT.

Na feature discussions, contrato Zod, mutation/hook e componente são arquivos distintos. Compatível com a concentração atual em FinanceApp. Aplicar em uma feature por vez e testar pelo fluxo público. Custo baixo a médio. Duplicar validações cliente/servidor ou impor React Query a todos os fluxos aumentaria manutenção. [Árvore](https://github.com/alan2207/bulletproof-react/tree/9506629ed003a561c6627735480cce4994244bb4) · [apps/nextjs-app/src/features/discussions/api/create-discussion.ts](https://github.com/alan2207/bulletproof-react/blob/9506629ed003a561c6627735480cce4994244bb4/apps/nextjs-app/src/features/discussions/api/create-discussion.ts) · [apps/nextjs-app/src/features/discussions/components/create-discussion.tsx](https://github.com/alan2207/bulletproof-react/blob/9506629ed003a561c6627735480cce4994244bb4/apps/nextjs-app/src/features/discussions/components/create-discussion.tsx)

## better-auth/better-auth

Branch `main`, commit `f6947bd971ba6628e49bec8e54afa7a5bf87761c`, licença MIT.

Implementação TOTP separa opções, segredo e endpoints. Diretórios de SSO distinguem OIDC de SAML e passkeys têm pacote próprio. O LAS já usa o adaptador Next e apenas e-mail/senha na configuração. Priorizar recuperação e sessões com testes e provedor autorizado. MFA após ensaio de recuperação. Adiar SSO corporativo sem IdP/cliente contratante. Custo moderado para ciclo de identidade, alto para federação e suporte. Conferir versão local e migrações por recurso. [Árvore](https://github.com/better-auth/better-auth/tree/f6947bd971ba6628e49bec8e54afa7a5bf87761c) · [packages/better-auth/src/plugins/two-factor/totp/index.ts](https://github.com/better-auth/better-auth/blob/f6947bd971ba6628e49bec8e54afa7a5bf87761c/packages/better-auth/src/plugins/two-factor/totp/index.ts) · [packages/sso/src/index.ts](https://github.com/better-auth/better-auth/blob/f6947bd971ba6628e49bec8e54afa7a5bf87761c/packages/sso/src/index.ts)

## paperless-ngx/paperless-ngx

Branch `dev`, commit `fc2c32d2b2654318d52a0262d2cb6f3a7e56f7c3`, licença GPL-3.0.

O pipeline de consumo encadeia etapas de tarefa e usa testes de parser/consumer. No LAS o subprocesso com limites já isola o OCR do processo principal. Adotar taxonomia de falhas recuperáveis, medição e cancelamento. Fila distribuída apenas se houver saturação mensurada. Migrar para Python ou guardar documentos originais criaria custo e retenção desnecessários. [Árvore](https://github.com/paperless-ngx/paperless-ngx/tree/fc2c32d2b2654318d52a0262d2cb6f3a7e56f7c3) · [src/documents/tasks.py](https://github.com/paperless-ngx/paperless-ngx/blob/fc2c32d2b2654318d52a0262d2cb6f3a7e56f7c3/src/documents/tasks.py) · [src/documents/tests/test_consumer.py](https://github.com/paperless-ngx/paperless-ngx/blob/fc2c32d2b2654318d52a0262d2cb6f3a7e56f7c3/src/documents/tests/test_consumer.py)

## vercel/chatbot

Branch `main`, commit `a8989b522fa3672a2ae52f053105e40993b36ca1`, licença Apache-2.0 segundo o LICENSE (metadados GitHub sem identificação SPDX).

Há seleção de modelo por provedor/ambiente de teste e rota de chat com streaming, tratamento de fluxo e histórico. Para o LAS, adotar transporte injetável e política central de contexto com fallback; os testes já injetam transporte. Adiar persistência permanente e streaming até que privacidade e demanda justifiquem seu custo. Desacoplar métricas e geração tem custo médio. [Árvore](https://github.com/vercel/chatbot/tree/a8989b522fa3672a2ae52f053105e40993b36ca1) · [lib/ai/providers.ts](https://github.com/vercel/chatbot/blob/a8989b522fa3672a2ae52f053105e40993b36ca1/lib/ai/providers.ts) · [app/(chat)/api/chat/route.ts](https://github.com/vercel/chatbot/blob/a8989b522fa3672a2ae52f053105e40993b36ca1/app/%28chat%29/api/chat/route.ts) · [LICENSE](https://github.com/vercel/chatbot/blob/a8989b522fa3672a2ae52f053105e40993b36ca1/LICENSE)

## firefly-iii/data-importer

Branch `main`, commit `188776780760a0bb2e248679ff0b9bc9ed6c2611`, licença AGPL-3.0.

Controller específico verifica duplicidade por identificador e o conversor do fornecedor traduz registros antes de importar. Adotar identidade externa com escopo de conta/fonte e estágio de conflito revisável; converter para contrato interno reduz dependência do fornecedor. Custo médio e risco de falsos positivos em compras idênticas. Manter confirmação local em vez de importar heurísticas de fusão. [Árvore](https://github.com/firefly-iii/data-importer/tree/188776780760a0bb2e248679ff0b9bc9ed6c2611) · [app/Http/Controllers/Import/DuplicateCheckController.php](https://github.com/firefly-iii/data-importer/blob/188776780760a0bb2e248679ff0b9bc9ed6c2611/app/Http/Controllers/Import/DuplicateCheckController.php) · [app/Services/Akahu/Conversion/TransactionConverter.php](https://github.com/firefly-iii/data-importer/blob/188776780760a0bb2e248679ff0b9bc9ed6c2611/app/Services/Akahu/Conversion/TransactionConverter.php)

## Tecnologias complementares

O teste de regras do Actual conserva um campo que o usuário esvaziou explicitamente; seu onboarding tem testes de importação de um orçamento existente. No LAS, a decisão equivalente é preservar a correção humana após nova leitura. O Firefly diferencia saldo inicial e transferência em `TransactionType` e associa o limite de orçamento à moeda. São referências concretas para o saldo inicial datado e para o contrato BRL da T03. [Regras no Actual](https://github.com/actualbudget/actual/blob/9ab36c243329d60b66716e211c053e6ff212613f/packages/desktop-client/src/components/transactions/applyRulesToTransaction.test.ts) · [Onboarding](https://github.com/actualbudget/actual/blob/9ab36c243329d60b66716e211c053e6ff212613f/packages/desktop-client/e2e/onboarding.test.ts) · [Tipos de transação](https://github.com/firefly-iii/firefly-iii/blob/18542db456d7324d2572e9e8d6f5974f463d1960/app/Models/TransactionType.php) · [Limite de orçamento](https://github.com/firefly-iii/firefly-iii/blob/18542db456d7324d2572e9e8d6f5974f463d1960/app/Models/BudgetLimit.php)

| Tecnologia | Decisão | Justificativa e custo de adoção |
|---|---|---|
| shadcn/ui | Manter o recurso atual | Há primitives em components/ui e dependências do ecossistema. Reusar componentes acessíveis antes de ampliar superfície. |
| TanStack Query | Adiar | useFinance controla revisão, geração e replay. Cache extra de snapshots privados exige invalidação e isolamento explícitos. |
| Playwright | Adotar | playwright-core já está no lock. Promover jornadas críticas em contexto novo e fixtures sintéticas, incluindo mobile. |
| fast-check | Realizar prova de conceito futura | Provar propriedades de soma, estornos e idempotência em T03 e comparar falhas que fixtures atuais não detectam. |
| axe-core | Realizar prova de conceito futura | Executar localmente em três fluxos, complementar com teclado, leitor de tela e contraste. |
| k6 | Adiar | Primeiro medir OCR/PG local e definir carga representativa. Nada de teste em produção sem autorização. |
| OpenTelemetry | Realizar prova de conceito futura | Medir latência sem atributos pessoais ou prompts. Sem exportador pago por padrão. |
| pgvector | Adiar | Guias locais pequenos e busca lexical. Só comparar recuperação semântica quando houver corpus e falhas de relevância. |
| Redis | Adiar | Revisão, limites e deduplicação já usam PostgreSQL. Cache distribuído adicional só com medição. |
| Fila de processamento | Realizar prova de conceito futura | Inbox de webhook e jobs em PG com idempotência antes de introduzir broker. |
| Cache | Manter o recurso atual | Respostas autenticadas privadas/no-store. Cachear só conteúdo público imutável, invalidar resultados de cálculo por revisão. |
| Análise estática | Adotar | Manter TS e ESLint. Introduzir regra de fronteiras/checagem de segredo com falso positivo medido. |
| Segurança de dependências | Adotar | Auditar dev e runtime separados; falha crítica de ferramenta merece triagem pré-CI. Preservar lock e ações fixadas. |

Em projetos AGPL/GPL usar os padrões como referências conceituais. Uma eventual incorporação ou oferta em rede requer análise de licença e de compatibilidade com o produto. Avaliar licenças das dependências separadamente da licença do repositório.
