import { bankService, bankingConfigured } from "../../../lib/bank-service";
import { RepositoryError } from "../../../lib/repository";
import { authenticatedContext, errorResponse, jsonBody, jsonResponse, readWithTimeout } from "../_shared";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { ownerId, repository } = await authenticatedContext(request);
    const data = await readWithTimeout(repository.export(ownerId));
    const exported = bankingConfigured() ? { ...data, bankConnections: await bankService(ownerId, "/accounts"),
      bankPreferences: await bankService(ownerId, "/permissions") } : data;
    return jsonResponse(exported, 200, { "content-disposition": 'attachment; filename="ia-financeira-dados.json"' });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    const { ownerId, repository } = await authenticatedContext(request);
    const body = await jsonBody(request, 1_024);
    if (body.confirmation !== "EXCLUIR") throw new RepositoryError(400, "Digite EXCLUIR para confirmar a exclusão dos dados do aplicativo.");
    if (bankingConfigured()) await bankService(ownerId, "/accounts", "DELETE");
    await repository.delete(ownerId);
    return jsonResponse({ deleted: true });
  } catch (error) { return errorResponse(error); }
}
