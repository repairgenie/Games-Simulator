// World engine: movement, click-to-move, and auto-mining.
// Auto-mining fills the bag. Selling is always the player's choice at the bank.
// The engine keeps its own runtime loop state; money, mines and save live in the store.

import { BALANCE } from "../balance";
import { sfx } from "../audio";
import { useGame, fmtDuration } from "../state/store";
import type { Facing } from "../state/save";
import { msUntilFull, minePhase } from "../systems/mines";
import {
  BUILDINGS,
  MAP_H,
  MAP_W,
  MINES,
  SPAWN,
  TILE,
  buildingAtTile,
  findPath,
  mineAtTile,
  nearestWalkable,
  pixelToTile,
  tileCenter,
  walkable,
  type Building,
  type MineSite,
} from "./map";

export type LoopPhase = "idle" | "toMine" | "mining";

const DOOR_BANK = BUILDINGS.find((b) => b.id === "bank")!.door;
const DOOR_GAMES = BUILDINGS.find((b) => b.id === "games")!.door;

export class GameEngine {
  phase: LoopPhase = "idle";
  path: { x: number; y: number }[] = [];
  pendingPanel: "bank" | "games" | null = null;
  miningStart = 0;
  miningMineId: string | null = null;
  walkMarker: { x: number; y: number; at: number } | null = null;
  keys = { up: false, down: false, left: false, right: false };
  camera = { x: 0, y: 0, vw: 1, vh: 1 };
  private lastNow = 0;
  private wasMining = false;

  private playerTile(): { x: number; y: number } {
    const p = useGame.getState().player;
    return pixelToTile(p.x, p.y);
  }

  private atTile(t: { x: number; y: number }): boolean {
    const pt = this.playerTile();
    return pt.x === t.x && pt.y === t.y;
  }

  handleTileClick(px: number, py: number): void {
    const store = useGame.getState();
    if (store.activePanel) return;
    const tile = pixelToTile(px, py);
    const mine = mineAtTile(tile.x, tile.y);
    const building = buildingAtTile(tile.x, tile.y);
    const isBankDoor = tile.x === DOOR_BANK.x && tile.y === DOOR_BANK.y;
    const isGamesDoor = tile.x === DOOR_GAMES.x && tile.y === DOOR_GAMES.y;

    if (mine) {
      this.startMining(mine);
      return;
    }
    if (building || isBankDoor || isGamesDoor) {
      const b: Building | "bank" | "games" = building ?? (isBankDoor ? "bank" : "games");
      const id = typeof b === "string" ? b : b.id;
      const door = typeof b === "string" ? (b === "bank" ? DOOR_BANK : DOOR_GAMES) : b.door;
      this.cancelAuto();
      this.pathTo(door, id);
      return;
    }
    if (walkable(tile.x, tile.y)) {
      this.cancelAuto();
      this.pathTo(tile, null);
      return;
    }
    const near = nearestWalkable(tile.x, tile.y);
    if (near) {
      this.cancelAuto();
      this.pathTo(near, null);
    }
  }

  private pathTo(tile: { x: number; y: number }, panel: "bank" | "games" | null): boolean {
    const path = findPath(this.playerTile(), tile);
    if (!path || path.length === 0) {
      if (this.atTile(tile) && panel) {
        useGame.getState().openPanel(panel);
        sfx.click();
      } else if (!path) {
        useGame.getState().showToast("No path to that spot.", "bad");
      }
      return false;
    }
    this.path = path;
    this.pendingPanel = panel;
    const c = tileCenter(tile.x, tile.y);
    this.walkMarker = { x: c.x, y: c.y, at: performance.now() };
    return true;
  }

  startMining(mine: MineSite): void {
    const store = useGame.getState();
    const m = store.mines[mine.id];
    if (!m) return;
    const now = Date.now();
    const ph = minePhase(m, now);
    if (ph === "refilling" || ph === "waiting") {
      const ms = msUntilFull(m, now);
      const txt = ph === "refilling" ? `Mine is empty. It refills in ${fmtDuration(ms)}.` : "Mine is empty and waits for a free refill slot.";
      store.showToast(txt, "bad");
      return;
    }
    this.pendingPanel = null;
    if (store.autoMineTarget !== mine.id) store.setAutoMineTarget(mine.id);
    if (this.phase === "mining" && this.miningMineId === mine.id) return;
    if (this.atTile(mine.entrance)) {
      this.phase = "mining";
      this.miningStart = now;
      this.miningMineId = mine.id;
      this.path = [];
      return;
    }
    this.phase = "toMine";
    if (!this.pathTo(mine.entrance, null)) {
      this.stopAuto();
    }
  }

  stopAuto(): void {
    this.phase = "idle";
    this.miningMineId = null;
    if (useGame.getState().autoMineTarget !== null) useGame.getState().setAutoMineTarget(null);
  }

  cancelAuto(): void {
    this.pendingPanel = null;
    if (this.phase !== "idle") this.stopAuto();
  }

  private faceFor(dx: number, dy: number): Facing {
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
    return dy > 0 ? "down" : "up";
  }

  private moveAlongPath(dt: number): boolean {
    const store = useGame.getState();
    const p = store.player;
    if (this.path.length === 0) {
      if (p.moving) store.setPlayer(p.x, p.y, p.facing, false);
      return false;
    }
    const next = this.path[0];
    const c = tileCenter(next.x, next.y);
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const dist = Math.hypot(dx, dy);
    const step = BALANCE.mine.walkSpeed * dt;
    if (dist <= step) {
      const facing = dist > 0.01 ? this.faceFor(dx, dy) : p.facing;
      store.setPlayer(c.x, c.y, facing, this.path.length > 1);
      this.path.shift();
      if (this.path.length === 0) return true;
    } else {
      const nx = p.x + (dx / dist) * step;
      const ny = p.y + (dy / dist) * step;
      store.setPlayer(nx, ny, this.faceFor(dx, dy), true);
    }
    return false;
  }

