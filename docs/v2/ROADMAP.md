# Roadmap oficial do LAS 2.0

| ID e etapa | Incrementos em ordem | Dependência e critério de saída |
|---|---|---|
| T00 · Auditoria geral | Baseline, backlog, arquitetura, jornada, riscos e custos | Revisar achados e limites desta pasta. |
| T01 · Segurança e Clean Code | 1. Dependências/CI; 2. Contratos e acesso; 3. Direitos e recuperação; 4. Separação de uma feature com regressão | Base T00. Tratar os quatro pacotes críticos/altos, evidenciar isolamento e política de direitos. [Especificação](NEXT-STEPS.md) |
| T02 · Onboarding e usabilidade | 1. Entrada vazia e aproximações; 2. Caminhos manual e por arquivo; 3. Acessibilidade | T01 nos caminhos alterados. Primeiro diagnóstico sem anexos, meta de até 2 minutos em teste com pessoas. |
| T03 · Motor financeiro 2.0 | 1. Semântica de posição/competência; 2. Estornos, cartões e transferências; 3. Origem/conciliação e evolução do armazenamento | Testes de regressão por centavo. Nenhuma duplicidade nos cenários da matriz, rollback e comparação de saldos. |
| T04 · Automação de registros | 1. Registro rápido; 2. Recorrências; 3. Regras por usuário e revisão de documentos | T02 + T03. Reduzir digitação e preservar correção humana/idempotência. |
| T04B · Open Finance Sandbox | 1. Mock local; 2. Adaptador fictício; 3. Eventos, revogação e reconciliação | **T01 + T03 obrigatórias**. Origem, titular, consentimento, assinatura/autenticação, cota e bloqueio de saída para IA. Autorização prévia para credenciais/condições externas. |
| T05 · Planejamento proativo | 1. Vencimentos e posição inicial; 2. Previsão diária e alertas; 3. Fechamento semanal/mensal | T03 e recorrências disponíveis. Explicitar premissas, períodos e dados ausentes. |
| T06 · Inteligência artificial 2.0 e AI Gateway | 1. Operações tipadas; 2. Política de origem/finalidade; 3. Explicação contextual | T01 e T03; para dados bancários, gate T04B e restrição de compartilhamento. Fallback e teste de bloqueio de agregados mistos. |
| T07 · Experiência e retenção | 1. Experimentos consentidos; 2. Notificações opt-in; 3. Retorno e ajuste de jornada | Medir benefício para usuário antes de gamificação; metas D7/D30 e compreensão. |
| T08 · Open Finance em produção e expansão comercial | 1. Viabilidade; 2. Contratos e auditoria; 3. Piloto controlado e contingência | **Aprovação financeira, jurídica, contratual, operacional e de segurança**, mais consentimentos, suporte, restauração e monitoramento. Conclusão das etapas anteriores não autoriza produção. |

P0 reservado a perda de dados ou falha grave demonstrada; nenhum P0 de produção foi comprovado nesta auditoria. P1 cobre integridade, governança e atrito decisivo. P2 agrupa melhorias com evidência técnica; P3 e P4 aguardam valor demonstrado. A matriz preserva prioridades históricas e traz proposta independente por história.
