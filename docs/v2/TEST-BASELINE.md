# Baseline reproduzida em 03/12/2026

**Base** `c7b77b967f93fb814e9cd75223595b7cdc0e0c38`, worktree novo, Windows/PowerShell, Node v24.15.0, npm 12.2.0. Testes com fixtures fictícias e cluster PostgreSQL embedded em loopback. O comando de build usado foi o de package.json. Nenhum segredo de produção e nenhuma inferência real utilizados.

| Comando no worktree | Saída | Observação |
|---|---:|---|
| node --version / npm --version | 0 / 0 | Versões acima. |
| npm ci --no-audit | 0 | 632 pacotes em 51 s. Primeiro intento com rede restrita falhou (ENOTFOUND, saída 1). Retentativa permitida. npm 12 bloqueou postinstall de embedded-postgres/windows-x64, esbuild, tesseract.js e unrs-resolver. O ciclo de testes demonstrou funcionamento neste ambiente. |
| npm run lint | 0 | ESLint sem diagnóstico. |
| npm run typecheck | 0 | tsc --noEmit sem erros. |
| npm test | 0 | 197 aprovados, 0 falhas, 0 ignorados, 0 cancelados. 38,995 s reportados pelo runner. Inclui OCR real local com pixels sintéticos e transportes de IA simulados. |
| npm run test:integration | 0 | 1 aprovado, 0 falhas/ignorados/cancelados. Caso 11,001 s, runner 66,097 s. Cluster temporário em 127.0.0.1, porta de teste 55568. Primeira tentativa isolada não concluiu, foi interrompida. O teste executou no ambiente local permitido. |
| npm run build | 0 | Next 16.4.6, webpack, compilação 19,3 s, TypeScript interno 15,4 s. Geração 5/5, manifest com /, /login e rotas API. |
| npm audit --omit=dev --json | 0 | 0 alertas, todos os níveis. Primeira consulta sem rede falhou por DNS. |
| npm audit --json | **1** | **13 pacotes afetados**: 1 crítico, 3 altos, 7 moderados, 2 baixos. Mesma limitação inicial de DNS. Contagem de pacotes inclui efeitos transitivos, não equivale a 13 CVEs distintas. |

**Triagem.** Crítico: cross-spawn 7.0.6 no ramo eslint (npm ls); altos: brace-expansion, browserslist e js-yaml. Moderados: minimatch, @typescript-eslint/eslint-plugin, parser, type-utils, typescript-estree, utils e typescript-eslint. Baixos: @babel/core e esbuild. O workflow atual exige npm audit de runtime com corte high e o ZIP de produção é instalado com omit=dev; isso explica por que o CI histórico verde não cobre o alerta completo atual. T01 deve tratar ferramentas de CI/workstation e verificar novamente a cadeia e os advisories. [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [browserslist](https://github.com/advisories/GHSA-c83g-rgw3-j3cx) · [brace-expansion](https://github.com/advisories/GHSA-3jxr-9vmj-r5cp) · [js-yaml](https://github.com/advisories/GHSA-h67p-54hq-rp68)

## Cobertura e comparação

Node test/tsx cobre comandos, dinheiro, importação, idempotência, finanças por natureza, seleção, OCR, PDF, chat, educação e proteção da IA. A integração invoca rotas reais com Better Auth e PostgreSQL, separa duas contas fictícias e exercita origem, sessão, persistência, revisão e exclusão financeira. Consumo real de Groq depende de teste distinto. PR #6 documentou 174 unitários; PR #9, 197 e uma integração. A execução atual reproduziu 197 e uma integração na main. [CI Linux do PR #9](https://github.com/Gabriel-Apolinario01/-IA-Financeira/actions/runs/45060004501)

Versões declaradas: React 19.2.6, Next 16.4.6, Better Auth 1.7.25, TS 5.9.3, Decimal.js 10.6.0, Tesseract.js 7.0.0 com dados portugueses, PDF.js 6.5.438, Sharp 0.35.5, canvas nativo 1.1.1, Zod 4.6.7, Tailwind 4.2.1 e Driver.js 1.14.0. PG usa driver pg e schema financeiro explícito. Playwright Core 1.65.1 é dependência de desenvolvimento.

**Verificações complementares.** O parser recebeu textos sintéticos de cupom R$ 57,80, PIX R$ 45,90 e boleto R$ 1.234,56 com linha digitável. Retornou respectivamente um rascunho realizado de 5.780, realizado de 4.590 e previsto de 123.456 centavos. A reprodução de estorno entre meses está em FINANCIAL-ENGINE. Jornadas e medições em USABILITY e PERFORMANCE. Esses exercícios avulsos não aumentam o número da suíte. Dados de produção, câmera física, restauração e usuários reais permanecem fora desta baseline.
