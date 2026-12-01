/**
 * A small, dependency-free fireworks engine for one full-screen `<canvas>` on
 * a dark background (the TV finale).
 *
 * Shells rise from below the screen and slow under gravity; at the top of
 * their climb they burst into sparks that bleed speed to air drag, sag under
 * gravity, leave short glowing trails and flicker out. Three kinds of burst
 * keep the sky from repeating: a full peony, a crisp ring, and a slow willow
 * that drips down in white-gold. Physics run on real elapsed time (and
 * pause with the tab), and every size is relative to the screen, so a 4K TV
 * and a laptop see the same show.
 */

export type Fireworks = {
  /** Fire `count` shells spread over `overMs`. */
  salvo: (count: number, overMs?: number) => void;
  /** Stops the show and clears the canvas. */
  stop: () => void;
};

export type FireworksOptions = {
  colors: string[];
  /** Keep firing on its own every couple of seconds after the opening salvo. */
  ambient?: boolean;
};

type Kind = "peony" | "ring" | "willow";

type Shell = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  kind: Kind;
  trail: number[];
};

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: number;
  gravity: number;
  color: string;
  size: number;
  age: number;
  life: number;
  flicker: boolean;
  trail: number[];
};

type Flash = { x: number; y: number; age: number; color: string };

/** Shell gravity and spark gravity, in screen heights per second². */
const SHELL_GRAVITY = 0.95;
const SPARK_GRAVITY = 0.2;
/** Points kept per trail (x, y pairs). */
const SHELL_TRAIL = 10;
const SPARK_TRAIL = 6;
const MAX_SPARKS = 1600;

