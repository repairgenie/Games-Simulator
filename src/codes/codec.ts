// Gift code format: GMN-XXXX-XXXX-XXXX
// 12 Base32 characters = 60 bits: amount (20) | nonce (20) | tag (20).
// tag = first 20 bits of HMAC-SHA256(secret, "GMN:" + amount + ":" + nonce).
// Works in the browser and in Node (Node 22 has global crypto.subtle).

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford Base32
const PREFIX = "GMN";
const FIELD_BITS = 20;
const FIELD_MAX = (1 << FIELD_BITS) - 1;
export const FIELD_CHARS = 4;
export const DATA_CHARS = FIELD_CHARS * 3;

const CHAR_VALUE: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) CHAR_VALUE[ALPHABET[i]] = i;

/** Strip formatting and the GMN prefix, uppercase, and map easy-to-confuse letters (O->0, I/L->1). */
export function normalizeCode(input: string): string {
  let out = "";
  const upper = input.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1");
  for (const ch of upper) {
    if (ch in CHAR_VALUE) out += ch;
    if (out.length === DATA_CHARS + PREFIX.length) break;
  }
  if (out.startsWith(PREFIX)) out = out.slice(PREFIX.length);
  return out.slice(0, DATA_CHARS);
}

function valueToChars(value: number, count: number): string {
  let s = "";
  for (let i = count - 1; i >= 0; i--) {
    s += ALPHABET[(value >>> (i * 5)) & 31];
  }
  return s;
}

function charsToValue(chars: string): number | null {
  let v = 0;
  for (const ch of chars) {
    const d = CHAR_VALUE[ch];
    if (d === undefined) return null;
    v = (v << 5) | d;
  }
  return v >>> 0;
}

function format(data: string): string {
  return [PREFIX, data.slice(0, 4), data.slice(4, 8), data.slice(8, 12)].join("-");
}

async function hmacTag(secret: string, amount: number, nonce: number): Promise<number> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const msg = enc.encode(`GMN:${amount}:${nonce}`);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
  // First 20 bits (big endian, from 3 bytes).
  return ((sig[0] << 12) | (sig[1] << 4) | (sig[2] >>> 4)) & FIELD_MAX;
}

export function randomNonce(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] & FIELD_MAX;
}

export interface GeneratedCode {
  code: string;
  amount: number;
  nonce: number;
}

export async function generateCode(
  secret: string,
  amount: number,
  nonce: number = randomNonce(),
): Promise<GeneratedCode> {
  if (!Number.isInteger(amount) || amount < 1 || amount > FIELD_MAX) {
    throw new Error(`Amount must be a whole number from 1 to ${FIELD_MAX}.`);
  }
  const tag = await hmacTag(secret, amount, nonce);
  const data =
    valueToChars(amount, FIELD_CHARS) +
    valueToChars(nonce & FIELD_MAX, FIELD_CHARS) +
    valueToChars(tag, FIELD_CHARS);
  return { code: format(data), amount, nonce: nonce & FIELD_MAX };
}

export type VerifyResult =
  | { valid: true; amount: number; nonce: number; code: string }
  | { valid: false; reason: "format" | "signature"; code: string };

/** Check a code against one secret, or against a list of secrets (current first, then older ones). */
export async function verifyCode(secret: string | string[], input: string): Promise<VerifyResult> {
  const secrets = Array.isArray(secret) ? secret : [secret];
  const data = normalizeCode(input);
  if (data.length !== DATA_CHARS) return { valid: false, reason: "format", code: input };
  const amount = charsToValue(data.slice(0, 4));
  const nonce = charsToValue(data.slice(4, 8));
  const tag = charsToValue(data.slice(8, 12));
  if (amount === null || nonce === null || tag === null) return { valid: false, reason: "format", code: input };
  if (amount < 1) return { valid: false, reason: "signature", code: format(data) };
  for (const s of secrets) {
    const expected = await hmacTag(s, amount, nonce);
    if (expected === tag) return { valid: true, amount, nonce, code: format(data) };
  }
  return { valid: false, reason: "signature", code: format(data) };
}

/** Progressively format text for the code input box, e.g. "GMN-0A1B-". */
export function formatAsTyped(input: string): string {
  const data = normalizeCode(input);
  let out = PREFIX;
  for (let i = 0; i < data.length; i += 4) {
    out += "-" + data.slice(i, i + 4);
  }
  if (data.length > 0 && data.length % 4 === 0 && data.length < DATA_CHARS) out += "-";
  return out;
}
