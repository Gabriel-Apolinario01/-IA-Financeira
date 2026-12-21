"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownUp, BriefcaseBusiness, Check, ChevronRight, CircleCheck, Clock3, Dice5, FileText,
  GraduationCap, HeartPulse, House, Landmark, Pencil, ReceiptText, Search, ShoppingBasket,
  SlidersHorizontal, Tags, TrainFront, Trash2, Tv, Utensils, Wallet, X, type LucideIcon,
} from "lucide-react";
import { formatMoney, todayISO } from "@/lib/finance";
import { CATEGORIES, type FinanceState, type Transaction, type TransactionNature } from "@/lib/types";
import type { BankView, Movement } from "./bank-view";
import { ReviewPanel } from "./bank-review";
import { linked } from "@/lib/reconciliation";
import { Feedback } from "./ui";

const icons: Record<string, LucideIcon> = {
  moradia: House, alimentacao: ShoppingBasket, transporte: TrainFront, saude: HeartPulse,
  educacao: GraduationCap, lazer: Utensils, assinaturas: Tv, trabalho: BriefcaseBusiness,
  dividas: ReceiptText, apostas: Dice5, bank: Landmark, income: Wallet,
};

export function CategoryIcon({ id }: { id: string }) {
  const Icon = Object.hasOwn(icons, id) ? icons[id] : Tags;
  return <span className="fp-category-icon" data-category={id} aria-hidden="true"><Icon size={17} /></span>;
}

const origins = {
  example: "Exemplo", manual: "Manual", document: "Documento", statement: "Extrato", bank: "Banco simulado",
};
const types = {
  income: "Receita", expense: "Despesa", transfer: "Transferência", invoice_payment: "Pagamento de fatura",
  refund: "Estorno", unidentified: "A classificar", credit: "Entrada bancária", debit: "Saída bancária",
  neutral: "Movimentação bancária",
} satisfies Record<TransactionNature | "credit" | "debit" | "neutral", string>;
const statuses = { planned: "Previstos", realized: "Realizados" };

type LedgerProps = {
  state: FinanceState;
  month: string;
  demo: boolean;
  bank: BankView;
  initialStatus: string;
  initialCategory?: string;
  initialSource?: "bank";
  onEdit: (item: Transaction) => void;
  onDelete: (item: Transaction) => void;
  onRealize: (item: Transaction) => void;
};

type Row = {
  key: string;
  date: string;
  description: string;
  signed: number;
  category: string;
  categoryId: string;
  originalCategory?: string;
  icon: string;
  account: string;
  accountId: string;
  bankLabel?: string;
  movement?: Movement;
  reviewed?: boolean;
  source: keyof typeof origins;
  type: keyof typeof types;
  status: Transaction["status"];
  item?: Transaction;
};

// Only direction is known for bank movements. Do not infer their budget effect.
function bankRow(tx: Movement, local: Map<string, Transaction>, bankLabel?: string): Row {
  const category = tx.category || "Sem categoria";
  return {
    key: "bank:" + tx.key, date: tx.date, description: tx.description, signed: tx.amount,
    category: category === "Supermarket" ? "Supermercado" : category, categoryId: "bank:" + category,
    originalCategory: tx.originalCategory ?? undefined,
    icon: "bank", account: tx.institution + " · " + tx.account, accountId: "bank:" + tx.accountKey,
    type: tx.amount > 0 ? "credit" : tx.amount < 0 ? "debit" : "neutral",
    source: "bank", bankLabel, movement: tx,
    reviewed: tx.review?.kind === "match" ? linked(tx, local.get(tx.review.localId ?? "")) : !!tx.review, status: "realized",
  };
}

function localRow(item: Transaction, demo: boolean): Row {
  const type = item.nature ?? item.type;
  const source = item.origin ? "statement" : item.id.startsWith("doc_") ? "document"
    : demo && item.id.startsWith("demo-") ? "example" : "manual";
  return {
    key: "local:" + item.id, date: item.date, description: item.description,
    signed: item.type === "income" ? item.amount : -item.amount,
    category: CATEGORIES.find(c => c.id === item.category)?.label ?? "Sem categoria",
    categoryId: item.category, icon: type === "income" ? "income" : item.category,
    account: item.origin?.account ?? "", accountId: item.origin ? "import:" + item.origin.account : "",
    source, type, status: item.status, item,
  };
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
const dateLabel = (date: string) => date.split("-").reverse().join("/");
const amount = (row: Row) => (row.signed > 0 ? "+ " : row.signed < 0 ? "− " : "") + formatMoney(Math.abs(row.signed));

function situation(row: Row) {
  if (row.status === "planned") return row.date < todayISO() ? "Em atraso" : "Previsto";
  if (row.source === "bank") return row.reviewed ? row.movement?.review?.kind === "match" ? "Vinculado" : "Revisado" : "Confirmado";
  if (row.type === "unidentified" || (row.type === "refund" && !row.item?.refundOf)) return "A revisar";
  if (row.type === "income") return "Recebido";
  if (row.type === "expense") return "Pago";
  return "Realizado";
}

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="fp-record-dialog" ref={ref} aria-labelledby="fp-record-title"
    onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <header>
        <h2 id="fp-record-title">{title}</h2>
        <button type="button" className="fp-tool" aria-label="Fechar" onClick={close}><X size={18} /></button>
      </header>
      {children}
    </div>
  </dialog>;
}

