import { C, clamp } from './constants';
import { RNG } from './rng';
import { predictAt, predictLanding, timeToHeight, inCourt, type Ball } from './ball';
import { emptyInput, type InputState, type MatchSim, type PlayerState } from './match';

/** Профиль ИИ. Он не читерит: видит то же, что игрок, и жмёт те же кнопки. */
export interface AIProfile {
  reaction: number;     // задержка реакции на новую траекторию, с
  posErr: number;       // ошибка выхода под мяч, м (сигма)
  timingErr: number;    // ошибка тайминга, с (сигма)
  aggression: number;   // 0..1 — сила и глубина атак
  trick: number;        // 0..1 — скидки и атаки со второго касания
  block: number;        // 0..1 — как часто ставит блок
  dive: number;         // 0..1 — готовность нырять
  serve: number;        // 0..1 — качество подачи
  superIQ: number;      // 0..1 — использование супера и чтение обманок
  letOut: number;       // 0..1 — умение пропускать ауты
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export const AI_BASE: Record<Difficulty, AIProfile> = {
  easy: { reaction: 0.34, posErr: 0.5, timingErr: 0.1, aggression: 0.3, trick: 0.1, block: 0.1, dive: 0.25, serve: 0.3, superIQ: 0.3, letOut: 0.2 },
  normal: { reaction: 0.22, posErr: 0.3, timingErr: 0.065, aggression: 0.55, trick: 0.25, block: 0.3, dive: 0.5, serve: 0.55, superIQ: 0.6, letOut: 0.5 },
  hard: { reaction: 0.13, posErr: 0.16, timingErr: 0.035, aggression: 0.8, trick: 0.4, block: 0.5, dive: 0.75, serve: 0.8, superIQ: 0.9, letOut: 0.8 },
};

interface Plan {
  rev: number; ball: Ball;
  kind: 'pass' | 'spike' | 'shot' | 'leave';
  tx: number; ty: number;
  pressAt: number; jumpAt: number; chargeAt: number;
  aimX: number; aimY: number;
  dive: boolean; diveAt: number;
  useSuper: boolean;
}

export class AIController {
  private rng: RNG;
  private plan: Plan | null = null;
  private seenRev = -1; private seenBall: Ball | null = null;
  private reactAt = 0;
  private serveAt = -1; private servePower = 0.8; private serveAim = { x: 0, y: 0 };
  private blockRev = -1; private blockGo = false; private blockJumped = false;
  private wander = 0;
  /** Доп. ошибка восприятия (туман, слепящий песок) — добавляется сценой/уровнем. */
  perceptionErr = 0;

  constructor(public profile: AIProfile, seed = 7) { this.rng = new RNG(seed); }

  update(sim: MatchSim, me: PlayerState): InputState {
    const inp = emptyInput();
    if (sim.phase === 'serve') {
      if (sim.server === me.id) return this.serve(sim, me, inp);
      this.plan = null; this.seenRev = -1; this.blockRev = -1;
      return this.moveTo(me, inp, me.side * 3.4, 0);
    }
    if (sim.phase !== 'rally') { this.plan = null; this.serveAt = -1; return inp; }
    this.serveAt = -1;

    const pr = this.profile;
    // какой мяч считаем настоящим: умный ИИ не ведётся на обманку
    const b = sim.targetBall(me, this.rng.next() > pr.superIQ * 0.98 ? true : false) ?? sim.targetBall(me, true);
    if (!b) return this.defend(sim, me, inp);

    if (b !== this.seenBall || b.rev !== this.seenRev) {
      this.seenBall = b; this.seenRev = b.rev;
      const fog = sim.fogT[me.id] > 0 ? 0.18 : 0;
      this.reactAt = sim.time + pr.reaction * this.rng.range(0.7, 1.3) + fog;
      this.plan = null;
    }
    if (sim.time < this.reactAt) {
      // ещё «не увидел» — продолжает движение к базе
      return this.moveTo(me, inp, me.side * 3.4, me.y);
    }
    if (!this.plan) this.plan = this.makePlan(sim, me, b);
    const pl = this.plan;
    if (pl.kind === 'leave') return this.moveTo(me, inp, me.x, me.y);

    this.moveTo(me, inp, pl.tx, pl.ty);
    const t = sim.time;
    if (pl.dive) {
      if (t >= pl.diveAt && me.action !== 'dive' && me.action !== 'down') inp.dive = pulse(t - pl.diveAt, 0.5);
      return inp;
    }
    if (pl.kind === 'pass') {
      if (t >= pl.pressAt) inp.pass = pulse(t - pl.pressAt, 0.26);
    } else {
      if (pl.kind === 'spike' && t >= pl.jumpAt && t < pl.jumpAt + 0.1) inp.jump = true;
      inp.hit = t >= pl.chargeAt && t < pl.pressAt;
      if (pl.useSuper && t >= pl.pressAt - 0.04) inp.super = pulse(t - pl.pressAt + 0.04, 0.3);
      // страховка: удар не получился — пробуем хотя бы пас
      if (t > pl.pressAt + 0.16) inp.pass = pulse(t - pl.pressAt - 0.16, 0.26);
      inp.aimX = pl.aimX; inp.aimY = pl.aimY;
    }
    if (pl.kind === 'pass') { inp.aimX = pl.aimX; inp.aimY = pl.aimY; }
    return inp;
  }

