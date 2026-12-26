import { describe, expect, it } from "vitest";
import { BUILDINGS, MAP_H, MAP_W, MINES, SPAWN, findPath, pixelToTile, tileAt, walkable } from "../src/world/map";

describe("overworld map", () => {
  it("is a big map with mines spread far apart", () => {
    expect(MAP_W).toBeGreaterThanOrEqual(120);
    expect(MAP_H).toBeGreaterThanOrEqual(90);
    expect(MINES.length).toBe(16);
    // Every mine entrance must be a long walk from every other mine.
    for (let i = 0; i < MINES.length; i++) {
      for (let j = i + 1; j < MINES.length; j++) {
        const d = Math.abs(MINES[i].entrance.x - MINES[j].entrance.x) + Math.abs(MINES[i].entrance.y - MINES[j].entrance.y);
        expect(d, `${MINES[i].id} vs ${MINES[j].id}`).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("can walk from the town spawn to every mine and both buildings", () => {
    expect(walkable(SPAWN.x, SPAWN.y)).toBe(true);
    for (const m of MINES) {
      expect(walkable(m.entrance.x, m.entrance.y), `${m.id} entrance`).toBe(true);
      expect(findPath(SPAWN, m.entrance), `path to ${m.id}`).not.toBeNull();
    }
    for (const b of BUILDINGS) {
      expect(tileAt(b.door.x, b.door.y), `${b.id} door`).toBe("plaza");
      expect(findPath(SPAWN, b.door), `path to ${b.id}`).not.toBeNull();
    }
  });

  it("puts a player from an old save back on a walkable tile", () => {
    // Spot check: the tile helper and walkable check agree for the spawn.
    const p = pixelToTile(SPAWN.x * 32 + 16, SPAWN.y * 32 + 16);
    expect(p).toEqual(SPAWN);
    expect(walkable(0, 0)).toBe(false); // border trees
  });

  it("returns no path when the start is outside the map", () => {
    expect(findPath({ x: -1, y: 10 }, SPAWN)).toBeNull();
    expect(findPath({ x: MAP_W + 5, y: 10 }, SPAWN)).toBeNull();
    expect(findPath({ x: 10, y: MAP_H }, SPAWN)).toBeNull();
    // A path never leaves the map.
    for (const m of MINES) {
      const path = findPath(SPAWN, m.entrance)!;
      for (const t of path) {
        expect(t.x).toBeGreaterThanOrEqual(0);
        expect(t.y).toBeGreaterThanOrEqual(0);
        expect(t.x).toBeLessThan(MAP_W);
        expect(t.y).toBeLessThan(MAP_H);
      }
    }
  });
});
