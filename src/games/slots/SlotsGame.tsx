import { useEffect, useRef, useState } from "react";
import { BALANCE } from "../../balance";
import { sfx } from "../../audio";
import { fmtMoney, useGame } from "../../state/store";
import {
  LINE_COUNT,
  PAYLINES,
  PAYTABLE,
  REELS,
  ROWS,
  SCATTER_PAY,
  SYMBOLS,
  drawGrid,
  playSpin,
  secureRng,
  type Grid,
  type GridEval,
  type SymbolId,
} from "./math";
import { SlotDefs, SlotSymbol, SYMBOL_NAME } from "./SlotSymbol";

function wait(ms: number): Promise<void> {
  return new Promise((res) => window.setTimeout(res, ms));
}

export function SlotsGame() {
  const cash = useGame((s) => s.cash);
  const openPanel = useGame((s) => s.openPanel);
  const showToast = useGame((s) => s.showToast);

  const [betIdx, setBetIdx] = useState(() => Math.max(0, BALANCE.slots.bets.indexOf(BALANCE.slots.defaultBet as never)));
  const bet = BALANCE.slots.bets[betIdx];
  const [grid, setGrid] = useState<Grid>(() => drawGrid(Math.random));
  const [spinning, setSpinning] = useState<boolean[]>([false, false, false, false, false]);
  const [busy, setBusy] = useState(false);
  const [win, setWin] = useState(0);
  const [banner, setBanner] = useState<{ text: string; kind: "win" | "lose" | "free" | "info" } | null>({ text: "Place your bet and spin!", kind: "info" });
  const [free, setFree] = useState<{ left: number; total: number; totalWin: number } | null>(null);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [autoLeft, setAutoLeft] = useState(0);
  const [showPaytable, setShowPaytable] = useState(false);
  const [lastX, setLastX] = useState(0);

  const rngRef = useRef(secureRng());
  const busyRef = useRef(false);
  const spinningRef = useRef<boolean[]>([false, false, false, false, false]);
  const mountedRef = useRef(true);
  const autoRef = useRef(0);
  autoRef.current = autoLeft;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const randSym = (): SymbolId => SYMBOLS[Math.floor(rngRef.current() * SYMBOLS.length)];

  const animateReels = async (target: Grid): Promise<void> => {
    spinningRef.current = [true, true, true, true, true];
    setSpinning([true, true, true, true, true]);
    setHighlight(new Set());
    const ticker = window.setInterval(() => sfx.reelTick(), 75);
    const scramble = window.setInterval(() => {
      if (!mountedRef.current) return;
      setGrid((prev) => prev.map((col, r) => (spinningRef.current[r] ? [randSym(), randSym(), randSym()] : col)));
    }, 55);
    try {
      for (let r = 0; r < REELS; r++) {
        await wait(430 + r * 160);
        if (!mountedRef.current) return;
        spinningRef.current[r] = false;
        setSpinning((prev) => prev.map((v, i) => (i === r ? false : v)));
        setGrid((prev) => prev.map((col, i) => (i === r ? target[r] : col)));
        sfx.reelStop();
      }
      await wait(140);
    } finally {
      window.clearInterval(ticker);
      window.clearInterval(scramble);
    }
  };

  const applyEval = (ev: GridEval, betAmount: number, addToFree: boolean) => {
    const hl = new Set<string>();
    for (const w of ev.lineWins) {
      for (let r = 0; r < w.count; r++) {
        hl.add(`${r},${PAYLINES[w.line][r]}`);
      }
    }
    if (ev.scatterCount >= 3) {
      for (let r = 0; r < REELS; r++) for (let row = 0; row < ROWS; row++) if (ev.grid[r][row] === "SCATTER") hl.add(`${r},${row}`);
    }
    setHighlight(hl);
    setWin(ev.win);
    if (addToFree) setFree((f) => (f ? { ...f, totalWin: f.totalWin + ev.win } : f));
    const x = ev.win / betAmount;
    if (addToFree) setLastX(x);
  };

  const spinOnce = async (betAmount: number): Promise<void> => {
    if (busyRef.current) return;
    const store = useGame.getState();
    if (store.cash < betAmount) {
      showToast(`Not enough cash. A spin at this bet costs ${fmtMoney(betAmount)}.`, "bad");
      setAutoLeft(0);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    setWin(0);
    setLastX(0);
    setHighlight(new Set());
    setFree(null);

    const outcome = playSpin(betAmount, rngRef.current);
    store.slotsRecord(betAmount, outcome.totalWin);
    sfx.click();

    // Base game spin.
    await animateReels(outcome.base.grid);
    if (!mountedRef.current) {
      busyRef.current = false;
      return;
    }
    applyEval(outcome.base, betAmount, false);

    if (outcome.freeSpinsAwarded > 0) {
      sfx.bigWin();
      setBanner({ text: `🎁 ${outcome.freeSpinsAwarded} FREE SPINS! All wins ×${BALANCE.slots.freeSpinsMultiplier}`, kind: "free" });
      setFree({ left: outcome.freeSpinsAwarded, total: outcome.freeSpins.length, totalWin: 0 });
      await wait(1500);
      for (let i = 0; i < outcome.freeSpins.length; i++) {
        if (!mountedRef.current) break;
        setFree({ left: outcome.freeSpins.length - i, total: outcome.freeSpins.length, totalWin: 0 });
        await animateReels(outcome.freeSpins[i].grid);
        if (!mountedRef.current) break;
        applyEval(outcome.freeSpins[i], betAmount, true);
        await wait(outcome.freeSpins[i].win > 0 ? 1100 : 650);
      }
      if (mountedRef.current) setFree(null);
    }
    if (!mountedRef.current) {
      busyRef.current = false;
      return;
    }

    setWin(outcome.totalWin);
    const x = outcome.totalWin / betAmount;
    if (outcome.totalWin > 0) {
      const text = x >= 100 ? "🏆 JACKPOT WIN" : x >= 50 ? "💥 MEGA WIN" : x >= 30 ? "🔥 BIG WIN" : x >= 15 ? "✨ NICE WIN" : "WIN";
      setBanner({ text: `${text}: ${fmtMoney(outcome.totalWin)}`, kind: "win" });
      if (x >= 15) sfx.bigWin();
      else sfx.win();
    } else {
      setBanner({ text: "No win this spin.", kind: "lose" });
    }

    busyRef.current = false;
    if (mountedRef.current) setBusy(false);

    // Auto spin control.
    if (outcome.totalWin >= betAmount * 50) {
      if (autoRef.current > 0) {
        setAutoLeft(0);
        showToast("Auto spin stopped: big win!", "good");
      }
    }
  };

  // Run the next auto spin when the current one ends.
  useEffect(() => {
    if (busy || autoLeft <= 0) return;
    const t = window.setTimeout(() => {
      if (busyRef.current || autoRef.current <= 0) return;
      setAutoLeft((n) => Math.max(0, n - 1));
      void spinOnce(BALANCE.slots.bets[betIdx]);
    }, 650);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, autoLeft]);

  const startSpin = () => {
    if (busyRef.current) return;
    setAutoLeft(0);
    void spinOnce(BALANCE.slots.bets[betIdx]);
  };

  const changeBet = (dir: -1 | 1) => {
    if (busy) return;
    sfx.click();
    setBetIdx((i) => Math.max(0, Math.min(BALANCE.slots.bets.length - 1, i + dir)));
  };

  const cycleAuto = () => {
    if (busyRef.current) {
      // Pressing auto while spinning: stop after this spin.
      setAutoLeft(0);
      return;
    }
    sfx.click();
    setAutoLeft((n) => (n === 0 ? 10 : n === 10 ? 25 : n === 25 ? 50 : 0));
  };

  const startAuto = (n: number) => {
    if (busyRef.current) return;
    sfx.click();
    setAutoLeft(n);
  };

  const leave = () => {
    setAutoLeft(0);
    if (busyRef.current) {
      showToast("Finish the spin first.", "info");
      return;
    }
    openPanel("games");
  };

  const cellClass = (r: number, row: number): string => {
    const sym = grid[r][row];
    const hl = highlight.has(`${r},${row}`);
    return `slot-cell${hl ? " slot-cell-win" : ""}${sym === "WILD" ? " slot-cell-wild" : ""}${sym === "SCATTER" ? " slot-cell-scatter" : ""}`;
  };

  return (
    <div className="game-screen slots-screen">
      <SlotDefs />
      <header className="game-top">
        <button className="btn" onClick={leave}>
          ← Games House
        </button>
        <h1>🎰 Gold Rush Slots</h1>
        <div className="chip chip-cash">
          <span className="chip-icon">💰</span>
          <span>{fmtMoney(cash)}</span>
        </div>
      </header>

      <div className="slots-layout">
        <aside className="slots-left">
          <div className="slots-panel">
            <div className="slots-panel-title">Bet</div>
            <div className="slots-bet-row">
              <button className="gold-key" onClick={() => changeBet(-1)} disabled={busy || betIdx === 0} aria-label="Lower bet">
                −
              </button>
              <div className="slots-bet-value">{fmtMoney(bet)}</div>
              <button className="gold-key" onClick={() => changeBet(1)} disabled={busy || betIdx === BALANCE.slots.bets.length - 1} aria-label="Raise bet">
                +
              </button>
            </div>
            <div className="slots-panel-note">
              {LINE_COUNT} lines · {fmtMoney(bet / LINE_COUNT)} per line
            </div>
          </div>

          <div className="slots-panel">
            <div className="slots-panel-title">Autoplay</div>
            <div className="slots-auto-row">
              {autoLeft > 0 ? (
                <button className="gold-key gold-key-wide" onClick={cycleAuto}>
                  Stop ({autoLeft})
                </button>
              ) : (
                [10, 25, 50].map((n) => (
                  <button key={n} className="gold-key" disabled={busy} onClick={() => startAuto(n)}>
                    {n}
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="slots-panel slots-panel-tags">
            <div className="slots-tag">
              <SlotSymbol sym="WILD" className="slot-tag-icon" />
              <span>Wild</span>
            </div>
            <div className="slots-tag">
              <SlotSymbol sym="SCATTER" className="slot-tag-icon" />
              <span>Bonus</span>
            </div>
          </div>
        </aside>

        <div className="slots-center">
          <div className="slots-frame">
            <div className="slots-frame-inner">
              <div className={`slots-reels${busy ? " slots-busy" : ""}`}>
                {Array.from({ length: REELS }, (_, r) => (
                  <div className={`slot-reel${spinning[r] ? " slot-reel-spin" : ""}`} key={r}>
                    {Array.from({ length: ROWS }, (_, row) => (
                      <div className={cellClass(r, row)} key={row}>
                        <SlotSymbol sym={grid[r][row]} />
                        {grid[r][row] === "WILD" && <span className="slot-sub">WILD</span>}
                        {grid[r][row] === "SCATTER" && <span className="slot-sub">BONUS</span>}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {free && (
                <div className="slots-free-ribbon">
                  FREE SPINS <b>{free.left}</b> · WIN {fmtMoney(free.totalWin)}
                </div>
              )}
              {banner && <div className={`slots-banner-pop kind-${banner.kind}`}>{banner.text}</div>}
            </div>
          </div>

          <div className="slots-dash">
            <div className="slots-readout">
              <div className="slots-stat">
                <span>Credit</span>
                <b>{fmtMoney(cash)}</b>
              </div>
              <div className="slots-stat">
                <span>Bet</span>
                <b>{fmtMoney(bet)}</b>
              </div>
              <div className="slots-stat">
                <span>Win</span>
                <b className="gold-text">
                  {fmtMoney(win)}
                  {lastX > 0 && <small className="slots-win-x"> {lastX.toFixed(1)}× bet</small>}
                </b>
              </div>
            </div>
            <div className="slots-actions">
              <button className="btn slots-info-btn" onClick={() => setShowPaytable(true)}>
                ⓘ Paytable
              </button>
              <button
                className={`round-btn round-btn-auto${autoLeft > 0 ? " round-btn-on" : ""}`}
                onClick={cycleAuto}
                aria-label={autoLeft > 0 ? "Stop autoplay" : "Autoplay"}
              >
                <span>AUTO</span>
                <b>{autoLeft > 0 ? autoLeft : "▶"}</b>
              </button>
              <button className="round-btn round-btn-spin" onClick={startSpin} disabled={busy || cash < bet} aria-label="Spin">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 12a8 8 0 1 1-2.34-5.66" />
                  <polyline points="20 3.5 20 8.5 15 8.5" />
                </svg>
                <span>{busy ? "…" : "SPIN"}</span>
              </button>
            </div>
          </div>
          {cash < bet && !busy && <div className="slots-warn">Not enough cash for this bet. Mine gold or use a code.</div>}
        </div>
      </div>

      {showPaytable && (
        <div className="overlay" onClick={() => setShowPaytable(false)}>
          <div className="panel panel-wide" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <h2>Paytable</h2>
              <button className="btn" onClick={() => setShowPaytable(false)}>
                Close
              </button>
            </div>
            <div className="panel-body">
              <div className="paytable">
                <div className="paytable-head">
                  <span>Symbol</span>
                  <span>3 on a line</span>
                  <span>4 on a line</span>
                  <span>5 on a line</span>
                </div>
                {SYMBOLS.map((s) => (
                  <div className="paytable-row" key={s}>
                    <span className="paytable-sym">
                      <SlotSymbol sym={s} className="paytable-glyph" /> {SYMBOL_NAME[s]}
                    </span>
                    {s === "SCATTER" ? (
                      <span className="muted small paytable-scatter">
                        Pays anywhere × total bet: 3 → {SCATTER_PAY[3]}×, 4 → {SCATTER_PAY[4]}×, 5 → {SCATTER_PAY[5]}× · starts {BALANCE.slots.freeSpins[3]}/
                        {BALANCE.slots.freeSpins[4]}/{BALANCE.slots.freeSpins[5]} free spins
                      </span>
                    ) : (
                      <>
                        <span>{PAYTABLE[s][3]}×</span>
                        <span>{PAYTABLE[s][4]}×</span>
                        <span>{PAYTABLE[s][5]}×</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
              <p className="muted small">
                Values are multiples of the line bet (total bet ÷ {LINE_COUNT}). Free spin wins pay ×{BALANCE.slots.freeSpinsMultiplier}. Max win per spin{" "}
                {fmtMoney(BALANCE.slots.maxWinPerSpin)}.
              </p>
              <h3>How to play</h3>
              <ul className="slots-rules">
                <li>Match 3, 4 or 5 symbols from the left on any of {LINE_COUNT} lines.</li>
                <li>The Golden Miner is Wild and stands in for every symbol except the Bonus.</li>
                <li>The Gold Crown is the Bonus. It pays anywhere. 3, 4 or 5 Bonus symbols start 8, 12 or 20 free spins.</li>
                <li>All wins in free spins are multiplied by {BALANCE.slots.freeSpinsMultiplier}. Free spins can retrigger.</li>
                <li>Top win per spin: {fmtMoney(BALANCE.slots.maxWinPerSpin)}.</li>
                <li>This slot pays back about 96% of all bets over time. Each spin is random and independent.</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
