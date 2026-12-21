import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import type { MatchResult } from '../game/setup';
import { applyResult, type RewardSummary } from '../game/progress';
import { afterWin } from '../game/flow';
import { LEVELS, LEVEL_BY_ID, visualOf } from '../data/levels';
import { OPP_BY_ID } from '../data/opponents';
import { arenaTexture } from '../render/arena';
import { Character, idleActor, type Actor, type ActorState } from '../render/character';
import { PenguinActor } from '../render/penguin';
import { button, label, plain, panel, go, fadeIn, COL, toast } from '../ui/kit';
import { save } from '../save/save';
import { sfx } from '../audio/sfx';
import { T } from '../i18n/ru';
import { STORY_LOSE, POSTERS } from '../i18n/story.ru';

/** Экран результатов: счёт, звёзды, статистика, награды и фото на память. */
export class ResultsScene extends Phaser.Scene {
  private res!: MatchResult; private sum!: RewardSummary;
  private actors: { a: Actor; s: ActorState }[] = [];
  constructor() { super('Results'); }
  init(d: MatchResult) { this.res = d; this.actors = []; }

  create() {
    fadeIn(this);
    const res = this.res, sv = save();
    this.sum = applyResult(res, sv);
    const sum = this.sum, mode = res.setup.mode;
    const opp = OPP_BY_ID[res.setup.oppId], lv = LEVEL_BY_ID[res.setup.locationId] ?? LEVELS[0];
    const versus = mode === 'versus';
    this.add.image(0, 0, arenaTexture(this, lv.id, visualOf(lv.id), POSTERS, false)).setOrigin(0);
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x061e2e, 0.35);

    // «фото»: героиня и соперница на фоне локации
    const hero = new Character(this, sv.data.look); hero.setBaseScale(1.25); hero.root.setPosition(150, 640);
    const oa: Actor = opp.look ? new Character(this, opp.look) : new PenguinActor(this, 'boss');
    oa.setBaseScale(opp.look ? 1.25 : 1.1); oa.root.setPosition(330, 640); oa.setFacing(-1);
    const picks = sv.data.celebrationPicks;
    this.actors.push({ a: hero, s: { ...idleActor(), anim: res.won ? 'cheer' : 'sad', animT: 0, celebration: picks[0] ?? 'fist' } });
    this.actors.push({ a: oa, s: { ...idleActor(), anim: res.won ? (sum.firstWin || mode !== 'campaign' ? 'cheer' : 'sad') : 'cheer', animT: 0, celebration: 'wave' } });
    if (res.won && mode === 'campaign') oa.setMood('happy');

    panel(this, 470, 24, 780, 672, COL.panel, 0.97);
    const title = versus ? `${res.won ? sv.data.name : opp.name} — ${T.results.win}` : mode === 'challenge' ? (res.won ? T.challenges.done : T.challenges.fail) : res.won ? T.results.win : T.results.lose;
    label(this, 860, 70, title, versus ? 36 : 54, res.won ? COL.accent : COL.blue, { stroke: 0xffffff, strokeW: 8 });
    if (mode !== 'challenge') plain(this, 860, 112, `${sv.data.name}  ${res.sets[0]} : ${res.sets[1]}  ${opp.name}     (${res.setHistory.map((s) => s.join(':')).join(', ')})`, 20, COL.ink, 740, 'center').setOrigin(0.5, 0);
    else plain(this, 860, 112, `${res.setup.challenge!.title}: ${res.challengeValue ?? 0} / ${res.setup.challenge!.target}`, 22, COL.ink, 740, 'center').setOrigin(0.5, 0);

