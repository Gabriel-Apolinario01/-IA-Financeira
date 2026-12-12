# Dívida técnica e manutenção

| Prioridade | Evidência no SHA auditado | Consequência e intervenção |
|---|---|---|
| P1 | `lib/repository.ts:28,114–119`, recibos e estado compartilham 2.000.000 bytes | Muitas edições de um único lançamento também acumulam recibos. Separar armazenamento e definir janela de idempotência antes de ampliar importação. |
| P1 | `lib/finance.ts:93–106`, cenário sintético reproduzido | Estorno legítimo no mês seguinte fica sem vínculo. Aceite e regra contábil em FINANCIAL-ENGINE. |
| P1 | `lib/imports.ts`, `sameFile`, `externalId`, conta e formato | Protege a mesma origem. PDF e OFX podem descrever a mesma compra. Modelar relação de evidências preservando duas compras iguais reais. |
| P2 | FinanceApp ocupa 59.368 bytes no checkout e coordena navegação, diálogos, relatórios, exportação e consentimentos | Separar uma feature por vez com snapshot/regressão de permissões, foco e totais. |
| P2 | `commands.ts` concentra validadores e mutações; `imports.ts:143` despacha importação e comandos | Criar contratos específicos a partir de chamadas reais. Hoje o cast da rota não valida por si só. Proteger o comportamento no domínio antes de extrair. |
| P2 | `lib/document-offers.ts` guarda até 1.024 ofertas em memória por dez minutos | Reinício ou outro worker exige nova leitura. Informar expiração primeiro; medir frequência antes de adotar armazenamento compartilhado. |
| P2 | `lib/finance.ts` procura original de estorno e movimentos de meta em coleções; leitura integral do snapshot | Medir lotes com estornos e várias metas antes de indexar. A medição de despesas simples não cobre o pior caso. |
| P3 | `lib/connector-context.ts` e `connectors.ts` não fazem parte do caminho PG mostrado no diagrama | Verificar consumidores externos e imports indiretos antes de retirar código legado. |
| P3 | Inspeção de imports relativos em 125 arquivos de app/lib/components/hooks, 118 arestas | document-table importa o tipo DocumentDraft e document-drafts usa a tabela em runtime. A aresta de retorno é apagada na compilação. Análise lexical não cobre imports dinâmicos, aliases e reexports. |

Tratar exceções de domínio e de infraestrutura separadamente. A API sanitiza exceções desconhecidas em 503. Revisar se os erros esperados de validação mantêm status útil. A seleção compartilhada entre seleção individual, em massa e confirmação em `document-review.ts` é um limite já testado que vale preservar. As restrições de autorização e custos estão em [SECURITY](SECURITY.md).
