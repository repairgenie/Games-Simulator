import { describe, expect, it } from "vitest";
import { LEGACY_SAVE_KEY, SAVE_KEY, clearSave, defaultSave, loadSave, writeSave } from "../src/state/save";

function memStorage(initial: Record<string, string> = {}): Storage {
  const data: Record<string, string> = { ...initial };
  return {
    get length() {
      return Object.keys(data).length;
    },
    clear: () => {
      for (const k of Object.keys(data)) delete data[k];
    },
    getItem: (k: string) => (k in data ? data[k] : null),
    key: (i: number) => Object.keys(data)[i] ?? null,
    removeItem: (k: string) => {
      delete data[k];
    },
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
}

describe("save storage", () => {
  it("saves under the Gold Master key", () => {
    const storage = memStorage();
    const now = Date.now();
    const save = defaultSave(now);
    save.cash = 12_345;
    writeSave(save, storage);
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();
    const loaded = loadSave(now, storage);
    expect(loaded?.cash).toBe(12_345);
  });

  it("loads an old Gold Miner save and moves it to the new key", () => {
    const storage = memStorage();
    const now = Date.now();
    const old = defaultSave(now);
    old.cash = 77_000;
    old.bagGold = 350;
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify(old));
    const loaded = loadSave(now, storage);
    expect(loaded?.cash).toBe(77_000);
    expect(loaded?.bagGold).toBe(350);
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();
    // The new save is the same data.
    expect(loadSave(now, storage)?.cash).toBe(77_000);
  });

  it("clears both the new and the old save keys on reset", () => {
    const storage = memStorage();
    storage.setItem(SAVE_KEY, "{}");
    storage.setItem(LEGACY_SAVE_KEY, "{}");
    clearSave(storage);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();
  });
});
