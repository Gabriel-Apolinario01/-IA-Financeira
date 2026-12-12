# Migração incremental e recuperação

`workspaces` tem PK owner_id, generation, revision, state_json TEXT, processed_json TEXT e datas textuais. `rate_limits` tem chave (owner_id,bucket). Better Auth mantém suas tabelas em esquema criado pelo migrador. A aplicação lê e regrava o agregado; validação referencial de metas, dívidas e estornos mora no domínio. CAS por versão/geração e hash canônico do comando protegem concorrência e replay. O teto combinado com recibos é de 2 MB, há limite de 100 lotes e valores monetários controlados. Um índice no texto não resolveria o crescimento do agregado nem consultas por conta e data.

**Alternativas.** Manter JSON para perfil inicialmente reduz migração. Migrar apenas para JSONB melhora consultas, mas mantém contenção, recibos e vínculos da mesma linha. Recomenda-se normalizar movimentações e origens antes de sincronização recorrente. Até o corte, o agregado continua canônico. Projeções paralelas são reconstruíveis e nunca recebem edição independente.

1. Fixar contrato e corpus sintético incluindo registros sem nature e origens revertidas. Definir competência, chaves e regra de conflito antes do SQL.
2. Criar entidades aditivas de conexões, contas, movimentos, snapshots de saldo, cartões, faturas, consentimentos, jobs, eventos e reconciliações somente quando usadas. Usar FKs compostas por titular e ID, índice (titular, conta, data) e unicidade de evento externo por conexão/origem. Guardar identificador do lançamento original e a linhagem.
3. Copiar por titular em lotes com checkpoint da revisão. Comparar quantidades, centavos, datas, estornos e metas por mês. Calcular hash de representação normalizada e guardar divergências sem valores pessoais no log.
4. Em uma transação, aplicar comando na fonte canônica e atualizar projeção/outbox. Reprocessar idempotentemente após falha. Rejeitar overflow ou evento tardio que tente reativar autorização revogada.
5. Fazer leitura sombra com amostras sintéticas. Cortar por titular e registrar versão. Preferir pausa curta por titular para reconciliar última revisão. Após corte, aceitar escrita somente na nova fonte, com projeção legada compatível durante a janela de retorno.
6. Rollback de leitura é seguro até a primeira escrita exclusiva no novo formato. Depois disso exige replay reverso validado ou contenção de escrita; retornar binário antigo sem reconciliar pode perder dados. Conservar backup restaurável e registrar intervalo coberto. Não excluir tabelas nem recibos no corte.

Critérios de saída: duas contas isoladas, repetição e entrega fora de ordem, recálculo centavo a centavo, teste real de restauração em destino separado e erro de reconciliação igual a zero na amostra. `prepare-azure-db.mjs` usa advisory lock e SQL de criação idempotente; a inicialização atual não prova reversibilidade de uma migração futura. RPO/RTO, retenção, acesso privilegiado, capacidade e política PITR exigem evidência do administrador. Não foram executadas operações de infraestrutura.

A T01.5 acrescenta vínculos derivados de titular nas linhas de workspace e cota da autenticação por e-mail. Valide a integridade referencial de uma cópia isolada antes da migração. Ao restaurar, reaplique exclusões e revogações posteriores à cópia antes de reabrir o acesso. [Procedimento de privacidade](T01-05-PRIVACY.md)

## INT-02 · Metadados e retomada

A migração do workspace acrescenta marca de obrigação bancária, perfil, UUID do armazenamento, fase de encerramento e visão restrita da geração. A migração bancária acrescenta revogação, janela do token, unicidade composta de referência e titular e políticas de linhas. Investigue divergências de titular antes da chave composta. Configure o papel de runtime e o perfil da base antes de habilitar o Next. [Procedimento e limites](INT-02-CONSOLIDATION.md)
