# UI-01 · FinPilot

12/12/2026 · Fundação visual e navegação do espaço financeiro

| Referência | Valor |
|---|---|
| Branch local | `v2/ui-01-design-system` |
| Base conferida após fetch | `origin/v2/int-02-consolidacao` · `ee157ff9a30be9d38ebafbcc243819b08468aaa6` |
| Trabalho anterior | `e0c59a17fceaa8bb6c01565153370307f2ef2f50` · nenhum commit divergente e nove adicionais na consolidação |
| Código e testes | `f1585d076b236f6be8a71a2e8d79fe69b4a08cf2` |

As duas cópias estavam limpas. A branch nasceu da consolidação, sem upstream. A comparação com a versão anterior mostrou que o fluxo bancário, a autenticação e os controles de privacidade já estavam integrados. O UI-01 reutiliza esses recursos. A entrega é local e não altera a main.

## Comparação visual

Chrome, dados sintéticos e uma sessão nova de demonstração. A base foi capturada em um build local antes das edições. O depois usa o servidor de desenvolvimento. As imagens de cada par têm o mesmo tamanho de janela.

| Janela | Base integrada | UI-01 |
|---|---|---|
| 1920 × 1080 | [Antes](evidencias/ui-01/antes-1920.png) | [Depois](evidencias/ui-01/depois-1920.png) |
| 1440 × 900 | [Antes](evidencias/ui-01/antes-1440.png) | [Depois](evidencias/ui-01/depois-1440.png) |
| 1366 × 768 | [Antes](evidencias/ui-01/antes-1366.png) | [Depois](evidencias/ui-01/depois-1366.png) |
| 768 × 1024 | [Antes](evidencias/ui-01/antes-768.png) | [Depois](evidencias/ui-01/depois-768.png) |
| 390 × 844 | [Antes](evidencias/ui-01/antes-390.png) | [Depois](evidencias/ui-01/depois-390.png) |

Em 1440 × 900, os indicadores passaram de cerca de 390 para 181 px a partir do topo. No celular, as quatro métricas e o botão de lançamento cabem na primeira tela. A ajuda continua disponível pelo ícone de interrogação.

| Outros estados | O que conferir |
|---|---|
| [Tema escuro e menu recolhido](evidencias/ui-01/escuro-1440.png) | Contraste, ícones e valores |
| [Menu móvel](evidencias/ui-01/menu-390.png) | Destinos complementares e edição do perfil |
| [Mês sem receita confirmada](evidencias/ui-01/parcial-390.png) | Indicador Sem dados e mensagem de resultado parcial |
| [Contas e movimentação fictícia](evidencias/ui-01/conexao-1440.png) | Painel autenticado com leitura em centavos e opção de revogar |
| [Painel em Lançamentos no celular](evidencias/ui-01/painel-390.png) | Recorte da região bancária no teste de integração em Edge |

## Decisões e arquivos

- `app/finpilot.css` define cores de superfície, texto, foco, erro e seleção, tipografia local, espaçamentos e raios. A paleta usa verde profundo sobre fundo neutro. O modo do sistema acompanha a preferência do dispositivo. A escolha manual e o recolhimento do menu usam duas preferências locais, sem dados financeiros.
- `components/finpilot/workspace.tsx` concentra os destinos, o cabeçalho de 64 px, a barra lateral de 240 px e sua versão de 76 px. Até 960 px, a barra inferior expõe quatro destinos e um diálogo nativo oferece o menu completo. Em telas pequenas o mês abreviado mantém a descrição por extenso.
- `components/finpilot/ui.tsx` fornece Brand, Feedback e Indicator. `components/finpilot/month-indicators.tsx` apresenta os cálculos existentes de `monthMetrics`. O resultado reconhecido, as despesas previstas, o total em metas e o saldo da instituição permanecem separados. A memória de cálculo é expansível.
- `components/finance-app.tsx` monta as telas existentes, o seletor de mês e os acessos de Contas, Assistente e Configurações. O painel BankAccounts continua disponível em Lançamentos. O atalho Contas usa `view=accounts` no cliente. A demonstração anônima orienta a entrar. Na conta autenticada, a API existente continua controlando o acesso. A Central de privacidade fica em Configurações e o link Segurança respeita a condição de acesso anterior.
- `app/layout.tsx`, `public/favicon.svg`, `components/login-page.tsx` e `components/finance-dialog.tsx` aplicam a marca à página, entrada e formulários. A lógica de autenticação está intacta.
- `components/guided-tour.tsx` oferece o tour sob demanda. `next.config.mjs` desativa o indicador de desenvolvimento do Next que interceptava o primeiro botão móvel. Os erros do Next continuam visíveis.
- `tests/ui/workspace.mjs` e `scripts/verify-tour-browser.mjs` verificam a navegação e o tour em navegador real. [Matriz](USER-STORIES.csv), [contagens](USER-STORIES.md) e [progresso](PROGRESS.md) registram o incremento. Os IDs e as etapas do roadmap continuam os mesmos.

