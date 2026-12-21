import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../render/iso';
import { arenaTexture } from '../render/arena';
import { EXTRA_VISUALS, LEVELS } from '../data/levels';
import { OPPONENTS, OPP_BY_ID } from '../data/opponents';
import { button, label, plain, panel, header, go, fadeIn, COL, cycler, slider, toast, confirmBox, coinBadge } from '../ui/kit';
import { save, SLOT_COUNT } from '../save/save';
import { audio } from '../audio/audio';
import { sfx, vibrate } from '../audio/sfx';
import { T } from '../i18n/ru';
import type { MatchLength } from '../sim/rules';
import type { Difficulty } from '../sim/ai';
import type { ChallengeRun, MatchSetup } from '../game/setup';
import { Character, idleActor, type Actor } from '../render/character';
import { PenguinActor } from '../render/penguin';

const bg = (s: Phaser.Scene) => { s.add.image(0, 0, arenaTexture(s, 'menu', EXTRA_VISUALS.menu, [], false)).setOrigin(0); s.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x061e2e, 0.3); };
const LENS: MatchLength[] = ['full', 'short', 'blitz'];
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard'];

// ---------- настройки ----------
export class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }
  create() {
    fadeIn(this); bg(this);
    const sv = save(), st = sv.settings, S = T.settings;
    header(this, S.title, () => { sv.saveSettings(); go(this, 'Menu'); });
    panel(this, 140, 90, 1000, 616);
    const L = 180, R = 800;
    let y = 128;
    const row = (name: string, add: (y: number) => Phaser.GameObjects.GameObject) => { plain(this, L, y - 14, name, 23, COL.ink); add(y); y += 51; };
    const commit = () => { sv.saveSettings(); audio.setVolumes(st.music, st.sfx); };
    const onoff = (v: boolean) => (v ? T.common.on : T.common.off);
    row(S.music, (yy) => slider(this, R - 190, yy, 380, st.music, (v) => { st.music = v; commit(); }));
    row(S.sfx, (yy) => slider(this, R - 190, yy, 380, st.sfx, (v) => { st.sfx = v; commit(); sfx.bump(); }));
    row(S.vibration, (yy) => cycler(this, R, yy, 380, [true, false], onoff, st.vibration, (v) => { st.vibration = v; commit(); vibrate(60, v); }));
    row(S.difficulty, (yy) => cycler(this, R, yy, 380, DIFFS, (v) => S.difficulties[v], st.difficulty, (v) => { st.difficulty = v; commit(); }));
    row(S.length, (yy) => cycler(this, R, yy, 380, LENS, (v) => S.lengths[v], st.matchLength, (v) => { st.matchLength = v; commit(); }));
    row(S.powerups, (yy) => cycler(this, R, yy, 380, [true, false], onoff, st.powerups, (v) => { st.powerups = v; commit(); }));
    row(S.quality, (yy) => cycler(this, R, yy, 380, ['low', 'medium', 'high'] as const, (v) => S.qualities[v], st.quality, (v) => { st.quality = v; commit(); }));
    row(S.marker, (yy) => cycler(this, R, yy, 380, ['auto', 'on', 'off'] as const, (v) => (v === 'auto' ? T.common.auto : onoff(v === 'on')), st.landingMarker, (v) => { st.landingMarker = v; commit(); }));
    row(S.touch, (yy) => cycler(this, R, yy, 380, ['auto', 'on', 'off'] as const, (v) => (v === 'auto' ? T.common.auto : onoff(v === 'on')), st.touchControls, (v) => { st.touchControls = v; commit(); }));
    row(S.commentary, (yy) => cycler(this, R, yy, 380, [true, false], onoff, st.commentary, (v) => { st.commentary = v; commit(); }));
    button(this, 400, 668, 300, 50, S.controls, () => this.showControls(), { fill: COL.dark, size: 20 });
    button(this, 760, 668, 300, 50, S.fullscreen, () => { if (this.scale.isFullscreen) this.scale.stopFullscreen(); else this.scale.startFullscreen(); }, { fill: COL.dark, size: 20 });
  }
  private showControls() {
    const c = this.add.container(0, 0).setDepth(1000);
    c.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0, 0.65).setInteractive());
    c.add(panel(this, 160, 90, 960, 540));
    c.add(plain(this, GAME_W / 2, 330, [T.controls.solo, T.controls.pad, T.controls.versus, T.controls.touch].join('\n\n'), 19, COL.ink, 900, 'center').setOrigin(0.5));
    c.add(button(this, GAME_W / 2, 580, 200, 58, T.common.ok, () => c.destroy()));
  }
}

