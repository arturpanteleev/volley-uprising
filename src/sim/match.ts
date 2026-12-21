import { C, clamp, lerp } from './constants';
import { RNG } from './rng';
import { Scoreboard, type RulesConfig, type Team } from './rules';
import {
  type Ball, type Env, type Vec3, makeBall, stepBall, launchByApex, launchByTime, launchOverNet, netClearance,
  inCourt, timeToHeight, predictLanding,
} from './ball';

export type Quality = 'perfect' | 'good' | 'bad';
export type SuperKind = 'fire' | 'comet' | 'zigzag' | 'tsunami' | 'double' | 'lightning' | 'ice' | 'iceberg';
export type Phase = 'intro' | 'preServe' | 'serve' | 'rally' | 'point' | 'switch' | 'matchEnd';
export type TouchKind = 'serve' | 'bump' | 'set' | 'lob' | 'shot' | 'spike' | 'tip' | 'dig' | 'block';

export interface InputState {
  mx: number; my: number;
  pass: boolean; hit: boolean; jump: boolean; dive: boolean; super: boolean;
  /** Необязательное направление атаки в мировых координатах (свайп на тач-кнопке). */
  aimX?: number; aimY?: number;
}
export const emptyInput = (): InputState => ({ mx: 0, my: 0, pass: false, hit: false, jump: false, dive: false, super: false });

export interface Stats { speed: number; jump: number; power: number; reach: number; }
export const defaultStats = (): Stats => ({ speed: 1, jump: 1, power: 1, reach: 1 });

export interface PlayerSetup {
  stats?: Partial<Stats>;
  superKind?: SuperKind;
  /** Множитель окон тайминга (помощь на лёгкой сложности). */
  assist?: number;
  /** Автонырок при нажатии паса вне досягаемости (тач-управление). */
  autoDive?: boolean;
  /** Дополнительные суперудары (босс чередует). */
  superCycle?: SuperKind[];
}

export interface EnvConfig {
  wind?: { x: number; y: number; gust?: number };
  staminaMult?: number;   // жара
  slippery?: number;      // 0..1 лёд
  waves?: boolean;        // волны заливают ближний край
  spray?: boolean;        // отмель — лёгкое замедление у краёв
}

export interface MatchConfig {
  rules: RulesConfig;
  seed?: number;
  players?: [PlayerSetup, PlayerSetup];
  env?: EnvConfig;
  firstServer?: Team;
  powerups?: boolean;
}

export interface PlayerState {
  id: Team;
  side: -1 | 1;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  face: number;                 // куда смотрит по x (-1/1)
  action: 'idle' | 'run' | 'jump' | 'dive' | 'down';
  actionT: number;
  anim: string; animT: number;  // последняя разовая анимация (bump/set/spike/serve/block/whiff/dig)
  stamina: number;
  charge: number;
  serveT: number;
  lockT: number; touchCd: number;
  passBuf: number; hitBuf: number; hitPower: number;
  prev: InputState;
  stats: Stats;
  assist: number; autoDive: boolean;
  superKind: SuperKind; superCycle: SuperKind[]; superIdx: number;
  meter: number; armedT: number;
  // комбо
  poss: { kind: TouchKind; q: Quality }[];
  perfectStreak: number; combo: number; zoneT: number;
  // эффекты
  slowT: number; slowK: number; stunT: number; freezeT: number;
  buffJump: number; buffSpeed: number; buffMagnet: number;
  diveVX: number; diveVY: number;
  jumpedAt: number;
  meterRegen: number;   // пассивный набор шкалы в секунду (фазы босса)
}

export interface SimEvent {
  type:
    | 'touch' | 'whiff' | 'bounce' | 'net' | 'point' | 'serveReady' | 'phase' | 'switch' | 'setEnd' | 'matchEnd'
    | 'jump' | 'land' | 'dive' | 'combo' | 'superArmed' | 'super' | 'counter' | 'superFail' | 'finisher' | 'meterFull'
    | 'powerup' | 'powerupSpawn' | 'penguin' | 'hazard' | 'bossPhase' | 'step';
  player?: number; team?: number; kind?: string; quality?: Quality;
  x?: number; y?: number; z?: number; power?: number; reason?: string; value?: number;
  finisher?: boolean; ace?: boolean;
}

export interface MatchStats {
  points: number; aces: number; blocks: number; perfects: number; goods: number; bads: number;
  spikes: number; supers: number; counters: number; combosMax: number; dives: number; touches: number;
  errors: number; finishers: number; longestRally: number; perfectStreakMax: number; receives: number;
}
const newStats = (): MatchStats => ({
  points: 0, aces: 0, blocks: 0, perfects: 0, goods: 0, bads: 0, spikes: 0, supers: 0, counters: 0, combosMax: 0,
  dives: 0, touches: 0, errors: 0, finishers: 0, longestRally: 0, perfectStreakMax: 0, receives: 0,
});

export interface Powerup { id: number; kind: PowerupKind; x: number; y: number; t: number; stolen: boolean; }
export type PowerupKind = 'jump' | 'magnet' | 'speed' | 'fog' | 'crabs' | 'double';
export const POWERUP_KINDS: PowerupKind[] = ['jump', 'magnet', 'speed', 'fog', 'crabs', 'double'];

export interface Penguin {
  id: number; x: number; y: number; tx: number; ty: number; speed: number;
  role: 'thief' | 'runner' | 'helper' | 'spy'; t: number; carrying: number; done: boolean; side: -1 | 0 | 1;
}

export interface Iceberg { x: number; y: number; r: number; t: number; }

const Q_RANK: Record<Quality, number> = { perfect: 2, good: 1, bad: 0 };
const worse = (a: Quality, b: Quality): Quality => (Q_RANK[a] <= Q_RANK[b] ? a : b);

/** Симуляция матча 1×1. Не зависит от рендера, детерминирована при фиксированном шаге и сиде. */
export class MatchSim {
  readonly rng: RNG;
  readonly sb: Scoreboard;
  readonly players: [PlayerState, PlayerState];
  balls: Ball[] = [];
  phase: Phase = 'intro';
  phaseT = 0;
  time = 0;
  freezeT = 0;       // пауза симуляции на кат-сцену суперудара
  server: Team;
  env: Env = { windX: 0, windY: 0 };
  envCfg: EnvConfig;
  events: SimEvent[] = [];
  stats: [MatchStats, MatchStats] = [newStats(), newStats()];
  rallyTouches = 0;
  rallyTime = 0;
  lastPoint: { team: Team; reason: string; finisher: boolean } | null = null;
  pendingSwitch = false;
  pendingSetEnd = false;
  setsLost: [number, number] = [0, 0];
  // помехи и бонусы
  powerupsOn: boolean;
  powerups: Powerup[] = [];
  penguins: Penguin[] = [];
  icebergs: Iceberg[] = [];
  fogT: [number, number] = [0, 0];     // туман на половине команды
  crabsT: [number, number] = [0, 0];   // крабики на половине команды
  waveT = 0; waveLevel = 0;            // 0..1 — насколько залит ближний край
  private puTimer = 6;
  private pengTimer = 9;
  private nextId = 1;
  /** Пингвины-помехи: 0 — нет, иначе интенсивность; helpTeam — кому они «помогают» (мешают сопернику). */
  penguinLevel = 0;
  penguinTarget: -1 | Team = -1;
  bossTeam: -1 | Team = -1;
  bossPhase = 0;

