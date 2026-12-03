# Custos e condições de operação

Consulta de páginas públicas em 03/12/2026. O LAS não contratou nem iniciou trials nesta auditoria. O preço do contrato real, impostos, franquia, SLA, excesso, estornos e definição de conexão ativa exigem proposta escrita. Uma pessoa pode autorizar mais de um banco, revogar, reautorizar e ter várias contas sob o mesmo vínculo. O que é faturável depende do contrato.

| Componente | Unidade de planejamento | Decisão |
|---|---|---|
| Azure App Service Chile e PostgreSQL | Horas e tamanho de instância, armazenamento, backups, rede e observabilidade | Sem acesso a fatura, SKU e retenção. Levantar histórico do responsável; não extrapolar custo do repositório. |
| OCR/PDF | CPU, RSS nativo e concorrência por documento/página | Processamento local evita tarifa por inferência mas ocupa o App Service. Benchmark antes de comprar worker. |
| Groq | Requisições, tokens de entrada/saída e política por modelo | Configuração opcional. Quota gratuita não é garantia de custo futuro. Orçamento diário, fallback e bloqueio em caso de cota insuficiente. Não se mediu consumo externo. |
| Pluggy Dados | Página pública anuncia a partir de R$ 2.500/mês e excedente por requisição. Trial anunciado de produção por 15 dias. | Obter franquia por recurso, recorrência e suporte ao Sandbox separado. Não basear orçamento comercial em pacote histórico de 500 conexões. [Preços Pluggy](https://www.pluggy.ai/precos) |
| Belvo | Sandbox gratuito para avaliação e plano Launch anunciado a R$ 1.500/mês. Demais condições sob consulta. | Confirmar se agregação Brasil desejada, volume, sincronização recorrente, suporte e auditoria estão incluídos. [Preços Belvo](https://belvo.com/pt-br/planos-precos/) |

**Cenários de capacidade, sem cotação.** Se cada autorização mantiver um vínculo e cada vínculo exigir uma sincronização por dia, 100 pessoas × 1 banco = 100 vínculos e aproximadamente 3.000 ciclos/30 dias; 250 × 2 = 500 e 15.000 ciclos; 500 × 3 = 1.500 e 45.000 ciclos. Um ciclo pode envolver várias páginas, contas e recursos e pode atingir limites operacionais. Medir distribuição e mudanças por página antes de converter ciclos em requisições. Cenário de 500 vínculos também poderia representar 500 pessoas com uma instituição cada.

Para T08, estimar custo total mensal = infraestrutura + provedor fixo + excedentes por recurso + atendimento + segurança, auditoria e jurídico. Dividir por usuários pagantes ativos e simular baixa adesão, três bancos por pessoa e maior retenção de dados. Avaliar se o preço do produto comporta margem após esses custos e se existe vantagem demonstrada sobre entrada manual. Sem cotação, hipótese de receita e autorização formal, T08 permanece fechada.
