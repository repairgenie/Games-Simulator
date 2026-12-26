import { useEffect, useRef } from "react";
import { useGame } from "../state/store";
import { GameEngine } from "./engine";
import { renderWorld, screenToWorld } from "./render";

export function WorldView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) engineRef.current = new GameEngine();
  const engine = engineRef.current;
  if (import.meta.env.DEV && typeof window !== "undefined") {
    (window as unknown as { __engine?: GameEngine }).__engine = engine;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let vw = 0;
    let vh = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      vw = Math.max(1, Math.floor(rect.width));
      vh = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
    };
    resize();
    window.addEventListener("resize", resize);

    const loop = (t: number) => {
      // Game logic uses epoch ms (same clock as the save and mine timers);
      // animations use the rAF timestamp.
      engine.update(Date.now());
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderWorld(ctx, vw, vh, engine, t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent, down: boolean) => {
      const k = e.key.toLowerCase();
      const map: Record<string, keyof typeof engine.keys> = {
        arrowup: "up",
        w: "up",
        arrowdown: "down",
        s: "down",
        arrowleft: "left",
        a: "left",
        arrowright: "right",
        d: "right",
      };
      const key = map[k];
      if (!key) return;
      if (down) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
        if (useGame.getState().activePanel) return;
        if (k.startsWith("arrow")) e.preventDefault();
      }
      // Key releases must always be handled, even while a panel is open or an
      // input has focus. A dropped keyup leaves the character walking by itself.
      engine.keys[key] = down;
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    const blur = () => {
      engine.keys = { up: false, down: false, left: false, right: false };
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);

    // Opening a panel drops every held direction key, so the character does not
    // run away when the panel closes.
    const unsub = useGame.subscribe((s, prev) => {
      if (s.activePanel && !prev.activePanel) blur();
    });

    return () => {
      cancelAnimationFrame(raf);
      unsub();
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
    };
  }, [engine]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (useGame.getState().activePanel) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(engine, sx, sy);
    engine.handleTileClick(w.x, w.y);
  };

  return <canvas ref={canvasRef} className="world-canvas" onPointerDown={handlePointer} />;
}
