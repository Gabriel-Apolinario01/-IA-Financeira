# FinPilot local no Windows

O FinPilot inicia Next.js, Better Auth, FastAPI e PostgreSQL embutido em 127.0.0.1. A conta, os dados e as chaves persistem no perfil local do Windows, fora do OneDrive. O fluxo padrão usa dados bancários sintéticos, sem Azure, cartão, provedor de IA ou telemetria do Next.js. O perfil pessoal é opcional e tem armazenamento próprio.

## Primeira execução no VS Code

Abra a pasta LAS no VS Code e use um terminal PowerShell comum, sem privilégios de administrador. Tenha Windows x64, Node.js 22.13 ou superior com npm, Python 3.12 x64 e o launcher py. Se o Python estiver em outro local, informe o caminho completo do executável com **--python**, como no exemplo abaixo.

O checkout usado para o build e para iniciar o Next precisa estar livre dos arquivos de ambiente que o Next carrega em produção (**.env**, **.env.local**, **.env.production** e **.env.production.local**). Para um checkout que já usa esses arquivos, prepare uma cópia de trabalho separada sem eles. Guarde as configurações existentes com acesso restrito.

Encerre qualquer Next em desenvolvimento no checkout antes do build. Verifique que o PowerShell está na pasta que contém **package.json** e execute na ordem abaixo. O npm e o pip podem consultar seus repositórios de pacotes durante a instalação. Os comandos de início posteriores usam as dependências instaladas.

~~~powershell
npm.cmd ci
$env:NEXT_TELEMETRY_DISABLED = '1'
npm.cmd run build
node scripts/finpilot-local.mjs --setup
node scripts/finpilot-local.mjs
~~~

Use **npm ci** na primeira instalação ou quando o lockfile mudar. Depois de uma mudança no código, rode novamente **npm run build** com a telemetria desativada e o Next desligado. A etapa **--setup** prepara ou atualiza o ambiente Python com os requisitos de [banking/requirements.txt](../../banking/requirements.txt). Para a instalação de dependências Python a partir de uma pasta local de wheels, acrescente **--wheelhouse CAMINHO**.

~~~powershell
node scripts/finpilot-local.mjs --setup --python 'C:\Python312\python.exe'
~~~

Abra **http://127.0.0.1:5174**. Cadastre uma conta local e abra a área bancária para conectar a instituição de teste. A senha da conta deve ter no mínimo 12 caracteres. O cadastro funciona sem envio de e-mail e a recuperação por e-mail está desativada. Use **Ctrl+C** no terminal para parar os três processos antes de fechar o VS Code. Para reabrir o FinPilot sintético e acessar a mesma conta, execute **node scripts/finpilot-local.mjs**.

| Perfil | Next / FastAPI / PostgreSQL | Instalação no Windows |
| --- | --- | --- |
| **synthetic** (padrão) | 5174 / 55522 / 55523 | **%LOCALAPPDATA%\FinPilot-synthetic** |
| **personal** (opcional) | 5175 / 55524 / 55525 | **%LOCALAPPDATA%\FinPilot-personal** |

Em caso de porta ocupada, mantenha três portas distintas e livres com **--app-port**, **--bank-port** e **--pg-port**. A porta do app define a origem usada pelo Better Auth. Use o endereço anunciado pelo terminal e a mesma porta nas próximas execuções para conservar a origem.

Use perfis de navegador separados se quiser manter sessões sintética e pessoal abertas ao mesmo tempo. Os dois endereços compartilham o mesmo host e os cookies HTTP não são isolados por porta.

## Perfil pessoal opcional

### O que o titular precisa fazer

