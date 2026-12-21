import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import { arenaTexture } from '../render/arena';
import { EXTRA_VISUALS } from '../data/levels';
import { Character, idleActor } from '../render/character';
import { HAIR_IDS } from '../render/parts';
import { SKIN_TONES, HAIR_COLORS, EYE_COLORS, cloneLook, CLOTH_COLORS } from '../data/catalog';
import type { Look, BuildId } from '../data/types';
import { button, label, plain, panel, header, go, fadeIn, COL, palette, tabs, cycler, slider } from '../ui/kit';
import { save } from '../save/save';
import { T } from '../i18n/ru';
import { startIntro } from '../game/flow';

/** Редактор героини: лицо, волосы, тело. Внешность влияет только на вид. */
export class EditorScene extends Phaser.Scene {
  private look!: Look; private ch!: Character; private pane!: Phaser.GameObjects.Container;
  private first = false; private back = 'Menu'; private t = 0; private nameT!: Phaser.GameObjects.Text;
  constructor() { super('Editor'); }
  init(d: { first?: boolean; back?: string }) { this.first = !!d?.first; this.back = d?.back ?? 'Menu'; }

  create() {
    const sv = save();
    fadeIn(this);
    this.look = cloneLook(sv.data.look);
    this.add.image(0, 0, arenaTexture(this, 'menu', EXTRA_VISUALS.menu, [], false)).setOrigin(0);
    header(this, T.editor.title, this.first ? undefined : () => this.finish());
    this.add.ellipse(250, 650, 300, 60, 0x000000, 0.2);
    this.ch = new Character(this, this.look); this.ch.root.setPosition(250, 650); this.ch.setBaseScale(1.9);
    panel(this, 90, 86, 320, 56, COL.dark, 0.8, 14, 0xffffff);
    this.nameT = label(this, 250, 114, sv.data.name + ' ✎', 26, 0xffffff, { strokeW: 0 });
    this.add.zone(250, 114, 320, 56).setInteractive({ cursor: 'pointer' }).on('pointerdown', () => {
      const n = window.prompt(T.editor.namePrompt, sv.data.name);
      if (n && n.trim()) { sv.data.name = n.trim().slice(0, 16); this.nameT.setText(sv.data.name + ' ✎'); }
    });
    button(this, 140, 690, 180, 50, T.common.random, () => this.randomize(), { fill: COL.dark, size: 20 });
    button(this, 360, 690, 180, 50, '⟲', () => this.ch.setFacing(this.ch.root.scaleX > 0 ? -1 : 1), { fill: COL.dark, size: 24 });
    panel(this, 500, 90, 750, 536);
    tabs(this, 510, 124, 730, T.editor.tabs.slice(0, 3), 0, (i) => this.showTab(i));
    this.pane = this.add.container(0, 0);
    this.showTab(0);
    button(this, 875, 672, 420, 70, this.first ? T.editor.start : T.common.done, () => this.finish(), { fill: COL.accent });
  }

  private apply() { this.ch.setLook(this.look); this.ch.setBaseScale(1.9); }

  private showTab(i: number) {
    const p = this.pane; p.removeAll(true);
    const l = this.look, E = T.editor;
    const row = (y: number, name: string) => p.add(plain(this, 530, y - 12, name, 20, COL.ink));
    const cyc = <V,>(y: number, name: string, vals: V[], cur: V, names: (v: V) => string, set: (v: V) => void) => { row(y, name); p.add(cycler(this, 880, y, 330, vals, names, cur, (v) => { set(v); this.apply(); })); };
    const pal = (y: number, name: string, cols: number[], cur: number, set: (c: number) => void, perRow = 9) => { row(y, name); p.add(palette(this, 720, y, cols, perRow, cur, (c) => { set(c); this.apply(); }, 17)); };
    const sld = (y: number, name: string, v: number, set: (v: number) => void) => { row(y, name); p.add(slider(this, 730, y, 440, v, (x) => { set(x); this.apply(); })); };
    const num = (n: number) => (v: number) => `${v + 1} / ${n}`;
    if (i === 0) {
      cyc(200, E.face, [0, 1, 2, 3], l.face, num(4), (v) => (l.face = v));
      cyc(264, E.eyes, [0, 1, 2], l.eyes, num(3), (v) => (l.eyes = v));
      pal(328, E.eyeColor, EYE_COLORS, l.eyeColor, (c) => (l.eyeColor = c));
      cyc(392, E.brows, [0, 1, 2], l.brows, num(3), (v) => (l.brows = v));
      cyc(456, E.makeup, [0, 1, 2, 3], l.makeup, (v) => (v === 0 ? T.common.off : `${v} / 3`), (v) => (l.makeup = v));
      cyc(520, E.freckles, [false, true], l.freckles, (v) => (v ? T.common.yes : T.common.no), (v) => (l.freckles = v));
    } else if (i === 1) {
      cyc(200, E.hair, HAIR_IDS, l.hair, (v) => `${HAIR_IDS.indexOf(v) + 1} / ${HAIR_IDS.length}`, (v) => (l.hair = v));
      pal(270, E.hairColor, HAIR_COLORS, l.hairColor, (c) => { if (l.hairColor2 === l.hairColor) l.hairColor2 = c; l.hairColor = c; }, 8);
      pal(400, E.hairTip, HAIR_COLORS, l.hairColor2, (c) => (l.hairColor2 = c), 8);
      p.add(plain(this, 530, 520, 'Разные цвета корней и кончиков дают градиент.', 16, 0x55606e, 680));
    } else {
      pal(200, E.skin, SKIN_TONES, l.skin, (c) => (l.skin = c), 6);
      const builds: BuildId[] = ['slim', 'athletic', 'muscular', 'solid'];
      cyc(318, E.build, builds, l.build, (v) => E.builds[v], (v) => (l.build = v));
      sld(378, E.height, (l.height - 0.92) / 0.16, (v) => (l.height = 0.92 + v * 0.16));
      sld(434, E.shoulders, (l.shoulders + 1) / 2, (v) => (l.shoulders = v * 2 - 1));
      sld(490, E.hips, (l.hips + 1) / 2, (v) => (l.hips = v * 2 - 1));
      sld(546, E.legs, (l.legs + 1) / 2, (v) => (l.legs = v * 2 - 1));
    }
  }

  private randomize() {
    const r = <X,>(a: readonly X[]) => a[Math.floor(Math.random() * a.length)];
    const l = this.look;
    l.skin = r(SKIN_TONES); l.hair = r(HAIR_IDS); l.hairColor = r(HAIR_COLORS); l.hairColor2 = Math.random() < 0.5 ? l.hairColor : r(HAIR_COLORS);
    l.eyeColor = r(EYE_COLORS); l.face = r([0, 1, 2, 3]); l.eyes = r([0, 1, 2]); l.brows = r([0, 1, 2]); l.makeup = r([0, 1, 2, 3]); l.freckles = Math.random() < 0.4;
    l.build = r(['slim', 'athletic', 'muscular', 'solid'] as const); l.height = 0.92 + Math.random() * 0.16;
    l.outfit.topColor = r(CLOTH_COLORS); l.outfit.bottomColor = r(CLOTH_COLORS);
    this.apply(); this.showTab(0);
  }

  private finish() {
    const sv = save();
    sv.data.look = cloneLook(this.look); sv.save();
    if (this.first) startIntro(this); else go(this, this.back);
  }

  update(_t: number, d: number) { this.t += d / 1000; this.ch.update(d / 1000, idleActor()); }
}
