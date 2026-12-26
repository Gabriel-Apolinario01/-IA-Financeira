// Read at runtime on the server. An explicitly empty owner is significant for local pairing.
/** @param {string} name @param {Record<string, string | undefined>} [env] */
export function finpilotEnv(name, env = process.env) {
  const current = env['FINPILOT_' + name];
  const legacy = env['LAS_' + name];
  if (current !== undefined && legacy !== undefined && current !== legacy) {
    throw new Error('Configuração conflitante para FINPILOT_' + name + ' e LAS_' + name + '.');
  }
  return current ?? legacy;
}

// A partial migration must never send an existing secret to a newly configured URL.
/** @param {Record<string, string | undefined>} [env] */
export function bankServiceCredentials(env = process.env) {
  const base = finpilotEnv('BANK_SERVICE_URL', env);
  const secret = finpilotEnv('BANK_SERVICE_SECRET', env);
  if (base && secret && !(env.FINPILOT_BANK_SERVICE_URL && env.FINPILOT_BANK_SERVICE_SECRET)
    && !(env.LAS_BANK_SERVICE_URL && env.LAS_BANK_SERVICE_SECRET)) {
    throw new Error('Use o mesmo prefixo para a URL e o segredo do serviço bancário.');
  }
  return { base, secret };
}
