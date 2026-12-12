import { AlertCircle, CircleDashed, Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { formatMoney } from "@/lib/finance";

export function Brand({ small = false }: { small?: boolean }) {
  return <span className={"fp-brand" + (small ? " fp-small" : "")}>
    <span aria-hidden="true" /><strong>FinPilot</strong>
  </span>;
}

type FeedbackProps = {
  kind: "empty" | "loading" | "error";
  title: string;
  text?: string;
  icon?: LucideIcon;
  children?: ReactNode;
};

export function Feedback({ kind, title, text, icon, children }: FeedbackProps) {
  const Icon = icon ?? { empty: Inbox, loading: CircleDashed, error: AlertCircle }[kind];
  return <div className="fp-feedback" data-kind={kind}
    role={kind === "error" ? "alert" : kind === "loading" ? "status" : undefined}>
    <Icon size={kind === "error" ? 18 : 26} />
    <div><h3>{title}</h3>{text && <p>{text}</p>}</div>
    {children}
  </div>;
}

type IndicatorProps = {
  title: string;
  cents: number | null;
  missing?: string;
  icon: LucideIcon;
  tone: "primary" | "income" | "expense" | "neutral";
  children: ReactNode;
};

export function Indicator({ title, cents, missing = "Sem dados", icon: Icon, tone, children }: IndicatorProps) {
  return <div className="fp-indicator" data-tone={tone} data-value={cents === null ? "missing" : cents < 0 ? "negative" : "known"}>
    <dt><span className="fp-symbol"><Icon size={18} /></span>{title}</dt>
    <dd>
      <strong>{cents === null ? missing : formatMoney(cents)}</strong>
      <div className="fp-detail">{children}</div>
    </dd>
  </div>;
}
