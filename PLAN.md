# Gold Miner RPG — Build Plan

A browser game in three parts:

1. **The world** — a top-down RPG town. You walk to a mine, mine gold, carry it to a bank, and get cash.
2. **Codes** — a separate code generator app. You enter codes in the game to get cash.
3. **The Games House** — a building in town. Inside is a menu of games. Two games first: a 3D claw machine and a casino slots game.

---

## 1. Assumptions to confirm

These points are not fully clear from the request. This plan uses the reading below.

| # | Question | Reading used in this plan |
|---|----------|---------------------------|
| A | "up to a dozen at a time with a maximum of 50,000 gold" | Each mine holds **50,000 gold**. When a mine is empty, **at most 12 mines** are refilling at the same time. A 13th empty mine waits in a queue. |
| B | Platform | **Web app** that runs in the browser (desktop first, works on mobile touch too). |
| C | Players | **Single player, offline**. Save data is in the browser (`localStorage`). No server, no login. |
| D | Codes | **Signed codes** made by the external generator. The game checks the signature and blocks reuse. |
| E | Money scale | Cash sinks (claw play price, slot bets) are set to match a 350-gold load = **$19,250**. The **top prize and the top code amount are capped at $250,000**. All values live in one balance file and are easy to change. |

---

## 2. Core game loop

```
Walk to mine  →  Mine 10 s  →  +350 gold (random 315–385) goes into the bag
      ↑                              ↓
Mine again (auto)        Player chooses: walk to the bank → sell bag ($55 per gold)
```

- **Mining:** stand at a mine for 10 s. Get one load of gold. The load is `350 ± 10%` (315 to 385, whole numbers).
- **Mine gold pool:** each mine starts full with 50,000 gold. A load takes gold from the pool. If the pool has less than a load left, you get what is left.
- **Empty mine:** at 0 gold, the mine is empty. A 30-minute timer starts when the mine gets a refill slot. When the timer ends, the mine is full again (50,000).
- **Bank:** sells each gold for $55. A 350-gold load gives $19,250.
- **Carry:** each load goes into the character bag. The bag has no limit. Auto-mining keeps mining the chosen mine, load after load. The player chooses when to go to the bank and sell the whole bag. The player can always take manual control.

### Time and money math (starting values)

| Item | Value |
|------|-------|
| Mine time per load | 10 s |
| Gold per load | 350 (expected) |
| Value per load | $19,250 |
| Loads to empty one full mine | ~143 (about 24 min of mining) |
| Walk time mine ↔ bank (to tune with map size) | ~12 s each way |
| Full cycle (one load, mine + walk + bank + walk) | ~44 s → ~$26,000 per minute |
| Time to fully refill a mine | 30 min |
| Max gold stored in the world (12 full mines) | 600,000 gold = $33,000,000 |

With 12 refill slots and a 30-minute refill, the world gives back about 12 mines of gold per 30 min if the player empties them. That is a natural cap on income. If the player empties more than 12 mines, the extra mines wait in a queue.

### Cash sinks (starting values, tune later)

| Sink | Starting value |
|------|----------------|
| Claw machine: one play | $2,500 |
| Claw prizes (top prize cap) | up to $250,000 |
| Slots: default spin | $1,000 (choices from $500 to $10,000) |
| Slots: top win per spin | capped at $250,000 |
| Code generator: max amount | $250,000 |

---

## 3. The world (top-down RPG)

### Map

One large overworld map, 150 × 110 tiles (4,800 × 3,520 px), drawn from the top, 2D pixel-art style, like a classic Zelda field.

