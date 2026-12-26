// External code generator app. Runs at /generator.html, separate from the game.
import { useEffect, useMemo, useState } from "react";
import { BALANCE } from "../balance";
import { gameSecret } from "../codes/secret";
import { generateCode, verifyCode, type GeneratedCode } from "../codes/codec";

const SECRET_KEY = "goldmaster.generator.secret";
const HISTORY_KEY = "goldmaster.generator.history.v1";
// Keys used before the Gold Master rename. Read once, then moved to the new keys.
const LEGACY_SECRET_KEY = "goldminer.generator.secret";
const LEGACY_HISTORY_KEY = "goldminer.generator.history.v1";
const MAX_HISTORY = 500;
const PRESETS = [1_000, 10_000, 50_000, 100_000, 250_000];

interface HistoryItem {
  code: string;
  amount: number;
  at: number;
}

function loadHistory(): HistoryItem[] {
  try {
    let raw = localStorage.getItem(HISTORY_KEY);
    let legacy = false;
    if (!raw) {
      raw = localStorage.getItem(LEGACY_HISTORY_KEY);
      legacy = raw !== null;
    }
    if (!raw) return [];
    const data = JSON.parse(raw);
    const items = Array.isArray(data) ? data : [];
    if (legacy) {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
      localStorage.removeItem(LEGACY_HISTORY_KEY);
    }
    return items;
  } catch {
    return [];
  }
}

const LEGACY_DEFAULT_SECRET = "goldminer-dev-secret";

function loadSecret(): string {
  try {
    const old = localStorage.getItem(LEGACY_SECRET_KEY);
    const stored = localStorage.getItem(SECRET_KEY) ?? old;
    if (old !== null) localStorage.removeItem(LEGACY_SECRET_KEY);
    if (stored) {
      // The old built-in default moves to the new default secret.
      const secret = stored === LEGACY_DEFAULT_SECRET ? gameSecret() : stored;
      localStorage.setItem(SECRET_KEY, secret);
      return secret;
    }
    return gameSecret();
  } catch {
    return gameSecret();
  }
}

function saveHistory(items: HistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // ignore
  }
}

