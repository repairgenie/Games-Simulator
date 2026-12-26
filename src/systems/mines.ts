// Pure mine logic. No React, no browser APIs.
// Timers use epoch milliseconds so offline catch-up works with the same code.

import { BALANCE } from "../balance";

export interface MineState {
  gold: number;
  emptyAt: number | null; // epoch ms when the mine hit 0
  refillStartAt: number | null; // epoch ms when the 30-minute timer started (null = waiting for a slot)
}

export type MineMap = Record<string, MineState>;

const CAP = BALANCE.mine.capacity;
const REFILL_MS = BALANCE.mine.refillSeconds * 1000;
const SLOTS = BALANCE.mine.refillSlots;

export function fullMine(): MineState {
  return { gold: CAP, emptyAt: null, refillStartAt: null };
}

export function finishAt(m: MineState): number {
  return m.refillStartAt !== null ? m.refillStartAt + REFILL_MS : Infinity;
}

/**
 * When a mine empties at time t, find the time its refill timer can start.
 * A slot is free now if fewer than SLOTS other mines have a timer that is
 * still running at t (or starts at/after t). Otherwise the timer starts when
 * the earliest relevant timer finishes.
 */
export function computeRefillStart(mines: MineMap, emptyId: string, t: number): number {
  const busy: number[] = [];
  for (const [id, m] of Object.entries(mines)) {
    if (id === emptyId) continue;
    if (m.gold > 0 || m.refillStartAt === null) continue;
    const finish = finishAt(m);
    const start = m.refillStartAt;
    if (finish <= t) continue; // already done by t
    if (start > t) {
      // Scheduled in the future: it holds a slot once it starts.
      busy.push(finish);
      continue;
    }
    busy.push(finish);
  }
  if (busy.length < SLOTS) return t;
  busy.sort((a, b) => a - b);
  return busy[busy.length - SLOTS];
}

/** Complete every refill whose timer has ended by `now`. Returns a new map (or the same if nothing changed). */
export function tickMines(mines: MineMap, now: number): MineMap {
  let changed = false;
  const next: MineMap = {};
  for (const [id, m] of Object.entries(mines)) {
    if (m.gold <= 0 && m.refillStartAt !== null && finishAt(m) <= now) {
      next[id] = fullMine();
      changed = true;
    } else {
      next[id] = m;
    }
  }
  return changed ? next : mines;
}

/**
 * Take one mining load out of a mine. Returns the amount taken and the new map.
 * If the mine has less than `want`, you get what is left.
 */
export function takeGold(
  mines: MineMap,
  id: string,
  want: number,
  now: number,
): { taken: number; mines: MineMap } {
  const m = mines[id];
  if (!m || m.gold <= 0 || want <= 0) return { taken: 0, mines };
  const taken = Math.min(want, m.gold);
  const left = m.gold - taken;
  const next: MineMap = { ...mines };
  if (left > 0) {
    next[id] = { ...m, gold: left };
    return { taken, mines: next };
  }
  // Mine is empty: schedule its refill slot.
  const emptied: MineState = { gold: 0, emptyAt: now, refillStartAt: null };
  next[id] = emptied;
  const startAt = computeRefillStart(next, id, now);
  next[id] = { ...emptied, refillStartAt: startAt };
  return { taken, mines: next };
}

export type MinePhase = "full" | "partly" | "refilling" | "waiting";

export function minePhase(m: MineState, now: number): MinePhase {
  if (m.gold >= CAP) return "full";
  if (m.gold > 0) return "partly";
  if (m.refillStartAt === null || m.refillStartAt > now) return "waiting";
  return "refilling";
}

/** Milliseconds until a mine is full again (0 if it has gold). */
export function msUntilFull(m: MineState, now: number): number {
  if (m.gold > 0) return 0;
  if (m.refillStartAt === null) return Infinity;
  return Math.max(0, finishAt(m) - now);
}

/** Number of mines whose refill timer is running at `now`. Never more than 12. */
export function activeRefills(mines: MineMap, now: number): number {
  let n = 0;
  for (const m of Object.values(mines)) {
    if (m.gold <= 0 && m.refillStartAt !== null && m.refillStartAt <= now && finishAt(m) > now) n++;
  }
  return n;
}

export function rollLoad(rng: () => number = Math.random): number {
  const { loadBase, loadSpread } = BALANCE.mine;
  const factor = 1 + (rng() * 2 - 1) * loadSpread;
  return Math.round(loadBase * factor);
}
