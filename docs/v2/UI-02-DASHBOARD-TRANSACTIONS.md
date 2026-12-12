# FinPilot · UI-02

12 de dezembro de 2026 · Desenvolvimento e validação locais

**O histórico abre diretamente em Lançamentos.** A Visão geral separa saldo, orçamento e fluxo bancário simulado. A conexão é opcional. Em **Contas**, uma conta local autenticada pode conectar e revogar a instituição fictícia. O modo demonstração funciona sem cadastro.

| Referência | Versão |
|---|---|
| Base compartilhada conferida na abertura | `origin/v2/int-02-consolidacao` · `ee157ff9a30be9d38ebafbcc243819b08468aaa6` |
| Base preservada | `v2/ui-01-design-system` · `c984e2d31ae9c83a3bf7bd252befe8090f024a82` |
| Branch local | `v2/ui-02-dashboard-transactions` |
| Código e testes | `8df3434ef1030bef3cbfa6279e66c5934449c433` |
| Relatório e capturas | Commit seguinte ao código. Consulte `git log -1 --format=%H -- docs/v2/UI-02-DASHBOARD-TRANSACTIONS.md` para obter seu SHA. |

A base da UI-01 tinha dois commits à frente da referência compartilhada e nenhum atrás. Na retomada foram mantidos os arquivos em andamento e os 20 registros visuais anteriores. Não houve integração automática de outra branch, publicação, mudança na main, deploy ou ativação de serviço pago.

## Como testar nesta máquina

