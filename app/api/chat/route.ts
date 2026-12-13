import { hasImportedFinance, type FinanceState } from '../../../lib/types';
import { azurePostgresPool } from '../../../lib/azure-postgres';
import { answerChat, validateChat } from '../../../lib/financial-chat';
import { authenticatedContext, errorResponse, jsonBody, jsonResponse, readWithTimeout } from '../_shared';
import { RepositoryError } from '../../../lib/repository';

export async function POST(request: Request) {
  try {
    const {ownerId,repository,manualOnly,session} = await authenticatedContext(request);
    const body = await jsonBody(request, 13000);
    let input;
    try { input = validateChat(body); } catch { throw new RepositoryError(400,'Pergunta ou histórico inválido. Use até 600 caracteres por pergunta.'); }
    const generation = request.headers.get('x-las-generation');
    if (!generation || generation.length > 120) throw new RepositoryError(409, 'Atualize a página antes de conversar.');
    await repository.consumeRate(ownerId,'chat',10);
    // One snapshot for the authenticated subject, live session, generation and permissions.
    // App Service authenticates upstream and has no Better Auth tables.
    const workspace = `SELECT w.state_json, w.bank_required FROM workspaces w
      WHERE w.owner_id = $1 AND w.generation = $2 AND w.bank_closing IS NULL`;
    const liveSession = ` AND EXISTS (SELECT 1 FROM session s WHERE s.id = $3
      AND s."userId" = w.email_user_id AND s."expiresAt" > now())`;
    const { rows } = await readWithTimeout(azurePostgresPool().query<{ state_json: string; bank_required: boolean }>(
      session ? workspace + liveSession : workspace,
      session ? [ownerId, generation, session.session.id] : [ownerId, generation],
    ));
    if (!rows[0]) throw new RepositoryError(409, 'A sessão ou o espaço financeiro mudou. Atualize a página.');
    const state = JSON.parse(rows[0].state_json) as FinanceState;
    input.shareMessages &&= state.profile.chatMessages === true;
    const approvedQuestions = ['Como organizar minha renda?', 'Para onde meu dinheiro está indo?', 'Como posso organizar este mês?', 'Como planejar minha reserva?'];
    input.shareMessages &&= manualOnly && rows[0].bank_required === false && !hasImportedFinance(state) && !input.history.length && !input.previousAnswers?.length &&
      approvedQuestions.includes(input.question);
    if (input.shareMetrics && (!state.profile.chatMetrics || hasImportedFinance(state))) input.shareMessages = false;
    return jsonResponse(await answerChat(input,state,{key:process.env.GROQ_API_KEY,model:process.env.GROQ_MODEL,
      enabled: process.env.AI_PROVIDER === 'groq' ? process.env.AI_ENABLED : 'false',
      reserve:async () => {
        const limit = Number(process.env.AI_GLOBAL_DAILY_LIMIT || 200);
        if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new RepositoryError(503,'Revise o limite de IA.');
        await repository.consumeRate('ai:'+ownerId,'ai-user',20,86_400_000);
        await repository.consumeRate('system:ai-budget','ai-global',limit,86_400_000);
      }}));
  } catch (error) { return errorResponse(error); }
}
