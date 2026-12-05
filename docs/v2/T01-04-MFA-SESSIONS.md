# T01.4 · MFA opcional e sessões ativas

Base `d04802b366fc50df3466b7e231369da6302b4a61`, branch `v2/t01-04-mfa-dispositivos`, 04/12/2026. O incremento atende às histórias A06, M06 e M10 no login por e-mail.

## Autenticação e recuperação

O plugin twoFactor do Better Auth 1.7.25 integra sempre a configuração por e-mail. A adesão é individual. O instalador confirma a senha, recebe uma chave manual ou QR gerado no navegador e comprova um TOTP. Até essa confirmação o MFA permanece inativo. A reserva da configuração pertence à sessão que iniciou o fluxo e expira em cinco minutos. Após abandono, é preciso reiniciar e usar a nova chave. Os dez códigos de recuperação são apresentados depois da confirmação e podem ser copiados voluntariamente.

A senha correta de uma conta com MFA produz um desafio temporário de cinco minutos. A resposta pública contém apenas o indicador de segundo fator. A biblioteca elimina a sessão preliminar e entrega a sessão completa após a prova. A rota rejeita desafios expirados antes de consumir códigos de recuperação. O login ignora cookies de confiança anteriores. A recuperação de senha e a confirmação de e-mail continuam sem iniciar sessão automaticamente. [Plugin de dois fatores](https://better-auth.com/docs/plugins/2fa)

TOTP usa seis dígitos, períodos de 30 segundos e a tolerância nativa de um período adjacente. Uma reserva atômica de 90 segundos por titular e código reduz reuso entre operações. O identificador da reserva usa HMAC com o segredo do servidor. A biblioteca cifra o segredo do autenticador e a coleção de códigos no banco. O consumo de um código compara a versão armazenada antes de substituí-la. Regenerar exige sessão, senha atual e nova prova do segundo fator na mesma requisição e invalida a lista anterior. Desativar exige os mesmos controles. Quem perder o autenticador e todos os códigos fica sem acesso pelo fluxo local, mesmo após redefinir a senha. O LAS não oferece exceção administrativa.

O controle nativo limita o desafio a cinco tentativas e mantém proteção por conta e por caminho. O painel limita ações autenticadas a 20 por minuto por titular. A ausência de IP confiável implica que o limite nativo por caminho pode afetar outros usuários. Os segredos de configuração e códigos são mantidos no estado da página apenas durante a apresentação. A API responde com no-store. O modo Easy Auth segue com a identidade do provedor externo.

## Gerenciamento das sessões

Em Configurações → Segurança da conta e sessões, a lista mostra criação, atualização, indicação da sessão corrente e uma descrição aproximada do navegador baseada no User-Agent. O servidor deriva o titular da sessão autenticada, resolve o ID selecionado dentro da lista própria e usa o token somente internamente ao chamar a revogação nativa. O usuário pode encerrar uma sessão ou todas as outras, com confirmação. [Gestão de sessões](https://better-auth.com/docs/concepts/session-management)

## Banco, compatibilidade e reversão

O preparador existente usa o lock de migração e chama getMigrations do Better Auth. O plugin adiciona o indicador twoFactorEnabled ao usuário e a tabela twoFactor com chave cifrada, códigos cifrados, vínculo do usuário, confirmação e campos de bloqueio. O complemento PostgreSQL garante unicidade do fator por titular. Ao mudar o estado do MFA, um trigger remove sessões e provas pendentes ligadas ao usuário na mesma transação da mudança. O plugin emite uma nova sessão para o titular após a operação. Uma mudança do hash de senha também invalida provas pendentes do titular. O caminho usa CREATE OR REPLACE TRIGGER, disponível a partir do PostgreSQL 14. As chaves financeiras permanecem iguais. [Migrações do Better Auth](https://better-auth.com/docs/concepts/database)

Antes de qualquer publicação, confirmar versão, permissões para DDL e triggers, backup consistente do banco e recuperação separada da chave BETTER_AUTH_SECRET. Restaurar em destino isolado e conferir titulares, registros, sessões e desafio de uma conta MFA sintética antes de liberar tráfego. Para suspender novas adesões, conservar o plugin e a exigência de segundo fator de contas inscritas. Um binário anterior à T01.4 desconhece essa exigência. Em reversão, manter fechado o login local até dispor de versão compatível e reconciliar alterações posteriores ao backup. A migração local não atesta restauração de produção.

## Dependência e operação

qrcode-generator 2.0.4 (MIT) foi adicionado para converter localmente a URI nativa em QR. O pacote não declara dependências de execução. O módulo ESM distribuído ocupa 51.907 bytes antes da minificação. O QR é uma imagem de dados local e não passa por serviço remoto nem pelo otimizador de imagens. [Projeto do gerador](https://github.com/kazuhikoarase/qrcode-generator)

Segundo o responsável, a hospedagem paga na Azure está temporariamente suspensa por economia. O estado do banco e dos backups de produção segue sem confirmação. O incremento não alterou os workflows de publicação. Envio real de e-mail, MFA do Easy Auth e CI Linux com ZIP e OCR continuam sem validação nesta etapa.

## Evidências locais

| Comando ou ensaio | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Saída 0. Build com as rotas dinâmicas /api/security e /conta/seguranca. |
| `npm test` | 201 aprovados, zero falhas ou ignorados. |
| `npm run test:integration` | 3 cenários principais e 10 subtestes aprovados. A migração foi aplicada duas vezes sobre uma conta, sessão e lançamento sintéticos anteriores. Foram conferidos o titular, o estado financeiro, a revogação e o encerramento dos clusters. |
| `npm audit --omit=dev --audit-level=high` e `npm audit --audit-level=high` | Zero vulnerabilidades em ambas as árvores. |
| Chrome headless com HTTP interceptado | Em 390 e 1280 px, os componentes renderizaram o QR, aceitaram confirmação, exibiram e ocultaram códigos, encerraram outras sessões e concluíram o desafio do login. Sem rolagem horizontal nas telas verificadas. |

O ensaio dirigido inicial identificou que um desafio expirado podia chegar ao consumo do código de recuperação antes da rejeição final. A verificação antecipada de validade passou na regressão PostgreSQL, inclusive com duas tentativas concorrentes do mesmo código. No ensaio de interface, o QR passou a usar uma imagem inline direta. Os testes de navegador usaram respostas sintéticas; os contratos de banco e autenticação foram exercitados na integração. A lista de arquivos do ZIP passou a incluir os módulos de migração e de e-mail exigidos pelo preparador.
