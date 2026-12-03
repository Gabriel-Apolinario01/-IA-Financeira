<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Desenvolvimento do LAS

- Consulte [o índice da versão 2.0](docs/v2/README.md), as decisões e o progresso do incremento antes de alterar a aplicação. Registre SHA, comandos, resultados e limitações das verificações.
- Preserve os dados existentes, as funcionalidades e o trabalho local. Teste evolução de esquema, compatibilidade e restauração com dados fictícios antes de propor publicação. Merge, deploy, uso de serviços pagos e intervenções em produção exigem autorização.
- Derive o titular da identidade autenticada. Valide entradas no servidor e preserve isolamento, revisão e idempotência em qualquer caminho de escrita.
- Mantenha dinheiro em centavos, cálculos determinísticos e distinção entre caixa, consumo, patrimônio, estimativa e realizado. Concilie origens antes de somar. Teste estornos, duplicatas e reenvios.
- Mantenha interfaces, domínio, persistência e adaptadores externos separados. Prefira mudanças incrementais no monólito. Introduza infraestrutura adicional quando houver necessidade demonstrada.
- Preserve revisão humana e consentimentos específicos. Garanta continuidade do fluxo local sem IA. Dados bancários, inclusive agregados de origem mista, exigem política explícita de finalidade e compartilhamento antes de qualquer saída externa.
- Use exclusivamente dados sintéticos em testes. Proteja segredos e documentos em logs, artefatos e commits. Consulte documentação oficial e confira licença e versão das referências.
- Priorize a redução de esforço no primeiro acesso e no uso recorrente. Diferencie teste automatizado, comprovação de implantação e validação com pessoas. Mantenha o progresso e as pendências atualizados.

## Commits locais do LAS 2.0

- Faça o commit local automaticamente após implementar o incremento e aprovar todos os critérios locais obrigatórios. Uma implementação incompleta ou com falha em algum desses critérios exige autorização específica para commit.
- Antes de preparar o commit, confira `git status`, revise `git diff` e execute `git diff --check`. Adicione somente os arquivos relacionados à tarefa. Nunca inclua credenciais, arquivos `.env`, dados reais ou artefatos desnecessários.
- Antes de gravar o commit, revise o conteúdo do stage com `git diff --cached`. Use mensagens no padrão Conventional Commits.
- Registre claramente as validações externas pendentes. Ao concluir, informe o SHA do commit e o estado final de `git status`.
- Push, merge, deploy, reset destrutivo e alterações em produção exigem autorização explícita.
