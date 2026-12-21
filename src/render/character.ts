import Phaser from 'phaser';
import type { Look, Mood } from '../data/types';
import { B, ensureBodyTextures, faceTexture, FACE_ORIGIN, HAIR_ORIGIN, HAIR_TAIL, ACC_ORIGIN, type FaceState } from './parts';
import { shade, mix } from './draw';

const D2R = Math.PI / 180;

/** Поза: углы в градусах «вперёд» (по направлению взгляда), как удобно аниматору. */
export interface Pose {
  lean: number; head: number; root: number; lift: number; crouch: number;
  sN: number; eN: number; sF: number; eF: number;   // плечо/локоть ближней и дальней руки
  hN: number; kN: number; hF: number; kF: number;   // бедро/колено
  bob: number;
}
const zeroPose = (): Pose => ({ lean: 0, head: 0, root: 0, lift: 0, crouch: 0, sN: 0, eN: 0, sF: 0, eF: 0, hN: 0, kN: 0, hF: 0, kF: 0, bob: 0 });

/** Что рисуем: общий интерфейс для людей и пингвинов. */
export interface ActorState {
  action: 'idle' | 'run' | 'jump' | 'dive' | 'down';
  anim: string; animT: number;
  speed: number;       // 0..1 доля от макс. скорости
  z: number; vz: number;
  charge: number;
  ready: boolean;      // стойка готовности (идёт розыгрыш)
  serving: boolean;
  celebration?: string;
  tired?: boolean;
}
export const idleActor = (): ActorState => ({ action: 'idle', anim: '', animT: 9, speed: 0, z: 0, vz: 0, charge: 0, ready: false, serving: false });

export interface Actor {
  root: Phaser.GameObjects.Container;
  update(dt: number, s: ActorState): void;
  setMood(m: Mood | null): void;
  setFacing(dir: number): void;
  setBaseScale(s: number): void;
  destroy(): void;
}

export const CELEBRATIONS = ['fist', 'dance', 'wink', 'highfive', 'spin', 'flex', 'wave', 'heart', 'shimmy', 'moonwalk'] as const;
export type CelebrationId = (typeof CELEBRATIONS)[number];

const BUILD = {
  slim: { limb: 0.88, torso: 0.9, arm: 0.86 },
  athletic: { limb: 1, torso: 1, arm: 1 },
  muscular: { limb: 1.15, torso: 1.08, arm: 1.22 },
  solid: { limb: 1.24, torso: 1.2, arm: 1.16 },
};

type Img = Phaser.GameObjects.Image;

export class Character implements Actor {
  root: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Container;
  private look!: Look;
  private img: Record<string, Img | undefined> = {};
  private pose: Pose = zeroPose();
  private t = Math.random() * 10;
  private blinkT = 2 + Math.random() * 3;
  private mood: Mood | null = null;
  private faceState: FaceState = 'neutral';
  private facing = 1;
  private baseScale = 1;
  private tailAng = 0; private tailVel = 0;
  private lastX = 0;
  private runPhase = 0;
  /** Доп. поворот причёски при вращении модели в гардеробе. */
  constructor(private scene: Phaser.Scene, look: Look) {
    ensureBodyTextures(scene);
    this.root = scene.add.container(0, 0);
    this.body = scene.add.container(0, 0);
    this.root.add(this.body);
    this.setLook(look);
  }