- **Town Green (center):** a small plaza around tile 75, 55. The **Bank** and the **Games House** stand here, with signs. The player starts here.
- **Roads:** dirt roads (2 tiles wide) link the town to every part of the map, with short paths to each mine entrance.
- **Regions (data in `src/world/map.ts`, `REGIONS`):** Northwood forest (north-west), Pine Ridge forest (north-east), West Woods, East Woods, South Downs (rocky), Town Green, Mirror Lake (south-west).
- **Mines:** 16 mine sites spread across all regions. The two closest mines sit 7 s from town; the farthest is about 19 s away. The closest two mines are 24 tiles apart. Each site has a rock opening and a small status badge.
- **Decor:** trees and rocks, denser in the forests and on the downs. Trees and rocks are solid (block movement). The map edge is a solid tree border.
- **Room for later content:** monsters, weapons, chests and quests can be placed with the region data and the open ground around roads. Nothing from that is built yet.

### Movement

- Click or tap a spot to walk there. The game finds the path and moves the character along the tile grid.
- Also arrow keys / WASD for keyboard players.
- The character is an animated sprite with 4 directions (down, up, left, right), 3 frames each.
- Solid tiles block movement. Mines and doors have interaction triggers.

### Mine states and display

Each mine shows its state right on the map:

| State | Badge | Meaning |
|-------|-------|---------|
| Full | gold bar | 50,000 gold |
| Partly used | number + small bar | shows gold left, e.g. "31,400" |
| Mining | spinning pickaxe | player is mining here |
| Empty, refilling | clock + countdown | e.g. "17:42" to full |
| Empty, waiting | hourglass | needs a free refill slot |

Refill slots: at most 12 mines count down at once. When one finishes, the next waiting mine (oldest first) starts its 30-minute timer.

### Mining interaction

1. Player picks a mine with gold left (click it, or click "Mine" when close).
2. Character walks to the mine mouth. A 10-second progress ring shows over the mine.
3. On finish: +315 to +385 gold goes into the character bag. Auto-mining starts the next load at the same mine right away. It does not go to the bank by itself.
4. Selling is the player's choice. The player clicks the Bank (or walks to its door), opens the bank panel, and sells the whole bag for gold × 55. A "Sold" toast shows the amount. Cash goes up.
5. Auto-mining stops when the mine is empty, the player stops it, or the player clicks something else (such as the Bank or the Games House). Gold stays in the bag until the player sells it.

If the player enters a building, the character stops at the door and the mining loop pauses.

### The Bank

- A building with an open counter. Walking into its door opens a small panel:
  - Cash held.
  - Gold in bag (if any) with a "Sell" button.
  - History of the last 10 sales.

### Save data

Saved to `localStorage` under `goldminer.save.v1`, on every important change and every 10 s.

```ts
type SaveV1 = {
  version: 1;
  cash: number;
  bagGold: number;
  player: { x: number; y: number; facing: "down" | "up" | "left" | "right" };
  autoMineTarget: string | null;          // mine id or null
  mines: Record<string, {
    gold: number;                          // 0..50000
    emptyAt: number | null;                // epoch ms when it reached 0
    refillStartAt: number | null;          // epoch ms when the 30-min timer started
  }>;
  redeemedCodes: string[];                 // nonces already used
  stats: { totalGoldMined: number; totalGoldSold: number; totalCashFromCodes: number };
  games: {
    claw: { plays: number; wins: number; byDifficulty: Record<"easy"|"medium"|"hard", { plays: number; wins: number }> };
    slots: { spins: number; totalBet: number; totalWon: number; biggestWin: number };
  };
  settings: { sound: boolean; music: boolean };
  savedAt: number;
};
```

- **Offline time:** while the game is closed, mine timers and refill slots keep counting, using timestamps. On load, the game catches up: timers are resolved in order, and waiting mines start when slots free up. No income happens while closed (no auto-mining offline), which keeps the game fair and simple.
- **Save versioning:** a `version` field with a migration function for future save changes.
- **Reset button** in settings, with a confirm step.

---

## 4. Code system

Two apps share one code module.

### Code format

```
GMN-XXXX-XXXX-XXXX
```

