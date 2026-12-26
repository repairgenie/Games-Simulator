// Static top-down overworld: terrain, buildings, mine sites, pathfinding.
// The map is a big Zelda-style field: a town in the middle, dirt roads, forests,
// a lake, rocky downs, and mines spread far apart. Regions are data so that
// monsters, weapons and other content can be placed on them later.

export const TILE = 32;
export const MAP_W = 150;
export const MAP_H = 110;

export type Tile = "grass" | "road" | "plaza" | "water" | "tree" | "rock" | "mine" | "building";
export type BuildingId = "bank" | "games";

export interface Building {
  id: BuildingId;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  door: { x: number; y: number };
}

export interface MineSite {
  id: string;
  name: string;
  x: number;
  y: number; // top-left tile of the 2x2 rock
  entrance: { x: number; y: number };
}

export type RegionKind = "forest" | "woods" | "rocky" | "meadow" | "lake";

export interface Region {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: RegionKind;
}

/** Named areas of the map. Use these to place monsters, weapons, chests and quests later. */
export const REGIONS: Region[] = [
  { id: "nw", name: "Northwood", x: 4, y: 3, w: 60, h: 38, kind: "forest" },
  { id: "ne", name: "Pine Ridge", x: 84, y: 3, w: 62, h: 30, kind: "forest" },
  { id: "w", name: "West Woods", x: 3, y: 42, w: 32, h: 62, kind: "woods" },
  { id: "e", name: "East Woods", x: 112, y: 36, w: 34, h: 70, kind: "woods" },
  { id: "s", name: "South Downs", x: 36, y: 70, w: 72, h: 38, kind: "rocky" },
  { id: "town", name: "Town Green", x: 58, y: 38, w: 40, h: 40, kind: "meadow" },
  { id: "lake", name: "Mirror Lake", x: 24, y: 74, w: 24, h: 16, kind: "lake" },
];

export function regionAt(tx: number, ty: number): Region | null {
  for (const r of REGIONS) {
    if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return r;
  }
  return null;
}

/** Town in the middle of the map. Doors are on the south side, on the plaza. */
export const BUILDINGS: Building[] = [
  { id: "bank", name: "Bank", x: 67, y: 48, w: 5, h: 5, door: { x: 69, y: 53 } },
  { id: "games", name: "Games House", x: 78, y: 48, w: 5, h: 5, door: { x: 80, y: 53 } },
];

export const SPAWN = { x: 75, y: 58 };

/** Top-left tile of each mine's 2x2 rock. Entrances sit two tiles below (tx, ty + 2). */
const MINE_TILES: [number, number][] = [
  // Inner ring, a short walk from town.
  [56, 34],
  [98, 36],
  // Far north: Northwood and Pine Ridge.
  [24, 18],
  [52, 12],
  [76, 10],
  [104, 14],
  [128, 20],
  // Far west and far east.
  [14, 46],
  [136, 50],
  // West and east woods.
  [12, 76],
  [134, 84],
  // South Downs.
  [24, 98],
  [52, 94],
  [76, 100],
  [104, 94],
  [142, 100],
];

function buildMines(): MineSite[] {
  return MINE_TILES.map(([tx, ty], i) => ({
    id: `m${i + 1}`,
    name: `Mine ${i + 1}`,
    x: tx,
    y: ty,
    entrance: { x: tx, y: ty + 2 },
  }));
}

export const MINES: MineSite[] = buildMines();