## Evidência local

| Execução | Resultado observado |
|---|---|
| `npm.cmd run validate` | Lint, TypeScript, 203 testes unitários, 19 de integração com PostgreSQL temporário e build Webpack aprovados |
| `npm.cmd run validate:quick` | Nova passagem limpa de lint, tipos e 203 unitários após a correção do atributo de acessibilidade do mês |
| `node tests/ui/workspace.mjs` | Chrome, cinco capturas de referência e sete destinos também em 320 px. Sem estouro horizontal do documento nas telas verificadas, erros de console ou origens externas. Inclui salvar despesa, trocar mês, alternar tema, recarregar, dispensar erro e navegar com a gaveta |
| `node scripts/verify-tour-browser.mjs --production` | Build servido em loopback. Cinco cenários aprovados, com demonstração, conta sintética, desktop, celular, armazenamento do tour indisponível e revisão local de PDF fictício |
| `npm.cmd run test:bank-privacy` | Cinco testes aprovados com `LAS_TEST_BROWSER=true` e `BANK_TEST_PYTHON` apontando para o Python isolado. Next, serviço Python, Edge e PostgreSQL local. Dois titulares, isolamento, exportação, revogação, indisponibilidade, repetição e exclusão. Registro do bloqueador de rede vazio |
| Exercício pela interface | Cadastro de teste, conexão, duas atualizações da lista e recarga. Uma instituição, saldo de R$ 100,25 e uma compra de R$ 25,30. Revogação removeu o vínculo. Configurações e Segurança abriram em 1440 e 390 px. A exclusão continuou desabilitada sem confirmação |

Na revisão visual independente, o selo móvel foi movido para o fluxo do título e o mês foi abreviado. A revisão de código identificou a necessidade de preservar o fechamento do alerta e os destaques do tour na gaveta fechada. O teste cobre as 12 etapas móveis. A inspeção das cores corrigiu links, formulários, cenários de economia e textos de tabelas no tema escuro. Um ensaio de cadastro pelo formulário excedeu o tempo de espera. A repetição com observação do status HTTP retornou 200 e concluiu o fluxo. A causa da primeira tentativa não foi determinada.

## Reproduzir nesta máquina

O servidor preparado para esta sessão usa uma base local descartável. Na cópia de desenvolvimento com os auxiliares locais, consulte `outputs/ui01-runtime/LEIA-ME.md`. Se o servidor estiver parado, na raiz da cópia execute `node --import tsx outputs/ui01-runtime/serve.ts` e aguarde a indicação de prontidão. Os auxiliares, módulos Python e dados temporários ficam fora do Git. Um clone novo precisa preparar o ambiente sintético. Para repetir os testes bancários versionados, use o perfil do [INT-02](INT-02-CONSOLIDATION.md).

1. Abra [a demonstração](http://127.0.0.1:5174/?mode=demo). Escolha **Contas** e **Entrar para conectar**.
2. No [cadastro local](http://127.0.0.1:5174/login), use nome inventado, e-mail no domínio `example.test` e senha descartável de pelo menos 12 caracteres.
3. Abra **Contas** e verifique a indicação de instituição fictícia. Selecione **Conectar instituição de teste**. Confira o saldo e abra **Movimentações**. A ação **Revogar conexão** exige confirmação.

## Limites e sequência

O UI-01 termina na fundação visual. A visão geral ainda usa o motor e os lançamentos originais. O saldo sintético é consultado no painel de Contas. A consolidação entre origens, a tabela antes da importação, filtros bancários e categorização ficam para discussão no UI-02 e UI-03. Atualizar a lista consulta o estado disponível, sem demonstrar uma sincronização real com um banco.

As páginas públicas e de identidade ainda têm o desenho anterior em parte. O serviço mantém nomes técnicos e a instituição de teste com o identificador LAS. O tema cobre o espaço financeiro. Faltam validação com pessoas, leitor de tela e avaliação completa de acessibilidade. Não houve alteração de contrato, banco, MFA ou consentimento. Nenhum provedor externo foi ativado. Custos e condições de produção continuam sem avaliação neste incremento.

Após aprovação da direção visual, seguir para **UI-02 · Dashboard e Lançamentos**, alinhando com o responsável pelo backend a origem dos totais antes de combiná-los.
