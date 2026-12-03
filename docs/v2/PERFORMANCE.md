# Desempenho e capacidade

| Medida observada | Resultado e condições |
|---|---|
| JavaScript emitido | 32 arquivos .js em .next/static/chunks, 1.192.127 bytes somados sem compactação, build Windows/webpack. Inclui chunks de rotas diferentes. Não equivale a transferência da primeira página. |
| Cálculo monthMetrics | Node 24.15.0, estado sintético de despesas simples de R$ 99 no mesmo mês. Uma chamada de aquecimento, 20 medições por tamanho. Para 100/1.000/5.000 linhas, p50 = 0,26/1,00/2,89 ms e p95 por ordem = 0,78/2,41/5,23 ms. Não cobre estornos, serialização, concorrência ou IO do banco. |
| Jornadas locais | Chrome headless, build local, demo vazia, navegação automatizada. Abertura de telas e formulários medida em USABILITY. Não representa tempo de decisão humana. |
| CI | Execução push em 22/11/2026 durou 107 s; dispatch com publicação histórica durou 267 s. [Push](https://github.com/Gabriel-Apolinario01/-IA-Financeira/actions/runs/45062367641) · [Dispatch](https://github.com/Gabriel-Apolinario01/-IA-Financeira/actions/runs/45062639379) |
| OCR | Smoke Linux histórico registra OCR de PDF sintético e mede tempo/RSS com /usr/bin/time. Concorrência por processo 2, timeout 45 s. São limites, não resultados de capacidade. |

**Plano de medição.** Em build local, testar tela vazia e populada com cache frio/quente a 390 e 1360 px, cinco repetições por configuração. LCP alvo ≤2,5 s, INP ≤200 ms, CLS ≤0,1; Lighthouse Performance ≥90, Accessibility ≥95 são metas preliminares. Identificar o elemento LCP, observar interações e deslocamentos, e validar p75 real somente com telemetria consentida e amostra adequada. Não foram medidos Core Web Vitals, Lighthouse ou retenção em produção.

Cronometrar APIs (incluindo p95), separar SQL, serialização e fila. Medir custo de gravar 50%, 90% e 99% do limite do agregado e conflito de revisão. Para OCR separar imagens digitalizadas, PDFs com texto e mistos; registrar CPU, RSS do processo filho e tempo por página a 1 e 2 leituras, depois rejeição de excedentes. Testar sem rede com fixtures locais. Contabilizar apenas volume/tokens agregados em transporte simulado até orçamento e consentimento. Sem aumentar pool, cache ou instâncias antes dos resultados.
