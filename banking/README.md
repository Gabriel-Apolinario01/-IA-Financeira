# Open Finance do FinPilot

Abra **Contas** com uma conta autenticada. A [instalação Windows](../docs/v2/LOCAL-FINPILOT.md) usa o provedor fictício por padrão. O perfil opcional `personal` fica em outro armazenamento e lê somente itens pré-autorizados do proprietário via [Passport](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use). A seleção da instituição acontece no Passport. As consultas ao provedor partem do serviço Python. Sem escrita remota, o desligamento pessoal remove a cópia local e requer revogação separada no Passport. [Validação, conciliação e limites](../docs/v2/CONSOLIDACAO-OPEN-FINANCE.md).

## Ambiente separado de Sandbox

Use apenas se já houver credenciais de testes autorizadas, sem contratação ou ativação de período de teste. O widget Pluggy Connect é exclusivo deste modo. Os cartões são contas do tipo CREDIT.

O Next.js autentica a sessão e envia um identificador interno pseudonimizado ao serviço Python. O serviço emite um token com produtos de leitura e uma referência aleatória por conexão. Antes de importar, confirma com a API da Pluggy o proprietário, o conector Sandbox Open Finance e o estado do item. Use uma aplicação Pluggy de testes com acesso exclusivamente a conectores Sandbox. Restringir a lista do widget só controla a interface.

## Executar o Sandbox

1. No dashboard da Pluggy, obtenha as credenciais de uma aplicação de testes, habilite Open Finance, identifique os IDs autorizados em `GET /connectors?sandbox=true` e gere o segredo de assinatura de webhooks.
2. Em um PostgreSQL de teste, aplique `psql "$BANK_DATABASE_URL" -v ON_ERROR_STOP=1 -f banking/schema.sql` com o papel de migração. Conceda ao papel do serviço USAGE no schema e SELECT, INSERT, UPDATE, DELETE nas quatro tabelas bancárias. Use papel sem privilégios de superusuário, criação de tabelas ou BYPASSRLS. Os metadados de roteamento de eventos são privativos do serviço.
3. Configure no Python as variáveis da tabela abaixo. Na raiz do repositório execute `python -m venv .venv`, ative o ambiente, execute `python -m pip install -r banking/requirements.txt` e depois `python -m uvicorn banking.service:app --host 127.0.0.1 --port 8000 --no-access-log`. Para construir a imagem Linux use `docker build -f banking/Dockerfile -t las-banking .`.
4. No Next.js, configure `FINPILOT_BANK_SERVICE_URL=http://127.0.0.1:8000` e o mesmo `FINPILOT_BANK_SERVICE_SECRET`. Use HTTPS quando os serviços estiverem em hosts distintos. Inicie o FinPilot com autenticação e PostgreSQL conforme o README principal.
5. Somente em ambiente previamente autorizado para receber notificações, use acesso HTTPS restrito a `POST /webhook`. Mantenha o ambiente local sem exposição pública. Cadastre no dashboard os eventos item/created, item/updated, item/error, item/deleted e transactions/created, transactions/updated, transactions/deleted. Use ingress privado para as demais rotas.
6. Entre em **Contas**, conecte uma instituição de teste e conclua a autorização no widget. O CPF fictício do cenário básico da Pluggy vem preenchido. Confira a data de sincronização e revogue a conexão depois do ensaio.

| Variável no serviço Python | Conteúdo |
|---|---|
| PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET | Credenciais da aplicação Sandbox |
| PLUGGY_SANDBOX_CONNECTORS | IDs dos conectores de teste Open Finance, separados por vírgula |
| PLUGGY_WEBHOOK_SECRET | Segredo completo de assinatura, incluindo o prefixo |
| BANK_DATABASE_URL | DSN do PostgreSQL. Na Azure configure TLS com verificação de hostname e CA confiável |
| BANK_AES_KEY | Chave aleatória de 32 bytes em Base64. Gere com `python -c "import base64,secrets; print(base64.b64encode(secrets.token_bytes(32)).decode())"` em um terminal privado |
| FINPILOT_BANK_SERVICE_SECRET | Segredo aleatório compartilhado com o Next.js, de pelo menos 32 caracteres |

Use referências a segredos do Azure Key Vault nas configurações dos serviços e conceda à identidade gerenciada acesso aos segredos necessários. A chave AES precisa permanecer disponível para os registros que cifrou. Rotação exige recifragem ou suporte a chaves versionadas. O workflow do repositório publica a aplicação Node existente. A imagem Python, as permissões no PostgreSQL, a rede privada, o Key Vault e o cadastro na Pluggy têm configuração própria.

