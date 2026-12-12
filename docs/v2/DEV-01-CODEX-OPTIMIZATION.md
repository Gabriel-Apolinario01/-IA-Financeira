# DEV-01 Ultimate · Desenvolvimento assistido na IA Financeira

Base `a7b7fb783a70879c0a7101d73e54d9e8395ed696` (T01.4), branch `v2/dev-01-otimizacao-codex`. O worktree próprio manteve isoladas as alterações locais da T01.5.

O AGENTS.md passa a indicar as leituras por tipo de alteração. As regras de segurança, domínio e autorização de commits continuam no AGENTS.md. A evidência de cada incremento fica no relatório correspondente. Os scripts npm existentes já eram suficientes como verificações individuais. O coordenador reutiliza esses comandos e evita carregar toda a saída no chat.

## Skills e início de um incremento

| Skill | Quando usar |
| --- | --- |
| `$las-increment` | Recuperar o contexto da especificação, verificar a base, implementar e concluir o incremento com evidências e commit local. |
| `$las-validation` | Selecionar o conjunto de verificações, ler o resumo e investigar apenas os logs necessários. |

As duas skills ficam em `.agents/skills/<nome>/SKILL.md`. Esse é o diretório de skills de projeto do Codex. Abra uma sessão no worktree que contém os arquivos. A leitura direta do SKILL.md também permite usar as instruções em uma sessão já aberta. [Skills de repositório no Codex](https://developers.openai.com/blog/skills-agents-sdk)

A especificação detalhada da T01.5 foi fornecida em conversa. A base T01.4 não contém uma cópia versionada. Forneça o documento integral à sessão antes da implementação. Exemplo de prompt para um checkout com as skills.

> Use $las-increment e $las-validation para concluir a T01.5 conforme a especificação integral que anexei. Confira a base T01.4 e o trabalho local já feito. Preserve todos os critérios técnicos, as validações obrigatórias e as restrições da especificação. Registre as pendências e faça o commit local somente após aprovação. Encerre na T01.5.

## Comandos e resultados

| Comando | Verificações |
| --- | --- |
| `npm run validate:quick` | Lint, TypeScript e testes unitários. |
| `npm run validate` ou `npm run validate:full` | Perfil rápido, integração PostgreSQL e build. |
| `npm run validate:security` | Auditorias npm de produção e completa, com gate para severidade alta ou crítica. |
| `node scripts/validate.mjs <verificação>` | `lint`, `typecheck`, `test`, `test:integration`, `build`, `audit:prod` ou `audit`. |

O resumo lista a pasta de saída, cada verificação, duração e situação. Saída zero indica que todas passaram. Saída 1 indica falha, limite excedido ou interrupção. Saída 2 indica uso inválido. Os logs completos de stdout e stderr ficam em `outputs/validation/`, que o Git ignora. Abra primeiro o log da etapa com falha. Use somente dados sintéticos e preserve o sigilo dos logs. A execução usa um ambiente reduzido e o build requer um checkout sem arquivos de ambiente que o Next carregaria automaticamente.

`LAS_VALIDATION_TIMEOUT_MS` define o limite por etapa. O padrão é 300000 ms. Em caso de limite ou interrupção, o coordenador tenta encerrar a árvore do processo disparado, aguarda confirmação do filho por até cinco segundos após a tentativa de encerramento e interrompe o perfil. Restrições do Windows podem impedir o encerramento e são registradas no log. No Windows também consulta o PostgreSQL dos diretórios efêmeros atribuídos àquela execução, pois o pg_ctl pode iniciar um processo fora da árvore. A integração mantém a rotina habitual de encerramento e aceita `TEST_POSTGRES_PORT` para escolher uma porta de loopback livre. O tempo de encerramento pode se somar ao limite da etapa. Execute um perfil completo por worktree por vez. Para integrações simultâneas em worktrees distintos, escolha portas de teste distintas. Os perfis rápido e completo usam as dependências já instaladas. As auditorias acessam o registro npm e devem ser reservadas a tarefas que as peçam ou alterem dependências.

Context7 foi configurado no perfil do usuário como um único MCP oficial da Upstash. Uma consulta pública respondeu sem chave e o serviço aplica limites anônimos. Use somente documentação pública, informe a versão da biblioteca e prefira os guias do Next instalados quando pertinentes. [Context7](https://github.com/upstash/context7)

## Perfis de trabalho e interface

QUICK cobre documentação e ajustes pequenos. STANDARD cobre funcionalidades comuns. CRITICAL inclui revisão independente e casos críticos de identidade, finanças, privacidade ou migração. PREMIUM-UI adiciona ensaios visuais. ARCHITECTURE exige avaliar alternativas e compatibilidade. A seleção mantém as permissões vigentes da sessão.

Para mudanças relevantes de interface, use o Browser integrado ou Playwright Core com Chrome/Edge. O [ensaio do tour](../../scripts/verify-tour-browser.mjs) dispõe de screenshots e captura de erros. O [ensaio autenticado](../../scripts/verify-final-browser.mjs) usa dados sintéticos em backend local na porta 5174. Em desktop e celular, confira overflow, navegação, formulários, estados vazios e de erro, teclado e rótulos. Use console, requisições e screenshots para verificar problemas. Registre se o teste usou HTTP interceptado ou backend real. O perfil visual se aplica às mudanças da interface.

Uma execução explícita em CI pode reaproveitar o coordenador se o workflow precisar do resumo e dos logs. Os hooks locais continuam fora deste fluxo.

## Medição nas próximas tarefas

Registre, por incremento, base, escopo, perfil executado, número de comandos repetidos, falhas, trechos de log lidos e intervenções manuais. Anote tokens de entrada, cache e saída quando a sessão disponibilizar esses contadores. Compare tarefas de escopo e ambiente semelhantes e relate separadamente reexecuções motivadas por correções. Quando a métrica não estiver disponível, registre a ausência da medição.

## Evidência local

- O YAML das duas skills e as referências foram conferidos com as dependências existentes. O app-server da versão instalada reconheceu as duas skills de projeto e as cinco globais em uma sessão local nova. O wrapper Python do skill-creator depende de PyYAML, ausente no runtime inspecionado.
- Uma execução sintética retornou 0. Uma etapa sintética com saída 7 produziu resumo de falha e fez o coordenador retornar 1. A saída normal e a de erro ficaram no mesmo log. O limite configurado também produziu código 1 e foi registrado.
- `npm run validate` retornou 0 no Windows. Lint em 19,4 s, TypeScript em 10,7 s, 201 unitários em 55,1 s, três cenários PostgreSQL com dez subtestes em 217,9 s e build em 35,3 s. Os três clusters registraram encerramento normal. Logs em `outputs/validation/2026-12-07T02-18-34-324Z-9464/`. Auditorias npm e ensaios visuais anteriores foram reaproveitados como histórico da base.
- O CI Linux histórico e o uso dos novos perfis de agentes pela interface do Desktop seguem sem ensaio específico. A DEV-01 altera instruções, verificação e documentação. O código do produto e o lockfile seguem na base T01.4.
