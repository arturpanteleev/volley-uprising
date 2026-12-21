import Phaser from 'phaser';
import { C } from '../sim/constants';
import type { MatchSim, PlayerState } from '../sim/match';
import { predictLanding, inCourt } from '../sim/ball';
import type { LevelDef, Look, Mood } from '../data/types';
import { Character, type Actor, type ActorState } from './character';
import { PenguinActor, PENGUIN_TEX_H, penguinTexture, type PenguinKind } from './penguin';
import { B } from './parts';
import { arenaTexture, ballTexture, buildNet, ensureFxTextures } from './arena';
import { proj, depthOf, PX_PER_M, GAME_W, GAME_H } from './iso';
import { label } from '../ui/kit';

export interface PFrame {
  x: number; y: number; z: number; face: number; side: number; st: ActorState;
  zone: boolean; armed: boolean; frozen: boolean; meterFull: boolean;
}
export interface BFrame { x: number; y: number; z: number; speed: number; fake: boolean; superKind: string | null; held: boolean; id: number; }
export interface Frame {
  p: [PFrame, PFrame];
  balls: BFrame[];
  powerups: { id: number; kind: string; x: number; y: number }[];
  penguins: { id: number; x: number; y: number; role: string; dir: number }[];
  icebergs: { x: number; y: number; r: number }[];
  fog: [number, number]; crabs: [number, number]; wave: number;
  time: number;
}

const ballIds = new WeakMap<object, number>();
let ballSeq = 1;

export function captureFrame(sim: MatchSim, celebrations: [string, string]): Frame {
  const pf = (p: PlayerState): PFrame => {
    const serving = sim.phase === 'serve' && sim.server === p.id;
    const sp = Math.hypot(p.vx, p.vy) / (C.PLAYER_SPEED * p.stats.speed);
    return {
      x: p.x, y: p.y, z: p.z, face: p.face, side: p.side,
      st: {
        action: p.action, anim: p.anim, animT: p.animT, speed: Math.min(1, sp), z: p.z, vz: p.vz, charge: p.charge,
        ready: sim.phase === 'rally' || (sim.phase === 'serve' && !serving), serving, celebration: celebrations[p.id], tired: p.stamina < 18,
      },
      zone: p.zoneT > 0, armed: p.armedT > 0, frozen: p.freezeT > 0, meterFull: p.meter >= 100,
    };
  };
  return {
    p: [pf(sim.players[0]), pf(sim.players[1])],
    balls: sim.balls.map((b) => {
      let id = ballIds.get(b); if (!id) { id = ballSeq++; ballIds.set(b, id); }
      return { x: b.x, y: b.y, z: b.z, speed: Math.hypot(b.vx, b.vy, b.vz), fake: b.fake, superKind: b.superKind, held: b.held, id };
    }),
    powerups: sim.powerups.map((u) => ({ id: u.id, kind: u.kind, x: u.x, y: u.y })),
    penguins: sim.penguins.map((g) => ({ id: g.id, x: g.x, y: g.y, role: g.role, dir: Math.sign(g.tx - g.x) || 1 })),
    icebergs: sim.icebergs.map((i) => ({ x: i.x, y: i.y, r: i.r })),
    fog: [sim.fogT[0], sim.fogT[1]], crabs: [sim.crabsT[0], sim.crabsT[1]], wave: sim.waveLevel, time: sim.time,
  };
}

const SUPER_COL: Record<string, number> = { fire: 0xff6a1a, comet: 0x8ad0ff, zigzag: 0xb565e0, tsunami: 0xe0c070, double: 0xff6fb5, lightning: 0xfff36a, ice: 0x9fe8ff, iceberg: 0x9fe8ff };
const TRAIL_TEX: Record<string, { key: string; tints: number[] }> = {
  sand: { key: 'fx_grain', tints: [0xf4dc9a, 0xe0bd6c] }, sparks: { key: 'fx_star', tints: [0xfff36a, 0xffa01a] }, flowers: { key: 'fx_flower', tints: [0xff8fc0, 0xffffff, 0xffd23a] },
  stars: { key: 'fx_star', tints: [0x9fe8ff, 0xffffff, 0xb565e0] }, ice: { key: 'fx_shard', tints: [0xcff4ff, 0x9fe8ff] },
};

