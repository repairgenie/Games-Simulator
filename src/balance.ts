// All tunable numbers for Gold Miner RPG live here.

export const BALANCE = {
  startCash: 0,

  mine: {
    capacity: 50_000,
    loadBase: 350,
    loadSpread: 0.1, // load is loadBase ± 10%
    mineSeconds: 10,
    refillSeconds: 30 * 60,
    refillSlots: 12,
    walkSpeed: 185, // pixels per second
  },

  bank: {
    pricePerGold: 55,
  },

  codes: {
    minAmount: 1,
    maxAmount: 250_000,
  },

  claw: {
    playPrice: 2_500,
    positionSeconds: 20,
    /** Seconds the claw needs for lift and travel. */
    liftSeconds: 2.2,
    travelSeconds: 1.6,
    userUnits: {
      gripThresholdBase: 0.4,
      gripThresholdSlope: 0.6,
      slipRelief: 0.7, // how much extra grip above the threshold reduces slip
      slipReliefSpan: 0.3,
      slipMinFactor: 0.3,
    },
    difficulties: {
      easy: {
        title: "Easy",
        blurb: "Strong claw. High grip, low slip. Small prizes win often.",
        base: 0.8,
        sigma: 0.14,
        slip: 0.06,
        reach: 0.75,
        tiers: [
          { tier: "small", value: 10_000, weight: 0.25, count: 11 },
          { tier: "mid", value: 14_000, weight: 0.55, count: 6 },
          { tier: "big", value: 34_000, weight: 0.8, count: 3 },
          { tier: "jackpot", value: 250_000, weight: 1.08, count: 1 },
        ],
      },
      medium: {
        title: "Medium",
        blurb: "Normal machine. Balanced grip and slip. Better prizes.",
        base: 0.68,
        sigma: 0.18,
        slip: 0.12,
        reach: 0.7,
        tiers: [
          { tier: "small", value: 12_500, weight: 0.2, count: 10 },
          { tier: "mid", value: 24_000, weight: 0.5, count: 6 },
          { tier: "big", value: 85_000, weight: 0.8, count: 3 },
          { tier: "jackpot", value: 250_000, weight: 0.97, count: 1 },
        ],
      },
      hard: {
        title: "Hard",
        blurb: "Weak claw. High slip. Big prizes and the $250,000 jackpot.",
        base: 0.58,
        sigma: 0.22,
        slip: 0.2,
        reach: 0.65,
        tiers: [
          { tier: "small", value: 20_000, weight: 0.2, count: 10 },
          { tier: "mid", value: 37_500, weight: 0.45, count: 5 },
          { tier: "big", value: 125_000, weight: 0.75, count: 3 },
          { tier: "jackpot", value: 250_000, weight: 0.885, count: 1 },
        ],
      },
    },
  },

  slots: {
    bets: [500, 1_000, 2_000, 5_000, 10_000],
    defaultBet: 1_000,
    lineCount: 20,
    maxWinPerSpin: 250_000,
    freeSpinsMultiplier: 2,
    freeSpins: { 3: 8, 4: 12, 5: 20 } as Record<number, number>,
  },
} as const;

export type ClawDifficulty = keyof typeof BALANCE.claw.difficulties;
export const CLAW_DIFFICULTIES = Object.keys(BALANCE.claw.difficulties) as ClawDifficulty[];
