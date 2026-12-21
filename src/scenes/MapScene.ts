import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import { LEVELS } from '../data/levels';
import { OPP_BY_ID } from '../data/opponents';
import { button, label, plain, panel, header, go, fadeIn, COL, coinBadge } from '../ui/kit';
import { makeTex, blob, ell, fillStroke, star } from '../render/draw';
import { Character, idleActor, type Actor } from '../render/character';
import { PenguinActor } from '../render/penguin';
import { save } from '../save/save';
import { audio } from '../audio/audio';
import { sfx } from '../audio/sfx';
import { T } from '../i18n/ru';
import { startLevel } from '../game/flow';

const MX = 30, MY = 90, MW = 820, MH = 600;
const mp = (p: { x: number; y: number }) => ({ x: MX + p.x * MW, y: MY + p.y * MH });

/** Карта мира: самолётик героини летает между странами, за ним гонится дирижабль пингвинов. */
export class MapScene extends Phaser.Scene {
  private plane!: Phaser.GameObjects.Image; private ship!: Phaser.GameObjects.Image;
  private info!: Phaser.GameObjects.Container; private portrait: Actor | null = null;
  private sel = 1; private t = 0;
  private data0: { justWon?: number } = {};
  constructor() { super('Map'); }
  init(d: { justWon?: number }) { this.data0 = d ?? {}; }

