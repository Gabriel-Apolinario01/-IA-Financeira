# T01.5 · Privacidade e proteção de dados

Base `a7b7fb783a70879c0a7101d73e54d9e8395ed696` (T01.4). A Central de privacidade nas Configurações reúne cadastro, preferências de compartilhamento, exportação e duas operações distintas de exclusão. O painel é um componente próprio. O perfil, a navegação, o modo demonstração e as regras financeiras continuam disponíveis.

## Inventário e retenção técnica

| Categoria | Origem, uso e local | Saída e descarte |
| --- | --- | --- |
| Cadastro e identidade | Nome, e-mail, identificador e datas em `user` no modo local. Easy Auth entrega atributos do provedor e usa uma chave composta por tenant e titular. | O JSON inclui atributos de cadastro. A exclusão local remove a linha de cadastro. A identidade Easy Auth é operada pelo provedor. |
| Finanças e preferências | `workspaces.state_json` armazena perfil, projeções, lançamentos de receita e despesa, orçamentos, metas, movimentos, dívidas, ações de economia e as escolhas de compartilhamento. | PostgreSQL. Limpeza financeira reinicia o agregado e a geração. Exclusão local da conta remove a linha. |
| Importações e deduplicação | O agregado contém lotes aceitos, descrições, origem, identificadores e hashes. `processed_json` guarda recibos de idempotência. | Lotes exportáveis no JSON. Limpar finanças remove lotes e recibos. O reenvio de uma geração antiga é rejeitado. |
| Documento e OCR | O subprocesso local extrai texto, posições e prévias. A revisão humana antecede a persistência. | Imagens, texto e descrições importadas permanecem no LAS. |
| IA e chat | Diagnóstico por regras, cálculos locais e conversa da página. | A assistência externa se limita às finalidades e origens elegíveis. O chat livre, histórico, dados bancários e totais de origem mista ficam locais. |
| Sessões e MFA | Better Auth usa `session`, `account` e `twoFactor`. Sessões expiram em sete dias com renovação. Senha fica em hash e segredos e códigos MFA são cifrados. | A exportação inclui datas das sessões ativas e o indicador de MFA. Credenciais, tokens, segredos e códigos ficam fora. A exclusão local revoga o acesso e remove os registros vinculados. |
| Provas e segurança | `verification` armazena provas e reservas temporárias. O link de confirmação por e-mail é assinado e expira. Better Auth limpa provas expiradas em uso posterior. `rate_limits` e `rateLimit` armazenam contadores com janelas de uso. | A exclusão local remove provas vinculáveis e cotas por titular. Contadores globais permanecem sem vínculo direto. Contadores próprios do LAS têm janelas operacionais e podem permanecer fisicamente até remoção. Sem rotina de expurgo indiscriminado. |
| Operação e cache | Eventos de privacidade registram nome da operação e resultado sem identificador, payload ou credencial. Estado da conta fica em memória no navegador. Demonstração e progresso do tour usam armazenamento local. | Ao excluir, a aplicação recarrega a sessão em abas ativas compatíveis. O modo demonstração tem reinício próprio. Retenção dos logs de hospedagem, backups e cópias baixadas exige tratamento operacional. |

A equipe responsável pela operação deve confirmar acesso ao PostgreSQL, retenção de logs e backups, ciclo de dados nos provedores e processo de atendimento. A definição de controlador, bases legais e tratamento de solicitações continua sujeita a avaliação. A leitura jurídica considerou os arts. 6–8, 15–16, 18–20 e 46, incluindo finalidade, necessidade, revogação e segurança. Os controles técnicos não representam conclusão de conformidade integral. [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm) · [Direitos dos titulares — ANPD](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares)

## Consentimentos, exportação e exclusão

Autorizações históricas de diagnóstico são preservadas por provedor. O servidor verifica finalidade e origem. Uma revogação bloqueia novos pedidos elegíveis. Os dados externos enviados antes da alteração seguem o ciclo do provedor.

A exportação autenticada entrega JSON v2 ou CSV de transações, sem cache ou envio para terceiros. A senha atual, acompanhada de segundo fator quando ativo, é verificada na operação local. Uma prova incorreta impede exportação ou exclusão. Códigos de recuperação usados como prova são consumidos. Para Easy Auth, o servidor exige atributos confiáveis de autenticação recente com MFA para exportar ou limpar finanças. A conta externa é gerida fora do LAS.

A exclusão financeira exige a confirmação `EXCLUIR DADOS`, conserva o cadastro e substitui o agregado por um estado vazio com nova geração. A exclusão de conta exige `EXCLUIR CONTA` e executa a remoção local em uma transação. Relações em cascata protegem contra recriação do workspace por requisições atrasadas. A preparação acrescenta vínculos derivados do identificador local e preserva linhas do Easy Auth. Em bancos com registros órfãos de intervenções anteriores, trate a inconsistência antes de prosseguir com a migração e preserve uma cópia restaurável.

## Backup e restauração

Gere backup consistente do PostgreSQL e guarde o artefato cifrado com acesso restrito. Preserve o segredo da autenticação separadamente. Restaure em destino isolado, confira vínculos, titularidade, centavos, revogação das sessões recuperadas e exigência de MFA. Antes de reabrir acesso, reconcilie exclusões e revogações ocorridas depois do ponto de recuperação a partir de um registro autorizado e protegido. Remova da cópia restaurada as contas e os dados pertinentes antes de liberar o tráfego. O procedimento precisa de responsável, política e ensaio operacional próprios. O serviço de hospedagem, o banco e os backups de produção permanecem fora da validação local.

## Evidências

Consulte o [relatório da INT-02](INT-02-CONSOLIDATION.md) para a validação integrada, o escopo do CSV, os registros bancários e o procedimento de recuperação.
