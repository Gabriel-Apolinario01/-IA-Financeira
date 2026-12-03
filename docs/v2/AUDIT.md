# Auditoria da main e do histórico

Em 03/12/2026, `git fetch origin` confirmou `c7b77b967f93fb814e9cd75223595b7cdc0e0c38` como HEAD de origin/main. O checkout de trabalho anterior estava limpo em fix/pdf-layout-extratos-ocr-review (97e97af); status, diff e diff --cached sem alterações. A main **local** estava 47 commits atrás do seu upstream. O worktree separado las-t00 nasceu diretamente da main remota em v2/auditoria-geral. O primeiro fetch falhou por DNS da sandbox; nova execução autorizada atualizou as referências. Não houve stash, reset, cherry-pick ou alteração no checkout anterior.

Branches locais adicionais incluíam feat/importacao-inteligente-financeira, fix/seguranca-dependencias-ci, integracao/entrega-2026-11-21 e research/synthetic-ux-30. Remoto também anuncia codex/azure-migration, codex/complete-auth-ai, codex/corrigir-leitura-extrato-bancario e feat/onboarding-tour-guiado. Nenhuma ref retornou em `git branch -a --no-merged origin/main` antes das alterações da auditoria. Isso mede ancestralidade, não arquivos não rastreados em outros worktrees. A pesquisa sintética de outro worktree não integra a main.

## Pull requests, CI e implantação

Nenhum PR aberto apareceu na listagem pública. #1 preparou Azure. Os PRs abaixo estão fechados e integrados; a lista de issues comuns abertas continha #3, #4 e #5. A leitura dos últimos 15 commits confirmou a sequência de ajustes de PDF/colunas, datas, consentimento e seleção no #9. Não houve commit remoto posterior à base na consulta.

