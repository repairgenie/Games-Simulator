// Save data: versioned, stored in localStorage.

import { BALANCE } from "../balance";
import { MINES, SPAWN, findPath, pixelToTile, tileCenter, walkable } from "../world/map";
import { fullMine, tickMines, type MineMap } from "../systems/mines";

export const SAVE_KEY = "goldmaster.save.v1";
/** Save key used before the Gold Master rename. Read once, then moved to SAVE_KEY. */
export const LEGACY_SAVE_KEY = "goldminer.save.v1";

export type Facing = "down" | "up" | "left" | "right";

export interface SaleRecord {
  gold: number;
  cash: number;
  at: number;
}

export interface CodeRecord {
  code: string;
  amount: number;
  at: number;
}

export interface SaveStats {
  totalGoldMined: number;
  totalGoldSold: number;
  totalCashFromCodes: number;
}

export interface SaveGames {
  claw: {
    plays: number;
    wins: number;
    bestPrize: number;
    byDifficulty: Record<"easy" | "medium" | "hard", { plays: number; wins: number }>;
  };
  slots: {
    spins: number;
    totalBet: number;
    totalWon: number;
    biggestWin: number;
    bestWinX: number;
  };
}

export interface SaveV1 {
  version: 1;
  cash: number;
  bagGold: number;
  player: { x: number; y: number; facing: Facing };
  autoMineTarget: string | null;
  mines: MineMap;
  redeemedCodes: string[];
  codeHistory: CodeRecord[];
  sales: SaleRecord[];
  stats: SaveStats;
  games: SaveGames;
  settings: { sound: boolean };
  savedAt: number;
}

export function defaultMines(): MineMap {
  const mines: MineMap = {};
  for (const m of MINES) mines[m.id] = fullMine();
  return mines;
}

export function defaultSave(now: number): SaveV1 {
  const spawn = tileCenter(SPAWN.x, SPAWN.y);
  return {
    version: 1,
    cash: BALANCE.startCash,
    bagGold: 0,
    player: { x: spawn.x, y: spawn.y, facing: "down" },
    autoMineTarget: null,
    mines: defaultMines(),
    redeemedCodes: [],
    codeHistory: [],
    sales: [],
    stats: { totalGoldMined: 0, totalGoldSold: 0, totalCashFromCodes: 0 },
    games: {
      claw: {
        plays: 0,
        wins: 0,
        bestPrize: 0,
        byDifficulty: {
          easy: { plays: 0, wins: 0 },
          medium: { plays: 0, wins: 0 },
          hard: { plays: 0, wins: 0 },
        },
      },
      slots: { spins: 0, totalBet: 0, totalWon: 0, biggestWin: 0, bestWinX: 0 },
    },
    settings: { sound: true },
    savedAt: now,
  };
}

/** Load the save and catch up mine timers for time spent away. Returns null if no save or bad data. */
export function loadSave(now: number, storage: Storage | null = safeStorage()): SaveV1 | null {
  if (!storage) return null;
  let raw: string | null = null;
  let fromLegacyKey = false;
  try {
    raw = storage.getItem(SAVE_KEY);
    if (!raw) {
      raw = storage.getItem(LEGACY_SAVE_KEY);
      fromLegacyKey = raw !== null;
    }
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<SaveV1>;
    if (!data || data.version !== 1) return null;
    const base = defaultSave(now);
    // Merge with defaults so missing fields are filled in.
    const mines: MineMap = { ...defaultMines() };
    if (data.mines) {
      for (const m of MINES) {
        const s = data.mines[m.id];
        if (s && typeof s.gold === "number") {
          mines[m.id] = {
            gold: Math.max(0, Math.min(BALANCE.mine.capacity, s.gold)),
            emptyAt: s.emptyAt ?? null,
            refillStartAt: s.refillStartAt ?? null,
          };
        }
      }
    }
    // Older saves can have a player inside a wall or water after a map change.
    // Put that player back at the town spawn.
    const loadedPlayer = { ...base.player, ...(data.player ?? {}) };
    const playerPos = { ...loadedPlayer };
    const tile = Number.isFinite(playerPos.x) && Number.isFinite(playerPos.y) ? pixelToTile(playerPos.x, playerPos.y) : null;
    // A tile that is solid, or cut off from town (a sealed pocket), resets the player.
    const player = tile && walkable(tile.x, tile.y) && findPath(tile, SPAWN) !== null ? playerPos : base.player;
    const save: SaveV1 = {
      ...base,
      ...data,
      version: 1,
      player,
      mines: tickMines(mines, now),
      stats: { ...base.stats, ...(data.stats ?? {}) },
      settings: { ...base.settings, ...(data.settings ?? {}) },
      games: {
        claw: {
          ...base.games.claw,
          ...(data.games?.claw ?? {}),
          byDifficulty: { ...base.games.claw.byDifficulty, ...(data.games?.claw?.byDifficulty ?? {}) },
        },
        slots: { ...base.games.slots, ...(data.games?.slots ?? {}) },
      },
      redeemedCodes: Array.isArray(data.redeemedCodes) ? data.redeemedCodes : [],
      codeHistory: Array.isArray(data.codeHistory) ? data.codeHistory : [],
      sales: Array.isArray(data.sales) ? data.sales : [],
    };
    if (fromLegacyKey) {
      // Move the old save to the new key so the player keeps their progress.
      try {
        storage.setItem(SAVE_KEY, JSON.stringify(save));
        storage.removeItem(LEGACY_SAVE_KEY);
      } catch {
        // ignore
      }
    }
    return save;
  } catch {
    return null;
  }
}

export function writeSave(save: SaveV1, storage: Storage | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage full or blocked: keep playing without saving.
  }
}

export function clearSave(storage: Storage | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
    storage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    // ignore
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}
