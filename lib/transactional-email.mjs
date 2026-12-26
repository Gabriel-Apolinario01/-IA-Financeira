import { finpilotEnv } from './finpilot-env.mjs';
/** @typedef {(message: {to: string, subject: string, text: string}) => Promise<void>} Transport */

// Composition point for a future approved provider. Tests inject their own transport.
export const transactionalEmail = {
  /** @returns {Transport | null} */
  transport() { return null; },
};

export function emailFlowsAvailable() {
  return finpilotEnv('EMAIL_FLOWS') === 'true' && Boolean(transactionalEmail.transport());
}

/** @param {string} origin @param {Transport} send */
export function emailCallbacks(origin, send) {
  const deliver = async (action, subject, { user, token }) => {
    const link = new URL('/login/conta/' + action, origin);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      await send({ to: user.email, subject, text: subject + ' pelo link abaixo. Se você não fez esta solicitação, ignore esta mensagem.\n\n' + link.href });
    } catch {
      // The public request must look the same for existing and absent accounts.
      console.error('auth_email_delivery_failed');
    }
  };
  return {
    sendResetPassword: data => deliver('redefinir', 'Redefina sua senha do FinPilot', data),
    sendVerificationEmail: data => deliver('confirmar', 'Confirme seu e-mail do FinPilot', data),
  };
}
