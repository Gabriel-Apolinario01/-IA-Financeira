# FinPilot

A personal finance application for Brazilian bank statements. It brings transactions, budgets, goals, debts and educational tools into one workspace. The interface is in Portuguese. The codebase also uses the earlier names IA Financeira and LAS. [Documentação em português](README.md)

## From statement to ledger

A statement often mixes purchases with balances and subtotals. Importing every number as a transaction would count the same money twice. FinPilot separates extraction from the decision to post an entry.

1. Import a CSV, TSV or OFX statement, or select an image or PDF. Digital PDFs supply text directly. The local OCR path uses Tesseract with Portuguese language data.
2. Compare candidate entries with the source. An optional model can suggest an interpretation of an authorized page. The application checks the structure and supporting text before presenting the suggestion.
3. Correct ambiguous amounts and select the entries to save. The user confirms the selection. A repeated date and amount from a different document triggers a review rather than an automatic rejection.

The [document review code](lib/document-review.ts) and [regression tests](tests/document-review.test.ts) show the rules behind this flow. The [transaction logic](lib/finance.ts) calculates financial values independently of the model.

## Try it locally

Use Node.js 24 and npm. From the project root, run the following commands. The initial setup requires network access for dependencies and local PostgreSQL binaries.

```sh
npm ci
npm run dev:local
```

Open [the local sign-in page](http://localhost:5174/login), create a disposable account and use synthetic transactions. Try importing the [sample statement](tests/fixtures/extrato_bancario_teste.pdf) and compare the proposed entries before confirming. No AI provider or bank connection is needed for the basic review flow.

The local launcher starts Next.js on port 5174 and PostgreSQL on port 55438. Stop it with Ctrl+C. The local data stays in the ignored `.local-postgres/` directory across restarts.

## System boundaries

| Component | Responsibility |
| --- | --- |
| [Next.js and TypeScript](app/api) | Route handlers for account management, document review, educational chat and financial commands. |
| [Better Auth](lib/auth-config.mjs) and [PostgreSQL](lib/repository.ts) | Session identity and persistent financial workspaces. Email delivery is configuration-dependent. |
| [AI configuration](lib/ai-config.ts) | Optional OpenAI or Groq integration for supported features. Model availability, feature settings and user consent determine which requests can run. |
| [Banking service](banking/README.md) | A separate Python service for the Pluggy Open Finance sandbox, using test institutions. Live bank access is outside this demonstration. |

See the [architecture notes](docs/v2/ARCHITECTURE.md) for module boundaries. The [Azure workflow](.github/workflows/main_iafinanceira.yml) checks the application and tests the banking service with synthetic responses. A production deployment requires a separate manual selection on the main branch. The Python service has its own configuration.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run build
```

The integration suite uses a separate local PostgreSQL instance on port 55439. It covers [session isolation](tests/integration/auth-postgres.test.ts), [second-factor challenges](tests/integration/mfa.test.ts) and [email recovery](tests/integration/email-recovery.test.ts). These tests do not establish the availability of a live model, banking provider or email service. The separate `verify:ai` command can incur provider charges.