function RecordDetails({ row, close, onEdit, onDelete, onRealize, state, bank }: Pick<LedgerProps, "onEdit" | "onDelete" | "onRealize" | "state" | "bank"> & {
  row: Row; close: () => void;
}) {
  const item = row.item;
  const editable = item && !item.origin;
  return <Modal title="Detalhes do lançamento" close={close}>
    <div className="fp-record-summary">
      <CategoryIcon id={row.icon} />
      <h3>{row.description}</h3>
      <strong className="fp-record-money" data-income={row.signed > 0}>{amount(row)}</strong>
    </div>
    <dl className="fp-record-data">
      <div><dt>Data</dt><dd>{dateLabel(row.date)}</dd></div>
      <div><dt>Tipo</dt><dd>{types[row.type]}</dd></div>
      <div><dt>Situação</dt><dd>{situation(row)}</dd></div>
      <div><dt>Categoria</dt><dd>{row.category}</dd></div>
      {row.originalCategory && row.category !== row.originalCategory &&
        <div><dt>Categoria original</dt><dd>{row.originalCategory}</dd></div>}
      <div><dt>Origem</dt><dd>{(row.bankLabel ?? origins[row.source])}</dd></div>
      {row.account && <div><dt>Conta</dt><dd>{row.account}</dd></div>}
      {item?.origin && <div><dt>Linha do extrato</dt><dd>{item.origin.line}</dd></div>}
      {item?.origin && item.origin.originalDescription !== item.description &&
        <div><dt>Descrição original</dt><dd>{item.origin.originalDescription}</dd></div>}
      {item?.type === "expense" && row.type === "expense" && <div><dt>Despesa</dt><dd>{item.expenseKind === "fixed" ? "Fixa" : "Variável"}</dd></div>}
      {item?.note && <div><dt>Observações</dt><dd>{item.note}</dd></div>}
    </dl>
    {row.movement && <ReviewPanel key={row.movement.version} row={row.movement} state={state} bank={bank} close={close} />}
    {row.source === "bank" && <p>Somente leitura. Movimentação da instituição, separada dos registros do orçamento.</p>}
    {item?.origin && <p>Para corrigir a origem, desfaça o lote no histórico de importações.</p>}
    {editable && <footer>
      <button type="button" className="fp-record-delete" onClick={() => { close(); onDelete(item); }}><Trash2 size={15} />Excluir</button>
      <button type="button" className="button secondary" onClick={() => { close(); onEdit(item); }}><Pencil size={15} />Editar</button>
      {row.status === "planned" &&
        <button type="button" className="button primary" onClick={() => { close(); onRealize(item); }}><Check size={16} />Confirmar efetivação</button>}
    </footer>}
  </Modal>;
}

type Filters = { category: string; account: string; source: string; status: string };
const blank: Filters = { category: "", account: "", source: "", status: "" };

function FilterModal({ rows, value, apply, close }: {
  rows: Row[]; value: Filters; apply: (value: Filters) => void; close: () => void;
}) {
  const [fields, setFields] = useState(value);
  const categories = new Map(rows.map(r => [r.categoryId, r.category]));
  const accounts = new Map(rows.filter(r => r.accountId).map(r => [r.accountId, r.account]));
  const sources = new Map(rows.map(r => [r.source, r.bankLabel ?? origins[r.source]]));
  const states = new Map(rows.map(r => [r.status, statuses[r.status]]));
  function field(key: keyof Filters, label: string, options: Map<string, string>) {
    if (!options.size && !fields[key]) return null;
    const seen = new Map<string, number>();
    return <label>{label}
      <select value={fields[key]} onChange={e => setFields({ ...fields, [key]: e.target.value })}>
        <option value="">Qualquer {label.toLowerCase()}</option>
        {fields[key] && !options.has(fields[key]) && <option value={fields[key]}>Sem registros neste mês</option>}
        {[...options].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([id, name]) => {
          const count = (seen.get(name) ?? 0) + 1;
          seen.set(name, count);
          return <option key={id} value={id}>{name}{count > 1 && " (" + count + ")"}</option>;
        })}
      </select>
    </label>;
  }
  return <Modal title="Filtros do histórico" close={close}>
    <form onSubmit={e => { e.preventDefault(); apply(fields); close(); }}>
      <div className="fp-record-options">
        {field("category", "Categoria", categories)}
        {field("account", "Conta", accounts)}
        {field("source", "Origem", sources)}
        {field("status", "Situação", states)}
      </div>
      <footer>
        <button type="button" className="text-link" onClick={() => setFields(blank)}>Limpar seleção</button>
        <button type="submit" className="button primary">Aplicar filtros</button>
      </footer>
    </form>
  </Modal>;
}

