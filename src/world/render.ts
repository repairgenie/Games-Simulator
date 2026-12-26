// Canvas 2D renderer for the top-down world.

import { BALANCE } from "../balance";
import { fmtDuration, useGame } from "../state/store";
import { minePhase, msUntilFull, type MineState } from "../systems/mines";
import { BUILDINGS, MAP_H, MAP_W, MINES, TILE, TILES, tileCenter } from "./map";
import type { GameEngine } from "./engine";

const WORLD_W = MAP_W * TILE;
const WORLD_H = MAP_H * TILE;

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, text: string, bg: string, fg: string, border?: string): void {
  ctx.font = "bold 11px ui-monospace, Menlo, Consolas, monospace";
  const w = Math.max(46, ctx.measureText(text).width + 14);
  const h = 18;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 6);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 0.5);
}

function drawMine(ctx: CanvasRenderingContext2D, mineX: number, mineY: number, m: MineState, now: number, active: boolean): void {
  const x = mineX * TILE;
  const y = mineY * TILE;
  // Big rock block (2x2 tiles).
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 60, 30, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(x, y, x, y + 64);
  grad.addColorStop(0, "#8a6b4f");
  grad.addColorStop(1, "#5d4531");
  ctx.fillStyle = grad;
  roundRect(ctx, x + 2, y + 4, 60, 58, 14);
  ctx.fill();
  ctx.strokeStyle = "#3e2d20";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Rock facets.
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 14);
  ctx.lineTo(x + 24, y + 22);
  ctx.lineTo(x + 20, y + 36);
  ctx.moveTo(x + 44, y + 10);
  ctx.lineTo(x + 50, y + 26);
  ctx.stroke();

  // Mine opening.
  ctx.fillStyle = "#231a12";
  ctx.beginPath();
  ctx.moveTo(x + 18, y + 60);
  ctx.lineTo(x + 18, y + 40);
  ctx.quadraticCurveTo(x + 32, y + 22, x + 46, y + 40);
  ctx.lineTo(x + 46, y + 60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#7a5a3a";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Gold nuggets inside the opening (fewer when the mine runs low).
  const phase = minePhase(m, now);
  if (m.gold > 0) {
    const ratio = m.gold / BALANCE.mine.capacity;
    const n = Math.max(1, Math.round(ratio * 5));
    for (let i = 0; i < n; i++) {
      const gx = x + 24 + ((i * 7) % 15);
      const gy = y + 50 + ((i * 5) % 9);
      ctx.fillStyle = i % 2 ? "#ffd23f" : "#f4b400";
      ctx.beginPath();
      ctx.arc(gx, gy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (phase === "refilling") {
    // Filling progress bar inside the opening.
    const frac = 1 - msUntilFull(m, now) / (BALANCE.mine.refillSeconds * 1000);
    ctx.fillStyle = "#3a2c1d";
    ctx.fillRect(x + 24, y + 50, 16, 5);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(x + 24, y + 50, 16 * frac, 5);
  }

  // Entrance step.
  ctx.fillStyle = "#7c6a52";
  roundRect(ctx, x + 16, y + 60, 32, 7, 3);
  ctx.fill();

  // Badge above the rock.
  const cx = x + 32;
  const cy = y - 6;
  if (phase === "refilling") {
    drawBadge(ctx, cx, cy, "⏳ " + fmtDuration(msUntilFull(m, now)), "#17365c", "#dbeafe", active ? "#ffd23f" : "#3b82f6");
  } else if (phase === "waiting") {
    drawBadge(ctx, cx, cy, "WAITING", "#374151", "#e5e7eb", "#6b7280");
  } else if (phase === "full") {
    drawBadge(ctx, cx, cy, "★ " + m.gold.toLocaleString("en-US"), "#3b2a0a", "#ffd23f", "#b8860b");
  } else {
    drawBadge(ctx, cx, cy, m.gold.toLocaleString("en-US"), "#4a3410", "#ffd23f", "#b8860b");
  }
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 10, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6b4a2b";
  ctx.fillRect(cx - 3, cy - 2, 6, 14);
  const shade = h > 0.5 ? 0 : 14;
  ctx.fillStyle = `rgb(${34 + shade}, ${96 + shade}, ${44 + shade})`;
  ctx.beginPath();
  ctx.arc(cx, cy - 12, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgb(${52 + shade}, ${128 + shade}, ${58 + shade})`;
  ctx.beginPath();
  ctx.arc(cx - 7, cy - 6, 9, 0, Math.PI * 2);
  ctx.arc(cx + 7, cy - 6, 9, 0, Math.PI * 2);
  ctx.arc(cx, cy - 18, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.10)";
  ctx.beginPath();
  ctx.arc(cx - 4, cy - 20, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 9, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = h > 0.5 ? "#8b8f96" : "#7d8188";
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 8);
  ctx.lineTo(cx - 8, cy - 6);
  ctx.lineTo(cx + 2, cy - 11);
  ctx.lineTo(cx + 11, cy - 2);
  ctx.lineTo(cx + 9, cy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy - 5);
  ctx.lineTo(cx + 1, cy - 9);
  ctx.lineTo(cx + 5, cy - 4);
  ctx.closePath();
  ctx.fill();
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: (typeof BUILDINGS)[number]): void {
  const x = b.x * TILE;
  const y = b.y * TILE;
  const w = b.w * TILE;
  const h = b.h * TILE;
  const isBank = b.id === "bank";
  const doorCx = b.door.x * TILE + TILE / 2;
  const doorTop = (b.door.y - 1) * TILE + TILE; // bottom edge of the building wall

  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  roundRect(ctx, x + 6, y + h - 8, w, 14, 8);
  ctx.fill();

  // Wall.
  ctx.fillStyle = isBank ? "#e8e2d2" : "#efe6dc";
  ctx.fillRect(x + 4, y + h * 0.42, w - 8, h * 0.58);
  ctx.strokeStyle = isBank ? "#8b8371" : "#95857a";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 4, y + h * 0.42, w - 8, h * 0.58);

  // Roof.
  const roofTop = y + 8;
  const roofBottom = y + h * 0.46;
  ctx.fillStyle = isBank ? "#1f4e79" : "#5b2a86";
  ctx.beginPath();
  ctx.moveTo(x + 2, roofBottom);
  ctx.lineTo(x + w * 0.18, roofTop);
  ctx.lineTo(x + w * 0.82, roofTop);
  ctx.lineTo(x + w - 2, roofBottom);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isBank ? "#12304d" : "#3a1759";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Roof tiles.
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const yy = roofTop + ((roofBottom - roofTop) * i) / 4;
    const inset = (w * 0.32 * (4 - i)) / 4 + 6;
    ctx.beginPath();
    ctx.moveTo(x + 4 + inset, yy);
    ctx.lineTo(x + w - 4 - inset, yy);
    ctx.stroke();
  }
  // Sign on the roof.
  const signW = isBank ? 92 : 122;
  roundRect(ctx, x + w / 2 - signW / 2, roofTop + (roofBottom - roofTop) * 0.36, signW, 24, 6);
  ctx.fillStyle = isBank ? "#ffd23f" : "#2a103f";
  ctx.fill();
  ctx.strokeStyle = isBank ? "#8a6a10" : "#ffd23f";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isBank ? "#3b2a0a" : "#ffd23f";
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isBank ? "BANK" : "GAMES HOUSE", x + w / 2, roofTop + (roofBottom - roofTop) * 0.36 + 13);

  // Windows.
  for (const dx of [-w * 0.32, w * 0.32]) {
    roundRect(ctx, x + w / 2 + dx - 11, y + h * 0.56, 22, 22, 3);
    ctx.fillStyle = "#9fd3f0";
    ctx.fill();
    ctx.strokeStyle = "#5d4a3a";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w / 2 + dx, y + h * 0.56);
    ctx.lineTo(x + w / 2 + dx, y + h * 0.56 + 22);
    ctx.stroke();
  }

  // Door (on the bottom wall, lined up with the door tile).
  const dw = 26;
  const dh = 30;
  roundRect(ctx, doorCx - dw / 2, doorTop - dh + 4, dw, dh, 4);
  ctx.fillStyle = isBank ? "#5a3a1d" : "#3d2a55";
  ctx.fill();
  ctx.strokeStyle = "#2a1a0d";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath();
  ctx.arc(doorCx + 7, doorTop - dh / 2 + 2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Door mat.
  ctx.fillStyle = isBank ? "#c99a2e" : "#b983e0";
  roundRect(ctx, doorCx - 14, doorTop + 5, 28, 7, 3);
  ctx.fill();
}

function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, facing: string, moving: boolean, bag: number, time: number): void {
  const walk = moving ? Math.sin(time / 90) : 0;
  const bob = moving ? Math.abs(Math.sin(time / 90)) * 1.5 : 0;

  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 12, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sack on the back when carrying gold.
  if (bag > 0) {
    const side = facing === "left" ? 1 : facing === "right" ? -1 : 0;
    ctx.save();
    ctx.translate(x + side * 12, y - 18 - bob);
    ctx.fillStyle = "#c9a25c";
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7a5a2b";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.arc(0, 1, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y - bob);

  // Legs.
  ctx.fillStyle = "#3b3a55";
  ctx.fillRect(-8, -12 + Math.max(0, walk) * 2, 6, 12 - Math.max(0, walk) * 2);
  ctx.fillRect(2, -12 + Math.max(0, -walk) * 2, 6, 12 - Math.max(0, -walk) * 2);
  // Boots.
  ctx.fillStyle = "#2a1c12";
  ctx.fillRect(-8, -3 + Math.max(0, walk) * 2, 6, 3);
  ctx.fillRect(2, -3 + Math.max(0, -walk) * 2, 6, 3);

  // Body (tunic).
  const bodyGrad = ctx.createLinearGradient(-10, -30, 10, -10);
  bodyGrad.addColorStop(0, "#2f8f5b");
  bodyGrad.addColorStop(1, "#1f6b43");
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, -10, -30, 20, 20, 5);
  ctx.fill();
  // Belt.
  ctx.fillStyle = "#5a3a1d";
  ctx.fillRect(-10, -16, 20, 3.5);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(-2.5, -16.5, 5, 4.5);
  // Arms.
  ctx.fillStyle = "#2a7f50";
  ctx.fillRect(-13, -28 + (facing === "left" ? walk * 2 : 0), 4, 12);
  ctx.fillRect(9, -28 - (facing === "right" ? walk * 2 : 0), 4, 12);

  // Head.
  ctx.fillStyle = "#f2c9a0";
  ctx.beginPath();
  ctx.arc(0, -37, 8.5, 0, Math.PI * 2);
  ctx.fill();
  // Hat.
  ctx.fillStyle = "#8a5a2b";
  ctx.beginPath();
  ctx.arc(0, -40, 9.5, Math.PI, 0);
  ctx.fill();
  roundRect(ctx, -13, -42, 26, 4.5, 2.5);
  ctx.fill();
  ctx.fillStyle = "#6b431e";
  ctx.fillRect(-9.5, -41, 19, 3);

  // Face details.
  if (facing === "down") {
    ctx.fillStyle = "#2a1c12";
    ctx.beginPath();
    ctx.arc(-3.2, -35.5, 1.4, 0, Math.PI * 2);
    ctx.arc(3.2, -35.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (facing === "left") {
    ctx.fillStyle = "#2a1c12";
    ctx.beginPath();
    ctx.arc(-4.5, -35.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (facing === "right") {
    ctx.fillStyle = "#2a1c12";
    ctx.beginPath();
    ctx.arc(4.5, -35.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTerrain(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, time: number): void {
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = TILES[ty][tx];
      const px = tx * TILE;
      const py = ty * TILE;
      const h = hash(tx, ty);
      if (t === "water") {
        ctx.fillStyle = "#2c7fb2";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        const off = Math.sin(time / 700 + tx * 0.8 + ty * 0.5) * 5;
        ctx.fillRect(px + 4 + off, py + 9 + (ty % 2) * 8, 14, 2);
        ctx.fillRect(px + 12 - off, py + 22, 10, 2);
      } else if (t === "road") {
        ctx.fillStyle = h > 0.5 ? "#c9a36a" : "#c49c63";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "rgba(0,0,0,0.07)";
        if (h > 0.72) ctx.fillRect(px + 6 + ((tx * 7) % 14), py + 8 + ((ty * 5) % 14), 4, 3);
        if (h < 0.2) ctx.fillRect(px + 18, py + 20, 3, 3);
      } else if (t === "plaza") {
        ctx.fillStyle = h > 0.5 ? "#bbb5a8" : "#b5afa2";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = "rgba(0,0,0,0.10)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE, TILE);
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.fillRect(px + 3, py + 3, TILE - 6, 2);
      } else {
        // Grass under trees, rocks, mines and buildings too.
        const shades = ["#4a8a44", "#4f9048", "#458540", "#52934b"];
        ctx.fillStyle = shades[Math.floor(h * shades.length)];
        ctx.fillRect(px, py, TILE, TILE);
        if (h > 0.82) {
          ctx.strokeStyle = "rgba(30,80,30,0.55)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px + 9, py + 22);
          ctx.lineTo(px + 10, py + 16);
          ctx.moveTo(px + 14, py + 23);
          ctx.lineTo(px + 14, py + 17);
          ctx.stroke();
        } else if (h < 0.08) {
          ctx.fillStyle = "rgba(255,255,255,0.10)";
          ctx.beginPath();
          ctx.arc(px + 20, py + 12, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

export function renderWorld(ctx: CanvasRenderingContext2D, vw: number, vh: number, engine: GameEngine, nowMs: number): void {
  const store = useGame.getState();
  const { player, mines } = store;

  // Camera centered on the player, clamped to the world.
  const camX = Math.max(0, Math.min(WORLD_W - vw, player.x - vw / 2));
  const camY = Math.max(0, Math.min(WORLD_H - vh, player.y - vh / 2));
  engine.camera = { x: vw >= WORLD_W ? (WORLD_W - vw) / 2 : camX, y: vh >= WORLD_H ? (WORLD_H - vh) / 2 : camY, vw, vh };

  ctx.fillStyle = "#2c5d2a";
  ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(-engine.camera.x, -engine.camera.y);

  const x0 = Math.max(0, Math.floor(engine.camera.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(engine.camera.y / TILE) - 1);
  const x1 = Math.min(MAP_W - 1, Math.ceil((engine.camera.x + vw) / TILE) + 1);
  const y1 = Math.min(MAP_H - 1, Math.ceil((engine.camera.y + vh) / TILE) + 1);

  drawTerrain(ctx, x0, y0, x1, y1, nowMs);

  // Objects in row order so lower objects overlap higher ones.
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = TILES[ty][tx];
      if (t === "tree") drawTree(ctx, tx * TILE, ty * TILE, hash(tx, ty));
      else if (t === "rock") drawRock(ctx, tx * TILE, ty * TILE, hash(tx, ty));
    }
  }

  // Buildings.
  for (const b of BUILDINGS) drawBuilding(ctx, b);

  // Mines and their badges.
  const now = Date.now();
  for (const mine of MINES) {
    if (mine.x + 2 < x0 || mine.x > x1 || mine.y + 2 < y0 || mine.y > y1) continue;
    const m = mines[mine.id];
    if (!m) continue;
    drawMine(ctx, mine.x, mine.y, m, now, store.autoMineTarget === mine.id);
  }

  // Click marker.
  if (engine.walkMarker) {
    const age = (nowMs - engine.walkMarker.at) / 1000;
    const pulse = (Math.sin(age * 6) + 1) / 2;
    ctx.strokeStyle = `rgba(255, 230, 120, ${0.85 - pulse * 0.4})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(engine.walkMarker.x, engine.walkMarker.y, 9 + pulse * 6, 5 + pulse * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Target arrow over the current auto-mine.
  const target = store.autoMineTarget ? MINES.find((m) => m.id === store.autoMineTarget) : null;
  if (target) {
    const bob = Math.sin(nowMs / 220) * 4;
    const cx = (target.x + 1) * TILE;
    const cy = target.y * TILE - 28 + bob;
    ctx.fillStyle = "#ffd23f";
    ctx.strokeStyle = "#5a3a00";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 9);
    ctx.lineTo(cx + 9, cy - 9);
    ctx.lineTo(cx, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Mining progress bar.
  if (engine.phase === "mining" && engine.miningMineId) {
    const mine = MINES.find((m) => m.id === engine.miningMineId);
    if (mine) {
      const total = BALANCE.mine.mineSeconds * 1000;
      const frac = Math.max(0, Math.min(1, 1 - (now - engine.miningStart) / total));
      const cx = (mine.x + 1) * TILE;
      const cy = mine.y * TILE + 76;
      roundRect(ctx, cx - 32, cy - 8, 64, 16, 6);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fill();
      roundRect(ctx, cx - 29, cy - 5, 58 * frac, 10, 4);
      ctx.fillStyle = "#f4b400";
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const left = Math.max(0, (engine.miningStart + total - now) / 1000);
      ctx.fillText(`Mining ${left.toFixed(1)}s`, cx, cy + 0.5);
    }
  }

  // Player.
  drawPlayer(ctx, player.x, player.y, player.facing, player.moving, store.bagGold, nowMs);

  // Soft light vignette.
  ctx.restore();
  const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, vw, vh);
}

/** Convert a screen point to world pixels using the engine's camera. */
export function screenToWorld(engine: GameEngine, sx: number, sy: number): { x: number; y: number } {
  return { x: sx + engine.camera.x, y: sy + engine.camera.y };
}

export { tileCenter };
