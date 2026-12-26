---
name: finpilot-increment
description: Implementa um incremento solicitado do FinPilot 2.0, da confirmação da base ao commit local.
---

1. Use a especificação indicada como fonte dos critérios. Confirme branch, SHA e estado do Git. Preserve alterações de outros incrementos e, se necessário, trabalhe em um worktree separado a partir da base pedida.
2. Escolha QUICK, STANDARD, CRITICAL, PREMIUM-UI ou ARCHITECTURE pelo risco. Leia a entrada do incremento em `docs/v2/PROGRESS.md` e os contratos afetados. Use `docs/v2/README.md` para localizar documentos adicionais quando a especificação não os indicar.
3. Implemente a menor alteração que atende aos critérios. Use `$finpilot-validation` ou seu SKILL.md no repositório para selecionar as verificações. Registre evidências e pendências no documento do incremento e na entrada de progresso pertinente.
4. Conclua pelo fluxo de commit local em `AGENTS.md`. Se um critério local obrigatório falhar, preserve o trabalho e registre o impedimento. Pare no incremento solicitado.
