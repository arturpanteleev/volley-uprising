import { C } from './constants';

export interface Vec3 { x: number; y: number; z: number; }

export interface Env {
  /** Ускорение от ветра, м/с² (уже с учётом порывов). */
  windX: number;
  windY: number;
}

export interface Ball {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  held: boolean;       // в руках подающего
  alive: boolean;      // в игре (false — докатывается после очка)
  touches: number;     // касаний подряд на стороне touchSide
  touchSide: -1 | 0 | 1;
  lastPlayer: -1 | 0 | 1;
  rev: number;         // растёт при каждом изменении траектории — ИИ перепланирует
  isServe: boolean;    // после подачи никто не коснулся
  netTouched: boolean;
  fake: boolean;       // мяч-обманка («двойник»)
  superKind: string | null;
  superOwner: -1 | 0 | 1;
  superT: number;      // время жизни суперудара
  gMul: number;        // множитель гравитации (суперудары)
  finisher: boolean;
  spikePower: number;  // сила последнего удара 0..1 (для эффектов)
}

export function makeBall(): Ball {
  return {
    x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, held: true, alive: true, touches: 0, touchSide: 0, lastPlayer: -1,
    rev: 0, isServe: false, netTouched: false, fake: false, superKind: null, superOwner: -1, superT: 0, gMul: 1,
    finisher: false, spikePower: 0,
  };
}

export interface StepResult { net?: 'hit' | 'tape'; landed?: boolean; }

/** Шаг физики мяча: гравитация, ветер, сетка. Приземление сообщается, но не обрабатывается. */
export function stepBall(b: Ball, dt: number, env: Env): StepResult {
  const res: StepResult = {};
  const px = b.x, pz = b.z, py = b.y;
  b.vx += env.windX * dt;
  b.vy += env.windY * dt;
  b.vz -= C.G * b.gMul * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  // пересечение плоскости сетки
  if ((px < 0 && b.x >= 0) || (px > 0 && b.x <= 0)) {
    const k = px / (px - b.x);
    const zc = pz + (b.z - pz) * k;
    const yc = py + (b.y - py) * k;
    if (Math.abs(yc) <= C.HALF_WID + 0.35 && zc < C.NET_H + C.BALL_R * 0.6) {
      if (zc > C.NET_H - C.BALL_R * 0.5) {
        // трос: мяч теряет скорость и переваливается
        b.vx *= 0.4; b.vy *= 0.7; b.vz = Math.abs(b.vz) * 0.25 + 1.2;
        b.z = C.NET_H + C.BALL_R * 0.7;
        res.net = 'tape';
      } else {
        b.x = px < 0 ? -0.06 : 0.06;
        b.vx *= -0.22; b.vy *= 0.5; b.vz *= 0.5;
        res.net = 'hit';
      }
      b.netTouched = true;
    }
  }
  if (b.z <= C.BALL_R && b.vz < 0) { b.z = C.BALL_R; res.landed = true; }
  return res;
}

/** Время до момента, когда мяч на спуске окажется на высоте z. null — не достигнет. */
export function timeToHeight(b: Ball, z: number): number | null {
  const g = C.G * b.gMul;
  const d = b.vz * b.vz + 2 * g * (b.z - z);
  if (d < 0) return null;
  const t = (b.vz + Math.sqrt(d)) / g;
  return t >= 0 ? t : null;
}

export function predictAt(b: Ball, env: Env, t: number): Vec3 {
  return {
    x: b.x + b.vx * t + 0.5 * env.windX * t * t,
    y: b.y + b.vy * t + 0.5 * env.windY * t * t,
    z: b.z + b.vz * t - 0.5 * C.G * b.gMul * t * t,
  };
}

/** Точка и время приземления без учёта сетки. */
export function predictLanding(b: Ball, env: Env, z: number = C.BALL_R): { x: number; y: number; t: number } | null {
  const t = timeToHeight(b, z);
  if (t === null) return null;
  const p = predictAt(b, env, t);
  return { x: p.x, y: p.y, t };
}

/** Скорость, чтобы за время T прилететь из from в (tx,ty,tz). */
export function launchByTime(from: Vec3, tx: number, ty: number, tz: number, T: number): Vec3 {
  return { x: (tx - from.x) / T, y: (ty - from.y) / T, z: (tz - from.z + 0.5 * C.G * T * T) / T };
}

/** Скорость для дуги с заданной высотой апекса, приземление в (tx,ty) на высоте tz. */
export function launchByApex(from: Vec3, tx: number, ty: number, apex: number, tz: number = C.BALL_R): { v: Vec3; T: number } {
  const a = Math.max(apex, from.z + 0.15, tz + 0.15);
  const vz = Math.sqrt(2 * C.G * (a - from.z));
  const T = vz / C.G + Math.sqrt((2 * (a - tz)) / C.G);
  return { v: { x: (tx - from.x) / T, y: (ty - from.y) / T, z: vz }, T };
}

/** Высота мяча в момент пересечения сетки; null — траектория сетку не пересекает. */
export function netClearance(from: Vec3, v: Vec3): number | null {
  if (Math.abs(v.x) < 1e-6) return null;
  const t = -from.x / v.x;
  if (t <= 0) return null;
  return from.z + v.z * t - 0.5 * C.G * t * t;
}

/** Подбирает время полёта так, чтобы мяч прошёл над сеткой с запасом margin. */
export function launchOverNet(from: Vec3, tx: number, ty: number, tz: number, T: number, margin: number): { v: Vec3; T: number } {
  let t = T;
  for (let i = 0; i < 60; i++) {
    const v = launchByTime(from, tx, ty, tz, t);
    const c = netClearance(from, v);
    if (c === null || c >= C.NET_H + margin) return { v, T: t };
    t += 0.04;
  }
  return { v: launchByTime(from, tx, ty, tz, t), T: t };
}

export function inCourt(x: number, y: number): boolean {
  return Math.abs(x) <= C.HALF_LEN + 0.02 && Math.abs(y) <= C.HALF_WID + 0.02;
}
