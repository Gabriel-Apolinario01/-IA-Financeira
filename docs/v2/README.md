# FinPilot · Auditoria geral e evolução do produto

[Estado da entrega](ENTREGA-FINPILOT.md) · [Execução local no Windows](LOCAL-FINPILOT.md) · [Consolidação e Open Finance](CONSOLIDACAO-OPEN-FINANCE.md) · [Contas, importação e administração](EXPERIENCIA-CONTAS.md). A linha de base abaixo continua sendo o registro da auditoria original, então denominada LAS 2.0.

**Base auditada em 03/12/2026:** `origin/main` em `c7b77b967f93fb814e9cd75223595b7cdc0e0c38`. A aplicação passou em 197 testes unitários e uma integração PostgreSQL. A primeira ação recomendada é tratar os alertas críticos e altos nas ferramentas de desenvolvimento. A próxima decisão de domínio é como representar estornos entre meses antes de importar dados bancários.

| Documento | Pergunta que responde |
|---|---|
| [Estado do projeto e histórico](AUDIT.md) | O que está integrado e quais critérios das issues #3, #4 e #5 ainda estão abertos? |
| [Matriz de histórias](USER-STORIES.md) e [CSV integral](USER-STORIES.csv) | Qual o estado, a evidência, o aceite proposto e o destino de cada uma das 125 histórias? |
| [Baseline](TEST-BASELINE.md) e [plano de testes](TEST-PLAN.md) | O que passou, o que falhou e como testar as mudanças seguintes? |
| [Arquitetura](ARCHITECTURE.md) e [dívida técnica](TECHNICAL-DEBT.md) | Como a interface chega ao banco e onde uma alteração tem maior risco? |
| [Motor financeiro](FINANCIAL-ENGINE.md) e [migração](DATA-MIGRATION.md) | Quais regras protegem os totais e como evoluir a persistência sem duplicá-los? |
| [Segurança e identidade](SECURITY.md) | Quais controles foram testados e quais dependem do administrador? |
| [Usabilidade](USABILITY.md) | Como oito perfis chegam ao primeiro valor em desktop e celular? |
| [Open Finance](OPEN-FINANCE.md) e [custos](COSTS.md) | Quais condições técnicas, comerciais e jurídicas precedem um piloto? |
| [AI Gateway](AI-GATEWAY.md) | Como manter cálculo, consentimento e educação separados de inferência externa? |
| [Desempenho](PERFORMANCE.md) | O que foi medido e o que ainda requer observação? |
| [Pesquisa comparativa](REFERENCES.md) e [decisões](DECISIONS.md) | Quais padrões são aplicáveis e quais mudanças foram adiadas? |
| [Roadmap](ROADMAP.md), [progresso](PROGRESS.md) e [T01](NEXT-STEPS.md) | Em que ordem avançar, com quais dependências e critérios de aceite? |
| [Consolidação INT-02](INT-02-CONSOLIDATION.md) | Como recuperar a T01.5, conferir o contrato bancário e reproduzir as verificações locais? |
| [Instruções aos agentes](../../AGENTS.md) | Quais cuidados devem continuar nos próximos incrementos? |

As conclusões distinguem código inspecionado, teste sintético, CI histórico e operação verificada. Os relatórios de entregas anteriores permanecem como registros datados. Nenhum resultado local representa homologação atual do Azure ou validação com usuários reais.
