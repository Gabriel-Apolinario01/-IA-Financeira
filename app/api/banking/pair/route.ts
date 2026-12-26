import { z } from 'zod';
import { errorResponse, jsonBody, jsonResponse } from '../../_shared';
import { pairingCodePattern } from '../../../../lib/local-pairing.mjs';
import { pairingSession, pairingWindow, submitPairing } from '../../../../lib/local-pairing-session';
import { RepositoryError } from '../../../../lib/repository';

const input = z.strictObject({ generation: z.string().min(1).max(120), code: z.string().regex(pairingCodePattern) });

export async function POST(request: Request) {
  try {
    const window = pairingWindow(request.headers);
    const body = input.safeParse(await jsonBody(request, 512));
    if (!body.success) throw new RepositoryError(400, 'Informe o código de 16 caracteres do terminal.');
    const session = await pairingSession(request.headers, window.store, body.data.generation);
    const result = await submitPairing({ ...window, ...session, code: body.data.code });
    switch (result) {
      case 'linked': return jsonResponse({ linked: true });
      case 'mismatch': throw new RepositoryError(409, 'Confira se entrou na conta escolhida no terminal e atualize esta página.');
      case 'invalid': throw new RepositoryError(403, 'Código incorreto. Confira as letras maiúsculas e minúsculas.');
      case 'locked': throw new RepositoryError(429, 'Limite de tentativas atingido. Reinicie o assistente no terminal.');
      case 'expired': throw new RepositoryError(410, 'O código perdeu a validade. Confira o terminal.');
      default: throw new RepositoryError(503, 'Confira o resultado da vinculação no terminal antes de tentar novamente.');
    }
  } catch (error) { return errorResponse(error); }
}
