# FinPilot · Consolidação funcional e Open Finance

> Registro histórico. Para a versão atual, consulte [o fluxo de Contas](EXPERIENCIA-CONTAS.md) e [o procedimento de vínculo administrativo](LOCAL-FINPILOT.md#configuração-privada-do-administrador-no-windows).

Base local e remota verificada em `fe7348bde973a3fc61e053fe1325fb6cf45d8e21` (PR #12). Branch local `codex/consolidacao-open-finance`. A [execução no Windows](LOCAL-FINPILOT.md) começa com dados fictícios. A segunda cópia e a main foram preservadas. Não houve push, Actions desta branch, merge, deploy, contratação ou acesso a contas bancárias reais.

## Estado da entrega

| Área | Diagnóstico e alteração | Alcance demonstrado |
| --- | --- | --- |
| Perfil | A Central de Privacidade lia a identidade. O perfil e a navegação usavam apenas o campo financeiro opcional. O cliente agora resolve primeiro o nome personalizado e depois o nome autenticado de `/api/state`, na mesma resposta que identifica a geração. Campo vazio restaura o cadastro. | Cadastro, perfil incompleto, edição, navegação, saudação, atualização, logout, novo login e segundo titular. A personalização é a do espaço financeiro. O cadastro do Better Auth continua independente. |
| Sessão | Avisos entre abas podiam atingir a página remetente durante o logout. O remetente cuida da própria saída. As outras abas descartam o estado antigo. Uma nova geração ou sessão perdida invalida o documento privado. | Troca entre abas, rascunhos, MFA, sessão revogada e entrada na prévia com contas sintéticas. |
| Guia | A implementação original de `ed05547` continuava no repositório. O roteiro e os alvos já não cobriam a navegação atual e havia elementos duplicados ocultos no layout responsivo. Adaptamos o mesmo guia e a ajuda contextual. | **? → Fazer tour pelo site** ou **Ajuda desta tela**. Avançar, voltar, pular, finalizar, teclado, foco e reinício sob demanda. Cobre Visão geral, Lançamentos, Contas, Economizar, Metas, Aprender, Assistente, segurança, configurações e privacidade. Respeita tema, movimento reduzido e dispensa. Sem redesign. |
| Contas | O serviço já tinha o provedor sintético e o widget Sandbox. A projeção do painel era limitada ao sintético. Acrescentamos um modo de leitura pessoal de itens previamente autorizados, com armazenamento próprio, perfil explícito e vínculo local. | Simulação funcional. Adaptadores e contrato pessoal exercitados com transporte HTTP sintético. Sem credenciais de Sandbox ou autorização bancária real. |
| Conciliação | A origem anterior era consultável, sem vínculo revisável. Agora as decisões ficam cifradas por conexão e acompanham a exportação. O usuário pode desfazê-las sem modificar o registro da instituição. | Revisão em Lançamentos e resumo em Visão geral, Orçamento, Economizar e Metas. Os aportes, limites e saldos manuais permanecem independentes. |

A [matriz de 125 histórias](USER-STORIES.csv) é histórica. Este incremento trata A01, A04, B17, UX15 e OF01 a OF06. Uma integração externa validada e uma política contábil de produção continuam pendentes.

## Uso pessoal sem custo

A [página do Meu Pluggy](https://www.pluggy.ai/meu-pluggy) informa gratuidade por prazo indeterminado para a API pessoal, com até cinco conexões ativas de um mesmo titular e atualização a cada 24 h. O acesso é para contas próprias. Não há promessa de cobertura de um banco específico ou de disponibilidade futura. A seleção atual da instituição é a do [Passport](https://meu.pluggy.ai/). O [catálogo de Open Finance](https://docs.pluggy.ai/pt/docs/open-finance/overview) e os produtos consentidos determinam os dados disponíveis. A [página comercial](https://www.pluggy.ai/precos) identifica o conector 200 como proxy e anuncia Dados a partir de R$ 2.500 por mês. Esse plano não faz parte da instalação. Recuse qualquer pedido de cartão, assinatura ou ativação de teste.

O [guia pessoal atual](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use) orienta autorizar no Passport, selecionar as conexões em **Acesso à API** e configurar as credenciais e os identificadores diretamente no computador. A aplicação pessoal é criada pelo Passport. Para aplicações antigas do Dashboard há uma autorização adicional de um ano, independente da validade de cada banco. Confira o identificador após renovar. O FinPilot rejeita um item que não confirme o conector 200 e a condição de item real. A resposta específica da conta do proprietário ainda precisa ser verificada. O [passo a passo privado](LOCAL-FINPILOT.md#perfil-pessoal-opcional) detalha a configuração. Não envie credenciais por chat.

- **Fake / synthetic** é o padrão. Funciona sem rede bancária, com PostgreSQL, autenticação e serviço Python locais. A demonstração anônima usa o navegador.
- **[Sandbox](https://docs.pluggy.ai/pt/docs/guides/sandbox)** permanece separado. Usa [Connect Token](https://docs.pluggy.ai/en/docs/security/connect-tokens), widget oficial e instituições sintéticas autorizadas. Exige aplicação de testes habilitada. O serviço verifica o identificador opaco por titular, os conectores Open Finance de Sandbox e rejeita o 200. [Configuração de desenvolvimento](../../banking/README.md). Nenhum teste comercial foi iniciado.
- **Personal** exige perfil separado, prova de sessão recente, confirmação no terminal e lista de um a cinco itens próprios. Cada número na tela corresponde à posição do item na configuração privada. O navegador não recebe o segredo, o token de API nem o itemId pessoal. O FastAPI autentica via `POST /auth` e `X-API-KEY`. Só permite consultas ao item, contas, posições disponíveis e [transações por cursor](https://docs.pluggy.ai/en/reference/transaction/transactions-list). O modo pessoal não pode criar, atualizar ou excluir itens remotamente nem iniciar pagamentos.
- **Produção comercial** continua desabilitada. Sem o acesso pessoal gratuito, a alternativa local é revisar importações de CSV, TSV, OFX ou documentos admitidos pelo produto. Não há sincronização automática nessa alternativa. Nenhum provedor externo de IA é necessário.

## Contratos e limites técnicos

1. O titular vem da sessão. O vínculo do Windows usa uma prova curta ligada à sessão autenticada, titular, geração, origem e armazenamento. Requer uma sessão iniciada há menos de dez minutos. A gravação do identificador pseudonimizado é exclusiva. Uma conta diferente mantém o uso manual, sem acesso à conexão. A instalação pessoal não pode ser reatribuída a outra conta.
2. O GET bancário não provisiona espaço nem cria obrigação de exclusão. No POST, sessão local, geração, titular e estado de fechamento são verificados no banco antes da chamada interna. O serviço verifica armazenamento, perfil e titular, serializa as escritas e respeita o bloqueio de exclusão. A proteção do POST do Assistente do PR #12 foi mantida. Com um perfil bancário ativo, o processamento externo de IA fica desligado. O serviço bancário não envia dados ao chat externo.
3. A visão `las_bank_access` ganhou armazenamento, perfil e indicação de obrigação. O esquema bancário ganhou estado, instituição e validade, perfil pessoal e roteamento de evento restrito. Atualize o esquema da aplicação e depois o bancário. Os papéis locais são separados e o serviço bancário usa RLS. A fotografia bancária e as decisões usam AES-256-GCM. Estado, referências de roteamento, datas e nome da instituição são metadados no PostgreSQL. Os arquivos de configuração e chaves dependem das permissões do perfil Windows. Não confundir com um cofre gerenciado.
4. **Sincronizar** consulta a fotografia mais recente disponível no provedor. **Atualizar lista** só lê a cópia local. A tela Contas visível pode consultar vínculos pessoais vencidos por POST. Não há agendador independente com o programa fechado. Uma cópia pessoal sem revalidação por 24 horas é omitida das consultas comuns. Uma revogação externa pode levar até a próxima leitura para ser detectada. Desvincular localmente remove a cópia e as decisões da conexão. Revogue também no Passport e no banco. A exportação inclui dados ainda retidos, mesmo indisponíveis na tela.
5. Somente páginas completas validadas substituem a fotografia. Leituras têm até três tentativas, espera crescente e limites de tempo, páginas e tamanho. O limite local é de 6 MiB por fotografia e até cinco vínculos pessoais armazenados. Histórico excessivo ou incompleto pode interromper a atualização. Não são publicados totais parciais como se fossem completos. Uma atualização transitória oculta a fotografia sem descartar revisões. Ao retornar, só permanecem decisões compatíveis e sem conflito. Revogação confirmada elimina a fotografia e a memória relacionada.
6. O [webhook assinado](https://docs.pluggy.ai/en/docs/developer-tools/webhook-security) valida horário e HMAC do corpo original, deduplica eventos e relê o estado na origem em vez de aplicar saldos do evento. Uma exclusão assinada de item conhecido é terminal, inclusive se retirado da configuração. O receptor é síncrono. Não abrimos URL pública nem cadastramos notificações. A entrega externa não funciona em loopback. Antes de produção, alinhar fila durável, confirmação rápida, reprocessamento, rotação de chaves e retenção dos recibos.
7. A projeção usa contas bancárias BRL e movimentos efetivados. Cartões, posições e outras moedas ficam separados. A identificação combina conexão e ID de movimento. Data e valor assinado em centavos sugerem candidatos realizados manuais, de extrato e de documento. A confirmação é humana. O servidor valida a origem local e a versão cifrada da fotografia. Mudanças incompatíveis voltam à revisão. Classificar como transferência própria ou pagamento de fatura exclui o valor adicional. Uma categoria revisada mantém a original disponível. Valores nulos de efeito financeiro não entram na fila. Não há apagamento de lançamentos manuais.
8. A Visão geral permite alternar as fontes. A análise bancária bruta pode incluir transferências. O resumo de revisão mostra separadamente apenas os adicionais confirmados. O motor compartilhado não soma fontes, não efetiva metas e não atribui estornos a períodos automaticamente. Permanecem para alinhamento a equivalência de itens após renovação, estornos entre meses, transferências em múltiplas instituições, compras versus faturas e quando promover uma decisão ao orçamento. Também requerem decisão do responsável os prazos de retenção, backups, desligamento do provedor, finalidade do AI Gateway e homologação com usuários reais.

## Evidências e verificações

Todas as capturas usam dados inventados. A tela pessoal utiliza o adaptador real com respostas externas substituídas no processo de teste. Nenhum código de vinculação é exibido nas evidências.

[Perfil personalizado](evidencias/consolidacao/perfil.png) · [Guia em tema escuro](evidencias/consolidacao/guia.png) · [Contas com respostas sintéticas](evidencias/consolidacao/contas.png) · [Conciliação após sincronizar](evidencias/consolidacao/conciliacao.png)

| Verificação local | Resultado |
| --- | --- |
| `npm.cmd run validate` | ESLint, TypeScript, 226 testes unitários, 21 integrações PostgreSQL e build aprovados. Log local em `outputs/validation/2026-12-21T02-03-54-526Z-5824`. Os últimos ajustes no inicializador e nos scripts de teste passaram em lint e tipagem direcionados. |
| `node scripts/test-banking.mjs` | 7 aprovados. Cifragem, origem, autorização, paginação, falhas, limites, duplicatas, expiração, revisão concorrente, retirada e reinclusão de item após exclusão assinada. Aviso de depreciação do transporte httpx no TestClient do Starlette. |
| `npm.cmd run test:bank-privacy` | 7 aprovados com navegador, dois titulares, GET sem escrita, exportação, interrupção e retomada de exclusão, rollback e sessão revogada. Evidência local em `outputs/bank-privacy/run-mc2Vpx`. |
| `node --import tsx --test tests/banking/personal.test.ts` | 9 aprovados na contagem do Node, incluindo o teste agrupador. Conta não vinculada a 320 px, leitura, isolamento, páginas de movimentos, sincronização, revogação, reconexão e exclusão. Next compilado, Better Auth, FastAPI e PostgreSQL reais em loopback. Pluggy simulada por HTTP MockTransport. Evidência local em `outputs/ui/personal/run-3dcQNz`. |
| `node scripts/verify-tour-browser.mjs --production` | Cinco cenários aprovados em conta e demonstração, computador, celular e armazenamento indisponível. Navegação por teclado e redução de movimento. |
| Chrome e Playwright | Perfil, workspace, histórico manual e sintético, dashboard, OCR desktop e celular e cenários 03 a 09 aprovados após correções. Matriz visual com 17 telas × 6 tamanhos × 2 temas, 204 verificações. 1920×1080, 1440×900, 1366×768, 768×1024, 390×844 e 320×700. As saídas foram redirecionadas para fora das evidências históricas. A matriz foi executada ao longo da rodada. Os fluxos afetados foram repetidos após os ajustes. Sem certificação formal de acessibilidade. |
| Persistência e migração | Dois inícios completos em diretório temporário sintético com o mesmo banco, cadastro, vinculação, novo login, nome e movimento mantidos. Porta 55731. Esquemas de `fe7348b` em banco descartável com dados sintéticos, rollback e duas aplicações preservaram perfil e conteúdo da fotografia. O ensaio não comprova restauração de backup de produção. |

Falhas intermediárias corrigidas incluíram uma disputa entre o redirecionamento de logout e o aviso às outras abas, seletores antigos do guia, interceptação de clique por diálogo na captura, IDs repetidos em um teste e uma fixture com paginação antiga. O ensaio do inicializador passou após corrigir o próprio teste para preservar a senha sintética fora do ambiente filtrado e ler o nome via sessão. A instalação pessoal normal exige ACL protegida. O ambiente gerenciado não confirmou essa ACL em pasta persistente. O ensaio do inicializador utilizou somente `--test-id`, restrito a dados fictícios. O pareamento pela sessão e pelo banco foi validado. A digitação interativa no terminal pessoal do proprietário e o acesso externo continuam pendentes.

### Revisão independente

Privacidade apontou riscos no vínculo por e-mail, em revisões perdidas durante atualização, no prazo de revalidação, na capacidade de exportação e nos resíduos de configuração e backup. O vínculo exige prova recente e o inicializador ignora a configuração do provedor depois da exclusão do titular. A retenção e os limites estão descritos acima. Qualidade identificou conflito ao reativar vínculos, fixture de paginação divergente, categoria inconsistente e lançamentos neutros. Os casos foram corrigidos e cobertos. Segurança examinou a prova de sessão e identificou a exclusão assinada após a retirada de um item. O teste de regressão dessa exclusão passou na suíte Python. Essas revisões não homologam a operação externa.

## Como repetir os testes no PowerShell

Use o checkout sem .env de produção, as dependências já preparadas conforme o [guia](LOCAL-FINPILOT.md) e o Chrome instalado. Encerre a aplicação local antes da validação. Os testes usam bancos próprios. Os comandos abaixo não configuram o Passport.

~~~powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:BANK_TEST_PYTHON = Join-Path $env:LOCALAPPDATA 'FinPilot-synthetic\venv\Scripts\python.exe'
$env:LAS_TEST_BROWSER = 'true'
$env:PLAYWRIGHT_CHANNEL = 'chrome'
$env:LAS_BROWSER = 'chrome'
npm.cmd run validate
node scripts/test-banking.mjs
npm.cmd run test:bank-privacy
node --import tsx --test tests/banking/personal.test.ts
node scripts/verify-tour-browser.mjs --production
~~~

Para os fluxos de interface, use um primeiro terminal com porta 5174 livre e uma instalação de teste exclusiva. A versão anterior em `outputs/ui01-runtime/serve.ts` permanece intacta para o ensaio efêmero no checkout que já possui seus artefatos locais. O inicializador versionado evita depender dessa pasta.

~~~powershell
$idTeste = 'ui-' + [guid]::NewGuid().ToString('N')
node scripts/finpilot-local.mjs --test-id $idTeste --setup
node scripts/finpilot-local.mjs --test-id $idTeste
~~~

Em outro terminal, também na raiz de LAS, use apenas a instância sintética recém-criada. As verificações de produto salvam capturas. A cópia temporária do roteiro abaixo redireciona essas capturas para preservar as versões históricas.

~~~powershell
$env:LAS_BROWSER = 'chrome'
node tests/ui/profile.mjs
node tests/ui/synthetic-history.mjs
node tests/ui/manual-history.mjs
node tests/ui/dashboard.mjs
node tests/ui/workspace.mjs
New-Item -ItemType Directory -Force -Path outputs/consolidacao | Out-Null
$roteiro = (Get-Content -Raw -Encoding utf8 tests/ui/product.mjs).Replace('docs/v2/evidencias/produto','outputs/consolidacao/screens')
Set-Content -Encoding utf8 -LiteralPath outputs/consolidacao/product.mjs -Value $roteiro
foreach ($etapa in '03','04','05','06','07','08','09') { node outputs/consolidacao/product.mjs $etapa }
node scripts/verify-final-browser.mjs outputs/consolidacao/ocr --loopback
~~~

Use Ctrl+C no primeiro terminal para encerrar. A validação remota precisa de autorização de publicação. Não executamos os roteiros de publicação Linux, de integração externa com IA nem chamadas autenticadas à Pluggy.

## Histórico local

| SHA | Escopo |
| --- | --- |
| `d867deec6dbd03e8466a8e5ae7943576ffe7a19a` | Identidade e sessão |
| `ad72f5714dcc258344fb43f0a87b01f201c0293b` | Adaptadores bancários, privacidade e revisões |
| `4d1ffb1ec67c866fb633c86f85fee877deb84bad` | Instalação e vínculo pessoal |
| `b6e829e86a1638e30b06657f10b587df218217b8` | Contas, histórico e planejamento |
| `2b7c4957fd7b843e7eb06bee38da2c866f3d94d1` | Guia interativo |

O commit de documentação acrescenta este relatório, o guia e as evidências. Consulte `git log --oneline fe7348b..HEAD` para a referência final.

## Inventário dos 62 arquivos alterados

| Diretório | Arquivos |
| --- | --- |
| `.` | `README.md` |
| `app/api/banking/pair` | `route.ts` |
| `app/api/banking` | `route.ts` |
| `app` | `page.tsx`, `product.css`, `tour.css` |
| `banking` | `README.md`, `access.py`, `insights.py`, `provider.py`, `review.py`, `schema.sql`, `service.py`, `test_service.py` |
| `components` | `bank-accounts.tsx`, `finance-app.tsx`, `finance-dialog.tsx`, `guided-tour.tsx`, `login-page.tsx`, `privacy-panel.tsx`, `security-panel.tsx`, `tour-help-menu.tsx` |
| `components/finpilot` | `bank-review.tsx`, `bank-view.ts`, `dashboard.tsx`, `ledger.tsx`, `month-indicators.tsx`, `pair-owner.tsx`, `settings.tsx`, `workspace.tsx` |
| `db` | `azure-postgresql.sql` |
| `docs/v2` | `CONSOLIDACAO-OPEN-FINANCE.md`, `LOCAL-FINPILOT.md`, `PROGRESS.md`, `README.md` |
| `docs/v2/evidencias/consolidacao` | `conciliacao.png`, `contas.png`, `guia.png`, `perfil.png` |
| `lib` | `account-session.ts`, `ai-config.ts`, `bank-service.ts`, `client-store.ts`, `local-pairing.mjs`, `postgres-config.mjs`, `privacy.ts`, `profile-name.ts`, `reconciliation.ts`, `tour-steps.ts`, `tour-targets.ts` |
| `scripts` | `finpilot-local.mjs`, `verify-tour-browser.mjs` |
| `tests/banking` | `personal.test.ts`, `personal_fixture.py` |
| `tests/integration` | `local-pairing.test.ts` |
| `tests` | `local-pairing.test.ts`, `profile-name.test.ts`, `reconciliation.test.ts`, `tour.test.ts` |
| `tests/ui` | `profile.mjs`, `synthetic-history.mjs`, `workspace.mjs` |
