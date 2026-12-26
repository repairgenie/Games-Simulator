// Simulation statistics for the slot machine.
import { BALANCE } from "../../balance";
import { playSpin } from "./math";

export interface SlotStats {
  rtp: number;
  rtpLineBase: number;
  rtpScatterBase: number;
  rtpFree: number;
  hitRate: number;
  freeSpinRate: number;
  avgFreeSpins: number;
  maxWinX: number;
  cappedRate: number;
  stdX: number;
}

export function evaluateStats(spins: number, rng: () => number = Math.random): SlotStats {
  const bet = BALANCE.slots.defaultBet;
  let totalWin = 0;
  let lineBase = 0;
  let scatterBase = 0;
  let free = 0;
  let hits = 0;
  let triggers = 0;
  let fsCount = 0;
  let maxWinX = 0;
  let capped = 0;
  let sumSq = 0;
  for (let i = 0; i < spins; i++) {
    const o = playSpin(bet, rng);
    totalWin += o.totalWin;
    const lb = o.base.lineWins.reduce((s, w) => s + w.win, 0);
    lineBase += lb;
    scatterBase += o.base.scatterWin;
    const fs = o.freeSpins.reduce((s, f) => s + f.win, 0);
    free += fs;
    if (o.totalWin > 0) hits++;
    if (o.freeSpinsAwarded > 0) {
      triggers++;
      fsCount += o.freeSpins.length;
    }
    if (o.capped) capped++;
    const x = o.totalWin / bet;
    if (x > maxWinX) maxWinX = x;
    sumSq += x * x;
  }
  const totalBet = spins * bet;
  const mean = totalWin / totalBet;
  const varX = sumSq / spins - (totalWin / bet / spins) ** 2;
  return {
    rtp: mean,
    rtpLineBase: lineBase / totalBet,
    rtpScatterBase: scatterBase / totalBet,
    rtpFree: free / totalBet,
    hitRate: hits / spins,
    freeSpinRate: triggers / spins,
    avgFreeSpins: triggers > 0 ? fsCount / triggers : 0,
    maxWinX,
    cappedRate: capped / spins,
    stdX: Math.sqrt(Math.max(0, varX)),
  };
}
