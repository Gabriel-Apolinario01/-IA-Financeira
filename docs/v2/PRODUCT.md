# FinPilot · evolução do produto

## Entrega local · 13/12/2026

Os sete incrementos estão encadeados. A branch `codex/ui-09-validacao` contém todo o frontend desta rodada. O último commit de código validado é `8bc356aaf497e10ef2f084245c2acf2600ae05bd`. O registro posterior é apenas documental. Consulte [a comparação visual](#comparação-visual), [as instruções de uso](#como-experimentar-nesta-cópia-de-trabalho) e [os limites da entrega](#cobertura-e-limites).

| Etapa | Branch local | SHA da implementação |
|---|---|---|
| UI-03 · Contas | `codex/ui-03-contas` | `9feb57327cf7abfc9eb5964f240b73396d4f9476` |
| UI-04 · Entrada e perfil | `codex/ui-04-entrada` | `66b7400f3348fd43be7875991383a0907356164f` |
| UI-05 · Economizar e Metas | `codex/ui-05-planejamento` | `18adf2b495c8c0ca61e67eb3be32ee3b8b07c942` |
| UI-06 · Assistente | `codex/ui-06-assistente` | `03db6efdd485eaad0a2651dfb66638ab51fefd01` |
| UI-07 · Aprender | `codex/ui-07-aprender` | `b258dbda031eb32cd94baa8a94a14791ed1316bd` |
| UI-08 · Configurações | `codex/ui-08-configuracoes` | `4853b928cd9e9b3b6573a8f31cc284168de5a596` |
| UI-09 · Revisão integrada | `codex/ui-09-validacao` | `8bc356aaf497e10ef2f084245c2acf2600ae05bd` |

Autor e committer locais dos incrementos — `Gabriel-Apolinario01 <107645458+Gabriel-Apolinario01@users.noreply.github.com>`. A main permaneceu na base da UI-03. A consulta direta ao Git remoto falhou por DNS e a base foi conferida no GitHub pelo conector. As referências remotas locais não foram atualizadas nesta rodada. Nenhum commit foi publicado. Para identificar a ponta com a documentação, use `git rev-parse codex/ui-09-validacao`.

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

## UI-09 · codex/ui-09-validacao

Base e último commit anterior em `4853b928cd9e9b3b6573a8f31cc284168de5a596`. O checkpoint desta etapa é a ponta de `codex/ui-09-validacao`.

A preferência de aparência agora atende também entrada, páginas públicas e Segurança. O indicador de progresso vazio usa fundo neutro. Economizar identifica a origem dos valores. Contas explica o alcance da atualização perto da ação. No Assistente móvel, ajustamos altura e espaçamento para manter a fonte da resposta curta e o aviso de privacidade visíveis acima da navegação. A comparação educativa calcula os dados ao abrir a respectiva aba. Nenhuma mudança de contrato, motor financeiro, autenticação, MFA, persistência, criptografia ou serviço bancário.

A revisão visual independente das capturas apontou os problemas de origem, barra vazia, aviso no rodapé e fonte parcialmente cortada. A verificação em 390 × 844 com o campo em foco agora exige que a referência curta caiba no histórico e que o aviso fique acima do menu. Respostas longas permitem rolagem. O teste de histórico sintético foi corrigido para abrir a confirmação dentro de Contas antes de autorizar. O teste de privacidade aceita a mesma seleção de navegador dos demais testes e mantém o Edge como padrão.

### Validação local em 13/12/2026

| Verificação | Resultado |
|---|---|
| `npm.cmd run validate` | ESLint, TypeScript, 215 unitários, 19 de integração PostgreSQL e build aprovados. Logs locais em `outputs/validation/2026-12-13T03-42-14-779Z-6856`. |
| Após o ajuste de CSS móvel e dos testes | ESLint nos três testes alterados, `npm.cmd run typecheck` e `node scripts/validate.mjs build` aprovados. O Node emitiu DEP0190 ao iniciar o build com shell no Windows. O segundo build consta em `outputs/validation/2026-12-13T03-48-25-087Z-6932`. |
| `node scripts/test-banking.mjs` | 5 testes Python aprovados com serviço e PostgreSQL locais. |
| `npm.cmd run test:bank-privacy` | 5 testes aprovados no build final com LAS_TEST_BROWSER=true e PLAYWRIGHT_CHANNEL=chrome. Isolamento de dois titulares, exportação, revogação, Central, falha e recuperação, exclusão, rollback e sessão invalidada. Evidência local em `outputs/bank-privacy/run-srX8DO`. |
| `node scripts/verify-tour-browser.mjs --production` | 5 cenários aprovados no build local. Conta e demonstração em desktop e celular e demonstração com armazenamento indisponível em 320 px. |
| `tests/ui/product.mjs` | Fluxos 03 a 08 aprovados no Chrome. Repetidos 06 e 09 após o ajuste móvel. A matriz 09 aprovou 17 estados × 6 tamanhos × 2 temas, com 204 verificações de largura, posição dos controles e contraste mínimo de 4,5 para o texto base sobre o fundo. |
| Regressões de interface | `dashboard.mjs` (12 combinações de tema e tamanho), `workspace.mjs`, `manual-history.mjs` e `synthetic-history.mjs` aprovados em servidor isolado. Cobrem navegação, tema, orçamento, lançamento, CSV, deduplicação, filtros, alterações, distinção entre origens, nova tentativa e revogação. |
| `node scripts/verify-final-browser.mjs outputs/product/ocr --loopback` | Foto, PDF com texto, PDF digitalizado, revisão, reenvio e duas confirmações totalizando R$ 202,34 em 1360 × 960 e 390 × 844. Duas respostas locais por dispositivo, estado, revisão e geração inalterados pelo chat. Novo login conferido. |

A matriz usa 1920 × 1080, 1440 × 900, 1366 × 768, 768 × 1024, 390 × 844 e 320 × 700. Inclui início, login, cadastro, recuperação indisponível, painel, lançamentos, economia, metas, educação, configurações, simulador, comparação, autorização, contas, assistente, privacidade e segurança. São verificações de layout em navegador, sem simular um leitor de tela ou todos os teclados virtuais.

O Edge local encerrou antes de abrir a página em duas suítes. O Chrome executou as mesmas verificações. Na primeira passagem de documentos no Chrome, a leitura de estado pelo teste no celular recebeu ECONNRESET. A repetição isolada completa passou em ambos os tamanhos. A causa dessa interrupção não foi estabelecida. Nenhuma exceção foi acrescentada às asserções. A revisão usou capturas representativas de dados fictícios, sem arquivos de banco, cookies, tokens ou logs brutos versionados.

Arquivos de implementação e teste — app/assistant.css, app/finpilot.css, app/layout.tsx, app/learning.css, components/bank-accounts.tsx, components/finance-app.tsx, components/finpilot/savings.tsx, components/finpilot/workspace.tsx, tests/banking/privacy.test.ts, tests/ui/product.mjs, tests/ui/synthetic-history.mjs, components/finpilot/appearance.tsx. Matriz e evidências em `docs/v2`.

[09-contas-768-dark](evidencias/produto/09-contas-768-dark.png) · [09-inicio-390-dark](evidencias/produto/09-inicio-390-dark.png) · [09-login-1440-light](evidencias/produto/09-login-1440-light.png) · [09-painel-1920-light](evidencias/produto/09-painel-1920-light.png)

### Comparação visual

| Jornada | Antes | Depois |
|---|---|---|
| Contas | [Painel anterior](evidencias/ui-01/conexao-1440.png) | [Sem conexão](evidencias/produto/03-contas-vazio.png) · [Com movimentações](evidencias/produto/09-contas-768-dark.png) |
| Entrada | [Início](evidencias/produto/antes-inicio.png) | [Desktop](evidencias/produto/04-inicio.png) · [Celular](evidencias/produto/09-inicio-390-dark.png) |
| Economia | [Anterior](evidencias/produto/antes-economizar.png) | [Cenários](evidencias/produto/05-economizar.png) |
| Metas | [Anterior](evidencias/produto/antes-metas.png) | [Acompanhamento](evidencias/produto/05-metas.png) |
| Assistente | [Anterior](evidencias/produto/antes-assistente.png) | [Conversa local](evidencias/produto/06-conversa-390.png) |
| Educação | [Anterior](evidencias/produto/antes-aprender.png) | [Trilha](evidencias/produto/07-trilha.png) · [Exercício](evidencias/produto/07-quiz-390.png) |
| Configurações | [Anterior](evidencias/produto/antes-configuracoes.png) | [Preferências](evidencias/produto/08-preferencias.png) · [Segurança](evidencias/produto/08-seguranca-390.png) |

### Como experimentar nesta cópia de trabalho

Na raiz de LAS, com os processos de teste parados, execute `node --import tsx outputs/ui01-runtime/serve.ts`. Aguarde “Pronto” e abra [a página inicial](http://127.0.0.1:5174/). A [demonstração](http://127.0.0.1:5174/?mode=demo) dispensa conta. Para testar Contas, cadastre uma pessoa fictícia com endereço em `example.test` e senha descartável. Abra Contas, escolha Conectar conta e autorize a instituição de teste. Consulte dezembro de 2026 e experimente a revogação. Use Ctrl+C para encerrar. Cada início usa um banco de teste novo.

O utilitário e o ambiente Python reaproveitados da UI-01 ficam fora do Git. Um clone novo precisa de uma instalação local equivalente. O servidor, o serviço bancário e o PostgreSQL usam somente loopback nas portas 5174, 55522 e 55523. Os testes versionados de produto usam `node tests/ui/product.mjs NN`, com NN de 03 a 09 e a base sintética isolada. Eles gravam as capturas do respectivo incremento. Execute cada teste em uma base descartável.

### Cobertura e limites

- **Implementado e testado** — entrada pela demonstração e conta, perfil opcional salvo, lançamentos manuais, histórico com pesquisa e filtros, extratos opcionais, posição sintética, revogação, cenários, metas, oito quizzes, simuladores, chat local, preferências, acesso a segurança e privacidade e saída. Os testes usaram contas sintéticas e navegador local.
- **Implementado com cobertura incompleta** — apresentação do total de dívidas em todos os estados, desafio MFA no navegador e validação com tecnologias assistivas. A suíte de integração cobre os mecanismos de MFA. A medição de contraste cobre o par principal de cores de cada superfície.
- **Parcial** — o progresso vale enquanto Aprender permanece aberto. A conversa é temporária, com acesso opcional aos totais do orçamento. As leituras bancárias mostram a posição disponível. A atualização não aciona uma sincronização na instituição.
- **Bloqueado por contrato ou serviço** — autorização externa, leitura bancária livre de efeito colateral, conciliação e sincronização reais, saldo inicial com tratamento contábil definido, verificação e recuperação por e-mail no ambiente local. Preservar a obrigação do GET de banco até alinhar uma leitura independente. Manter movimentos, saldo por moeda e valores do orçamento separados até definir regras de elegibilidade, duplicidade, estornos e transferências.
- **Adiado** — persistência de progresso e memória por titular, personalização avançada, AI Gateway e propostas de ações. Antes de ampliar o Assistente, o backend deve validar a geração do titular no próprio POST de chat. As verificações de conta antes e depois da requisição deixam um intervalo em que outra aba pode trocar a sessão. Alinhar finalidade, retenção, revogação e exclusão por recurso.
- **Fora do escopo** — operações financeiras reais, provedores externos, nuvem paga, publicação e deploy. Os resultados locais não atestam CI, prontidão de produção, conformidade, acessibilidade completa ou validação com pessoas.

A [matriz](USER-STORIES.md) e o [CSV](USER-STORIES.csv) mantêm os 125 IDs. A04 e M05 passaram pelos critérios locais. B15 tem cobertura parcial. A classificação considera o produto inteiro, incluindo as etapas anteriores e futuras.

Próxima ação — revisar o conjunto local com o responsável pelo backend, alinhar a verificação atômica do chat e as leituras bancárias, atualizar as referências remotas quando o acesso Git voltar e comparar com a main antes de propor integração. Publicação e deploy aguardam autorização.
