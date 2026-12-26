import { finpilotEnv } from '../lib/finpilot-env.mjs';
import { headers } from "next/headers";
import { personalOwner } from "@/lib/bank-service";
import { getAuth } from "@/lib/auth";
import { bankCapabilities } from "@/lib/bank-capabilities";
import FinanceApp from "@/components/finance-app";

export const dynamic = "force-dynamic";

async function visibleBankProfile() {
  const provider = bankCapabilities(finpilotEnv('BANK_PROFILE'));
  if (provider.method !== "passport") return provider.profile;
  if (process.env.AZURE_AUTH_MODE !== "email" || !finpilotEnv('BANK_PERSONAL_OWNER')) return;
  try {
    const auth = getAuth();
    const session = await auth.api.getSession({ headers: await headers(),
      query: { disableRefresh: true, disableCookieCache: true } });
    if (session && personalOwner("email:" + session.user.id) &&
      (!auth.options.emailAndPassword.requireEmailVerification || session.user.emailVerified)) return provider.profile;
  } catch {
    // The account bootstrap will handle a lost session without exposing a private provider.
    return;
  }
}

export default async function Page() {
  const documentVision = false;
  return <FinanceApp bankProfile={await visibleBankProfile()} emailSecurity={process.env.AZURE_AUTH_MODE === 'email'} documentVision={documentVision} provider={process.env.AI_PROVIDER === "groq" ? "Groq" : "OpenAI"} />;
}