const typeChoices: [keyof typeof types, string][] = [
  ["income", "Receitas"], ["expense", "Despesas"], ["transfer", "Transferências"],
  ["credit", "Entradas bancárias"], ["debit", "Saídas bancárias"], ["neutral", "Movimentações neutras"],
  ["invoice_payment", "Pagamentos de fatura"], ["refund", "Estornos"], ["unidentified", "A classificar"],
];
const orderings = {
  recent: "Mais recentes", older: "Mais antigos", larger: "Maior valor", smaller: "Menor valor",
};
const PAGE = 30;

export function Ledger({ state, month, demo, bank, initialStatus, initialCategory, initialSource, onEdit, onDelete, onRealize }: LedgerProps) {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [sort, setSort] = useState<keyof typeof orderings>("recent");
  const [filters, setFilters] = useState<Filters>({
    ...blank, source: initialSource ?? "", status: initialStatus,
    category: initialCategory && initialSource === "bank" ? "bank:" + initialCategory : initialCategory ?? "",
  });
  const [editingFilters, setEditingFilters] = useState(false);
  const [selected, setSelected] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const local = useMemo(() => new Map(state.transactions.map(t => [t.id, t])), [state.transactions]);
  const rows = useMemo(() => [
    ...state.transactions.filter(t => t.date.startsWith(month)).map(t => localRow(t, demo)),
    ...bank.transactions.filter(t => t.date.startsWith(month)).map(tx => bankRow(tx, local, bank.label)),
  ], [month, state.transactions, demo, bank.transactions, bank.label, local]);
  const choices = typeChoices.filter(([key]) => key === kind || rows.some(r => r.type === key));
  const count = Object.values(filters).filter(Boolean).length;
  const hasFilter = count > 0 || !!kind || !!search.trim();
  const visible = useMemo(() => {
    const query = fold(search.trim());
    return rows.filter(row =>
      (!kind || row.type === kind) &&
      (!filters.category || row.categoryId === filters.category) &&
      (!filters.account || row.accountId === filters.account) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.source || row.source === filters.source) &&
      (!query || fold([row.description, row.account, row.category, (row.bankLabel ?? origins[row.source]), types[row.type], row.item?.note].join(" ")).includes(query))
    ).sort((a, b) => {
      const byValue = Math.abs(b.signed) - Math.abs(a.signed);
      if (sort === "larger" && byValue) return byValue;
      if (sort === "smaller" && byValue) return -byValue;
      return sort === "older" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });
  }, [filters, kind, rows, search, sort]);
  const selectedRow = rows.find(row => row.key === selected);
  const activeLabels = [
    filters.category && (rows.find(r => r.categoryId === filters.category)?.category ?? "Categoria"),
    filters.account && (rows.find(r => r.accountId === filters.account)?.account ?? "Conta"),
    filters.source === "bank" ? bank.label : filters.source && origins[filters.source as keyof typeof origins],
    filters.status && statuses[filters.status as keyof typeof statuses],
  ].filter(Boolean);
  function reset() {
    setSearch(""); setKind(""); setFilters(blank); setLimit(PAGE);
  }
  function chooseType(value: string) {
    setKind(value); setLimit(PAGE);
  }
  const segmented = choices.every(([type]) => ["income", "expense", "transfer"].includes(type));

  return <section className="card records-card fp-history" data-tour="transaction-records" aria-label="Histórico de lançamentos">
    <div className="fp-history-tools" data-tour="transaction-filters">
      <label className="fp-history-search">
        <Search size={17} aria-hidden="true" />
        <input type="search" aria-label="Buscar lançamento" placeholder="Buscar lançamento"
          value={search} onChange={e => { setSearch(e.target.value); setLimit(PAGE); }} />
      </label>
      {!!choices.length && <div className="fp-kind" data-segmented={segmented}>
        {segmented && <div role="group" aria-label="Tipo de lançamento">
          <button type="button" aria-pressed={!kind} onClick={() => chooseType("")}>Todos</button>
          {choices.map(([key, text]) =>
            <button type="button" key={key} aria-pressed={kind === key} onClick={() => chooseType(key)}>{text}</button>)}
        </div>}
        <select value={kind} aria-label="Tipo de lançamento" onChange={e => chooseType(e.target.value)}>
          <option value="">Todos os tipos</option>
          {choices.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </div>}
      <label className="fp-history-order">
        <ArrowDownUp size={16} aria-hidden="true" />
        <select aria-label="Ordenar lançamentos" value={sort} onChange={e => setSort(e.target.value as keyof typeof orderings)}>
          {Object.entries(orderings).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
        </select>
      </label>
      <button type="button" className="fp-history-filter" aria-label="Filtros" aria-haspopup="dialog"
        disabled={!rows.length && !count} onClick={() => setEditingFilters(true)}>
        <SlidersHorizontal size={16} />Filtros{count > 0 && <span>{count}</span>}
      </button>
    </div>
    {hasFilter && <div className="fp-history-info">
      <span>{activeLabels.join(" · ") || "Pesquisa e filtros"}</span>
      <button type="button" className="text-link" onClick={reset}><X size={14} />Limpar filtros</button>
    </div>}
    {bank.status === "loading" && <div className="fp-history-info" role="status">Consultando contas…</div>}
    {bank.status === "error" && <div className="fp-history-info" role="alert">
      <span>Não foi possível consultar as contas.</span><button type="button" className="text-link" onClick={bank.retry}>Tentar novamente</button>
    </div>}
    {bank.partial && <div className="fp-history-info" role="status">Apenas parte dos dados bancários está disponível.</div>}

    {visible.length ? <table className="fp-history-table" aria-label="Lançamentos do período">
      <thead>
        <tr><th scope="col">Descrição</th><th scope="col">Categoria</th><th scope="col">Data</th>
          <th scope="col">Origem</th><th scope="col">Situação</th><th scope="col">Valor</th></tr>
      </thead>
      <tbody>{visible.slice(0, limit).map(row => {
        const label = situation(row);
        const Source = row.source === "bank" ? Landmark : row.source === "manual" ? Pencil
          : row.source === "example" ? Wallet : FileText;
        const Status = row.status === "planned" ? Clock3 : label === "A revisar" ? Tags : CircleCheck;
        return <tr key={row.key}>
          <td>
            <button type="button" className="fp-open-record" aria-haspopup="dialog"
              aria-label={"Ver detalhes de " + row.description} onClick={() => setSelected(row.key)}>
              <CategoryIcon id={row.icon} />
              <span className="fp-history-id"><strong>{row.description}</strong>
                <small>{types[row.type]}<span> · {row.category}</span></small>
              </span>
            </button>
          </td>
          <td>{row.category}</td>
          <td><time dateTime={row.date}>{dateLabel(row.date)}</time></td>
          <td>
            <span className="fp-history-origin"><Source size={14} />{(row.bankLabel ?? origins[row.source])}</span>
            {row.account && <small>{row.account}</small>}
          </td>
          <td><span className="fp-history-status" data-pending={row.status === "planned" || label === "A revisar"}
            data-late={row.status === "planned" && row.date < todayISO()}><Status size={13} />{label}</span></td>
          <td>
            <span className="fp-record-money" data-income={row.signed > 0}>{amount(row)}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </td>
        </tr>;
      })}</tbody>
    </table> : bank.status !== "loading" && <Feedback kind="empty"
      title={hasFilter ? "Nenhum resultado" : "Nenhum lançamento neste mês"}
      text={hasFilter ? "Tente outro termo ou ajuste os filtros." : "Escolha outro mês ou registre seu primeiro lançamento."} />}
    {!!visible.length && <div className="fp-history-info fp-history-count">
      <span role="status">{visible.length > limit ? limit + " de " : ""}{visible.length} {visible.length === 1 ? "lançamento" : "lançamentos"}</span>
      {visible.length > limit && <button type="button" className="text-link" onClick={() => setLimit(limit + PAGE)}>Mostrar mais</button>}
    </div>}
    {editingFilters && <FilterModal rows={rows} value={filters}
      apply={next => { setFilters(next); setLimit(PAGE); }} close={() => setEditingFilters(false)} />}
    {selectedRow && <RecordDetails bank={bank} state={state} row={selectedRow} close={() => setSelected("")}
      onEdit={onEdit} onDelete={onDelete} onRealize={onRealize} />}
  </section>;
}