Siga o [guia de uso pessoal da Pluggy](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use). O [Meu Pluggy](https://www.pluggy.ai/meu-pluggy) anuncia acesso gratuito a até cinco conexões ativas do mesmo titular, com atualização a cada 24 horas. Para orçamento zero, pare se a opção exigir cartão, período de teste ou assinatura. Não use o Dashboard comercial para iniciar um teste. Não compartilhe credenciais, identificadores, códigos de vinculação, extratos ou capturas dessas telas com o assistente.

1. Acesse o [Passport](https://meu.pluggy.ai/) pessoalmente. Escolha a instituição disponível, confira os dados e a duração solicitados e autorize sua própria conta no canal oficial do banco. Repita para cada conexão desejada. O FinPilot não recebe sua senha bancária.
2. No Passport, abra **Acesso à API**, habilite a modalidade pessoal e selecione apenas as conexões a compartilhar. A aplicação pessoal é criada pelo Passport. Confira os termos vigentes antes de autorizar. Não configure pagamentos.
3. Mantenha **Client ID**, **Client Secret** e os **itemId** individuais disponíveis somente para o passo local de configuração abaixo. Os IDs são das conexões selecionadas para a API, não das contas correntes. Se o acesso gratuito estiver indisponível, use o modo sintético ou a importação local revisada de extratos CSV, TSV e OFX. A importação não sincroniza com o banco.

### Configuração privada no computador

Use o perfil pessoal somente se você já tem uma aplicação Pluggy autorizada e os identificadores dos itens que deseja consultar. O FinPilot local aceita de um a cinco UUIDs distintos de itens de produção do conector Pluggy 200, já estabelecidos em um fluxo externo autorizado. O widget de Sandbox fica fora deste inicializador. A consulta pessoal poderá enviar requisições à API Pluggy para ler os itens autorizados. A configuração do perfil, por si só, deixa a conexão pessoal indisponível até vincular uma conta.

1. Prepare e inicie o perfil pessoal. Em **http://127.0.0.1:5175**, crie e acesse sua conta local. O restante do FinPilot funciona sem credenciais Pluggy.

   ~~~powershell
   node scripts/finpilot-local.mjs --profile personal --setup
   node scripts/finpilot-local.mjs --profile personal
   ~~~

2. Na seção **Contas**, selecione **Mostrar código de vinculação**. O código vale por até 10 minutos a partir do início da sessão. Se o aplicativo pedir uma sessão recente, entre novamente com a senha e complete o segundo fator, se estiver ativo. Com o código em mãos, mantenha a sessão aberta e pare a execução com **Ctrl+C**. Pelo mesmo terminal, execute o comando abaixo e informe o e-mail da conta e o código no prompt local. Se você usou **--app-port**, repita a mesma porta neste comando. A digitação do código fica oculta. Use o código somente nesse prompt e evite copiá-lo em mensagens ou capturas.

   ~~~powershell
   node scripts/finpilot-local.mjs --profile personal --bind-owner
   ~~~

   O comando exige que o código corresponda ao titular, à sessão ainda válida, ao espaço financeiro atual e ao armazenamento local. Se o código expirar ou a sessão for encerrada, inicie o FinPilot e gere outro código após entrar novamente. O vínculo salva somente o SHA-256 do identificador interno do titular em **owner.sha256** e é único no diretório. Para operar com outra conta, preserve a instalação original e use um perfil Windows separado com armazenamento próprio.

3. Abra a pasta local protegida no Explorador. Em um editor local, crie **personal.json** dentro dela usando as chaves abaixo e substitua os valores de exemplo pelos seus, sem colocá-los em comandos, capturas ou mensagens. O arquivo fica fora do Git. Omita a chave de webhook na execução local. Um receptor externo exigiria infraestrutura HTTPS aprovada e o segredo de assinatura oficial.

   ~~~powershell
   Invoke-Item (Join-Path $env:LOCALAPPDATA 'FinPilot-personal')
   ~~~

   ~~~json
   {
     "PLUGGY_CLIENT_ID": "id-da-aplicacao",
     "PLUGGY_CLIENT_SECRET": "segredo-da-aplicacao",
     "PLUGGY_PERSONAL_ITEMS": "00000000-0000-0000-0000-000000000001"
   }
   ~~~

   Para vários itens, separe os UUIDs por vírgulas dentro da mesma string. Guarde o arquivo com a ACL herdada do diretório da instalação. Mantenha a API em loopback.

4. Execute **node scripts/finpilot-local.mjs --profile personal**. Entre com a conta vinculada e escolha a conexão autorizada no FinPilot. O FastAPI recebe as credenciais Pluggy e a chave de criptografia bancária. O Next recebe o identificador da conta vinculada e o segredo interno compartilhado, necessário para chamar a API local. Alterações em **personal.json** entram em vigor após reiniciar.

5. Em **Contas → Conectar conta**, escolha o número correspondente à ordem dos itens no arquivo. Confirme **Vincular e consultar**. Confira instituição, data, saldo e movimentos. **Atualizar lista** lê a cópia local. **Sincronizar** consulta a última versão disponível no provedor. Com Contas aberta e visível, a atualização vencida também pode disparar uma consulta. Não há serviço em segundo plano quando o programa está fechado.
6. Para renovar, use o Passport e a instituição. Confira se o identificador mudou. Se mudou, exporte o necessário antes de desvincular a conexão antiga, atualize a configuração com a aplicação parada e autorize o novo item no FinPilot. Revise possíveis duplicatas. A desvinculação local apaga a fotografia e as classificações da conexão. Retirar só o ID do arquivo bloqueia a leitura comum, mas não apaga o histórico na exportação. A revogação no provedor é uma ação distinta.

A leitura aceita apenas itens pessoais do conector 200 fora do Sandbox. Se a API do Passport devolver outro conector, falhar ao paginar ou não confirmar a origem, interrompa essa etapa. Não troque o perfil, a validação ou as credenciais por uma aplicação comercial. Esse contrato ainda precisa ser conferido na conta do titular. Se a autorização for retirada externamente, o aplicativo local pode demorar até a próxima consulta para saber. Desvincule também no FinPilot. Sem revalidação por 24 horas, a cópia pessoal deixa de aparecer nas consultas comuns.

## Armazenamento e recuperação

O inicializador recusa pastas existentes sem o marcador e a ACL da instalação. Os segredos de autenticação e as chaves do banco são gerados uma vez. Para criar um backup, encerre a aplicação e guarde **postgres**, **installation.json** e **owner.sha256**, quando houver, em uma cópia cifrada com acesso restrito. Guarde **secrets.json** e, se precisar preservar a configuração do provedor, **personal.json** separadamente, também sob cifragem e com acesso restrito. Mantenha as chaves dos backups separadas das cópias. Uma recuperação exige dados e segredos da mesma instalação, sob a conta Windows que a administra. O PostgreSQL se autentica com SCRAM. O FastAPI usa um papel sem privilégios de superusuário, sem bypass de RLS e sem acesso direto à tabela de contas ou espaços de trabalho.

Depois de desconectar um item ou excluir a conta local, confirme a revogação no Pluggy Passport e no canal da instituição, conforme aplicável. Retire os itens revogados da configuração e revogue ou rotacione credenciais que devam ser desativadas junto ao provedor. Depois de excluir a conta, encerre a execução e desative **personal.json**, retirando-o da pasta da instalação e protegendo ou eliminando cópias conforme a retenção necessária. No próximo início, o FinPilot deixa esse arquivo sem leitura quando o titular vinculado já foi excluído. Preserve **owner.sha256** para impedir o reaproveitamento do perfil por outra conta. Os recursos manuais continuam disponíveis.

Mantenha o registro das revogações e exclusões separado dos backups. Recupere primeiro em ambiente isolado, com a integração externa desligada. Use uma cópia que respeite as revogações e exclusões registradas, descarte cópias que possam reintroduzir dados excluídos ou itens revogados e reautorize junto ao provedor apenas as conexões que pretende usar.

Se o terminal relatar um problema de ACL, confirme que a pasta da instalação fica no perfil local do Windows e que as regras de acesso da pasta estão restritas ao seu usuário e à conta do sistema. Em caso de falha de dependências ou inicialização, a saída informa a etapa sem imprimir os segredos. Confira se a versão do Node.js e Python é a esperada, se o build foi concluído e se as três portas estão livres.

**running.lock** contém o PID do inicializador. Se um desligamento interrompido deixar o marcador, verifique o PID do inicializador e as portas com o Gerenciador de Tarefas ou **Get-NetTCPConnection**. Se o PostgreSQL gerenciado ainda estiver em execução, use o pg_ctl do próprio projeto apontando apenas para a pasta **postgres** da instalação em questão. Após confirmar que os serviços foram encerrados, remova somente **running.lock**. Preserve **postgres**, os arquivos de instalação e os segredos. Se o banco estiver incompleto ou não corresponder à identidade salva, mantenha a pasta para diagnóstico ou restaure um backup correspondente.

## Verificação sintética de serviços

Para ensaiar instalação e reinício sem abrir o Next, use um nome de teste exclusivo e portas livres. **--test-id** só aceita o perfil sintético e usa uma pasta exclusiva no Temp do Windows. A modalidade de teste pode aceitar regras locais de acesso herdadas do Windows ou da sandbox. Use apenas contas e extratos fictícios nesta modalidade.

~~~powershell
$finpilotTestId = 'persistencia-' + [guid]::NewGuid().ToString('N')
node scripts/finpilot-local.mjs --setup --test-id $finpilotTestId
node scripts/finpilot-local.mjs --services-only --test-id $finpilotTestId --app-port 55731 --bank-port 55732 --pg-port 55733
# Pare com Ctrl+C. Repita com a mesma pasta sintética.
node scripts/finpilot-local.mjs --services-only --test-id $finpilotTestId --app-port 55731 --bank-port 55732 --pg-port 55733
~~~

Uma chamada sem o segredo a **http://127.0.0.1:55732/accounts** deve retornar HTTP 403. O perfil de teste reutiliza o armazenamento nos dois inícios. A verificação de ponta a ponta pelo navegador usa o fluxo normal com o Next já compilado.
