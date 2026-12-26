import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/balance";
import { evaluateStats } from "../src/games/slots/stats";
import { LINE_COUNT, PAYTABLE, evalGrid, evalLine, playSpin, type Grid, type SymbolId } from "../src/games/slots/math";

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

describe("slots math", () => {
  it("pays 3, 4, 5 from the left on a line", () => {
    expect(evalLine(["KING", "KING", "KING", "TEN", "JACK"])).toEqual({ symbol: "KING", count: 3, mult: PAYTABLE.KING[3] });
    expect(evalLine(["KING", "KING", "KING", "KING", "JACK"])).toEqual({ symbol: "KING", count: 4, mult: PAYTABLE.KING[4] });
    expect(evalLine(["KING", "KING", "KING", "KING", "KING"])).toEqual({ symbol: "KING", count: 5, mult: PAYTABLE.KING[5] });
    expect(evalLine(["KING", "KING", "TEN", "KING", "KING"])).toBeNull();
    expect(evalLine(["TEN", "JACK", "QUEEN", "KING", "ACE"])).toBeNull();
  });

  it("wild substitutes for other symbols", () => {
    expect(evalLine(["WILD", "KING", "KING", "TEN", "JACK"])).toEqual({ symbol: "KING", count: 3, mult: PAYTABLE.KING[3] });
    expect(evalLine(["WILD", "WILD", "KING", "KING", "KING"])).toEqual({ symbol: "KING", count: 5, mult: PAYTABLE.KING[5] });
    expect(evalLine(["WILD", "WILD", "WILD", "TEN", "JACK"])).toEqual({ symbol: "TEN", count: 4, mult: PAYTABLE.TEN[4] });
    expect(evalLine(["WILD", "WILD", "WILD", "WILD", "WILD"])).toEqual({ symbol: "WILD", count: 5, mult: PAYTABLE.WILD[5] });
  });

  it("scatter breaks a line and never pays on a line", () => {
    expect(evalLine(["KING", "KING", "SCATTER", "KING", "KING"])).toBeNull();
    expect(evalLine(["SCATTER", "SCATTER", "SCATTER", "SCATTER", "SCATTER"])).toBeNull();
  });

  function gridWith(cols: SymbolId[][]): Grid {
    return cols;
  }

  it("evaluates all 20 lines and scatter pays independently of the lines", () => {
    // Every cell is KING on the middle row only; top and bottom are low mismatches.
    const g = gridWith([
      ["TEN", "KING", "JACK"],
      ["QUEEN", "KING", "ACE"],
      ["JACK", "KING", "TEN"],
      ["QUEEN", "KING", "ACE"],
      ["TEN", "KING", "JACK"],
    ]);
    const ev = evalGrid(g, 1000, 1);
    const middle = ev.lineWins.find((w) => w.line === 1);
    expect(middle).toBeDefined();
    expect(middle!.symbol).toBe("KING");
    expect(middle!.count).toBe(5);
    expect(middle!.win).toBe(50 * PAYTABLE.KING[5]!);
    // V-shape line 4: [0,1,2,1,0] = TEN, KING, TEN ... no win
    expect(ev.scatterCount).toBe(0);
    expect(ev.scatterWin).toBe(0);
  });

  it("pays scatters as a multiple of total bet and doubles in free spins", () => {
    const g = gridWith([
      ["SCATTER", "TEN", "JACK"],
      ["SCATTER", "TEN", "JACK"],
      ["SCATTER", "TEN", "JACK"],
      ["QUEEN", "QUEEN", "QUEEN"],
      ["TEN", "JACK", "QUEEN"],
    ]);
    const ev = evalGrid(g, 1000, 1);
    expect(ev.scatterCount).toBe(3);
    expect(ev.scatterWin).toBe(1000 * 7);
    const fs = evalGrid(g, 1000, BALANCE.slots.freeSpinsMultiplier);
    expect(fs.scatterWin).toBe(1000 * 7 * 2);
    // Bottom row wins 3x QUEEN too.
    expect(fs.lineWins.length).toBeGreaterThan(0);
  });

  it("caps the total win of a paid spin at $250,000", () => {
    const rng = mulberry32(1);
    for (let i = 0; i < 50_000; i++) {
      const o = playSpin(10_000, rng);
      expect(o.totalWin).toBeLessThanOrEqual(BALANCE.slots.maxWinPerSpin);
      if (o.capped) expect(o.totalWin).toBe(BALANCE.slots.maxWinPerSpin);
    }
  });

  it("awards free spins only with 3+ scatters", () => {
    const rng = mulberry32(2024);
    let triggers = 0;
    for (let i = 0; i < 30_000; i++) {
      const o = playSpin(1000, rng);
      if (o.base.scatterCount >= 3) {
        triggers++;
        expect(o.freeSpinsAwarded).toBe(BALANCE.slots.freeSpins[Math.min(5, o.base.scatterCount)]);
        expect(o.freeSpins.length).toBeGreaterThanOrEqual(o.freeSpinsAwarded);
        for (const f of o.freeSpins) expect(f.multiplier).toBe(BALANCE.slots.freeSpinsMultiplier);
      } else {
        expect(o.freeSpinsAwarded).toBe(0);
        expect(o.freeSpins.length).toBe(0);
      }
    }
    expect(triggers).toBeGreaterThan(100);
  });

  it("pays out about 96% over a large sample", () => {
    const stats = evaluateStats(1_500_000, mulberry32(555));
    expect(stats.rtp).toBeGreaterThan(0.94);
    expect(stats.rtp).toBeLessThan(0.98);
    expect(stats.hitRate).toBeGreaterThan(0.25);
    expect(stats.hitRate).toBeLessThan(0.45);
    expect(LINE_COUNT).toBe(20);
  });
});
