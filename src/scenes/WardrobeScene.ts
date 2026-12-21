import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import { arenaTexture, ballTexture } from '../render/arena';
import { EXTRA_VISUALS } from '../data/levels';
import { Character, idleActor, CELEBRATIONS } from '../render/character';
import { CLOTH_COLORS, cloneLook } from '../data/catalog';
import { itemsOf, completeSet, SUPER_PRICES, SUPER_STORY, CELEBRATION_PRICES, type ItemDef, type SlotId } from '../data/items';
import type { Look, Outfit } from '../data/types';
import { button, label, plain, panel, header, go, fadeIn, COL, palette, coinBadge, toast, type Btn } from '../ui/kit';
import { save } from '../save/save';
import { sfx } from '../audio/sfx';
import { T } from '../i18n/ru';

type Tab = SlotId | 'super' | 'celebration';
const TABS: Tab[] = ['top', 'bottom', 'shoes', 'hat', 'glasses', 'bracelet', 'tape', 'ball', 'trail', 'super', 'celebration'];
const COLOR_KEY: Partial<Record<Tab, keyof Outfit>> = { top: 'topColor', bottom: 'bottomColor', shoes: 'shoesColor', hat: 'hatColor', glasses: 'glassesColor', bracelet: 'braceletColor', tape: 'tapeColor' };

/** Гардероб и магазин за внутриигровые монеты. Примерка — бесплатно, покупка — за заработанное. */
export class WardrobeScene extends Phaser.Scene {
  private look!: Look; private ch!: Character; private pane!: Phaser.GameObjects.Container;
  private tab: Tab = 'top'; private coins!: ReturnType<typeof coinBadge>;
  private pending: ItemDef | null = null; private t = 0; private spin = true;
  private tabBtns: Btn[] = []; private setT!: Phaser.GameObjects.Text; private ball!: Phaser.GameObjects.Image;
  private demoCel: string | null = null; private demoT = 0;
  constructor() { super('Wardrobe'); }

  create() {
    const sv = save();
    fadeIn(this);
    this.pending = null;
    this.look = cloneLook(sv.data.look);
    this.add.image(0, 0, arenaTexture(this, 'menu', EXTRA_VISUALS.menu, [], false)).setOrigin(0);
    header(this, T.wardrobe.title, () => this.leave('Menu'));
    this.coins = coinBadge(this, GAME_W - 100, 38, sv.data.coins);
    this.add.ellipse(190, 640, 260, 54, 0x000000, 0.2);
    this.ch = new Character(this, this.look); this.ch.root.setPosition(190, 640); this.ch.setBaseScale(1.75);
    this.ball = this.add.image(300, 560, ballTexture(this, sv.data.ballSkin)).setScale(0.9);
    this.setT = label(this, 190, 104, '', 18, COL.gold);
    button(this, 100, 688, 170, 48, T.wardrobe.appearance, () => this.leave('Editor', { back: 'Wardrobe' }), { fill: COL.dark, size: 18 });
    button(this, 285, 688, 180, 48, T.wardrobe.photo, () => this.leave('Photo'), { fill: COL.dark, size: 18 });
    // вкладки слотов — две колонки
    this.tabBtns = TABS.map((tb, i) => button(this, 440 + (i % 2) * 150, 118 + Math.floor(i / 2) * 58, 142, 50, T.wardrobe.slots[tb], () => this.setTab(tb), { fill: COL.blue, size: 17 }));
    panel(this, 600 + 130, 90, 520, 612);
    this.pane = this.add.container(0, 0);
    this.setTab('top');
  }

  private leave(key: string, data?: object) { this.revert(); save().save(); go(this, key, data); }
  private revert() { if (this.pending) { this.look = cloneLook(save().data.look); this.pending = null; this.ch.setLook(this.look); this.ch.setBaseScale(1.75); } }

  private setTab(tb: Tab) {
    this.revert();
    this.tab = tb;
    this.tabBtns.forEach((b, i) => b.setFill(TABS[i] === tb ? COL.accent : COL.blue));
    this.refresh();
  }

