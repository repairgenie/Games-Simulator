// Central game state (Zustand). Every money change and game record goes through here.

import { create } from "zustand";
import { BALANCE } from "../balance";
import { verifyCode } from "../codes/codec";
import { gameSecrets } from "../codes/secret";
import { rollLoad, takeGold, tickMines, type MineMap } from "../systems/mines";
import {
  clearSave,
  defaultSave,
  loadSave,
  writeSave,
  type CodeRecord,
  type Facing,
  type SaleRecord,
  type SaveGames,
  type SaveStats,
  type SaveV1,
} from "./save";

export type PanelId = null | "bank" | "codes" | "settings" | "games" | "claw" | "slots";

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "good" | "bad";
}

export interface RedeemResult {
  ok: boolean;
  message: string;
  amount?: number;
}

interface StoreState {
  ready: boolean;
  cash: number;
  bagGold: number;
  player: { x: number; y: number; facing: Facing; moving: boolean };
  autoMineTarget: string | null;
  mines: MineMap;
  redeemedCodes: string[];
  codeHistory: CodeRecord[];
  sales: SaleRecord[];
  stats: SaveStats;
  games: SaveGames;
  settings: { sound: boolean };
  activePanel: PanelId;
  toast: Toast | null;

  init(): void;
  tick(now: number): void;

  setPlayer(x: number, y: number, facing: Facing, moving: boolean): void;
  setAutoMineTarget(id: string | null): void;
  mineLoad(mineId: string, now: number): number;
  sellBag(now: number): number;

  addCash(amount: number): void;
  spendCash(amount: number): boolean;

  redeemCode(input: string, now: number): Promise<RedeemResult>;

  clawPay(amount: number, difficulty: "easy" | "medium" | "hard"): boolean;
  clawWin(difficulty: "easy" | "medium" | "hard", value: number): void;
  slotsRecord(bet: number, win: number): void;

  openPanel(panel: Exclude<PanelId, null>): void;
  closePanel(): void;
  toggleSound(): void;
  resetGame(): void;
  showToast(text: string, kind?: Toast["kind"]): void;
  clearToast(id: number): void;
}

let toastSeq = 1;
let lastSaveAt = 0;
let lastTickAt = 0;

function toSave(s: StoreState): SaveV1 {
  return {
    version: 1,
    cash: s.cash,
    bagGold: s.bagGold,
    player: { x: s.player.x, y: s.player.y, facing: s.player.facing },
    autoMineTarget: s.autoMineTarget,
    mines: s.mines,
    redeemedCodes: s.redeemedCodes,
    codeHistory: s.codeHistory,
    sales: s.sales,
    stats: s.stats,
    games: s.games,
    settings: s.settings,
    savedAt: Date.now(),
  };
}

function freshState(now: number) {
  const s = defaultSave(now);
  return {
    ready: true,
    cash: s.cash,
    bagGold: s.bagGold,
    player: { ...s.player, moving: false },
    autoMineTarget: s.autoMineTarget,
    mines: s.mines,
    redeemedCodes: s.redeemedCodes,
    codeHistory: s.codeHistory,
    sales: s.sales,
    stats: s.stats,
    games: s.games,
    settings: s.settings,
  };
}

