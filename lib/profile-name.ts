export function resolveProfileName(customName: string, accountName = ""): string {
  return customName.trim() || accountName.trim();
}
