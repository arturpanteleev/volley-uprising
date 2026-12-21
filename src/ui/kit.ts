import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { audio } from '../audio/audio';
import { GAME_W, GAME_H } from '../render/iso';

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
export const COL = { ink: 0x16324a, panel: 0xfff8e8, accent: 0xff4d6d, blue: 0x1ab6f0, gold: 0xffc21a, green: 0x3fb85a, dark: 0x0b2436, white: 0xffffff, grey: 0x9aa6b4 };
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size = 28, color = 0xffffff, opts: { stroke?: number; strokeW?: number; wrap?: number; align?: string; bold?: boolean } = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT, fontSize: `${size}px`, color: css(color), fontStyle: opts.bold === false ? 'normal' : 'bold',
    stroke: css(opts.stroke ?? COL.ink), strokeThickness: opts.strokeW ?? Math.max(3, Math.round(size / 7)),
    align: opts.align ?? 'center', wordWrap: opts.wrap ? { width: opts.wrap, useAdvancedWrap: true } : undefined,
    padding: { x: 4, y: 4 },
  });
  return t.setOrigin(0.5);
}

/** Простой текст без обводки (для панелей). */
export function plain(scene: Phaser.Scene, x: number, y: number, text: string, size = 22, color = COL.ink, wrap?: number, align = 'left'): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color: css(color), fontStyle: 'bold', align, wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined, lineSpacing: 4, padding: { x: 2, y: 3 } });
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fill = COL.panel, alpha = 1, radius = 18, stroke: number = COL.ink): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.22 * alpha); g.fillRoundedRect(x + 3, y + 6, w, h, radius);
  g.fillStyle(fill, alpha); g.fillRoundedRect(x, y, w, h, radius);
  g.lineStyle(4, stroke, alpha); g.strokeRoundedRect(x, y, w, h, radius);
  return g;
}

export interface Btn extends Phaser.GameObjects.Container {
  setLabel(t: string): Btn; setEnabled(v: boolean): Btn; setFill(c: number): Btn; setSelected(v: boolean): Btn;
  txt: Phaser.GameObjects.Text; enabled: boolean;
}

/** Крупная кнопка, удобная для пальца. */
export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, text: string, onClick: () => void, opts: { fill?: number; size?: number; color?: number; silent?: boolean } = {}): Btn {
  const c = scene.add.container(x, y) as Btn;
  const g = scene.add.graphics();
  let fill = opts.fill ?? COL.accent, selected = false;
  c.enabled = true;
  const draw = (down = false) => {
    g.clear();
    const r = Math.min(20, h / 2.4);
    g.fillStyle(0x000000, 0.25); g.fillRoundedRect(-w / 2 + 2, -h / 2 + (down ? 3 : 7), w, h, r);
    g.fillStyle(c.enabled ? fill : 0x9aa6b4, 1); g.fillRoundedRect(-w / 2, -h / 2 + (down ? 3 : 0), w, h, r);
    g.fillStyle(0xffffff, 0.22); g.fillRoundedRect(-w / 2 + 5, -h / 2 + 4 + (down ? 3 : 0), w - 10, h * 0.38, r * 0.7);
    g.lineStyle(selected ? 6 : 4, selected ? 0xffffff : COL.ink, 1); g.strokeRoundedRect(-w / 2, -h / 2 + (down ? 3 : 0), w, h, r);
  };
  const size = opts.size ?? Math.min(30, Math.round(h * 0.42));
  c.txt = label(scene, 0, -1, text, size, opts.color ?? 0xffffff);
  c.add([g, c.txt]);
  draw();
  c.setSize(w, h + 8);
  c.setInteractive(new Phaser.Geom.Rectangle(-w / 2, -h / 2 - 4, w, h + 12), Phaser.Geom.Rectangle.Contains);
  if (c.input) c.input.cursor = 'pointer';
  let pressed = false;
  c.on('pointerdown', () => { if (!c.enabled) return; pressed = true; draw(true); c.txt.y = 2; audio.unlock(); });
  c.on('pointerout', () => { pressed = false; draw(false); c.txt.y = -1; });
  c.on('pointerup', () => {
    if (!pressed) return; pressed = false; draw(false); c.txt.y = -1;
    if (!c.enabled) { sfx.deny(); return; }
    if (!opts.silent) sfx.click();
    onClick();
  });
  c.setLabel = (t) => { c.txt.setText(t); return c; };
  c.setEnabled = (v) => { c.enabled = v; draw(); c.txt.setAlpha(v ? 1 : 0.7); return c; };
  c.setFill = (col) => { fill = col; draw(); return c; };
  c.setSelected = (v) => { selected = v; draw(); return c; };
  return c;
}

