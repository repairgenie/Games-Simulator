import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/balance";
import {
  activeRefills,
  computeRefillStart,
  fullMine,
  minePhase,
  msUntilFull,
  rollLoad,
  takeGold,
  tickMines,
  type MineMap,
} from "../src/systems/mines";

const CAP = BALANCE.mine.capacity;
const REFILL = BALANCE.mine.refillSeconds * 1000;
const SLOTS = BALANCE.mine.refillSlots;

function mapOf(n: number): MineMap {
  const m: MineMap = {};
  for (let i = 0; i < n; i++) m[`m${i}`] = fullMine();
  return m;
}

describe("mines", () => {
  it("starts full and rolling a load stays inside 350 ± 10%", () => {
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const v = rollLoad();
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
      expect(Number.isInteger(v)).toBe(true);
    }
    expect(min).toBeGreaterThanOrEqual(315);
    expect(max).toBeLessThanOrEqual(385);
    expect(sum / n).toBeGreaterThan(347);
    expect(sum / n).toBeLessThan(353);
  });

  it("takes gold and reduces the pool", () => {
    const mines = mapOf(1);
    const { taken, mines: after } = takeGold(mines, "m0", 350, 1000);
    expect(taken).toBe(350);
    expect(after.m0.gold).toBe(CAP - 350);
    expect(after.m0.refillStartAt).toBeNull();
  });

  it("gives what is left when the pool has less than a load", () => {
    const mines = mapOf(1);
    mines.m0 = { gold: 120, emptyAt: null, refillStartAt: null };
    const { taken, mines: after } = takeGold(mines, "m0", 350, 5000);
    expect(taken).toBe(120);
    expect(after.m0.gold).toBe(0);
    expect(after.m0.refillStartAt).toBe(5000);
  });

  it("starts the refill timer at once when a slot is free and refills after 30 min", () => {
    const mines = mapOf(1);
    const now = 10_000;
    const { mines: after } = takeGold(mines, "m0", CAP, now);
    expect(after.m0.gold).toBe(0);
    expect(after.m0.emptyAt).toBe(now);
    expect(minePhase(after.m0, now)).toBe("refilling");
    expect(msUntilFull(after.m0, now)).toBe(REFILL);

    expect(tickMines(after, now + REFILL - 1).m0.gold).toBe(0);
    const done = tickMines(after, now + REFILL);
    expect(done.m0.gold).toBe(CAP);
    expect(done.m0.refillStartAt).toBeNull();
    expect(minePhase(done.m0, now + REFILL)).toBe("full");
  });

  it("runs at most 12 refill timers at a time and queues the rest in order", () => {
    let mines = mapOf(SLOTS + 2);
    const t0 = 1_000_000;
    // Empty 14 mines one second apart.
    for (let i = 0; i < SLOTS + 2; i++) {
      mines = takeGold(mines, `m${i}`, CAP, t0 + i * 1000).mines;
    }
    // First 12 start at their empty time.
    for (let i = 0; i < SLOTS; i++) {
      expect(mines[`m${i}`].refillStartAt).toBe(t0 + i * 1000);
    }
    // 13th waits for the first timer to end.
    expect(mines[`m${SLOTS}`].refillStartAt).toBe(t0 + REFILL);
    // 14th waits for the second timer to end.
    expect(mines[`m${SLOTS + 1}`].refillStartAt).toBe(t0 + 1000 + REFILL);

    expect(activeRefills(mines, t0 + SLOTS * 1000)).toBe(SLOTS);
    expect(minePhase(mines[`m${SLOTS}`], t0 + 500_000)).toBe("waiting");
    expect(minePhase(mines[`m${SLOTS}`], t0 + REFILL + 1)).toBe("refilling");

    // Offline catch-up: after 31 minutes the first 12 are full, the others are refilling.
    const caught = tickMines(mines, t0 + REFILL + 20_000);
    expect(caught.m0.gold).toBe(CAP);
    expect(caught[`m${SLOTS - 1}`].gold).toBe(CAP);
    expect(caught[`m${SLOTS}`].gold).toBe(0);
    expect(caught[`m${SLOTS}`].refillStartAt).toBe(t0 + REFILL);
    // After 61 minutes all are full.
    const all = tickMines(caught, t0 + REFILL * 2 + 30_000);
    expect(all[`m${SLOTS + 1}`].gold).toBe(CAP);
  });

  it("computeRefillStart returns now when fewer than 12 timers run", () => {
    const mines = mapOf(2);
    expect(computeRefillStart(mines, "m0", 777)).toBe(777);
  });
});