  setLook(look: Look) {
    this.look = JSON.parse(JSON.stringify(look));
    this.body.removeAll(true);
    this.img = {};
    const l = this.look, o = l.outfit, sc = this.scene;
    const skinN = l.skin, skinF = shade(l.skin, -0.13);
    const add = (name: string, key: string, ox: number, oy: number, tint?: number): Img => {
      const im = sc.add.image(0, 0, key).setOrigin(ox, oy);
      if (tint !== undefined) im.setTint(tint);
      this.body.add(im); this.img[name] = im; return im;
    };
    const dark = (c: number) => shade(c, -0.13);
    const tail = HAIR_TAIL[l.hair];
    const hairTint = (im: Img) => im.setTint(l.hairColor, l.hairColor, l.hairColor2, l.hairColor2);

    // порядок добавления = порядок отрисовки
    if (sc.textures.exists(`hair_${l.hair}_b`)) hairTint(add('hairB', `hair_${l.hair}_b`, HAIR_ORIGIN.x, HAIR_ORIGIN.y));
    if (tail?.far) hairTint(add('tailF', `hair_${l.hair}_t`, 0.25, 0.04)).setAlpha(1);
    // дальняя рука
    add('uaF', 'b_uarm', 0.5, 12 / 66, skinF);
    if (o.top === 'rashguard') add('slF', 'c_sleeve', 0.5, 12 / 66, dark(o.topColor));
    add('faF', 'b_farm', 0.5, 10 / 72, skinF);
    // ноги
    const botCol = o.top === 'onePiece' ? o.topColor : o.bottomColor;
    for (const s of ['F', 'N'] as const) {
      const sk = s === 'F' ? skinF : skinN;
      add('th' + s, 'b_thigh', 0.5, 14 / 92, sk);
      if (o.top !== 'onePiece' && (o.bottom === 'shorts' || o.bottom === 'boyShorts')) add('thc' + s, 'c_thigh_' + o.bottom, 0.5, 14 / 92, s === 'F' ? dark(botCol) : botCol);
      if (s === 'N' && (o.tape === 'knee' || o.tape === 'both')) add('tapeK', 'c_tape_knee', 0.5, 14 / 92, o.tapeColor);
      add('sh' + s, 'b_shin', 22 / 64, 12 / 96, sk);
      if (o.shoes !== 'barefoot') add('shoe' + s, 'c_' + o.shoes, 22 / 64, 12 / 96, s === 'F' ? dark(o.shoesColor) : o.shoesColor);
    }
    // торс
    add('pelvis', 'b_pelvis', 0.5, 8 / 50, skinN);
    const botKey = o.top === 'onePiece' ? 'bikiniBottom' : o.bottom;
    add('bot', 'c_bot_' + botKey, 0.5, 8 / 70, botCol);
    add('chest', 'b_chest', 0.5, 62 / 70, skinN);
    add('top', 'c_top_' + o.top, 0.5, 62 / 70, o.topColor);
    // голова
    add('face', faceTexture(sc, l, 'neutral'), FACE_ORIGIN.x, FACE_ORIGIN.y);
    hairTint(add('hairF', `hair_${l.hair}_f`, HAIR_ORIGIN.x, HAIR_ORIGIN.y));
    if (tail) hairTint(add('tailN', `hair_${l.hair}_t`, 0.25, 0.04));
    if (o.glasses !== 'none') add('glasses', 'gl_' + o.glasses, ACC_ORIGIN.x, ACC_ORIGIN.y, o.glassesColor);
    if (o.hat !== 'none') add('hat', 'hat_' + o.hat, ACC_ORIGIN.x, ACC_ORIGIN.y, o.hatColor);
    // ближняя рука
    add('uaN', 'b_uarm', 0.5, 12 / 66, skinN);
    if (o.top === 'rashguard') add('slN', 'c_sleeve', 0.5, 12 / 66, o.topColor);
    if (o.tape === 'shoulder' || o.tape === 'both') add('tapeS', 'c_tape_shoulder', 0.5, 12 / 66, o.tapeColor);
    add('faN', 'b_farm', 0.5, 10 / 72, skinN);
    if (o.bracelet !== 'none') add('br', 'c_br_' + o.bracelet, 0.5, 10 / 72, o.braceletColor);
    this.faceState = 'neutral';
    this.layout(0);
    this.applyScale();
  }

  getLook(): Look { return this.look; }
  setMood(m: Mood | null) { this.mood = m; }
  setFacing(dir: number) { if (dir !== 0) { this.facing = dir > 0 ? 1 : -1; this.applyScale(); } }
  setBaseScale(s: number) { this.baseScale = s; this.applyScale(); }
  private applyScale() {
    const s = this.baseScale * this.look.height;
    this.root.setScale(s * this.facing, s);
  }
  /** Высота персонажа в пикселях текстуры (до масштаба). */
  static readonly HEIGHT = B.SH + B.TH + B.FOOT + B.PV + B.CH + B.HEAD * 2 + 4;

  destroy() { this.root.destroy(); }