export const useGame = create<StoreState>((set, get) => ({
  ready: false,
  cash: 0,
  bagGold: 0,
  player: { x: 0, y: 0, facing: "down", moving: false },
  autoMineTarget: null,
  mines: {},
  redeemedCodes: [],
  codeHistory: [],
  sales: [],
  stats: { totalGoldMined: 0, totalGoldSold: 0, totalCashFromCodes: 0 },
  games: defaultSave(0).games,
  settings: { sound: true },
  activePanel: null,
  toast: null,

  init() {
    if (get().ready) return;
    const now = Date.now();
    const save = loadSave(now);
    if (save) {
      set({
        ready: true,
        cash: save.cash,
        bagGold: save.bagGold,
        player: { ...save.player, moving: false },
        autoMineTarget: save.autoMineTarget,
        mines: save.mines,
        redeemedCodes: save.redeemedCodes,
        codeHistory: save.codeHistory,
        sales: save.sales,
        stats: save.stats,
        games: save.games,
        settings: save.settings,
      });
    } else {
      set(freshState(now));
    }
    lastSaveAt = now;
    lastTickAt = now;
  },

  tick(now) {
    if (now - lastTickAt < 200) return;
    lastTickAt = now;
    const s = get();
    const mines = tickMines(s.mines, now);
    if (mines !== s.mines) set({ mines });
    if (now - lastSaveAt > 10_000) {
      lastSaveAt = now;
      writeSave(toSave(get()));
    }
  },

  setPlayer(x, y, facing, moving) {
    set({ player: { x, y, facing, moving } });
  },

  setAutoMineTarget(id) {
    set({ autoMineTarget: id });
    writeSave(toSave(get()));
  },

  mineLoad(mineId, now) {
    const s = get();
    const want = rollLoad();
    const { taken, mines } = takeGold(s.mines, mineId, want, now);
    if (taken <= 0) return 0;
    set({
      mines,
      bagGold: s.bagGold + taken,
      stats: { ...s.stats, totalGoldMined: s.stats.totalGoldMined + taken },
    });
    return taken;
  },

  sellBag(now) {
    const s = get();
    if (s.bagGold <= 0) return 0;
    const gain = s.bagGold * BALANCE.bank.pricePerGold;
    const sale: SaleRecord = { gold: s.bagGold, cash: gain, at: now };
    set({
      cash: s.cash + gain,
      bagGold: 0,
      sales: [sale, ...s.sales].slice(0, 10),
      stats: { ...s.stats, totalGoldSold: s.stats.totalGoldSold + gain },
      autoMineTarget: s.autoMineTarget, // keep
    });
    writeSave(toSave(get()));
    return gain;
  },

  addCash(amount) {
    if (amount <= 0) return;
    set({ cash: get().cash + amount });
    writeSave(toSave(get()));
  },

  spendCash(amount) {
    const s = get();
    if (amount <= 0 || s.cash < amount) return false;
    set({ cash: s.cash - amount });
    writeSave(toSave(get()));
    return true;
  },

  async redeemCode(input, now) {
    const res = await verifyCode(gameSecrets(), input);
    if (!res.valid) {
      return {
        ok: false,
        message: res.reason === "format" ? "That code does not look right. Codes look like GMN-XXXX-XXXX-XXXX." : "This code is not valid.",
      };
    }
    if (res.amount > BALANCE.codes.maxAmount) {
      return { ok: false, message: "This code is above the amount limit." };
    }
    const s = get();
    const nonceKey = `${res.amount}:${res.nonce}`;
    if (s.redeemedCodes.includes(nonceKey)) {
      return { ok: false, message: "This code was already used." };
    }
    set({
      cash: s.cash + res.amount,
      redeemedCodes: [...s.redeemedCodes, nonceKey],
      codeHistory: [{ code: res.code, amount: res.amount, at: now }, ...s.codeHistory].slice(0, 20),
      stats: { ...s.stats, totalCashFromCodes: s.stats.totalCashFromCodes + res.amount },
    });
    writeSave(toSave(get()));
    return { ok: true, message: `Cash added: $${res.amount.toLocaleString("en-US")}`, amount: res.amount };
  },

  clawPay(amount, difficulty) {
    const s = get();
    if (s.cash < amount) return false;
    const d = s.games.claw.byDifficulty[difficulty];
    set({
      cash: s.cash - amount,
      games: {
        ...s.games,
        claw: {
          ...s.games.claw,
          plays: s.games.claw.plays + 1,
          byDifficulty: { ...s.games.claw.byDifficulty, [difficulty]: { ...d, plays: d.plays + 1 } },
        },
      },
    });
    writeSave(toSave(get()));
    return true;
  },

  clawWin(difficulty, value) {
    const s = get();
    const d = s.games.claw.byDifficulty[difficulty];
    set({
      cash: s.cash + value,
      games: {
        ...s.games,
        claw: {
          ...s.games.claw,
          wins: s.games.claw.wins + 1,
          bestPrize: Math.max(s.games.claw.bestPrize, value),
          byDifficulty: { ...s.games.claw.byDifficulty, [difficulty]: { ...d, wins: d.wins + 1 } },
        },
      },
    });
    writeSave(toSave(get()));
  },

  slotsRecord(bet, win) {
    const s = get();
    const sl = s.games.slots;
    set({
      cash: s.cash - bet + win,
      games: {
        ...s.games,
        slots: {
          spins: sl.spins + 1,
          totalBet: sl.totalBet + bet,
          totalWon: sl.totalWon + win,
          biggestWin: Math.max(sl.biggestWin, win),
          bestWinX: Math.max(sl.bestWinX, win / bet),
        },
      },
    });
    writeSave(toSave(get()));
  },

  openPanel(panel) {
    set({ activePanel: panel });
  },

  closePanel() {
    set({ activePanel: null });
    writeSave(toSave(get()));
  },

  toggleSound() {
    const s = get();
    set({ settings: { ...s.settings, sound: !s.settings.sound } });
    writeSave(toSave(get()));
  },

  resetGame() {
    clearSave();
    lastSaveAt = Date.now();
    set({ ...freshState(Date.now()), activePanel: null, toast: null });
    writeSave(toSave(get()));
  },

  showToast(text, kind = "info") {
    set({ toast: { id: toastSeq++, text, kind } });
  },

  clearToast(id) {
    if (get().toast?.id === id) set({ toast: null });
  },
}));

// Dev-only handle for debugging in the browser console.
if (import.meta.env?.DEV && typeof window !== "undefined") {
  (window as unknown as { __game?: typeof useGame }).__game = useGame;
}

export function fmtMoney(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

export function fmtDuration(ms: number): string {
  if (!isFinite(ms)) return "--:--";
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