// ---------- слоты сохранений ----------
export class SlotsScene extends Phaser.Scene {
  constructor() { super('Slots'); }
  create() {
    fadeIn(this); bg(this);
    const sv = save(), S = T.slots;
    header(this, S.title, () => go(this, 'Menu'));
    for (let i = 0; i < SLOT_COUNT; i++) {
      const x = 60 + i * 400, d = sv.readSlot(i), active = sv.slot === i;
      panel(this, x, 110, 370, 560, active ? 0xfff0c0 : COL.panel);
      label(this, x + 185, 150, `${S.slot} ${i + 1}${active ? ' ✓' : ''}`, 30, COL.accent, { stroke: 0xffffff, strokeW: 5 });
      if (d) {
        const ch = new Character(this, d.look); ch.setBaseScale(0.85); ch.root.setPosition(x + 90, 420);
        plain(this, x + 180, 220, d.name, 26, COL.ink, 180);
        plain(this, x + 180, 262, `★ ${d.stars.reduce((a, b) => a + b, 0)} ${S.stars}\n¤ ${d.coins}\n${new Date(d.updated).toLocaleDateString('ru-RU')}`, 20, 0x55606e, 180);
      } else plain(this, x + 185, 300, S.empty, 22, 0x7a8696, 300, 'center').setOrigin(0.5);
      button(this, x + 185, 470, 320, 60, S.load, () => { sv.selectSlot(i); go(this, 'Menu'); }, { fill: COL.accent });
      button(this, x + 100, 540, 150, 50, S.exp, () => this.exportSlot(i), { fill: COL.blue, size: 20 }).setEnabled(!!d);
      button(this, x + 270, 540, 150, 50, S.imp, () => this.importSlot(i), { fill: COL.blue, size: 20 });
      button(this, x + 185, 610, 320, 50, S.del, () => confirmBox(this, S.confirmDel, () => { sv.deleteSlot(i); if (sv.slot === i) sv.selectSlot(i); this.scene.restart(); }), { fill: COL.dark, size: 20 }).setEnabled(!!d);
    }
  }
  private exportSlot(i: number) {
    try {
      const blob = new Blob([save().exportSlot(i)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `volley-uprising-slot${i + 1}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch { toast(this, T.slots.badFile); }
  }
  private importSlot(i: number) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return;
      f.text().then((txt) => { if (save().importSlot(txt, i)) { sfx.coin(); this.scene.restart(); } else { sfx.deny(); toast(this, T.slots.badFile); } }).catch(() => toast(this, T.slots.badFile));
    };
    inp.click();
  }
}

// ---------- альбом ----------
export class AlbumScene extends Phaser.Scene {
  constructor() { super('Album'); }
  create() {
    fadeIn(this); bg(this);
    const sv = save();
    header(this, `${T.album.title}  ${sv.data.album.length} / 15`, () => go(this, 'Menu'));
    const photos = sv.data.album.slice().sort((a, b) => a.level - b.level);
    if (!photos.length) { panel(this, 290, 280, 700, 160); plain(this, GAME_W / 2, 360, T.album.empty, 24, COL.ink, 640, 'center').setOrigin(0.5); return; }
    photos.forEach((ph, i) => {
      const col = i % 5, row = Math.floor(i / 5);
      const x = 140 + col * 250, y = 190 + row * 205;
      const fr = this.add.rectangle(x, y, 222, 190, 0xffffff).setStrokeStyle(3, COL.ink).setAngle(((i * 37) % 7) - 3);
      const key = `album_${sv.slot}_${ph.level}_${ph.date}`;
      const show = () => { if (!this.scene.isActive()) return; this.add.image(x, y - 12, key).setDisplaySize(200, 150).setAngle(fr.angle); };
      if (this.textures.exists(key)) show(); else { this.textures.once('addtexture-' + key, show); this.textures.addBase64(key, ph.data); }
      const lv = LEVELS[ph.level - 1];
      plain(this, x, y + 68, `${OPP_BY_ID[ph.opp]?.flag ?? ''} ${lv?.place ?? ''}`, 15, COL.ink).setOrigin(0.5, 0).setAngle(fr.angle).setDepth(2);
    });
  }
}

// ---------- быстрая игра и игра вдвоём ----------
export class QuickScene extends Phaser.Scene {
  private versus = false; private actor: Actor | null = null;
  constructor() { super('Quick'); }
  init(d: { versus?: boolean }) { this.versus = !!d?.versus; }
  create() {
    fadeIn(this); bg(this);
    const sv = save(), st = sv.settings, Q = T.quick;
    header(this, this.versus ? Q.versusTitle : Q.title, () => go(this, 'Menu'));
    const opps = OPPONENTS.filter((o, i) => i === 0 || sv.data.stars[i] > 0 || this.versus && o.id !== 'boss');
    let opp = opps[0], loc = LEVELS[0], diff = st.difficulty, len = st.matchLength;
    const me = ['', ...OPPONENTS.filter((o, i) => sv.data.stars[i] > 0).map((o) => o.id)]; let heroAs = '';
    panel(this, 60, 100, 420, 590); panel(this, 520, 100, 700, 480);
    const name = plain(this, 270, 120, '', 24, COL.accent, 380, 'center').setOrigin(0.5, 0);
    const bio = plain(this, 270, 560, '', 16, COL.ink, 380, 'center').setOrigin(0.5, 0);
    const showOpp = () => {
      this.actor?.destroy();
      this.actor = opp.look ? new Character(this, opp.look) : new PenguinActor(this, 'boss');
      this.actor.setBaseScale(opp.look ? 1.35 : 1.2); this.actor.root.setPosition(270, 540);
      name.setText(`${opp.flag} ${opp.name}`); bio.setText(`«${opp.title}»\n${T.supers[opp.superKind]}`);
    };
    showOpp();
    let y = 148;
    const row = (t: string, mk: (yy: number) => void) => { plain(this, 560, y - 14, t, 24, COL.ink); mk(y); y += 70; };
    if (!this.versus) row(Q.p1, (yy) => cycler(this, 960, yy, 440, me, (id) => (id ? OPP_BY_ID[id].name : sv.data.name), heroAs, (id) => (heroAs = id)));
    row(this.versus ? Q.p2 : Q.opponent, (yy) => cycler(this, 960, yy, 440, opps, (o) => o.name.length > 20 ? o.name.slice(0, 19) + '…' : o.name, opp, (o) => { opp = o; showOpp(); }));
    row(Q.location, (yy) => cycler(this, 960, yy, 440, LEVELS.filter((l) => sv.data.stars[l.n - 1] > 0 || l.n === 1 || this.versus), (l) => `${l.place}`, loc, (l) => (loc = l)));
    row(Q.difficulty, (yy) => cycler(this, 960, yy, 440, DIFFS, (v) => T.settings.difficulties[v], diff, (v) => (diff = v)));
    row(Q.length, (yy) => cycler(this, 960, yy, 440, LENS, (v) => T.settings.lengths[v], len, (v) => (len = v)));
    plain(this, 870, 500, this.versus ? T.controls.versus : opps.length < OPPONENTS.length ? Q.lockedOpp + ' — и она появится здесь.' : '', 15, 0x55606e, 660, 'center').setOrigin(0.5, 0);
    button(this, 870, 640, 500, 78, T.common.play, () => {
      const setup: MatchSetup = { mode: this.versus ? 'versus' : 'quick', oppId: opp.id, locationId: loc.id, length: len, difficulty: diff, powerups: st.powerups, heroAs: heroAs || undefined };
      go(this, 'Match', setup);
    }, { fill: COL.accent });
  }
  update(_t: number, d: number) { this.actor?.update(d / 1000, idleActor()); }
}

// ---------- испытания ----------
export const CHALLENGES: ChallengeRun[] = [
  { id: 'c_receive', title: 'Приёмщица', goalText: 'Прими 10 подач (Good или Perfect)', kind: 'receive', target: 10, reward: 120, lives: 4, oppDifficulty: 'normal', onlyOppServes: true },
  { id: 'c_perfect', title: 'Идеалистка', goalText: 'Сделай 5 Perfect-касаний подряд', kind: 'perfectStreak', target: 5, reward: 150, lives: 8, oppDifficulty: 'easy' },
  { id: 'c_aces', title: 'Пушка', goalText: 'Подай 3 эйса. Каждая неэйсовая подача — минус жизнь', kind: 'aces', target: 3, reward: 180, lives: 9, oppDifficulty: 'normal', onlyHeroServes: true },
  { id: 'c_spike', title: 'Молот', goalText: 'Выиграй 5 очков атакой', kind: 'spikePoints', target: 5, reward: 160, lives: 6, oppDifficulty: 'normal' },
  { id: 'c_block', title: 'Стена', goalText: 'Поставь 3 блока', kind: 'blocks', target: 3, reward: 200, lives: 8, oppDifficulty: 'hard' },
  { id: 'c_combo', title: 'Комбо-мастер', goalText: 'Собери комбо x6', kind: 'combo', target: 6, reward: 200, lives: 8, oppDifficulty: 'normal' },
  { id: 'c_survive', title: 'Выживание', goalText: 'Выиграй 7 очков у сложного ИИ, проиграв не больше 3', kind: 'survive', target: 7, reward: 300, lives: 3, oppDifficulty: 'hard' },
];

export class ChallengesScene extends Phaser.Scene {
  constructor() { super('Challenges'); }
  create() {
    fadeIn(this); bg(this);
    const sv = save();
    header(this, T.challenges.title, () => go(this, 'Menu'));
    coinBadge(this, GAME_W - 100, 38, sv.data.coins);
    CHALLENGES.forEach((ch, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 60 + col * 600, y = 100 + row * 150;
      const done = !!sv.data.challenges[ch.id];
      panel(this, x, y, 560, 132, done ? 0xe8ffd8 : COL.panel);
      plain(this, x + 20, y + 12, `${done ? '★ ' : ''}${ch.title}`, 26, COL.accent);
      plain(this, x + 20, y + 50, ch.goalText, 17, COL.ink, 370);
      plain(this, x + 20, y + 98, `${T.challenges.reward}: ${done ? Math.round(ch.reward * 0.25) : ch.reward} ¤   ·   ♥ ${ch.lives + 1}`, 16, 0x7a4a00);
      button(this, x + 470, y + 66, 150, 70, T.common.play, () => {
        const setup: MatchSetup = { mode: 'challenge', oppId: 'luana', locationId: LEVELS[i % 6].id, length: 'short', difficulty: 'normal', powerups: false, challenge: ch };
        go(this, 'Match', setup);
      }, { fill: COL.accent, size: 24 });
    });
  }
}
