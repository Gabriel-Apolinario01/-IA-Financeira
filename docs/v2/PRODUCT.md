# FinPilot · evolução do produto

Somente dados sintéticos em loopback. Para retomar, confira `git status -sb`, a ponta da última branch e a próxima ação abaixo. Cada seção informa o SHA da anterior. A lista de commits pode ser recuperada com `git log --oneline 736588b..HEAD`.

## UI-03 · codex/ui-03-contas

Base e último commit anterior em `736588bb125ebbf690b0acccfbb70882d2b0485e`. O checkpoint desta etapa é a ponta de `codex/ui-03-contas`.

A base limpa corresponde à main confirmada pelo conector GitHub. A consulta Git direta falhou por DNS. A nova tela separa a autorização simulada, a posição por conta e moeda, as movimentações e as permissões. O GET de Contas continua restrito às leituras existentes, com validação da geração. Atualizar lista relê a posição. O servidor pode omitir a validade de um item vencido, caso em que a tela informa ausência de dados vigentes. Sem sincronização real, conciliação ou mudança no backend.

O perfil rápido passou em 215 unitários. Lint e TypeScript apontaram o callback de carregamento, corrigido com aplicação assíncrona da resposta. Revalidação direta com ESLint e typecheck. Chrome, teste product.mjs 03 em 1366 e 390 px, autorização, recarga, leitura, expiração e geração inválida injetadas no navegador, cancelamento e revogação. As capturas “antes” das próximas etapas são da interface original. [Contas anterior](evidencias/ui-01/conexao-1440.png).

Arquivos de implementação e teste — app/finpilot.css, app/layout.tsx, components/bank-accounts.tsx, components/finance-app.tsx, tests/ui/synthetic-history.mjs, app/product.css, tests/ui/product.mjs. Matriz e evidências em `docs/v2`.

[03-contas-390](evidencias/produto/03-contas-390.png) · [03-contas-vazio](evidencias/produto/03-contas-vazio.png) · [03-contas](evidencias/produto/03-contas.png) · [antes-aprender](evidencias/produto/antes-aprender.png) · [antes-assistente](evidencias/produto/antes-assistente.png) · [antes-configuracoes](evidencias/produto/antes-configuracoes.png) · [antes-economizar](evidencias/produto/antes-economizar.png) · [antes-inicio](evidencias/produto/antes-inicio.png) · [antes-metas](evidencias/produto/antes-metas.png)

Próxima ação — UI-04, entrada pública e primeiros passos.

## UI-04 · codex/ui-04-entrada

Base e último commit anterior em `9feb57327cf7abfc9eb5964f240b73396d4f9476`. O checkpoint desta etapa é a ponta de `codex/ui-04-entrada`.

Entrada com exemplo ilustrativo separado dos dados da conta. Demonstração sem cadastro, identidade unificada de acesso e perfil inicial opcional com estimativas recolhidas. Login e desafio MFA mantêm as ações e validações anteriores. Recuperação e verificação dependem do serviço de e-mail, desabilitado localmente. Nenhum saldo inicial inventado.

ESLint e typecheck locais. Chrome com product.mjs 04, entrada pela demonstração, erro de confirmação de senha, cadastro pela tela, objetivo e estimativas, saída, novo login e conferência do perfil. Login escuro em 320 px. MFA e entrega de e-mails não exercitados pelo navegador.

Arquivos de implementação e teste — app/finpilot.css, app/layout.tsx, app/login/conta/[action]/page.tsx, app/product.css, components/finance-app.tsx, components/finance-dialog.tsx, components/login-page.tsx, tests/ui/product.mjs, app/auth.css, app/landing.css, components/finpilot/landing.tsx. Matriz e evidências em `docs/v2`.

[04-inicio](evidencias/produto/04-inicio.png) · [04-login-320](evidencias/produto/04-login-320.png) · [04-perfil](evidencias/produto/04-perfil.png)

Próxima ação — UI-05, planejamento por registros.

## UI-05 · codex/ui-05-planejamento

Base e último commit anterior em `66b7400f3348fd43be7875991383a0907356164f`. O checkpoint desta etapa é a ponta de `codex/ui-05-planejamento`.

Economizar usa o motor existente e a base de gastos do orçamento. As projeções de 12 meses pressupõem repetição. Metas separa posição, prazo e movimentações, com indicação de valores arquivados. Orçamento e Dívidas seguem junto ao histórico e têm atalhos em Economizar. O saldo devedor é independente do mês. Não há conciliação, calendário novo ou transferência de banco.

ESLint direcionado. O typecheck detectou uma referência de data ainda usada em Aprender, restabelecida antes da validação. Chrome com product.mjs 05 em demonstração, alteração por teclado, salvar e remover cenário, acessar orçamento e dívidas, criar meta, registrar aporte, conferir histórico e recarga, arquivar e reativar.

Arquivos de implementação e teste — app/layout.tsx, app/product.css, components/finance-app.tsx, tests/ui/product.mjs, app/goals.css, app/savings.css, components/finpilot/goals.tsx, components/finpilot/plan.tsx, components/finpilot/savings.tsx. Matriz e evidências em `docs/v2`.

