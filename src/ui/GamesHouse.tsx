import { useEffect, useState } from "react";
import { sfx } from "../audio";
import { GAMES, PAGE_SIZE } from "../games/registry";
import { useGame, fmtMoney } from "../state/store";

const PAGE_STYLE: Record<string, { name: string; tagline: string }> = {
  claw: {
    name: "Gold Miner RPG",
    tagline: "Mine it. Bank it. Spend it at the Games House.",
  },
};

export function GamesHouse() {
  const cash = useGame((s) => s.cash);
  const closePanel = useGame((s) => s.closePanel);
  const openPanel = useGame((s) => s.openPanel);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(GAMES.length / PAGE_SIZE));
  const clamped = Math.min(page, pageCount - 1);
  const cards = GAMES.slice(clamped * PAGE_SIZE, clamped * PAGE_SIZE + PAGE_SIZE);
  const style = PAGE_STYLE.claw;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closePanel]);

  return (
    <div className="overlay games-overlay">
      <div className="games-house">
        <header className="games-head">
          <div>
            <h1>🏛️ {style.name}</h1>
            <p className="muted">{style.tagline}</p>
          </div>
          <div className="games-head-right">
            <div className="chip chip-cash">
              <span className="chip-icon">💰</span>
              <span>{fmtMoney(cash)}</span>
            </div>
            <button className="btn" onClick={closePanel}>
              Exit to town
            </button>
          </div>
        </header>

        <div className="games-grid">
          {cards.map((g) => {
            const live = g.status === "live";
            return (
              <button
                key={g.id}
                className={`game-card ${live ? "game-card-live" : "game-card-soon"}`}
                style={{ ["--accent" as string]: g.accent }}
                disabled={!live}
                onClick={() => {
                  if (!live || !g.panel) return;
                  sfx.click();
                  openPanel(g.panel);
                }}
              >
                <div className="game-card-icon">{g.icon}</div>
                <div className="game-card-title">{g.title}</div>
                <div className="game-card-blurb">{g.blurb}</div>
                <div className={`game-card-tag ${live ? "tag-live" : "tag-soon"}`}>{live ? "PLAY" : "COMING SOON"}</div>
              </button>
            );
          })}
        </div>

        {pageCount > 1 && (
          <div className="pager">
            <button className="btn" disabled={clamped === 0} onClick={() => setPage(clamped - 1)}>
              ← Prev
            </button>
            {Array.from({ length: pageCount }, (_, i) => (
              <button key={i} className={`btn ${i === clamped ? "btn-gold" : ""}`} onClick={() => setPage(i)}>
                {i + 1}
              </button>
            ))}
            <button className="btn" disabled={clamped === pageCount - 1} onClick={() => setPage(clamped + 1)}>
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
