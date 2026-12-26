import { describe, expect, it } from "vitest";
import { formatAsTyped, generateCode, normalizeCode, verifyCode } from "../src/codes/codec";

const SECRET = "test-secret-123";
const SECRET2 = "another-secret-456";

describe("gift codes", () => {
  it("generates a code in the GMN-XXXX-XXXX-XXXX format and verifies it", async () => {
    const g = await generateCode(SECRET, 12_500);
    expect(g.code).toMatch(/^GMN-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    const v = await verifyCode(SECRET, g.code);
    expect(v.valid).toBe(true);
    if (v.valid) {
      expect(v.amount).toBe(12_500);
      expect(v.nonce).toBe(g.nonce);
    }
  });

  it("accepts lowercase, spaces and easy-to-confuse letters", async () => {
    const g = await generateCode(SECRET, 50_000);
    const messy = "  " + g.code.toLowerCase().replace(/-/g, " ") + "  ";
    const v = await verifyCode(SECRET, messy);
    expect(v.valid).toBe(true);
    // O -> 0 and I/L -> 1
    const withLetters = g.code.replace(/0/g, "O").replace(/1/g, "l");
    const v2 = await verifyCode(SECRET, withLetters);
    expect(v2.valid).toBe(true);
  });

  it("rejects a code signed with another secret", async () => {
    const g = await generateCode(SECRET2, 100_000);
    const v = await verifyCode(SECRET, g.code);
    expect(v.valid).toBe(false);
    if (!v.valid) expect(v.reason).toBe("signature");
  });

  it("accepts a code made with an old secret from a list of secrets", async () => {
    const oldCode = await generateCode("goldminer-dev-secret", 25_000);
    const newCode = await generateCode("goldmaster-dev-secret", 7_500);
    const secrets = ["goldmaster-dev-secret", "goldminer-dev-secret"];
    const vOld = await verifyCode(secrets, oldCode.code);
    expect(vOld.valid).toBe(true);
    if (vOld.valid) expect(vOld.amount).toBe(25_000);
    const vNew = await verifyCode(secrets, newCode.code);
    expect(vNew.valid).toBe(true);
    // A code from an unrelated secret is still rejected.
    const vBad = await verifyCode(secrets, (await generateCode(SECRET2, 100)).code);
    expect(vBad.valid).toBe(false);
  });

  it("rejects a tampered amount", async () => {
    const g = await generateCode(SECRET, 1_000);
    // Flip the amount field to a nearby value.
    const data = normalizeCode(g.code);
    const v0 = await verifyCode(SECRET, g.code);
    expect(v0.valid).toBe(true);
    // Change the last char of the amount field.
    const chars = data.split("");
    chars[3] = chars[3] === "0" ? "1" : "0";
    const tampered = "GMN-" + chars.join("");
    const v = await verifyCode(SECRET, tampered);
    expect(v.valid).toBe(false);
  });

  it("makes unique codes for the same amount", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const g = await generateCode(SECRET, 10_000);
      seen.add(g.code);
    }
    expect(seen.size).toBe(50);
  });

  it("rejects bad format", async () => {
    const v = await verifyCode(SECRET, "GMN-1234");
    expect(v.valid).toBe(false);
    if (!v.valid) expect(v.reason).toBe("format");
  });

  it("rejects amount 0 and amounts above the 20-bit field", async () => {
    await expect(generateCode(SECRET, 0)).rejects.toThrow();
    await expect(generateCode(SECRET, 1_048_576)).rejects.toThrow();
  });

  it("formats text as the player types", () => {
    expect(formatAsTyped("gmn")).toBe("GMN");
    expect(formatAsTyped("gmn1234")).toBe("GMN-1234-");
    expect(formatAsTyped("gmn-1234")).toBe("GMN-1234-");
    expect(formatAsTyped("abc")).toBe("GMN-ABC");
  });
});
