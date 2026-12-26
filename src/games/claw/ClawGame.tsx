import { useEffect, useRef, useState } from "react";
import { BALANCE, CLAW_DIFFICULTIES, type ClawDifficulty } from "../../balance";
import { sfx } from "../../audio";
import { fmtMoney, useGame } from "../../state/store";
import { ClawScene, type ClawPhase, type ClawResult } from "./ClawScene";
import { clawConfig, estimateWinChance, type Tier } from "./model";

const TIER_LABEL: Record<Tier, string> = {
  small: "Small",
  mid: "Mid",
  big: "Big",
  jackpot: "Jackpot",
};

const REASON_TEXT: Record<string, string> = {
  offset_miss: "The claw closed on air. Move it closer to a prize next time.",
  grip_slip: "Too heavy for the claw. It slipped out while closing.",
  lift_slip: "It slipped during the lift!",
  win: "",
};

function HoldButton({ label, onHold, className }: { label: string; onHold: (on: boolean) => void; className?: string }) {
  return (
    <button
      className={`btn claw-pad-btn ${className ?? ""}`}
      onPointerDown={(e) => {
        e.preventDefault();
        onHold(true);
      }}
      onPointerUp={() => onHold(false)}
      onPointerLeave={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
    >
      {label}
    </button>
  );
}

export function ClawGame() {
  const cash = useGame((s) => s.cash);
  const openPanel = useGame((s) => s.openPanel);
  const showToast = useGame((s) => s.showToast);
  const clawPay = useGame((s) => s.clawPay);
  const clawWin = useGame((s) => s.clawWin);

  const [difficulty, setDifficulty] = useState<ClawDifficulty>("easy");
  const [phase, setPhase] = useState<ClawPhase>("idle");
  const [aimLeft, setAimLeft] = useState(0);
  const [result, setResult] = useState<ClawResult | null>(null);
  const [noPrize, setNoPrize] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ClawScene | null>(null);
  const difficultyRef = useRef<ClawDifficulty>(difficulty);
  const phaseRef = useRef<ClawPhase>("idle");
  const openPanelRef = useRef(openPanel);
  openPanelRef.current = openPanel;

  const price = BALANCE.claw.playPrice;
  const cfg = clawConfig(difficulty);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const scene = new ClawScene(container, difficultyRef.current, {
      onPhase: (p) => {
        phaseRef.current = p;
        setPhase(p);
        if (p === "aiming") setResult(null);
      },
      onAim: (secs) => setAimLeft(secs),
      onResult: (r) => {
        setResult(r);
        if (r.won && r.value > 0) {
          clawWin(difficultyRef.current, r.value);
          if (r.value >= 100_000) sfx.bigWin();
          else sfx.win();
        } else {
          setNoPrize(r.value === 0);
          sfx.lose();
        }
      },
    });
    sceneRef.current = scene;
    const ro = new ResizeObserver(() => scene.resize());
    ro.observe(container);

    const keyMap: Record<string, [number, number]> = {
      arrowleft: [-1, 0],
      a: [-1, 0],
      arrowright: [1, 0],
      d: [1, 0],
      arrowup: [0, -1],
      w: [0, -1],
      arrowdown: [0, 1],
      s: [0, 1],
    };
    const held = new Set<string>();
    const applyKeys = () => {
      let x = 0;
      let z = 0;
      for (const k of held) {
        const v = keyMap[k];
        if (v) {
          x += v[0];
          z += v[1];
        }
      }
      scene.setMove(Math.sign(x), Math.sign(z));
    };
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === " " || k === "enter") {
        if (phaseRef.current === "aiming") {
          e.preventDefault();
          scene.dropNow();
        }
        return;
      }
      if (!(k in keyMap)) return;
      e.preventDefault();
      held.add(k);
      applyKeys();
    };
    const ku = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (held.delete(k)) applyKeys();
    };
    const blur = () => {
      held.clear();
      scene.setMove(0, 0);
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);

    return () => {
      ro.disconnect();
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseDifficulty = (d: ClawDifficulty) => {
    if (phase === "aiming" || phase === "drop" || phase === "close" || phase === "lift" || phase === "travel" || phase === "release") return;
    sfx.click();
    difficultyRef.current = d;
    setDifficulty(d);
    setResult(null);
    sceneRef.current?.setDifficulty(d);
  };

  const play = () => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "result") return;
    if (!clawPay(price, difficultyRef.current)) {
      showToast(`Not enough cash. One play costs ${fmtMoney(price)}.`, "bad");
      sfx.codeBad();
      return;
    }
    sfx.click();
    setResult(null);
    setNoPrize(false);
    sceneRef.current?.startPlay();
  };

  const leave = () => {
    openPanelRef.current("games");
  };

  const aiming = phase === "aiming";
  const busy = !(phase === "idle" || phase === "result");

  return (
    <div className="game-screen claw-screen">
      <header className="game-top">
        <button className="btn" onClick={leave}>
          ← Games House
        </button>
        <h1>🕹️ Claw Machine 3D</h1>
        <div className="chip chip-cash">
          <span className="chip-icon">💰</span>
          <span>{fmtMoney(cash)}</span>
        </div>
      </header>

      <div className="claw-body">
        <div className="claw-stage">
          <div className="claw-canvas-wrap" ref={containerRef} />
          {aiming && (
            <div className="claw-timer">
              <div className="claw-timer-track">
                <div
                  className="claw-timer-bar"
                  style={{ width: `${Math.max(0, Math.min(100, (aimLeft / BALANCE.claw.positionSeconds) * 100))}%` }}
                />
              </div>
              <span>{Math.max(0, aimLeft).toFixed(1)}s to position</span>
            </div>
          )}
          {aiming && (
            <div className="claw-instructions">
              Move the claw over a prize with the buttons, drag on the cabinet, or use arrow keys. Press <b>Drop</b> (or Space) when ready. The
              claw drops by itself when the timer ends.
            </div>
          )}
          {phase === "result" && result && (
            <div className={`claw-result ${result.won ? "claw-result-win" : "claw-result-lose"}`}>
              {result.won ? (
                <>
                  <div className="claw-result-title">🎉 You won the {TIER_LABEL[result.tier]} prize!</div>
                  <div className="claw-result-amount">+{fmtMoney(result.value)}</div>
                </>
              ) : (
                <>
                  <div className="claw-result-title">No prize this time</div>
                  <div className="claw-result-sub">{noPrize ? "The claw closed on air. Move it closer to a prize next time." : REASON_TEXT[result.reason]}</div>
                </>
              )}
              <div className="claw-result-actions">
                <button className="btn btn-gold btn-big" onClick={play}>
                  Play again — {fmtMoney(price)}
                </button>
                <button className="btn" onClick={leave}>
                  Back to Games House
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="claw-side">
          <div className="side-block">
            <div className="side-label">Machine setting</div>
            <div className="diff-row">
              {CLAW_DIFFICULTIES.map((d) => (
                <button
                  key={d}
                  className={`btn diff-btn ${difficulty === d ? "btn-gold" : ""}`}
                  disabled={busy}
                  onClick={() => chooseDifficulty(d)}
                >
                  {BALANCE.claw.difficulties[d].title}
                </button>
              ))}
            </div>
            <p className="muted small">{cfg ? BALANCE.claw.difficulties[difficulty].blurb : ""}</p>
          </div>

          <div className="side-block">
            <button className="btn btn-gold btn-big btn-play" onClick={play} disabled={busy || cash < price}>
              {busy ? "Playing…" : phase === "result" ? `Play again — ${fmtMoney(price)}` : `Play — ${fmtMoney(price)}`}
            </button>
            {cash < price && !busy && <p className="muted small">You need {fmtMoney(price)} to play. Mine gold or use a code.</p>}
          </div>

          <div className="side-block">
            <div className="side-label">Claw controls</div>
            <div className="claw-pad">
              <HoldButton label="▲" className="pad-up" onHold={(on) => sceneRef.current?.setMove(0, on ? -1 : 0)} />
              <HoldButton label="◀" className="pad-left" onHold={(on) => sceneRef.current?.setMove(on ? -1 : 0, 0)} />
              <button className="btn btn-gold claw-pad-drop" disabled={!aiming} onClick={() => sceneRef.current?.dropNow()}>
                DROP
              </button>
              <HoldButton label="▶" className="pad-right" onHold={(on) => sceneRef.current?.setMove(on ? 1 : 0, 0)} />
              <HoldButton label="▼" className="pad-down" onHold={(on) => sceneRef.current?.setMove(0, on ? 1 : 0)} />
            </div>
          </div>

          <div className="side-block">
            <div className="side-label">Prizes on this setting</div>
            <div className="prize-table">
              {cfg.tiers.map((t) => (
                <div className="prize-row" key={t.tier}>
                  <span className={`tier-dot tier-${t.tier}`} />
                  <span className="prize-name">{TIER_LABEL[t.tier]}</span>
                  <span className="gold-text">{fmtMoney(t.value)}</span>
                  <span className="muted small">
                    {t.count} on pile · ~{Math.round(estimateWinChance(cfg, t) * 100)}% win
                  </span>
                </div>
              ))}
            </div>
            <p className="muted small">
              The claw picks the nearest prize under it. Heavier prizes are harder to hold. A drop on empty floor loses the play.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