## Dados e permissões

O protótipo salva uma fotografia validada por conexão, cifrada com AES-256-GCM e vinculada ao usuário e à conexão como dados autenticados. A sincronização troca a fotografia em uma transação após ler as páginas completas. Eventos repetidos usam o identificador do evento para deduplicação. O formato conserva o saldo e os registros correntes. Histórico de saldos e tabelas analíticas por transação são evoluções de produção.

O assistente oferece três operações fixas sobre o mês escolhido. Calcula entradas e saídas de contas bancárias em BRL, soma débitos em categorias de alimentação conhecidas e escolhe uma trilha de orçamento ou planejamento. Entradas e saídas incluem transferências. O resultado de alimentação depende da cobertura de categorias e exclui compras de cartão para evitar somar a fatura às compras. O painel bancário fica separado dos lançamentos manuais para evitar dupla contagem.

A consulta e a memória educacional exigem permissões locais do titular. A operação de educação pode guardar a última trilha cifrada. A revogação individual apaga a memória que pode incluir dados dessa instituição. A exportação completa e a exclusão conferem a geração e a fase de encerramento no PostgreSQL da aplicação.

## Configuração do contrato integrado

Aplique o schema da aplicação antes do serviço. A tabela bancária `bank_deployment` registra o UUID do armazenamento e o perfil. O schema classifica bases preexistentes como `sandbox`. Os perfis `synthetic` e `personal` exigem instalações locais distintas. Use o inicializador para provisionar cada banco novo com seu próprio identificador. Nunca reclassifique um banco que contém registros. O papel de migração controla essa tabela. Conceda ao runtime SELECT em `bank_deployment`, SELECT na visão `las_bank_access` do banco de controle e DML nas quatro tabelas bancárias. Restrinja CREATE nos schemas. Quando o banco de controle for separado, configure `BANK_CONTROL_DATABASE_URL` com um papel de leitura da visão.

Configure `FINPILOT_BANK_PROFILE` e `FINPILOT_BANK_STORE_ID` iguais nos dois serviços, com o UUID obtido pelo responsável pela migração. O segredo interno deve ter pelo menos 32 caracteres. No perfil sintético, a aplicação usa `FINPILOT_SYNTHETIC_DATABASE_URL` e o Python exige PostgreSQL em 127.0.0.1. O runner cria credenciais temporárias. A demonstração anônima usa dados locais do navegador. O widget externo é exclusivo de Sandbox. Produção requer autorização e configuração separadas. Para suspender novas conexões mantendo uma exclusão pendente, é possível retirar o perfil ativo do Next e fornecer o perfil persistido em `FINPILOT_BANK_STORAGE_PROFILE`, mantendo URL interna, segredo e identidade do armazenamento.

## Validação

Na raiz, após `npm ci` e a instalação das dependências Python, execute `node scripts/test-banking.mjs`. Defina `BANK_TEST_PYTHON` com o executável do ambiente virtual se necessário. O teste levanta PostgreSQL descartável e usa respostas sintéticas da Pluggy. Após `npm run build`, execute `npm run test:bank-privacy` com o mesmo Python para testar HTTP, autenticação e recuperação. O ensaio do widget com um consentimento emitido pela Pluggy requer credenciais do fornecedor.

## Viabilidade para produção

Em 4 de dezembro de 2026, a Pluggy anunciava plano de Dados a partir de R$ 2.500/mês e teste de 15 dias. Confirmar por proposta os limites do Sandbox, volume incluído, excedentes, disponibilidade de investimentos, frequência de sincronização e suporte. O protótipo relê a conexão ao sincronizar. Para estimar custo, medir páginas por conexão, eventos por atualização e chamadas duplicadas evitadas. [Preços da Pluggy](https://www.pluggy.ai/precos)

Validar com a instituição integradora o enquadramento da parceria e as finalidades autorizadas, especialmente qualquer processamento por terceiros. Avaliar retenção, eliminação, bases legais, suboperadores, transferências internacionais e resposta a incidentes antes de receber dados reais. A operação Sandbox não certifica adequação regulatória. [Banco Central](https://www.bcb.gov.br/detalhenoticia/21313/noticia) · [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

[Sandbox](https://docs.pluggy.ai/pt/docs/guides/sandbox) · [Tokens do Connect](https://docs.pluggy.ai/en/docs/security/connect-tokens) · [Assinatura de webhooks](https://docs.pluggy.ai/en/docs/developer-tools/webhook-security) · [Paginação de transações](https://docs.pluggy.ai/en/reference/transaction/transactions-list)