[05-economizar](evidencias/produto/05-economizar.png) · [05-meta-390](evidencias/produto/05-meta-390.png) · [05-metas](evidencias/produto/05-metas.png)

Próxima ação — UI-06, assistente e transparência do contexto.

## UI-06 · codex/ui-06-assistente

Base e último commit anterior em `18adf2b495c8c0ca61e67eb3be32ee3b8b07c942`. O checkpoint desta etapa é a ponta de `codex/ui-06-assistente`.

Assistente independente com sugestões, respostas e fontes do acervo local, entrada multilinha, conversa temporária e acesso opcional ao orçamento. O cliente envia shareMessages falso. O histórico recente acompanha a pergunta para o servidor local. Sem IA externa, memória persistente ou escrita. O GET de conta existente verifica a geração antes do envio e antes de aceitar a resposta. Para fechar a janela de troca de sessão entre chamadas, alinhar com o backend a validação atômica da geração no POST do chat. Sem mudanças no contrato.

ESLint e TypeScript direcionados. O teste inicial esgotou o prazo de espera pelo painel na inicialização fria. O teste passou a aguardar a navegação e a resposta em conjunto. Chrome com product.mjs 06, teclado, opt-in dos totais, resposta local, nova conversa, recuperação de JSON inválido e troca de titular em segunda aba. A troca de titular em duas abas pode recarregar a primeira página. A execução de diagnóstico mostrou uma conversa nova sem histórico. Outra verificação injeta uma geração divergente com contexto ainda em tela e exige zero envio ao chat.

Arquivos de implementação e teste — app/layout.tsx, components/finance-app.tsx, components/financial-chat.tsx, lib/tour-steps.ts, tests/ui/product.mjs, app/assistant.css. Matriz e evidências em `docs/v2`.

[06-assistente](evidencias/produto/06-assistente.png) · [06-conversa-390](evidencias/produto/06-conversa-390.png)

Próxima ação — UI-07, trilhas educativas locais.

## UI-07 · codex/ui-07-aprender

Base e último commit anterior em `03db6efdd485eaad0a2651dfb66638ab51fefd01`. O checkpoint desta etapa é a ponta de `codex/ui-07-aprender`.

Aprender organiza os oito guias existentes em três módulos, com exemplos, fontes e uma questão de prática por lição. A pessoa escolhe a sequência e recebe dicas. O progresso fica em memória enquanto permanece em Aprender. A troca de aba preserva os acertos. O simulador e a comparação mantêm o motor existente, com resultados invalidados ao editar. A persistência das trilhas, a personalização por perfil e a geração por IA dependem de contratos futuros.

ESLint e TypeScript direcionados. Chrome em product.mjs 07 com resposta incorreta, acerto das oito lições, navegação, recarga, simulador de R$ 700 e comparação de R$ 1.200 em doze meses com juros zero. Demonstração sintética em tema claro e escuro.

Arquivos de implementação e teste — app/layout.tsx, components/educational-comparison.tsx, components/finance-app.tsx, tests/ui/product.mjs, app/learning.css, app/practice.css, components/finpilot/learning.tsx, components/finpilot/simulator.tsx. Matriz e evidências em `docs/v2`.

[07-quiz-390](evidencias/produto/07-quiz-390.png) · [07-simulador](evidencias/produto/07-simulador.png) · [07-trilha](evidencias/produto/07-trilha.png)

Próxima ação — UI-08, configurações, privacidade e segurança.

## UI-08 · codex/ui-08-configuracoes

Base e último commit anterior em `b258dbda031eb32cd94baa8a94a14791ed1316bd`. O checkpoint desta etapa é a ponta de `codex/ui-08-configuracoes`.

Configurações reúne perfil, aparência, acesso, ajuda e privacidade. A escolha de tema compartilha o mesmo estado do cabeçalho. Ações de exclusão têm destaque visual, confirmação e autenticação preservadas. Segurança agrupa autenticação em dois fatores e sessões. A demonstração continua separada. As preferências de chat existentes ficam disponíveis para gestão sem habilitar saída de dados.

ESLint e TypeScript direcionados. Chrome com product.mjs 08, persistência do tema, consulta da Central, escolha de formato, proteção da exclusão com frase incorreta, abertura e cancelamento de MFA, consulta de sessões e saída da conta de teste. O teste de tela não conclui exclusão nem gera códigos.

Arquivos de implementação e teste — app/layout.tsx, components/finance-app.tsx, components/finpilot/workspace.tsx, components/privacy-panel.tsx, components/security-panel.tsx, tests/ui/product.mjs, app/security.css, app/settings.css, components/finpilot/settings.tsx. Matriz e evidências em `docs/v2`.

[08-preferencias](evidencias/produto/08-preferencias.png) · [08-seguranca-390](evidencias/produto/08-seguranca-390.png)

Próxima ação — UI-09, verificação integrada em seis larguras e validação completa.
