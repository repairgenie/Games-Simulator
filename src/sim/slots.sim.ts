// Monte Carlo for the slot machine: npm run sim:slots
import { BALANCE } from "../balance";
import { evaluateStats } from "../games/slots/stats";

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

const SPINS = Number(process.argv[2] ?? 2_000_000);
const rng = mulberry32(987654321);
const t0 = Date.now();
const s = evaluateStats(SPINS, rng);
const secs = ((Date.now() - t0) / 1000).toFixed(1);
const pct = (v: number) => (v * 100).toFixed(2) + "%";

console.log(`Slots simulation: ${SPINS.toLocaleString()} spins in ${secs}s`);
console.log(`RTP total          : ${pct(s.rtp)}   (target ${pct(0.96).replace("%", "0%")} ± 0.3%)`);
console.log(`  base line wins   : ${pct(s.rtpLineBase)}`);
console.log(`  base scatter pays: ${pct(s.rtpScatterBase)}`);
console.log(`  free spins       : ${pct(s.rtpFree)}`);
console.log(`Hit rate (any win) : ${pct(s.hitRate)}`);
console.log(`Free spin trigger  : 1 in ${(1 / s.freeSpinRate).toFixed(0)} spins`);
console.log(`Avg free spins     : ${s.avgFreeSpins.toFixed(2)}`);
console.log(`Max win (x bet)    : ${s.maxWinX.toFixed(1)}x  (cash cap $${BALANCE.slots.maxWinPerSpin.toLocaleString()})`);
console.log(`Capped spins       : ${s.cappedRate > 0 ? (s.cappedRate * 100).toFixed(4) + "%" : "0%"}`);
console.log(`Volatility (std)   : ${s.stdX.toFixed(1)}x bet per spin`);
