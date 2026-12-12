import { ArrowDownLeft, ArrowUpRight, ChevronDown, Goal, Scale } from "lucide-react";
import type { monthMetrics } from "@/lib/finance";
import { Indicator } from "./ui";

export function MonthIndicators({ metrics, position, expanded, toggle }: {
  metrics: ReturnType<typeof monthMetrics>;
  position: string;
  expanded: boolean;
  toggle: () => void;
}) {
  return <dl className="fp-indicators" aria-label="Indicadores do mês" data-tour="month-summary">
    <Indicator title={metrics.incomplete ? "Resultado parcial" : "Resultado do mês"} cents={metrics.result} icon={Scale} tone="primary">
      <button onClick={toggle} aria-expanded={expanded} aria-controls={expanded ? "fp-calculation" : undefined}>
        {expanded ? "Ocultar cálculo" : "Ver cálculo"}<ChevronDown size={15} />
      </button>
    </Indicator>
    <Indicator title="Receitas" cents={metrics.incomplete ? null : metrics.income} icon={ArrowDownLeft} tone="income">
      {metrics.incomplete ? "Renda a confirmar" : "Reconhecidas no mês"}
    </Indicator>
    <Indicator title="Despesas" cents={metrics.expenses} icon={ArrowUpRight} tone="expense">
      Consumo líquido de estornos
    </Indicator>
    <Indicator title="Total em metas" cents={metrics.guarded} icon={Goal} tone="neutral">
      Em {position} · inclui arquivadas
    </Indicator>
  </dl>;
}
