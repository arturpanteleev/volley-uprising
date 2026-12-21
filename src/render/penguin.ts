import Phaser from 'phaser';
import type { Mood } from '../data/types';
import type { Actor, ActorState } from './character';
import { makeTex, blob, ell, fillStroke, curve, star, rr, type Ctx } from './draw';

export type PenguinKind = 'soldier' | 'spy' | 'general1' | 'general2' | 'boss' | 'commentator' | 'local';
type PMood = 'neutral' | 'angry' | 'happy' | 'sad' | 'surprised';

const PW = 200, PH = 260, PCX = 100, PCY = 230; // origin — у ног
const toP = (m: Mood | null): PMood => (m === 'angry' || m === 'smug' ? 'angry' : m === 'happy' || m === 'wink' ? 'happy' : m === 'sad' ? 'sad' : m === 'surprised' || m === 'hypno' ? 'surprised' : 'neutral');

function bodyTex(scene: Phaser.Scene, kind: PenguinKind, mood: PMood): string {
  return makeTex(scene, `pg_${kind}_${mood}`, PW, PH, (c) => {
    c.translate(PCX, PCY);
    const dark = kind === 'local' ? '#3a3f4a' : kind === 'boss' ? '#1c2233' : '#22262e';
    // плащ босса
    if (kind === 'boss') { blob(c, [-30, -150, -62, -70, -70, -6, -30, -14, 0, -20, 20, -150], 0.5); fillStroke(c, '#c8203a', 3); }
    // тело
    blob(c, [0, -190, 34, -176, 46, -130, 56, -70, 48, -18, 0, -4, -48, -18, -56, -70, -44, -130, -32, -176], 0.55);
    fillStroke(c, dark, 3.5);
    // живот
    blob(c, [8, -128, 38, -112, 46, -64, 38, -20, 6, -10, -22, -22, -28, -70, -18, -112], 0.55); c.fillStyle = '#fbfbf5'; c.fill();
    // лицо (белая маска)
    blob(c, [10, -178, 34, -166, 38, -146, 24, -134, 6, -132, -8, -140, -8, -164], 0.55); c.fillStyle = '#fbfbf5'; c.fill();
    if (kind === 'local') { c.fillStyle = '#ff9aa8'; ell(c, 8, -172, 9, 4, -0.2); c.fill(); c.fillStyle = dark; for (const [x, y] of [[4, -60], [22, -80], [16, -40], [-6, -90]]) { ell(c, x, y, 2.4, 2.4); c.fill(); } }
    // клюв
    c.beginPath(); c.moveTo(20, -152); c.quadraticCurveTo(52, -150, 58, -142); c.quadraticCurveTo(44, -134, 20, -138); c.closePath();
    fillStroke(c, '#ff9a1f', 2.5);
    if (mood === 'happy' || mood === 'surprised' || mood === 'angry') { c.beginPath(); c.moveTo(22, -139); c.quadraticCurveTo(42, mood === 'angry' ? -136 : -126, 52, -138); c.closePath(); fillStroke(c, '#e0661a', 2); }
    // глаза
    const eye = (x: number, y: number, r: number) => {
      if (mood === 'happy') { c.strokeStyle = '#111'; c.lineWidth = 3; curve(c, [x - r, y + 2, x, y - r, x + r, y + 2]); c.stroke(); return; }
      ell(c, x, y, r, r * (mood === 'surprised' ? 1.35 : 1.1)); fillStroke(c, '#fff', 2, '#111');
      ell(c, x + 1.5, y + 1, r * 0.45, r * 0.5); c.fillStyle = '#111'; c.fill();
      c.fillStyle = dark;
      if (mood === 'angry') { c.beginPath(); c.moveTo(x - r - 2, y - r - 3); c.lineTo(x + r + 2, y - r - 3); c.lineTo(x + r + 2, y - 1); c.lineTo(x - r - 2, y - r + 1); c.fill(); }
      if (mood === 'sad') { c.beginPath(); c.moveTo(x - r - 2, y - r - 3); c.lineTo(x + r + 2, y - r - 3); c.lineTo(x + r + 2, y - r + 1); c.lineTo(x - r - 2, y - 1); c.fill(); }
    };
    if (kind !== 'spy') { eye(8, -158, 7.5); eye(27, -158, 6); }
    if (kind === 'boss') { // ресницы и румянец — она Пингвиниха
      c.strokeStyle = '#111'; c.lineWidth = 2.2; for (const [x, y, dx] of [[1, -164, -5], [4, -168, -3], [31, -165, 4], [28, -168, 2]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y - 6); c.stroke(); }
      c.fillStyle = 'rgba(255,110,140,0.55)'; ell(c, 2, -146, 6, 4); c.fill();
    }
    // атрибуты
    switch (kind) {
      case 'spy':
        rr(c, -6, -168, 44, 13, 5); fillStroke(c, '#101014', 2);
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0, -165, 10, 3);
        blob(c, [-34, -176, -30, -196, 4, -204, 34, -194, 40, -178, 4, -184], 0.5); fillStroke(c, '#6b4a2c', 2.5); // шляпа
        ell(c, 3, -180, 46, 7); fillStroke(c, '#5a3d22', 2.5);
        break;
      case 'general1': case 'general2': {
        const col = kind === 'general1' ? '#3d5a2a' : '#2a4a6a';
        blob(c, [-34, -176, -36, -200, 2, -210, 38, -200, 36, -178, 2, -186], 0.5); fillStroke(c, col, 2.5);
        c.beginPath(); c.moveTo(14, -180); c.quadraticCurveTo(48, -182, 56, -172); c.lineTo(16, -174); c.closePath(); fillStroke(c, '#15181c', 2);
        star(c, 4, -196, 7); fillStroke(c, '#ffd23a', 1.5);
        for (let i = 0; i < (kind === 'general1' ? 4 : 2); i++) { ell(c, -4 + i * 11, -108, 4.5, 4.5); fillStroke(c, ['#ffd23a', '#e04a4a', '#4aa0e0', '#ffd23a'][i], 1.5); c.fillStyle = '#c8203a'; c.fillRect(-7 + i * 11, -120, 6, 8); }
        if (kind === 'general1') { c.strokeStyle = '#111'; c.lineWidth = 4; c.beginPath(); c.moveTo(-2, -170); c.lineTo(16, -165); c.moveTo(36, -168); c.lineTo(22, -165); c.stroke(); }
        break;
      }
      case 'soldier':
        blob(c, [-32, -174, -30, -194, 2, -202, 34, -192, 36, -176, 2, -182], 0.5); fillStroke(c, '#4c6a34', 2.5);
        break;
      case 'commentator':
        c.strokeStyle = '#333'; c.lineWidth = 4; c.beginPath(); c.arc(0, -168, 32, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
        rr(c, -38, -172, 12, 20, 4); fillStroke(c, '#444', 2);
        c.beginPath(); c.moveTo(-30, -156); c.quadraticCurveTo(-10, -128, 26, -132); c.stroke(); ell(c, 28, -132, 5, 4); fillStroke(c, '#222', 1.5);
        c.fillStyle = '#c8203a'; c.beginPath(); c.moveTo(4, -128); c.lineTo(16, -122); c.lineTo(4, -116); c.lineTo(-8, -122); c.fill(); // бабочка
        break;
      case 'boss':
        c.beginPath(); c.moveTo(-22, -184); c.lineTo(-26, -214); c.lineTo(-12, -200); c.lineTo(0, -220); c.lineTo(12, -200); c.lineTo(26, -214); c.lineTo(22, -184); c.closePath();
        fillStroke(c, '#ffd23a', 2.5);
        for (const [x, y, col] of [[-26, -216, '#7fe0ff'], [0, -222, '#ff5a7a'], [26, -216, '#7fe0ff']] as const) { ell(c, x, y, 4.5, 4.5); fillStroke(c, col, 1.5); }
        c.fillStyle = '#7fe0ff'; star(c, 10, -70, 9, 6, 0.5); c.fill(); // ледяной орден
        break;
    }
  });
}