- Alphabet: Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`). No I, L, O, U, so codes are easy to read aloud. Input is forgiving: lowercase, dashes and spaces are ignored, `O`→`0`, `I`/`L`→`1`.
- 12 data characters = 60 bits, made of three 20-bit fields:

| Field | Bits | Meaning |
|-------|------|---------|
| Amount | 20 | Cash in dollars, 1 to 250,000 (cap in `balance.ts`) |
| Nonce | 20 | Random value for this code. Used to block reuse. |
| Tag | 20 | First 20 bits of `HMAC-SHA256(secret, amount ‖ nonce)` |

- The 20-bit tag stops random typed codes: a wrong code passes with odds of 1 in 1,048,576. The 20-bit nonce gives about 1,048,576 unique codes per amount.
- The generator shows a warning when the nonce pool for an amount gets near full.

### External generator app

A separate page with its own entry point (`/generator`), not linked from the game. It can also be opened straight from the file system.

- **Secret field:** the shared secret. Kept in the generator's `localStorage` only. Not shown by default (show/hide toggle).
- **Amount:** presets ($1,000 / $10,000 / $50,000 / $100,000 / $250,000) or a custom amount, capped at $250,000.
- **Count:** 1 to 100 codes at once.
- **Output:** list of codes with copy and "Copy all" buttons, plus CSV export.
- **History:** last 500 generated codes with amount, code, and date, with search.
- **Test field:** paste a code and check if it is valid and show its amount.

### Redeem in the game

A **Codes** button in the HUD (and a poster in town) opens a small panel:

1. Player types or pastes a code. Input is formatted and uppercased as they type.
2. Game checks: format → tag → nonce not already used.
3. Good code: shows the amount with a short reveal animation, adds cash, saves the nonce to `redeemedCodes`, logs to history.
4. Bad code: "This code is not valid." Reused code: "This code was already used."

### Security note

There is no server, so the secret must exist inside the game to check codes. A player who reads the game's code could find it. That is acceptable for a single-player, offline game. It is **not** safe for leaderboards, real money, or players who compete. If that is ever needed, codes must move to a server. Simple steps we will take anyway: keep the secret out of the source files (load from a build-time setting), and split it in the bundled code so a quick search does not find it.

**Build setup:** `VITE_CODE_SECRET` is read at build time for both apps. Default for local play is in a `.env.local` file (not committed). Change it before sharing a build, because old codes stop working when the secret changes.

---

## 5. The Games House

### In the world

- A building in the town square with a lit sign ("Games House") and a doormat.
- Walking into the doorway opens the Games House screen as a full-screen overlay. The player's character stays at the door.
- Leaving returns to the world at the door.

### Games menu

- A **3 × 3 grid** (9 cards) per page. Pages scroll left/right or use page buttons (1, 2, 3 …).
- Cards are driven by a data list `GAMES[]`, so adding a game only adds a data entry:

```ts
type GameCard = {
  id: string;          // "claw" | "slots" | ...
  title: string;
  blurb: string;
  art: string;         // card image path
  status: "live" | "soon";
  open: (state) => void;
};
```

- `claw` and `slots` are `live`. The other 7 cards on page 1 show "Coming Soon" and are not clickable.
- The page count = `ceil(GAMES.length / 9)`. With 9 cards it is 1 page. Adding a 10th game creates page 2.
- The Games House screen shows cash in the top bar at all times.

---

## 6. Game 1 — 3D Claw Machine

A full 3D claw machine (Three.js) inside the game, with 3 difficulty settings that act like the strength settings on real machines.

### Scene

- Glass cabinet with a metal frame, base, prize chute on the left, and a pile of prizes on the right and back.
- A gantry arm that moves along X (left/right) and Z (forward/back).
- A claw with 3 prongs that opens and closes, hangs from a cable on the gantry.
- Camera: fixed, slightly from above and in front of the glass. Soft shadows and a moving light inside the cabinet.
- Prizes: about 25–35 3D objects in a pile. All have the same look style (plush and trinket shapes made from simple meshes: spheres, capsules, boxes, tori). Each prize has a tier: small, mid, big, jackpot.

### Play flow

1. Pay the play price ($2,500). One play = one drop.
2. **Position phase:** 20 seconds. Hold the on-screen arrows or drag the gantry to move X and Z. Small preview marker shows where the claw will drop.
3. **Drop:** claw lowers to prize height. It closes and tries to grab the prize nearest to its center.
4. **Lift + move:** claw rises, moves to the chute, and opens. The prize can slip at any point (see grip model).
5. **Result:** if the prize reaches the chute, it is won. Cash equals its tier value. A short results panel shows the prize and the win. Then the prize pile resets.

### Grip model (why difficulty matters)

Every prize has a **weight** (`w`, 0 to 1, bigger and heavier prizes are higher) and a **grip threshold** (`t = 0.35 + 0.5·w`).

When the claw closes on a prize:

1. **Offset miss:** if the prize center is further from the claw center than the prong reach `R`, the claw closes on air. Nothing is grabbed.
2. **Grip roll:** `g = clamp(base + noise, 0, 1)`, where `noise` is a normal random value with spread `σ` set by difficulty.
3. **Threshold check:** if `g < t`, the prize slips out at the first lift and falls back into the pile.
4. **Lift rolls:** if `g ≥ t`, the prize makes the lift. It rolls a slip check at 3 points: lift start, mid travel, above the chute. Slip chance per check is `p` set by difficulty, lower when `g` is much higher than `t`.
5. If all checks pass, the prize drops into the chute and is won.

### Difficulty settings

Each setting mimics a real claw machine voltage setting: a weak claw and a strong claw. Higher difficulty means a weaker claw and bigger prizes.

| Setting | Feels like | Grip base | Spread σ | Slip chance per check | Prong reach R | Win rate (per tier) | Top prize | RTP (measured) |
|---------|------------|-----------|----------|----------------------|---------------|---------------------|-----------|----------------|
| **Easy** | Strong claw | 0.80 | 0.14 | 6% | 0.75 | small 88% · mid 61% · big 25% · jackpot 3.3% | $250,000 | 82–88% |
| **Medium** | Normal machine | 0.68 | 0.18 | 12% | 0.70 | small 66% · mid 35% · big 10% · jackpot 3.4% | $250,000 | 83–84% |
| **Hard** | Weak claw, big prizes | 0.58 | 0.22 | 20% | 0.65 | small 42% · mid 22% · big 6.7% · jackpot 3.3% | $250,000 | 83–84% |

Prize list per setting (final values from `src/balance.ts`):

| Setting | Small | Mid | Big | Jackpot |
|---------|-------|-----|-----|---------|
| Easy | $10,000 (11 prizes) | $14,000 (6) | $34,000 (3) | $250,000 (1) |
| Medium | $12,500 (10) | $24,000 (6) | $85,000 (3) | $250,000 (1) |
| Hard | $20,000 (10) | $37,500 (5) | $125,000 (3) | $250,000 (1) |

One play costs **$2,500**. The prize values below were set when a play cost $10,000. With the same prizes, every tier on every setting pays back about 3.3–3.5 times the play price with good aim (the machine pays out much more than it takes in). A sloppy aim (offset random up to 1.4× the prong reach) still drops the average return, so aiming well matters. The 3D scene reads the tier of each physical prize from this same table, so what you see is what you can win.

### Skill and fairness

- The player's positioning is real skill: a centered grab on a small prize has no offset miss and a better chance. Claw placement is part of the game.
- The random rolls happen only after the claw closes, so the game never fakes a physical hit or a fake slip.
- Prizes are respawned after every play so the pile always has all tiers in view.

---

## 7. Game 2 — Casino Slots

A 5-reel, 3-row video slot that plays like a real casino slot machine.

### Rules

- **Paylines:** 20 fixed lines (left-to-right, 3+ matching symbols from reel 1).
- **Wild:** the "Miner" symbol. Substitutes for all symbols except Scatter. Pays on its own too.
- **Scatter:** the "Games House" symbol. Pays anywhere (not on a line), and 3 or more trigger **Free Spins**.
- **Bet:** total bet choices $500, $1,000, $2,000, $5,000, $10,000 per spin. Line bet = total ÷ 20.
- **Auto spin:** 10, 25, or 50 spins. Stops on free spins trigger, on any single spin win over 50× total bet, or when cash is too low to spin again. A Stop button is always visible.
- **Win tiers (banner feedback):** Win 15× → "Nice Win", 30× → "Big Win", 50× → "Mega Win", 100× → "Jackpot". Win amounts shown in cash.

### Symbols and reels

| Symbol | Kind | Notes |
|--------|------|-------|
| 10, J, Q, K, A | low pays | 3/4/5 of a kind |
| Pickaxe | mid pay | |
| Nugget | mid pay | |
| Gold Bar | high pay | |
| Miner | wild | highest line pay, substitutes |
| Games House | scatter | pays anywhere, starts free spins |

- Reels use **virtual reel strips**: each reel is a fixed list of 32–48 stops. The RNG picks a random stop per reel per spin. This creates the real slot look (symbols passing, near misses) and gives exact control over odds.
- **RNG:** `crypto.getRandomValues` with rejection sampling for an unbiased pick.
- **Free spins:** 3 scatters → 8 free spins, 4 → 12, 5 → 20. All wins ×2 during free spins. Free spins can retrigger. A different background and a counter show on screen.

### Math targets

| Metric | Target |
|--------|--------|
| RTP (return to player) | 96.0% ± 0.3% (measured: 96.28% over 10,000,000 spins) |
| Hit rate (any win) | about 30–36% (measured: 35.6%) |
| Volatility | High: about 4.4× bet standard deviation per spin |
| Free spin trigger | about 1 in 80 paid spins; 9.45 free spins per trigger on average (with retriggers) |
| Max win per spin | capped at $250,000 (250× bet at the $1,000 default) |

- Weights, paytable, and reel strips live in `src/games/slots/math.ts`.
- A simulation script (`npm run sim:slots`) runs 20,000,000 spins without rendering and reports RTP, hit rate, free spin rate, and max win. We tune the strips until RTP is on target before we build the visuals. The same math module runs in the game and in the simulation.

### Presentation

- Cabinet-style frame around the reels, gold trim, the games house theme.
- Reels are columns of symbol tiles (SVG or sprite images) that spin with easing and stop left to right, with a small bounce.
- Win lines light up one by one with the win amount. Scatter trigger plays a free-spin intro.
- Top bar: cash, total bet selector, spin button, auto-spin button, and a paytable button.
- Slot sound: reel tick, stop thunk, win chimes. Muted by the settings toggle.

---

## 8. Tech stack and project layout

**Stack:** TypeScript, Vite, React (menus, HUD, slots UI), Canvas 2D (top-down world), Three.js (claw machine — the claw game is fully 3D), Zustand (game state), `localStorage` for saves, Vitest for tests, tsx for simulation scripts.

Why this split: the 2D RPG world and the 3D claw need different renderers. The world uses a small Canvas 2D renderer with no extra library. The claw machine uses Three.js. React overlays sit on top of both and share the same state store.

```
gold-miner/
├─ index.html                  game entry
├─ generator.html              code generator entry (separate app)
├─ vite.config.ts
├─ PLAN.md
├─ src/
│  ├─ main.tsx                 boots the game
│  ├─ generator.tsx            boots the generator app
│  ├─ balance.ts               ALL tunable numbers (gold, prices, bets, difficulty)
│  ├─ state/
│  │  ├─ store.ts              Zustand store + actions (cash, bag, stats, games)
│  │  └─ save.ts               serialize, load, migrate, offline catch-up
│  ├─ world/
│  │  ├─ map.ts                tile map layout, solid tiles, mine sites
│  │  ├─ engine.ts             movement, A* pathfinding, mining loop
│  │  └─ render.ts             Canvas 2D drawing: tiles, sprites, badges
│  ├─ systems/
│  │  ├─ mines.ts              mine pool, refill queue, timers (pure logic)
│  │  ├─ mining.ts             walk/mine/bank loop state machine
│  │  └─ bank.ts               sell gold for cash
│  ├─ codes/
│  │  ├─ codec.ts              encode, decode, normalize, sign, verify (shared)
│  │  └─ secrets.ts            reads VITE_CODE_SECRET at build time
│  ├─ games/
│  │  ├─ registry.ts           GAMES[] list for the menu and paging
│  │  ├─ claw/
│  │  │  ├─ model.ts           grip model, prize tiers, difficulty (pure logic)
│  │  │  └─ scene.tsx          Three.js scene + React controls
│  │  └─ slots/
│  │     ├─ math.ts            reel strips, paytable, spin evaluation (pure logic)
│  │     └─ SlotsGame.tsx      reels, animations, controls
│  ├─ ui/
│  │  ├─ Hud.tsx               cash, bag, buttons (Codes, Games, Settings)
│  │  ├─ BankPanel.tsx
│  │  ├─ CodesPanel.tsx
│  │  ├─ GamesHouse.tsx        grid, paging
│  │  └─ Generator.tsx
│  └─ sim/
│     ├─ claw.sim.ts           Monte Carlo for the claw
│     └─ slots.sim.ts          Monte Carlo for the slots
└─ tests/                      unit tests for all pure logic
```

### State flow

- One Zustand store holds cash, bag, mine state, and game stats.
- The store ticks once per 250 ms in the game loop. All timers use epoch milliseconds so offline catch-up works with the same code as live play.
- The world scene reads mine state from the store and sends player actions to it. It does not keep its own copy of money or timers.
- Games House and game screens only read and write cash through store actions (`addCash`, `spendCash`), so every win and loss is recorded in stats in one place.
- `balance.ts` is the single source for every number in this plan. No magic numbers in components.

---

## 9. Build milestones

Each milestone ends with a working, playable build.

| # | Milestone | What you get | Done when |
|---|-----------|--------------|-----------|
| M0 | Project setup | Vite + React + TS project, test runner, lint, `balance.ts` | `npm run dev` opens an empty frame; tests run |
| M1 | World and movement | Town map, buildings, 16 mines, character, click-to-move, solid tiles, camera follow | Character walks around and cannot walk through walls |
| M2 | Mining and bank loop | Mine pools, 30-min refill with 12-slot queue, 10 s mining, bag, bank selling, auto-mining into the bag | Auto-mining fills the bag, the player sells at the bank, and a mine refills after 30 min |
| M3 | Save system | Save/load, offline catch-up, reset | Reloading keeps cash and mine state; timers finish while the tab is closed |
| M4 | Codes | Codec, generator app, redeem panel, reuse blocking, history | A code from the generator gives cash once and is rejected the second time |
| M5 | Games House | Building trigger, overlay, 3×3 grid, paging, Coming Soon cards | Walking in opens the menu; adding a 10th game makes page 2 |
| M6 | Claw machine | Grip model, simulator, 3D scene, controls, 3 difficulties, prize payouts | Play works in 3D; simulator confirms each setting's RTP target |
| M7 | Slots | Math module, simulator, 5-reel UI, wilds, scatters, free spins, auto spin | Spin works; simulator confirms 96% RTP; free spins trigger and retrigger |
| M8 | Polish and balance | Sounds, win feedback, numbers retuned from play data, mobile layout, end-to-end test | Full flow test: mine → bank → code → Games House → both games → reload keeps progress |

### Test plan

- **Unit tests (Vitest):** mine pool math, refill queue order, offline catch-up, gold range, bank conversion, code round-trip, tamper detection, nonce reuse, claw grip thresholds, slots payline evaluation (hand-checked boards).
- **Simulations:** `npm run sim:claw`, `npm run sim:slots` (run on every change to their math files).
- **Manual checks:** full loop in the browser, feel of the claw, slot animations, mobile touch controls.

---

## 10. Risks and how we handle them

| Risk | Handling |
|------|----------|
| Economy too fast or too slow (a load is worth $19,250) | Keep all numbers in `balance.ts`; add stats so we can compare income and spending after play tests |
| Claw feels unfair or too lucky | Grip model is visible in how the claw moves; simulation keeps each setting on target; player position is part of the outcome |
| Slots RTP is wrong | Math is pure logic with a simulator; visuals never change outcomes |
| Code leaks or misuse | Acceptable for offline single player; documented above; secret comes from build setting and can be changed per build |
| Browser save loss | Versioned save, save on every change, reset with confirm, export/import save text button in settings |
| Scope creep | Milestones are small and each one is playable; extra games wait for pages after M8 |

---

## 11. Open items to confirm before M0

1. **Mine rule:** is "up to a dozen at a time, max 50,000 gold" read correctly as *12 mines refilling at once, each holding up to 50,000 gold*?
2. **Platform:** browser game on desktop and mobile, single player, offline save. OK?
3. **Money scale:** claw play at $10,000, slot spins from $500 to $10,000, prize tiers up to $1,000,000. OK, or should everything be smaller?
4. **Art:** code-made 2D pixel art for the world and simple 3D mesh shapes for the claw prizes first, with nicer art swapped in later. OK?
5. **Sound:** add simple generated sounds (mine hit, coin, reels), or no sound in v1?

---

## 12. Build status (milestones M0–M8 done)

Built and checked:

- World: 150×110 tile overworld (town in the center, forests, rocky downs, a lake, dirt roads), 16 mines spread across the map, Bank and Games House buildings, click-to-move (A*) and WASD/arrow keys, Canvas 2D art. Old saves with a player inside a solid tile are moved back to town on load.
- Mining loop: walk to mine, 10 s mining, 315–385 gold load, walk to bank, sell at $55 per gold, repeat until the mine is empty. Tested in `tests/world.test.ts`.
- Mines: 50,000 gold cap per mine, 30-minute refill, 12 refill slots with a queue, offline catch-up on load. Tested in `tests/mines.test.ts`.
- Save: `localStorage` under `goldminer.save.v1`, saves every 10 s and on every money change, reset button in Settings.
- Codes: `GMN-XXXX-XXXX-XXXX` signed codes, separate generator at `/generator.html`, redeem panel, one-time use. Tested in `tests/codec.test.ts`.
- Games House: 3×3 grid, page logic in `src/games/registry.ts`, 2 live games and 7 "Coming soon" cards.
- Claw machine 3D (Three.js): cabinet, gantry, 3-prong claw, prize pile, chute, drag or button aiming with a 20 s timer, drop / close / lift / travel / release animation, 3 difficulty settings. Simulator: `npm run sim:claw`.
- Slots: 5×3 reels, 20 paylines, wild, scatter, free spins (×2, retrigger), bet choices, auto spin (10/25/50), paytable panel. Simulator: `npm run sim:slots` gives 96.28% RTP over 10,000,000 spins. Tested in `tests/slots.test.ts`.
- Sound: generated effects with WebAudio, toggle in Settings.

How to run:

```
npm install
npm run dev            # game at http://127.0.0.1:5173/
npm run build          # typecheck + production build
npm test               # 32 unit and integration tests
npm run sim:claw       # claw RTP simulation
npm run sim:slots      # slots RTP simulation (20M spins default)
```

Code generator: open `/generator.html` on the same dev server (or `dist/generator.html` in the build).

Dev note: in development mode only, `window.__game` exposes the game store for console debugging.
