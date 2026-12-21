import FinanceApp from "@/components/finance-app";

export const dynamic = "force-dynamic";

export default function Page() {
  const documentVision = false;
  return <FinanceApp bankProfile={["synthetic", "personal", "sandbox"].includes(process.env.LAS_BANK_PROFILE ?? "") ? process.env.LAS_BANK_PROFILE : undefined} emailSecurity={process.env.AZURE_AUTH_MODE === 'email'} documentVision={documentVision} provider={process.env.AI_PROVIDER === "groq" ? "Groq" : "OpenAI"} />;
}
