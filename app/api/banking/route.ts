import { z } from "zod";
import { bankExplanation } from "../../../lib/bank-explanation";
import { bankService, bankingConfigured } from "../../../lib/bank-service";
import { authenticatedContext, errorResponse, jsonBody, jsonResponse } from "../_shared";
import { RepositoryError } from "../../../lib/repository";

const permissions = z.strictObject({
  education: z.boolean(), totals: z.boolean(), details: z.boolean(), external: z.boolean(), memory: z.boolean(),
});
const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("permissions"), grants: permissions }),
  z.strictObject({ action: z.literal("insight"), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    operation: z.enum(["totals", "details", "education"]), useExternal: z.boolean() }),
  z.strictObject({ action: z.literal("connect") }),
  z.strictObject({ action: z.literal("attach"), reference: z.uuid(), item: z.uuid() }),
  z.strictObject({ action: z.literal("disconnect"), reference: z.uuid() }),
]);

export async function GET(request: Request) {
  try {
    const { ownerId } = await authenticatedContext(request);
    if (!bankingConfigured()) return jsonResponse({ enabled: false, connections: [] });
    const [connections, preferences] = await Promise.all([bankService(ownerId, "/accounts"), bankService(ownerId, "/permissions")]);
    return jsonResponse({ enabled: true, connections, preferences });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { ownerId, repository } = await authenticatedContext(request);
    const parsed = action.safeParse(await jsonBody(request, 1024));
    if (!parsed.success) throw new RepositoryError(400, "Operação bancária inválida.");
    const input = parsed.data;
    await repository.consumeRate(ownerId, "banking", 20);
    if (input.action === "permissions") return jsonResponse(await bankService(ownerId, "/permissions", "POST", input.grants));
    if (input.action === "insight") {
      const fact = z.object({ summary: z.string().max(600), external: z.boolean() }).parse(
        await bankService(ownerId, "/insight", "POST", { operation: input.operation, month: input.month }));
      if (!input.useExternal || !fact.external) return jsonResponse({ summary: fact.summary });
      return jsonResponse(await bankExplanation(fact.summary, async () => {
        await repository.consumeRate("ai:" + ownerId, "ai-user", 20, 86_400_000);
        const limit = Number(process.env.AI_GLOBAL_DAILY_LIMIT || 200);
        if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new RepositoryError(503, "Limite de IA inválido.");
        await repository.consumeRate("system:ai-budget", "ai-global", limit, 86_400_000);
      }));
    }
    if (input.action === "connect") return jsonResponse(await bankService(ownerId, "/token", "POST"));
    if (input.action === "disconnect") return jsonResponse(await bankService(ownerId, "/accounts/" + input.reference, "DELETE"));
    return jsonResponse(await bankService(ownerId, "/attach", "POST", { reference: input.reference, item: input.item }));
  } catch (error) { return errorResponse(error); }
}
