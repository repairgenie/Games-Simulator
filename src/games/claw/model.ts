// Claw machine grip model. Pure logic, shared by the 3D game and the simulator.

import { BALANCE, type ClawDifficulty } from "../../balance";

export type Tier = "small" | "mid" | "big" | "jackpot";

export interface TierSpec {
  tier: Tier;
  value: number;
  weight: number;
  count: number;
}

export interface ClawConfig {
  base: number;
  sigma: number;
  slip: number;
  reach: number;
  tiers: readonly TierSpec[];
}

export type MissReason = "offset_miss" | "grip_slip" | "lift_slip" | "win";

export interface ClawOutcome {
  won: boolean;
  tier: Tier;
  value: number;
  reason: MissReason;
  /** Grip score rolled for this drop (only meaningful after an offset hit). */
  grip: number;
  /** Which of the 3 lift checks failed (1..3), 0 if none. */
  slipCheck: number;
}

export function clawConfig(difficulty: ClawDifficulty): ClawConfig {
  return BALANCE.claw.difficulties[difficulty] as ClawConfig;
}

export function gripThreshold(weight: number): number {
  const u = BALANCE.claw.userUnits;
  return u.gripThresholdBase + u.gripThresholdSlope * weight;
}

/** Standard normal from a uniform RNG (Box-Muller). */
export function gaussian(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Resolve one grab attempt.
 * offset = horizontal distance (world units) from the claw center to the prize center.
 * Returns the outcome. The 3D scene plays the same steps so the visuals match the result.
 */
export function resolveGrab(
  config: ClawConfig,
  spec: TierSpec,
  offset: number,
  rng: () => number = Math.random,
  liftChecks = 3,
): ClawOutcome {
  const u = BALANCE.claw.userUnits;
  const grip = config.base + config.sigma * gaussian(rng);
  const t = gripThreshold(spec.weight);

  if (offset > config.reach) {
    return { won: false, tier: spec.tier, value: spec.value, reason: "offset_miss", grip, slipCheck: 0 };
  }
  if (grip < t) {
    return { won: false, tier: spec.tier, value: spec.value, reason: "grip_slip", grip, slipCheck: 0 };
  }
  // Extra grip above the threshold makes a slip less likely.
  const relief = Math.min(1, Math.max(0, (grip - t) / u.slipReliefSpan));
  const slipFactor = Math.max(u.slipMinFactor, 1 - u.slipRelief * relief);
  const slipChance = config.slip * slipFactor;
  for (let i = 1; i <= liftChecks; i++) {
    if (rng() < slipChance) {
      return { won: false, tier: spec.tier, value: spec.value, reason: "lift_slip", grip, slipCheck: i };
    }
  }
  return { won: true, tier: spec.tier, value: spec.value, reason: "win", grip, slipCheck: 0 };
}

/** Analytic estimate of win chance for a centered drop on a prize of this tier. */
export function estimateWinChance(config: ClawConfig, spec: TierSpec): number {
  const u = BALANCE.claw.userUnits;
  const t = gripThreshold(spec.weight);
  const z0 = (t - config.base) / config.sigma;
  const step = 0.05;
  let total = 0;
  for (let z = z0; z < z0 + 8; z += step) {
    const g = config.base + config.sigma * (z + step / 2);
    const phi = Math.exp(-0.5 * (z + step / 2) ** 2) / Math.sqrt(2 * Math.PI);
    const relief = Math.min(1, Math.max(0, (g - t) / u.slipReliefSpan));
    const slip = config.slip * Math.max(u.slipMinFactor, 1 - u.slipRelief * relief);
    total += Math.pow(1 - slip, 3) * phi * step;
  }
  return Math.min(1, total);
}

/** Prize list for one fresh pile: one entry per prize, in a stable order. */
export function buildPile(config: ClawConfig): TierSpec[] {
  const pile: TierSpec[] = [];
  for (const t of config.tiers) {
    for (let i = 0; i < t.count; i++) pile.push(t);
  }
  return pile;
}
