import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronRight, Scale, Wallet } from "lucide-react";
import type { BankView } from "./bank-view";
import { Indicator } from "./ui";

type Summary = { income: number | null; expense: number | null; result: number | null };

export function MonthIndicators({ totals, bank, banking, expanded, toggle, accounts }: {
  totals: Summary;
  bank: BankView;
  banking: boolean;
  expanded: boolean;
  toggle: () => void;
  accounts: () => void;
}) {
  const waiting = bank.status === "loading";
  const failed = bank.status === "error";
  const known = bank.balance !== null;
  const oldest = known ? new Date(Math.min(...bank.accounts.map(a => Date.parse(a.updated)))) : null;
  const stamp = oldest?.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const flow = banking ? bank.label : "Registros do mês";
  return <dl className="fp-indicators" aria-label="Indicadores do mês" data-tour="month-summary">
    <Indicator title="Saldo em contas" cents={bank.balance} icon={Wallet} tone="primary"
      missing={waiting ? "Consultando…" : failed || bank.partial || bank.status === "unavailable" ? "Indisponível" : "Não informado"}>
      {waiting ? "Contas" :
        <button onClick={failed ? bank.retry : accounts}>
          {failed ? "Tentar novamente" : known ? (bank.label === "Banco simulado" ? "Simulado" : bank.label) + " · " + stamp : bank.partial || bank.status === "unavailable" ? "Ver contas" : "Conectar conta"}
          <ChevronRight size={14} />
        </button>}
    </Indicator>
    <Indicator title={banking ? "Entradas" : "Receitas"} cents={totals.income} icon={ArrowDownLeft} tone="income">
      {totals.income === null ? "Sem confirmação" : flow}
    </Indicator>
    <Indicator title={banking ? "Saídas" : "Despesas"} cents={totals.expense} icon={ArrowUpRight} tone="expense">
      {banking ? flow : "Realizadas no mês"}
    </Indicator>
    <Indicator title={banking ? "Fluxo líquido" : "Resultado mensal"} cents={totals.result} icon={Scale} tone="neutral">
      <button onClick={toggle} aria-expanded={expanded} aria-controls={expanded ? "fp-calculation" : undefined}>
        {expanded ? "Ocultar cálculo" : "Ver cálculo"}<ChevronDown size={15} />
      </button>
    </Indicator>
  </dl>;
}