  private refresh() {
    const p = this.pane; p.removeAll(true);
    const sv = save(), d = sv.data, tb = this.tab;
    const X = 750, W = 480;
    this.coins.set(d.coins);
    const set = completeSet(this.look.outfit);
    this.setT.setText(set ? `✨ ${T.wardrobe.setBonus}` : '');
    const grid = (n: number, i: number) => ({ x: X + (i % 2) * (W / 2 + 4) + W / 4 - 2, y: 130 + Math.floor(i / 2) * 60 });
    if (tb === 'super') {
      const all = ['fire', ...SUPER_STORY, 'tsunami'];
      all.forEach((id, i) => {
        const own = d.supers.includes(id), price = SUPER_PRICES[id] ?? 0, eq = d.superEquipped === id;
        const g = grid(all.length, i);
        const name = (T.supers as Record<string, string>)[id];
        const txt = own ? (eq ? '✓ ' + name : name) : price > 0 ? `${name} · ${price}¤` : `🔒 ${name}`;
        p.add(button(this, g.x, g.y, W / 2 - 8, 52, txt, () => {
          if (own) { d.superEquipped = id; sv.save(); }
          else if (price > 0) { if (d.coins >= price) { d.coins -= price; d.supers.push(id); d.superEquipped = id; sv.save(); sfx.buy(); } else { sfx.deny(); toast(this, T.wardrobe.notEnough); } }
          else toast(this, T.wardrobe.byStory);
          this.refresh();
        }, { fill: eq ? COL.green : own ? COL.blue : price > 0 ? COL.gold : COL.grey, size: 17 }));
      });
      p.add(plain(this, X + 10, 340, (T.superDesc as Record<string, string>)[d.superEquipped] ?? '', 20, COL.ink, W - 20));
      p.add(plain(this, X + 10, 420, 'Суперудар заряжается комбо, эйсами и блоками.\nКнопка L (или СУПЕР) — когда шкала полна.', 17, 0x55606e, W - 20));
      return;
    }
    if (tb === 'celebration') {
      p.add(plain(this, X + 10, 100, `${T.wardrobe.pick3}: ${d.celebrationPicks.length}/3`, 18, COL.ink));
      CELEBRATIONS.forEach((id, i) => {
        const own = d.celebrations.includes(id), price = CELEBRATION_PRICES[id] ?? 0, picked = d.celebrationPicks.includes(id);
        const g = grid(10, i); g.y += 26;
        const name = (T.celebrations as Record<string, string>)[id];
        p.add(button(this, g.x, g.y, W / 2 - 8, 52, own ? (picked ? '★ ' + name : name) : `${name} · ${price}¤`, () => {
          this.demoCel = id; this.demoT = 0;
          if (!own) { if (d.coins >= price) { d.coins -= price; d.celebrations.push(id); sfx.buy(); } else { sfx.deny(); toast(this, T.wardrobe.notEnough); } }
          else if (picked) { if (d.celebrationPicks.length > 1) d.celebrationPicks = d.celebrationPicks.filter((c) => c !== id); }
          else { if (d.celebrationPicks.length >= 3) d.celebrationPicks.shift(); d.celebrationPicks.push(id); }
          sv.save(); this.refresh();
        }, { fill: picked ? COL.green : own ? COL.blue : COL.gold, size: 17 }));
      });
      return;
    }
    const items = itemsOf(tb);
    const cur = tb === 'ball' ? d.ballSkin : tb === 'trail' ? d.trail : (this.look.outfit as any)[tb];
    items.forEach((it, i) => {
      const own = sv.owns(it.id), eq = cur === it.value;
      const g = grid(items.length, i);
      const name = ((T.items as any)[tb] as Record<string, string>)[it.value] ?? it.value;
      const txt = own ? (eq ? '✓ ' + name : name) : it.story ? `🔒 ${name}` : `${name} · ${it.price}¤`;
      p.add(button(this, g.x, g.y, W / 2 - 8, 52, txt, () => this.pickItem(it), { fill: eq ? (own ? COL.green : COL.gold) : own ? COL.blue : it.story ? COL.grey : COL.gold, size: name.length > 16 ? 14 : 17 }));
    });
    let y = 130 + Math.ceil(items.length / 2) * 60 + 6;
    if (this.pending) {
      const it = this.pending;
      p.add(button(this, X + W / 2, y + 20, W - 40, 60, `${T.common.buy} · ${it.price} ¤`, () => {
        if (sv.buy(it.id, it.price)) { sfx.buy(); this.pending = null; this.commit(it); toast(this, '✓'); } else { sfx.deny(); toast(this, T.wardrobe.notEnough); }
        this.refresh();
      }, { fill: COL.accent }));
      y += 66;
    }
    const ck = COLOR_KEY[tb];
    if (ck) {
      p.add(plain(this, X + 10, y, T.wardrobe.color, 18, COL.ink));
      p.add(palette(this, X + 36, y + 50, CLOTH_COLORS, 9, (this.look.outfit as any)[ck], (c) => {
        (this.look.outfit as any)[ck] = c; this.ch.setLook(this.look); this.ch.setBaseScale(1.75);
        if (!this.pending) { (d.look.outfit as any)[ck] = c; sv.save(); }
      }, 18));
    }
  }

  private commit(it: ItemDef) {
    const d = save().data;
    if (it.slot === 'ball') { d.ballSkin = it.value; this.ball.setTexture(ballTexture(this, it.value)); }
    else if (it.slot === 'trail') d.trail = it.value;
    else { (this.look.outfit as any)[it.slot] = it.value; d.look = cloneLook(this.look); this.ch.setLook(this.look); this.ch.setBaseScale(1.75); }
    save().save();
  }

  private pickItem(it: ItemDef) {
    const sv = save();
    if (sv.owns(it.id)) { this.revert(); this.commit(it); }
    else if (it.story) { toast(this, T.wardrobe.byStory); }
    else {
      // примерка некупленного
      this.revert(); this.pending = it;
      if (it.slot === 'ball') this.ball.setTexture(ballTexture(this, it.value));
      else if (it.slot !== 'trail') { (this.look.outfit as any)[it.slot] = it.value; this.ch.setLook(this.look); this.ch.setBaseScale(1.75); }
    }
    this.refresh();
  }

  update(_t: number, dms: number) {
    const dt = dms / 1000; this.t += dt;
    // «вращение» модели: разворачивается то одним, то другим боком
    const ph = (this.t % 6) / 6;
    const sx = ph < 0.45 ? 1 : ph < 0.5 ? 1 - (ph - 0.45) * 40 : ph < 0.95 ? -1 : -1 + (ph - 0.95) * 40;
    this.ch.root.scaleX = 1.75 * this.look.height * (Math.abs(sx) < 0.08 ? 0.08 : sx);
    const s = idleActor();
    if (this.demoCel) { this.demoT += dt; s.anim = 'cheer'; s.animT = this.demoT; s.celebration = this.demoCel; if (this.demoT > 2.4) this.demoCel = null; }
    this.ch.update(dt, s);
    this.ball.rotation += dt; this.ball.y = 560 + Math.sin(this.t * 2.4) * 8;
  }
}
