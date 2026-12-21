import Phaser from 'phaser';
import type { Cutscene, Mood } from '../data/types';
import { GAME_W, GAME_H } from '../render/iso';
import { arenaTexture } from '../render/arena';
import { visualOf } from '../data/levels';
import { OPP_BY_ID } from '../data/opponents';
import { Character, idleActor, type Actor } from '../render/character';
import { PenguinActor, type PenguinKind } from '../render/penguin';
import { button, label, plain, COL, go, fadeIn } from '../ui/kit';
import { save } from '../save/save';
import { audio } from '../audio/audio';
import { sfx } from '../audio/sfx';
import { T } from '../i18n/ru';
import { POSTERS } from '../i18n/story.ru';

export interface CutsceneData { scene: Cutscene; next: { key: string; data?: object }; }

const PENG: Record<string, PenguinKind> = { boss: 'boss', general1: 'general1', general2: 'general2', spy: 'spy', commentator: 'commentator' };

/** Катсцена в формате визуальной новеллы: портреты, реплики, пропуск. */
export class CutsceneScene extends Phaser.Scene {
  private d!: CutsceneData;
  private i = 0;
  private actors = new Map<string, Actor>();
  private nameT!: Phaser.GameObjects.Text; private text!: Phaser.GameObjects.Text; private namePlate!: Phaser.GameObjects.Graphics;
  private full = ''; private shown = 0; private typeAcc = 0; private done = false;
  private current: string | null = null; private rightWho: string | null = null;
  constructor() { super('Cutscene'); }
  init(d: CutsceneData) { this.d = d; this.i = 0; this.actors = new Map(); this.current = null; this.rightWho = null; this.done = false; }

  create() {
    fadeIn(this);
    const sc = this.d.scene;
    const bg = this.add.image(GAME_W / 2, GAME_H / 2, arenaTexture(this, sc.bg, visualOf(sc.bg), POSTERS, false)).setScale(1.08);
    this.tweens.add({ targets: bg, x: GAME_W / 2 + 20, duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x061e2e, 0.22);
    if (sc.music) audio.playMusic(sc.music);
    const g = this.add.graphics().setDepth(10);
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(64, 506, 1160, 190, 22);
    g.fillStyle(0xfff8e8, 0.97); g.fillRoundedRect(60, 500, 1160, 190, 22);
    g.lineStyle(5, COL.ink, 1); g.strokeRoundedRect(60, 500, 1160, 190, 22);
    this.namePlate = this.add.graphics().setDepth(11);
    this.nameT = label(this, 0, 500, '', 26, 0xffffff, { strokeW: 0 }).setDepth(12);
    this.text = plain(this, 96, 536, '', 28, COL.ink, 1090).setDepth(12);
    const hint = label(this, 1180, 664, '▼', 24, COL.accent, { strokeW: 0 }).setDepth(12);
    this.tweens.add({ targets: hint, y: 670, duration: 400, yoyo: true, repeat: -1 });
    button(this, GAME_W - 110, 44, 190, 54, T.common.skip + ' »', () => this.finish(), { fill: COL.dark, size: 22 }).setDepth(20);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (p.y > 90) this.advance(); });
    this.input.keyboard?.on('keydown-SPACE', () => this.advance());
    this.input.keyboard?.on('keydown-ENTER', () => this.advance());
    this.input.keyboard?.on('keydown-ESC', () => this.finish());
    this.events.once('shutdown', () => this.input.keyboard?.removeAllListeners());
    this.showLine();
  }

  private actorFor(who: string): Actor | null {
    if (who === 'narrator') return null;
    let a = this.actors.get(who);
    if (a) return a;
    const left = who === 'hero';
    if (who === 'hero') { a = new Character(this, save().data.look); a.setBaseScale(2.3); }
    else if (PENG[who] || !OPP_BY_ID[who]?.look) { const k = PENG[who] ?? 'soldier'; a = new PenguinActor(this, k); a.setBaseScale(k === 'boss' ? 1.9 : 1.45); }
    else { a = new Character(this, OPP_BY_ID[who].look!); a.setBaseScale(2.3); }
    a.root.setPosition(left ? 300 : 980, a instanceof Character ? 900 : 780); a.setFacing(left ? 1 : -1);
    (a.root as any).setDepth(5);
    a.root.setAlpha(0);
    this.tweens.add({ targets: a.root, alpha: 1, duration: 200 });
    this.actors.set(who, a);
    return a;
  }

  private nameOf(who: string): string {
    if (who === 'hero') return save().data.name;
    if (who === 'narrator') return '';
    return (T.story as Record<string, string>)[who] ?? OPP_BY_ID[who]?.name ?? who;
  }

  private showLine() {
    const ln = this.d.scene.lines[this.i];
    if (!ln) { this.finish(); return; }
    const who = ln.who;
    // справа одновременно только один собеседник
    if (who !== 'hero' && who !== 'narrator' && this.rightWho && this.rightWho !== who) { const old = this.actors.get(this.rightWho); if (old) old.root.setVisible(false); }
    const a = this.actorFor(who);
    if (who !== 'hero' && who !== 'narrator') { this.rightWho = who; a?.root.setVisible(true); }
    this.current = who;
    for (const [k, ac] of this.actors) { const on = k === who; ac.root.setAlpha(on ? 1 : 0.55); ac.setMood(on ? (ln.mood as Mood) ?? 'neutral' : null); }
    if (a) this.tweens.add({ targets: a.root, y: a.root.y - 12, duration: 90, yoyo: true });
    const name = this.nameOf(who);
    this.namePlate.clear();
    if (name) {
      const left = who === 'hero'; const w = Math.max(180, name.length * 17 + 50); const x = left ? 90 : 1190 - w;
      this.namePlate.fillStyle(left ? COL.accent : who in PENG ? COL.dark : COL.blue, 1); this.namePlate.fillRoundedRect(x, 476, w, 48, 14);
      this.namePlate.lineStyle(4, COL.ink, 1); this.namePlate.strokeRoundedRect(x, 476, w, 48, 14);
      this.nameT.setPosition(x + w / 2, 500).setText(name);
    } else this.nameT.setText('');
    this.full = ln.text.replace(/\{hero\}/g, save().data.name);
    this.shown = 0; this.typeAcc = 0; this.text.setText('');
    this.text.setFontStyle(who === 'narrator' ? 'italic' : 'bold');
    if (who in PENG && who !== 'commentator') sfx.quack(who === 'boss' ? 0.7 : who === 'general1' ? 0.9 : 1.2);
  }

  private advance() {
    if (this.done) return;
    if (this.shown < this.full.length) { this.shown = this.full.length; this.text.setText(this.full); return; }
    this.i++; sfx.click();
    this.showLine();
  }

  private finish() {
    if (this.done) return; this.done = true;
    const sv = save();
    if (!sv.data.storySeen.includes(this.d.scene.id)) { sv.data.storySeen.push(this.d.scene.id); sv.save(); }
    go(this, this.d.next.key, this.d.next.data);
  }

  update(_t: number, d: number) {
    const dt = d / 1000;
    for (const a of this.actors.values()) a.update(dt, idleActor());
    if (this.shown < this.full.length) {
      this.typeAcc += dt * 55;
      const n = Math.floor(this.typeAcc);
      if (n > 0) { this.typeAcc -= n; const before = this.shown; this.shown = Math.min(this.full.length, this.shown + n); this.text.setText(this.full.slice(0, this.shown)); if (Math.floor(before / 3) !== Math.floor(this.shown / 3)) sfx.text(); }
    }
  }
}
