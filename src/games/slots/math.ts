// Slot math. Pure logic, shared by the slot UI and the simulator.
// 5 reels x 3 rows, 20 fixed paylines, wild, scatter, free spins with x2 multiplier.
// Each reel cell is drawn independently from that reel's weighted table.

import { BALANCE } from "../../balance";

export const SYMBOLS = ["TEN", "JACK", "QUEEN", "KING", "ACE", "PICK", "NUGGET", "BAR", "WILD", "SCATTER"] as const;
export type SymbolId = (typeof SYMBOLS)[number];
export const ROWS = 3;
export const REELS = 5;
export const LINE_COUNT = BALANCE.slots.lineCount;

export const SYMBOL_LABEL: Record<SymbolId, string> = {
  TEN: "10",
  JACK: "J",
  QUEEN: "Q",
  KING: "K",
  ACE: "A",
  PICK: "⛏",
  NUGGET: "●",
  BAR: "▮",
  WILD: "★",
  SCATTER: "⌂",
};

/** Payouts as a multiple of the line bet. */
export const PAYTABLE: Record<SymbolId, Partial<Record<3 | 4 | 5, number>>> = {
  TEN: { 3: 8, 4: 30, 5: 115 },
  JACK: { 3: 8, 4: 30, 5: 142 },
  QUEEN: { 3: 10, 4: 40, 5: 170 },
  KING: { 3: 12, 4: 50, 5: 228 },
  ACE: { 3: 15, 4: 60, 5: 342 },
  PICK: { 3: 25, 4: 100, 5: 571 },
  NUGGET: { 3: 35, 4: 150, 5: 952 },
  BAR: { 3: 50, 4: 240, 5: 1618 },
  WILD: { 3: 100, 4: 500, 5: 5708 },
  SCATTER: {},
};

/** Scatter pays as a multiple of the TOTAL bet, anywhere on the reels. */
export const SCATTER_PAY: Partial<Record<3 | 4 | 5, number>> = { 3: 7, 4: 28, 5: 140 };

/** Weight of each symbol per reel (reel index 0..4). */
export const REEL_WEIGHTS: Record<SymbolId, number>[] = [
  { TEN: 22, JACK: 20, QUEEN: 18, KING: 16, ACE: 14, PICK: 12, NUGGET: 10, BAR: 7, WILD: 3, SCATTER: 4 },
  { TEN: 20, JACK: 18, QUEEN: 16, KING: 14, ACE: 12, PICK: 10, NUGGET: 8, BAR: 6, WILD: 3, SCATTER: 4 },
  { TEN: 18, JACK: 16, QUEEN: 14, KING: 12, ACE: 10, PICK: 8, NUGGET: 6, BAR: 5, WILD: 3, SCATTER: 3 },
  { TEN: 20, JACK: 18, QUEEN: 16, KING: 14, ACE: 12, PICK: 10, NUGGET: 8, BAR: 6, WILD: 3, SCATTER: 4 },
  { TEN: 22, JACK: 20, QUEEN: 18, KING: 16, ACE: 14, PICK: 12, NUGGET: 10, BAR: 7, WILD: 3, SCATTER: 4 },
];

/** 20 paylines: row index (0 = top, 1 = middle, 2 = bottom) for each of the 5 reels. */
export const PAYLINES: number[][] = [
  [0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 0, 0],
  [2, 2, 1, 2, 2],
  [1, 0, 1, 0, 1],
  [1, 2, 1, 2, 1],
  [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 0, 1, 0],
  [2, 1, 2, 1, 2],
  [0, 2, 0, 2, 0],
  [2, 0, 2, 0, 2],
  [0, 0, 2, 0, 0],
  [2, 2, 0, 2, 2],
  [1, 1, 0, 1, 1],
];

export type Grid = SymbolId[][]; // grid[reel][row]

export interface LineWin {
  line: number; // 0-based index into PAYLINES
  symbol: SymbolId;
  count: number;
  /** Multiplier of the line bet (after the free-spin multiplier). */
  mult: number;
  win: number;
}

export interface GridEval {
  grid: Grid;
  lineWins: LineWin[];
  scatterCount: number;
  scatterWin: number;
  /** Total win in cash for this spin (already includes the multiplier). */
  win: number;
  multiplier: number;
}

export interface SpinOutcome {
  bet: number;
  base: GridEval;
  freeSpins: GridEval[];
  freeSpinsAwarded: number;
  totalWin: number;
  capped: boolean;
}