  // ---------- позы ----------
  private target(s: ActorState): { p: Pose; rate: number; face: FaceState } {
    const p = zeroPose();
    let rate = 14;
    let face: FaceState = 'neutral';
    const t = this.t;
    const a = s.anim, at = s.animT;
    const hitAnim = at < 0.32;
    // базовая стойка
    p.sN = -14 + Math.sin(t * 1.7) * 3; p.eN = 20; p.sF = 16 - Math.sin(t * 1.7) * 3; p.eF = 16; p.hN = 7; p.hF = -7; p.kN = 3; p.kF = 8;
    p.bob = Math.sin(t * 2.4) * 1.2;

    if (s.action === 'dive') {
      p.root = 78; p.lift = -0.72; p.sN = 165; p.sF = 150; p.eN = 4; p.eF = 4; p.hN = -8; p.hF = 6; p.kN = 12; p.kF = 30; p.head = -35;
      rate = 30; face = 'effort';
    } else if (s.action === 'down') {
      p.root = 84; p.lift = -0.83; p.sN = 120; p.sF = 100; p.eN = 60; p.eF = 70; p.hN = 0; p.hF = 14; p.kN = 20; p.kF = 50; p.head = -30;
      rate = 16; face = 'blink';
    } else if (s.action === 'jump' || s.z > 0.05) {
      const up = s.vz > 0;
      p.hN = up ? 22 : 8; p.kN = up ? 50 : 22; p.hF = up ? -12 : -8; p.kF = up ? 70 : 34;
      p.sN = 150; p.eN = 26; p.sF = 138; p.eF = 30; p.lean = -6;
      rate = 22;
      if (s.charge > 0.02) { p.sN = 205; p.eN = 95; p.sF = 120; p.eF = 12; p.lean = -16; face = 'effort'; }
    } else if (s.action === 'run') {
      this.runPhase += 0; // фаза обновляется в update
      const ph = this.runPhase, k = 0.55 + 0.45 * s.speed;
      p.hN = Math.sin(ph) * 46 * k; p.hF = -Math.sin(ph) * 46 * k;
      p.kN = 18 + Math.max(0, Math.cos(ph)) * 70 * k; p.kF = 18 + Math.max(0, -Math.cos(ph)) * 70 * k;
      p.sN = -Math.sin(ph) * 42 * k; p.sF = Math.sin(ph) * 42 * k; p.eN = 70; p.eF = 70;
      p.lean = 12 * k; p.bob = Math.abs(Math.sin(ph)) * 4; rate = 40;
      if (s.charge > 0.02) { p.sN = -60; p.eN = 60; }
    } else if (s.ready) {
      p.crouch = 0.14; p.lean = 16; p.sN = 38; p.eN = 34; p.sF = 30; p.eF = 34; p.hN = 34; p.kN = 52; p.hF = 10; p.kF = 44;
      p.bob = Math.sin(t * 5) * 1.4;
      if (s.charge > 0.02) { p.sN = -50 - s.charge * 30; p.eN = 50; p.lean = 4; face = 'effort'; }
    }
    if (s.serving && s.action !== 'jump') {
      p.sF = 60; p.eF = 40; p.sN = 10 + s.charge * -70; p.eN = 30 + s.charge * 50; p.lean = -s.charge * 10;
      if (s.charge > 0.05) face = 'effort';
    }

    // разовые анимации касаний
    if (hitAnim && s.action !== 'dive' && s.action !== 'down') {
      const k = at / 0.32;
      rate = 34; face = 'effort';
      switch (a) {
        case 'bump': case 'lob': case 'dig':
          p.sN = 40 + k * 28; p.sF = 36 + k * 28; p.eN = 4; p.eF = 4; p.lean = 20 - k * 10; p.crouch = 0.16 * (1 - k); p.hN = 30; p.kN = 46; p.hF = 8; p.kF = 40;
          break;
        case 'set':
          p.sN = 150 + k * 22; p.sF = 144 + k * 22; p.eN = 60 * (1 - k); p.eF = 60 * (1 - k); p.lean = -6; p.head = -18; p.crouch = 0.08 * (1 - k);
          break;
        case 'spike': case 'serve': case 'tip':
          p.sN = k < 0.35 ? 200 : 200 - (k - 0.35) / 0.65 * 150; p.eN = k < 0.35 ? 60 : 8; p.sF = 60; p.eF = 20; p.lean = k < 0.35 ? -14 : 22;
          break;
        case 'shot':
          p.sN = -50 + k * 170; p.eN = 30 * (1 - k); p.lean = 10; p.sF = 20;
          break;
        case 'block':
          p.sN = 176; p.sF = 170; p.eN = 2; p.eF = 2; p.lean = 4;
          break;
        case 'whiff':
          p.sN = 60 + Math.sin(k * 6) * 40; p.eN = 20; face = 'surprised';
          break;
      }
    } else if (a === 'rise' && at < 0.3) { p.crouch = 0.25 * (1 - at / 0.3); p.lean = 30 * (1 - at / 0.3); }
    else if (a === 'block' && s.z > 0.05) { p.sN = 176; p.sF = 170; p.eN = 2; p.eF = 2; }

    // празднования и досада
    if (a === 'cheer' && s.action === 'idle' && s.z <= 0) {
      face = 'happy'; rate = 20;
      const c = s.celebration ?? 'fist';
      const w = Math.sin(at * 9), w2 = Math.sin(at * 4.5);
      switch (c) {
        case 'dance': p.sN = 120 + w * 40; p.sF = 120 - w * 40; p.eN = 50; p.eF = 50; p.hN = w * 14; p.hF = -w * 14; p.kN = 20 + w * 14; p.kF = 20 - w * 14; p.lean = w2 * 8; p.bob = Math.abs(w) * 5; break;
        case 'wink': p.sN = -30; p.eN = 110; p.sF = 30; p.eF = 20; p.lean = -4 + w2 * 5; p.head = 8 + w2 * 6; face = 'wink'; p.hN = 10; p.kN = 16; break;
        case 'highfive': p.sN = 165 + Math.max(0, w) * 12; p.eN = 6; p.sF = 0; p.lift = Math.max(0, Math.sin(at * 7)) * 0.1; break;
        case 'spin': p.sN = 95; p.sF = 95; p.eN = 0; p.eF = 0; p.bob = 3; break;
        case 'flex': p.sN = 92; p.eN = 118 + w * 8; p.sF = 92; p.eF = 118 - w * 8; p.lean = -5; face = 'smug'; break;
        case 'wave': p.sN = 160; p.eN = 25 + w * 30; p.sF = -4; break;
        case 'heart': p.sN = 150; p.eN = 96; p.sF = 150; p.eF = 96; p.head = w2 * 7; p.bob = Math.abs(w2) * 3; break;
        case 'shimmy': p.sN = 24 + w * 22; p.sF = 24 - w * 22; p.eN = 80; p.eF = 80; p.lean = w * 5; p.head = w2 * 8; p.bob = Math.abs(w) * 2.5; face = 'wink'; break;
        case 'moonwalk': p.hN = w * 30; p.hF = -w * 30; p.kN = 12 + Math.max(0, w) * 40; p.kF = 12 + Math.max(0, -w) * 40; p.sN = -w * 30; p.sF = w * 30; p.eN = 40; p.eF = 40; p.lean = -8; face = 'smug'; break;
        default: p.sN = 150 + w * 20; p.eN = 70 - w * 30; p.sF = 40; p.eF = 90; p.lift = Math.max(0, Math.sin(at * 6)) * 0.16; p.kN = 20; p.kF = 20;
      }
    } else if (a === 'sad' && s.action === 'idle') {
      face = 'sad'; rate = 8;
      const w = Math.sin(at * 7);
      p.lean = 14; p.head = 22; p.sN = 6; p.sF = 0; p.eN = 6; p.eF = 6;
      if (at > 0.9 && at < 2) { p.sN = 20 + w * 14; p.eN = 96; p.head = 14; } // отряхивает песок
    }
    if (s.tired && face === 'neutral') face = 'sad';
    return { p, rate, face };
  }

