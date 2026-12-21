import { safeSum } from "./finance";
import type { Transaction } from "./types";

type Entry = {
  key: string; date: string; amount: number; category: string | null; description: string;
  review?: { kind: "match" | "individual" | "invoice" | "transfer"; localId?: string; category?: string };
};

export function candidates(row: Entry, records: Transaction[]) {
  return records.filter(t => t.status === "realized" && t.date === row.date &&
    (t.type === "expense" ? -t.amount : t.amount) === row.amount);
}

// Suggestions never classify a payment, refund or own transfer as consumption on their own.
export function suggestCategory(row: Pick<Entry, "category" | "description">) {
  const text = [row.category, row.description].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(fatura|pagamento de cartao|transferencia|estorno|refund)\b/.test(text)) return "outros";
  if (/\b(supermarket|supermercado|restaurante|padaria|alimentacao|mercado|ifood)\b/.test(text)) return "alimentacao";
  if (/\b(uber|transporte|gasolina|combustivel|metro)\b/.test(text)) return "transporte";
  if (/\b(aluguel|condominio|energia|rent)\b/.test(text)) return "moradia";
  if (/\b(farmacia|hospital|saude)\b/.test(text)) return "saude";
  if (/\b(escola|faculdade|mensalidade escolar)\b/.test(text)) return "educacao";
  return "outros";
}

export function linked(row: Entry, local: Transaction | undefined) {
  return row.review?.kind === "match" && !!local && row.review.localId === local.id &&
    candidates(row, [local]).length === 1;
}

// Separate projection: never feed bank rows into the shared accounting engine or the AI context.
export function reviewSummary(rows: Entry[], local: Transaction[], month: string) {
  const records = new Map(local.map(t => [t.id, t]));
  const used = new Set<string>();
  const seen = new Set<string>();
  const extra: Entry[] = [];
  let pending = 0, excluded = 0;
  for (const row of rows) {
    if (!row.amount || !row.date.startsWith(month) || seen.has(row.key)) continue;
    seen.add(row.key);
    const choice = row.review;
    const id = choice?.localId;
    if (id && !used.has(id) && linked(row, records.get(id))) used.add(id);
    else if (choice?.kind === "transfer" || choice?.kind === "invoice") excluded++;
    else if (choice?.kind === "individual" && row.amount) extra.push(row);
    else pending++;
  }
  const income = safeSum(extra.filter(r => r.amount > 0).map(r => r.amount));
  const expense = safeSum(extra.filter(r => r.amount < 0).map(r => -r.amount));
  return { pending, excluded, matched: used.size, count: seen.size, extra: extra.length, income, expense };
}