export interface ViewOpts {
  level: LevelDef; looks: [Look | null, Look | null]; ballSkin: string; trail: string; quality: 'low' | 'medium' | 'high';
  posters: string[]; setBonus: boolean; bossKind?: PenguinKind;
}

/** Отрисовка мира матча по кадру симуляции: арена, персонажи, мяч с тенью, эффекты. */
export class WorldView {
  layer: Phaser.GameObjects.Container;
  actors: [Actor, Actor];
  private shadows: Phaser.GameObjects.Image[] = [];
  private balls = new Map<number, { img: Phaser.GameObjects.Image; sh: Phaser.GameObjects.Image; glow?: Phaser.GameObjects.Image; marker: Phaser.GameObjects.Image }>();
  private pus = new Map<number, Phaser.GameObjects.Image>();
  private pengs = new Map<number, PenguinActor>();
  private bergs: Phaser.GameObjects.Image[] = [];
  private crowd: { img: Phaser.GameObjects.Image; by: number; ph: number }[] = [];
  private crabs: Phaser.GameObjects.Image[] = [];
  private fogG: Phaser.GameObjects.Graphics; private waveG: Phaser.GameObjects.Graphics; private fxG: Phaser.GameObjects.Graphics;
  private ring: Phaser.GameObjects.Image; private ringTarget: Phaser.GameObjects.Image;
  private serveG: Phaser.GameObjects.Graphics;
  private auras: Phaser.GameObjects.Image[] = [];
  private em: Record<string, Phaser.GameObjects.Particles.ParticleEmitter> = {};
  private weather?: Phaser.GameObjects.Particles.ParticleEmitter;
  private q: number;
  private t = 0;
  excitement = 0;
  showMarker = false;
  ballAlphaGlare = false;
  private stepAcc = [0, 0];
  private spy: PenguinActor | null = null; private spyY = 0;
  private sandTint: number[];
  onStep?: (i: number) => void;