/** Ползунок 0..1. */
export function slider(scene: Phaser.Scene, x: number, y: number, w: number, value: number, onChange: (v: number) => void): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const knob = scene.add.circle(0, 0, 17, COL.accent).setStrokeStyle(4, COL.ink);
  let v = Phaser.Math.Clamp(value, 0, 1);
  const draw = () => {
    g.clear(); g.fillStyle(COL.ink, 0.25); g.fillRoundedRect(0, -7, w, 14, 7);
    g.fillStyle(COL.blue, 1); g.fillRoundedRect(0, -7, Math.max(14, w * v), 14, 7);
    g.lineStyle(3, COL.ink, 1); g.strokeRoundedRect(0, -7, w, 14, 7);
    knob.x = w * v;
  };
  c.add([g, knob]); draw();
  const zone = scene.add.zone(w / 2, 0, w + 50, 54).setInteractive({ cursor: 'pointer' });
  c.add(zone);
  const set = (p: Phaser.Input.Pointer) => {
    const m = c.getWorldTransformMatrix();
    const nv = Phaser.Math.Clamp((p.x - m.tx) / (w * m.a), 0, 1);
    if (nv !== v) { v = nv; draw(); onChange(v); }
  };
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => { audio.unlock(); set(p); });
  zone.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) set(p); });
  return c;
}

/** Переключатель по списку значений: ◀ значение ▶ */
export function cycler<V>(scene: Phaser.Scene, x: number, y: number, w: number, values: V[], names: (v: V) => string, current: V, onChange: (v: V) => void): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  let i = Math.max(0, values.indexOf(current));
  const pill = scene.add.graphics(); pill.fillStyle(COL.dark, 0.82); pill.fillRoundedRect(-w / 2 + 50, -23, w - 100, 46, 12);
  const fit = (t: string) => Math.max(15, Math.min(22, Math.floor(((w - 120) / Math.max(6, t.length)) * 1.75)));
  const mid = label(scene, 0, 0, names(values[i]), fit(names(values[i])), COL.white, { strokeW: 0 });
  const step = (d: number) => { i = (i + d + values.length) % values.length; mid.setText(names(values[i])).setFontSize(fit(names(values[i]))); onChange(values[i]); };
  const l = button(scene, -w / 2 + 28, 0, 56, 52, '◀', () => step(-1), { fill: COL.blue, size: 24 });
  const r = button(scene, w / 2 - 28, 0, 56, 52, '▶', () => step(1), { fill: COL.blue, size: 24 });
  c.add([pill, mid, l, r]);
  return c;
}

/** Заголовок экрана с кнопкой «Назад». */
export function header(scene: Phaser.Scene, title: string, onBack?: () => void): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.fillStyle(COL.dark, 0.55); g.fillRect(0, 0, GAME_W, 76);
  c.add(g);
  c.add(label(scene, GAME_W / 2, 38, title, 38, 0xffffff));
  if (onBack) {
    c.add(button(scene, 92, 38, 150, 54, '‹ Назад', () => { onBack(); }, { fill: COL.blue, size: 24, silent: true }));
    scene.input.keyboard?.once('keydown-ESC', () => { sfx.back(); onBack(); });
  }
  return c;
}

export function coinBadge(scene: Phaser.Scene, x: number, y: number, coins: number): Phaser.GameObjects.Container & { set(n: number): void } {
  const c = scene.add.container(x, y) as Phaser.GameObjects.Container & { set(n: number): void };
  const g = scene.add.graphics();
  g.fillStyle(COL.dark, 0.7); g.fillRoundedRect(-80, -24, 160, 48, 24); g.lineStyle(3, COL.gold, 1); g.strokeRoundedRect(-80, -24, 160, 48, 24);
  const coin = scene.add.circle(-54, 0, 16, COL.gold).setStrokeStyle(3, 0xc8961a);
  const t = label(scene, 14, 0, String(coins), 26, COL.gold, { stroke: 0x3a2a00 });
  c.add([g, coin, label(scene, -54, 0, '¤', 20, 0x8a6200, { strokeW: 0 }), t]);
  c.set = (n) => t.setText(String(n));
  return c;
}

