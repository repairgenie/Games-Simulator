// Three.js claw machine scene. Fully 3D: cabinet, gantry, claw, prize pile and chute.
// The grip outcome comes from model.ts; this scene plays it out as animation.

import * as THREE from "three";
import { BALANCE, type ClawDifficulty } from "../../balance";
import { sfx } from "../../audio";
import { buildPile, clawConfig, resolveGrab, type ClawConfig, type ClawOutcome, type TierSpec } from "./model";

export type ClawPhase = "idle" | "aiming" | "drop" | "close" | "lift" | "travel" | "release" | "result";

export interface ClawResult {
  won: boolean;
  tier: TierSpec["tier"];
  value: number;
  reason: ClawOutcome["reason"];
}

export interface ClawCallbacks {
  onPhase: (phase: ClawPhase) => void;
  onAim: (secondsLeft: number) => void;
  onResult: (r: ClawResult) => void;
}

interface PrizeObj {
  spec: TierSpec;
  mesh: THREE.Mesh;
  baseY: number;
  state: "pile" | "held" | "falling" | "chute" | "gone";
  vy: number;
  chuteT: number;
  spin: number;
}

const CLAW_HOME = { x: 0, z: 0.15, y: 1.5 };
const CLAW_LOW_Y = 0.36;
const CHUTE = { x: -1.16, z: 0.58 };
const BOUNDS = { minX: -1.32, maxX: 1.3, minZ: -0.6, maxZ: 0.95 };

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

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

const TIER_COLORS: Record<TierSpec["tier"], number[]> = {
  small: [0xf97316, 0xf472b6, 0xfacc15, 0x4ade80, 0x38bdf8],
  mid: [0x22d3ee, 0xa78bfa, 0x34d399],
  big: [0xef4444, 0x3b82f6, 0x8b5cf6],
  jackpot: [0xfde047],
};