  private moveTo(me: PlayerState, inp: InputState, tx: number, ty: number): InputState {
    const dx = tx - me.x, dy = ty - me.y, d = Math.hypot(dx, dy);
    if (d > 0.06) {
      const k = Math.min(1, d / 0.35);
      inp.mx = (dx / d) * k; inp.my = (dy / d) * k;
    }
    return inp;
  }

  private defend(sim: MatchSim, me: PlayerState, inp: InputState): InputState {
    const pr = this.profile;
    const opp = sim.opp(me);
    const b = sim.ball;
    let bx = me.side * 3.5, by = clamp(b.y * 0.35, -1.5, 1.5);
    // решение о блоке — один раз на траекторию, когда сопернице подняли мяч у сетки
    if (b.alive && b.touchSide === opp.side && b.touches === 2) {
      if (this.blockRev !== b.rev) {
        this.blockRev = b.rev; this.blockJumped = false;
        const land = predictLanding(b, sim.env);
        this.blockGo = !!land && Math.abs(land.x) < 2.6 && this.rng.chance(pr.block) && me.stamina > 30;
      }
      if (this.blockGo) {
        bx = me.side * 0.75; by = clamp(b.y + b.vy * 0.4, -2.6, 2.6);
        if (!this.blockJumped && opp.z > 0.45 && Math.abs(me.x) < 1.3 && Math.hypot(b.x - opp.x, b.y - opp.y) < 1.8) {
          inp.jump = true; this.blockJumped = true;
        }
      }
    }
    return this.moveTo(me, inp, bx, by);
  }

