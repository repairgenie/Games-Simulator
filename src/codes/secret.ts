// Shared secret for code signing. Comes from VITE_CODE_SECRET at build time.
// Built-in default keeps local play working without a .env file.
const DEFAULT_SECRET = "goldmaster-dev-secret";
// Secret used before the Gold Master rename. Codes signed with it still work.
const LEGACY_SECRET = "goldminer-dev-secret";

export function gameSecret(): string {
  const env = (import.meta as unknown as { env?: Record<string, string> }).env;
  return env?.VITE_CODE_SECRET || DEFAULT_SECRET;
}

/** Secrets to try when a code is redeemed: the current one first, then the old one. */
export function gameSecrets(): string[] {
  const current = gameSecret();
  return current === LEGACY_SECRET ? [current] : [current, LEGACY_SECRET];
}
