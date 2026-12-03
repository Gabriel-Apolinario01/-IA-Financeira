# T01.1 · Dependências e integração contínua

Em 03/12/2026, a árvore inicial estava limpa em `v2/t01-01-seguranca-dependencias`, base `5a1407e58cf15f59e0d9e9509a2006ae51040483`. Worktree `D:\codigos\projeto eng comp2\las-t00`, remoto `origin` em `https://github.com/Gabriel-Apolinario01/-IA-Financeira.git`, Windows, Node v24.15.0 e npm 12.2.0.

## Diagnóstico e correção

`npm audit --json` retornou código 1. A saída integral foi preservada no diretório temporário do usuário como `las-5a1407e-t011-before.json`. Os comandos `npm ls --all` com filtros de pacote e `npm explain` identificaram as origens abaixo.

| Pacote | Antes → depois | Origem e advisory |
|---|---|---|
| cross-spawn | 7.0.6 → 7.1.2 | ESLint aceita ^7.0.6. O advisory identifica 7.1.0 como correção da série 7 para execução de batch no Windows. Versão e licença MIT confirmadas com `npm view cross-spawn@7.1.0 version license`. [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) |
| brace-expansion | 1.1.14 → 1.1.22 e 5.0.6 → 5.1.2 | minimatch no ESLint e no typescript-estree. [Alerta alto](https://github.com/advisories/GHSA-3jxr-9vmj-r5cp) |
| browserslist | 4.28.2 → 4.29.6 | eslint-config-next → eslint-plugin-react-hooks → Babel → helper-compilation-targets. [Alerta alto](https://github.com/advisories/GHSA-c83g-rgw3-j3cx) |
| js-yaml | 4.1.1 → 4.3.2 | ESLint → @eslint/eslintrc. [Alerta alto](https://github.com/advisories/GHSA-h67p-54hq-rp68) |
| typescript-eslint e cinco pacotes @typescript-eslint afetados¹ | 8.59.3 → 8.74.0 | eslint-config-next aceita ^8.56.0. A atualização compatível do pai resolve os alertas herdados de minimatch. |
| minimatch (ramo typescript-estree) | 10.2.5 → 11.0.10 | A versão antiga do pai exigia ^10.2.2. A nova exige ^11.0.1 e admite a versão corrigida. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| @babel/core | 7.29.0 → 7.29.17 | eslint-plugin-react-hooks. [GHSA-4x5r-pxfx-6jf8](https://github.com/advisories/GHSA-4x5r-pxfx-6jf8) |
| esbuild | 0.28.0 → 0.28.2 | tsx aceita ~0.28.0. O lock inclui os binários opcionais por plataforma. [GHSA-g7r4-m6w7-qqqr](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr) |

¹ eslint-plugin, parser, type-utils, typescript-estree e utils.

Comando de resolução direcionada:

```sh
npm update cross-spawn brace-expansion browserslist js-yaml typescript-eslint @babel/core esbuild --package-lock-only --ignore-scripts --no-audit --no-fund
```

O manifesto permaneceu igual. A única entrada de runtime alterada no lock foi a base de compatibilidade compartilhada caniuse-lite (1.0.30001793 → 1.0.30001829). A comparação de `hasInstallScript` entre os locks mostrou os mesmos pacotes com scripts de instalação.

## Auditorias

| Escopo | Críticas | Altas | Moderadas | Baixas | Total |
|---|---:|---:|---:|---:|---:|
| Completa inicial T01.1 | 1 | 3 | 7 | 2 | 13 |
| Completa final T01.1 | 0 | 0 | 0 | 0 | 0 |
| Produção T00 (histórico) | 0 | 0 | 0 | 0 | 0 |
| Produção final T01.1 | 0 | 0 | 0 | 0 | 0 |

Ambos os comandos finais, `npm audit --omit=dev --audit-level=high` e `npm audit --audit-level=high`, retornaram código 0 e zero vulnerabilidades. O workflow agora executa ambos após `npm ci`. Altas e críticas bloqueiam o job de build e, por dependência, a publicação manual.

## Validação local

| Comando | Saída | Resultado |
|---|---:|---|
| `npm ci` | 0 | 633 pacotes. O npm bloqueou scripts de @embedded-postgres/windows-x64, esbuild, tesseract.js e unrs-resolver, como na baseline. |
| `npm run lint` | 0 | ESLint sem diagnóstico. |
| `npm run typecheck` | 0 | TypeScript sem erros. |
| `npm test` | 0 | 197 aprovados em 32,7 s, zero falhas, ignorados ou cancelados. A T00 havia registrado 197. |
| `npm run test:integration` | 0 | Uma integração aprovada com dados sintéticos e PostgreSQL temporário em loopback. Cenário em 23,1 s, runner em 253,7 s. |
| `npm run build` | 0 | Next 16.4.6 com webpack, 5/5 páginas geradas. A primeira tentativa retornou 1 por EPERM ao criar diretório em .next. A repetição com permissão de escrita passou. |

Após o cenário de integração passar, um processo filho do PostgreSQL manteve o runner aberto no Windows. Com o servidor principal já encerrado segundo pg_ctl, foram conferidos diretório, porta e PID do pai antes de encerrar o filho órfão. O runner então finalizou com código 0, sem repetir o teste.

O diff do workflow acrescenta uma linha. A verificação do ZIP Linux com PostgreSQL e OCR continua no GitHub Actions e aguarda execução. O deploy segue manual, com autorização explícita na main.
