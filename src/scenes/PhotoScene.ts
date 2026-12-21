import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import { arenaTexture } from '../render/arena';
import { LEVELS, visualOf } from '../data/levels';
import { Character, idleActor, CELEBRATIONS, type ActorState } from '../render/character';
import type { Mood } from '../data/types';
import { button, go, fadeIn, COL, cycler, toast, label } from '../ui/kit';
import { save } from '../save/save';
import { sfx } from '../audio/sfx';
import { T } from '../i18n/ru';
import { POSTERS } from '../i18n/story.ru';

const POSES: { name: string; s: Partial<ActorState> }[] = [
  { name: 'Стойка', s: {} }, { name: 'Готова', s: { ready: true } }, { name: 'Приём', s: { anim: 'bump', animT: 0.2, ready: true } },
  { name: 'Пас', s: { anim: 'set', animT: 0.2 } }, { name: 'Атака', s: { action: 'jump', z: 1, vz: 1, charge: 0.8 } }, { name: 'Блок', s: { action: 'jump', z: 1, anim: 'block', animT: 0.1 } },
  { name: 'Нырок', s: { action: 'dive' } }, ...CELEBRATIONS.map((c) => ({ name: (T.celebrations as Record<string, string>)[c], s: { anim: 'cheer', celebration: c } as Partial<ActorState> })),
];
const MOODS: (Mood | null)[] = [null, 'happy', 'wink', 'smug', 'surprised', 'angry'];
const MOOD_NAMES = ['Авто', 'Радость', 'Подмигнуть', 'Хитрая', 'Удивление', 'Боевая'];

/** Фото-комната: поза, фон, эмоция, сохранение PNG. */
export class PhotoScene extends Phaser.Scene {
  private ch!: Character; private bg!: Phaser.GameObjects.Image; private ui!: Phaser.GameObjects.Container;
  private pose = 0; private t = 0;
  constructor() { super('Photo'); }
  create() {
    fadeIn(this);
    const sv = save();
    const bgs = ['menu', ...LEVELS.filter((l) => sv.data.stars[l.n - 1] > 0 || l.n === 1).map((l) => l.id)];
    this.bg = this.add.image(0, 0, arenaTexture(this, 'menu', visualOf('menu'), POSTERS, false)).setOrigin(0);
    this.ch = new Character(this, sv.data.look); this.ch.root.setPosition(GAME_W / 2, 600); this.ch.setBaseScale(2);
    const ui = (this.ui = this.add.container(0, 0));
    ui.add(button(this, 92, 38, 150, 54, '‹ Назад', () => go(this, 'Wardrobe'), { fill: COL.blue, size: 24 }));
    ui.add(label(this, 210, 560, T.photo.pose, 20));
    ui.add(cycler(this, 210, 600, 330, POSES.map((_, i) => i), (i) => POSES[i].name, 0, (i) => { this.pose = i; this.t = 0; }));
    ui.add(label(this, 210, 646, T.photo.mood, 20));
    ui.add(cycler(this, 210, 686, 330, MOODS.map((_, i) => i), (i) => MOOD_NAMES[i], 0, (i) => this.ch.setMood(MOODS[i])));
    ui.add(label(this, 1070, 560, T.photo.bg, 20));
    ui.add(cycler(this, 1070, 600, 330, bgs, (id) => (id === 'menu' ? 'Солария' : LEVELS.find((l) => l.id === id)!.place), 'menu', (id) => this.bg.setTexture(arenaTexture(this, id, visualOf(id), POSTERS, false))));
    ui.add(button(this, 1070, 680, 330, 64, '📷 ' + T.photo.save, () => this.shoot(), { fill: COL.accent }));
    ui.add(button(this, GAME_W / 2, 686, 120, 50, '⟲', () => this.ch.setFacing(this.ch.root.scaleX > 0 ? -1 : 1), { fill: COL.dark }));
  }
  private shoot() {
    this.ui.setVisible(false); sfx.shutter();
    this.time.delayedCall(60, () => this.game.renderer.snapshot((img) => {
      this.ui.setVisible(true);
      try { const a = document.createElement('a'); a.href = (img as HTMLImageElement).src; a.download = `volley-${Date.now()}.png`; document.body.appendChild(a); a.click(); a.remove(); toast(this, T.photo.saved, 60); } catch { /* скачивание недоступно */ }
    }));
  }
  update(_t: number, d: number) {
    this.t += d / 1000;
    const p = POSES[this.pose].s;
    const s: ActorState = { ...idleActor(), ...p };
    if (p.anim === 'cheer') s.animT = this.t;
    this.ch.root.y = 600 - (s.z > 0 ? 90 : 0);
    this.ch.update(d / 1000, s);
  }
}