  private moveByKeys(dt: number): void {
    const store = useGame.getState();
    const k = this.keys;
    let dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    let dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    if (dx === 0 && dy === 0) return;
    // Stop the auto loop and any click path when the player takes over.
    if (this.phase !== "idle" || this.autoOrPanel()) this.cancelAuto();
    this.path = [];
    this.walkMarker = null;
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    const step = BALANCE.mine.walkSpeed * dt;
    const p = store.player;
    const box = 7; // half-size of the feet box used for collision
    const canStand = (x: number, y: number) => {
      for (const [ox, oy] of [
        [-box, -box],
        [box, -box],
        [-box, box],
        [box, box],
      ]) {
        const t = pixelToTile(x + ox, y + oy);
        if (!walkable(t.x, t.y)) return false;
      }
      return true;
    };
    let nx = p.x;
    let ny = p.y;
    if (canStand(p.x + dx * step, p.y)) nx = p.x + dx * step;
    if (canStand(nx, p.y + dy * step)) ny = p.y + dy * step;
    const moved = nx !== p.x || ny !== p.y;
    const facing: Facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    store.setPlayer(nx, ny, facing, moved);
  }

  private autoOrPanel(): boolean {
    return this.pendingPanel !== null;
  }

  private completeMining(now: number): void {
    const store = useGame.getState();
    const id = this.miningMineId;
    if (!id) {
      this.stopAuto();
      return;
    }
    const taken = store.mineLoad(id, now);
    this.miningMineId = null;
    if (taken <= 0) {
      const m = useGame.getState().mines[id];
      store.showToast(`Mine is empty. ${minePhase(m, now) === "refilling" ? "Refill: " + fmtDuration(msUntilFull(m, now)) : "Waiting for a refill slot."}`, "info");
      this.stopAuto();
      return;
    }
    sfx.mineDone();
    const after = useGame.getState();
    const m = after.mines[id];
    if (m && m.gold > 0) {
      // No bank trip: the next load starts right away. Selling is up to the player.
      after.showToast(`Mined ${taken} gold (bag: ${after.bagGold}). Click the Bank when you want to sell.`, "good");
      this.phase = "mining";
      this.miningStart = now;
      this.miningMineId = id;
      return;
    }
    const ms = m ? msUntilFull(m, now) : 0;
    const refill = ms > 0 && isFinite(ms) ? ` It refills in ${fmtDuration(ms)}.` : " It waits for a free refill slot.";
    after.showToast(`Mined ${taken} gold (bag: ${after.bagGold}). This mine is empty.${refill} Click the Bank to sell your gold.`, "info");
    this.stopAuto();
  }

  update(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    const store = useGame.getState();
    store.tick(now);

    // Safety net: if the character ever ends up inside a solid tile or in a
    // sealed-off pocket (a bad old save, a map change), put it back on open
    // ground: the closest walkable tile that connects to town, or the town spawn.
    const p0 = store.player;
    const pt = pixelToTile(p0.x, p0.y);
    if (!walkable(pt.x, pt.y)) {
      const near = nearestWalkable(pt.x, pt.y);
      let target: { x: number; y: number } | null = null;
      if (near && findPath(near, SPAWN) !== null) target = near;
      if (!target) target = SPAWN;
      const c = tileCenter(target.x, target.y);
      this.path = [];
      this.walkMarker = null;
      store.setPlayer(c.x, c.y, p0.facing, false);
      if (this.phase === "toMine") this.phase = "idle";
    }

    if (store.activePanel) {
      // Pause the mining timer while a panel is open.
      if (this.phase === "mining") this.miningStart += dt * 1000;
      return;
    }
    if (this.phase === "mining" && !this.wasMining) {
      sfx.mineHit();
      this.wasMining = true;
    } else if (this.phase !== "mining") {
      this.wasMining = false;
    }

    const k = this.keys;
    if (k.up || k.down || k.left || k.right) {
      this.moveByKeys(dt);
    } else if (this.path.length > 0) {
      const arrived = this.moveAlongPath(dt);
      if (arrived) this.onPathComplete(now);
    } else if (this.phase === "toMine" && store.autoMineTarget && !this.pendingPanel) {
      // No path (for example after a panel closed): walk to the mine again.
      const mine = MINES.find((m) => m.id === store.autoMineTarget);
      if (mine) {
        if (this.atTile(mine.entrance)) {
          this.phase = "mining";
          this.miningStart = now;
          this.miningMineId = mine.id;
        } else {
          this.pathTo(mine.entrance, null);
        }
      }
    }

    // Doors never open on their own. A building opens only when the player
    // clicks it (see handleTileClick / pathTo).
    if (this.phase === "mining" && this.miningMineId) {
      if (now - this.miningStart >= BALANCE.mine.mineSeconds * 1000) {
        this.completeMining(now);
      }
    }
  }

  private onPathComplete(now: number): void {
    const store = useGame.getState();
    this.walkMarker = null;
    if (this.pendingPanel) {
      const panel = this.pendingPanel;
      this.pendingPanel = null;
      store.openPanel(panel);
      sfx.click();
      return;
    }
    if (this.phase === "toMine" && store.autoMineTarget) {
      const mine = MINES.find((m) => m.id === store.autoMineTarget);
      if (mine && this.atTile(mine.entrance)) {
        this.phase = "mining";
        this.miningStart = now;
        this.miningMineId = mine.id;
        return;
      }
      this.phase = "idle";
    }
  }
}

export { TILE, MAP_W, MAP_H };