  create() {
    const sv = save();
    fadeIn(this);
    audio.playMusic('map');
    this.add.image(0, 0, this.mapTexture()).setOrigin(0);
    header(this, `${T.map.title}   ★ ${sv.totalStars} / 45`, () => go(this, 'Menu'));
    coinBadge(this, GAME_W - 100, 38, sv.data.coins);
    // маршрут
    const g = this.add.graphics();
    g.lineStyle(4, 0xffffff, 0.55);
    for (let i = 0; i < LEVELS.length - 1; i++) {
      const a = mp(LEVELS[i].map), b = mp(LEVELS[i + 1].map);
      const n = Math.max(4, Math.floor(Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) / 16));
      for (let k = 0; k < n; k += 2) g.lineBetween(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n, a.x + ((b.x - a.x) * (k + 1)) / n, a.y + ((b.y - a.y) * (k + 1)) / n);
    }
    // узлы уровней
    for (const lv of LEVELS) {
      const p = mp(lv.map), open = sv.levelUnlocked(lv.n), stars = sv.data.stars[lv.n - 1];
      const c = this.add.container(p.x, p.y);
      const r = lv.boss ? 24 : 19;
      const dot = this.add.circle(0, 0, r, !open ? 0x7a8696 : stars > 0 ? COL.green : lv.boss ? COL.accent : COL.gold).setStrokeStyle(4, COL.ink);
      c.add([dot, label(this, 0, 0, open ? String(lv.n) : '🔒', lv.boss ? 22 : 18, 0xffffff, { strokeW: 3 })]);
      if (stars > 0) c.add(label(this, 0, -r - 12, '★'.repeat(stars) + '☆'.repeat(3 - stars), 16, COL.gold, { strokeW: 3 }));
      if (lv.boss && open && stars === 0) this.tweens.add({ targets: c, scale: 1.15, duration: 500, yoyo: true, repeat: -1 });
      dot.setInteractive({ cursor: 'pointer' }).on('pointerdown', () => { audio.unlock(); sfx.click(); this.select(lv.n, true); });
    }
    this.ship = this.add.image(0, 0, this.shipTexture()).setScale(0.6).setDepth(5);
    this.plane = this.add.image(0, 0, this.planeTexture()).setScale(0.7).setDepth(6);
    this.info = this.add.container(0, 0);
    const start = Math.min(15, this.data0.justWon ? this.data0.justWon : sv.nextLevel);
    const sp = mp(LEVELS[start - 1].map);
    this.plane.setPosition(sp.x, sp.y - 26); this.ship.setPosition(sp.x - 120, sp.y - 70);
    this.select(Math.min(15, sv.nextLevel), this.data0.justWon !== undefined);
  }

  private select(n: number, fly: boolean) {
    this.sel = n;
    const sv = save(), lv = LEVELS[n - 1], opp = OPP_BY_ID[lv.opp], open = sv.levelUnlocked(n);
    const p = mp(lv.map);
    if (fly) {
      this.plane.setFlipX(p.x < this.plane.x);
      this.tweens.killTweensOf([this.plane, this.ship]);
      this.tweens.add({ targets: this.plane, x: p.x, y: p.y - 26, duration: 700, ease: 'Sine.inOut' });
      this.ship.setFlipX(p.x < this.ship.x);
      this.tweens.add({ targets: this.ship, x: p.x - 90, y: p.y - 80, duration: 1500, delay: 250, ease: 'Sine.inOut' });
    }
    const c = this.info; c.removeAll(true); this.portrait?.destroy(); this.portrait = null;
    const X = 870, W = 390;
    c.add(panel(this, X, 92, W, 612));
    c.add(label(this, X + W / 2, 122, `${T.map.level} ${lv.n}${lv.boss ? '  ·  ' + T.map.boss : ''}`, 22, lv.boss ? COL.accent : COL.blue, { stroke: 0xffffff, strokeW: 4 }));
    c.add(plain(this, X + W / 2, 142, `${opp.flag} ${lv.country}, ${lv.place}`, 22, COL.ink, W - 30, 'center').setOrigin(0.5, 0));
    // портрет
    const pa = opp.look ? new Character(this, opp.look) : new PenguinActor(this, 'boss');
    pa.setBaseScale(opp.look ? 0.78 : 0.7); pa.root.setPosition(X + 84, 396); this.portrait = pa;
    if (!open) pa.root.setAlpha(0.35);
    c.add(plain(this, X + 170, 200, open ? opp.name : '???', 22, COL.accent, 210));
    c.add(plain(this, X + 170, 252, open ? `«${opp.title}»\n${opp.bio}` : T.map.lockedHint, 15, COL.ink, 210));
    c.add(plain(this, X + 20, 410, `${T.map.feature}: ${lv.feature}`, 16, COL.ink, W - 40));
    const bits = sv.data.starBits[n - 1];
    const st = (b: number, t: string, y: number) => c.add(plain(this, X + 20, y, `${bits & b ? '★' : '☆'} ${t}`, 16, bits & b ? 0xc8861a : 0x55606e, W - 40));
    st(1, T.results.stars[0], 478); st(2, T.results.stars[1], 502); st(4, lv.challenge.text, 526);
    c.add(plain(this, X + 20, 574, `${lv.length === 'full' ? T.map.fullMatch : T.map.shortMatch}  ·  +${lv.coins} ${T.common.coins}`, 15, 0x55606e, W - 40));
    c.add(button(this, X + W / 2, 654, W - 40, 68, open ? T.common.play : T.common.locked, () => startLevel(this, n), { fill: COL.accent }).setEnabled(open));
  }

  update(_t: number, d: number) {
    this.t += d / 1000;
    this.portrait?.update(d / 1000, idleActor());
    this.plane.y += Math.sin(this.t * 3) * 0.25; this.ship.y += Math.cos(this.t * 2) * 0.2;
  }

  private mapTexture(): string {
    return makeTex(this, 'worldmap', GAME_W, GAME_H, (c) => {
      const g = c.createLinearGradient(0, 0, 0, GAME_H); g.addColorStop(0, '#1a7fc0'); g.addColorStop(1, '#0e5a94');
      c.fillStyle = g; c.fillRect(0, 0, GAME_W, GAME_H);
      c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(MX, MY + (i * MH) / 8); c.lineTo(MX + MW, MY + (i * MH) / 8); c.stroke(); }
      for (let i = 0; i < 13; i++) { c.beginPath(); c.moveTo(MX + (i * MW) / 12, MY); c.lineTo(MX + (i * MW) / 12, MY + MH); c.stroke(); }
      const land = (pts: number[], col = '#7ccf6a') => { blob(c, pts.map((v, i) => (i % 2 ? MY + v * MH : MX + v * MW)), 0.5); fillStroke(c, col, 4, '#2f7a3a'); };
      land([0.1, 0.16, 0.2, 0.12, 0.3, 0.16, 0.31, 0.28, 0.26, 0.36, 0.24, 0.46, 0.2, 0.52, 0.16, 0.44, 0.1, 0.34, 0.05, 0.22]);       // Сев. Америка
      land([0.27, 0.56, 0.34, 0.58, 0.38, 0.66, 0.35, 0.78, 0.31, 0.9, 0.28, 0.84, 0.26, 0.7]);                                        // Юж. Америка
      land([0.45, 0.24, 0.5, 0.2, 0.57, 0.22, 0.58, 0.32, 0.55, 0.4, 0.5, 0.38, 0.46, 0.42, 0.44, 0.34], '#8fd47a');                   // Европа
      land([0.46, 0.46, 0.54, 0.44, 0.62, 0.5, 0.63, 0.62, 0.59, 0.76, 0.56, 0.86, 0.52, 0.78, 0.48, 0.62, 0.44, 0.54], '#e0c878');    // Африка
      land([0.6, 0.2, 0.7, 0.14, 0.84, 0.16, 0.93, 0.24, 0.9, 0.38, 0.82, 0.44, 0.78, 0.56, 0.72, 0.5, 0.68, 0.54, 0.64, 0.44, 0.6, 0.34]); // Азия
      land([0.8, 0.72, 0.88, 0.7, 0.93, 0.78, 0.9, 0.86, 0.82, 0.84], '#e8b068');                                                       // Австралия
      land([0.34, 0.1, 0.4, 0.08, 0.41, 0.15, 0.36, 0.17], '#f4f8ff');                                                                  // Гренландия
      land([0.41, 0.19, 0.445, 0.185, 0.45, 0.215, 0.42, 0.225], '#dff0ff');                                                            // Исландия
      land([0.36, 0.445, 0.385, 0.44, 0.39, 0.475, 0.365, 0.485], '#ffe08a');                                                           // Солария
      for (const [x, y] of [[0.08, 0.5], [0.675, 0.6], [0.8, 0.62], [0.87, 0.42]]) { ell(c, MX + x * MW, MY + y * MH, 9, 6); fillStroke(c, '#8fd47a', 3, '#2f7a3a'); }
      c.fillStyle = 'rgba(255,255,255,0.9)'; blob(c, [MX + 0.1 * MW, MY + MH - 8, MX + 0.5 * MW, MY + MH - 26, MX + 0.9 * MW, MY + MH - 8, MX + 0.5 * MW, MY + MH + 30], 0.5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = 'bold 15px system-ui'; c.textAlign = 'center'; c.fillText('СОЛАРИЯ', MX + 0.375 * MW, MY + 0.52 * MH);
      star(c, MX + 0.5 * MW, MY + MH - 6, 6); c.fillStyle = '#9fe8ff'; c.fill();
    });
  }
  private planeTexture(): string {
    return makeTex(this, 'map_plane', 96, 64, (c) => {
      c.translate(48, 34);
      blob(c, [-34, 0, -20, -10, 20, -10, 38, -2, 20, 8, -22, 8], 0.5); fillStroke(c, '#ff4d6d', 3);
      c.beginPath(); c.moveTo(-6, -6); c.lineTo(-18, -26); c.lineTo(4, -24); c.lineTo(14, -6); c.closePath(); fillStroke(c, '#ffc21a', 3);
      c.beginPath(); c.moveTo(-30, -4); c.lineTo(-40, -20); c.lineTo(-26, -18); c.lineTo(-20, -6); c.closePath(); fillStroke(c, '#ffc21a', 3);
      ell(c, 18, -3, 8, 5); fillStroke(c, '#bfe8ff', 2);
    });
  }
  private shipTexture(): string {
    return makeTex(this, 'map_ship', 150, 90, (c) => {
      c.translate(75, 38);
      ell(c, 0, 0, 62, 24); fillStroke(c, '#3a4660', 3.5); c.fillStyle = '#fbfbf5'; ell(c, 4, 4, 42, 12); c.fill();
      c.fillStyle = '#ff9a1f'; c.beginPath(); c.moveTo(58, -5); c.lineTo(74, 1); c.lineTo(58, 7); c.fill();
      c.fillStyle = '#111'; ell(c, 40, -6, 4, 4); c.fill();
      c.beginPath(); c.roundRect(-18, 24, 36, 12, 4); fillStroke(c, '#22262e', 2.5);
      c.fillStyle = '#c8203a'; c.beginPath(); c.moveTo(-60, 0); c.lineTo(-74, -16); c.lineTo(-68, 0); c.lineTo(-74, 16); c.fill();
    });
  }
}