- Abra a [demonstração](http://127.0.0.1:5174/?mode=demo) ou entre direto em [Lançamentos](http://127.0.0.1:5174/?mode=demo&view=transactions). A demonstração usa dados fictícios do navegador.
- Para testar o banco, abra o [login local](http://127.0.0.1:5174/login), cadastre uma pessoa fictícia com e-mail em `example.test` e senha descartável. Em **Contas**, use **Conectar instituição de teste**. Escolha dezembro de 2026 para ver a compra do dia 3. Para encerrar a conexão, volte a **Contas** e confirme **Revogar conexão**.
- O servidor de desenvolvimento usa a cópia de trabalho LAS que contém `outputs/ui01-runtime/serve.ts`. Com a sessão parada, execute `node --import tsx outputs/ui01-runtime/serve.ts` na raiz dessa cópia e aguarde **Pronto**. Esse utilitário e o ambiente Python são locais, ignorados pelo Git. Um clone isolado não inclui esse ambiente.
- O processo usa Next em 5174, serviço Python em 55522 e PostgreSQL temporário em 55523, todos em loopback. A cada inicialização é criada uma base de teste nova. Os arquivos temporários podem permanecer na pasta temporária do Windows. Use apenas dados inventados.

## Decisões de experiência

1. O painel apresenta a posição das contas, receitas, despesas e resultado. A hora da posição corresponde à atualização mais antiga entre as contas incluídas. O seletor de mês atua sobre movimentos. Um saldo atual não é reconstruído para meses passados. Falta de informação, falha de consulta e zero confirmado têm estados distintos.
2. **Meus registros** reutiliza o motor para registros manuais e importações confirmadas. **Banco simulado** mostra entradas, saídas e fluxo líquido. Quando só há banco, a visão bancária aparece por padrão. Havendo registros realizados, o orçamento abre primeiro. O saldo fica separado em ambas. A memória de cálculo mostra caixa, projeções e limites de interpretação.
3. O diagnóstico usa os números disponíveis, indica empates e evita calcular percentuais sem base válida. O gráfico Recharts alterna acumulado diário e seis meses com lacunas. Há uma tabela acessível. A distribuição exibe percentuais e liga cada categoria ao histórico. Estornos que tornam a participação enganosa deixam apenas valores líquidos.
4. Os lançamentos recentes, contas, metas ativas, contagem das arquivadas, compromissos e guias ocupam a sequência do painel. Os compromissos são os lançamentos previstos do mês selecionado. Metas e planejamento continuam vinculados aos registros do usuário.
5. A página **Lançamentos** oferece pesquisa sem distinção de acento, ordenação por data e valor, tipo, categoria, situação, origem e conta conforme as opções existentes. O botão da linha abre detalhes. Registros bancários são somente leitura e preservam a categoria original. O extrato confirmado mantém a origem e o desfazimento por lote. A edição e a exclusão com confirmação seguem as operações existentes.
6. **Novo lançamento** é a ação principal do painel. A ação secundária no histórico usa o mesmo diálogo. A classificação fica em **Mais opções**. O histórico permanece montado durante o uso das abas, preservando filtros e rascunho da importação. Ao sair da página, conclua antes a revisão de arquivos.
7. **Importar** abre sob demanda, com detecção de formato numérico, UTF-8 por padrão e escolha explícita de Windows-1252. As opções avançadas e o histórico de lotes começam recolhidos. Revisão, validação, deduplicação, confirmação, PDF e OCR local foram preservados. A classificação externa permanece indisponível.
8. O menu reúne Finanças, Planejamento e Inteligência. A barra inferior reserva seis destinos para tablets de 741 a 960 px. Em celulares, Metas permanece no menu. Abaixo de 370 px, Aprender também fica no menu para manter os demais rótulos legíveis. Configurações, Central de privacidade e Segurança permanecem acessíveis conforme a sessão.
9. **Aprender** conserva guias, simulador e comparação educativa. **Assistente** tem destino e conversa próprios, sem as abas educativas. A análise contextual dos registros fica recolhida na Visão geral. Não foi criada uma segunda conversa nem persistência adicional.

## Evidências visuais

Amostras reais de Playwright em navegador local com dados sintéticos. Os PNGs são cópias das capturas. O tema claro foi usado para os pares de comparação. Antes e depois adicionais foram preservados quando disponíveis.

| Janela | Painel UI-01 | Painel UI-02 | Lançamentos UI-01 | Lançamentos UI-02 |
|---|---|---|---|---|
| 1920 × 1080 | [Antes](evidencias/ui-02/antes-overview-1920.png) | [Claro](evidencias/ui-02/depois-overview-1920.png) · [Escuro](evidencias/ui-02/depois-overview-dark-1920.png) | [Antes](evidencias/ui-02/antes-ledger-1920.png) | [Claro](evidencias/ui-02/depois-ledger-1920.png) · [Escuro](evidencias/ui-02/depois-ledger-dark-1920.png) |
| 1440 × 900 | [Antes](evidencias/ui-02/antes-overview-1440.png) | [Claro](evidencias/ui-02/depois-overview-1440.png) · [Escuro](evidencias/ui-02/depois-overview-dark-1440.png) | [Antes](evidencias/ui-02/antes-ledger-1440.png) | [Claro](evidencias/ui-02/depois-ledger-1440.png) · [Escuro](evidencias/ui-02/depois-ledger-dark-1440.png) |
| 1366 × 768 | [Antes](evidencias/ui-02/antes-overview-1366.png) | [Claro](evidencias/ui-02/depois-overview-1366.png) · [Escuro](evidencias/ui-02/depois-overview-dark-1366.png) | [Antes](evidencias/ui-02/antes-ledger-1366.png) | [Claro](evidencias/ui-02/depois-ledger-1366.png) · [Escuro](evidencias/ui-02/depois-ledger-dark-1366.png) |
| 768 × 1024 | [Antes](evidencias/ui-02/antes-overview-768.png) | [Claro](evidencias/ui-02/depois-overview-768.png) · [Escuro](evidencias/ui-02/depois-overview-dark-768.png) | [Antes](evidencias/ui-02/antes-ledger-768.png) | [Claro](evidencias/ui-02/depois-ledger-768.png) · [Escuro](evidencias/ui-02/depois-ledger-dark-768.png) |
| 390 × 844 | [Antes](evidencias/ui-02/antes-overview-390.png) | [Claro](evidencias/ui-02/depois-overview-390.png) · [Escuro](evidencias/ui-02/depois-overview-dark-390.png) | [Antes](evidencias/ui-02/antes-ledger-390.png) | [Claro](evidencias/ui-02/depois-ledger-390.png) · [Escuro](evidencias/ui-02/depois-ledger-dark-390.png) |
| 320 × 700 | [Antes](evidencias/ui-02/antes-overview-320.png) | [Claro](evidencias/ui-02/depois-overview-320.png) · [Escuro](evidencias/ui-02/depois-overview-dark-320.png) | [Antes](evidencias/ui-02/antes-ledger-320.png) | [Claro](evidencias/ui-02/depois-ledger-320.png) · [Escuro](evidencias/ui-02/depois-ledger-dark-320.png) |

| Fluxo | Desktop | Celular |
|---|---|---|
| Antes, painel escuro | [1440 px](evidencias/ui-02/antes-dark-1440.png) | [390 px](evidencias/ui-02/antes-dark-390.png) |
| Antes, painel sem dados | [1440 px](evidencias/ui-02/antes-empty-1440.png) | [390 px](evidencias/ui-02/antes-empty-390.png) |
| Antes, pesquisa | [1440 px](evidencias/ui-02/antes-filter-1440.png) | [390 px](evidencias/ui-02/antes-filter-390.png) |
| Antes, lançamento manual | [1440 px](evidencias/ui-02/antes-manual-1440.png) | [390 px](evidencias/ui-02/antes-manual-390.png) |
| Formulário compartilhado | [1440 px](evidencias/ui-02/depois-manual-1440.png) | [390 px](evidencias/ui-02/depois-manual-390.png) |
| Detalhes de um lançamento | [1440 px](evidencias/ui-02/depois-detail-1440.png) | [390 px](evidencias/ui-02/depois-detail-390.png) |
| Busca por mercado | [1440 px](evidencias/ui-02/depois-search-1440.png) | [390 px](evidencias/ui-02/depois-search-390.png) |
| Filtros adicionais | [1440 px](evidencias/ui-02/depois-filter-1440.png) | [390 px](evidencias/ui-02/depois-filter-390.png) |
| Pesquisa sem correspondência | [1440 px](evidencias/ui-02/depois-empty-1440.png) | [390 px](evidencias/ui-02/depois-empty-390.png) |
| Mês sem registros | [1440 px](evidencias/ui-02/depois-sem-registros-1440.png) | [390 px](evidencias/ui-02/depois-sem-registros-390.png) |
| Importação opcional | [1440 px](evidencias/ui-02/depois-import-1440.png) | [390 px](evidencias/ui-02/depois-import-390.png) |
| Histórico com origens distintas | [1440 px](evidencias/ui-02/depois-banco-historico-1440.png) | [390 px](evidencias/ui-02/depois-banco-historico-390.png) |

- [Visão geral completa](evidencias/ui-02/depois-completa-1440.png) · [Memória de cálculo](evidencias/ui-02/depois-calculo-1440.png) · [Conta nova sem dados](evidencias/ui-02/depois-vazia-1440.png)
- [Banco simulado](evidencias/ui-02/depois-banco-1440.png) · [Orçamento manual com saldo simulado](evidencias/ui-02/depois-registros-390.png) · [Detalhe bancário protegido](evidencias/ui-02/depois-banco-detalhe-1440.png)
- [Diálogo em 320 px](evidencias/ui-02/depois-manual-dark-320.png) · [Detalhes em tema escuro](evidencias/ui-02/depois-detail-dark-390.png) · [Menu móvel](evidencias/ui-02/depois-menu-390.png) · [Revisão de CSV](evidencias/ui-02/depois-revisao-1440.png)
- [Aprender](evidencias/ui-02/depois-aprender-1440.png) · [Assistente sem sessão](evidencias/ui-02/depois-assistente-1440.png) · [Conversa local autenticada](evidencias/ui-02/desktop-chat.png)

A UI-01 não tinha um diálogo de detalhes equivalente. A captura de pesquisa anterior mostra a posição do campo abaixo da importação. Os estados vazios anteriores eram do painel. Na UI-02 há exemplos separados de conta vazia, mês vazio e pesquisa sem resultado.

## Validação realizada

| Execução | Resultado observado |
|---|---|
| `npm.cmd run validate` | Lint, TypeScript, 214 testes unitários, 19 testes de integração com PostgreSQL temporário e build Webpack aprovados. Sem testes ignorados. |
| `npm.cmd run validate:quick` e `npm.cmd run build` | Após ajustar o tratamento de empates e de meses com movimentos apenas de caixa, lint, tipos, **215 unitários** e compilação aprovados. O novo teste cobre transferências e itens sem classificação. |
| `node tests/ui/dashboard.mjs` | 12 combinações de janela e tema. Primeiro registro visível, sem rolagem horizontal da página ou do formulário. Pesquisa, categoria, limpeza, detalhes e importação verificados. |
| `node tests/ui/workspace.mjs` | Navegação, seis larguras, persistência do tema, mês, foco, ajuda, registro manual e separação entre Aprender e Assistente passaram. |
| `node tests/ui/manual-history.mjs` | Alternância do gráfico, filtros, orçamento, dívidas, CSV, rascunho, confirmação, bloqueio de duplicata, reversão, restauração, receita, reclassificação, exportação, simulador e comparação passaram. O valor de Moradia foi atualizado para R$ 2.000,00 após a reclassificação, mantendo o total de R$ 2.709,90. |
| `node tests/ui/synthetic-history.mjs` | Duas atualizações sem duplicação. Saldo de R$ 100,25, saída bancária de R$ 25,30 e despesa manual de R$ 12,00 em visões distintas. Edição, cancelamento, exclusão, falha 503 simulada, divergência de geração simulada, nova tentativa e revogação passaram. |
| `node scripts/verify-final-browser.mjs outputs/ui02/documentos --loopback` | Desktop e celular. OCR de JPEG e PDF digitalizado, PDF textual e duas confirmações por dispositivo, total de R$ 202,34. Duas perguntas locais em cada dispositivo sem mudança do estado financeiro e novo login aprovados. |
| `node scripts/verify-tour-browser.mjs --production --ui02` | Cinco cenários aprovados no build local. Demonstração, sessão autenticada, desktop, celular, armazenamento indisponível em 320 × 568, tutorial de PDF e ausência de mutações pelo tour. |
| `npm.cmd run test:bank-privacy` | Cinco testes aprovados com `LAS_TEST_BROWSER=true` e Python do ambiente isolado. Incluem dois titulares, isolamento, revogação, exportação, indisponibilidade, webhook, repetição, exclusão e recuperação. |
| Verificações direcionadas no navegador | Confirmação explícita de renda zero, previstos, abertura e cancelamento de efetivação, empate de categorias, ausência de dados e visão completa. |

O problema de cadastro da UI-01 **não foi reproduzido**. Nas três tentativas isoladas, o cadastro respondeu HTTP 200 em 521, 160 e 94 ms. O espaço ficou disponível em 2.322, 823 e 816 ms após o envio. A primeira abertura do formulário levou cerca de 8,7 s. A causa do timeout anterior permanece desconhecida.

A revisão visual independente encontrou corte interno no diálogo após foco, sobreposição na ordenação, excesso de largura em um destino móvel e quebra no eixo vertical. A grade, os espaçamentos e a largura do eixo foram corrigidos. O teste passou a incluir a rolagem interna do diálogo. Um filtro limpo que reaparecia ao retornar da importação também foi corrigido.

O bloqueador de rede da compilação impediu uma tentativa do Next de consultar `registry.npmjs.org`. A compilação terminou sem depender da consulta. Os registros de rede do servidor sintético e da suíte bancária terminaram vazios. Nenhum dado bancário foi incluído nos comandos financeiros, no armazenamento da demonstração ou nas solicitações de IA. Não houve chamadas autorizadas a bancos ou provedores externos.

## Limites e alinhamento

- A leitura usa o contrato atual de `GET /api/banking`, apenas quando o servidor indica o perfil sintético e existe uma sessão válida. A resposta precisa coincidir com a geração do espaço financeiro. A leitura ignora conexões em revogação ou expiradas, restringe movimentos a contas `BANK`, moeda `BRL` e estado `POSTED`, e rejeita identificadores ambíguos e valores inseguros. Uma resposta parcial não vira um saldo total.
- A revisão de segurança apontou a troca de sessão entre abas. A interface confere a geração antes de exibir o retrato. Os testes exercitam uma resposta divergente e a suíte integrada verifica o isolamento entre titulares. Não foi feita uma troca simultânea de duas sessões reais no mesmo navegador.
- A rota existente registra a obrigação de privacidade bancária no espaço ao consultar o serviço configurado, inclusive sem conexão. Alinhar com o backend um indicador de conexão já existente ou uma consulta sem essa escrita antes de expandir a leitura automática. O contrato e a política não foram alterados.
- A instituição fictícia oferece uma compra em 03/12/2026. A interface relê o retrato ao entrar no fluxo, voltar à janela, tentar novamente ou ao expirar a conexão. Não há novo sincronizador em segundo plano. Atualizar a lista consulta os dados disponíveis.
- Antes de somar origens, definir identidade estável da transação, vínculo com registros manuais e documentos, critérios para duplicatas legítimas, transferências, faturas, estornos, correções, exclusões e cobertura temporal. O motor continua calculando o orçamento a partir dos registros confirmados. A visão bancária mostra fluxo bruto. Uma mesma compra pode aparecer em duas origens no histórico.
- Saldo inicial manual, conta de um lançamento manual, recorrência e anotação sobre dado bancário dependem de suporte específico. A interface não simula essas operações. Também não foram criados novos contratos, trilhas, AI Gateway ou permissões.
- Acessibilidade com leitor de tela, medição de tempo de uso com pessoas, bancos reais e serviços externos continuam fora da validação. A próxima decisão recomendada é alinhar a leitura e a conciliação com o responsável pelo backend. A UI-03 não foi iniciada.

## Arquivos desta entrega

Os 28 arquivos de código e testes estão listados abaixo. A documentação inclui este relatório, [progresso](PROGRESS.md), [matriz de histórias](USER-STORIES.md), [CSV](USER-STORIES.csv) e os 73 PNGs vinculados acima.

- [`app/layout.tsx`](../../app/layout.tsx)
- [`app/page.tsx`](../../app/page.tsx)
- [`app/entry.css`](../../app/entry.css)
- [`app/ledger.css`](../../app/ledger.css)
- [`app/overview.css`](../../app/overview.css)
- [`components/finance-app.tsx`](../../components/finance-app.tsx)
- [`components/finance-dialog.tsx`](../../components/finance-dialog.tsx)
- [`components/import-panel.tsx`](../../components/import-panel.tsx)
- [`components/guided-tour.tsx`](../../components/guided-tour.tsx)
- [`components/finpilot/bank-view.ts`](../../components/finpilot/bank-view.ts)
- [`components/finpilot/dashboard.tsx`](../../components/finpilot/dashboard.tsx)
- [`components/finpilot/ledger.tsx`](../../components/finpilot/ledger.tsx)
- [`components/finpilot/month-indicators.tsx`](../../components/finpilot/month-indicators.tsx)
- [`components/finpilot/overview-charts.tsx`](../../components/finpilot/overview-charts.tsx)
- [`components/finpilot/overview-data.ts`](../../components/finpilot/overview-data.ts)
- [`components/finpilot/ui.tsx`](../../components/finpilot/ui.tsx)
- [`components/finpilot/workspace.tsx`](../../components/finpilot/workspace.tsx)
- [`lib/client-store.ts`](../../lib/client-store.ts)
- [`lib/tour-steps.ts`](../../lib/tour-steps.ts)
- [`scripts/verify-final-browser.mjs`](../../scripts/verify-final-browser.mjs)
- [`scripts/verify-tour-browser.mjs`](../../scripts/verify-tour-browser.mjs)
- [`tests/banking/privacy.test.ts`](../../tests/banking/privacy.test.ts)
- [`tests/bank-view.test.ts`](../../tests/bank-view.test.ts)
- [`tests/overview-data.test.ts`](../../tests/overview-data.test.ts)
- [`tests/ui/dashboard.mjs`](../../tests/ui/dashboard.mjs)
- [`tests/ui/manual-history.mjs`](../../tests/ui/manual-history.mjs)
- [`tests/ui/synthetic-history.mjs`](../../tests/ui/synthetic-history.mjs)
- [`tests/ui/workspace.mjs`](../../tests/ui/workspace.mjs)