  private makePlan(sim: MatchSim, me: PlayerState, b: Ball): Plan {
    const pr = this.profile, env = sim.env, t0 = sim.time;
    const perc = this.perceptionErr + (sim.fogT[me.id] > 0 ? 0.5 : 0);
    const pe = pr.posErr + perc;
    const plan: Plan = {
      rev: b.rev, ball: b, kind: 'pass', tx: me.x, ty: me.y, pressAt: 1e9, jumpAt: 1e9, chargeAt: 1e9,
      aimX: 0, aimY: 0, dive: false, diveAt: 1e9, useSuper: false,
    };
    const opp = sim.opp(me);
    const touches = b.touchSide === me.side ? b.touches : 0;
    const land = predictLanding(b, env);
    // чужой мяч явно летит в аут — пропускаем
    if (touches === 0 && land && !inCourt(land.x, land.y) && land.x * me.side > 0) {
      const margin = Math.max(Math.abs(land.x) - C.HALF_LEN, Math.abs(land.y) - C.HALF_WID);
      if (margin > 0.35 && this.rng.chance(pr.letOut)) { plan.kind = 'leave'; return plan; }
    }
    const speed = C.PLAYER_SPEED * me.stats.speed * 0.92;
    const n = touches + 1;
    // выбор цели атаки: подальше от соперницы
    const farY = opp.y > 0.3 ? -1 : opp.y < -0.3 ? 1 : this.rng.chance(0.5) ? 1 : -1;
    const aimLat = farY * this.rng.range(0.45, 1) * (this.rng.chance(0.8) ? 1 : -1);
    const deep = this.rng.range(-0.4, 0.3 + pr.aggression * 0.6);
    const windComp = pr.serve * 0.5;
    plan.aimY = clamp(aimLat - env.windY * windComp * 0.25, -1, 1);
    plan.aimX = clamp(deep, -1, 1) * -me.side - env.windX * windComp * 0.2;

    let wantAttack = n >= 3;
    if (n === 2 && this.rng.chance(pr.trick * 0.4)) wantAttack = true;
    if (n === 1 && !b.isServe && b.vz < 0 && Math.abs(b.vx) < 4 && this.rng.chance(pr.trick * 0.25)) wantAttack = true;
    const superReady = me.meter >= 100;

    if (wantAttack) {
      const apexJump = (C.JUMP_V * me.stats.jump) ** 2 / (2 * C.G);
      const tUp = (C.JUMP_V * me.stats.jump) / C.G;
      const zc = apexJump + C.HAND_Z - 0.05;
      const tc = timeToHeight(b, zc);
      if (tc !== null && b.z + (b.vz > 0 ? (b.vz * b.vz) / (2 * C.G) : 0) > zc + 0.1) {
        const p = predictAt(b, env, tc);
        const sx = clamp((p.x + me.side * 0.3) * me.side, 0.45, C.HALF_LEN + 2) * me.side;
        const sy = p.y;
        const dist = Math.hypot(sx - me.x, sy - me.y);
        if (p.x * me.side > 0.15 && dist / speed < tc - tUp - 0.03 && me.stamina > 8) {
          plan.kind = 'spike';
          plan.tx = sx + this.rng.gauss(pe * 0.6); plan.ty = sy + this.rng.gauss(pe * 0.6);
          plan.jumpAt = t0 + tc - tUp + this.rng.gauss(pr.timingErr * 0.5);
          plan.pressAt = t0 + tc + this.rng.gauss(pr.timingErr);
          let power = clamp(0.35 + pr.aggression * 0.6 + this.rng.gauss(0.12), 0.2, 1);
          // скидка за блок / в пустую зону
          if (this.rng.chance(pr.trick * 0.3)) { power = 0.05; plan.aimX = 1 * me.side; }
          plan.chargeAt = plan.pressAt - power * C.CHARGE_TIME;
          plan.useSuper = superReady && this.rng.chance(0.5 + pr.superIQ * 0.5);
          return plan;
        }
      }
      plan.kind = 'shot';
    }

    // приём/пас/удар с земли: встречаем мяч на идеальной высоте
    let tc = timeToHeight(b, C.IDEAL_Z);
    if (tc === null) tc = 0.05;
    const p = predictAt(b, env, tc);
    let sx = p.x + me.side * 0.12 + this.rng.gauss(pe), sy = p.y + this.rng.gauss(pe);
    sx = clamp(sx * me.side, 0.45, C.HALF_LEN + C.RUN_OUT) * me.side;
    plan.tx = sx; plan.ty = sy;
    plan.pressAt = t0 + tc + this.rng.gauss(pr.timingErr);
    if (plan.kind === 'shot') {
      const power = clamp(0.2 + pr.aggression * 0.6 + this.rng.gauss(0.15), 0, 1);
      plan.chargeAt = plan.pressAt - Math.max(0.05, power * C.CHARGE_TIME);
      plan.useSuper = superReady && n >= 3 && this.rng.chance(pr.superIQ * 0.6);
    }
    // не успевает добежать — нырок
    const dist = Math.hypot(p.x - me.x, p.y - me.y);
    const need = dist - C.REACH * 0.7;
    if (need / speed > tc) {
      const gap = need - speed * tc;
      if (gap < 2.4 && this.rng.chance(pr.dive) && me.stamina > C.DIVE_COST * 0.6) {
        plan.dive = true;
        plan.tx = p.x; plan.ty = p.y;
        const tLow = timeToHeight(b, 0.75) ?? tc;
        plan.diveAt = t0 + Math.max(0, tLow - C.DIVE_TIME * 0.85);
      }
    }
    return plan;
  }

  private serve(sim: MatchSim, me: PlayerState, inp: InputState): InputState {
    const pr = this.profile;
    if (this.serveAt < 0) {
      this.serveAt = sim.time + this.rng.range(0.7, 1.5);
      const sweet = 0.81;
      this.servePower = clamp(sweet + this.rng.gauss(0.05 + (1 - pr.serve) * 0.14), 0.3, 1);
      if (pr.serve < 0.4) this.servePower = Math.min(this.servePower, 0.88);
      this.serveAim = { x: this.rng.range(-0.6, 0.2 + pr.aggression * 0.5) * -me.side, y: this.rng.range(-0.9, 0.9) };
      this.wander = this.rng.range(-1.5, 1.5);
    }
    if (sim.time < this.serveAt) {
      const dy = this.wander - me.y;
      if (Math.abs(dy) > 0.1) inp.my = Math.sign(dy);
      return inp;
    }
    inp.aimX = this.serveAim.x; inp.aimY = this.serveAim.y;
    // держим, пока шкала не дойдёт до нужной силы (на первом проходе вверх)
    inp.hit = me.charge < this.servePower && sim.time - this.serveAt < 0.85 * this.servePower + 0.02;
    return inp;
  }
}

/** Импульсы нажатий: true в начале каждого периода. */
function pulse(t: number, period: number): boolean {
  return t >= 0 && t % period < period * 0.45;
}

export function scaleProfile(p: AIProfile, k: Partial<AIProfile>): AIProfile { return { ...p, ...k }; }