  constructor(public cfg: MatchConfig) {
    this.rng = new RNG(cfg.seed ?? 12345);
    this.sb = new Scoreboard(cfg.rules, cfg.firstServer ?? 0);
    this.server = this.sb.server;
    this.envCfg = cfg.env ?? {};
    this.powerupsOn = cfg.powerups ?? false;
    const mk = (id: Team): PlayerState => {
      const s = cfg.players?.[id] ?? {};
      return {
        id, side: id === 0 ? -1 : 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: id === 0 ? 1 : -1,
        action: 'idle', actionT: 0, anim: '', animT: 9, stamina: C.STAMINA_MAX, charge: 0, serveT: 0, lockT: 0, touchCd: 0,
        passBuf: 0, hitBuf: 0, hitPower: 0, prev: emptyInput(), stats: { ...defaultStats(), ...s.stats },
        assist: s.assist ?? 1, autoDive: s.autoDive ?? false,
        superKind: s.superKind ?? 'fire', superCycle: s.superCycle ?? [], superIdx: 0, meter: 0, armedT: 0,
        poss: [], perfectStreak: 0, combo: 0, zoneT: 0, slowT: 0, slowK: 1, stunT: 0, freezeT: 0,
        buffJump: 0, buffSpeed: 0, buffMagnet: 0, diveVX: 0, diveVY: 0, jumpedAt: -9, meterRegen: 0,
      };
    };
    this.players = [mk(0), mk(1)];
    this.balls = [makeBall()];
    this.placeForServe(true);
    this.setPhase('intro', 1.2);
  }