/** Плавная смена сцены с затемнением. */
export function go(scene: Phaser.Scene, key: string, data?: object) {
  const cam = scene.cameras.main;
  if ((scene as any).__leaving) return;
  (scene as any).__leaving = true;
  cam.fadeOut(180, 6, 30, 46);
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => { (scene as any).__leaving = false; scene.scene.start(key, data); });
}
export function fadeIn(scene: Phaser.Scene) { (scene as any).__leaving = false; scene.cameras.main.fadeIn(220, 6, 30, 46); }

export function toast(scene: Phaser.Scene, text: string, y = GAME_H - 90, color = COL.dark) {
  const t = label(scene, GAME_W / 2, y, text, 26, 0xffffff, { stroke: color }).setDepth(99999).setScrollFactor(0);
  const bg = scene.add.rectangle(GAME_W / 2, y, t.width + 50, t.height + 18, color, 0.85).setDepth(99998).setScrollFactor(0);
  scene.tweens.add({ targets: [t, bg], alpha: 0, delay: 1400, duration: 400, onComplete: () => { t.destroy(); bg.destroy(); } });
}

/** Модальное подтверждение. */
export function confirmBox(scene: Phaser.Scene, text: string, onYes: () => void, yes = 'Да', no = 'Нет') {
  const c = scene.add.container(0, 0).setDepth(100000).setScrollFactor(0);
  const shade = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.6).setInteractive();
  c.add(shade);
  c.add(panel(scene, GAME_W / 2 - 280, GAME_H / 2 - 120, 560, 240));
  c.add(plain(scene, GAME_W / 2, GAME_H / 2 - 50, text, 28, COL.ink, 500, 'center').setOrigin(0.5));
  c.add(button(scene, GAME_W / 2 - 120, GAME_H / 2 + 60, 200, 64, yes, () => { c.destroy(); onYes(); }, { fill: COL.accent }));
  c.add(button(scene, GAME_W / 2 + 120, GAME_H / 2 + 60, 200, 64, no, () => c.destroy(), { fill: COL.blue }));
}

/** Палитра цветов: сетка кружков, выбранный обведён. */
export function palette(scene: Phaser.Scene, x: number, y: number, colors: number[], cols: number, current: number, onPick: (c: number) => void, r = 19): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const ring = scene.add.circle(0, 0, r + 5).setStrokeStyle(4, 0xffffff).setVisible(false);
  const ring2 = scene.add.circle(0, 0, r + 8).setStrokeStyle(3, COL.ink).setVisible(false);
  c.add([ring2, ring]);
  colors.forEach((col, i) => {
    const px = (i % cols) * (r * 2 + 12), py = Math.floor(i / cols) * (r * 2 + 12);
    const d = scene.add.circle(px, py, r, col).setStrokeStyle(3, COL.ink).setInteractive({ cursor: 'pointer' });
    d.on('pointerdown', () => { audio.unlock(); sfx.click(); ring.setPosition(px, py).setVisible(true); ring2.setPosition(px, py).setVisible(true); onPick(col); });
    c.add(d);
    if (col === current) { ring.setPosition(px, py).setVisible(true); ring2.setPosition(px, py).setVisible(true); }
  });
  return c;
}

/** Ряд вкладок. */
export function tabs(scene: Phaser.Scene, x: number, y: number, w: number, names: string[], current: number, onPick: (i: number) => void, h = 54): Btn[] {
  const bw = w / names.length;
  const bs = names.map((n, i) => button(scene, x + bw * i + bw / 2, y, bw - 8, h, n, () => { bs.forEach((b, k) => b.setFill(k === i ? COL.accent : COL.blue)); onPick(i); }, { fill: i === current ? COL.accent : COL.blue, size: Math.min(22, Math.floor((bw - 16) / Math.max(4, n.length) * 1.7)) }));
  return bs;
}
