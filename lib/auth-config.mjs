import { betterAuth } from 'better-auth';
import { transactionalEmail, emailCallbacks } from './transactional-email.mjs';

export function createEmailAuth(database) {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32 || !baseURL) {
    throw new Error('Configure BETTER_AUTH_SECRET (32 caracteres ou mais) e BETTER_AUTH_URL.');
  }
  const url = new URL(baseURL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.origin !== baseURL) {
    throw new Error('BETTER_AUTH_URL deve ser a origem HTTPS pública, sem caminho; HTTP somente em localhost.');
  }
  const transport = process.env.LAS_EMAIL_FLOWS === 'true' && transactionalEmail.transport();
  const required = process.env.LAS_REQUIRE_VERIFIED_EMAIL === 'true';
  if (required && !transport) throw new Error('A verificação obrigatória exige um transporte de e-mail configurado.');
  const mail = transport ? emailCallbacks(url.origin, transport) : null;
  return betterAuth({
    appName: 'IA Financeira', secret, baseURL, database,
    trustedOrigins: [url.origin],
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128, requireEmailVerification: required,
      ...(mail && { sendResetPassword: mail.sendResetPassword, resetPasswordTokenExpiresIn: 1800, revokeSessionsOnPasswordReset: true }) },
    ...(mail && { emailVerification: { sendVerificationEmail: mail.sendVerificationEmail, expiresIn: 3600,
      sendOnSignUp: true, sendOnSignIn: false, autoSignInAfterVerification: false },
      verification: { storeIdentifier: 'hashed' } }),
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } },
    rateLimit: {
      enabled: true, storage: 'database', window: 60, max: 60,
      customRules: { '/sign-up/email': { window: 60, max: 10 }, '/sign-in/email': { window: 60, max: 30 },
        '/request-password-reset': { window: 60, max: 60 }, '/send-verification-email': { window: 60, max: 60 } },
    },
    advanced: {
      useSecureCookies: url.protocol === 'https:',
      // Shared limit: never trust a client-supplied X-Forwarded-For for authentication.
      ipAddress: { ipAddressHeaders: [] },
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' },
    },
    logger: { level: 'error', log: () => console.error('authentication_service_error') },
  });
}