  constructor(private scene: Phaser.Scene, private o: ViewOpts) {
    ensureFxTextures(scene);
    const v = o.level.visual;
    this.q = o.quality === 'low' ? 0.35 : o.quality === 'medium' ? 0.7 : 1;
    this.sandTint = [v.sand, v.sandDark, 0xffffff];
    this.layer = scene.add.container(0, 0);
    const add = <T extends Phaser.GameObjects.GameObject>(g: T, depth: number): T => { (g as any).setDepth?.(depth); this.layer.add(g); return g; };
    add(scene.add.image(0, 0, arenaTexture(scene, o.level.id, v, o.posters)).setOrigin(0), 0);
    // тень на половине площадки (вечерний Пхукет)
    if (v.shade) { const g = scene.add.graphics(); const p = [proj(0, -C.HALF_WID - 3), proj(C.HALF_LEN + 3, -C.HALF_WID - 3), proj(C.HALF_LEN + 3, C.HALF_WID + 3), proj(0, C.HALF_WID + 3)]; g.fillStyle(0x1a1040, 0.38); g.fillPoints(p as any, true); add(g, 1); }
    this.waveG = add(scene.add.graphics(), 2);
    // зрители
    this.buildCrowd(add);
    for (const g of buildNet(scene, null, v.time === 'night' || v.time === 'aurora' ? 0xbff8ff : 0xffffff)) add(g, (g as any).depth);
    // пингвин-шпион подглядывает из кустов
    if (o.level.penguins > 0 && !o.level.penguinsHelpHero) {
      const p = proj(-8.3, -C.HALF_WID - 1.6);
      this.spy = new PenguinActor(scene, 'spy'); this.spy.setBaseScale(0.24); this.spy.root.setPosition(p.x, p.y + 8); this.spyY = p.y + 8;
      this.layer.add(this.spy.root); (this.spy.root as any).setDepth(11);
      add(scene.add.image(p.x, p.y + 2, 'bush').setScale(0.75), 12);
    }
    // игроки
    const mk = (i: 0 | 1): Actor => {
      const look = o.looks[i];
      let a: Actor;
      if (look) { a = new Character(scene, look); a.setBaseScale((PX_PER_M / B.P) * 1.3); }
      else { a = new PenguinActor(scene, o.bossKind ?? 'boss'); a.setBaseScale((PX_PER_M * 1.75) / PENGUIN_TEX_H); }
      this.layer.add(a.root);
      this.shadows.push(add(scene.add.image(0, 0, 'fx_shadow'), 3));
      this.auras.push(add(scene.add.image(0, 0, 'fx_ring').setBlendMode(Phaser.BlendModes.ADD).setVisible(false), 4));
      return a;
    };
    this.actors = [mk(0), mk(1)];
    this.ringTarget = add(scene.add.image(0, 0, 'fx_ring').setVisible(false).setAlpha(0.55), 5);
    this.ring = add(scene.add.image(0, 0, 'fx_ring').setVisible(false), 6);
    this.serveG = add(scene.add.graphics(), 7000);
    this.fogG = add(scene.add.graphics(), 6000);
    this.fxG = add(scene.add.graphics(), 6500);
    // частицы
    const P = (name: string, key: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = 5000) => {
      const e = scene.add.particles(0, 0, key, { emitting: false, ...cfg });
      this.em[name] = add(e, depth);
    };
    P('sand', 'fx_grain', { speed: { min: 40, max: 190 }, angle: { min: 200, max: 340 }, gravityY: 520, lifespan: { min: 260, max: 620 }, scale: { start: 0.9, end: 0.2 }, alpha: { start: 0.95, end: 0 }, tint: this.sandTint });
    P('spark', 'fx_star', { speed: { min: 80, max: 320 }, lifespan: { min: 220, max: 520 }, scale: { start: 0.7, end: 0 }, rotate: { min: 0, max: 360 }, blendMode: 'ADD' }, 7001);
    P('trail', 'fx_dot', { speed: 0, lifespan: 330, scale: { start: 1.5, end: 0.2 }, alpha: { start: 0.55, end: 0 }, blendMode: 'ADD' }, 4999);
    P('conf', 'fx_conf', { speed: { min: 120, max: 520 }, angle: { min: 220, max: 320 }, gravityY: 380, lifespan: { min: 1200, max: 2600 }, rotate: { min: 0, max: 720 }, scale: { min: 0.7, max: 1.4 }, tint: [0xff4d6d, 0xffc21a, 0x18c29c, 0x2f6ff0, 0xffffff, 0xd04fe0] }, 7002);
    P('shard', 'fx_shard', { speed: { min: 80, max: 300 }, gravityY: 500, lifespan: { min: 300, max: 700 }, scale: { start: 0.9, end: 0.1 }, rotate: { min: 0, max: 360 }, tint: [0xcff4ff, 0x9fe8ff, 0xffffff] });
    P('splash', 'fx_dot', { speed: { min: 60, max: 240 }, angle: { min: 220, max: 320 }, gravityY: 600, lifespan: { min: 250, max: 520 }, scale: { start: 0.8, end: 0.1 }, tint: [0xbff0ff, 0xffffff, 0x7fd8ff] });
    const tr = TRAIL_TEX[o.trail] ?? TRAIL_TEX.sand;
    P('step', tr.key, { speed: { min: 10, max: 70 }, angle: { min: 230, max: 310 }, gravityY: 260, lifespan: { min: 240, max: 520 }, scale: { start: tr.key === 'fx_grain' ? 0.8 : 0.5, end: 0.1 }, alpha: { start: 0.9, end: 0 }, tint: o.trail === 'sand' ? this.sandTint : tr.tints, blendMode: o.setBonus && o.trail !== 'sand' ? 'ADD' : 'NORMAL' }, 6);
    P('stepB', 'fx_grain', { speed: { min: 10, max: 60 }, angle: { min: 230, max: 310 }, gravityY: 260, lifespan: { min: 200, max: 420 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 0.8, end: 0 }, tint: this.sandTint }, 6);
    // погода
    if (this.q > 0.4) {
      if (v.weather === 'snow') this.weather = add(scene.add.particles(0, 0, 'fx_dot', { x: { min: -100, max: GAME_W }, y: -10, speedY: { min: 60, max: 140 }, speedX: { min: 20, max: 70 }, lifespan: 7000, scale: { min: 0.25, max: 0.6 }, alpha: 0.85, frequency: 90 / this.q }), 7100);
      if (v.weather === 'wind') { const w = o.level.env.wind ?? { x: 0, y: 1 }; const sx = (w.x + w.y * -0.28) * 260, sy = (w.y * 0.52 + w.x * 0.12) * 260;
        this.weather = add(scene.add.particles(0, 0, 'fx_dot', { x: { min: 0, max: GAME_W }, y: { min: 200, max: GAME_H }, speedX: sx, speedY: sy, lifespan: 900, scaleX: { start: 3.5, end: 1 }, scaleY: 0.18, alpha: { start: 0.5, end: 0 }, frequency: 120 / this.q }), 7100); }
      if (v.weather === 'spray') this.weather = add(scene.add.particles(0, 0, 'fx_dot', { x: { min: 0, max: GAME_W }, y: { min: 560, max: GAME_H }, speedY: { min: -160, max: -60 }, speedX: { min: -30, max: 30 }, gravityY: 300, lifespan: 800, scale: { start: 0.5, end: 0.1 }, tint: 0xcff4ff, alpha: { start: 0.8, end: 0 }, frequency: 160 / this.q }), 7100);
    }
    // общий оттенок времени суток
    if (v.ambient !== 0xffffff) add(scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W * 1.4, GAME_H * 1.4, v.ambient).setBlendMode(Phaser.BlendModes.MULTIPLY), 8000);
    if (v.weather === 'heat') { const r = add(scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W * 1.4, GAME_H * 1.4, 0xffb040, 0.07), 8001); scene.tweens.add({ targets: r, alpha: 0.14, duration: 1700, yoyo: true, repeat: -1 }); }
  }

  private buildCrowd(add: <T extends Phaser.GameObjects.GameObject>(g: T, d: number) => T) {
    const home = this.o.level.id === 'home';
    const tex = home ? penguinTexture(this.scene, 'soldier') : null;
    const n = this.q < 0.5 ? 14 : 26;
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
      const x = -8 + (16 * (i + (r ? 0.5 : 0))) / n, y = -C.HALF_WID - 3.3 - r * 0.7;
      const p = proj(x, y);
      const img = this.scene.add.image(p.x, p.y, tex ?? 'crowd_' + ((i * 7 + r * 3) % 6)).setOrigin(0.5, 1);
      img.setScale(tex ? 0.22 : 0.8);
      add(img, 10 - r);
      this.crowd.push({ img, by: p.y, ph: i * 0.45 + r });
    }
  }

  /** Заменяет зрителей-пингвинов на людей (финал: пропагандист перешёл на сторону героини). */
  setMood(i: 0 | 1, m: Mood | null) { this.actors[i].setMood(m); }

  // ---------- кадр ----------
  render(f: Frame, dt: number, human: [boolean, boolean], sim?: MatchSim) {
    this.t += dt;
    // игроки
    for (const i of [0, 1] as const) {
      const p = f.p[i], a = this.actors[i];
      const g = proj(p.x, p.y, 0), s = proj(p.x, p.y, p.z);
      a.root.setPosition(s.x, s.y);
      (a.root as any).setDepth(depthOf(p.x, p.y));
      a.setFacing(p.st.action === 'idle' && (p.st.anim === 'cheer' || p.st.anim === 'sad') ? -p.side : p.face);
      a.update(dt, p.st);
      a.root.setAlpha(p.frozen ? 0.85 : 1);
      this.shadows[i].setPosition(g.x, g.y + 2).setScale(1.1 / (1 + p.z * 0.25), 0.9 / (1 + p.z * 0.25)).setAlpha(0.8 / (1 + p.z * 0.4));
      const au = this.auras[i];
      const on = p.zone || p.armed || p.meterFull || p.frozen;
      au.setVisible(on);
      if (on) au.setPosition(g.x, g.y).setScale(0.62 + Math.sin(this.t * 9) * 0.05, 0.3).setTint(p.frozen ? 0x9fe8ff : p.armed ? 0xff5a2a : p.zone ? 0x62ffb0 : 0xffd23a).setAlpha(p.armed ? 1 : 0.7);
      // следы
      if (p.st.action === 'run' && p.z <= 0) {
        this.stepAcc[i] += dt * (0.6 + p.st.speed);
        if (this.stepAcc[i] > 0.2) { this.stepAcc[i] = 0; this.em[i === 0 ? 'step' : 'stepB'].emitParticleAt(g.x, g.y, Math.ceil(2 * this.q)); this.onStep?.(i); }
      }
    }
    // мячи
    const seen = new Set<number>();
    for (const b of f.balls) {
      seen.add(b.id);
      let v = this.balls.get(b.id);
      if (!v) {
        const img = this.scene.add.image(0, 0, ballTexture(this.scene, this.o.ballSkin)).setScale(0.42);
        const sh = this.scene.add.image(0, 0, 'fx_shadow').setDepth(4);
        const marker = this.scene.add.image(0, 0, 'fx_ring').setDepth(5).setVisible(false).setTint(0xff4d6d);
        this.layer.add([sh, marker, img]);
        v = { img, sh, marker };
        if (this.o.level.visual.glowBall) { v.glow = this.scene.add.image(0, 0, 'fx_dot').setBlendMode(Phaser.BlendModes.ADD).setScale(4.5).setTint(0x9ff8ff).setDepth(8002); this.layer.add(v.glow); }
        this.balls.set(b.id, v);
      }
      const s = proj(b.x, b.y, b.z), g = proj(b.x, b.y, 0);
      v.img.setPosition(s.x, s.y).setDepth(depthOf(b.x, b.y) + 0.6).setRotation(v.img.rotation + b.speed * dt * 0.5 * (b.held ? 0 : 1));
      v.img.setAlpha(b.fake ? 0.92 : 1);
      // слепящий песок: высоко в зените мяч бледнеет
      if (this.ballAlphaGlare && b.z > 3.6) v.img.setAlpha(Math.max(0.22, 1 - (b.z - 3.6) * 0.6));
      const k = 1 / (1 + b.z * 0.16);
      v.sh.setPosition(g.x, g.y + 1).setScale(0.55 * k, 0.5 * k).setAlpha(0.95 * (0.45 + 0.55 * k));
      v.glow?.setPosition(s.x, s.y);
      if (b.superKind) v.img.setTint(SUPER_COL[b.superKind] ?? 0xffffff); else v.img.clearTint();
      // шлейф
      if (!b.held && (b.speed > 11 || b.superKind)) {
        const e = this.em.trail;
        e.setParticleTint(b.superKind ? SUPER_COL[b.superKind] ?? 0xffffff : 0xffffff);
        e.emitParticleAt(s.x, s.y, b.superKind ? Math.ceil(3 * this.q) : 1);
        if (b.superKind === 'ice' && Math.random() < 0.5 * this.q) this.em.shard.emitParticleAt(s.x, s.y, 1);
        if (b.superKind === 'fire' && Math.random() < 0.7 * this.q) { this.em.spark.setParticleTint(0xff8a1a); this.em.spark.emitParticleAt(s.x, s.y, 1); }
      }
      // маркер приземления
      let showM = false;
      if (this.showMarker && sim && !b.held && sim.phase === 'rally') {
        const sb = sim.balls.find((x) => ballIds.get(x) === b.id);
        const land = sb ? predictLanding(sb, sim.env) : null;
        if (land && sb && sb.alive) {
          const side = land.x < 0 ? -1 : 1;
          const hum = (sim.players[0].side === side && human[0]) || (sim.players[1].side === side && human[1]);
          if (hum) { const m = proj(land.x, land.y, 0); v.marker.setPosition(m.x, m.y).setScale(0.3 + Math.min(1, land.t) * 0.25, (0.3 + Math.min(1, land.t) * 0.25) * 0.5).setTint(inCourt(land.x, land.y) ? 0xff4d6d : 0x9aa6b4).setAlpha(0.85); showM = true; }
        }
      }
      v.marker.setVisible(showM);
    }
    for (const [id, v] of this.balls) if (!seen.has(id)) { v.img.destroy(); v.sh.destroy(); v.glow?.destroy(); v.marker.destroy(); this.balls.delete(id); }

    // бонусы
    const ps = new Set<number>();
    for (const u of f.powerups) {
      ps.add(u.id);
      let im = this.pus.get(u.id);
      if (!im) { im = this.scene.add.image(0, 0, 'pu_' + u.kind).setScale(0.1); this.layer.add(im); this.pus.set(u.id, im); this.scene.tweens.add({ targets: im, scale: 0.62, duration: 260, ease: 'Back.out' }); }
      const p = proj(u.x, u.y, 0.35 + Math.sin(this.t * 4 + u.id) * 0.08);
      im.setPosition(p.x, p.y).setDepth(depthOf(u.x, u.y));
    }
    for (const [id, im] of this.pus) if (!ps.has(id)) { im.destroy(); this.pus.delete(id); }
    // пингвины
    const gs = new Set<number>();
    for (const g of f.penguins) {
      gs.add(g.id);
      let a = this.pengs.get(g.id);
      if (!a) { a = new PenguinActor(this.scene, this.o.level.penguinsHelpHero ? 'local' : g.role === 'thief' ? 'spy' : 'soldier'); a.setBaseScale((PX_PER_M * 0.78) / PENGUIN_TEX_H); this.layer.add(a.root); this.pengs.set(g.id, a); }
      const p = proj(g.x, g.y);
      const prevX = a.root.x;
      a.root.setPosition(p.x, p.y); (a.root as any).setDepth(depthOf(g.x, g.y));
      const moving = Math.abs(p.x - prevX) > 0.05;
      if (moving) a.setFacing(p.x - prevX);
      a.update(dt, { action: moving ? 'run' : 'idle', anim: '', animT: 9, speed: 0.8, z: 0, vz: 0, charge: 0, ready: g.role === 'helper', serving: false });
    }
    for (const [id, a] of this.pengs) if (!gs.has(id)) { a.destroy(); this.pengs.delete(id); }
    // айсберги
    while (this.bergs.length < f.icebergs.length) { const im = this.scene.add.image(0, 0, 'fx_iceberg').setOrigin(0.5, 0.92); this.layer.add(im); this.bergs.push(im); im.setScale(0.1); this.scene.tweens.add({ targets: im, scale: 0.95, duration: 300, ease: 'Back.out' }); }
    while (this.bergs.length > f.icebergs.length) this.bergs.pop()!.destroy();
    f.icebergs.forEach((ib, i) => { const p = proj(ib.x, ib.y); this.bergs[i].setPosition(p.x, p.y + 14).setDepth(depthOf(ib.x, ib.y)); });

    // туман, волна, крабы
    this.fogG.clear(); this.waveG.clear();
    for (const i of [0, 1] as const) {
      if (f.fog[i] > 0) {
        const s = f.p[i].side, a = Math.min(1, f.fog[i]) * 0.5;
        for (let k = 0; k < 9; k++) { const x = s * (0.8 + ((k * 1.7) % 6)), y = -2.6 + ((k * 2.3) % 5.4) + Math.sin(this.t * 0.8 + k) * 0.4; const p = proj(x, y, 0.8); this.fogG.fillStyle(0xf4f8ff, a * 0.5); this.fogG.fillEllipse(p.x + Math.sin(this.t + k) * 14, p.y, 230, 110); }
      }
      const want = f.crabs[i] > 0 ? 5 : 0;
      const mine = this.crabs.filter((c) => c.getData('team') === i);
      if (mine.length < want) for (let k = mine.length; k < want; k++) { const c = this.scene.add.image(0, 0, 'fx_crab').setData('team', i).setData('k', k); this.layer.add(c); this.crabs.push(c); }
      if (want === 0 && mine.length) { mine.forEach((c) => c.destroy()); this.crabs = this.crabs.filter((c) => c.getData('team') !== i); }
      for (const c of this.crabs) if (c.getData('team') === i) { const k = c.getData('k') as number; const x = f.p[i].side * (1.2 + k * 0.95 + Math.sin(this.t * 2 + k) * 0.5), y = Math.sin(this.t * 1.3 + k * 2.1) * 2.5; const p = proj(x, y); c.setPosition(p.x, p.y).setDepth(depthOf(x, y)).setScale(0.8, 0.8 + Math.sin(this.t * 14 + k) * 0.06); }
    }
    if (f.wave > 0.02) {
      const yy = C.HALF_WID + 2.6 - f.wave * 4.2;
      const p = [proj(-9.5, yy + Math.sin(this.t * 2) * 0.1), proj(9.5, yy + Math.cos(this.t * 2) * 0.1), proj(9.5, C.HALF_WID + 4), proj(-9.5, C.HALF_WID + 4)];
      this.waveG.fillStyle(0x7fe0ff, 0.42); this.waveG.fillPoints(p as any, true);
      this.waveG.lineStyle(5, 0xffffff, 0.8); this.waveG.lineBetween(p[0].x, p[0].y, p[1].x, p[1].y);
    }
    if (this.spy) { this.spy.root.y = this.spyY - Math.max(0, Math.sin(this.t * 0.7)) * 30 + 26; this.spy.update(dt, { action: 'idle', anim: '', animT: 9, speed: 0, z: 0, vz: 0, charge: 0, ready: false, serving: false }); }
    // зрители
    this.excitement = Math.max(0, this.excitement - dt * 0.45);
    const ex = this.excitement;
    for (const c of this.crowd) c.img.y = c.by - Math.abs(Math.sin(this.t * (3 + ex * 5) + c.ph * (ex > 1.2 ? 0.5 : 2))) * (2 + ex * 9);
    if (ex > 0.9 && Math.random() < 0.25 * this.q) { const c = this.crowd[Math.floor(Math.random() * this.crowd.length)]; this.flashAt(c.img.x, c.by - 34); }

    // кольцо тайминга и шкала подачи
    this.ring.setVisible(false); this.ringTarget.setVisible(false); this.serveG.clear();
    if (sim) {
      for (const i of [0, 1] as const) {
        if (!human[i]) continue;
        const pl = sim.players[i];
        const h = sim.contactHint(pl);
        if (h && h.dt < 1.1 && h.dist < 3.2) {
          const air = pl.z > 0.25;
          const g = proj(pl.x, pl.y, air ? pl.z + 1.2 : 0);
          const a = pl.assist;
          const col = h.dt <= 0.075 * a + 0.02 ? 0xffe14a : h.dt <= 0.17 * a + 0.02 ? 0x7dff8a : 0xffffff;
          const sc = 0.42 + Math.max(0, h.dt) * 1.25;
          this.ringTarget.setVisible(true).setPosition(g.x, g.y).setScale(0.42, 0.21).setTint(h.dist < C.REACH ? 0xffffff : 0xff6a6a);
          this.ring.setVisible(true).setPosition(g.x, g.y).setScale(sc, sc * 0.5).setTint(col).setAlpha(Math.min(1, 1.3 - h.dt));
        }
        if (sim.phase === 'serve' && sim.server === i) {
          const p = proj(pl.x, pl.y, 2.3); const x = p.x - 46 * pl.side * -1, y = p.y;
          const g = this.serveG; const H = 84;
          g.fillStyle(0x0b2436, 0.75); g.fillRoundedRect(x - 9, y - H / 2 - 4, 18, H + 8, 6);
          g.fillStyle(0x3fb85a, 1); g.fillRect(x - 6, y + H / 2 - H * 0.9, 12, H * 0.18);
          g.fillStyle(0xff4d6d, 1); g.fillRect(x - 6, y - H / 2, 12, H * 0.1);
          g.fillStyle(0xffffff, 1); g.fillRect(x - 12, y + H / 2 - H * pl.charge - 2, 24, 4);
        }
      }
    }
    this.layer.sort('depth');
  }

  // ---------- эффекты ----------
  sandPuff(x: number, y: number, amount = 1) { const p = proj(x, y); this.em.sand.emitParticleAt(p.x, p.y, Math.ceil(14 * amount * this.q)); }
  splash(x: number, y: number) { const p = proj(x, y); this.em.splash.emitParticleAt(p.x, p.y, Math.ceil(16 * this.q)); }
  shards(x: number, y: number, z: number, n = 14) { const p = proj(x, y, z); this.em.shard.emitParticleAt(p.x, p.y, Math.ceil(n * this.q)); }
  sparks(x: number, y: number, z: number, color = 0xffe14a, n = 12) { const p = proj(x, y, z); this.em.spark.setParticleTint(color); this.em.spark.emitParticleAt(p.x, p.y, Math.ceil(n * this.q)); }
  confetti(n = 90) { for (let i = 0; i < 5; i++) this.em.conf.emitParticleAt(140 + i * 250, GAME_H * 0.55 + Math.random() * 80, Math.ceil((n / 5) * this.q)); }
  flashAt(x: number, y: number) {
    const s = this.scene.add.image(x, y, 'fx_star').setBlendMode(Phaser.BlendModes.ADD).setScale(0.2).setDepth(7500);
    this.layer.add(s);
    this.scene.tweens.add({ targets: s, scale: 1.1, alpha: 0, angle: 60, duration: 220, onComplete: () => s.destroy() });
  }
  ringBurst(x: number, y: number, z: number, color: number, size = 1) {
    const p = proj(x, y, z);
    const r = this.scene.add.image(p.x, p.y, 'fx_ring').setTint(color).setScale(0.1).setBlendMode(Phaser.BlendModes.ADD).setDepth(7400);
    this.layer.add(r);
    this.scene.tweens.add({ targets: r, scale: size, alpha: 0, duration: 340, ease: 'Cubic.out', onComplete: () => r.destroy() });
  }
  bolt(x: number, y: number) {
    const p = proj(x, y, 0);
    const b = this.scene.add.image(p.x, p.y, 'fx_bolt').setOrigin(0.5, 1).setScale(1.3, 3.4).setTint(0xfff36a).setBlendMode(Phaser.BlendModes.ADD).setDepth(7600);
    this.layer.add(b);
    this.scene.tweens.add({ targets: b, alpha: 0, duration: 260, onComplete: () => b.destroy() });
  }
  floatText(x: number, y: number, z: number, text: string, color = 0xffffff, size = 30) {
    const p = proj(x, y, z);
    const t = label(this.scene, Phaser.Math.Clamp(p.x, 90, GAME_W - 90), Math.max(110, p.y), text, size, color).setDepth(7800).setScale(0.3);
    this.layer.add(t);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.out' });
    this.scene.tweens.add({ targets: t, y: t.y - 54, alpha: 0, delay: 520, duration: 480, onComplete: () => t.destroy() });
  }
  /** Сдувает пингвинов с площадки (добивание в финале). */
  blowPenguins() {
    for (const c of this.crowd) if (c.img.texture.key.startsWith('pg_')) this.scene.tweens.add({ targets: c.img, x: c.img.x + (Math.random() - 0.5) * 900, y: c.img.y - 500 - Math.random() * 300, angle: 720, duration: 1300, ease: 'Cubic.in' });
    for (const a of this.pengs.values()) this.scene.tweens.add({ targets: a.root, y: a.root.y - 700, angle: 900, duration: 1200 });
  }
  destroy() { this.layer.destroy(); }
}
