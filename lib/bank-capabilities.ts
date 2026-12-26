// Static capabilities do not authorize a request. Both servers check the current subject.
const disabled = { profile: undefined, method: "disabled", label: "Conexão indisponível", daily: false } as const;
const profiles = {
  synthetic: { profile: "synthetic", method: "simulation", label: "Simulação local", daily: false },
  personal: { profile: "personal", method: "passport", label: "Meu Pluggy pessoal", daily: true },
  sandbox: { profile: "sandbox", method: "widget", label: "Sandbox Pluggy", daily: false },
  // Commercial connections need an independently approved adapter and consent flow.
  production: disabled,
} as const;

export function bankCapabilities(profile?: string) {
  return profile && Object.hasOwn(profiles, profile) ? profiles[profile as keyof typeof profiles] : disabled;
}

export type BankCapabilities = ReturnType<typeof bankCapabilities>;

export type PersonalChoices = {
  slots: number[];
  selection: string;
  labels?: string[];
  configured?: boolean;
};

export function connectionResult(status: string | undefined, sync = false) {
  if (status === "ready") return sync ? "Consulta concluída. Seus dados foram atualizados." : "Conta conectada. Confira seus saldos e movimentações.";
  if (status === "pending") return "A instituição está preparando os dados. Consulte novamente em alguns minutos.";
  if (status === "expired" || status === "revoked") return "A autorização precisa ser renovada antes de consultar esta conta.";
  return "A instituição não confirmou os dados. Tente sincronizar mais tarde.";
}
