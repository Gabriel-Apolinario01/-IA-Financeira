import { aiConfig } from "./ai-config";
import { readBoundedJson } from "./bounded-response";
import { z } from "zod";

// The model chooses a reviewed next step. The numeric answer always comes from Python.
const steps = {
  budget: "Separe despesas recorrentes das ocasionais e confira as categorias do mês.",
  planning: "Escolha uma meta que caiba no orçamento e reserve um momento para revisá-la.",
  review: "Confira o período e as contas incluídas antes de comparar os valores.",
};

export async function bankExplanation(summary: string, reserve: () => Promise<void>) {
  const config = aiConfig();
  if (!config.key || !config.model || config.enabled !== "true") return { summary, note: "IA externa indisponível. Resultado calculado pelo LAS." };
  await reserve();
  try {
    const url = config.provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
    const signal = AbortSignal.timeout(12000);
    const response = await fetch(url, { method: "POST", signal, redirect: "error", headers: {
      Authorization: "Bearer " + config.key, "Content-Type": "application/json",
    }, body: JSON.stringify({ model: config.model, response_format: { type: "json_object" }, messages: [
      { role: "system", content: 'Choose a relevant financial education step. Return JSON {"step":"budget"|"planning"|"review"}.' },
      { role: "user", content: summary },
    ] }) });
    const result = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) })
      .parse(await readBoundedJson(response, signal, 16000));
    const reply = z.strictObject({ step: z.enum(["budget", "planning", "review"]) }).parse(JSON.parse(result.choices[0].message.content));
    return { summary, note: steps[reply.step], provider: config.provider };
  } catch { return { summary, note: "IA externa indisponível. Resultado calculado pelo LAS." }; }
}
