# Progresso da T00 em 03/12/2026

| Incremento | Entrega e limite |
|---|---|
| T00.1 Estado e baseline | Fetch, worktree isolado, issues/PRs, histórico de CI, dependências e comandos locais documentados. Auditoria completa com alertas segue aberta para T01. |
| T00.2 Histórias | 100 histórias transcritas do quadro acadêmico, 17 UX e 8 OF. A matriz dá escopo de evidência e decisão a cada ID. |
| T00.3 Referências | Oito repositórios consultados por commit, arquivos e licença. Propostas conceituais e custos de adoção documentados. |
| T00.4 Técnica e governança | Arquitetura atual/proposta, falha de estorno reproduzida, limites do agregado, segurança, custos e contratos bancários. Capacidade real, custos privados, aceite jurídico e restauração dependem do responsável. |
| T00.5 Usabilidade | Oito tarefas em duas larguras; quatro operações sintéticas salvas e recarregadas em ambas. Evidência de fluxo e persistência local. Pesquisa com pessoas permanece futura. |
| T00.6 Consolidação | Índice, matriz CSV/Markdown, decisões, roadmap, especificação da T01 e instruções permanentes ao agente. Mudanças restritas à documentação. |

**Estado:** auditoria documental pronta para revisão. Tratar a exposição da cadeia de desenvolvimento antes de considerar o gate de segurança aprovado. Permanecem fora da comprovação local a operação atual no Chile, Groq real, contratos ativos, custo efetivo, backup restaurável, saúde financeira de usuários e métricas de retenção. Nenhuma credencial externa é necessária para revisar a entrega. A retomada começa em [NEXT-STEPS](NEXT-STEPS.md).

Sugestão de commit para o responsável: `docs: auditar a base do LAS e consolidar o roadmap 2.0`.

## T01.1 · 03/12/2026

Auditoria completa passou de 13 pacotes afetados para zero. A auditoria de produção também retornou zero. Lint, TypeScript, 197 unitários, uma integração PostgreSQL local e build aprovados. Auditoria completa incluída no CI. A confirmação do ZIP Linux com OCR aguarda execução do workflow. [Relatório do incremento](T01-01-DEPENDENCIES.md)

## T01.2 · 03/12/2026

Troca de senha revoga sessões anteriores, logout confirma a revogação e os endpoints públicos omitem tokens no JSON. A cota global e a individual são reservadas juntas. Lint, TypeScript, build, 199 unitários e o cenário PostgreSQL com três subtestes passaram localmente. O cluster Windows encerrou automaticamente. A verificação Linux da T01.1 segue pendente. [Relatório do incremento](T01-02-AUTH-SESSIONS.md)