    let y = 158;
    if (mode === 'campaign' && res.won) {
      const texts = [T.results.stars[0], T.results.stars[1], lv.challenge.text];
      [1, 2, 4].forEach((b, i) => {
        const on = (sum.bits & b) !== 0;
        const st = label(this, 520, y + 12 + i * 32, on ? '★' : '☆', 34, on ? COL.gold : COL.grey, { strokeW: 4 }).setScale(0);
        this.tweens.add({ targets: st, scale: 1, delay: 300 + i * 350, duration: 260, ease: 'Back.out', onStart: () => { if (on) sfx.star(); } });
        plain(this, 548, y + i * 32, texts[i], 18, on ? COL.ink : 0x7a8696, 660);
      });
      y += 102;
    } else if (!res.won && mode === 'campaign') {
      plain(this, 860, y, STORY_LOSE[Math.floor(Math.random() * STORY_LOSE.length)].replace(/\{hero\}/g, sv.data.name), 21, COL.ink, 700, 'center').setOrigin(0.5, 0);
      y += 76;
    }
    // статистика
    const S = T.results.stats, a = res.stats[0], b = res.stats[1];
    const rows: [string, number, number][] = [[S.points, a.points, b.points], [S.aces, a.aces, b.aces], [S.blocks, a.blocks, b.blocks], [S.perfects, a.perfects, b.perfects], [S.spikes, a.spikes, b.spikes], [S.supers, a.supers, b.supers], [S.counters, a.counters, b.counters], [S.combo, a.combosMax, b.combosMax], [S.errors, a.errors, b.errors]];
    const g = this.add.graphics();
    rows.forEach((r, i) => {
      const yy = y + i * 25;
      if (i % 2 === 0) { g.fillStyle(COL.ink, 0.07); g.fillRoundedRect(500, yy - 2, 720, 24, 8); }
      plain(this, 860, yy, r[0], 16, COL.ink).setOrigin(0.5, 0);
      plain(this, 600, yy, String(r[1]), 17, COL.accent).setOrigin(0.5, 0);
      if (mode !== 'challenge') plain(this, 1120, yy, String(r[2]), 17, 0x1486b8).setOrigin(0.5, 0);
    });
    y += rows.length * 25 + 2;
    plain(this, 860, y, `${S.rally}: ${a.longestRally}`, 17, 0x55606e).setOrigin(0.5, 0);
    y += 26;
    // награды
    const rewards: string[] = [];
    if (sum.coins > 0 && !versus) rewards.push(`+${sum.coins} ${T.common.coins}`);
    if (sum.gift) rewards.push(`${T.story.gift}: ${sum.gift.text}`);
    for (const e of sum.extra) rewards.push(e);
    if (sum.unlockedOpp) rewards.push(`${opp.name} ${T.results.unlockedOpp}`);
    if (rewards.length) {
      const gp = this.add.graphics(); gp.fillStyle(COL.gold, 0.3); gp.fillRoundedRect(500, y, 720, 23 * rewards.length + 10, 12);
      rewards.forEach((r, i) => plain(this, 860, y + 5 + i * 23, r, 16, 0x7a4a00, 700, 'center').setOrigin(0.5, 0));
      if (sum.coins) this.time.delayedCall(900, () => sfx.coin());
    }
    // кнопки
    const by = 662;
    const back = mode === 'campaign' ? 'Map' : mode === 'challenge' ? 'Challenges' : 'Menu';
    if (mode === 'campaign' && res.won) {
      button(this, 1040, by, 340, 58, T.common.next + ' ›', () => afterWin(this, res.setup.level!, sum.firstWin), { fill: COL.accent });
      button(this, 680, by, 300, 58, T.common.retry, () => go(this, 'Match', res.setup), { fill: COL.blue });
    } else {
      button(this, 1040, by, 340, 58, T.common.retry, () => go(this, 'Match', res.setup), { fill: COL.accent });
      button(this, 680, by, 300, 58, mode === 'campaign' ? T.common.toMap : T.common.toMenu, () => go(this, back), { fill: COL.blue });
    }
    // фото на память — в альбом (только первая победа в кампании)
    if (mode === 'campaign' && res.won && sum.firstWin) {
      label(this, 240, 90, '📷 ' + T.results.photo, 24, 0xffffff);
      this.time.delayedCall(1700, () => this.takePhoto(lv.n, opp.id));
    }
  }

  private takePhoto(level: number, oppId: string) {
    const doFlash = () => {
      const flash = this.add.rectangle(235, 380, 450, 660, 0xffffff, 0.9).setDepth(50);
      this.tweens.add({ targets: flash, alpha: 0, duration: 400, onComplete: () => flash.destroy() });
      this.time.delayedCall(600, () => flash.active && flash.destroy());
    };
    sfx.shutter();
    try {
      this.game.renderer.snapshotArea(20, 250, 430, 420, (img) => {
        doFlash();
        try {
          const cv = document.createElement('canvas'); cv.width = 344; cv.height = 336;
          const c = cv.getContext('2d')!; c.drawImage(img as HTMLImageElement, 0, 0, 344, 336);
          const sv = save();
          sv.data.album = sv.data.album.filter((p) => p.level !== level);
          sv.data.album.push({ level, opp: oppId, date: Date.now(), data: cv.toDataURL('image/jpeg', 0.72) });
          sv.save();
          toast(this, T.photo.saved, 40);
        } catch { /* снимок не удался — не критично */ }
      });
    } catch { /* рендерер не поддерживает снимки */ }
  }

  update(_t: number, d: number) {
    const dt = d / 1000;
    for (const x of this.actors) { x.s.animT += dt; if (x.s.animT > 3.6) x.s.animT = 0; x.a.update(dt, x.s); }
  }
}
