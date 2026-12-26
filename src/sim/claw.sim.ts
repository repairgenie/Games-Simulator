// Monte Carlo for the claw machine: npm run sim:claw
import { BALANCE, CLAW_DIFFICULTIES } from "../balance";
import { buildPile, clawConfig, gripThreshold, resolveGrab } from "../games/claw/model";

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

const DROPS = 400_000;
const price = BALANCE.claw.playPrice;

for (const diff of CLAW_DIFFICULTIES) {
  const cfg = clawConfig(diff);
  const pile = buildPile(cfg);
  const rng = mulberry32(12345);
  console.log(`\n=== ${diff.toUpperCase()} (price $${price.toLocaleString()}) ===`);
  console.log("tier      value    weight  thresh   winRate   avgPrizeIfWon   EV/play    RTP");
  for (const spec of cfg.tiers) {
    let wins = 0;
    let paid = 0;
    for (let i = 0; i < DROPS; i++) {
      // Centered drop on a prize of this tier.
      const o = resolveGrab(cfg, spec, 0, rng);
      if (o.won) {
        wins++;
        paid += o.value;
      }
    }
    const winRate = wins / DROPS;
    const ev = paid / DROPS;
    console.log(
      `${spec.tier.padEnd(9)} $${String(spec.value).padStart(7)}  ${spec.weight.toFixed(2)}   ${gripThreshold(spec.weight).toFixed(3)}   ${(winRate * 100).toFixed(2).padStart(6)}%   $${(wins ? paid / wins : 0).toFixed(0).padStart(9)}      $${ev.toFixed(0).padStart(7)}   ${((ev / price) * 100).toFixed(1)}%`,
    );
  }
  // A careless player: offset uniform in [0, 1.4 * reach].
  let ev = 0;
  let wins = 0;
  for (let i = 0; i < DROPS; i++) {
    const spec = pile[Math.floor(rng() * pile.length)];
    const offset = rng() * cfg.reach * 1.4;
    const o = resolveGrab(cfg, spec, offset, rng);
    if (o.won) {
      wins++;
      ev += o.value;
    }
  }
  console.log(
    `Uniform pile + sloppy aim: winRate ${((wins / DROPS) * 100).toFixed(1)}%  RTP ${(((ev / DROPS) / price) * 100).toFixed(1)}%`,
  );
}