function partTex(scene: Phaser.Scene) {
  makeTex(scene, 'pg_flipper', 44, 110, (c) => { blob(c, [22, 6, 34, 20, 36, 60, 26, 98, 16, 96, 8, 58, 10, 20], 0.55); fillStroke(c, '#22262e', 3); });
  makeTex(scene, 'pg_foot', 60, 30, (c) => { blob(c, [6, 14, 16, 6, 44, 6, 56, 14, 54, 22, 10, 24], 0.5); fillStroke(c, '#ff9a1f', 2.5); c.strokeStyle = '#c86a10'; c.lineWidth = 1.5; for (const x of [30, 42]) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x + 4, 20); c.stroke(); } });
}

/** Пингвин: тело целиком + ласты и лапы. Высота текстуры ~200 px → рост задаётся масштабом. */
export class PenguinActor implements Actor {
  root: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Container;
  private torso: Phaser.GameObjects.Image;
  private flN: Phaser.GameObjects.Image; private flF: Phaser.GameObjects.Image;
  private ftN: Phaser.GameObjects.Image; private ftF: Phaser.GameObjects.Image;
  private t = Math.random() * 9; private phase = 0;
  private mood: Mood | null = null; private cur: PMood = 'neutral';
  private facing = 1; private baseScale = 1;
  private pose = { rot: 0, fn: 0, ff: 0, lift: 0, squash: 0 };

