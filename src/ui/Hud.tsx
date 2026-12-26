import { sfx } from "../audio";
import { useGame, fmtMoney } from "../state/store";
import { MINES } from "../world/map";

export function Hud() {
  const cash = useGame((s) => s.cash);
  const bagGold = useGame((s) => s.bagGold);
  const target = useGame((s) => s.autoMineTarget);
  const openPanel = useGame((s) => s.openPanel);
  const setTarget = useGame((s) => s.setAutoMineTarget);
  const showToast = useGame((s) => s.showToast);

  const mine = target ? MINES.find((m) => m.id === target) : null;

  return (
    <>
      <div className="hud-top">
        <div className="hud-left">
          <div className="chip chip-cash" title="Your cash">
            <span className="chip-icon">💰</span>
            <span>{fmtMoney(cash)}</span>
          </div>
          <div className={`chip chip-bag ${bagGold > 0 ? "chip-bag-full" : ""}`} title="Gold you carry">
            <span className="chip-icon">🪙</span>
            <span>{bagGold.toLocaleString("en-US")} in bag</span>
          </div>
        </div>
        <div className="hud-right">
          <button
            className="btn btn-gold"
            onClick={() => {
              sfx.click();
              openPanel("codes");
            }}
          >
            🎟️ Codes
          </button>
          <button
            className="btn"
            onClick={() => {
              sfx.click();
              openPanel("settings");
            }}
          >
            ⚙️
          </button>
        </div>
      </div>

      <div className="hud-bottom">
        {mine ? (
          <div className="status-bar">
            <span>
              ⛏️ Auto-mining <b>{mine.name}</b>. Gold goes to your bag. Click the <b>Bank</b> when you want to sell.
            </span>
            <button
              className="btn btn-small"
              onClick={() => {
                setTarget(null);
                showToast("Auto-mining stopped.", "info");
              }}
            >
              Stop
            </button>
          </div>
        ) : (
          <div className="status-bar status-hint">
            <span>
              Click a <b>mine</b> to start mining. Click the <b>Bank</b> to sell. Click the <b>Games House</b> to play. Move with WASD or arrow keys.
            </span>
          </div>
        )}
      </div>
    </>
  );
}