/** Uniform integer in [0, n) from a float RNG (unbiased enough for weighted tables). */
function pickWeighted(weights: Record<SymbolId, number>, total: number, rng: () => number): SymbolId {
  let r = rng() * total;
  for (const s of SYMBOLS) {
    r -= weights[s];
    if (r < 0) return s;
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

const REEL_TOTALS = REEL_WEIGHTS.map((w) => SYMBOLS.reduce((sum, s) => sum + w[s], 0));

export function drawGrid(rng: () => number = Math.random): Grid {
  const grid: Grid = [];
  for (let reel = 0; reel < REELS; reel++) {
    const col: SymbolId[] = [];
    for (let row = 0; row < ROWS; row++) col.push(pickWeighted(REEL_WEIGHTS[reel], REEL_TOTALS[reel], rng));
    grid.push(col);
  }
  return grid;
}

/** Evaluate one payline. Returns null if no win. */
export function evalLine(cells: SymbolId[]): { symbol: SymbolId; count: number; mult: number } | null {
  let symbol: SymbolId | null = null;
  let count = 0;
  for (const cell of cells) {
    if (cell === "SCATTER") break;
    if (cell === "WILD") {
      count++;
      continue;
    }
    if (symbol === null) symbol = cell;
    if (cell === symbol) count++;
    else break;
  }
  // All wilds so far: use the wild paytable.
  const paySym: SymbolId = symbol ?? "WILD";
  if (count < 3) return null;
  const pay = PAYTABLE[paySym][count as 3 | 4 | 5];
  if (!pay) return null;
  return { symbol: paySym, count, mult: pay };
}

export function evalGrid(grid: Grid, totalBet: number, multiplier: number, betMultiplier = 1): GridEval {
  const lineBet = totalBet / LINE_COUNT;
  const lineWins: LineWin[] = [];
  for (let i = 0; i < PAYLINES.length; i++) {
    const line = PAYLINES[i];
    const cells = line.map((row, reel) => grid[reel][row]);
    const res = evalLine(cells);
    if (res) {
      lineWins.push({
        line: i,
        symbol: res.symbol,
        count: res.count,
        mult: res.mult * multiplier,
        win: Math.round(lineBet * res.mult * multiplier * betMultiplier),
      });
    }
  }
  let scatterCount = 0;
  for (let reel = 0; reel < REELS; reel++) {
    for (let row = 0; row < ROWS; row++) if (grid[reel][row] === "SCATTER") scatterCount++;
  }
  const scatterMult = scatterCount >= 5 ? 5 : scatterCount >= 3 ? (scatterCount as 3 | 4) : 0;
  const scatterWin = scatterMult
    ? Math.round(totalBet * (scatterMult === 5 ? SCATTER_PAY[5]! : SCATTER_PAY[scatterMult as 3 | 4]!) * multiplier * betMultiplier)
    : 0;
  const win = lineWins.reduce((s, w) => s + w.win, 0) + scatterWin;
  return { grid, lineWins, scatterCount, scatterWin, win, multiplier };
}

/** Full paid spin: base game plus any free spins. Win is capped at BALANCE.slots.maxWinPerSpin. */
export function playSpin(bet: number, rng: () => number = Math.random): SpinOutcome {
  const cap = BALANCE.slots.maxWinPerSpin;
  const baseGrid = drawGrid(rng);
  // Evaluate at betMultiplier 1 first, so the cap can be applied to the total.
  const base = evalGrid(baseGrid, bet, 1);
  let total = base.win;
  let capped = false;
  const fsTable = BALANCE.slots.freeSpins;
  const awarded = fsTable[Math.min(5, base.scatterCount)] ?? 0;
  const freeSpins: GridEval[] = [];
  let remaining = awarded;
  let spinsPlayed = 0;
  const guard = 500;
  while (remaining > 0 && spinsPlayed < guard) {
    remaining--;
    spinsPlayed++;
    const g = drawGrid(rng);
    const ev = evalGrid(g, bet, BALANCE.slots.freeSpinsMultiplier);
    freeSpins.push(ev);
    total += ev.win;
    const extra = fsTable[Math.min(5, ev.scatterCount)] ?? 0;
    remaining += extra;
    if (total >= cap) {
      total = cap;
      capped = true;
      break;
    }
  }
  if (total > cap) {
    total = cap;
    capped = true;
  }
  return { bet, base, freeSpins, freeSpinsAwarded: awarded, totalWin: total, capped };
}

/** Browser RNG using crypto.getRandomValues. */
export function secureRng(): () => number {
  const buf = new Uint32Array(1);
  return () => {
    crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  };
}
