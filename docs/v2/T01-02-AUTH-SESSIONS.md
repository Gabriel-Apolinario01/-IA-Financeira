# T01.2 · Autenticação e sessões

Revisão de 03/12/2026 na branch `v2/t01-02-autenticacao-sessoes`, base `72c7b51c9509a2bc0cdacbfc471a1b3f07d89c63`. Better Auth 1.7.25 (MIT), adaptador PostgreSQL existente. A revisão considerou as implementações instaladas de sign-in, sign-up, sign-out, get-session, change-password, do adaptador interno, dos cookies e do limitador. [Referência oficial para troca de senha](https://better-auth.com/docs/authentication/email-password#update-password)

## Proteções existentes

- Better Auth gera um token aleatório a cada login, mantém a sessão no PostgreSQL e verifica a assinatura do cookie e a expiração da linha no banco. A senha passa pelo hash nativo da biblioteca. O LAS aceita senhas de 12 a 128 caracteres.
- A sessão persistente tem validade de sete dias e pode ser renovada após um dia. O endpoint de sessão encaminha o novo cookie quando há renovação. Leituras internas de contexto consultam o banco e não encaminham cookies ao navegador. O cache de sessão em cookie está desativado.
- A origem configurada determina os atributos HttpOnly, SameSite=Lax e Path=/, com Secure e prefixo de segurança em HTTPS. HTTP é admitido apenas em loopback. A rota limita tamanho, exige JSON e valida a origem de escritas. O framework restringe os métodos exportados.
- As rotas de estado, comandos, diagnóstico, classificação, documentos, chat e conta obtêm o titular de authenticatedContext. A chave existente de e-mail continua derivada do ID da sessão. No Easy Auth, o LAS exige modo app-service, ambiente habilitado, provedor e tenant configurado. O isolamento desse modo depende também de a plataforma controlar os cabeçalhos de identidade.

## Lacunas e decisões

| Evidência na base | Correção ou decisão |
|---|---|
| A resposta bruta da biblioteca incluía o token em operações bem-sucedidas. A interface de login consome o status e o cookie. | A rota devolve confirmação e preserva os cookies. A consulta de sessão retorna apenas ID e nome do usuário e expiração, ou null. Os erros públicos são genéricos, com status e prazo de nova tentativa quando aplicável. |
| A troca de senha nativa exige sessão e senha atual, mas a revogação dependia de um campo opcional do cliente. | O servidor exige a opção nativa revokeOtherSessions. O titular recebe novo cookie e todas as suas sessões anteriores perdem acesso. A identidade financeira é preservada. |
| A biblioteca captura falha de exclusão no sign-out e pode responder sucesso. | As duas rotas de saída por e-mail confirmam a revogação usando o cookie original, sem renovação. Falha de confirmação devolve 503 e permite tentar novamente. |
| Os contadores de autenticação eram cobrados separadamente. Uma recusa individual comprometia a cota compartilhada. | A mesma operação de contagem agora reserva ambas as cotas numa transação PostgreSQL. A recusa desfaz a reserva. O prazo de Retry-After corresponde ao restante da janela. Permanecem 15 tentativas por identidade normalizada/HMAC por 15 minutos e 60 globais por minuto. A camada nativa também aplica limites por caminho, incluindo 30 logins e 10 cadastros por minuto. Nenhuma cota usa X-Forwarded-For. |
| A allowlist só especificava caminhos. O parser do Easy Auth podia lançar exceção para um principal JSON nulo. | A rota explicita GET para consulta e POST para mutações, com 405 e Allow. Um principal nulo é tratado como não autenticado. |

## Testes e limites

Os testes existentes já cobriam login correto e incorreto, falta de sessão, cookie inválido, logout, origem divergente, endpoint fora da lista e isolamento de dois titulares. A integração agora compara os erros de login de conta ausente e senha incorreta, verifica emissão de nova sessão mesmo com cookie prévio, renovação e expiração no banco, métodos, troca de senha, isolamento das cotas e indisponibilidade do armazenamento de sessões. O teste de cota posiciona contadores sintéticos no limite, sem carga artificial. Os novos unitários verificam atributos efetivos dos cookies em HTTP/HTTPS e os requisitos de confiança do Easy Auth.

No Windows, embedded-postgres encerrava a árvore com taskkill, com um filho órfão observado na T01.1. O teste usa initdb do pacote e pg_ctl para iniciar e parar exatamente o diretório UUID criado pela execução, com espera limitada. A conexão usa loopback, e o encerramento ocorre mesmo se o fechamento do pool falhar. O caminho Linux continua usando o ciclo nativo da biblioteca.

O cadastro mantém login imediato. Cadastro novo e duplicado continuam distinguíveis pelo status e pela emissão de cookie, mesmo com erro genérico. O login negativo tem status e corpo equivalentes e a biblioteca também calcula hash para conta ausente. Equivalência de tempo não foi medida. Várias identidades ainda podem atingir o teto compartilhado, e uma identidade pode esgotar sua própria janela. Dimensionamento em produção e isolamento de cabeçalhos na borda Azure dependem de validação operacional. O ZIP Linux com PostgreSQL e OCR da T01.1 continua pendente no GitHub Actions.

Arquivos de implementação: `app/api/auth/[...all]/route.ts`, `app/api/logout/route.ts`, `app/api/_shared.ts`, `app/azure-auth.ts`, `lib/auth.ts`, `lib/azure-postgres.ts` e `lib/repository.ts`. Cobertura em `tests/auth-policy.test.ts` e `tests/integration/auth-postgres.test.ts`. Registros em PROGRESS, SECURITY, NEXT-STEPS e neste relatório. O incremento conserva o schema e o lockfile.

## Resultados locais

| Comando | Resultado |
|---|---|
| `node --import tsx --test tests/auth-policy.test.ts` | 2 testes direcionados aprovados. |
| `npm run lint` e `npm run typecheck` | Ambos passaram, inclusive após o ajuste final no teste Windows. |
| `npm test` | 199 aprovados em 129,0 s, incluindo os 197 da baseline. Zero falhas, ignorados ou cancelados. |
| `npm run test:integration` | Cenário principal e 3 subtestes aprovados. Cenário em 15,4 s, runner em 85,4 s, saída 0. |
| `npm run build` | Next 16.4.6 com webpack, 5/5 páginas geradas, saída 0. |

Um ensaio intermediário de pg_ctl ficou aguardando um pipe após a inicialização. O cluster desse ensaio foi parado pelo diretório exclusivo e o teste terminou com ECONNREFUSED. A versão final usa a saída do processo de controle com stdio ignorado. Na nova execução, o log confirmou a parada do servidor, o arquivo postmaster.pid foi removido e o runner terminou sem intervenção. Os avisos genéricos da biblioteca durante o subteste de indisponibilidade eram esperados. Dependências permaneceram iguais, dispensando reinstalação e nova auditoria npm.
