import Phaser from 'phaser';

export type Ctx = CanvasRenderingContext2D;

/** Создаёт canvas-текстуру (или пересоздаёт, если force). */
export function makeTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx, w: number, h: number) => void, force = false): string {
  const tm = scene.textures;
  if (tm.exists(key)) { if (!force) return key; tm.remove(key); }
  const t = tm.createCanvas(key, Math.ceil(w), Math.ceil(h))!;
  const c = t.getContext();
  draw(c, w, h);
  t.refresh();
  return key;
}

export const hex = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

export function shade(n: number, k: number): number {
  // k<0 — темнее, k>0 — светлее
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255);
}

export function mix(a: number, b: number, t: number): number {
  const f = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}

/** Гладкая замкнутая кривая через точки (Catmull–Rom → Безье). */
export function blob(c: Ctx, pts: number[], tension = 0.5) {
  const n = pts.length / 2;
  const P = (i: number) => { const k = ((i % n) + n) % n; return [pts[k * 2], pts[k * 2 + 1]]; };
  c.beginPath();
  const [x0, y0] = P(0);
  c.moveTo(x0, y0);
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t = tension / 3 * 2;
    c.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * t / 2, p1[1] + (p2[1] - p0[1]) * t / 2,
      p2[0] - (p3[0] - p1[0]) * t / 2, p2[1] - (p3[1] - p1[1]) * t / 2,
      p2[0], p2[1],
    );
  }
  c.closePath();
}

/** Открытая гладкая линия через точки. */
export function curve(c: Ctx, pts: number[]) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length - 2; i += 2) {
    const mx = (pts[i] + pts[i + 2]) / 2, my = (pts[i + 1] + pts[i + 3]) / 2;
    c.quadraticCurveTo(pts[i], pts[i + 1], mx, my);
  }
  c.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
}

/** Капсула-конечность: от (x,y0) вниз до (x,y1), радиусы r0→r1. */
export function limb(c: Ctx, x: number, y0: number, y1: number, r0: number, r1: number) {
  c.beginPath();
  c.arc(x, y0, r0, Math.PI, 0);
  c.lineTo(x + r1, y1);
  c.arc(x, y1, r1, 0, Math.PI);
  c.closePath();
}

export const OUTLINE = 'rgba(45,22,35,0.6)';

export function fillStroke(c: Ctx, fill: string | CanvasGradient, lw = 2.5, stroke: string = OUTLINE) {
  c.fillStyle = fill; c.fill();
  if (lw > 0) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.stroke(); }
}

export function ell(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

export function star(c: Ctx, x: number, y: number, r: number, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * inner : r;
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
}

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
}
