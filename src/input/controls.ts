import Phaser from 'phaser';
import { emptyInput, type InputState } from '../sim/match';
import { GAME_W, GAME_H } from '../render/iso';

export type Scheme = 'solo' | 'p1' | 'p2';
const K = Phaser.Input.Keyboard.KeyCodes;

/** Раскладки клавиатуры. solo: WASD/стрелки + J K Space Shift L. Для игры вдвоём — раздельные. */
const KEYMAPS: Record<Scheme, { up: number[]; down: number[]; left: number[]; right: number[]; pass: number[]; hit: number[]; jump: number[]; dive: number[]; super: number[] }> = {
  solo: { up: [K.W, K.UP], down: [K.S, K.DOWN], left: [K.A, K.LEFT], right: [K.D, K.RIGHT], pass: [K.J, K.Z], hit: [K.K, K.X], jump: [K.SPACE], dive: [K.SHIFT, K.C], super: [K.L, K.V] },
  p1: { up: [K.W], down: [K.S], left: [K.A], right: [K.D], pass: [K.F], hit: [K.G], jump: [K.SPACE], dive: [K.SHIFT], super: [K.H] },
  p2: { up: [K.UP], down: [K.DOWN], left: [K.LEFT], right: [K.RIGHT], pass: [K.COMMA, K.NUMPAD_ONE], hit: [K.PERIOD, K.NUMPAD_TWO], jump: [K.FORWARD_SLASH, K.NUMPAD_ZERO], dive: [K.M, K.NUMPAD_THREE], super: [K.L, K.NUMPAD_FIVE] },
};

export class KeyboardControls {
  private keys: Record<string, Phaser.Input.Keyboard.Key[]> = {};
  constructor(scene: Phaser.Scene, scheme: Scheme) {
    const kb = scene.input.keyboard;
    if (!kb) return;
    for (const [name, codes] of Object.entries(KEYMAPS[scheme])) this.keys[name] = codes.map((c) => kb.addKey(c, true, false));
  }
  private down(n: string): boolean { return (this.keys[n] ?? []).some((k) => k.isDown); }
  read(out: InputState) {
    const x = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0), y = (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
    if (x || y) { const l = Math.hypot(x, y); out.mx = x / l; out.my = y / l; }
    out.pass ||= this.down('pass'); out.hit ||= this.down('hit'); out.jump ||= this.down('jump'); out.dive ||= this.down('dive'); out.super ||= this.down('super');
  }
}

export class GamepadControls {
  constructor(private scene: Phaser.Scene, private index: number) {}
  get connected(): boolean { return !!this.pad(); }
  private pad(): Phaser.Input.Gamepad.Gamepad | null {
    const gp = this.scene.input.gamepad;
    if (!gp) return null;
    const pads = gp.gamepads.filter((p) => p && p.connected);
    return pads[this.index] ?? null;
  }
  read(out: InputState) {
    const p = this.pad();
    if (!p) return;
    let x = p.leftStick.x, y = p.leftStick.y;
    if (p.left) x = -1; if (p.right) x = 1; if (p.up) y = -1; if (p.down) y = 1;
    const l = Math.hypot(x, y);
    if (l > 0.22) { out.mx = x / Math.max(1, l); out.my = y / Math.max(1, l); }
    out.pass ||= p.A; out.hit ||= p.X || p.B; out.jump ||= p.Y; out.dive ||= p.R1 > 0.3 || p.L1 > 0.3; out.super ||= p.R2 > 0.4 || p.L2 > 0.4;
  }
  startPressed(): boolean { const p = this.pad(); return !!p && p.buttons[9]?.pressed === true; }
}

export function isTouchDevice(): boolean {
  try { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; } catch { return false; }
}

interface TBtn { name: 'pass' | 'hit' | 'jump' | 'super'; x: number; y: number; r: number; img: Phaser.GameObjects.Container; pid: number; sx: number; sy: number; }

/** Тач-управление: плавающий джойстик слева, 4 кнопки справа. Свайп по кнопке удара задаёт направление атаки. */
export class TouchControls {
  private joy = { pid: -1, bx: 0, by: 0, x: 0, y: 0 };
  private base: Phaser.GameObjects.Arc; private knob: Phaser.GameObjects.Arc;
  private btns: TBtn[] = [];
  private aim: { x: number; y: number } | null = null;
  layer: Phaser.GameObjects.Container;
  superReady = false;
  enabled = true;