| PR | Assunto | Merge |
|---|---|---|
| [#2](https://github.com/Gabriel-Apolinario01/-IA-Financeira/pull/2) | Implementar login por e-mail, PostgreSQL e controles OWASP LLM 2026 | `88d5c71` · 2026-11-18 |
| [#6](https://github.com/Gabriel-Apolinario01/-IA-Financeira/pull/6) | Integrar lançamentos por foto e PDF e chat educativo à IA Financeira | `1a5f453` · 2026-11-20 |
| [#7](https://github.com/Gabriel-Apolinario01/-IA-Financeira/pull/7) | Corrigir leitura de extratos PDF com colunas Entrada, Saída e Saldo | `4736a81` · 2026-11-20 |
| [#8](https://github.com/Gabriel-Apolinario01/-IA-Financeira/pull/8) | Adicionar tour guiado e ajuda contextual para documentos | `ee78d5d` · 2026-11-22 |
| [#9](https://github.com/Gabriel-Apolinario01/-IA-Financeira/pull/9) | Melhorar leitura de PDF, extratos com Dia e revisão de OCR | `c7b77b9` · 2026-11-22 |

Em 22/11 a execução por push aprovou CI. O dispatch do mesmo SHA concluiu build, prova do ZIP Linux e deploy. O workflow presente na main só publica com disparo manual, main e input afirmativo, além de build verde. Esses registros históricos provam execução dos jobs. A T00 não verificou estado privado atual do Azure, custo, saúde funcional dos usuários nem chamadas reais de IA. [CI](https://github.com/Gabriel-Apolinario01/-IA-Financeira/actions/runs/45062367641) · [Publicação histórica](https://github.com/Gabriel-Apolinario01/-IA-Financeira/actions/runs/45062639379)

`docs/ENTREGA.md`, `VALIDATION.md`, `ENTREGA-2026-11-21.md`, ADRs e `docs/evidencias-final` são históricos de escopos e datas diferentes. Conferir o SHA de cada prova. As 197 unidades atuais não se somam às 174 do PR #6 ou às 147 da fase antecedente.

## Issue #3

[Critérios originais e estado aberto](https://github.com/Gabriel-Apolinario01/-IA-Financeira/issues/3). Encerramento depende de homologação operacional e decisão sobre os itens históricos superados.

| Critério da issue | Resultado, teste ou limitação |
|---|---|
| Publicar `feat/importacao-inteligente-financeira` no remoto, preservando histórico, **sem push na main**. | Parcial. Branch histórica local preservada. Não aparece ref remota com esse nome após fetch. Os commits já são ancestrais da main pelo PR #6. Evitar recriá-la só por nomenclatura. |
| Fazer backup de main e branch local antes de reconciliar. | Parcial. Bundles locais anteriores existem (antes-entrega-final, tarefa04, PR6). Integridade e restauração de cada backup histórico não foram ensaiadas. |
| Integrar, na branch `integracao/entrega-2026-11-21`, as melhorias de finanças/importação com o PR #2 (login/PG/OWASP). Resolver conflitos por domínio, sem descartar testes. | Implementado. PR #6 integrou domínios com PR #2; comandos, finance, imports, repository e integração de duas contas estão na main. |
| Verificar `npm ci`, lint, typecheck, testes e build; adicionar testes para regressões cruzadas e autenticação. | Implementado. Baseline desta auditoria, 197 unitários e uma integração. npm audit completo separadamente com pendências. |
| Executar testes de integração PostgreSQL real com 2 contas de teste; isolamento, sessão, logout, importação, deduplicação, dashboard e persistência. | Implementado em camadas. auth-postgres cobre sessão/isolamento e persistência; repository/imports/dashboard cobrem replay e totais. Não atribuir todos os casos a um único teste integrado. |
| Revisar workflow: PR nunca faz deploy, e push na main só publica com consentimento explícito (ou política deliberada documentada). | Implementado. Workflow exige dispatch na main, input true e build verde. Push e PR só validam. |
| Abrir PR **draft** `integracao/entrega-2026-11-21` → `main`, revisar CI antes de decidir merge. | Histórico concluído. PR #6 foi integrado e o histórico registra a revisão da entrega. Hoje está fechado e merged. |
| Validar em localhost (sem credenciais reais) login, cadastro, dashboard, extrato CSV brasileiro, classificação/edição, US10/US13 e diagnóstico. | Parcial. Jornada histórica de navegador em docs/evidencias-final e scripts/verify-final-browser.mjs, CSV e classificação em testes. US10/US13 requerem correspondência com critério acadêmico, sem aceite humano aqui. |
| Validar URL pública do Azure, `/api/health`, autenticação, DB, armazenamento e logs sanitizados. | Pendente de operação. Deploy histórico bem-sucedido não atesta saúde, permissões, logs ou banco atuais no Chile. |
| Conferir IA real somente se chave/modelo/orçamento/consentimento configurados; senão, demonstrar fallback por regras honestamente. | Parcial. Fallback e integração simulada exercitados. Teste externo depende de permissão, orçamento e credencial privada. |
| Reunir prints, commits, resultados de testes, evidências OWASP, limitações e roteiro da apresentação. | Parcial. Evidências, histórico e limitações em docs/evidencias-final, OWASP-LLM-2026.md e documentação v2. Validação de apresentação é humana. |
| Concluir pesquisa de validação usando respostas reais ou rotular testes de personas sintéticas como simulação, não entrevistas reais. | Atendido quanto à rotulagem. Cap. 7.8 e relatório UX separam simulação de teste de público. Pesquisa real permanece futura. |
| MVP de importação PDF digital e/ou comprovante fotografado com OCR **somente após P0**, com revisão antes de salvar e dados fictícios. | Implementado localmente. Extrator com OCR/PDF, revisão e confirmação, coberto por document-reader/pdf/review e integração. |
| Correção de UX/acessibilidade bloqueante. | Parcial. Tour, navegação por teclado e jornadas móveis existentes. Auditoria WCAG e teste em aparelho físico pendentes. |

## Issue #4

[Critérios originais e estado aberto](https://github.com/Gabriel-Apolinario01/-IA-Financeira/issues/4). Encerramento possível após o responsável aceitar o escopo local e registrar as pendências de câmera/Vision ou confirmá-las em ambiente autorizado.

| Critério da issue | Resultado, teste ou limitação |
|---|---|
| Em Lançamentos, upload/câmera para JPG, PNG e WebP; PDF digital com texto e PDF escaneado (OCR/visão). Aceitar comprovantes PIX, boletos, contas de água/luz, cupons, notas e faturas simples. | Parcial. document-panel e read-document.mjs aceitam os quatro formatos. Diferentes layouts, dispositivos e câmera física não foram homologados em conjunto. |
| Extrair data, vencimento, comprovante de pagamento, recebedor/estabelecimento, descrição, valor BRL em centavos, natureza, categoria, status realizado/previsto. Não confundir linha digitável, saldos, itens e total. | Parcial. document-drafts/table extraem campos conforme o texto e sinalizam ambiguidades. Abrangência de emissor, layouts e faturas não é universal. |
| Não gravar automaticamente sem revisão: exibir ficha editável, campos incertos, confirmação explícita e feedback de sucesso. Uma conta a vencer sem quitação comprovada é prevista. | Implementado. eligible, editReview e confirmedRows + testes document-selection. Sem prova de quitação a conta permanece prevista. |
| Confirmar usando o comando de transações já autenticado, preservar as naturezas do motor financeiro integrado e atualizar dashboard; evitar duplicação do documento e cliques repetidos. | Implementado nos casos cobertos. document.confirm em commands, receipt no repository, integração e document-statement. Deduplicação entre fontes heterogêneas segue na T03. |
| Extrair PDF textual sem IA externa quando possível; PDF escaneado e imagens por OCR local ou modelo vision real configurado. Diferenciar fallback e erro; PDF multi-página limitado com processamento seguro. | Implementado no corpus. document-pdf e document-reader exercitam PDF digital, misto, escaneado e limites. Dependências nativas verificadas pelo CI Linux. |
| Modo demo pode exibir fixture sintética rotulada; não simular extração real nem enviar documentos externos implicitamente. | Implementado. Demonstração usa fixture e a rota real requer sessão. Evidência de UI no roteiro verify-final-browser. |
| Consentimento específico por solicitação para enviar foto/documento ao provedor, **separado do consentimento educativo**; informar destino; sem consentimento, nenhuma chamada externa. | Implementado no transporte simulado. document-offers, document-vision, rota e integração vinculam oferta ao titular/documento/página. Cota e contrato do fornecedor são externos. |
| Autenticação Better Auth, isolamento PostgreSQL, CSRF/same origin, rate limits, timeout, magic bytes, limites de tamanho/páginas/pixels; mensagens sanitizadas, sem armazenar bruto ou base64 em logs. | Implementado tecnicamente. _shared, document-reader, rota e auth-postgres. Sem pentest, medição real de pico Azure ou confirmação de retenção em produção. |
| Provedor de visão separado do diagnóstico Groq texto; confirmar suporte real a imagem da API/modelo selecionado antes de usar, não presumir que openai/gpt-oss-20b aceita imagens. | Parcial. Há adaptador/modelo visual dedicado, controlado por flag. Compatibilidade real de provedor e privacidade exigem verificação autorizada. |
| JSON estruturado validado no servidor; dados do documento são entrada não confiável, não instrução; sem ferramentas de escrita concedidas à IA. | Implementado no contrato. Zod estrito em document-interpretation e validações de Vision. Confirmação executada pelo comando; testes específicos. |
| Cupom sintético R$ 57,80: um lançamento pelo total sem dupla contagem. | Atendido no parser com fixture sintética adicional desta T00: um rascunho, 5780 centavos, realizado. Não foi foto física. |
| Conta de luz R$ 182,34 a vencer: despesa prevista. | Atendido. document-pdf/review/reader usam R$ 182,34 com vencimento e status previsto. |
| PIX pago R$ 45,90: realizado, data e categoria revisáveis. | Atendido no parser com fixture adicional: comprovante PIX, 4590 centavos, realizado, data válida. Revisão por UI coberta separadamente. |
| R$ 1.234,56 = 123456 centavos, não confundir com linha digitável. | Atendido no parser com boleto sintético e linha digitável; 123456 centavos. tests/finance cobre parseMoney. |
| PDF digital de uma conta e PDF escaneado equivalente: extração comprovada ou indicação explícita da limitação. | Atendido para fixtures. document-pdf e pacote Linux exercitam PDF com dados de energia e OCR; o corpus não garante qualquer PDF. |
| Duplicação bloqueada, documentos inválidos e sem consentimento recusados corretamente, sessão A isolada da B. | Atendido nos caminhos cobertos. Documento inválido recusado, IA sem consentimento não recebe bytes, auth-postgres/duas contas e replay idempotente. Leitura local dispensa consentimento externo. |
| Testes unitários/integrados PostgreSQL, lint, typecheck, build, navegador desktop/mobile; pelo menos um teste vision real só com orçamento e credenciais privados, declarando mock quando aplicável. | Parcial. Baseline e check Linux, navegador histórico desktop/mobile. Vision real pendente de autorização específica, nunca exercitada na T00. |
| Conciliar branch local feat/importacao-inteligente-financeira (147 testes reportados nas Tarefas 02–05) com main bc5d582 de Groq/PostgreSQL na branch integracao/entrega-2026-11-21; ainda não enviada ao remoto na última inspeção. | Concluído historicamente. PR #6 merged, seguido pelos #7 e #9; referência temporal de branch desatualizada. |

## Issue #5

[Critérios originais e estado aberto](https://github.com/Gabriel-Apolinario01/-IA-Financeira/issues/5). Encerramento depende de evidência de dois turnos reais consentidos com o modelo autorizado e aceite do resultado.

| Critério da issue | Resultado, teste ou limitação |
|---|---|
| UI de chat na aba Aprender: mensagens de usuário/assistente, digitar, enviar, loading, erros, nova conversa, histórico limitado por sessão, responsivo, acessível. | Implementado com ressalva de acessibilidade. components/financial-chat.tsx, verify-final-browser e evidências anteriores. Revisão com tecnologia assistiva pendente. |
| Endpoint autenticado com consentimento específico e revogável por provedor, limites por usuário e globais, validação de origem, timeouts, limite de tokens/contexto, privacidade, sem gravar transações automaticamente. | Implementado. _shared, chat/route.ts, repository.consumeRate e financial-chat. Origem, cotas, consentimentos e limites; testes de isolamento e respostas. |
| Modelo Groq conversacional com respostas úteis sobre orçamento, categorias, receitas, dívidas, metas, reserva, juros, planejamento; adaptar linguagem e indicar lacunas. | Parcial. Integração Groq configurável, local quando desativada; não se mediu utilidade com modelo real ou usuários. |
| Base de conhecimento revisada e citações locais; não inventar fontes, leis, taxas ou saldos. Métricas vêm somente do motor determinístico e do estado pertencente ao usuário, com minimização e consentimento. | Implementado nos casos cobertos. education, finance e financial-chat separam fatos de prosa e resolvem referências locais. Sem garantia de correção semântica irrestrita. |
| Perguntas de acompanhamento podem usar contexto de mensagens anteriores; limite de janela e descarte adequado. Sem enviar extratos/fotos/descrições brutas sem consentimento separado. | Implementado com janela limitada e descartável. A UI envia histórico recente e respostas anteriores limitadas; mudanças de consentimento limpam estado. Não há memória longa. |
| Proteger contra prompt injection, vazamento, instruções do usuário como prompt de sistema, HTML/URLs arbitrárias e texto excessivo. Escapar renderização. | Controles testados com transporte simulado. Filtragem de prosa e URLs, origem de fatos e ausência de ferramenta de escrita. Risco residual de instrução inadequada. |
| Testar Groq com mock e um caso real sintético quando houver acesso/consentimento/orçamento; declarar resultado real vs simulado sem exageros. | Parcial. Mocks passam. Verificação real sintética não autorizada na T00. Falta evidência com origem no fornecedor e contexto entre os turnos. |
| Testes lint/typecheck/build, integração PostgreSQL 2 contas, UI desktop e celular; não quebrar diagnóstico, login ou Lançamentos. | Atendido nos testes técnicos e evidência prévia de navegador. Fluxos locais e persistência isolados. Homologação atual no Chile não executada. |