export class ClawScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raf = 0;
  private clock = new THREE.Clock();
  private container: HTMLElement;
  private cb: ClawCallbacks;
  private diff: ClawDifficulty;
  private cfg: ClawConfig;

  private clawGroup = new THREE.Group();
  private prongs: { pivot: THREE.Group; arm: THREE.Mesh }[] = [];
  private cable: THREE.Mesh;
  private bridge: THREE.Group;
  private carriage: THREE.Group;

  private claw = { x: CLAW_HOME.x, z: CLAW_HOME.z, y: CLAW_HOME.y, open: 1 };
  private moveInput = { x: 0, z: 0 };
  private dragTarget: { x: number; z: number } | null = null;

  phase: ClawPhase = "idle";
  private aimLeft = 0;
  private lastAimSent = -1;
  private animT = 0;
  private animDur = 0;
  private fromY = 0;
  private toY = 0;
  private fromPos = { x: 0, z: 0 };
  private toPos = { x: 0, z: 0 };

  private prizes: PrizeObj[] = [];
  private playCount = 0;
  private target: PrizeObj | null = null;
  private outcome: ClawOutcome | null = null;
  private held: PrizeObj | null = null;

  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);

  constructor(container: HTMLElement, difficulty: ClawDifficulty, cb: ClawCallbacks) {
    this.container = container;
    this.cb = cb;
    this.diff = difficulty;
    this.cfg = clawConfig(difficulty);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b1230);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    this.camera.position.set(0, 2.55, 4.9);
    this.camera.lookAt(0, 0.82, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = "claw-canvas";

    this.buildCabinet();
    this.bridge = this.buildGantry();
    this.carriage = new THREE.Group();
    this.scene.add(this.carriage);
    this.cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 1, 8),
      new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.8, roughness: 0.3 }),
    );
    this.scene.add(this.cable);
    this.buildClaw();
    this.respawnPile();

    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", this.onPointerDown);
    dom.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);

    this.resize();
    this.loop();
  }

  setDifficulty(d: ClawDifficulty): void {
    if (this.phase !== "idle" && this.phase !== "result") return;
    this.diff = d;
    this.cfg = clawConfig(d);
    this.respawnPile();
  }

  getDifficulty(): ClawDifficulty {
    return this.diff;
  }

  // ---------- Scene building ----------

  private buildCabinet(): void {
    const red = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.55 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.4, metalness: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0xbfe6ff,
      transparent: true,
      opacity: 0.13,
      roughness: 0.05,
      metalness: 0,
    });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2b3f66, roughness: 0.85 });

    // Base.
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.62, 2.75), red);
    base.position.set(0, -0.31, 0);
    this.scene.add(base);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.94, 0.09, 2.79), yellow);
    trim.position.set(0, 0.02, 0);
    this.scene.add(trim);
    // Front panel sign.
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 0.05), yellow);
    sign.position.set(0, -0.3, 1.4);
    this.scene.add(sign);

    // Interior floor.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.07, 0);
    this.scene.add(floor);

    // Back wall and side walls.
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.5, 0.12), dark);
    back.position.set(0, 1.3, -1.25);
    this.scene.add(back);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.5, 2.6), dark);
    sideL.position.set(-1.85, 1.3, 0);
    const sideR = sideL.clone();
    sideR.position.x = 1.85;
    this.scene.add(sideL, sideR);
    // Back wall light panel.
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x3b2a6b, emissive: 0x1e1440, emissiveIntensity: 0.6 }),
    );
    panel.position.set(0, 1.35, -1.18);
    this.scene.add(panel);

    // Glass panes (front and top).
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 2.45), glass);
    frontGlass.position.set(0, 1.33, 1.3);
    this.scene.add(frontGlass);
    const topGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 2.55), glass);
    topGlass.rotation.x = -Math.PI / 2;
    topGlass.position.set(0, 2.62, 0);
    this.scene.add(topGlass);

    // Top frame.
    const topBack = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 0.18), red);
    topBack.position.set(0, 2.62, -1.3);
    const topFront = topBack.clone();
    topFront.position.z = 1.3;
    const topL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 2.7), red);
    topL.position.set(-1.86, 2.62, 0);
    const topR = topL.clone();
    topR.position.x = 1.86;
    this.scene.add(topBack, topFront, topL, topR);
    for (const [x, z] of [
      [-1.85, 1.3],
      [1.85, 1.3],
      [-1.85, -1.25],
      [1.85, -1.25],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.14), yellow);
      post.position.set(x, 1.3, z);
      this.scene.add(post);
    }

    // Prize chute: hole on the left side of the floor.
    const hole = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.56), new THREE.MeshStandardMaterial({ color: 0x05050a }));
    hole.position.set(CHUTE.x, 0.085, CHUTE.z);
    this.scene.add(hole);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.68), yellow);
    rim.position.set(CHUTE.x, 0.06, CHUTE.z);
    this.scene.add(rim);

    // Lights.
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2.5, 5.5, 4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.7);
    fill.position.set(-3, 2.5, 1);
    this.scene.add(fill);
    const spot = new THREE.PointLight(0xffe08a, 14, 6, 1.6);
    spot.position.set(0, 2.2, 0.2);
    this.scene.add(spot);
  }

  private buildGantry(): THREE.Group {
    const metal = new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.75, roughness: 0.3 });
    const bridge = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.09, 0.11), metal);
    beam.position.set(0, 2.16, 0);
    bridge.add(beam);
    const sideA = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.32), metal);
    sideA.position.set(-1.56, 2.16, 0);
    const sideB = sideA.clone();
    sideB.position.x = 1.56;
    bridge.add(sideA, sideB);
    this.scene.add(bridge);
    // Two side rails running front to back.
    const railGeo = new THREE.BoxGeometry(0.07, 0.07, 2.45);
    for (const x of [-1.56, 1.56]) {
      const rail = new THREE.Mesh(railGeo, metal);
      rail.position.set(x, 2.25, 0);
      this.scene.add(rail);
    }
    return bridge;
  }

  private buildClaw(): void {
    const metal = new THREE.MeshStandardMaterial({ color: 0xd7dde3, metalness: 0.85, roughness: 0.25 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf5c518, metalness: 0.6, roughness: 0.35 });
    // Hub.
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.14, 16), gold);
    hub.position.y = 0.02;
    this.clawGroup.add(hub);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.16, 10), metal);
    neck.position.y = 0.16;
    this.clawGroup.add(neck);
    // 3 prongs.
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i * Math.PI * 2) / 3;
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.32, 4, 8), metal);
      arm.position.set(0.17, -0.18, 0);
      arm.rotation.z = 0.35;
      pivot.add(arm);
      // Tip.
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), gold);
      tip.position.set(0.27, -0.36, 0);
      arm.add(tip);
      tip.position.set(0.04, -0.18, 0);
      this.clawGroup.add(pivot);
      this.prongs.push({ pivot, arm });
    }
    // Carriage block on the bridge.
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.22), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 }));
    this.carriage.add(block);
    this.scene.add(this.clawGroup);
  }

  private clearPrizes(): void {
    for (const p of this.prizes) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.prizes = [];
    this.held = null;
    this.target = null;
  }

  private respawnPile(): void {
    this.clearPrizes();
    const rng = mulberry32(1234 + this.playCount * 97);
    const pile = buildPile(this.cfg);
    // 24 slots (6 x 4) in the right side of the cabinet. Shuffle slots, then assign prizes.
    const slots: { x: number; z: number }[] = [];
    for (let col = 0; col < 6; col++) {
      for (let row = 0; row < 4; row++) {
        slots.push({ x: -0.36 + col * 0.37, z: -0.58 + row * 0.48 });
      }
    }
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    // Shuffle the prize order so tiers are spread over the pile.
    for (let i = pile.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pile[i], pile[j]] = [pile[j], pile[i]];
    }
    for (let i = 0; i < pile.length && i < slots.length; i++) {
      const spec = pile[i];
      const slot = slots[i];
      const jitterX = (rng() - 0.5) * 0.07;
      const jitterZ = (rng() - 0.5) * 0.09;
      let geo: THREE.BufferGeometry;
      let baseY: number;
      if (spec.tier === "small") {
        geo = new THREE.SphereGeometry(0.105, 16, 12);
        baseY = 0.105 + 0.07;
      } else if (spec.tier === "mid") {
        geo = new THREE.CapsuleGeometry(0.095, 0.1, 6, 12);
        baseY = 0.15 + 0.07;
      } else if (spec.tier === "big") {
        geo = new THREE.DodecahedronGeometry(0.155, 0);
        baseY = 0.145 + 0.07;
      } else {
        geo = new THREE.IcosahedronGeometry(0.185, 0);
        baseY = 0.17 + 0.07;
      }
      const colors = TIER_COLORS[spec.tier];
      const color = colors[Math.floor(rng() * colors.length)];
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: spec.tier === "jackpot" ? 0.2 : 0.5,
        metalness: spec.tier === "jackpot" ? 0.8 : 0.1,
        emissive: spec.tier === "jackpot" ? 0x8a6a00 : 0x000000,
        emissiveIntensity: spec.tier === "jackpot" ? 0.7 : 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(slot.x + jitterX, baseY, slot.z + jitterZ);
      mesh.rotation.set(rng() * 0.6, rng() * Math.PI, rng() * 0.6);
      this.scene.add(mesh);
      this.prizes.push({ spec, mesh, baseY, state: "pile", vy: 0, chuteT: 0, spin: 0 });
    }
  }

  // ---------- Public controls ----------

  startPlay(): void {
    this.playCount++;
    this.respawnPile();
    this.claw = { x: CLAW_HOME.x, z: CLAW_HOME.z, y: CLAW_HOME.y, open: 1 };
    this.moveInput = { x: 0, z: 0 };
    this.dragTarget = null;
    this.aimLeft = BALANCE.claw.positionSeconds;
    this.target = null;
    this.outcome = null;
    this.held = null;
    this.setPhase("aiming");
  }

  setMove(x: number, z: number): void {
    this.moveInput = { x, z };
    if (x !== 0 || z !== 0) this.dragTarget = null;
  }

  dropNow(): void {
    if (this.phase !== "aiming") return;
    this.moveInput = { x: 0, z: 0 };
    this.beginDrop();
  }

  private setPhase(p: ClawPhase): void {
    this.phase = p;
    this.animT = 0;
    this.cb.onPhase(p);
  }

  // ---------- Pointer drag ----------

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== "aiming") return;
    this.updateDragTarget(e);
  };
  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase !== "aiming" || e.buttons === 0) return;
    this.updateDragTarget(e);
  };
  private onPointerUp = (): void => {
    // keep the last drag target so the claw can settle on it
  };
  private updateDragTarget(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.plane, hit)) {
      this.dragTarget = {
        x: Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, hit.x)),
        z: Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, hit.z)),
      };
    }
  }

  // ---------- Play logic ----------

  private nearestPrize(): { prize: PrizeObj; offset: number } | null {
    let best: PrizeObj | null = null;
    let bestD = Infinity;
    for (const p of this.prizes) {
      if (p.state !== "pile") continue;
      // Only prizes the claw can roughly reach (not the chute corner).
      if (p.mesh.position.x < -0.8) continue;
      const d = Math.hypot(p.mesh.position.x - this.claw.x, p.mesh.position.z - this.claw.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best ? { prize: best, offset: bestD } : null;
  }

  private beginDrop(): void {
    const near = this.nearestPrize();
    if (near) {
      this.target = near.prize;
      this.outcome = resolveGrab(this.cfg, near.prize.spec, near.offset, Math.random);
    } else {
      this.target = null;
      this.outcome = null;
    }
    this.fromY = this.claw.y;
    this.toY = near ? Math.max(CLAW_LOW_Y, near.prize.baseY + 0.3) : CLAW_LOW_Y;
    this.animDur = 0.5 + Math.abs(this.fromY - this.toY) * 0.35;
    sfx.clawDrop();
    this.setPhase("drop");
  }

  private releaseHeldToFloor(): void {
    const p = this.held;
    if (!p) return;
    p.state = "falling";
    p.vy = -0.2;
    // Move the prize into the scene at the claw position.
    p.mesh.position.set(this.claw.x, this.claw.y - 0.34, this.claw.z);
    this.held = null;
  }

  private finish(won: boolean): void {
    const o = this.outcome;
    this.setPhase("result");
    this.cb.onResult(
      o
        ? { won, tier: o.tier, value: o.value, reason: o.reason }
        : { won: false, tier: "small", value: 0, reason: "offset_miss" },
    );
  }

  // ---------- Frame loop ----------

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    const c = this.claw;

    // Aiming: move the claw with input or drag target.
    if (this.phase === "aiming") {
      if (this.dragTarget) {
        const dx = this.dragTarget.x - c.x;
        const dz = this.dragTarget.z - c.z;
        const dist = Math.hypot(dx, dz);
        const step = 3.2 * dt;
        if (dist <= step) {
          c.x = this.dragTarget.x;
          c.z = this.dragTarget.z;
          this.dragTarget = null;
        } else {
          c.x += (dx / dist) * step;
          c.z += (dz / dist) * step;
        }
      } else {
        c.x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, c.x + this.moveInput.x * 1.15 * dt));
        c.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, c.z + this.moveInput.z * 1.15 * dt));
      }
      this.aimLeft -= dt;
      const secs = Math.max(0, Math.ceil(this.aimLeft));
      if (secs !== this.lastAimSent) {
        this.lastAimSent = secs;
        this.cb.onAim(this.aimLeft);
      }
      if (this.aimLeft <= 0) this.beginDrop();
    } else if (this.phase === "drop") {
      this.animT += dt;
      const t = Math.min(1, this.animT / this.animDur);
      c.y = this.fromY + (this.toY - this.fromY) * easeInOut(t);
      if (t >= 1) {
        sfx.clawGrab();
        this.setPhase("close");
      }
    } else if (this.phase === "close") {
      this.animT += dt;
      c.open = Math.max(0, 1 - this.animT / 0.45);
      if (this.animT >= 0.5) {
        const o = this.outcome;
        if (o && this.target && (o.reason === "win" || o.reason === "lift_slip")) {
          // The claw has the prize.
          this.held = this.target;
          this.held.state = "held";
        } else if (o && this.target && o.reason === "grip_slip") {
          // The prize wobbles and stays in the pile.
          this.target.spin += 0.25;
        }
        this.fromY = c.y;
        this.toY = CLAW_HOME.y;
        this.animDur = 1.0;
        this.setPhase("lift");
      }
    } else if (this.phase === "lift") {
      this.animT += dt;
      const t = Math.min(1, this.animT / this.animDur);
      c.y = this.fromY + (this.toY - this.fromY) * easeInOut(t);
      const o = this.outcome;
      if (this.held && o && o.reason === "lift_slip" && o.slipCheck === 1 && t >= 0.22) {
        this.releaseHeldToFloor();
      }
      if (t >= 1) {
        if (this.held) {
          this.fromPos = { x: c.x, z: c.z };
          this.toPos = { x: CHUTE.x, z: CHUTE.z };
          this.animDur = 0.95;
          this.setPhase("travel");
        } else {
          this.fromPos = { x: c.x, z: c.z };
          this.toPos = { x: CLAW_HOME.x, z: CLAW_HOME.z };
          this.fromY = c.y;
          this.toY = CLAW_HOME.y;
          this.finish(false);
        }
      }
    } else if (this.phase === "travel") {
      this.animT += dt;
      const t = Math.min(1, this.animT / this.animDur);
      const e = easeInOut(t);
      c.x = this.fromPos.x + (this.toPos.x - this.fromPos.x) * e;
      c.z = this.fromPos.z + (this.toPos.z - this.fromPos.z) * e;
      const o = this.outcome;
      if (this.held && o && o.reason === "lift_slip" && o.slipCheck === 2 && t >= 0.42) {
        this.releaseHeldToFloor();
      }
      if (t >= 1) {
        if (this.held && o && o.reason === "lift_slip" && o.slipCheck === 3) {
          this.releaseHeldToFloor();
          c.open = 1;
          this.fromPos = { x: c.x, z: c.z };
          this.toPos = { x: CLAW_HOME.x, z: CLAW_HOME.z };
          this.fromY = c.y;
          this.toY = CLAW_HOME.y;
          this.finish(false);
        } else {
          this.setPhase("release");
        }
      }
    } else if (this.phase === "release") {
      this.animT += dt;
      c.open = Math.min(1, this.animT / 0.3);
      if (this.animT >= 0.12 && this.held) {
        const p = this.held;
        this.held = null;
        p.state = "chute";
        p.chuteT = 0;
        p.mesh.position.set(CHUTE.x, c.y - 0.3, CHUTE.z);
      }
      if (this.animT >= 0.55) {
        this.fromPos = { x: c.x, z: c.z };
        this.toPos = { x: CLAW_HOME.x, z: CLAW_HOME.z };
        this.fromY = c.y;
        this.toY = CLAW_HOME.y;
        this.animDur = 0.8;
        const won = this.outcome?.reason === "win";
        this.finish(won);
      }
    } else if (this.phase === "result") {
      // Glide back to the home position while the result is shown.
      this.animT += dt;
      const t = Math.min(1, this.animT / 0.8);
      const e = easeInOut(t);
      c.x = this.fromPos.x + (this.toPos.x - this.fromPos.x) * e;
      c.z = this.fromPos.z + (this.toPos.z - this.fromPos.z) * e;
      c.y = this.fromY + (this.toY - this.fromY) * e;
      c.open = Math.min(1, 0.2 + t);
    }

    // Prize updates: held, falling, chute.
    for (const p of this.prizes) {
      if (p.state === "held") {
        p.mesh.position.set(c.x, c.y - 0.36, c.z);
        p.mesh.rotation.y += dt * 1.2;
      } else if (p.state === "falling") {
        p.vy -= 7 * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.rotation.x += dt * 4;
        if (p.mesh.position.y <= p.baseY) {
          p.mesh.position.y = p.baseY;
          // If it fell into the chute area, it is gone.
          if (p.mesh.position.x < -0.85 && Math.abs(p.mesh.position.z - CHUTE.z) < 0.4) {
            p.state = "gone";
            p.mesh.visible = false;
          } else {
            p.mesh.position.x = Math.max(-0.6, p.mesh.position.x);
            p.state = "pile";
            p.vy = 0;
          }
        }
      } else if (p.state === "chute") {
        p.chuteT += dt;
        p.mesh.position.y -= dt * 1.8;
        p.mesh.scale.multiplyScalar(1 - dt * 2.2);
        if (p.chuteT >= 0.45) {
          p.state = "gone";
          p.mesh.visible = false;
        }
      } else if (p.state === "pile" && p.spin > 0) {
        p.mesh.rotation.z = Math.sin(p.spin * 20) * p.spin * 0.6;
        p.spin = Math.max(0, p.spin - dt);
        if (p.spin === 0) p.mesh.rotation.z = 0;
      }
    }

    // Sync claw rig visuals.
    this.clawGroup.position.set(c.x, c.y, c.z);
    this.bridge.position.z = c.z;
    this.carriage.position.set(c.x, 2.16, c.z);
    const topY = 2.08;
    const len = Math.max(0.05, topY - (c.y + 0.2));
    this.cable.scale.y = len;
    this.cable.position.set(c.x, topY - len / 2, c.z);
    for (const { arm } of this.prongs) {
      arm.position.x = 0.11 + 0.13 * c.open;
      arm.rotation.z = 0.16 + 0.42 * c.open;
    }
  }

  // ---------- Layout / cleanup ----------

  resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Move the camera back on narrow screens so the cabinet fits.
    const dist = aspect < 1.2 ? 6.4 : aspect < 1.5 ? 5.4 : 4.9;
    this.camera.position.set(0, 2.55, dist);
    this.camera.lookAt(0, 0.82, 0);
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    const dom = this.renderer.domElement;
    dom.removeEventListener("pointerdown", this.onPointerDown);
    dom.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    this.clearPrizes();
    this.renderer.dispose();
    if (dom.parentElement) dom.parentElement.removeChild(dom);
  }
}