export function Generator() {
  const [secret, setSecret] = useState(loadSecret);
  const [showSecret, setShowSecret] = useState(false);
  const [amount, setAmount] = useState(10_000);
  const [amountText, setAmountText] = useState("10000");
  const [count, setCount] = useState(1);
  const [codes, setCodes] = useState<GeneratedCode[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [checkInput, setCheckInput] = useState("");
  const [checkResult, setCheckResult] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SECRET_KEY, secret);
    } catch {
      // ignore
    }
  }, [secret]);

  const setAmountSafe = (text: string) => {
    setAmountText(text);
    const n = Math.floor(Number(text));
    if (Number.isFinite(n) && n >= BALANCE.codes.minAmount && n <= BALANCE.codes.maxAmount) {
      setAmount(n);
      setError(null);
    } else {
      setError(`Amount must be a whole number from $${BALANCE.codes.minAmount.toLocaleString("en-US")} to $${BALANCE.codes.maxAmount.toLocaleString("en-US")}.`);
    }
  };

  const generate = async () => {
    setError(null);
    const n = Math.floor(Number(amountText));
    if (!Number.isFinite(n) || n < BALANCE.codes.minAmount || n > BALANCE.codes.maxAmount) {
      setError(`Amount must be a whole number from $${BALANCE.codes.minAmount.toLocaleString("en-US")} to $${BALANCE.codes.maxAmount.toLocaleString("en-US")}.`);
      return;
    }
    if (secret.trim().length < 4) {
      setError("The secret must have at least 4 characters.");
      return;
    }
    if (!Number.isFinite(count) || count < 1 || count > 100) {
      setError("Count must be from 1 to 100.");
      return;
    }
    setBusy(true);
    try {
      const used = new Set(history.map((h) => h.code));
      const out: GeneratedCode[] = [];
      const now = Date.now();
      for (let i = 0; i < count; i++) {
        let g: GeneratedCode;
        let tries = 0;
        do {
          g = await generateCode(secret, n);
          tries++;
        } while (used.has(g.code) && tries < 20);
        used.add(g.code);
        out.push(g);
      }
      setCodes(out);
      const items: HistoryItem[] = out.map((g, i) => ({ code: g.code, amount: g.amount, at: now + i }));
      const next = [...items, ...history].slice(0, MAX_HISTORY);
      setHistory(next);
      saveHistory(next);
      setCopied(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make the codes.");
    } finally {
      setBusy(false);
    }
  };

  const copyAll = async () => {
    if (codes.length === 0) return;
    const text = codes.map((c) => `${c.code},${c.amount}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Clipboard is blocked. Select the text and copy it by hand.");
    }
  };

  const downloadCsv = () => {
    if (codes.length === 0) return;
    const csv = ["code,amount_usd", ...codes.map((c) => `${c.code},${c.amount}`)].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `goldmaster-codes-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const check = async () => {
    if (!checkInput.trim()) {
      setCheckResult("Paste a code first.");
      return;
    }
    const res = await verifyCode(secret, checkInput);
    setCheckResult(
      res.valid
        ? `Valid code for $${res.amount.toLocaleString("en-US")}.`
        : res.reason === "format"
          ? "Bad format. A code looks like GMN-XXXX-XXXX-XXXX."
          : "Invalid code for the current secret.",
    );
  };

  const filteredHistory = useMemo(() => {
    const q = search.trim().toUpperCase();
    if (!q) return history;
    return history.filter((h) => h.code.toUpperCase().includes(q) || String(h.amount).includes(q));
  }, [history, search]);

  return (
    <div className="gen-page">
      <header className="gen-head">
        <h1>🎟️ Gold Master — Code Generator</h1>
        <p className="muted">
          This is a separate tool. It makes gift codes for the game. Keep it out of players' hands. Amounts go up to{" "}
          {`$${BALANCE.codes.maxAmount.toLocaleString("en-US")}`}.
        </p>
      </header>

      <section className="gen-card">
        <h2>Secret key</h2>
        <p className="muted small">
          The generator and the game must use the same secret. In the game it comes from the build setting <code>VITE_CODE_SECRET</code>.
        </p>
        <div className="row">
          <input
            className="input"
            type={showSecret ? "text" : "password"}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            spellCheck={false}
          />
          <button className="btn" onClick={() => setShowSecret((v) => !v)}>
            {showSecret ? "Hide" : "Show"}
          </button>
        </div>
      </section>

      <section className="gen-card">
        <h2>Make codes</h2>
        <div className="gen-presets">
          {PRESETS.map((p) => (
            <button
              key={p}
              className={`btn ${amount === p ? "btn-gold" : ""}`}
              onClick={() => {
                setAmountText(String(p));
                setAmount(p);
                setError(null);
              }}
            >
              ${p.toLocaleString("en-US")}
            </button>
          ))}
        </div>
        <div className="row">
          <label className="field">
            <span>Amount ($)</span>
            <input
              className="input"
              inputMode="numeric"
              value={amountText}
              onChange={(e) => setAmountSafe(e.target.value.replace(/[^\d]/g, ""))}
            />
          </label>
          <label className="field field-narrow">
            <span>How many (1–100)</span>
            <input
              className="input"
              inputMode="numeric"
              value={count}
              onChange={(e) => {
                const n = Math.floor(Number(e.target.value.replace(/[^\d]/g, "")));
                setCount(Number.isFinite(n) ? Math.min(100, Math.max(1, n || 1)) : 1);
              }}
            />
          </label>
          <button className="btn btn-gold btn-big" onClick={() => void generate()} disabled={busy}>
            {busy ? "Making…" : "Generate"}
          </button>
        </div>
        {error && <div className="result result-bad">{error}</div>}

        {codes.length > 0 && (
          <div className="gen-output">
            <div className="row row-between">
              <b>{codes.length} code{codes.length > 1 ? "s" : ""} for ${codes[0].amount.toLocaleString("en-US")} each</b>
              <div className="row">
                <button className="btn" onClick={() => void copyAll()}>
                  {copied ? "Copied!" : "Copy all"}
                </button>
                <button className="btn" onClick={downloadCsv}>
                  Download CSV
                </button>
              </div>
            </div>
            <div className="code-list">
              {codes.map((c) => (
                <button
                  key={c.nonce}
                  className="code-pill mono"
                  title="Click to copy"
                  onClick={() => {
                    void navigator.clipboard?.writeText(c.code).catch(() => undefined);
                  }}
                >
                  {c.code}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="gen-card">
        <h2>Check a code</h2>
        <div className="row">
          <input
            className="input code-input"
            value={checkInput}
            onChange={(e) => {
              setCheckInput(e.target.value.toUpperCase());
              setCheckResult(null);
            }}
            placeholder="GMN-XXXX-XXXX-XXXX"
            spellCheck={false}
          />
          <button className="btn" onClick={() => void check()}>
            Check
          </button>
        </div>
        {checkResult && <div className={`result ${checkResult.startsWith("Valid") ? "result-good" : "result-bad"}`}>{checkResult}</div>}
      </section>

      <section className="gen-card">
        <div className="row row-between">
          <h2>History ({history.length})</h2>
          <input
            className="input input-search"
            placeholder="Search code or amount"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filteredHistory.length === 0 ? (
          <p className="muted">No codes yet.</p>
        ) : (
          <div className="table table-scroll">
            {filteredHistory.map((h) => (
              <div className="table-row" key={h.code}>
                <span className="mono">{h.code}</span>
                <span className="gold-text">${h.amount.toLocaleString("en-US")}</span>
                <span className="muted small">{new Date(h.at).toLocaleString("en-US")}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
