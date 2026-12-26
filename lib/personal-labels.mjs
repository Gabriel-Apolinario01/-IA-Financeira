// Aliases reach the browser. Reject even embedded values, including short credentials.
const identifier = /[0-9a-f]{8}(?:-?[0-9a-f]{4}){3}-?[0-9a-f]{12}/i;

/** @param {Record<string,unknown>} config @param {number} itemCount */
export function validPersonalLabels(config, itemCount) {
  const labels = config.PLUGGY_PERSONAL_LABELS;
  if (labels === undefined) return true;
  if (!Array.isArray(labels) || labels.length !== itemCount || itemCount < 1 || itemCount > 5) return false;
  const secrets = [config.PLUGGY_CLIENT_ID, config.PLUGGY_CLIENT_SECRET, config.PLUGGY_WEBHOOK_SECRET]
    .filter(secret => typeof secret === 'string' && secret.length);
  const seen = new Set();
  for (const label of labels) {
    if (typeof label !== 'string' || !label || label !== label.trim() || [...label].length > 40
      || /[\p{C}\p{Zl}\p{Zp}]/u.test(label)) return false;
    const normalized = label.normalize('NFKC').toLowerCase();
    if (identifier.test(normalized) || seen.has(normalized)
      || secrets.some(secret => normalized.includes(secret.normalize('NFKC').toLowerCase()))) return false;
    seen.add(normalized);
  }
  return true;
}
