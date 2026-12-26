import { BALANCE } from "../balance";
import { sfx } from "../audio";
import { useGame, fmtMoney } from "../state/store";
import { Modal } from "./Modal";

function fmtTime(at: number): string {
  const d = new Date(at);
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function BankPanel() {
  const cash = useGame((s) => s.cash);
  const bagGold = useGame((s) => s.bagGold);
  const sales = useGame((s) => s.sales);
  const totalSold = useGame((s) => s.stats.totalGoldSold);
  const closePanel = useGame((s) => s.closePanel);
  const sellBag = useGame((s) => s.sellBag);
  const showToast = useGame((s) => s.showToast);

  const sell = () => {
    if (bagGold <= 0) {
      showToast("Your bag has no gold.", "info");
      return;
    }
    const gold = bagGold;
    const gain = sellBag(Date.now());
    sfx.coin();
    showToast(`Sold ${gold} gold for ${fmtMoney(gain)}.`, "good");
  };

  return (
    <Modal title="Town Bank" icon="🏦" onClose={closePanel}>
      <div className="bank-summary">
        <div>
          <div className="muted">Cash</div>
          <div className="big-num">{fmtMoney(cash)}</div>
        </div>
        <div>
          <div className="muted">Gold in bag</div>
          <div className="big-num">
            {bagGold.toLocaleString("en-US")} 🪙 <span className="muted small">= {fmtMoney(bagGold * BALANCE.bank.pricePerGold)}</span>
          </div>
        </div>
      </div>
      <p className="muted">
        The bank buys gold for <b>{fmtMoney(BALANCE.bank.pricePerGold)} per gold</b>. Auto-mining puts gold in your bag. You choose when to sell it here.
      </p>
      <button className="btn btn-gold btn-big" disabled={bagGold <= 0} onClick={sell}>
        Sell {bagGold.toLocaleString("en-US")} gold for {fmtMoney(bagGold * BALANCE.bank.pricePerGold)}
      </button>

      <h3>Sales history</h3>
      {sales.length === 0 ? (
        <p className="muted">No sales yet.</p>
      ) : (
        <div className="table">
          {sales.map((s, i) => (
            <div className="table-row" key={i}>
              <span className="muted">{fmtTime(s.at)}</span>
              <span>{s.gold.toLocaleString("en-US")} gold</span>
              <span className="gold-text">+{fmtMoney(s.cash)}</span>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">Total gold sold: {fmtMoney(totalSold)}</p>
    </Modal>
  );
}