  constructor(private scene: Phaser.Scene, public kind: PenguinKind) {
    partTex(scene);
    this.root = scene.add.container(0, 0);
    this.body = scene.add.container(0, 0);
    this.ftF = scene.add.image(10, -4, 'pg_foot').setOrigin(0.3, 0.5);
    this.ftN = scene.add.image(-12, -2, 'pg_foot').setOrigin(0.3, 0.5);
    this.flF = scene.add.image(34, -124, 'pg_flipper').setOrigin(0.5, 0.06).setTint(0xbbbbbb);
    this.torso = scene.add.image(0, 0, bodyTex(scene, kind, 'neutral')).setOrigin(PCX / PW, PCY / PH);
    this.flN = scene.add.image(-36, -124, 'pg_flipper').setOrigin(0.5, 0.06);
    this.body.add([this.flF, this.torso, this.flN]);
    this.root.add([this.ftF, this.ftN, this.body]);
  }
  setMood(m: Mood | null) { this.mood = m; }
  setFacing(d: number) { if (d !== 0) { this.facing = d > 0 ? 1 : -1; this.apply(); } }
  setBaseScale(s: number) { this.baseScale = s; this.apply(); }
  private apply() { this.root.setScale(this.baseScale * this.facing, this.baseScale); }
  destroy() { this.root.destroy(); }

  update(dt: number, s: ActorState) {
    this.t += dt;
    const p = { rot: 0, fn: 12, ff: -12, lift: 0, squash: Math.sin(this.t * 3) * 0.015 };
    let mood: PMood = 'neutral'; let rate = 14;
    const hit = s.animT < 0.3;
    if (s.action === 'run') {
      this.phase += dt * (9 + 7 * s.speed);
      p.rot = Math.sin(this.phase) * 9; p.fn = 30 + Math.sin(this.phase) * 30; p.ff = -30 - Math.sin(this.phase) * 30; p.lift = Math.abs(Math.sin(this.phase)) * 5; rate = 30;
    }
    if (s.action === 'jump' || s.z > 0.05) { p.fn = 150; p.ff = -150; p.rot = -6; if (s.charge > 0.02) { p.fn = 200; mood = 'angry'; } }
    if (s.action === 'dive') { p.rot = 82; p.fn = 160; p.ff = -160; p.lift = -55; rate = 30; mood = 'surprised'; }
    if (s.action === 'down') { p.rot = 86; p.fn = 100; p.ff = -100; p.lift = -62; mood = 'sad'; }
    if (s.ready && s.action === 'idle') { p.fn = 50; p.ff = -50; p.squash = 0.05 + Math.sin(this.t * 6) * 0.02; }
    if (s.serving) { p.ff = -120; p.fn = 40 - s.charge * 120; }
    if (hit && s.action !== 'dive' && s.action !== 'down') {
      const k = s.animT / 0.3; rate = 34; mood = 'angry';
      if (s.anim === 'spike' || s.anim === 'serve' || s.anim === 'shot' || s.anim === 'tip') { p.fn = 210 - k * 170; p.rot = 14; }
      else if (s.anim === 'block') { p.fn = 175; p.ff = -175; }
      else if (s.anim === 'whiff') { p.fn = 90; mood = 'surprised'; }
      else { p.fn = 70 + k * 30; p.ff = -70 - k * 30; p.rot = 10; }
    }
    if (s.anim === 'cheer' && s.action === 'idle' && s.z <= 0) { const w = Math.sin(s.animT * 10); p.fn = 120 + w * 50; p.ff = -120 + w * 50; p.lift = Math.abs(w) * 14; p.rot = w * 6; mood = 'happy'; }
    if (s.anim === 'sad' && s.action === 'idle') { p.rot = 14; p.fn = 4; p.ff = -4; mood = 'sad'; }
    const k = Math.min(1, rate * dt);
    const c = this.pose;
    c.rot += (p.rot - c.rot) * k; c.fn += (p.fn - c.fn) * k; c.ff += (p.ff - c.ff) * k; c.lift += (p.lift - c.lift) * k; c.squash += (p.squash - c.squash) * k;
    const m = this.mood ? toP(this.mood) : mood;
    if (m !== this.cur) { this.cur = m; this.torso.setTexture(bodyTex(this.scene, this.kind, m)); }
    const D = Math.PI / 180;
    this.body.setRotation(c.rot * D).setPosition(0, -Math.max(-70, c.lift) - (c.lift < -10 ? 0 : 0)).setScale(1 + c.squash, 1 - c.squash);
    if (c.lift < -10) this.body.y = -30; // лежит на животе
    this.flN.setRotation(-c.fn * D); this.flF.setRotation(-c.ff * D * -1 * -1);
    const lying = c.rot > 50;
    this.ftN.setVisible(!lying); this.ftF.setVisible(!lying);
    this.ftN.x = -12 + (s.action === 'run' ? Math.sin(this.phase) * 8 : 0); this.ftF.x = 10 - (s.action === 'run' ? Math.sin(this.phase) * 8 : 0);
  }
}

/** Рост пингвина в пикселях текстуры (для масштабирования под метры). */
export const PENGUIN_TEX_H = 200;

/** Статичная текстура пингвина (для зрителей, карты, портретов). */
export function penguinTexture(scene: Phaser.Scene, kind: PenguinKind, mood: Mood | null = null): string { return bodyTex(scene, kind, toP(mood)); }