  constructor(private scene: Phaser.Scene, labels: Record<string, string>) {
    this.layer = scene.add.container(0, 0).setDepth(9000).setScrollFactor(0);
    this.base = scene.add.circle(0, 0, 74, 0xffffff, 0.16).setStrokeStyle(4, 0xffffff, 0.5).setVisible(false);
    this.knob = scene.add.circle(0, 0, 36, 0xffffff, 0.5).setVisible(false);
    this.layer.add([this.base, this.knob]);
    const mk = (name: TBtn['name'], x: number, y: number, r: number, col: number) => {
      const c = scene.add.container(x, y);
      const bg = scene.add.circle(0, 0, r, col, 0.42).setStrokeStyle(4, 0xffffff, 0.75);
      const tx = scene.add.text(0, 0, labels[name] ?? name, { fontFamily: 'system-ui, sans-serif', fontSize: `${Math.round(r * 0.36)}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
      c.add([bg, tx]); this.layer.add(c);
      this.btns.push({ name, x, y, r, img: c, pid: -1, sx: 0, sy: 0 });
    };
    mk('hit', GAME_W - 110, GAME_H - 190, 74, 0xff4d6d);
    mk('pass', GAME_W - 255, GAME_H - 105, 66, 0x1ab6f0);
    mk('jump', GAME_W - 265, GAME_H - 260, 60, 0x62d84e);
    mk('super', GAME_W - 105, GAME_H - 350, 54, 0xffc21a);
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.events.once('shutdown', () => { scene.input.off('pointerdown', this.onDown, this); scene.input.off('pointermove', this.onMove, this); scene.input.off('pointerup', this.onUp, this); scene.input.off('pointerupoutside', this.onUp, this); });
  }

  setVisible(v: boolean) { this.layer.setVisible(v); this.enabled = v; if (!v) this.reset(); }
  reset() { this.joy.pid = -1; this.base.setVisible(false); this.knob.setVisible(false); for (const b of this.btns) { b.pid = -1; b.img.setScale(1); } this.aim = null; }

  private onDown(p: Phaser.Input.Pointer) {
    if (!this.enabled) return;
    for (const b of this.btns) {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r * 1.25 && b.pid === -1) { b.pid = p.id; b.sx = p.x; b.sy = p.y; b.img.setScale(0.9); if (b.name === 'hit') this.aim = null; return; }
    }
    if (p.x < GAME_W * 0.5 && p.y > 90 && this.joy.pid === -1) {
      this.joy = { pid: p.id, bx: p.x, by: p.y, x: 0, y: 0 };
      this.base.setPosition(p.x, p.y).setVisible(true); this.knob.setPosition(p.x, p.y).setVisible(true);
    }
  }
  private onMove(p: Phaser.Input.Pointer) {
    if (p.id === this.joy.pid) {
      let dx = p.x - this.joy.bx, dy = p.y - this.joy.by;
      const l = Math.hypot(dx, dy), R = 70;
      if (l > R) { this.joy.bx += (dx / l) * (l - R); this.joy.by += (dy / l) * (l - R); dx = (dx / l) * R; dy = (dy / l) * R; this.base.setPosition(this.joy.bx, this.joy.by); }
      this.joy.x = dx / R; this.joy.y = dy / R;
      this.knob.setPosition(this.joy.bx + dx, this.joy.by + dy);
      return;
    }
    const b = this.btns.find((q) => q.pid === p.id);
    if (b && b.name === 'hit') {
      const dx = p.x - b.sx, dy = p.y - b.sy;
      if (Math.hypot(dx, dy) > 22) { const l = Math.hypot(dx, dy); this.aim = { x: dx / l, y: dy / l }; }
    }
  }
  private onUp(p: Phaser.Input.Pointer) {
    if (p.id === this.joy.pid) { this.joy.pid = -1; this.joy.x = this.joy.y = 0; this.base.setVisible(false); this.knob.setVisible(false); }
    for (const b of this.btns) if (b.pid === p.id) { b.pid = -1; b.img.setScale(1); }
  }

  read(out: InputState) {
    if (!this.enabled) return;
    const l = Math.hypot(this.joy.x, this.joy.y);
    if (l > 0.18) { out.mx = this.joy.x; out.my = this.joy.y; }
    for (const b of this.btns) if (b.pid !== -1) out[b.name] = true;
    if (this.aim) { out.aimX = this.aim.x; out.aimY = this.aim.y; }
    const sb = this.btns.find((b) => b.name === 'super');
    if (sb) sb.img.setAlpha(this.superReady ? 1 : 0.35);
  }
  /** Сбрасывает запомненный свайп (после удара). */
  clearAim() { this.aim = null; }
}

/** Сводит источники ввода одного игрока. */
export class PlayerControls {
  kb: KeyboardControls; pad: GamepadControls; touch: TouchControls | null = null;
  constructor(scene: Phaser.Scene, scheme: Scheme, padIndex: number) {
    this.kb = new KeyboardControls(scene, scheme);
    this.pad = new GamepadControls(scene, padIndex);
  }
  read(): InputState {
    const out = emptyInput();
    this.kb.read(out); this.pad.read(out); this.touch?.read(out);
    return out;
  }
}
