<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Desenvolvimento do FinPilot

- Para incrementos, use `$finpilot-increment` e consulte o progresso pertinente. Recorra ao [índice v2](docs/v2/README.md) para localizar os documentos da área e às [decisões](docs/v2/DECISIONS.md) quando a mudança afetar contratos ou arquitetura. Use `$finpilot-validation` para escolher as verificações exigidas pelo escopo.
- Preserve trabalho local, dados, funcionalidades e compatibilidade. Teste evolução de esquema e restauração com dados sintéticos antes de propor publicação. Use somente dados sintéticos em testes e proteja segredos e documentos em logs, artefatos e commits. Confira versão e licença nas referências oficiais.
- Derive o titular da identidade autenticada, valide entradas no servidor e preserve isolamento, revisão e idempotência nas escritas.
- Mantenha dinheiro em centavos, cálculos determinísticos e distinção entre caixa, consumo, patrimônio, estimativa e realizado. Concilie origens antes de somar e teste estornos, duplicatas e reenvios.
- Preserve revisão humana, consentimento específico e continuidade sem IA. Dados bancários e agregados de origem mista exigem política explícita de finalidade e compartilhamento antes de qualquer saída externa.
- Separe interface, domínio, persistência e adaptadores. Evolua o monólito conforme a necessidade demonstrada e reduza esforço no primeiro acesso e no uso recorrente.
- Registre SHA, comandos, resultados e limitações. Diferencie teste automatizado, implantação e validação com pessoas.

## Commits locais do FinPilot 2.0

- Faça o commit local automaticamente quando todos os critérios locais obrigatórios passarem. Trabalho incompleto ou com falhas exige autorização específica para commit.
- Antes de preparar o commit, confira `git status`, revise `git diff` e execute `git diff --check`. Adicione somente os arquivos da tarefa, sem credenciais, arquivos `.env`, dados reais ou artefatos desnecessários.
- Revise `git diff --cached` e use Conventional Commits. Informe o SHA, o estado final do Git e as validações externas pendentes.
- Push, merge, deploy, reset destrutivo, uso de serviços pagos e alterações em produção exigem autorização explícita.
