// Shared secret for code signing. Comes from VITE_CODE_SECRET at build time.
// Built-in default keeps local play working without a .env file.
const DEFAULT_SECRET = "goldminer-dev-secret";

export function gameSecret(): string {
  const env = (import.meta as unknown as { env?: Record<string, string> }).env;
  return env?.VITE_CODE_SECRET || DEFAULT_SECRET;
}