  update(dt: number, s: ActorState) {
    this.t += dt;
    if (s.action === 'run') this.runPhase += dt * (7 + 7 * s.speed);
    const { p, rate, face } = this.target(s);
    const k = Math.min(1, rate * dt);
    const cur = this.pose;
    (Object.keys(cur) as (keyof Pose)[]).forEach((key) => { cur[key] += (p[key] - cur[key]) * k; });
    // лицо
    this.blinkT -= dt;
    let fs: FaceState = this.mood ?? face;
    if (this.blinkT < 0.12 && (fs === 'neutral' || fs === 'smug' || fs === 'sad')) fs = 'blink';
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3.5;
    if (fs !== this.faceState) { this.faceState = fs; this.img.face?.setTexture(faceTexture(this.scene, this.look, fs)); }
    // хвост причёски — простая пружина от движения
    const wx = this.root.x; const vx = (wx - this.lastX) / Math.max(dt, 1e-3) * this.facing; this.lastX = wx;
    const want = Phaser.Math.Clamp(vx * 0.0045 + (s.vz ?? 0) * 0.05, -1.1, 1.1) + Math.sin(this.t * 2) * 0.04;
    this.tailVel += (want - this.tailAng) * 60 * dt; this.tailVel *= Math.max(0, 1 - 7 * dt);
    this.tailAng += this.tailVel * dt;
    // вращение на «spin»
    if (s.anim === 'cheer' && s.celebration === 'spin' && s.action === 'idle') {
      const sx = Math.cos(s.animT * 9);
      this.body.scaleX = Math.abs(sx) < 0.15 ? 0.15 * Math.sign(sx || 1) : sx;
    } else this.body.scaleX = 1;
    this.layout(dt);
  }

