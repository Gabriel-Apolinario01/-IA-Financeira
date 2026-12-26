/** Persisted money is always an integer number of Brazilian centavos. */
export const consentPurposes = ['aiConsent', 'groqConsent', 'chatMessages', 'chatMetrics', 'documentVision'] as const;
export type ConsentPurpose = typeof consentPurposes[number];
export interface Profile {
  name: string;
  incomeType: 'fixed' | 'variable';
  expectedIncome: number | null;
  essentialExpenses: number | null;
  initialObjective: string;
  onboardingDone: boolean;
  aiConsent: boolean;
  groqConsent?: boolean;
  chatMessages?: boolean;
  chatMetrics?: boolean;
  documentVision?: boolean;
  consentChoices?: Partial<Record<ConsentPurpose, { version: 1; changedAt: string }>>;
  confirmedNoIncomeMonths: string[];
}
/** Financial nature; separate from the existing cash direction in `type`. */
export type TransactionNature = 'income' | 'expense' | 'transfer' | 'invoice_payment' | 'refund' | 'unidentified';

export interface Transaction {
  /** Older records omit nature and retain their original cash direction. */
  nature?: TransactionNature;
  /** Confirmed original transaction for a refund; absence means pending reconciliation. */
  refundOf?: string;
  note?: string;
  origin?: { batchId: string; line: number; externalId?: string; account: string; currency: 'BRL'; timezone: 'America/Sao_Paulo'; originalDescription: string };
  id: string; description: string; amount: number;
  type: 'income' | 'expense'; category: string; date: string;
  status: 'planned' | 'realized'; expenseKind: 'fixed' | 'variable';
}
export interface Budget { id: string; month: string; category: string; limit: number }
export interface Goal {
  id: string; name: string; kind: 'general' | 'reserve'; target: number;
  deadline: string | null; initialAmount: number; initialDate: string;
  essentialBase: number | null; reserveMonths: number | null; archived: boolean;
}
export interface Movement {
  id: string; goalId: string; type: 'deposit' | 'withdrawal' | 'adjustment_in' | 'adjustment_out';
  amount: number; date: string; note: string;
}
export interface Debt {
  id: string; name: string; balance: number; installment: number | null;
  dueDate: string | null; interestRate: string | null;
  interestUnit: 'monthly' | 'annual' | 'unknown'; transactionId: string | null;
}
export interface SavingAction {
  id: string; month: string; category: string; reductionPercent: number;
  baseAmount: number; estimatedSaving: number;
}
export interface FinanceState {
  importBatches?: import('./imports').ImportBatch[];
  profile: Profile; transactions: Transaction[]; budgets: Budget[];
  goals: Goal[]; movements: Movement[]; debts: Debt[]; savingActions: SavingAction[];
}
/** Imported records may include bank statements; mixed totals stay inside FinPilot. */
export function hasImportedFinance(state: FinanceState) {
  return Boolean(state.importBatches?.length || state.transactions.some(row => row.origin || row.id.startsWith('doc_')));
}
export interface Command { id: string; type: string; payload: Record<string, unknown> }
/** Create a confirmed planned installment and its debt in one atomic command. */
export interface DebtWithInstallmentPayload {
  debt: Debt;
  transaction: Transaction;
}
export const CATEGORIES = [
  { id: 'moradia', label: 'Moradia', color: '#335c4b' },
  { id: 'alimentacao', label: 'Alimentação', color: '#6e8b61' },
  { id: 'transporte', label: 'Transporte', color: '#b3a178' },
  { id: 'saude', label: 'Saúde', color: '#63908d' },
  { id: 'educacao', label: 'Educação', color: '#7088a0' },
  { id: 'lazer', label: 'Lazer', color: '#b88762' },
  { id: 'assinaturas', label: 'Assinaturas', color: '#9c87a5' },
  { id: 'trabalho', label: 'Custos do trabalho', color: '#93845d' },
  { id: 'dividas', label: 'Dívidas', color: '#ad7770' },
  { id: 'apostas', label: 'Apostas (opcional)', color: '#8b7eaf' },
  { id: 'outros', label: 'Outros', color: '#89948c' },
] as const;
