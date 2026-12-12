# T01.3 · Recuperação de senha e verificação de e-mail

Base `baa841be033882603e6aef93143bd315e8e447ca`, branch `v2/t01-03-verificacao-recuperacao`. Contratos conferidos no Better Auth 1.7.25 (MIT), incluindo as rotas instaladas de senha e verificação, o adaptador interno e a transação de atualização de credencial. [Senha](https://better-auth.com/docs/authentication/email-password) · [E-mail](https://better-auth.com/docs/concepts/email) · [Opções](https://better-auth.com/docs/reference/options)

## Funcionamento

O LAS oferece recuperação, redefinição, verificação e reenvio a partir do login por e-mail. Better Auth gera e valida as provas. O adaptador em `lib/transactional-email.mjs` recebe o destinatário, monta assunto e texto em português e entrega somente esses três campos ao transporte. Os links usam a origem validada de BETTER_AUTH_URL. O único transporte implementado é uma função injetada nos testes, com caixa de entrada em memória privada ao processo.

| Operação | Contrato |
|---|---|
| Solicitar recuperação | POST request-password-reset. Para endereços válidos, conta existente e ausente recebem a mesma confirmação. O servidor aplica um piso de 500 ms às respostas aceitas. |
| Redefinir | POST reset-password com token e nova senha de 12 a 128 caracteres. Prova nativa com validade de 30 minutos e identificador armazenado sob hash. A transação consome a prova, altera a credencial do mesmo usuário e revoga suas sessões. O retorno ao login exige a nova senha. |
| Solicitar verificação | POST send-verification-email. Com os fluxos ativos, há envio no cadastro e reenvio explícito. Tentativas de login não disparam mensagens. A consulta pública de solicitação não usa o cookie do navegador. |
| Confirmar | O link carrega uma página sem alterar estado. Após confirmação humana, o navegador faz POST verify-email com proteção de origem. Apenas o adaptador de rota chama internamente o GET nativo. Better Auth verifica a assinatura e a expiração de uma hora. Confirmar novamente um endereço já verificado é idempotente enquanto a prova é válida. A confirmação não inicia sessão. |

O token viaja no fragmento do link, fica em memória no formulário e é retirado da barra de endereço após a hidratação. Atualizar a página exige reabrir o link. As páginas de ação são dinâmicas e usam no-referrer. As respostas da API usam no-store. As novas rotas recusam query strings e redirecionamentos fornecidos pelo cliente. Somente o resultado da operação é devolvido. Falha de transporte gera um evento fixo sem payload e a solicitação mantém sua resposta genérica. A interface orienta a consultar o e-mail condicionalmente. O piso de tempo reduz diferenças observáveis e não garante equivalência sob latência arbitrária.

Recuperação e reenvio compartilham uma cota de três solicitações por identidade normalizada/HMAC a cada 15 minutos e 60 globais por minuto. O bucket de e-mail é separado do de login. As duas reservas são transacionais. O limitador nativo também restringe os respectivos caminhos. Cadastro e login mantêm os limites anteriores.

## Configuração e ativação

1. Manter `LAS_EMAIL_FLOWS=false` e `LAS_REQUIRE_VERIFIED_EMAIL=false` para o comportamento anterior. O modo Azure App Service continua com seu próprio provedor. Nenhum usuário é marcado como verificado por migração.
2. Antes de habilitar qualquer envio, aprovar provedor, remetente e domínio, custos, política de dados e retenção. Integrar o transporte no servidor, guardar credenciais fora do repositório e validar entrega, expiração, falhas e filtros de logs em ambiente autorizado. Implementar prazo de envio, monitoramento sem payload e estratégia de reenvio antes de produção.
3. Com transporte disponível, ativar primeiro somente LAS_EMAIL_FLOWS e reiniciar a aplicação. Usuários antigos mantêm o acesso e podem verificar voluntariamente. Na página de verificação, uma sessão pode consultar seu estado. Sem transporte, os fluxos permanecem indisponíveis e a interface não promete envio.
4. Após comunicar os usuários, validar a cobertura e aprovar a ativação, habilitar LAS_REQUIRE_VERIFIED_EMAIL e reiniciar. A configuração obrigatória sem transporte falha fechada. Sessões antigas não verificadas perdem acesso aos dados financeiros e à troca de senha até confirmação. A chave do titular, o schema e os registros financeiros são preservados. Desativar a obrigatoriedade retoma a política opcional, preservando endereços já confirmados.

O CI Linux com ZIP, PostgreSQL e OCR permanece pendente. Entrega em caixas reais, operação Azure e validação com usuários dependem de ensaios separados. Não houve alteração de dependências.

## Validação local · 03/12/2026

| Área | Arquivos da T01.3 |
|---|---|
| Configuração e servidor | `.env.example`, `lib/auth-config.mjs`, `lib/transactional-email.mjs`, `lib/azure-postgres.ts`, `app/api/_shared.ts`, `app/api/auth/[...all]/route.ts` |
| Interface | `app/login/page.tsx`, `app/login/conta/[action]/page.tsx`, `components/login-page.tsx`, `components/email-action-form.tsx` |
| Testes | `tests/email-delivery.test.ts`, `tests/integration/auth-fixture.ts`, `tests/integration/auth-postgres.test.ts`, `tests/integration/email-recovery.test.ts` |
| Documentação | Este relatório, PROGRESS.md, SECURITY.md e NEXT-STEPS.md em docs/v2 |

| Verificação | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck` | Ambos aprovados. |
| `npm test` | 201 aprovados, incluindo os 199 anteriores. |
| `npm run test:integration` | 2 cenários principais e 6 subtestes aprovados. Os clusters temporários usaram o ciclo de encerramento da T01.2. |
| `npm run build` | Next 16.4.6 com webpack, 5/5 páginas estáticas e rota dinâmica /login/conta/[action]. |
| Componente dos formulários no Chrome headless | Recuperar, redefinir, verificar e confirmar passaram a 390 e 1280 px com HTTP interceptado. O ensaio conferiu submissão, mensagem de sucesso, retirada do fragmento e ausência de rolagem horizontal. O primeiro ensaio isolado aguardou o botão até o timeout. A repetição corrigiu o ambiente do bundle de teste. |

As fixtures usam contas sintéticas e transporte em memória. A integração exerceu conta ausente, entrega simulada e falha de entrega, reenvio, cota, tentativa de redirecionamento e alteração indevida do estado verificado. Verificou expiração, rejeição de senha curta, uso único da recuperação, login com a nova senha, rejeição da antiga e revogação de duas sessões. Comparou o titular e o estado financeiro antes e depois. Na ativação obrigatória, uma sessão legada perdeu acesso às rotas de leitura, escrita e troca de senha até a confirmação.