  private layout(_dt: number) {
    const p = this.pose, l = this.look, im = this.img;
    const bd = BUILD[l.build] ?? BUILD.athletic;
    const legK = 1 + l.legs * 0.06;
    const TH = B.TH * legK, SH = B.SH * legK;
    const limbW = bd.limb, armW = bd.arm;
    const chestW = bd.torso * (1 + l.shoulders * 0.1), hipW = bd.torso * (1 + l.hips * 0.1);
    const rot = (x: number, y: number, r: number) => ({ x: x * Math.cos(r) - y * Math.sin(r), y: x * Math.sin(r) + y * Math.cos(r) });

    // ноги: угол «вперёд» → поворот против часовой
    const leg = (s: 'N' | 'F', hipX: number, h: number, kn: number) => {
      const r1 = -h * D2R, r2 = r1 + kn * D2R;
      const hx = hipX * hipW, hy = B.PV - 2;
      const kx = hx - Math.sin(r1) * TH, ky = hy + Math.cos(r1) * TH;
      const ext = Math.cos(r1) * TH + Math.cos(r2) * SH;
      const th = im['th' + s]!; th.setPosition(hx, hy).setRotation(r1).setScale(limbW, legK);
      im['thc' + s]?.setPosition(hx, hy).setRotation(r1).setScale(limbW, legK);
      if (s === 'N') im.tapeK?.setPosition(hx, hy).setRotation(r1).setScale(limbW, legK);
      im['sh' + s]!.setPosition(kx, ky).setRotation(r2).setScale(limbW, legK);
      im['shoe' + s]?.setPosition(kx, ky).setRotation(r2).setScale(limbW, legK);
      return hy + ext + B.FOOT;
    };
    const eN = leg('N', -5, p.hN, p.kN), eF = leg('F', 7, p.hF, p.kF);
    const stand = B.PV - 2 + TH + SH + B.FOOT;
    let pelvisH = Math.max(eN, eF, stand * 0.45);
    pelvisH = pelvisH * (1 - p.crouch) + p.bob * 0 ;
    this.body.setPosition(0, -(pelvisH * (1 + p.lift)) - Math.abs(p.bob) * 0.6);
    this.body.setRotation(p.root * D2R);

    // торс
    const lean = p.lean * D2R;
    im.pelvis!.setScale(hipW, 1); im.bot!.setScale(hipW, 1);
    im.chest!.setRotation(lean).setScale(chestW, 1); im.top!.setRotation(lean).setScale(chestW, 1);
    // голова
    const hp = rot(2, -B.CH - B.HEAD + 4, lean);
    const hr = lean * 0.4 + p.head * D2R;
    const hs = 1 / B.HD;
    for (const k of ['face', 'hairF', 'hairB', 'hat', 'glasses']) im[k]?.setPosition(hp.x, hp.y).setRotation(hr).setScale(hs);
    const tail = HAIR_TAIL[l.hair];
    if (tail) {
      const tp = rot(tail.x, tail.y, hr);
      im.tailN?.setPosition(hp.x + tp.x, hp.y + tp.y).setRotation(hr * 0.3 + 0.25 + this.tailAng).setScale(hs);
      if (tail.far) { const fp = rot(tail.far.x, tail.far.y, hr); im.tailF?.setPosition(hp.x + fp.x, hp.y + fp.y).setRotation(hr * 0.3 + 0.15 + this.tailAng * 0.9).setScale(hs); }
    }
    im.hairB?.setRotation(hr + this.tailAng * 0.12);
    // руки
    const arm = (s: 'N' | 'F', sx: number, sh: number, el: number) => {
      const sp = rot(sx * chestW, -B.CH + 7, lean);
      const r1 = -sh * D2R, r2 = r1 - el * D2R;
      const ex = sp.x - Math.sin(r1) * B.UA, ey = sp.y + Math.cos(r1) * B.UA;
      im['ua' + s]!.setPosition(sp.x, sp.y).setRotation(r1).setScale(armW, 1);
      im['sl' + s]?.setPosition(sp.x, sp.y).setRotation(r1).setScale(armW, 1);
      if (s === 'N') im.tapeS?.setPosition(sp.x, sp.y).setRotation(r1).setScale(armW, 1);
      im['fa' + s]!.setPosition(ex, ey).setRotation(r2).setScale(armW, 1);
      if (s === 'N') im.br?.setPosition(ex, ey).setRotation(r2).setScale(armW, 1);
    };
    arm('N', -8, p.sN, p.eN); arm('F', 13, p.sF, p.eF);
  }
}

/** Цвет для дальних частей/теней. */
export function dim(c: number, k = 0.15) { return mix(c, 0x1a2a40, k); }
