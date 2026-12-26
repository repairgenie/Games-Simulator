import { useState } from "react";
import { sfx } from "../audio";
import { formatAsTyped } from "../codes/codec";
import { useGame, fmtMoney } from "../state/store";
import { Modal } from "./Modal";

export function CodesPanel() {
  const closePanel = useGame((s) => s.closePanel);
  const redeemCode = useGame((s) => s.redeemCode);
  const history = useGame((s) => s.codeHistory);
  const totalCodes = useGame((s) => s.stats.totalCashFromCodes);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const onChange = (raw: string) => {
    const upper = raw.toUpperCase();
    if (upper.length < input.length) setInput(upper);
    else setInput(formatAsTyped(upper));
    setResult(null);
  };

  const submit = async (codeOverride?: string) => {
    if (busy) return;
    const code = codeOverride ?? input;
    if (code.trim().length === 0) {
      setResult({ ok: false, message: "Enter a code first." });
      return;
    }
    setBusy(true);
    const res = await redeemCode(code, Date.now());
    setBusy(false);
    setResult(res);
    if (res.ok) {
      sfx.codeGood();
      setInput("");
    } else {
      sfx.codeBad();
    }
  };

  return (
    <Modal title="Gift Codes" icon="🎟️" onClose={closePanel}>
      <p className="muted">
        Enter a code to get cash. Codes are purchased on the website. Each code works one time.
      </p>
      <div className="code-row">
        <input
          className="input code-input"
          value={input}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submit(e.currentTarget.value);
          }}
          placeholder="GMN-XXXX-XXXX-XXXX"
          maxLength={20}
          spellCheck={false}
          autoCapitalize="characters"
          autoComplete="off"
        />
        <button className="btn btn-gold" onClick={() => void submit()} disabled={busy}>
          {busy ? "Checking…" : "Redeem"}
        </button>
      </div>
      {result && <div className={`result ${result.ok ? "result-good" : "result-bad"}`}>{result.message}</div>}

      {history.length > 0 && (
        <>
          <h3>Used codes</h3>
          <div className="table">
            {history.map((h, i) => (
              <div className="table-row" key={i}>
                <span className="mono">{h.code}</span>
                <span className="gold-text">+{fmtMoney(h.amount)}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="muted small">Total cash from codes: {fmtMoney(totalCodes)}</p>
    </Modal>
  );
}
