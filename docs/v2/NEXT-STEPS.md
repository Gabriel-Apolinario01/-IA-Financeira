# T01 · Segurança e Clean Code

**T01.5 · 06/12/2026.** A Central de privacidade concentra uma responsabilidade antes no FinanceApp. O trabalho local cobre escolhas de IA, exportação e exclusão transacional no modo e-mail. CI Linux, configuração real do Easy Auth, entrega de e-mail e restauração de produção seguem como verificações externas. [Relatório de privacidade](T01-05-PRIVACY.md)

**DEV-01 Ultimate.** A T01.5 tem uma especificação fornecida em conversa, sem cópia integral versionada na base T01.4. Retome a partir da especificação original ou solicite seu fornecimento antes de implementar. Consulte o [fluxo de trabalho e validação](DEV-01-CODEX-OPTIMIZATION.md).

**T01.4 · 04/12/2026.** A hospedagem Azure está suspensa por economia, conforme informado pelo responsável. Antes de planejar reativação, confirmar banco, backup restaurável e compatibilidade do PostgreSQL e executar o CI Linux. [Procedimento de migração e reversão](T01-04-MFA-SESSIONS.md)

**T01.3 · 03/12/2026.** O fluxo local de recuperação e verificação dispõe de transporte simulado nos testes. As pendências operacionais são aprovar um provedor, configurar o remetente e validar entrega antes de propor obrigatoriedade para a base existente. A validação do ZIP no CI Linux permanece pendente. [Estratégia de ativação](T01-03-EMAIL-RECOVERY.md)

**T01.2 · 03/12/2026.** A [revisão de autenticação e sessões](T01-02-AUTH-SESSIONS.md) cobre os contratos de acesso por e-mail e as guardas locais do Easy Auth. A verificação do ZIP Linux da T01.1 e a confirmação da fronteira de confiança na Azure permanecem pendentes. Recuperação de conta e direitos do titular ficam para incremento posterior.

**Situação em 03/12/2026.** As correções de dependências, as duas auditorias e a regressão local dos itens 1–4 foram concluídas na [T01.1](T01-01-DEPENDENCIES.md). A execução do workflow no Linux ainda precisa confirmar o ZIP com PostgreSQL e OCR. O roteiro original segue abaixo.

**Primeiro incremento executável: corrigir o lockfile das ferramentas de desenvolvimento e tornar visível a auditoria completa no CI.** O gate atual de runtime deve continuar independente. A main passa nos 197 unitários e na integração; o pacote crítico chega pelo ESLint no Windows. O escopo da T00 foi só documentar.

1. Em branch futura própria a partir da main atual, capturar novamente SHA, versões, npm ls e advisories de cross-spawn, brace-expansion, browserslist e js-yaml. Vincular cada remediação à árvore instalada. Registrar também moderados/baixos.
2. Preferir atualização compatível dos pais e transitivas no lockfile; evitar major ou override sem demonstrar necessidade. Usar instalação limpa e comparar o diff de lock e scripts de instalação no Windows/Linux. Não executar correção forçada indiscriminada.
3. Na verificação de PR, mostrar auditorias de runtime e completa. Definir responsável, justificativa e vencimento para eventual exceção. Aceite: zero crítico/alto sem tratamento explícito; PR que falha não publica.
4. Rodar typecheck, lint, unitários, integração PostgreSQL com dois titulares, build e smoke do ZIP Linux/OCR. Aceite: preservar os 197 cenários e uma integração; documentar variações de contagem e novas regressões. Confirmar que o ZIP não contém as dependências de desenvolvimento.
5. Próxima fatia: revisar sessão, recuperação, consentimentos e escopo de exclusão. Especificar recuperação com e-mail falso local, expiração, resposta uniforme e revogação. Separar identidade, workspace e dados auxiliares, documentar retenção de backups. Não contratar e-mail na validação.
6. Extrair uma responsabilidade de FinanceApp (por exemplo perfil/consentimentos) depois de testar o fluxo atual. Manter mesmas rotas, teclado, revisão, exportação e modo offline de regras. Não iniciar refatoração geral antes dessa evidência.

**Riscos e rollback.** Mudança transitiva pode afetar binários nativos e ecossistema ESLint. Reverter o commit de remediação no ambiente de desenvolvimento, conservar o lock anterior e documentar a exposição residual. Para contratos de autenticação/migração, usar apenas banco efêmero e cópia restaurável na fase de ensaio. Critérios externos de e-mail, backup e infraestrutura requerem decisão do responsável. Nenhuma ação operacional ou pagamento é consequência automática da revisão.

## INT-02 · Pendências do protótipo e do prompt mestre

A próxima etapa de produto deve especificar a jornada visual de conexão, sincronização, estados de falha e revogação, além de identificar claramente demonstração, teste autenticado, Sandbox e produção. O prompt mestre deve definir origem, consentimento específico e tratamento de agregados mistos e memória. A especificação fornecida para INT-02 não contém outras telas ou texto integral do prompt. Esses itens ficam no backlog sob a numeração vigente, sujeitos a revisão de produto. [Consolidação](INT-02-CONSOLIDATION.md)