  // ---------- вспомогательное ----------
  get ball(): Ball { return this.balls[0]; }
  emit(e: SimEvent) { this.events.push(e); }
  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }
  private setPhase(p: Phase, t: number) { this.phase = p; this.phaseT = t; this.emit({ type: 'phase', kind: p }); }
  opp(p: PlayerState): PlayerState { return this.players[1 - p.id]; }

  private servePos(p: PlayerState): { x: number; y: number } {
    return p.id === this.server ? { x: p.side * (C.HALF_LEN + 0.8), y: 0 } : { x: p.side * 3.3, y: 0 };
  }

  private placeForServe(snap: boolean) {
    for (const p of this.players) {
      const t = this.servePos(p);
      if (snap) { p.x = t.x; p.y = t.y; }
      p.z = 0; p.vz = 0; p.vx = 0; p.vy = 0; p.action = 'idle'; p.actionT = 0; p.charge = 0; p.serveT = 0;
      p.passBuf = 0; p.hitBuf = 0; p.lockT = 0; p.poss = []; p.armedT = 0;
      p.face = -p.side;
    }
    const b = makeBall();
    this.balls = [b];
    this.holdBall();
  }

  private holdBall() {
    const b = this.ball, s = this.players[this.server];
    b.held = true; b.alive = true;
    b.x = s.x - s.side * 0.35; b.y = s.y + 0.1; b.z = 1.15;
    b.vx = b.vy = b.vz = 0;
  }

  private gain(p: PlayerState, v: number) {
    const before = p.meter;
    p.meter = clamp(p.meter + v, 0, 100);
    if (before < 100 && p.meter >= 100) this.emit({ type: 'meterFull', player: p.id });
  }

  comboMult(p: PlayerState): number { return 1 + Math.min(p.combo, 8) * 0.15; }

  // ---------- главный шаг ----------
  step(dt: number, inputs: [InputState, InputState]) {
    if (this.freezeT > 0) { this.freezeT -= dt; return; }
    this.time += dt;
    this.updateEnv(dt);
    switch (this.phase) {
      case 'intro':
        this.phaseT -= dt;
        if (this.phaseT <= 0) { this.setPhase('serve', 0); this.emit({ type: 'serveReady', player: this.server }); }
        break;
      case 'preServe':
        this.phaseT -= dt;
        for (const p of this.players) this.glide(p, dt);
        this.holdBall();
        if (this.phaseT <= 0) {
          this.placeForServe(true);
          this.setPhase('serve', 0);
          this.emit({ type: 'serveReady', player: this.server });
        }
        break;
      case 'switch':
        this.phaseT -= dt;
        for (const p of this.players) this.glide(p, dt);
        this.holdBall();
        if (this.phaseT <= 0) this.setPhase('preServe', 0.5);
        break;
      case 'serve':
        this.phaseT += dt;
        for (const p of this.players) this.updatePlayer(p, inputs[p.id], dt);
        if (this.ball.held) this.holdBall();
        break;
      case 'rally':
        this.rallyTime += dt;
        for (const p of this.players) this.updatePlayer(p, inputs[p.id], dt);
        this.updateBalls(dt);
        this.updateHazards(dt);
        break;
      case 'point':
        this.phaseT -= dt;
        for (const p of this.players) this.idlePlayer(p, dt);
        this.updateDeadBalls(dt);
        if (this.phaseT <= 0) this.afterPoint();
        break;
      case 'matchEnd':
        for (const p of this.players) this.idlePlayer(p, dt);
        this.updateDeadBalls(dt);
        break;
    }
  }

  private updateEnv(dt: number) {
    const w = this.envCfg.wind;
    if (w) {
      const g = w.gust ?? 0;
      const k = 1 + g * Math.sin(this.time * 0.9) * Math.sin(this.time * 0.37 + 1.3);
      this.env.windX = w.x * k; this.env.windY = w.y * k;
    }
    if (this.envCfg.waves) {
      this.waveT += dt;
      const ph = (this.waveT % 9) / 9; // раз в 9 секунд волна накатывает на ближний край
      this.waveLevel = ph > 0.55 ? Math.sin(((ph - 0.55) / 0.45) * Math.PI) : 0;
    }
    for (const t of [0, 1] as const) {
      if (this.fogT[t] > 0) this.fogT[t] -= dt;
      if (this.crabsT[t] > 0) this.crabsT[t] -= dt;
    }
    for (const ib of this.icebergs) ib.t -= dt;
    if (this.icebergs.length && this.icebergs[0].t <= 0) this.icebergs = this.icebergs.filter((i) => i.t > 0);
  }

  private glide(p: PlayerState, dt: number) {
    const t = this.servePos(p);
    const dx = t.x - p.x, dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    const sp = Math.max(7, d * 4);
    if (d > 0.05) {
      const s = Math.min(d, sp * dt);
      p.x += (dx / d) * s; p.y += (dy / d) * s;
      p.vx = (dx / d) * sp; p.vy = (dy / d) * sp;
      p.action = 'run';
      if (Math.abs(dx) > 0.1) p.face = Math.sign(dx);
    } else { p.vx = p.vy = 0; p.action = 'idle'; p.face = -p.side; }
    this.fall(p, dt);
    p.animT += dt;
  }

  private idlePlayer(p: PlayerState, dt: number) {
    p.vx *= 1 - Math.min(1, 8 * dt); p.vy *= 1 - Math.min(1, 8 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    this.fall(p, dt);
    if (p.action === 'dive' || p.action === 'down') { p.actionT -= dt; if (p.actionT <= 0) p.action = 'idle'; }
    else if (p.z <= 0) p.action = 'idle';
    p.animT += dt; p.charge = 0;
  }

  private fall(p: PlayerState, dt: number) {
    if (p.z > 0 || p.vz > 0) {
      p.z += p.vz * dt; p.vz -= C.G * dt;
      if (p.z <= 0) { p.z = 0; p.vz = 0; if (p.action === 'jump') p.action = 'idle'; this.emit({ type: 'land', player: p.id, x: p.x, y: p.y }); }
    }
  }

  // ---------- игрок ----------
  private speedOf(p: PlayerState): number {
    let s = C.PLAYER_SPEED * p.stats.speed;
    s *= 0.82 + 0.18 * clamp(p.stamina / 40, 0, 1);
    if (p.zoneT > 0) s *= 1.18;
    if (p.buffSpeed > 0) s *= 1.3;
    if (p.slowT > 0) s *= p.slowK;
    if (p.freezeT > 0) s *= 0.55;
    if (this.crabsT[p.id] > 0) s *= 0.8;
    if (this.envCfg.waves && this.waveLevel > 0.3 && p.y > C.HALF_WID - 1.6 * this.waveLevel) s *= 0.6;
    return s;
  }

  private updatePlayer(p: PlayerState, inp: InputState, dt: number) {
    const prev = p.prev;
    const passDown = inp.pass && !prev.pass;
    const hitUp = !inp.hit && prev.hit;
    const jumpDown = inp.jump && !prev.jump;
    const diveDown = inp.dive && !prev.dive;
    const superDown = inp.super && !prev.super;
    p.prev = { ...inp };
    p.animT += dt;
    if (p.lockT > 0) p.lockT -= dt;
    if (p.touchCd > 0) p.touchCd -= dt;
    if (p.zoneT > 0) p.zoneT -= dt;
    if (p.slowT > 0) p.slowT -= dt;
    if (p.stunT > 0) p.stunT -= dt;
    if (p.freezeT > 0) p.freezeT -= dt;
    if (p.buffJump > 0) p.buffJump -= dt;
    if (p.buffSpeed > 0) p.buffSpeed -= dt;
    if (p.buffMagnet > 0) p.buffMagnet -= dt;
    if (p.armedT > 0) p.armedT -= dt;
    if (p.meterRegen > 0 && this.phase === 'rally') this.gain(p, p.meterRegen * dt);
    const heat = this.envCfg.staminaMult ?? 1;
    p.stamina = Math.min(C.STAMINA_MAX, p.stamina + (C.STAMINA_REGEN / Math.sqrt(heat)) * dt);

    let mx = clamp(inp.mx, -1, 1), my = clamp(inp.my, -1, 1);
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (p.stunT > 0) { mx = 0; my = 0; }

    // --- подача ---
    if (this.phase === 'serve' && p.id === this.server) {
      p.serveT += dt;
      p.vx = 0;
      if (inp.hit) {
        // шкала силы бегает туда-обратно
        p.actionT += dt / 0.85;
        p.charge = triangle(p.actionT);
        p.vy = 0;
      } else {
        if (hitUp) { this.doServe(p, p.charge, inp, false); return; }
        p.actionT = 0; p.charge = 0;
        p.vy = my * 3.2;
        p.y = clamp(p.y + p.vy * dt, -C.HALF_WID, C.HALF_WID);
        p.action = Math.abs(my) > 0.1 ? 'run' : 'idle';
      }
      if (passDown) { this.doServe(p, 0.35, inp, true); return; }
      if (p.serveT > 8) { this.doServe(p, 0.4, inp, true); return; }
      p.face = -p.side;
      return;
    }

    // --- движение ---
    const onGround = p.z <= 0;
    if (p.action === 'dive') {
      p.actionT -= dt;
      p.x += p.diveVX * dt; p.y += p.diveVY * dt;
      if (p.touchCd <= 0 && this.phase === 'rally') this.tryContact(p, 'dig', inp);
      if (p.actionT <= 0) { p.action = 'down'; p.actionT = C.DOWN_TIME; p.vx = p.diveVX * 0.2; p.vy = p.diveVY * 0.2; }
    } else if (p.action === 'down') {
      p.actionT -= dt;
      p.vx *= 1 - Math.min(1, 10 * dt); p.vy *= 1 - Math.min(1, 10 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.actionT <= 0) { p.action = 'idle'; p.anim = 'rise'; p.animT = 0; }
    } else {
      const sp = this.speedOf(p);
      const tvx = mx * sp, tvy = my * sp;
      const slip = this.envCfg.slippery ?? 0;
      const grip = onGround ? lerp(16, 2.6, Math.max(slip, p.freezeT > 0 ? 0.8 : 0)) : 2.2;
      const k = Math.min(1, grip * dt);
      p.vx += (tvx - p.vx) * k; p.vy += (tvy - p.vy) * k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (onGround) p.action = Math.hypot(p.vx, p.vy) > 0.6 ? 'run' : 'idle';
      if (Math.abs(p.vx) > 0.5 && onGround) p.face = Math.sign(p.vx);
      if (ml < 0.1 && onGround) p.face = -p.side;
      // прыжок
      if (jumpDown && onGround && p.stunT <= 0) {
        const cost = C.JUMP_COST * heat;
        const tired = p.stamina < cost;
        p.stamina = Math.max(0, p.stamina - cost);
        p.vz = C.JUMP_V * p.stats.jump * (tired ? 0.78 : 1) * (p.buffJump > 0 ? 1.3 : 1);
        p.z = 0.001; p.action = 'jump'; p.jumpedAt = this.time; p.face = -p.side;
        this.emit({ type: 'jump', player: p.id, x: p.x, y: p.y });
      }
      // нырок
      if (diveDown && onGround && p.stunT <= 0) this.startDive(p, mx, my);
    }
    this.fall(p, dt);
    this.clampPlayer(p);

    if (this.phase !== 'rally') { p.charge = 0; return; }

    // --- удары ---
    if (inp.hit) p.charge = Math.min(1, p.charge + dt / C.CHARGE_TIME);
    if (hitUp) { p.hitBuf = 0.13; p.hitPower = p.charge; p.charge = 0; }
    if (passDown) p.passBuf = 0.13;
    if (superDown && p.meter >= 100 && p.armedT <= 0) {
      p.armedT = 4; p.hitBuf = 0.13; p.hitPower = 1;
      this.emit({ type: 'superArmed', player: p.id });
    }
    if (p.action !== 'dive' && p.action !== 'down' && p.lockT <= 0) {
      if (p.hitBuf > 0) {
        if (this.tryContact(p, 'hit', inp)) { p.hitBuf = 0; p.passBuf = 0; }
        else { p.hitBuf -= dt; if (p.hitBuf <= 0 && p.armedT <= 0) this.whiff(p); }
      }
      if (p.passBuf > 0) {
        if (this.tryContact(p, 'pass', inp)) { p.passBuf = 0; }
        else {
          p.passBuf -= dt;
          if (p.passBuf <= 0) {
            if (p.autoDive && p.z <= 0 && this.wantAutoDive(p)) this.startDive(p, 0, 0);
            else this.whiff(p);
          }
        }
      }
    } else { p.hitBuf = 0; p.passBuf = 0; }

    // --- блок ---
    if (p.z > 0.3 && Math.abs(p.x) < 1.45) this.tryBlock(p);
  }

  private whiff(p: PlayerState) {
    p.lockT = 0.22; p.anim = 'whiff'; p.animT = 0;
    this.emit({ type: 'whiff', player: p.id });
  }

  private clampPlayer(p: PlayerState) {
    const minX = 0.4, maxX = C.HALF_LEN + C.RUN_OUT;
    const ax = clamp(p.x * p.side, minX, maxX);
    if (ax !== p.x * p.side) { p.x = ax * p.side; p.vx = 0; }
    const ay = clamp(p.y, -C.HALF_WID - C.RUN_OUT, C.HALF_WID + C.RUN_OUT);
    if (ay !== p.y) { p.y = ay; p.vy = 0; }
    for (const ib of this.icebergs) {
      const dx = p.x - ib.x, dy = p.y - ib.y, d = Math.hypot(dx, dy);
      if (d < ib.r + 0.3 && d > 1e-4) { p.x = ib.x + (dx / d) * (ib.r + 0.3); p.y = ib.y + (dy / d) * (ib.r + 0.3); }
    }
  }

  /** Мяч, который игроку разумно принимать: летит на его сторону или уже на ней. */
  targetBall(p: PlayerState, includeFake = true): Ball | null {
    let best: Ball | null = null, bt = 1e9;
    for (const b of this.balls) {
      if (!b.alive || b.held || (b.fake && !includeFake)) continue;
      const land = predictLanding(b, this.env);
      const mine = b.x * p.side > 0 || (land !== null && land.x * p.side > 0);
      if (!mine) continue;
      const t = land ? land.t : 0;
      if (t < bt) { bt = t; best = b; }
    }
    return best;
  }

  private wantAutoDive(p: PlayerState): boolean {
    const b = this.targetBall(p);
    if (!b || b.x * p.side < 0) return false;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    return d < 3.6 && b.z < 2.6 && b.vz < 0 && p.stamina >= C.DIVE_COST * 0.5;
  }

  private startDive(p: PlayerState, mx: number, my: number) {
    const heat = this.envCfg.staminaMult ?? 1;
    const cost = C.DIVE_COST * heat;
    if (p.stamina < cost * 0.5) return;
    p.stamina = Math.max(0, p.stamina - cost);
    let dx = mx, dy = my;
    const b = this.targetBall(p);
    if (b) {
      // ныряем к точке, где мяч окажется у земли
      const t = timeToHeight(b, 0.5) ?? 0;
      const tt = Math.min(t, 0.5);
      const bx = b.x + b.vx * tt, by = b.y + b.vy * tt;
      const ddx = bx - p.x, ddy = by - p.y;
      if (Math.hypot(mx, my) < 0.2 || mx * ddx + my * ddy > 0) { dx = ddx; dy = ddy; }
    }
    const l = Math.hypot(dx, dy);
    if (l < 0.05) { dx = -p.side; dy = 0; } else { dx /= l; dy /= l; }
    const sp = C.DIVE_SPEED * (0.9 + 0.1 * p.stats.speed);
    p.diveVX = dx * sp; p.diveVY = dy * sp;
    p.action = 'dive'; p.actionT = C.DIVE_TIME; p.face = dx >= 0 ? 1 : -1;
    p.charge = 0; p.hitBuf = 0; p.passBuf = 0;
    this.stats[p.id].dives++;
    this.emit({ type: 'dive', player: p.id, x: p.x, y: p.y });
  }

  // ---------- подача ----------
  private doServe(p: PlayerState, power: number, inp: InputState, safe: boolean) {
    const b = this.ball;
    const { fwd, lat } = this.aimOf(p, inp);
    const from: Vec3 = { x: p.x - p.side * 0.3, y: p.y, z: safe ? 1.3 : 2.75 };
    let q: Quality = 'good';
    let tx = -p.side * (3.5 + fwd * 1.7);
    let ty = lat * 2.3;
    let v: Vec3;
    if (safe) {
      tx = -p.side * (3.2 + fwd * 1.0); ty = lat * 1.6;
      tx += this.rng.gauss(0.3); ty += this.rng.gauss(0.3);
      v = launchByApex(from, tx, ty, 4.6).v;
    } else {
      const sweet = power >= 0.72 && power <= 0.9;
      q = sweet ? 'perfect' : power > 0.9 ? 'bad' : 'good';
      const sig = sweet ? 0.22 : 0.5;
      if (power > 0.9) tx -= p.side * (power - 0.9) * 22; // перебор — мяч улетает за линию
      tx += this.rng.gauss(sig); ty += this.rng.gauss(sig);
      const T = lerp(1.55, 0.95, power) / (0.9 + 0.1 * p.stats.power);
      v = launchOverNet(from, tx, ty, C.BALL_R, T, sweet ? 0.14 : 0.3).v;
    }
    b.held = false; b.x = from.x; b.y = from.y; b.z = from.z;
    b.vx = v.x; b.vy = v.y; b.vz = v.z;
    b.touches = 1; b.touchSide = p.side; b.lastPlayer = p.id; b.isServe = true; b.rev++;
    b.spikePower = safe ? 0.2 : power;
    p.charge = 0; p.actionT = 0; p.anim = safe ? 'bump' : 'serve'; p.animT = 0; p.touchCd = 0.4;
    this.rallyTouches = 0; this.rallyTime = 0;
    for (const pl of this.players) { pl.poss = []; pl.prev = { ...pl.prev, hit: false, pass: false }; }
    this.setPhase('rally', 0);
    this.emit({ type: 'touch', player: p.id, kind: 'serve', quality: q, power: b.spikePower, x: b.x, y: b.y, z: b.z });
  }

  /** Направление атаки: fwd (-1 — коротко, +1 — глубоко), lat (-1..1 по y). */
  private aimOf(p: PlayerState, inp: InputState): { fwd: number; lat: number } {
    const ax = inp.aimX !== undefined ? inp.aimX : inp.mx;
    const ay = inp.aimY !== undefined ? inp.aimY : inp.my;
    return { fwd: clamp(ax * -p.side, -1, 1), lat: clamp(ay, -1, 1) };
  }

  // ---------- контакт с мячом ----------
  private reachable(p: PlayerState, b: Ball, kind: 'pass' | 'hit' | 'dig'): number | null {
    if (!b.alive || b.held) return null;
    if (b.x * p.side < -0.15) return null;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    const R = C.REACH * p.stats.reach * (p.buffMagnet > 0 ? 1.45 : 1);
    if (kind === 'dig') return d <= R + 0.2 && b.z < 1.5 ? d : null;
    const air = p.z > 0.25;
    const lo = air ? p.z + 0.6 : 0.05;
    const hi = air ? p.z + 2.85 : 2.6;
    return d <= R && b.z >= lo && b.z <= hi ? d : null;
  }

  /** Подсказка для кольца тайминга: сколько секунд до идеального касания (>0 рано, <0 поздно). */
  contactHint(p: PlayerState): { dt: number; dist: number; ball: Ball } | null {
    const b = this.targetBall(p);
    if (!b || this.phase !== 'rally') return null;
    if (b.touchSide === p.side && p.touchCd > 0) return null;
    const air = p.z > 0.25;
    const ideal = air ? p.z + C.HAND_Z : C.IDEAL_Z;
    const t = timeToHeight(b, ideal);
    if (t === null) return null;
    const bx = b.x + b.vx * t, by = b.y + b.vy * t;
    if (bx * p.side < -0.2) return null;
    return { dt: t, dist: Math.hypot(bx - p.x, by - p.y), ball: b };
  }

  private judge(p: PlayerState, b: Ball, d: number, kind: 'pass' | 'hit' | 'dig'): Quality {
    if (kind === 'dig') return d < 0.85 ? 'good' : 'bad';
    const a = p.assist;
    const air = p.z > 0.25;
    let q: Quality;
    if (air) {
      const err = Math.hypot(d * 0.75, b.z - (p.z + C.HAND_Z));
      q = err <= 0.5 * a ? 'perfect' : err <= 0.95 * a ? 'good' : 'bad';
    } else {
      const posQ: Quality = d <= 0.55 * a ? 'perfect' : d <= 0.98 * a ? 'good' : 'bad';
      const dtI = Math.abs(b.z - C.IDEAL_Z) / Math.max(3, Math.abs(b.vz));
      const timeQ: Quality = dtI <= 0.075 * a ? 'perfect' : dtI <= 0.17 * a ? 'good' : 'bad';
      q = worse(posQ, timeQ);
    }
    if (q === 'bad' && p.buffMagnet > 0) q = 'good';
    return q;
  }

  private tryContact(p: PlayerState, kind: 'pass' | 'hit' | 'dig', inp: InputState): boolean {
    if (p.touchCd > 0) return false;
    let best: Ball | null = null, bd = 1e9;
    for (const b of this.balls) {
      const d = this.reachable(p, b, kind);
      if (d !== null && d < bd) { bd = d; best = b; }
    }
    if (!best) return false;
    const b = best;
    if (b.fake) { // обманка лопается в руках
      b.alive = false; this.balls = this.balls.filter((x) => x !== b);
      this.emit({ type: 'superFail', player: p.id, kind: 'fake', x: b.x, y: b.y, z: b.z });
      p.lockT = 0.3; p.anim = 'whiff'; p.animT = 0;
      return true;
    }
    let q = this.judge(p, b, bd, kind);
    const st = this.stats[p.id];
    const air = p.z > 0.25;

    // касания
    if (b.touchSide !== p.side) { b.touches = 0; b.touchSide = p.side; p.poss = []; }
    b.touches++;
    const wasServe = b.isServe;
    b.isServe = false; b.lastPlayer = p.id; b.netTouched = false; b.rev++; b.gMul = 1;
    p.touchCd = 0.22;
    this.rallyTouches++;
    st.touches++;
    if (b.touches > 3) {
      this.emit({ type: 'touch', player: p.id, kind: 'bump', quality: 'bad', x: b.x, y: b.y, z: b.z, power: 0 });
      this.pointTo((1 - p.id) as Team, 'touches', b);
      return true;
    }

    // встречаем суперудар соперника
    let counter = false;
    if (b.superKind && b.superOwner !== p.id) {
      if (q === 'perfect' && kind !== 'dig') {
        counter = true; st.counters++;
        this.gain(p, 40);
        this.emit({ type: 'counter', player: p.id, x: b.x, y: b.y, z: b.z });
      } else {
        const fail = q === 'bad' || kind === 'dig';
        if (b.superKind === 'ice') { p.freezeT = 2.5; }
        this.emit({ type: 'superFail', player: p.id, kind: b.superKind, x: b.x, y: b.y, z: b.z });
        b.superKind = null; b.superOwner = -1;
        if (fail) {
          // мяч пробивает руки
          b.vx *= 0.35; b.vy = b.vy * 0.35 + this.rng.gauss(1.5); b.vz = Math.abs(b.vz) * 0.3 + 1;
          p.anim = 'whiff'; p.animT = 0; p.stunT = 0.35;
          st.bads++; p.combo = 0; p.perfectStreak = 0;
          this.emit({ type: 'touch', player: p.id, kind: 'dig', quality: 'bad', x: b.x, y: b.y, z: b.z, power: 0.2 });
          return true;
        }
        q = 'bad';
      }
    }
    b.superKind = null; b.superOwner = -1; b.finisher = false;
    if (wasServe) st.receives++;

    // --- комбо и шкала ---
    if (q === 'perfect') {
      st.perfects++; p.perfectStreak++; p.combo++;
      st.perfectStreakMax = Math.max(st.perfectStreakMax, p.perfectStreak);
      if (p.perfectStreak >= 3 && p.zoneT <= 0) {
        p.zoneT = 6; p.perfectStreak = 0;
        this.emit({ type: 'combo', player: p.id, kind: 'zone' });
      }
    } else if (q === 'good') { st.goods++; p.perfectStreak = 0; p.combo++; }
    else { st.bads++; p.perfectStreak = 0; p.combo = 0; }
    st.combosMax = Math.max(st.combosMax, p.combo);
    this.gain(p, (q === 'perfect' ? 7 : q === 'good' ? 3 : 0) * this.comboMult(p));
    if (p.combo >= 2 && q !== 'bad') this.emit({ type: 'combo', player: p.id, kind: 'chain', value: p.combo });

    const { fwd, lat } = this.aimOf(p, inp);
    const from: Vec3 = { x: b.x, y: b.y, z: b.z };
    const sig = q === 'perfect' ? 0.18 : q === 'good' ? 0.55 : 1.35;
    const ex = this.rng.gauss(sig), ey = this.rng.gauss(sig);
    let tk: TouchKind;
    let v: Vec3;
    let power = 0.3;

    const isSuper = kind === 'hit' && p.armedT > 0 && p.meter >= 100;
    if (kind === 'dig') {
      tk = 'dig';
      const tx = p.x + p.diveVX * 0.12 - p.side * 0.3 + ex * 0.8, ty = p.y + p.diveVY * 0.12 + ey * 0.8;
      v = launchByApex(from, this.keepOwnSide(p, tx), ty, q === 'good' ? 3.9 : 3.0).v;
    } else if (kind === 'pass' && b.touches < 3) {
      if (b.touches === 1) {
        tk = 'bump';
        const tx = p.side * Math.max(1.6, Math.abs(p.x) - 1.6) + ex, ty = p.y * 0.75 + lat * 0.6 + ey;
        v = launchByApex(from, this.keepOwnSide(p, tx), ty, q === 'perfect' ? 4.3 : q === 'good' ? 4.0 : 3.1).v;
      } else {
        tk = 'set';
        const tx = p.side * 1.25 + ex * 0.8, ty = clamp(p.y * 0.6 + lat * 1.3, -2.4, 2.4) + ey;
        v = launchByApex(from, q === 'bad' ? tx : this.keepOwnSide(p, tx), ty, q === 'perfect' ? 4.8 : q === 'good' ? 4.5 : 3.6).v;
      }
    } else if (isSuper) {
      tk = 'spike';
      v = this.launchSuper(p, b, from, fwd, lat);
      power = 1; q = 'perfect';
    } else {
      // мяч уходит на сторону соперника
      const o = -p.side;
      if (kind === 'pass') {
        tk = 'lob';
        const tx = o * (3.4 + fwd * 1.9) + ex, ty = lat * 2.3 + ey;
        v = launchByApex(from, tx, ty, 4.7).v;
        v = this.ensureClear(from, v, tx, ty, q);
      } else if (air) {
        power = p.hitPower;
        if (power < 0.14) {
          tk = 'tip';
          const tx = o * (1.3 + (fwd + 1) * 0.7) + ex * 0.5, ty = clamp(b.y + lat * 1.8, -2.6, 2.6) + ey * 0.5;
          v = launchByApex(from, tx, ty, Math.max(b.z + 0.35, C.NET_H + 0.75)).v;
        } else {
          tk = 'spike';
          st.spikes++;
          const combo = this.attackCombos(p);
          const sbTeam = p.id;
          const fin = q === 'perfect' && power >= 0.8 && this.sb.isSetPoint(sbTeam);
          let speed = lerp(9.5, 15.5, power) * p.stats.power * (q === 'perfect' ? 1.1 : q === 'good' ? 1 : 0.85);
          if (combo) speed *= 1.12;
          if (fin) { speed *= 1.2; b.finisher = true; this.emit({ type: 'finisher', player: p.id, kind: 'start', x: b.x, y: b.y, z: b.z }); }
          const k = 1 + power * 0.5;
          const tx = o * (3.4 + fwd * 2.0) + ex * k, ty = lat * 2.4 + ey * k;
          const T = Math.hypot(tx - from.x, ty - from.y) / speed;
          if (q === 'bad') {
            v = launchByTime(from, tx, ty, C.BALL_R, T);
            const c = netClearance(from, v);
            // плохой контакт: с вероятностью мяч идёт в сетку, иначе поднимаем траекторию
            if (c !== null && c < C.NET_H + 0.15 && !this.rng.chance(0.45)) v = launchOverNet(from, tx, ty, C.BALL_R, T, 0.25).v;
          } else v = launchOverNet(from, tx, ty, C.BALL_R, T, q === 'perfect' ? 0.12 : 0.22).v;
        }
      } else {
        tk = 'shot';
        power = p.hitPower;
        this.attackCombos(p);
        const tx = o * (3.5 + fwd * 1.9) + ex * (1 + power * 0.4), ty = lat * 2.3 + ey * (1 + power * 0.4);
        v = launchByApex(from, tx, ty, lerp(4.3, 3.1, power)).v;
        v = this.ensureClear(from, v, tx, ty, q);
      }
    }
    b.vx = v.x; b.vy = v.y; b.vz = v.z;
    b.spikePower = power;
    p.poss.push({ kind: tk, q });
    p.anim = tk; p.animT = 0;
    if (kind !== 'dig') p.face = -p.side;
    this.emit({ type: 'touch', player: p.id, kind: tk, quality: q, power, x: from.x, y: from.y, z: from.z, value: counter ? 1 : 0 });
    return true;
  }

  private keepOwnSide(p: PlayerState, tx: number): number {
    return p.side * Math.max(0.9, tx * p.side);
  }

  /** Низкую дугу поднимаем над сеткой; при плохом касании — не всегда. */
  private ensureClear(from: Vec3, v: Vec3, tx: number, ty: number, q: Quality): Vec3 {
    const c = netClearance(from, v);
    if (c === null || c >= C.NET_H + 0.3) return v;
    if (q === 'bad' && this.rng.chance(0.4)) return v;
    let apex = Math.max(from.z, C.NET_H) + 0.6;
    for (let i = 0; i < 30; i++) {
      const r = launchByApex(from, tx, ty, apex).v;
      const cc = netClearance(from, r);
      if (cc === null || cc >= C.NET_H + 0.3) return r;
      apex += 0.25;
    }
    return v;
  }

  /** Комбо «Тройка» и «Феникс» при атаке. */
  private attackCombos(p: PlayerState): boolean {
    let any = false;
    const ps = p.poss;
    if (ps.length === 2 && ps[0].q === 'perfect' && ps[1].q === 'perfect' && ps[0].kind !== 'dig' && p.z > 0.25) {
      this.gain(p, 25); any = true;
      this.emit({ type: 'combo', player: p.id, kind: 'troika' });
    }
    if (ps.some((t) => t.kind === 'dig')) {
      this.gain(p, 25); any = true;
      this.emit({ type: 'combo', player: p.id, kind: 'phoenix' });
    }
    return any;
  }

  // ---------- суперудары ----------
  private launchSuper(p: PlayerState, b: Ball, from: Vec3, fwd: number, lat: number): Vec3 {
    let kind = p.superKind;
    if (p.superCycle.length) { kind = p.superCycle[p.superIdx % p.superCycle.length]; p.superIdx++; }
    const o = -p.side;
    const opp = this.opp(p);
    p.meter = 0; p.armedT = 0;
    this.stats[p.id].supers++;
    // без явного прицела бьём подальше от соперника
    if (Math.abs(lat) < 0.2) lat = opp.y > 0 ? -0.85 : 0.85;
    let tx = o * (3.6 + fwd * 1.7), ty = lat * 2.3;
    let v: Vec3;
    b.superKind = kind; b.superOwner = p.id; b.superT = 0; b.gMul = 1;
    const st = p.stats.power;
    switch (kind) {
      case 'comet':
        tx = o * (4.2 + fwd * 1.0);
        v = launchByApex(from, tx, ty, 7.2).v;
        break;
      case 'zigzag':
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (11 * st), 0.3).v;
        break;
      case 'lightning':
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (22 * st), 0.1).v;
        b.superT = -0.3; // зависает перед разрядом
        break;
      case 'tsunami':
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (13.5 * st), 0.2).v;
        opp.slowT = 1.6; opp.slowK = 0.4;
        break;
      case 'double': {
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (13.5 * st), 0.2).v;
        const f = makeBall();
        f.held = false; f.fake = true; f.x = from.x; f.y = from.y; f.z = from.z;
        const fv = launchOverNet(from, tx, -ty, C.BALL_R, Math.hypot(tx - from.x, ty + from.y) / (13.5 * st), 0.2).v;
        f.vx = fv.x; f.vy = fv.y; f.vz = fv.z; f.touchSide = p.side; f.lastPlayer = p.id; f.superKind = 'double'; f.superOwner = p.id;
        this.balls.push(f);
        break;
      }
      case 'ice':
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (15 * st), 0.15).v;
        break;
      case 'iceberg': {
        // айсберг падает перед соперником, мяч — за него
        const ix = o * 3.0, iy = clamp(opp.y, -1.6, 1.6);
        this.icebergs.push({ x: ix, y: iy, r: 1.0, t: 9 });
        tx = o * 4.8; ty = iy + (iy > 0 ? -1 : 1) * 1.4;
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (13 * st), 0.2).v;
        break;
      }
      default: // fire
        v = launchOverNet(from, tx, ty, C.BALL_R, Math.hypot(tx - from.x, ty - from.y) / (19 * st), 0.1).v;
    }
    this.freezeT = 1.15;
    this.emit({ type: 'super', player: p.id, kind, x: from.x, y: from.y, z: from.z });
    return v;
  }

  // ---------- блок ----------
  private tryBlock(p: PlayerState) {
    for (const b of this.balls) {
      if (!b.alive || b.held || b.fake) continue;
      if (b.touchSide === p.side || b.touchSide === 0) continue;
      if (Math.sign(b.vx) !== p.side) continue;
      if (Math.abs(b.x - p.x) > 0.75 || Math.abs(b.y - p.y) > 0.85) continue;
      if (b.z < p.z + 1.35 || b.z > p.z + 2.8) continue;
      if (b.superKind && b.superKind !== 'tsunami') {
        // суперудар блок пробивает, но теряет часть скорости
        b.vx *= 0.8; this.emit({ type: 'superFail', player: p.id, kind: 'block', x: b.x, y: b.y, z: b.z });
        b.touchSide = p.side; // чтобы не срабатывать повторно
        b.touches = 0;
        continue;
      }
      const sp = Math.abs(b.vx);
      b.vx = -p.side * (3.5 + sp * 0.35);
      b.vy = b.vy * 0.3 + this.rng.gauss(1.2);
      b.vz = this.rng.range(-1.5, 1.2);
      b.x = p.side * Math.max(0.12, Math.abs(b.x) * 0.3);
      b.touchSide = p.side; b.touches = 0; b.lastPlayer = p.id; b.isServe = false; b.rev++; b.finisher = false;
      b.superKind = null;
      p.anim = 'block'; p.animT = 0;
      this.stats[p.id].blocks++;
      this.gain(p, 20);
      this.emit({ type: 'touch', player: p.id, kind: 'block', quality: 'good', x: b.x, y: b.y, z: b.z, power: 0.6 });
    }
  }

  // ---------- мячи ----------
  private updateBalls(dt: number) {
    for (const b of [...this.balls]) {
      if (!b.alive || b.held) continue;
      if (b.superKind) {
        if (b.superT < 0) { b.superT += dt; continue; } // «молния» зависла
        b.superT += dt;
        if (b.superKind === 'zigzag') b.y += Math.cos(b.superT * 11) * 5.2 * dt;
        if (b.superKind === 'comet' && b.vz < 0 && b.gMul === 1) { b.gMul = 3.2; b.rev++; }
      }
      const r = stepBall(b, dt, this.env);
      if (r.net) this.emit({ type: 'net', kind: r.net, x: b.x, y: b.y, z: b.z });
      // айсберг отбивает мяч
      for (const ib of this.icebergs) {
        if (b.z < 1.6 && Math.hypot(b.x - ib.x, b.y - ib.y) < ib.r && b.vz < 0) { b.vz = Math.abs(b.vz) * 0.5; b.vx *= 0.4; b.vy *= 0.4; b.rev++; }
      }
      if (r.landed) {
        if (b.fake) { b.alive = false; this.balls = this.balls.filter((x) => x !== b); this.emit({ type: 'bounce', x: b.x, y: b.y, kind: 'fake' }); continue; }
        this.onLanded(b);
        if (this.phase !== 'rally') return;
      }
    }
  }

  private onLanded(b: Ball) {
    this.emit({ type: 'bounce', x: b.x, y: b.y, power: Math.min(1, Math.abs(b.vz) / 12) });
    const landSide: -1 | 1 = b.x < 0 ? -1 : 1;
    const landTeam = this.players[0].side === landSide ? 0 : 1;
    let winner: Team; let reason: string;
    if (inCourt(b.x, b.y)) {
      winner = (1 - landTeam) as Team;
      if (b.lastPlayer === landTeam && b.touchSide === landSide) reason = b.netTouched ? 'net' : 'floor';
      else reason = b.isServe ? 'ace' : 'floor';
    } else {
      const guilty = b.lastPlayer === -1 ? this.server : b.lastPlayer;
      winner = (1 - guilty) as Team;
      reason = b.netTouched && this.players[guilty].side === landSide ? 'net' : 'out';
    }
    this.pointTo(winner, reason, b);
  }

  private pointTo(team: Team, reason: string, b: Ball) {
    if (this.phase !== 'rally') return;
    const fin = b.finisher && b.lastPlayer === team && (reason === 'floor' || reason === 'ace');
    const ace = reason === 'ace';
    const st = this.stats[team], lose = this.stats[1 - team];
    st.points++;
    if (ace) st.aces++;
    if (reason === 'out' || reason === 'net' || reason === 'touches') lose.errors++;
    if (fin) st.finishers++;
    st.longestRally = lose.longestRally = Math.max(st.longestRally, this.rallyTouches);
    const wp = this.players[team], lp = this.players[1 - team];
    this.gain(wp, ace ? 25 : 6);
    lp.combo = 0; lp.perfectStreak = 0;
    const res = this.sb.award(team);
    this.server = this.sb.server;
    this.lastPoint = { team, reason, finisher: fin };
    this.pendingSwitch = res.switchSides && !res.matchWon;
    this.pendingSetEnd = res.setWon;
    if (res.setWon) this.setsLost[1 - team]++;
    for (const x of this.balls) { x.alive = false; x.superKind = null; }
    this.balls = this.balls.filter((x) => !x.fake);
    for (const p of this.players) { p.charge = 0; p.armedT = 0; p.anim = p.id === team ? 'cheer' : 'sad'; p.animT = 0; }
    this.emit({ type: 'point', team, reason, finisher: fin, ace, x: b.x, y: b.y, value: this.rallyTouches });
    if (res.setWon) this.emit({ type: 'setEnd', team, value: this.sb.setHistory.length });
    if (res.matchWon) this.emit({ type: 'matchEnd', team });
    this.onPointHook?.(team, res.setWon, res.matchWon);
    this.setPhase('point', res.matchWon ? 3.2 : res.setWon ? 3.4 : fin ? 3.0 : 2.1);
  }

  /** Хук для сценариев (фазы босса и т.п.). */
  onPointHook?: (team: Team, setWon: boolean, matchWon: boolean) => void;

  private updateDeadBalls(dt: number) {
    for (const b of this.balls) {
      if (b.held) continue;
      b.vz -= C.G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.z <= C.BALL_R) {
        b.z = C.BALL_R;
        if (Math.abs(b.vz) > 1.2) { b.vz = -b.vz * 0.45; this.emit({ type: 'bounce', x: b.x, y: b.y, power: 0.2, kind: 'dead' }); } else b.vz = 0;
        b.vx *= 1 - Math.min(1, 3 * dt); b.vy *= 1 - Math.min(1, 3 * dt);
      }
      if (b.x * (b.x - b.vx * dt) < 0 && b.z < C.NET_H) { b.vx *= -0.3; b.x = -Math.sign(b.vx) * -0.06; }
    }
  }

  private afterPoint() {
    if (this.sb.over) { this.setPhase('matchEnd', 0); return; }
    this.powerups = []; this.penguins = this.penguins.filter((p) => p.role === 'helper');
    if (this.pendingSwitch) {
      for (const p of this.players) p.side = (-p.side) as -1 | 1;
      this.pendingSwitch = false;
      this.balls = [makeBall()];
      for (const p of this.players) { p.z = 0; p.vz = 0; p.action = 'idle'; }
      this.emit({ type: 'switch' });
      this.setPhase('switch', 1.5);
    } else {
      this.balls = [makeBall()];
      this.setPhase('preServe', 0.9);
    }
  }

  // ---------- бонусы и пингвины ----------
  private updateHazards(dt: number) {
    if (this.powerupsOn) {
      this.puTimer -= dt;
      if (this.puTimer <= 0 && this.powerups.length < 2) {
        this.puTimer = this.rng.range(7, 12);
        const side = this.rng.chance(0.5) ? -1 : 1;
        const pu: Powerup = {
          id: this.nextId++, kind: this.rng.pick(POWERUP_KINDS), t: 9, stolen: false,
          x: side * this.rng.range(1.5, 5), y: this.rng.range(-2.4, 2.4),
        };
        this.powerups.push(pu);
        this.emit({ type: 'powerupSpawn', kind: pu.kind, x: pu.x, y: pu.y });
        // иногда за бонусом выбегает пингвин-воришка
        if (this.penguinLevel > 0 && this.rng.chance(0.35)) this.spawnPenguin('thief', pu);
      }
      for (const pu of this.powerups) {
        pu.t -= dt;
        if (pu.stolen) continue;
        for (const p of this.players) {
          if (p.z < 0.4 && Math.hypot(p.x - pu.x, p.y - pu.y) < 0.75) { this.applyPowerup(p, pu.kind); pu.t = 0; break; }
        }
      }
      this.powerups = this.powerups.filter((p) => p.t > 0);
    }
    if (this.penguinLevel > 0) {
      this.pengTimer -= dt;
      if (this.pengTimer <= 0) {
        this.pengTimer = this.rng.range(9, 16) / this.penguinLevel;
        this.spawnPenguin('runner');
      }
    }
    for (const pg of this.penguins) {
      pg.t += dt;
      const dx = pg.tx - pg.x, dy = pg.ty - pg.y, d = Math.hypot(dx, dy);
      if (pg.role === 'helper') { this.updateHelper(pg, dt); continue; }
      if (d < 0.2) {
        if (pg.role === 'thief' && pg.carrying === 0) {
          const pu = this.powerups.find((u) => u.id === -pg.carrying || (Math.hypot(u.x - pg.x, u.y - pg.y) < 0.4 && !u.stolen));
          if (pu) { pu.stolen = true; pu.t = Math.min(pu.t, 3); pg.carrying = pu.id; this.emit({ type: 'penguin', kind: 'steal', x: pg.x, y: pg.y }); }
          pg.ty = pg.y < 0 ? -C.HALF_WID - 3 : C.HALF_WID + 3; pg.tx = pg.x + this.rng.range(-1, 1);
          if (!pu) pg.carrying = -1;
        } else pg.done = true;
        continue;
      }
      pg.x += (dx / d) * pg.speed * dt; pg.y += (dy / d) * pg.speed * dt;
      if (pg.carrying > 0) { const pu = this.powerups.find((u) => u.id === pg.carrying); if (pu) { pu.x = pg.x; pu.y = pg.y; } }
      // бегущий пингвин путается под ногами
      if (pg.role === 'runner') {
        for (const p of this.players) {
          if (this.penguinTarget !== -1 && p.id !== this.penguinTarget) continue;
          if (p.z < 0.3 && p.slowT <= 0 && Math.hypot(p.x - pg.x, p.y - pg.y) < 0.6) {
            p.slowT = 0.7; p.slowK = 0.45;
            this.emit({ type: 'penguin', kind: 'bump', player: p.id, x: pg.x, y: pg.y });
          }
        }
      }
    }
    if (this.penguins.some((p) => p.done)) this.penguins = this.penguins.filter((p) => !p.done);
  }

  private spawnPenguin(role: 'thief' | 'runner', pu?: Powerup) {
    const top = this.rng.chance(0.5);
    const y0 = top ? -C.HALF_WID - 3 : C.HALF_WID + 3;
    let x0: number, tx: number, ty: number;
    if (role === 'thief' && pu) { x0 = pu.x + this.rng.range(-1, 1); tx = pu.x; ty = pu.y; }
    else {
      // бегун пересекает половину площадки
      const side = this.penguinTarget !== -1 ? this.players[this.penguinTarget].side : this.rng.chance(0.5) ? -1 : 1;
      x0 = side * this.rng.range(1.2, 5); tx = side * this.rng.range(1.2, 5); ty = -y0;
    }
    this.penguins.push({ id: this.nextId++, x: x0, y: y0, tx, ty, speed: role === 'thief' ? 5.5 : 4.2, role, t: 0, carrying: 0, done: false, side: 0 });
    this.emit({ type: 'penguin', kind: 'spawn', x: x0, y: y0 });
  }

  /** Пингвин-помощник босса: стоит на его половине и иногда подбивает мяч вверх. */
  addHelper(team: Team) {
    const side = this.players[team].side;
    this.penguins.push({ id: this.nextId++, x: side * 4.6, y: this.rng.range(-2, 2), tx: side * 4.6, ty: 0, speed: 3.6, role: 'helper', t: 0, carrying: team, done: false, side });
  }
  clearHelpers() { this.penguins = this.penguins.filter((p) => p.role !== 'helper'); }

  private updateHelper(pg: Penguin, dt: number) {
    const team = pg.carrying as Team;
    const owner = this.players[team];
    pg.side = owner.side;
    const b = this.ball;
    let tx = owner.side * 4.6, ty = pg.y;
    if (b.alive && !b.held) {
      const land = predictLanding(b, this.env);
      if (land && land.x * owner.side > 0 && inCourt(land.x, land.y)) { tx = land.x; ty = land.y; }
    }
    tx = owner.side * clamp(tx * owner.side, 0.8, C.HALF_LEN);
    const dx = tx - pg.x, dy = ty - pg.y, d = Math.hypot(dx, dy);
    if (d > 0.1) { pg.x += (dx / d) * Math.min(d, pg.speed * dt); pg.y += (dy / d) * Math.min(d, pg.speed * dt); }
    // подбивает мяч, если хозяйка не успела (не чаще раза за владение и не суперудар)
    if (b.alive && !b.held && !b.superKind && b.z < 0.7 && b.vz < 0 && b.x * owner.side > 0 && Math.hypot(b.x - pg.x, b.y - pg.y) < 0.75
      && pg.t > 5 && (b.touchSide !== owner.side || b.touches < 3)) {
      pg.t = 0;
      if (b.touchSide !== owner.side) { b.touches = 0; b.touchSide = owner.side; }
      b.touches++; b.lastPlayer = team; b.isServe = false; b.rev++;
      const v = launchByApex({ x: b.x, y: b.y, z: b.z }, owner.side * 2.2, pg.y * 0.5, 4.2).v;
      b.vx = v.x; b.vy = v.y; b.vz = v.z;
      this.emit({ type: 'penguin', kind: 'save', x: pg.x, y: pg.y });
      this.emit({ type: 'touch', player: -1, kind: 'bump', quality: 'good', x: b.x, y: b.y, z: b.z, power: 0.3 });
    }
  }

  applyPowerup(p: PlayerState, kind: PowerupKind) {
    const o = this.opp(p);
    switch (kind) {
      case 'jump': p.buffJump = 10; break;
      case 'magnet': p.buffMagnet = 10; break;
      case 'speed': p.buffSpeed = 8; break;
      case 'fog': this.fogT[o.id] = 8; break;
      case 'crabs': this.crabsT[o.id] = 8; break;
      case 'double': {
        // второй мяч-сюрприз падает на половину соперника; он не приносит очко, но сбивает с толку
        const f = makeBall();
        f.held = false; f.fake = true; f.x = o.side * this.rng.range(2, 4.5); f.y = this.rng.range(-2, 2); f.z = 7; f.vz = -1;
        f.touchSide = p.side; f.lastPlayer = p.id;
        this.balls.push(f);
        break;
      }
    }
    this.emit({ type: 'powerup', player: p.id, kind, x: p.x, y: p.y });
  }
}

function triangle(t: number): number {
  const m = t % 2;
  return m <= 1 ? m : 2 - m;
}
