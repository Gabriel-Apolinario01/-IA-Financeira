# Arquitetura auditada e limites propostos

## Caminho de uma alteração

```mermaid
flowchart LR
 UI[FinanceApp e formulários] --> Hook[useFinance]
 Hook -->|demo| Local[executeFinanceCommand + localStorage]
 Hook -->|conta| API[API command]
 API --> Auth[authenticatedContext e origem]
 Auth --> Repo[FinanceRepository]
 Repo --> Parse[executeFinanceCommand e applyCommand]
 Parse --> Dom[Validação e motor financeiro]
 Repo -->|owner + generation + revision| PG[(PostgreSQL)]
 PG -->|snapshot| Hook
 Hook -->|estado| Dash[monthMetrics e telas]
```

O cliente envia comando, geração e revisão. A identidade vem da sessão Better Auth ou da infraestrutura Easy Auth configurada. O servidor revalida o domínio e persiste o estado inteiro por titular. O demo usa a mesma família de comandos em um espaço separado no navegador. A apresentação de gráficos e indicadores é derivada no cliente, e rotas educativas derivam fatos no servidor. O arquivo da foto segue outro caminho: API autenticada → processo filho local → rascunho → edição → comando explícito. As APIs de leitura educativa não expõem uma ferramenta de mutação ao modelo.

| Superfície | Responsabilidade observada |
|---|---|
| `app/page.tsx`, `app/login/page.tsx`, `app/layout.tsx` | Entrada, login e moldura. Cinco vistas internas em FinanceApp e configurações. São estados da interface. |
| `components/finance-app.tsx`, `finance-dialog.tsx`, `income-commitment.tsx`, `betting-summary.tsx`, `educational-comparison.tsx` | Navegação, painel, edição, compromissos, apostas declaradas e hipóteses. Componentes visuais em `components/ui/`, estilos em `app/globals.css` e `app/tour.css`. |
| `components/guided-tour.tsx`, `tour-help-menu.tsx`, `lib/tour-steps.ts`, `tour-targets.ts` | Tour Driver.js e ajuda contextual. Hook financeiro em `lib/client-store.ts`, breakpoint em `hooks/use-mobile.ts`. |
| `components/import-panel.tsx`, `document-panel.tsx`, `financial-chat.tsx` | Arquivo tabular, revisão documental e conversa. Fontes, revisão e seleção têm contratos distintos. |
| `app/api/auth/[...all]/route.ts`, `logout`, `account`, `state`, `command` | Sessão, saída, exportação/exclusão financeira, snapshot, comandos. Helpers em `app/api/_shared.ts`. |
| `app/api/chat`, `diagnosis`, `import-classification`, `document`, `health` | Chat, diagnóstico, assistência opcional, extração e estado do serviço. Cada diretório tem seu `route.ts`. |
| `lib/types.ts`, `commands.ts`, `finance.ts`, `transaction-nature.ts` | Contrato, entrada validada, cálculos e natureza do movimento. Receita/despesa e direção de caixa têm significados diferentes. |
| `lib/imports.ts`, `import-classifier.ts`, `import-review.ts`, `import-assistance.ts` | CSV/TSV/OFX, revisão, classificação e assistência. Origem documentada por lote. |
| `lib/document-*.ts`, `scripts/read-document.mjs` | Assinatura e limites, subprocesso Sharp/PDF.js/canvas/Tesseract português, interpretação e comparação por página. |
| `lib/education.ts`, `explanations.ts`, `financial-chat.ts`, `ai-config.ts`, `bounded-response.ts` | Guias curados, busca lexical, respostas locais e adaptadores externos limitados. Sem índice vetorial demonstrado. |
| `lib/{auth,azure-postgres,repository}.ts`, `lib/{auth,postgres}-config.mjs`, `db/azure-postgresql.sql` | Sessões, acesso parametrizado, revisão, recibos e limites. |
| `scripts/{start-azure,prepare-azure-db,local-dev}.mjs` | Boot e preparo, com lock de migração. Scripts de verificação de navegador, pacote Linux e integração não são rotas públicas. |

Configuração pública permitida inclui origem do site e nomes de modelos exibidos. Servidor mantém `BETTER_AUTH_SECRET`, credenciais PG ou identidade gerenciada e chaves do provedor. `.env.example` é o único arquivo .env rastreado. As flags de IA, de visão e de assistência de importação são independentes. Nenhum valor privado foi consultado. Stack e versões principais estão na [baseline](TEST-BASELINE.md).

## Evolução dentro do mesmo executável

```mermaid
flowchart LR
 UI[Features de onboarding, registros e aprender] --> API[Rotas existentes]
 API --> Commands[Serviço de comandos do titular]
 Commands --> Domain[Domínio e conciliação]
 Domain --> Store[(Fonte financeira canônica)]
 Bank[Mock ou adaptador bancário de leitura] --> Inbox[Eventos e sincronização]
 Inbox --> Domain
 Store --> Metrics[Métricas com origem]
 Metrics --> Policy[Gateway e política de finalidade]
 Policy --> Local[Educação local]
 Policy -->|apenas dados permitidos| Model[Groq opcional]
```

Extrair primeiro os limites já exercitados pelos testes. Adaptador bancário, inbox, razão relacional e política de origem são propostas. A autenticação de usuário permanece independente do consentimento bancário. A complexidade de distribuir serviços não é justificada pelas medições atuais.

## INT-02 · Fronteira bancária

Next verifica a sessão e limita o tráfego bancário ao serviço interno. O papel do serviço lê a visão de gerações do LAS e manipula as tabelas bancárias com RLS. O titular tem uma trava compartilhada durante operações normais e uma trava exclusiva ao iniciar ou finalizar o encerramento. O contrato aceita bancos separados para controle e dados. O ambiente local exercita os dois papéis no mesmo PostgreSQL. [Contrato e recuperação](INT-02-CONSOLIDATION.md)