export function launchFireworks(canvas: HTMLCanvasElement, { colors, ambient = true }: FireworksOptions): Fireworks {
  const ctx = canvas.getContext("2d");
  if (!ctx || colors.length === 0) return { salvo: () => {}, stop: () => {} };

  let width = 0;
  let height = 0;
  let dpr = 1;
  const resize = () => {
    // TVs are big; 1.5× is plenty sharp for glowing dots and keeps the fill rate sane.
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  const shells: Shell[] = [];
  const sparks: Spark[] = [];
  const flashes: Flash[] = [];
  /** Launch times on the engine's own clock, so a hidden tab doesn't queue a backlog. */
  const queue: number[] = [];
  let clock = 0;
  let nextAmbient = ambient ? 2.2 : Infinity;

  const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

  function launch() {
    const kind: Kind = Math.random() < 0.18 ? "willow" : Math.random() < 0.3 ? "ring" : "peony";
    const apex = height * (0.1 + Math.random() * 0.32);
    const startY = height + 12;
    const vy = -Math.sqrt(2 * SHELL_GRAVITY * height * (startY - apex));
    shells.push({
      x: width * (0.1 + Math.random() * 0.8),
      y: startY,
      vx: (Math.random() - 0.5) * width * 0.06,
      vy,
      color: pick(colors),
      kind,
      trail: [],
    });
  }

  function explode(shell: Shell) {
    const scale = Math.min(width, height * 1.6);
    const count = Math.round((shell.kind === "ring" ? 64 : 110) * Math.min(1.2, Math.max(0.6, width / 1400)));
    const speed = scale * (shell.kind === "willow" ? 0.22 : 0.3) * (0.85 + Math.random() * 0.3);
    const secondary = Math.random() < 0.5 ? pick(colors) : "#ffffff";
    for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.12;
      // A peony fills its sphere (cube-root keeps it from bunching in the middle); a ring doesn't.
      const v = shell.kind === "ring" ? speed * (0.96 + Math.random() * 0.08) : speed * Math.cbrt(Math.random());
      const willow = shell.kind === "willow";
      sparks.push({
        x: shell.x,
        y: shell.y,
        vx: Math.cos(angle) * v + shell.vx * 0.3,
        vy: Math.sin(angle) * v * 0.92 + shell.vy * 0.1,
        drag: willow ? 0.32 : 0.14,
        gravity: SPARK_GRAVITY * height * (willow ? 0.6 : 1),
        color: willow ? (Math.random() < 0.7 ? "#ffe9a8" : "#ffffff") : Math.random() < 0.82 ? shell.color : secondary,
        size: (willow ? 1.6 : 2.1) * Math.max(1, height / 900),
        age: 0,
        life: willow ? 2.4 + Math.random() * 1.1 : 1.1 + Math.random() * 0.8,
        flicker: willow || Math.random() < 0.35,
        trail: [],
      });
    }
    flashes.push({ x: shell.x, y: shell.y, age: 0, color: shell.color });
  }

  function step(dt: number) {
    clock += dt;
    while (queue.length && queue[0] <= clock) {
      queue.shift();
      launch();
    }
    if (clock >= nextAmbient) {
      launch();
      if (Math.random() < 0.3) queue.push(clock + 0.25 + Math.random() * 0.4);
      nextAmbient = clock + 1.6 + Math.random() * 2.2;
    }

    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      pushTrail(s.trail, s.x, s.y, SHELL_TRAIL);
      s.vy += SHELL_GRAVITY * height * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.vy >= -height * 0.04) {
        explode(s);
        shells.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      pushTrail(p.trail, p.x, p.y, SPARK_TRAIL);
      const drag = Math.pow(p.drag, dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.age += dt;
      if (p.age >= p.life || p.y > height + 20) sparks.splice(i, 1);
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].age += dt;
      if (flashes[i].age > 0.35) flashes.splice(i, 1);
    }
  }

  function draw() {
    ctx!.setTransform(1, 0, 0, 1, 0, 0);
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Light adds up where sparks overlap, the way real bursts glow brighter at the core.
    ctx!.globalCompositeOperation = "lighter";
    ctx!.lineCap = "round";

    for (const f of flashes) {
      const t = f.age / 0.35;
      const r = height * (0.05 + 0.1 * t);
      const glow = ctx!.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      glow.addColorStop(0, withAlpha(f.color, 0.35 * (1 - t)));
      glow.addColorStop(1, withAlpha(f.color, 0));
      ctx!.fillStyle = glow;
      ctx!.fillRect(f.x - r, f.y - r, r * 2, r * 2);
    }

    for (const s of shells) {
      strokeTrail(ctx!, s.trail, s.x, s.y, "#ffe9a8", 2 * Math.max(1, height / 900), 0.9);
    }

    for (const p of sparks) {
      const remaining = 1 - p.age / p.life;
      let alpha = Math.min(1, remaining * 1.6);
      // The last moments sparkle on and off.
      if (p.flicker && remaining < 0.45 && Math.random() < 0.45) alpha *= 0.15;
      strokeTrail(ctx!, p.trail, p.x, p.y, p.color, p.size, alpha);
    }
    ctx!.globalCompositeOperation = "source-over";
  }

  let frame = 0;
  let last = performance.now();
  const tick = (now: number) => {
    // Clamp the step so a backgrounded tab doesn't teleport everything on return.
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    step(dt);
    draw();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    salvo(count, overMs = 1200) {
      for (let i = 0; i < count; i++) queue.push(clock + (overMs / 1000) * (count === 1 ? 0 : i / (count - 1)));
      queue.sort((a, b) => a - b);
      // Let the salvo breathe before the ambient show carries on.
      if (ambient) nextAmbient = Math.max(nextAmbient, clock + overMs / 1000 + 1.4);
    },
    stop() {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}

function pushTrail(trail: number[], x: number, y: number, max: number) {
  trail.push(x, y);
  if (trail.length > max * 2) trail.splice(0, 2);
}

/** A tapering line from the oldest trail point to the current position. */
function strokeTrail(
  ctx: CanvasRenderingContext2D,
  trail: number[],
  x: number,
  y: number,
  color: string,
  size: number,
  alpha: number,
) {
  if (alpha <= 0.01) return;
  ctx.strokeStyle = color;
  const points = trail.length / 2;
  let px = trail[0] ?? x;
  let py = trail[1] ?? y;
  for (let i = 1; i <= points; i++) {
    const nx = i < points ? trail[i * 2] : x;
    const ny = i < points ? trail[i * 2 + 1] : y;
    const t = i / points;
    ctx.globalAlpha = alpha * t * t;
    ctx.lineWidth = size * (0.35 + 0.65 * t);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    px = nx;
    py = ny;
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, size * 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** `#rrggbb` (what the colour tokens resolve to) with an alpha channel. */
function withAlpha(hex: string, alpha: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(255,255,255,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
