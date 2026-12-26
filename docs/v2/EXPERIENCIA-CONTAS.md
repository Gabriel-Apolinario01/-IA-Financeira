# FinPilot · Conexão bancária e extratos

Continuação local da branch `codex/consolidacao-open-finance` a partir de `98c2140ca6098b61f55b1e10bbe18e3e012593f0`. O [guia para Windows](LOCAL-FINPILOT.md) contém os comandos, o formato da configuração, as portas e os passos de recuperação.

## Para quem usa o FinPilot

Abra **Contas** e escolha **Conectar conta**. Confira a origem dos dados e o que será guardado. Você pode cancelar antes da confirmação. Se a conexão estiver indisponível, **Importar extrato** ganha destaque. Os lançamentos manuais continuam disponíveis. O guia no botão de ajuda acompanha as opções da tela.

| Acesso | Como funciona |
| --- | --- |
| Demonstração | Dados fictícios no navegador. É possível testar os extratos com exemplos inventados. Feche as demais abas antes de restaurar exemplos. |
| Synthetic | A instituição de teste só usa dados sintéticos. Após confirmar, confira o saldo, abra as movimentações, sincronize ou revogue. |
| Personal | O titular da instalação abre o [Meu Pluggy](https://passport.pluggy.ai/) para autorizar ou renovar pelo canal oficial. De volta ao FinPilot, usa **Já autorizei**, escolhe um item previamente configurado e confirma **Vincular e consultar**. |
| Outra conta local | Pode organizar os próprios lançamentos e extratos. Não recebe a lista pessoal, os apelidos ou os controles de vínculo do proprietário. |
| Sandbox | O widget oficial aceita instituições fictícias quando o ambiente de desenvolvimento está configurado. Fica separado do inicializador pessoal. |
| Production | Desativado, assim como qualquer perfil desconhecido. |

O FinPilot só consulta dados. O canal pessoal mostra a última leitura, o estado e a validade quando informada. **Atualizar lista** lê a cópia local. **Sincronizar** consulta os dados disponíveis no provedor. Com Contas aberta e visível, uma leitura vencida pode gerar nova consulta após 24 h. Não há atualização com o aplicativo fechado nem comando para forçar a coleta pelo banco. Dados vencidos ficam fora das consultas comuns até nova verificação. Em caso de falha, atualize a lista antes de repetir a ação.

**Desvincular localmente** remove os dados e as revisões da conexão após confirmação. Os registros manuais e extratos independentes são preservados. Para encerrar o compartilhamento externo, revogue no Passport e na instituição. Se a autorização for retirada fora do FinPilot, a mudança pode levar até a próxima consulta para aparecer. Se o identificador mudar na renovação, o administrador precisa conferir a configuração. Revise os vínculos ao reconectar.

## Importação sem provedor bancário

Em **Contas → Importar extrato** ou **Lançamentos → Importar**, confira as colunas reconhecidas, escolha um apelido para a conta, revise data, valor, tipo, categoria e possíveis duplicidades e selecione as linhas desejadas. A confirmação revalida o extrato no servidor da instalação. Ele recebe o texto inteiro. Remova informações desnecessárias antes de enviar. O histórico mantém o nome e as descrições originais mesmo ao desfazer um lote.

- CSV e TSV aceitam um valor ou colunas de débito e crédito, com reconhecimento de cabeçalhos e ajuste de colunas para arquivos de até 100 KB. Em caso de erro na identificação automática, selecione as colunas de data, descrição e valor (ou débito e crédito) e confira a natureza de cada linha. A mesma coluna não pode representar dois campos. Ajustar a leitura descarta as seleções da prévia anterior. OFX exige uma conta em BRL. Um mesmo identificador com datas ou valores conflitantes bloqueia as linhas afetadas. O limite é de 300 lançamentos por arquivo de extrato.
- Em conta autenticada, PDF, JPEG, PNG e WebP passam pela leitura local existente, com limite de 5 MiB e revisão. Confira a extração antes de salvar. Nenhum serviço externo de IA foi habilitado.
- XLSX, XLS, XLSM e ODS requerem conversão para CSV UTF-8. Não há leitor de planilhas com limites de descompressão e validação de conteúdo no projeto. Abra apenas planilhas confiáveis e exporte a aba necessária. Renomear o arquivo não o converte.
- A categorização local sugere. A pessoa confirma. O histórico preserva a origem e trata reenvios. Em Lançamentos, revise correspondências com o banco antes de considerar valores adicionais no planejamento. Saldo bancário não é receita. Não há soma automática de origens nem substituição de edições manuais.

## Administração e proteção

O antigo botão retirava o código da tela durante cada pedido. O servidor derivava o mesmo resultado para a mesma sessão, instalação e geração. O novo fluxo reserva a vinculação ao administrador. O site comum não emite códigos. O assistente administrativo só abre na execução interativa com `--profile personal --bind-owner` e exige a conta já cadastrada, acesso ao terminal da instalação e login recente. [Passo a passo do administrador](LOCAL-FINPILOT.md#configuração-privada-do-administrador-no-windows).

O terminal entrega um desafio aleatório por janela, com duração máxima de dez minutos e cinco tentativas para o titular escolhido. A confirmação usa o canal privado entre o processo supervisor e o Next local. Verifica origem, sessão, identidade interna, geração, estado e instalação. O supervisor consome a tentativa correta antes das operações assíncronas e bloqueia as linhas da sessão e do espaço durante a publicação exclusiva do arquivo. Uma reconfirmação não substitui o vínculo. O modo de administração não carrega as credenciais da Pluggy.

Uma marca booleana no PostgreSQL exclusivo da instalação pessoal impede novo vínculo após perda do arquivo mesmo antes da primeira conexão. Não armazena o titular e não o autoriza. A publicação do arquivo e o registro da marca são operações separadas. Se uma interrupção ocorrer entre ambas, o arquivo já publicado impede repetição e o início comum repõe a marca. Restaure o conjunto completo de uma cópia protegida. Uma restauração anterior ao vínculo ou que perca todas as evidências não é detectável só por esse mecanismo.

O arquivo pessoal com as credenciais fica fora do projeto em diretório com acesso restrito ao perfil Windows e ao sistema. A proteção local depende dessas permissões e da segurança da máquina. Guarde cópias cifradas. Não use computadores, pastas ou perfis compartilhados. Nunca envie os valores para o chat. O navegador recebe apenas as opções do titular e uma referência opaca para conferir a seleção. Uma mudança nos itens ou apelidos invalida seleções anteriores.

## Limites e próxima decisão

O [Meu Pluggy](https://www.pluggy.ai/passport) anuncia uso pessoal gratuito para até cinco conexões ativas do mesmo titular. O período de 24 h é uma regra local de reconsulta. A disponibilidade de dados novos depende da instituição. O [guia oficial](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use) exige autorização no Passport, habilitação de **Acesso via API** e seleção dos itens. O FinPilot utiliza a configuração privada de cada item. A lista de itens em `GET /v2/items` é vazia no acesso pessoal. Os identificadores vêm de **Conexões na API**. Não há redirecionamento OAuth implementado para esse perfil. O administrador precisa incluir novos itens e reiniciar o serviço. Se a opção gratuita pedir assinatura, cartão ou período de teste, interrompa essa etapa.

Para atender terceiros, seria necessário avaliar um contrato que permita uso multiusuário, validar custos e termos, homologar o fluxo oficial de consentimento por titular e implementar o adaptador comercial com isolamento, expiração, renovação, revogação, exportação e exclusão. A seleção de capacidades já separa o widget, o Passport e a simulação. A produção exige ainda gestão de segredos, transporte seguro, webhooks autenticados, monitoramento e recuperação, revisão de privacidade e aprovação das regras de conciliação. Não reutilize as credenciais pessoais. Consulte [modalidades comerciais](https://www.pluggy.ai/precos) e [Sandbox](https://docs.pluggy.ai/pt/docs/guides/sandbox).
