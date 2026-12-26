# FinPilot · Entrega local de Contas, extratos e identidade

Base do PR #12 em `fe7348bde973a3fc61e053fe1325fb6cf45d8e21`. A branch `codex/consolidacao-open-finance` mantém os commits anteriores, incluindo a separação do chat e do processamento bancário. Este documento descreve o que foi observado **antes da publicação**. Não é evidência de publicação, implantação ou homologação bancária.

[Iniciar no Windows](LOCAL-FINPILOT.md) · [Guia de Contas](EXPERIENCIA-CONTAS.md) · [Configurar o titular](LOCAL-FINPILOT.md#configuração-privada-do-administrador-no-windows) · [Primeira consolidação](CONSOLIDACAO-OPEN-FINANCE.md)

## Resultado funcional

| Área | Comportamento e limite |
|---|---|
| Identidade | O nome de exibição personalizado prevalece. Sem personalização, o perfil usa o nome da conta autenticada. O estado de sessão e a geração delimitam quem pode ler e escrever. |
| Ajuda | O guia preserva a navegação, os temas e os alvos existentes. Em Contas apresenta conexão, sincronização, revisão e alternativa por arquivo. O guia não autoriza operações. |
| Conexão | Em **Contas → Conectar conta**, a seleção respeita o perfil. O fluxo informa a origem, pede confirmação, permite cancelar e apresenta o resultado. Estão previstos espera, indisponibilidade, renovação e revogação. Sem configuração, é possível importar ou registrar manualmente. |
| Simulação | Synthetic é o padrão local. Instalação e dados separados do perfil pessoal. A demonstração no navegador usa dados fictícios. A limpeza invalida cópias abertas em outras abas, compara o estado salvo antes de gravar e serializa gravações quando há Web Locks. Em navegadores sem esse recurso, feche as outras abas antes de restaurar exemplos. |
| Personal | Integrado a Next, FastAPI e PostgreSQL no ambiente de teste. A leitura da Pluggy foi substituída **somente nos testes** por respostas sintéticas. Não houve chamada autenticada ao Passport, nem teste com dinheiro ou dados reais. |
| Sandbox e produção | A integração do widget de teste foi preservada e exercitada com respostas de teste. O Sandbox oficial não foi usado. Produção permanece bloqueada. Não foram contratados serviços. |
| Extratos | CSV e TSV com seleção ou arraste, cabeçalhos automáticos ou mapeamento de colunas, datas e valores locais e ajuste antes da confirmação. OFX limitado a um extrato em BRL. Limite de 100 KB e 300 lançamentos. Fotos JPEG, PNG e WebP e PDF de até 5 MiB usam leitura local com login. Revise os resultados, inclusive o estado de pagamento. XLSX não tem leitura nativa. Exporte uma aba confiável como CSV UTF-8 até haver leitor com limites para arquivos compactados e conteúdo ativo. |
| Conciliação | A importação conferida alimenta os lançamentos locais, os indicadores, os gráficos e o planejamento segundo as regras do motor. A validação refaz o mapeamento no servidor, rejeita seleções repetidas ou incoerentes, preserva a origem e identifica conflitos de identificadores OFX. O mesmo texto e valor podem ocorrer em lançamentos legítimos. Confira também extratos reexportados com mudanças e documentos lidos por OCR. |

Na Visão geral, saldo bancário, resultado do período e recursos de metas são medidas diferentes. Em Lançamentos, o titular pode associar uma movimentação a um registro compatível, identificar uma transferência própria ou pagamento de fatura, ou confirmar uma movimentação independente. O mesmo lançamento não justifica duas correspondências no resumo. Registros sem decisão válida ficam pendentes. O planejamento mostra os adicionais revisados separadamente. Não há baixa automática de metas, alteração dos valores recebidos do banco, nem inclusão indiscriminada em orçamento, Economizar e gráficos. A política de integração total, estornos, parcelamento, cartões e duplicidades entre documentos distintos requer alinhamento com o responsável pelo motor. Os dados bancários e totais mistos não são liberados para IA externa.

## Uso pessoal e limites do provedor

O [Passport](https://www.pluggy.ai/passport) permite gratuitamente até cinco conexões próprias. Para o acesso via API, verifique o CPF pelo canal oficial, selecione as conexões e aguarde a disponibilidade dos itens. A [orientação da Pluggy](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use) prevê autenticação por aplicação pessoal e identificadores individuais. A lista `GET /v2/items` não descobre os bancos no acesso pessoal. Não há OAuth de retorno ao FinPilot nesse fluxo.

A instalação só aceita itens pré-configurados, com identificador confirmado, conector 200 e fora do Sandbox. O guia atual não garante que todo item emitido pelo Passport terá esse contrato. Se o item não corresponder, a leitura é recusada. Não relaxe essa validação para testar. Com o titular e as credenciais reais, confirme uma conexão, confira os totais com o banco e exercite a sincronização sem multiplicar movimentos. Diferencie falha de rede, ausência de dados, consentimento vencido e revogação. Faça a validação pessoalmente, sem enviar extratos, identificadores ou credenciais ao suporte.

O adaptador possui consulta individual do item, contas, saldos, transações, conta de cartão e investimentos disponíveis. Verifica páginas, propriedade, moeda e cursores. Uma resposta parcial ou contraditória não conclui uma nova leitura como completa. Há prazo de operação, repetição limitada de leituras e tratamento de limites. Não foi comprovado o acesso pessoal a [faturas fechadas](https://docs.pluggy.ai/pt/docs/products/credit-card-bills), vencimentos ou limites de crédito. A rotina não os infere de compras.

**Sincronizar** consulta o provedor. Em Contas visível, uma cópia pessoal vencida pode ser reconsultada após 24 horas. Esse intervalo é do FinPilot, sem garantia de atualização da instituição. Não há coleta com o programa fechado. Webhooks assinados exigem uma configuração externa específica, ausente na execução local. A desconexão local é distinta da revogação no Passport e no banco. Não há pagamentos nem transferências. Uso por terceiros requer [contrato comercial](https://www.pluggy.ai/precos), autorização por titular, homologação, controles de produção e revisão jurídica e de privacidade.

## Segurança e revisões

O antigo botão ocultava e reapresentava um código derivado da mesma sessão. O fluxo normal deixou de emitir códigos. A administração exige controle do processo local, desafio aleatório no terminal com prazo de dez minutos e até cinco tentativas, sessão recente do titular e confirmação na janela privada. A janela depende da execução administrativa explícita. A página comum não tem acesso ao segredo de API. E-mail ou ordem de cadastro isoladamente não vinculam proprietário.

A proteção combina verificação de origem, sessão e espaço, geração, travas de banco, canal entre processos e publicação exclusiva do marcador de titular. A marca adicional em `finpilot_local.owner_lock` bloqueia uma nova apropriação se faltar o arquivo de vínculo após restauração parcial. Perder ao mesmo tempo todos os registros da instalação não é detectável. A configuração pessoal é JSON em diretório restrito do Windows, sem cifragem própria desse arquivo. Não use perfil compartilhado. Proteja e cifre os backups. O teste isolado não atesta a ACL de uma instalação pessoal real.

As revisões independentes de arquitetura, backend, segurança, privacidade, interface, qualidade e entrega orientaram os limites de ambiente, a recuperação do vínculo, a prevenção de gravações antigas em outra aba, o contraste da revisão e a exigência de natureza para linhas remapeadas. O teste de evolução do banco confirmou o limite de rollback. Não houve achado crítico ou alto de código remanescente nas revisões disponíveis. A auditoria de dependências ainda precisa ser concluída. Os eventos do roteador não permitiram confirmar os modelos executados. Nenhuma métrica de economia foi inferida.

## Identidade e compatibilidade

O pacote e o lockfile usam `finpilot`. Foram atualizados o inicializador, o usuário do contêiner, a exportação, textos, automação, exemplos, guias e as skills `finpilot-increment` e `finpilot-validation`. O lockfile não mudou versões de dependências. As pastas do projeto foram renomeadas nas duas cópias existentes. A pasta externa que delimita o espaço de trabalho foi mantida.

- Novas configurações específicas usam `FINPILOT_`. Os aliases `LAS_` são lidos por compatibilidade, com falha em conflitos. URL e segredo do serviço bancário não podem ser combinados a partir de famílias incompletas. Nomes definidos por provedores e bibliotecas permanecem iguais.
- Permanecem os cabeçalhos `X-LAS-*`, a view `las_bank_access`, as variáveis RLS `las.*`, os identificadores de MFA e privacidade, os cookies, o material criptográfico e a autenticação de snapshots. Os nomes `ia-financeira:demo:v1` e `ia-financeira:onboarding-tour:v1` preservam estado e dispensa do guia. Documentos históricos, capturas anteriores e referências de rastreabilidade não foram reescritos. A [matriz](USER-STORIES.csv) mantém 125 IDs únicos, sem alteração de seu conteúdo.
- A evolução de esquema é aditiva para os campos da view. Houve ensaio de rollback **dentro da transação**, aplicação dupla e verificação byte a byte do conteúdo sintético. Depois do commit, reaplicar o DDL antigo de três colunas falha com `42P16`. A leitura das colunas antigas funciona mantendo o DDL novo. Não use o pacote antigo como rollback automático. Antes de uma implantação, ensaie a versão compatível ou restaure backup consistente e verifique revogações posteriores. Não foi testada restauração de um backup real.
- O recurso Azure, as referências a segredos e a identidade externa não foram renomeados. O workflow só permite implantação por execução manual explícita na main. Depois de renomear o repositório, revise eventuais integrações, URLs e a relação de confiança OIDC antes de qualquer implantação futura.

## Evidências da versão local

Todos os arquivos abaixo são de execuções locais com contas e valores fictícios. O campo do desafio administrativo foi capturado vazio. As telas do Passport ilustram a interface do FinPilot diante de respostas simuladas. Não incluem o aplicativo do banco.

| Cenário | Capturas do Chrome |
|---|---|
| Contas sintéticas | [Desktop claro](evidencias/conexao/03-contas.png) · [Tablet escuro](evidencias/conexao/09-contas-768-dark.png) |
| Perfil sem conexão e extratos | [Alternativa em 320 px](evidencias/conexao/dialogo-320-dark.png) · [Edição em 390 px](evidencias/conexao/campo-390-dark.png) · [Revisão do OCR](evidencias/conexao/desktop-revisao.png) |
| Personal simulado | [Orientação](evidencias/conexao/passport-390.png) · [Consentimento](evidencias/conexao/consent-390.png) · [Saldo e movimentos](evidencias/conexao/personal-390.png) |
| Instalação | [Janela administrativa isolada](evidencias/conexao/admin-320.png) |

| Verificação | Resultado e alcance |
|---|---|
| `npm.cmd run validate` | ESLint, TypeScript, 244 unitários (oito a mais que no ponto de retomada), 21 integrações PostgreSQL e build Webpack aprovados. Última execução no diretório renomeado, incluindo o endereço atual do Passport. |
| `node scripts/test-banking.mjs` | 13 testes Python aprovados, com PostgreSQL e FastAPI, assinaturas, expiração, idempotência, paginação, erro parcial, 429 e respostas sintéticas. Houve aviso de descontinuação do cliente de teste. |
| `npm.cmd run test:bank-privacy` | 7 testes aprovados com navegador, incluindo GET sem criação de vínculo, isolamento de dois titulares, limpeza, revogação, falha, exclusão, rollback e exportação. |
| `node --import tsx --test tests/banking/personal.test.ts` | 9 testes com Chrome, inclusive o teste pai. A variante sem navegador executou 7, pois omite intencionalmente dois casos visuais. A variante final com Chrome reconferiu os links atuais. O backend foi real e o transporte HTTP da Pluggy foi simulado. |
| `node scripts/verify-postgres-upgrade.mjs` | Aprovado em PostgreSQL efêmero na porta 55880. Requer o commit base disponível no histórico local. Exercita preservação dos bytes do snapshot, sem decriptar dados de clientes. |
| Identidade e privacidade | Cadastro, login, logout, migração, sessão revogada no chat, MFA, recuperação com entrega de teste, isolamento, CSRF, expiração, concorrência e exportação. Sem envio de e-mails reais. |
| Chrome | 204 combinações de 17 telas, dois temas e seis resoluções de desktop a 320 px. Exercícios adicionais de teclado, restauração em duas abas, troca de titular, cancelamento, erro 503, guia em cinco cenários, histórico e revisão. OCR passou no desktop e no celular com documentos sintéticos. |
| Extratos | Arquivo CSV de R$ 9,90 reenviado sem duplicação, linha mapeada como transferência de R$ 10,50 fora da despesa e despesa manual de R$ 5,10, total final de R$ 15,00. A prova do mapeamento precisou preencher o apelido exigido ao reabrir. A correção foi no teste. OFX e TSV têm cobertura automatizada no parser e na importação. |
| Instalação local | Instalação sintética nova em pasta temporária e dois inícios usando a mesma base. Verificados nome, novo login, vínculo e movimento após reiniciar. Não houve uso do banco pessoal nem ensaio de recuperação de desastre com chaves reais. |
| Dependências e CI | As duas auditorias npm retornaram erro de DNS para `registry.npmjs.org`. Não há atestado de ausência de vulnerabilidades. O pacote Linux e o CI da branch dependem de execução externa. O [resultado de CI anterior](https://github.com/Gabriel-Apolinario01/-IA-Financeira/actions/runs/49117111359) refere-se unicamente à main de base. |

Uma execução conjunta atingiu o prazo durante cadastros sucessivos. O cenário de perfil passou com ambiente isolado. Isso não demonstra correção de todo timeout de cadastro. O diálogo de indisponibilidade foi exercitado com uma resposta de teste no navegador. As suites bancárias próprias exercitaram o backend. A matriz de telas usa verificações de navegação e layout e não substitui uma auditoria manual completa de acessibilidade.

### Caminhos e persistência

A primeira instalação na Área de Trabalho expôs uma falha reproduzível no PostgreSQL 18.6. O bootstrap UTF-8 rejeitou o byte de uma letra acentuada do caminho dos executáveis. O inicializador usa o nome curto ASCII já existente somente após confirmar que resolve para a mesma pasta. Não cria aliases, não troca o banco nem altera políticas. O build da segunda cópia passou. O teste sintético com o inicializador corrigido passou nas duas localizações, inclusive após reiniciar. A mudança posterior ao build atingiu apenas o inicializador independente. Foi validada com `node --check`, ESLint dirigido, oito verificações sintéticas independentes de resolução de caminhos e o teste de inicialização real. [Instruções para ausência de nome curto](LOCAL-FINPILOT.md#pasta-com-acentos-no-windows).

### Repetir os testes no Windows

Use o [procedimento local](LOCAL-FINPILOT.md) em checkout sem arquivos de ambiente de produção. Use Node.js 24, Python 3.12 e Chrome. Não aponte os testes para dados pessoais. Os comandos abaixo pressupõem dependências npm já instaladas, portas de teste livres e serviços locais encerrados. A instalação das dependências e as auditorias consultam os registros públicos. Guarde relatórios de execução e configurações fora do Git.

~~~powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
npm.cmd run validate
npm.cmd run validate:security
py -3.12 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r banking\requirements.txt
$env:BANK_TEST_PYTHON = (Resolve-Path '.\.venv\Scripts\python.exe').Path
$env:FINPILOT_TEST_BROWSER = 'true'
$env:PLAYWRIGHT_CHANNEL = 'chrome'
node scripts/test-banking.mjs
npm.cmd run test:bank-privacy
node --import tsx --test tests/banking/personal.test.ts
node scripts/verify-postgres-upgrade.mjs
~~~

Para o teste de interface de importação, use exclusivamente um perfil de teste descartável em 5174. No primeiro terminal, execute os comandos a seguir. No segundo, na mesma pasta, execute `node tests/ui/connection-and-import.mjs`. Pare o primeiro terminal com Ctrl+C.

~~~powershell
$id = 'ui-' + [guid]::NewGuid().ToString('N')
node scripts/finpilot-local.mjs --setup --test-id $id
node scripts/finpilot-local.mjs --test-id $id
~~~

## Histórico e publicação

A consolidação anterior está em `d867dee`, `ad72f57`, `4d1ffb1`, `b6e829e`, `2b7c495` e `98c2140`. A continuação inclui extratos em `209012d`, FastAPI em `25597da`, configuração em `9efda66`, contas e vinculação em `255cda3`, regressões em `d2999f6`, identidade em `0b43a6a` e compatibilidade de caminhos do Windows em `9bdeafa`. Os arquivos da entrega podem ser consultados com `git diff --stat fe7348b..HEAD`.

O repositório original tem ID `1424609819`. Até esta verificação, o conector oficial retornou o nome `Gabriel-Apolinario01/-IA-Financeira` e a base acima. A mudança para `Gabriel-Apolinario01/FinPilot` deve preservar esse ID. O terminal não resolveu o endereço do GitHub. O conector disponível não renomeia repositórios nem transporta os commits locais preservando todos os SHAs. As referências históricas continuam acessíveis no endereço original. A renomeação deve preceder a troca dos remotes. Não crie outro repositório.

Para publicação, valide o ID e a main remota novamente, confira a auditoria npm, revise qualquer mudança do colega e publique a branch sem reescrever o histórico. Abra PR contra a main e confirme as verificações antes de criar o merge commit. Aguarde o CI da nova main, confira os pais do merge e sincronize por avanço direto. A aprovação do CI da base não autoriza pular essas etapas. Não execute o workflow manual de implantação.