// Simple seeded RNG for decor placement, so the map looks the same every load.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTiles(): Tile[][] {
  const grid: Tile[][] = [];
  for (let y = 0; y < MAP_H; y++) grid.push(new Array<Tile>(MAP_W).fill("grass"));

  const set = (x: number, y: number, t: Tile) => {
    if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) grid[y][x] = t;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, t: Tile) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) set(x, y, t);
    }
  };

  // Main dirt roads (2 tiles wide): two east-west roads and five north-south roads.
  rect(6, 42, MAP_W - 7, 43, "road"); // north road
  rect(6, 66, MAP_W - 7, 67, "road"); // south road
  rect(74, 4, 75, MAP_H - 5, "road"); // centre road (runs through town)
  rect(20, 18, 21, MAP_H - 8, "road"); // west road
  rect(48, 8, 49, MAP_H - 8, "road"); // west-centre road
  rect(102, 8, 103, MAP_H - 8, "road"); // east-centre road
  rect(130, 22, 131, MAP_H - 6, "road"); // east road

  // Town plaza in the middle, with a green square around the buildings.
  rect(65, 45, 87, 68, "plaza");

  // Mirror Lake in the south-west.
  const lx = 36;
  const ly = 82;
  for (let y = 74; y <= 90; y++) {
    for (let x = 24; x <= 48; x++) {
      const dx = x - lx;
      const dy = y - ly;
      if ((dx * dx) / 100 + (dy * dy) / 36 <= 1) set(x, y, "water");
    }
  }

  // Buildings (footprints become solid building tiles).
  for (const b of BUILDINGS) rect(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1, "building");
  for (const b of BUILDINGS) set(b.door.x, b.door.y, "plaza");

  // Mine access paths: every entrance joins the nearest main road.
  for (const m of MINES) {
    const ex = m.entrance.x;
    const ey = m.entrance.y;
    rect(ex, ey, ex + 1, ey, "road");
    if (ey <= 56) rect(ex, ey, ex + 1, 43, "road");
    else rect(ex, ey, ex + 1, 66, "road");
  }

  // Mines.
  for (const m of MINES) rect(m.x, m.y, m.x + 1, m.y + 1, "mine");

  // Decor: trees and rocks on grass only, kept away from doors, entrances and town.
  const rng = mulberry32(20261226);
  const keepClear = (x: number, y: number) => {
    for (const b of BUILDINGS) {
      if (Math.abs(x - b.door.x) <= 2 && Math.abs(y - b.door.y) <= 4) return true;
    }
    for (const m of MINES) {
      if (Math.abs(x - m.entrance.x) <= 2 && Math.abs(y - m.entrance.y) <= 3) return true;
    }
    if (x >= 61 && x <= 91 && y >= 42 && y <= 72) return true; // town area
    if (x >= 32 && x <= 48 && y >= 72 && y <= 92) return true; // lake shore
    return false;
  };
  for (let y = 2; y < MAP_H - 2; y++) {
    for (let x = 2; x < MAP_W - 2; x++) {
      if (grid[y][x] !== "grass" || keepClear(x, y)) continue;
      const region = regionAt(x, y);
      let treeP = 0.05;
      let rockP = 0.02;
      if (region?.kind === "forest") {
        treeP = 0.16;
        rockP = 0.015;
      } else if (region?.kind === "woods") {
        treeP = 0.11;
        rockP = 0.02;
      } else if (region?.kind === "rocky") {
        treeP = 0.02;
        rockP = 0.05;
      } else if (region?.kind === "meadow") {
        treeP = 0.025;
        rockP = 0.01;
      }
      const r = rng();
      if (r < treeP) set(x, y, "tree");
      else if (r < treeP + rockP) set(x, y, "rock");
    }
  }

  // Border ring of trees so the map edge is solid.
  for (let x = 0; x < MAP_W; x++) {
    set(x, 0, "tree");
    set(x, 1, "tree");
    set(x, MAP_H - 1, "tree");
    set(x, MAP_H - 2, "tree");
  }
  for (let y = 0; y < MAP_H; y++) {
    set(0, y, "tree");
    set(1, y, "tree");
    set(MAP_W - 1, y, "tree");
    set(MAP_W - 2, y, "tree");
  }
  return grid;
}

export const TILES: Tile[][] = buildTiles();

const SOLID: Tile[] = ["water", "tree", "rock", "mine", "building"];

export function tileAt(x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return TILES[y][x];
}

export function walkable(x: number, y: number): boolean {
  const t = tileAt(x, y);
  if (t === null) return false;
  return !SOLID.includes(t);
}

export function mineAtTile(x: number, y: number): MineSite | undefined {
  return MINES.find((m) => x >= m.x && x <= m.x + 1 && y >= m.y && y <= m.y + 1);
}

export function buildingAtTile(x: number, y: number): Building | undefined {
  return BUILDINGS.find((b) => x >= b.x && x <= b.x + b.w - 1 && y >= b.y && y <= b.y + b.h - 1);
}

export function tileCenter(tx: number, ty: number): { x: number; y: number } {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

export function pixelToTile(px: number, py: number): { x: number; y: number } {
  return { x: Math.floor(px / TILE), y: Math.floor(py / TILE) };
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A* path on the 4-neighbour grid. Returns tiles from start (exclusive) to goal (inclusive), or null. */
export function findPath(start: { x: number; y: number }, goal: { x: number; y: number }): { x: number; y: number }[] | null {
  if (!walkable(goal.x, goal.y)) return null;
  if (start.x < 0 || start.y < 0 || start.x >= MAP_W || start.y >= MAP_H) return null;
  if (start.x === goal.x && start.y === goal.y) return [];
  const size = MAP_W * MAP_H;
  const gScore = new Float64Array(size).fill(Infinity);
  const fScore = new Float64Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const heap: number[] = [];

  const startKey = start.y * MAP_W + start.x;
  const goalKey = goal.y * MAP_W + goal.x;
  const heuristic = (k: number) => Math.abs((k % MAP_W) - goal.x) + Math.abs(Math.floor(k / MAP_W) - goal.y);

  const push = (k: number) => {
    heap.push(k);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fScore[heap[i]] >= fScore[heap[p]]) break;
      [heap[i], heap[p]] = [heap[p], heap[i]];
      i = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && fScore[heap[l]] < fScore[heap[m]]) m = l;
        if (r < heap.length && fScore[heap[r]] < fScore[heap[m]]) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };

  gScore[startKey] = 0;
  fScore[startKey] = heuristic(startKey);
  push(startKey);

  while (heap.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goalKey) {
      const path: { x: number; y: number }[] = [];
      let k = cur;
      while (k !== -1) {
        path.push({ x: k % MAP_W, y: Math.floor(k / MAP_W) });
        k = came[k];
      }
      path.reverse();
      path.shift(); // remove start
      return path;
    }
    const cx = cur % MAP_W;
    const cy = Math.floor(cur / MAP_W);
    const step = gScore[cur] + 1;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(nx, ny)) continue;
      const nk = ny * MAP_W + nx;
      if (closed[nk]) continue;
      if (step < gScore[nk]) {
        came[nk] = cur;
        gScore[nk] = step;
        fScore[nk] = step + heuristic(nk);
        push(nk);
      }
    }
  }
  return null;
}

/** Closest walkable tile to a point, used when the player clicks a solid tile. */
export function nearestWalkable(x: number, y: number): { x: number; y: number } | null {
  for (let r = 0; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (walkable(x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return null;
}
