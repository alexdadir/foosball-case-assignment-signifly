/**
 * A small, dependency-free confetti engine for one full-screen `<canvas>`.
 *
 * Pieces burst out fast, lose their speed to air drag, then flutter down at a
 * steady pace while tumbling (a cosine flip on one axis) and swaying — so
 * they settle like paper instead of dropping like rain. Physics run on real
 * elapsed time, so it looks the same on 60 Hz and 120 Hz screens.
 */

export type Burst = {
  /** Where the burst fires from, as fractions of the viewport (0–1). */
  x: number;
  y: number;
  /** Direction in degrees, screen-style: -90 is straight up, 90 straight down. */
  angle: number;
  /** Cone width in degrees; 360 pops in every direction. */
  spread: number;
  count: number;
  /** Launch speed in viewport heights per second. */
  power: number;
  /** Milliseconds after launch. */
  delay?: number;
};

type Shape = "square" | "rect" | "strip" | "dot";

type Piece = {
  x: number;
  y: number;
  /** Burst velocity (px/s); air drag bleeds it away. */
  vx: number;
  vy: number;
  /** Steady falling speed (px/s) the piece eases into. */
  fall: number;
  sway: number;
  swayPhase: number;
  swaySpeed: number;
  rotation: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  width: number;
  height: number;
  color: string;
  shape: Shape;
  age: number;
  life: number;
};

/** Fraction of burst speed left after one second of air drag. */
const DRAG_PER_SECOND = 0.025;
/** Seconds for a piece to reach its falling speed. */
const FALL_EASE_IN = 0.6;
const SHAPES: Shape[] = ["square", "square", "rect", "rect", "rect", "strip", "dot"];

/** Starts the show; returns a function that stops it and clears the canvas. */
export function launchConfetti(canvas: HTMLCanvasElement, bursts: Burst[], colors: string[]): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx || colors.length === 0 || bursts.length === 0) return () => {};

  let width = 0;
  let height = 0;
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  const pieces: Piece[] = [];
  let waiting = bursts.length;
  const timers = bursts.map((burst) =>
    setTimeout(() => {
      for (let i = 0; i < burst.count; i++) pieces.push(spawn(burst, width, height, colors));
      waiting -= 1;
    }, burst.delay ?? 0),
  );

  let frame = 0;
  let last = performance.now();
  const tick = (now: number) => {
    // Clamp the step so a backgrounded tab doesn't teleport everything on return.
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    step(pieces, dt, height);
    draw(ctx, pieces, width, height, dpr);
    frame = pieces.length > 0 || waiting > 0 ? requestAnimationFrame(tick) : 0;
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    window.removeEventListener("resize", resize);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}

function spawn(burst: Burst, width: number, height: number, colors: string[]): Piece {
  const angle = ((burst.angle + (Math.random() - 0.5) * burst.spread) * Math.PI) / 180;
  const speed = burst.power * height * (0.45 + Math.random() * 0.55);
  const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  // Slightly smaller pieces on phones, so a burst doesn't turn into a wall.
  const size = (6 + Math.random() * 5) * Math.min(1, Math.max(0.75, width / 900));
  const [w, h] = {
    square: [size, size],
    rect: [size * 1.2, size * 0.6],
    strip: [size * 0.35, size * 1.9],
    dot: [size * 0.8, size * 0.8],
  }[shape];

  return {
    x: burst.x * width,
    y: burst.y * height,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    fall: height * (0.14 + Math.random() * 0.12),
    sway: 8 + Math.random() * 22,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 1.5 + Math.random() * 3,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 10,
    flip: Math.random() * Math.PI * 2,
    flipSpeed: 4 + Math.random() * 8,
    width: w,
    height: h,
    color: colors[Math.floor(Math.random() * colors.length)],
    shape,
    age: 0,
    life: 3.4 + Math.random() * 1.6,
  };
}

function step(pieces: Piece[], dt: number, height: number) {
  const drag = Math.pow(DRAG_PER_SECOND, dt);
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i];
    p.age += dt;
    p.vx *= drag;
    p.vy *= drag;
    p.x += p.vx * dt;
    p.y += (p.vy + p.fall * Math.min(1, p.age / FALL_EASE_IN)) * dt;
    p.swayPhase += p.swaySpeed * dt;
    p.rotation += p.spin * dt;
    p.flip += p.flipSpeed * dt;
    if (p.age >= p.life || p.y > height + 40) pieces.splice(i, 1);
  }
}

function draw(ctx: CanvasRenderingContext2D, pieces: Piece[], width: number, height: number, dpr: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width * dpr, height * dpr);
  for (const p of pieces) {
    // Sway grows in as the burst settles, then the piece drifts side to side.
    const x = p.x + Math.sin(p.swayPhase) * p.sway * Math.min(1, p.age / FALL_EASE_IN);
    const cos = Math.cos(p.rotation);
    const sin = Math.sin(p.rotation);
    const flip = Math.cos(p.flip);
    const fadeStart = p.life * 0.7;
    const fade = p.age > fadeStart ? 1 - (p.age - fadeStart) / (p.life - fadeStart) : 1;

    // translate → rotate → squash on one axis (the tumble), in a single matrix.
    ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin * flip, dpr * cos * flip, dpr * x, dpr * p.y);
    // The edge-on side catches less light.
    ctx.globalAlpha = Math.max(0, fade) * (0.7 + 0.3 * Math.abs(flip));
    ctx.fillStyle = p.color;
    if (p.shape === "dot") {
      ctx.beginPath();
      ctx.arc(0, 0, p.width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
    }
  }
  ctx.globalAlpha = 1;
}
