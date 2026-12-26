import { describe, expect, it } from "vitest";
import { CLAW_DIFFICULTIES } from "../src/balance";
import { buildPile, clawConfig, estimateWinChance, gripThreshold, resolveGrab } from "../src/games/claw/model";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("claw model", () => {
  it("makes thresholds harder for heavier prizes", () => {
    expect(gripThreshold(0.25)).toBeLessThan(gripThreshold(0.6));
    expect(gripThreshold(0.6)).toBeLessThan(gripThreshold(1.0));
  });

  it("misses when the claw is outside the prong reach", () => {
    const cfg = clawConfig("easy");
    const spec = cfg.tiers[0];
    const o = resolveGrab(cfg, spec, cfg.reach + 0.01, mulberry32(1));
    expect(o.won).toBe(false);
    expect(o.reason).toBe("offset_miss");
  });

  it("builds a pile with the right number of prizes", () => {
    for (const d of CLAW_DIFFICULTIES) {
      const cfg = clawConfig(d);
      const pile = buildPile(cfg);
      expect(pile.length).toBe(cfg.tiers.reduce((s, t) => s + t.count, 0));
    }
  });

  it("caps every prize at $250,000", () => {
    for (const d of CLAW_DIFFICULTIES) {
      for (const t of clawConfig(d).tiers) {
        expect(t.value).toBeLessThanOrEqual(250_000);
      }
    }
  });

  it("keeps each difficulty's centered payout per play in the designed range", () => {
    const rng = mulberry32(42);
    const drops = 60_000;
    for (const d of CLAW_DIFFICULTIES) {
      const cfg = clawConfig(d);
      for (const spec of cfg.tiers) {
        let paid = 0;
        for (let i = 0; i < drops; i++) {
          const o = resolveGrab(cfg, spec, 0, rng);
          if (o.won) paid += o.value;
        }
        // Average payout per play (the prize table and the odds did not change).
        const perPlay = paid / drops;
        expect(perPlay, `${d}/${spec.tier}`).toBeGreaterThan(7_400);
        expect(perPlay, `${d}/${spec.tier}`).toBeLessThan(9_200);
      }
    }
  });

  it("win chance estimate falls with heavier prizes", () => {
    const cfg = clawConfig("easy");
    const small = cfg.tiers.find((t) => t.tier === "small")!;
    const jackpot = cfg.tiers.find((t) => t.tier === "jackpot")!;
    expect(estimateWinChance(cfg, small)).toBeGreaterThan(0.6);
    expect(estimateWinChance(cfg, jackpot)).toBeLessThan(0.1);
    expect(estimateWinChance(cfg, small)).toBeGreaterThan(estimateWinChance(cfg, jackpot));
  });

  it("easy wins more often than hard on the same prize", () => {
    const rng = mulberry32(7);
    const n = 40_000;
    const count = (d: "easy" | "hard") => {
      const cfg = clawConfig(d);
      const spec = cfg.tiers.find((t) => t.tier === "small")!;
      let w = 0;
      for (let i = 0; i < n; i++) if (resolveGrab(cfg, spec, 0, rng).won) w++;
      return w / n;
    };
    expect(count("easy")).toBeGreaterThan(count("hard"));
  });
});
