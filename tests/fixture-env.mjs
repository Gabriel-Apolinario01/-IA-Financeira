// Leave runner settings (ports, browser, validation directory) intact. Test code supplies
// its own bank and email settings regardless of which prefix the caller uses.
/** @param {NodeJS.ProcessEnv} [env] @returns {NodeJS.ProcessEnv} */
export function fixtureEnv(env = process.env) {
  const clean = { ...env };
  for (const key of Object.keys(clean)) {
    if (/^(?:FINPILOT|LAS)_(?:BANK_|SYNTHETIC_DATABASE_URL$|EMAIL_FLOWS$|REQUIRE_VERIFIED_EMAIL$)/i.test(key)) {
      delete clean[key];
    }
  }
  return clean;
}
