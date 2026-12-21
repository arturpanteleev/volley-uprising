import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import { arenaTexture } from '../render/arena';
import { EXTRA_VISUALS, LEVELS } from '../data/levels';
import { button, label, go, fadeIn, COL, coinBadge, toast, panel, plain } from '../ui/kit';
import { T } from '../i18n/ru';
import { save } from '../save/save';
import { audio } from '../audio/audio';
import { Character, idleActor } from '../render/character';
import { PenguinActor } from '../render/penguin';
import type { MatchSetup } from '../game/setup';
import { CELEBRATIONS } from '../render/character';

let deferredInstall: any = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });

export class MenuScene extends Phaser.Scene {
  private hero!: Character; private peng!: PenguinActor; private t = 0;
  constructor() { super('Menu'); }
  create() {
    const sv = save();
    fadeIn(this);
    this.add.image(0, 0, arenaTexture(this, 'menu', EXTRA_VISUALS.menu, [], false)).setOrigin(0);
    audio.playMusic('menu');
    // логотип
    const logo = this.add.container(390, 120);
    logo.add(label(this, 0, 0, T.title, 62, 0xffffff, { stroke: COL.ink, strokeW: 12 }));
    logo.add(label(this, 0, 68, T.subtitle, 78, COL.accent, { stroke: 0xffffff, strokeW: 12 }).setAngle(-3));
    this.tweens.add({ targets: logo, y: 126, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    // героиня и пингвин-шпион
    this.hero = new Character(this, sv.data.look); this.hero.root.setPosition(300, 640); this.hero.setBaseScale(1.45);
    this.peng = new PenguinActor(this, 'spy'); this.peng.root.setPosition(560, 650); this.peng.setBaseScale(0.55); this.peng.setFacing(-1);
    this.add.image(590, 640, 'bush').setScale(1.5);
    label(this, 300, 690, sv.data.name, 26, 0xffffff);

    const x = 990; let y = 118;
    const first = sv.totalStars === 0 && !sv.data.storySeen.includes('intro');
    const b = (text: string, fn: () => void, fill: number = COL.blue, h = 62) => { const bt = button(this, x, y, 430, h, text, fn, { fill }); y += h + 14; return bt; };
    b(first ? T.menu.campaign : `${T.menu.campaign}  ★${sv.totalStars}`, () => go(this, first ? 'Editor' : 'Map', first ? { first: true } : undefined), COL.accent, 76);
    b(T.menu.quick, () => go(this, 'Quick', { versus: false }));
    b(T.menu.versus, () => go(this, 'Quick', { versus: true }));
    b(T.menu.challenges, () => go(this, 'Challenges'));
    b(T.menu.wardrobe, () => go(this, 'Wardrobe'), COL.green);
    b(T.menu.album, () => go(this, 'Album'), COL.green);
    const half = (text: string, dx: number, fn: () => void) => button(this, x + dx, y + 2, 208, 58, text, fn, { fill: COL.dark, size: 22 });
    half(T.menu.settings, -111, () => go(this, 'Settings'));
    half(T.menu.slots, 111, () => go(this, 'Slots'));
    coinBadge(this, 100, 36, sv.data.coins);
    button(this, 110, GAME_H - 40, 200, 50, T.menu.demo, () => {
      const lv = LEVELS[Math.floor(Math.random() * 14)];
      go(this, 'Match', { mode: 'demo', oppId: lv.opp, locationId: lv.id, length: 'blitz', difficulty: 'normal', powerups: true } as MatchSetup);
    }, { fill: COL.dark, size: 18 });
    button(this, 300, GAME_H - 40, 150, 50, T.menu.credits, () => this.showCredits(), { fill: COL.dark, size: 18 });
    if (deferredInstall) button(this, 480, GAME_H - 40, 190, 50, T.install, () => { deferredInstall.prompt(); deferredInstall = null; }, { fill: COL.gold, size: 18 });
    if (!audio.ready) toast(this, '🔊 ' + T.menu.tap, GAME_H - 100);
  }
  private showCredits() {
    const c = this.add.container(0, 0).setDepth(1000);
    c.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0, 0.6).setInteractive());
    c.add(panel(this, 290, 170, 700, 380));
    c.add(plain(this, GAME_W / 2, 320, T.credits, 22, COL.ink, 640, 'center').setOrigin(0.5));
    c.add(button(this, GAME_W / 2, 490, 200, 60, T.common.ok, () => c.destroy()));
  }
  update(_t: number, d: number) {
    const dt = d / 1000; this.t += dt;
    const cel = CELEBRATIONS[Math.floor(this.t / 4) % CELEBRATIONS.length];
    const cheer = this.t % 4 > 2.2;
    this.hero.update(dt, { ...idleActor(), anim: cheer ? 'cheer' : '', animT: cheer ? (this.t % 4) - 2.2 : 9, celebration: cel });
    this.peng.root.y = 650 + Math.max(0, Math.sin(this.t * 0.9)) * 40;
    this.peng.update(dt, idleActor());
  }
}
