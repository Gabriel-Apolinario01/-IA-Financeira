# Open Finance do LAS

Em **Lançamentos → Minhas contas bancárias**, uma conta autenticada abre o Pluggy Connect, autoriza a instituição fictícia e consulta saldos, cartões, movimentações e posições de investimento disponíveis. Os cartões são contas do tipo CREDIT. A demonstração anônima continua local.

O Next.js autentica a sessão e envia um identificador interno pseudonimizado ao serviço Python. O serviço emite um token com produtos de leitura e uma referência aleatória por conexão. Antes de importar, confirma com a API da Pluggy o proprietário, o conector Sandbox Open Finance e o estado do item. Use uma aplicação Pluggy de testes com acesso exclusivamente a conectores Sandbox. Restringir a lista do widget só controla a interface.

## Executar o Sandbox

1. No dashboard da Pluggy, obtenha as credenciais de uma aplicação de testes, habilite Open Finance, identifique os IDs autorizados em `GET /connectors?sandbox=true` e gere o segredo de assinatura de webhooks.
2. Em um PostgreSQL de teste, aplique `psql "$BANK_DATABASE_URL" -v ON_ERROR_STOP=1 -f banking/schema.sql` com o papel de migração. Conceda ao papel do serviço USAGE no schema e SELECT, INSERT, UPDATE, DELETE nas quatro tabelas bancárias. Use papel sem privilégios de superusuário, criação de tabelas ou BYPASSRLS. Os metadados de roteamento de eventos são privativos do serviço.
3. Configure no Python as variáveis da tabela abaixo. Na raiz do repositório execute `python -m venv .venv`, ative o ambiente, execute `python -m pip install -r banking/requirements.txt` e depois `python -m uvicorn banking.service:app --host 127.0.0.1 --port 8000 --no-access-log`. Para construir a imagem Linux use `docker build -f banking/Dockerfile -t las-banking .`.
4. No Next.js, configure `LAS_BANK_SERVICE_URL=http://127.0.0.1:8000` e o mesmo `LAS_BANK_SERVICE_SECRET`. Use HTTPS quando os serviços estiverem em hosts distintos. Inicie o LAS com autenticação e PostgreSQL conforme o README principal.
5. Exponha somente `POST /webhook` em HTTPS para a Pluggy. Cadastre no dashboard os eventos item/created, item/updated, item/error, item/deleted e transactions/created, transactions/updated, transactions/deleted. Use ingress privado para as demais rotas.
6. Entre em **Lançamentos**, conecte uma instituição de teste e conclua a autorização no widget. O CPF fictício do cenário básico da Pluggy vem preenchido. Confira a data de sincronização e revogue a conexão depois do ensaio.

| Variável no serviço Python | Conteúdo |
|---|---|
| PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET | Credenciais da aplicação Sandbox |
| PLUGGY_SANDBOX_CONNECTORS | IDs dos conectores de teste Open Finance, separados por vírgula |
| PLUGGY_WEBHOOK_SECRET | Segredo completo de assinatura, incluindo o prefixo |
| BANK_DATABASE_URL | DSN do PostgreSQL. Na Azure configure TLS com verificação de hostname e CA confiável |
| BANK_AES_KEY | Chave aleatória de 32 bytes em Base64. Gere com `python -c "import base64,secrets; print(base64.b64encode(secrets.token_bytes(32)).decode())"` em um terminal privado |
| LAS_BANK_SERVICE_SECRET | Segredo aleatório compartilhado com o Next.js, de pelo menos 32 caracteres |

Use referências a segredos do Azure Key Vault nas configurações dos serviços e conceda à identidade gerenciada acesso aos segredos necessários. A chave AES precisa permanecer disponível para os registros que cifrou. Rotação exige recifragem ou suporte a chaves versionadas. O workflow do repositório publica a aplicação Node existente. A imagem Python, as permissões no PostgreSQL, a rede privada, o Key Vault e o cadastro na Pluggy têm configuração própria.

## Dados e permissões

O protótipo salva uma fotografia validada por conexão, cifrada com AES-256-GCM e vinculada ao usuário e à conexão como dados autenticados. A sincronização troca a fotografia em uma transação após ler as páginas completas. Eventos repetidos usam o identificador do evento para deduplicação. O formato conserva o saldo e os registros correntes. Histórico de saldos e tabelas analíticas por transação são evoluções de produção.

O assistente oferece três operações fixas sobre o mês escolhido. Calcula entradas e saídas de contas bancárias em BRL, soma débitos em categorias de alimentação conhecidas e escolhe uma trilha de orçamento ou planejamento. Entradas e saídas incluem transferências. O resultado de alimentação depende da cobertura de categorias e exclui compras de cartão para evitar somar a fatura às compras. O painel bancário fica separado dos lançamentos manuais para evitar dupla contagem.

As permissões de análise, consulta por categoria, uso externo de IA e memória começam desabilitadas. O provedor de IA configurado recebe apenas o resumo da operação autorizada e pode selecionar um próximo passo educativo. A memória opcional guarda a última trilha cifrada. Desativar a memória apaga a trilha. A exportação do perfil inclui as conexões e preferências disponíveis. Revogar uma conexão remove o item remoto e os dados locais. A exclusão do perfil também remove permissões e memória.

## Validação

Na raiz, após `npm ci` e a instalação das dependências Python, execute `node scripts/test-banking.mjs`. Defina `BANK_TEST_PYTHON` com o executável do ambiente virtual se necessário. O teste levanta PostgreSQL descartável e usa respostas sintéticas da Pluggy. O ensaio do widget com um consentimento emitido pela Pluggy requer credenciais do fornecedor.

## Viabilidade para produção

Em 4 de dezembro de 2026, a Pluggy anunciava plano de Dados a partir de R$ 2.500/mês e teste de 15 dias. Confirmar por proposta os limites do Sandbox, volume incluído, excedentes, disponibilidade de investimentos, frequência de sincronização e suporte. O protótipo relê a conexão ao sincronizar. Para estimar custo, medir páginas por conexão, eventos por atualização e chamadas duplicadas evitadas. [Preços da Pluggy](https://www.pluggy.ai/precos)

Validar com a instituição integradora o enquadramento da parceria e as finalidades autorizadas, especialmente qualquer processamento por terceiros. Avaliar retenção, eliminação, bases legais, suboperadores, transferências internacionais e resposta a incidentes antes de receber dados reais. A operação Sandbox não certifica adequação regulatória. [Banco Central](https://www.bcb.gov.br/detalhenoticia/21313/noticia) · [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

[Sandbox](https://docs.pluggy.ai/pt/docs/guides/sandbox) · [Tokens do Connect](https://docs.pluggy.ai/en/docs/security/connect-tokens) · [Assinatura de webhooks](https://docs.pluggy.ai/en/docs/developer-tools/webhook-security) · [Paginação de transações](https://docs.pluggy.ai/en/reference/transaction/transactions-list-by-cursor)
