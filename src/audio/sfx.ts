import { tone } from './audio';

const r = (a: number, b: number) => a + Math.random() * (b - a);

/** Синтезированные звуки игры (в духе jsfxr/ZzFX, без файлов). */
export const sfx = {
  bump(q = 1) { tone({ f0: 190 * r(0.95, 1.05), f1: 110, dur: 0.12, vol: 0.35 }); tone({ type: 'noise', f0: 0, dur: 0.05, vol: 0.12 * q, filter: 900 }); },
  set() { tone({ f0: 320, f1: 420, dur: 0.09, vol: 0.22, type: 'triangle' }); },
  hit(power = 0.5) {
    tone({ f0: 240 + power * 120, f1: 60, dur: 0.16 + power * 0.08, vol: 0.4 + power * 0.25 });
    tone({ type: 'noise', f0: 0, dur: 0.07 + power * 0.06, vol: 0.2 + power * 0.25, filter: 1400 + power * 1800, q: 0.7 });
  },
  serve() { this.hit(0.6); },
  block() { tone({ f0: 150, f1: 70, dur: 0.14, vol: 0.5 }); tone({ type: 'square', f0: 300, f1: 120, dur: 0.08, vol: 0.12 }); },
  sand(v = 0.5) { tone({ type: 'noise', f0: 0, dur: 0.16 + v * 0.14, vol: 0.1 + v * 0.22, filter: 2600, filterEnd: 700, q: 0.5 }); },
  step() { tone({ type: 'noise', f0: 0, dur: 0.05, vol: 0.035, filter: 1800, q: 0.6 }); },
  jump() { tone({ f0: 260, f1: 520, dur: 0.14, vol: 0.12, type: 'triangle' }); },
  dive() { tone({ type: 'noise', f0: 0, dur: 0.3, vol: 0.25, filter: 1800, filterEnd: 400, q: 0.5 }); },
  whiff() { tone({ type: 'noise', f0: 0, dur: 0.12, vol: 0.1, filter: 3000, filterEnd: 900, q: 2 }); },
  net() { tone({ type: 'sawtooth', f0: 110, f1: 80, dur: 0.25, vol: 0.18, filter: 600, vib: 12, vibRate: 30 }); },
  whistle(long = false) { tone({ type: 'square', f0: 2350, dur: long ? 0.7 : 0.28, vol: 0.1, vib: 90, vibRate: 34, filter: 5000 }); },
  perfect() { [0, 1, 2].forEach((i) => tone({ type: 'triangle', f0: [880, 1175, 1568][i], dur: 0.16, vol: 0.16, delay: i * 0.045 })); },
  good() { tone({ type: 'triangle', f0: 660, dur: 0.1, vol: 0.1 }); },
  bad() { tone({ type: 'sawtooth', f0: 160, f1: 100, dur: 0.18, vol: 0.14, filter: 700 }); },
  combo(n = 2) { tone({ type: 'square', f0: 440 * Math.pow(1.06, Math.min(n, 12) * 2), dur: 0.1, vol: 0.09, filter: 3000 }); },
  comboBig() { [0, 1, 2, 3].forEach((i) => tone({ type: 'square', f0: [523, 659, 784, 1047][i], dur: 0.14, vol: 0.12, delay: i * 0.06, filter: 3500 })); },
  meterFull() { [0, 1, 2].forEach((i) => tone({ type: 'sawtooth', f0: [392, 523, 784][i], dur: 0.22, vol: 0.12, delay: i * 0.07, filter: 2400 })); },
  superCharge() { tone({ type: 'sawtooth', f0: 90, f1: 900, dur: 0.9, vol: 0.25, filter: 500, filterEnd: 5000 }); tone({ type: 'noise', f0: 0, dur: 0.9, vol: 0.12, filter: 400, filterEnd: 6000, q: 3 }); },
  superHit() { tone({ f0: 200, f1: 30, dur: 0.6, vol: 0.7 }); tone({ type: 'noise', f0: 0, dur: 0.5, vol: 0.45, filter: 5000, filterEnd: 300, q: 0.4 }); },
  counter() { [0, 1, 2, 3].forEach((i) => tone({ type: 'triangle', f0: [1568, 1245, 1568, 2093][i], dur: 0.12, vol: 0.18, delay: i * 0.05 })); },
  ice() { [0, 1, 2, 3, 4].forEach((i) => tone({ type: 'triangle', f0: r(2200, 4200), dur: 0.09, vol: 0.09, delay: i * 0.03 })); },
  splash() { tone({ type: 'noise', f0: 0, dur: 0.35, vol: 0.22, filter: 1200, filterEnd: 3500, q: 0.8 }); },
  thunder() { tone({ type: 'noise', f0: 0, dur: 0.7, vol: 0.5, filter: 3000, filterEnd: 120, q: 0.3 }); tone({ type: 'square', f0: 1800, f1: 200, dur: 0.12, vol: 0.2 }); },
  crowd(v = 0.6) { tone({ type: 'noise', f0: 0, dur: 1.3 + v, vol: 0.1 + v * 0.14, attack: 0.25, filter: 900, filterEnd: 1500, q: 0.6 }); tone({ type: 'noise', f0: 0, dur: 1 + v, vol: 0.05 + v * 0.06, attack: 0.3, filter: 2600, q: 1.2 }); },
  ooh() { tone({ type: 'noise', f0: 0, dur: 0.8, vol: 0.12, attack: 0.15, filter: 700, filterEnd: 400, q: 1.5 }); },
  quack(pitch = 1) {
    const f = 420 * pitch * r(0.9, 1.1);
    tone({ type: 'sawtooth', f0: f, f1: f * 0.7, dur: 0.14, vol: 0.2, filter: 1500, filterEnd: 700, q: 6 });
    tone({ type: 'square', f0: f * 2.02, f1: f * 1.3, dur: 0.1, vol: 0.06, filter: 2400, q: 4 });
  },
  quackQuack() { this.quack(1); setTimeout(() => this.quack(1.15), 150); },
  click() { tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.05, vol: 0.12 }); },
  back() { tone({ type: 'triangle', f0: 600, f1: 380, dur: 0.07, vol: 0.12 }); },
  coin() { tone({ type: 'square', f0: 988, dur: 0.07, vol: 0.09, filter: 4000 }); tone({ type: 'square', f0: 1319, dur: 0.22, vol: 0.09, delay: 0.07, filter: 4000 }); },
  buy() { this.coin(); tone({ type: 'triangle', f0: 1760, dur: 0.3, vol: 0.1, delay: 0.16 }); },
  deny() { tone({ type: 'square', f0: 180, dur: 0.12, vol: 0.12, filter: 900 }); tone({ type: 'square', f0: 140, dur: 0.16, vol: 0.12, delay: 0.12, filter: 900 }); },
  star() { tone({ type: 'triangle', f0: 1320, f1: 1980, dur: 0.25, vol: 0.18 }); },
  text() { tone({ type: 'square', f0: r(500, 620), dur: 0.025, vol: 0.03, filter: 2500 }); },
  powerup() { [0, 1, 2].forEach((i) => tone({ type: 'square', f0: [660, 880, 1320][i], dur: 0.09, vol: 0.1, delay: i * 0.05, filter: 3500 })); },
  crack() { tone({ type: 'noise', f0: 0, dur: 0.25, vol: 0.35, filter: 2500, q: 0.4 }); tone({ type: 'square', f0: 90, f1: 40, dur: 0.3, vol: 0.3 }); },
  shutter() { tone({ type: 'noise', f0: 0, dur: 0.04, vol: 0.2, filter: 4000, q: 1 }); tone({ type: 'noise', f0: 0, dur: 0.06, vol: 0.2, filter: 2500, q: 1, delay: 0.09 }); },
  wind() { tone({ type: 'noise', f0: 0, dur: 1.6, vol: 0.06, attack: 0.5, filter: 500, filterEnd: 900, q: 1.5 }); },
};

export function vibrate(ms: number | number[], enabled: boolean) {
  if (!enabled) return;
  try { navigator.vibrate?.(ms); } catch { /* не поддерживается */ }
}
