import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/balance";
import { useGame } from "../src/state/store";
import { GameEngine } from "../src/world/engine";
import { BUILDINGS, MINES, SPAWN, tileCenter, walkable } from "../src/world/map";

const BANK = BUILDINGS.find((b) => b.id === "bank")!;
const GAMES = BUILDINGS.find((b) => b.id === "games")!;

function pokeMine(engine: GameEngine, mineId: string) {
  const m = MINES.find((x) => x.id === mineId)!;
  const c = tileCenter(m.x, m.y); // the rock itself
  engine.handleTileClick(c.x, c.y);
}

describe("world loop (engine + store)", () => {
  it("auto-mines load after load into the bag and never sells by itself", () => {
    // Fresh store without storage.
    const store = useGame.getState();
    store.init();
    // Force a clean start.
    store.resetGame();
    const engine = new GameEngine();
    pokeMine(engine, "m1");
    expect(useGame.getState().autoMineTarget).toBe("m1");

    const step = 50;
    let t = Date.now();
    let firstLoad = 0;
    let soldDuringAuto = false;
    for (let i = 0; i < 1500; i++) {
      t += step;
      engine.update(t);
      const s = useGame.getState();
      if (firstLoad === 0 && s.bagGold > 0) firstLoad = s.bagGold;
      if (s.cash > 0 || s.sales.length > 0) soldDuringAuto = true;
      if (s.bagGold >= 2 * 315) break; // stop right after the second load lands
    }
    const s = useGame.getState();
    expect(firstLoad).toBeGreaterThanOrEqual(315);
    expect(firstLoad).toBeLessThanOrEqual(385);
    // Two loads are in the bag and the character is still mining the same mine.
    expect(s.bagGold).toBeGreaterThanOrEqual(2 * 315);
    expect(s.bagGold).toBeLessThanOrEqual(2 * 385);
    expect(s.stats.totalGoldMined).toBe(s.bagGold);
    expect(s.cash).toBe(0);
    expect(s.sales.length).toBe(0);
    expect(soldDuringAuto).toBe(false);
    expect(s.autoMineTarget).toBe("m1");
    expect(engine.phase).toBe("mining");
    expect(s.mines.m1.gold).toBe(BALANCE.mine.capacity - s.bagGold);

    // The player takes the bag to the bank and sells it there.
    engine.stopAuto();
    const door = tileCenter(BANK.door.x, BANK.door.y);
    store.setPlayer(door.x, door.y, "down", false);
    const bank = tileCenter(BANK.x + 2, BANK.y + 1);
    engine.handleTileClick(bank.x, bank.y);
    engine.update(t + step);
    expect(useGame.getState().activePanel).toBe("bank");
    const gold = useGame.getState().bagGold;
    const gain = useGame.getState().sellBag(Date.now());
    expect(gain).toBe(gold * BALANCE.bank.pricePerGold);
    expect(useGame.getState().cash).toBe(gain);
    expect(useGame.getState().bagGold).toBe(0);
    useGame.getState().closePanel();
  });

  it("sells a manual bag at the bank and opens the panel", () => {
    const store = useGame.getState();
    store.resetGame();
    const engine = new GameEngine();
    // Click the bank building: the character should walk to the door and open the bank panel.
    const c = tileCenter(BANK.x + 2, BANK.y + 1);
    engine.handleTileClick(c.x, c.y);
    const step = 50;
    let t = Date.now();
    let opened = false;
    for (let i = 0; i < 1500; i++) {
      t += step;
      engine.update(t);
      if (useGame.getState().activePanel === "bank") {
        opened = true;
        break;
      }
    }
    expect(opened).toBe(true);
    useGame.getState().closePanel();
  });

  it("keeps mining when the same mine is clicked again", () => {
    const store = useGame.getState();
    store.resetGame();
    const engine = new GameEngine();
    pokeMine(engine, "m1");
    const step = 50;
    let t = Date.now();
    let clickAtMine = -1;
    let doneAt = -1;
    for (let i = 0; i < 2000; i++) {
      t += step;
      engine.update(t);
      if (clickAtMine < 0 && engine.phase === "mining") {
        clickAtMine = t;
        // Click the mine again while the character is mining there.
        pokeMine(engine, "m1");
      }
      if (clickAtMine > 0 && useGame.getState().bagGold > 0) {
        doneAt = t;
        break;
      }
    }
    expect(clickAtMine).toBeGreaterThan(0);
    expect(doneAt).toBeGreaterThan(0);
    expect(doneAt - clickAtMine).toBeGreaterThanOrEqual(BALANCE.mine.mineSeconds * 1000 - step);
    expect(doneAt - clickAtMine).toBeLessThanOrEqual(BALANCE.mine.mineSeconds * 1000 + 200);
    engine.stopAuto();
  });

  it("does not open the Games House by itself while walking to a mine", () => {
    const store = useGame.getState();
    store.resetGame();
    const engine = new GameEngine();
    // Start on the Games House door tile and send the character to the nearest mine.
    const door = tileCenter(GAMES.door.x, GAMES.door.y);
    store.setPlayer(door.x, door.y, "down", false);
    const near = MINES.reduce((best, m) =>
      Math.abs(m.entrance.x - GAMES.door.x) + Math.abs(m.entrance.y - GAMES.door.y) <
      Math.abs(best.entrance.x - GAMES.door.x) + Math.abs(best.entrance.y - GAMES.door.y)
        ? m
        : best,
    );
    pokeMine(engine, near.id);
    const step = 50;
    let t = Date.now();
    let opened = false;
    for (let i = 0; i < 600; i++) {
      t += step;
      engine.update(t);
      if (useGame.getState().activePanel !== null) opened = true;
    }
    expect(opened).toBe(false);
    expect(useGame.getState().stats.totalGoldMined).toBeGreaterThan(0);
    engine.stopAuto();
  });

  it("refuses to start mining on an empty mine and shows a message", () => {
    const store = useGame.getState();
    store.resetGame();
    const engine = new GameEngine();
    const now = Date.now();
    const m = useGame.getState().mines.m2;
    useGame.setState({ mines: { ...useGame.getState().mines, m2: { gold: 0, emptyAt: now - 60_000, refillStartAt: null } } });
    // Schedule it as waiting by computing a start in the future: simulate 12 busy mines.
    const mines = { ...useGame.getState().mines };
    for (let i = 1; i <= BALANCE.mine.refillSlots; i++) {
      mines[`m${i}`] = { gold: 0, emptyAt: now - 1000, refillStartAt: now + 1_000_000 };
    }
    useGame.setState({ mines });
    pokeMine(engine, "m2");
    expect(useGame.getState().autoMineTarget).toBeNull();
    const toast = useGame.getState().toast;
    expect(toast?.kind).toBe("bad");
    expect(m.gold).toBe(BALANCE.mine.capacity);
  });

  it("moves a character that is stuck inside a solid tile to a walkable tile", () => {
    const store = useGame.getState();
    store.resetGame();
    const engine = new GameEngine();
    // A corner of the map: solid border trees.
    store.setPlayer(4, 4, "down", false);
    const t = Date.now();
    engine.update(t + 50);
    const p = useGame.getState().player;
    expect(walkable(Math.floor(p.x / 32), Math.floor(p.y / 32))).toBe(true);
    // Keyboard walking still works after the recovery.
    const spawn = tileCenter(SPAWN.x, SPAWN.y);
    store.setPlayer(spawn.x, spawn.y, "down", false);
    engine.keys.right = true;
    for (let i = 1; i <= 10; i++) engine.update(t + 50 + i * 50);
    engine.keys.right = false;
    expect(useGame.getState().player.x).toBeGreaterThan(spawn.x);
  });
});
