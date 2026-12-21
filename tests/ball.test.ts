import { describe, it, expect } from 'vitest';
import { C } from '../src/sim/constants';
import { makeBall, stepBall, predictLanding, launchByApex, launchByTime, launchOverNet, netClearance, timeToHeight, inCourt } from '../src/sim/ball';

const env = { windX: 0, windY: 0 };
function fly(b: ReturnType<typeof makeBall>, e = env, maxT = 10) {
  let t = 0, net: string | undefined;
  while (t < maxT) { const r = stepBall(b, C.STEP, e); t += C.STEP; if (r.net) net = r.net; if (r.landed) break; }
  return { t, net };
}
function ballAt(x: number, y: number, z: number, v: { x: number; y: number; z: number }) {
  const b = makeBall(); b.held = false; b.x = x; b.y = y; b.z = z; b.vx = v.x; b.vy = v.y; b.vz = v.z; return b;
}

describe('физика мяча', () => {
  it('прогноз приземления совпадает с пошаговой симуляцией', () => {
    const b = ballAt(-4, 1, 1.2, { x: 6, y: -1, z: 7 });
    const p = predictLanding(b, env)!;
    const { t } = fly(b);
    expect(b.x).toBeCloseTo(p.x, 0);
    expect(b.y).toBeCloseTo(p.y, 0);
    expect(t).toBeCloseTo(p.t, 1);
  });

  it('launchByApex попадает в цель и достигает апекса', () => {
    const from = { x: -3, y: 0.5, z: 1.1 };
    const { v } = launchByApex(from, 3.5, -2, 4.6);
    const b = ballAt(from.x, from.y, from.z, v);
    let maxZ = 0, t = 0;
    while (t < 10) { const r = stepBall(b, C.STEP, env); t += C.STEP; maxZ = Math.max(maxZ, b.z); if (r.landed) break; }
    expect(maxZ).toBeCloseTo(4.6, 1);
    expect(b.x).toBeCloseTo(3.5, 0);
    expect(b.y).toBeCloseTo(-2, 0);
  });

  it('launchByTime прилетает за заданное время', () => {
    const from = { x: -1.2, y: 0, z: 3.3 };
    const v = launchByTime(from, 4, 1, C.BALL_R, 0.5);
    const b = ballAt(from.x, from.y, from.z, v);
    const { t } = fly(b);
    expect(t).toBeCloseTo(0.5, 1);
    expect(b.x).toBeCloseTo(4, 0);
  });

  it('launchOverNet гарантирует проход над сеткой', () => {
    const from = { x: -6.5, y: 0, z: 2.7 };
    const { v } = launchOverNet(from, 3.5, 0, C.BALL_R, 0.6, 0.2);
    expect(netClearance(from, v)!).toBeGreaterThanOrEqual(C.NET_H + 0.2);
    const b = ballAt(from.x, from.y, from.z, v);
    const { net } = fly(b);
    expect(net).toBeUndefined();
    expect(b.x).toBeGreaterThan(0);
  });

  it('низкий мяч попадает в сетку и остаётся на своей стороне', () => {
    const b = ballAt(-3, 0, 1.0, { x: 9, y: 0, z: 1 });
    const { net } = fly(b);
    expect(net).toBe('hit');
    expect(b.x).toBeLessThan(0);
    expect(b.netTouched).toBe(true);
  });

  it('ветер сносит мяч', () => {
    const a = ballAt(-3, 0, 1.1, { x: 5, y: 0, z: 7 });
    const b = ballAt(-3, 0, 1.1, { x: 5, y: 0, z: 7 });
    fly(a); fly(b, { windX: 0, windY: 2 });
    expect(b.y - a.y).toBeGreaterThan(0.8);
    const p = predictLanding(ballAt(-3, 0, 1.1, { x: 5, y: 0, z: 7 }), { windX: 0, windY: 2 })!;
    expect(p.y).toBeCloseTo(b.y, 0);
  });

  it('timeToHeight возвращает null, если мяч не поднимется до высоты', () => {
    const b = ballAt(0, 0, 1, { x: 0, y: 0, z: 2 });
    expect(timeToHeight(b, 3)).toBeNull();
    expect(timeToHeight(b, 1.1)).not.toBeNull();
  });

  it('границы площадки: линия — в поле', () => {
    expect(inCourt(C.HALF_LEN, C.HALF_WID)).toBe(true);
    expect(inCourt(C.HALF_LEN + 0.2, 0)).toBe(false);
    expect(inCourt(0, -C.HALF_WID - 0.2)).toBe(false);
  });
});
