// Small generated sound effects with WebAudio. No audio files needed.

let ctx: AudioContext | null = null;
let soundOn = true;

export function setSoundEnabled(on: boolean): void {
  soundOn = on;
}

function ac(): AudioContext | null {
  if (!soundOn) return null;
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, slideTo?: number): void {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  click(): void {
    tone(520, 0, 0.06, "square", 0.04);
  },
  mineHit(): void {
    tone(180, 0, 0.08, "triangle", 0.12, 90);
    tone(1200, 0.02, 0.05, "square", 0.03);
  },
  mineDone(): void {
    tone(660, 0, 0.09, "square", 0.05, 880);
  },
  coin(): void {
    tone(988, 0, 0.08, "square", 0.05);
    tone(1319, 0.07, 0.14, "square", 0.05);
  },
  codeGood(): void {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.16, "triangle", 0.09));
  },
  codeBad(): void {
    tone(220, 0, 0.18, "sawtooth", 0.06, 110);
  },
  reelTick(): void {
    tone(300 + Math.random() * 60, 0, 0.025, "square", 0.025);
  },
  reelStop(): void {
    tone(140, 0, 0.09, "triangle", 0.12, 70);
  },
  win(): void {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.07, 0.2, "square", 0.06));
  },
  bigWin(): void {
    [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.09, 0.3, "square", 0.07));
  },
  lose(): void {
    tone(260, 0, 0.2, "sine", 0.06, 150);
  },
  clawDrop(): void {
    tone(420, 0, 0.5, "sine", 0.04, 180);
  },
  clawGrab(): void {
    tone(190, 0, 0.1, "square", 0.06, 120);
  },
};
