---
name: finpilot-validation
description: Seleciona e executa verificações locais do FinPilot, resume resultados e investiga falhas.
---

- Priorize os critérios da tarefa. Para documentação isolada, confira links, estrutura e diff. Use `npm run validate:quick` para lint, TypeScript e unitários. Use `npm run validate` quando integração e build forem exigidos, especialmente para alterações em autenticação, persistência ou release.
- Use `npm run validate:security` quando a tarefa exigir auditoria de dependências. O perfil consulta o registro npm. Use `node scripts/validate.mjs <verificação>` para repetir apenas a verificação afetada ou usar um script npm original para diagnóstico.
- Leia o resumo e abra apenas os trechos relevantes dos logs em `outputs/validation/`. Registre base, comando, resultado, falhas, limites e pendências externas. Reuse evidência do mesmo estado do código e refaça checagens invalidadas pela correção.
- Consulte `docs/v2/DEV-01-CODEX-OPTIMIZATION.md` para limites, execução PostgreSQL em loopback e interpretação do código de saída.
