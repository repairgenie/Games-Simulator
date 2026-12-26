import { useState } from "react";
import { BALANCE } from "../balance";
import { sfx } from "../audio";
import { useGame, fmtMoney } from "../state/store";
import { Modal } from "./Modal";

export function SettingsPanel() {
  const closePanel = useGame((s) => s.closePanel);
  const settings = useGame((s) => s.settings);
  const toggleSound = useGame((s) => s.toggleSound);
  const resetGame = useGame((s) => s.resetGame);
  const stats = useGame((s) => s.stats);
  const games = useGame((s) => s.games);
  const [confirm, setConfirm] = useState(false);

  return (
    <Modal title="Settings" icon="⚙️" onClose={closePanel}>
      <div className="setting-row">
        <span>Sound effects</span>
        <button
          className={`btn ${settings.sound ? "btn-gold" : ""}`}
          onClick={() => {
            toggleSound();
            if (!settings.sound) sfx.click();
          }}
        >
          {settings.sound ? "On" : "Off"}
        </button>
      </div>

      <h3>Your stats</h3>
      <div className="stats-grid">
        <div>
          <div className="muted">Gold mined</div>
          <b>{stats.totalGoldMined.toLocaleString("en-US")}</b>
        </div>
        <div>
          <div className="muted">Gold sold</div>
          <b>{fmtMoney(stats.totalGoldSold)}</b>
        </div>
        <div>
          <div className="muted">Cash from codes</div>
          <b>{fmtMoney(stats.totalCashFromCodes)}</b>
        </div>
        <div>
          <div className="muted">Claw plays / wins</div>
          <b>
            {games.claw.plays} / {games.claw.wins}
          </b>
        </div>
        <div>
          <div className="muted">Best claw prize</div>
          <b>{fmtMoney(games.claw.bestPrize)}</b>
        </div>
        <div>
          <div className="muted">Slot spins</div>
          <b>{games.slots.spins.toLocaleString("en-US")}</b>
        </div>
        <div>
          <div className="muted">Slot biggest win</div>
          <b>{fmtMoney(games.slots.biggestWin)}</b>
        </div>
        <div>
          <div className="muted">Mine refill time</div>
          <b>{BALANCE.mine.refillSeconds / 60} min</b>
        </div>
      </div>

      <h3>Save data</h3>
      <p className="muted small">Progress saves in this browser. If you clear browser data, the save is lost.</p>
      {confirm ? (
        <div className="confirm-row">
          <span>Reset all progress? This cannot be undone.</span>
          <button
            className="btn btn-danger"
            onClick={() => {
              resetGame();
              setConfirm(false);
            }}
          >
            Yes, reset
          </button>
          <button className="btn" onClick={() => setConfirm(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button className="btn btn-danger" onClick={() => setConfirm(true)}>
          Reset game
        </button>
      )}
    </Modal>
  );
}
