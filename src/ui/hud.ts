import Phaser from 'phaser';
import type { MatchSim } from '../sim/match';
import { GAME_W, GAME_H } from '../render/iso';
import { label, plain, panel, button, COL } from './kit';
import { T } from '../i18n/ru';

export interface HudOpts { names: [string, string]; flags: [string, string]; onPause: () => void; showSuperHint: boolean; goal?: string; }

/** Табло турнирного стиля, шкалы сил и супера, баннеры и строка комментатора. */
export class Hud {
  layer: Phaser.GameObjects.Container;
  private pts: Phaser.GameObjects.Text[] = []; private sets: Phaser.GameObjects.Text[] = [];
  private serveDot: Phaser.GameObjects.Arc[] = [];
  private bars: Phaser.GameObjects.Graphics;
  private banner: Phaser.GameObjects.Text; private sub: Phaser.GameObjects.Text;
  private comm: Phaser.GameObjects.Container; private commText: Phaser.GameObjects.Text; private commT = 0;
  private wind: Phaser.GameObjects.Container; private windArrow: Phaser.GameObjects.Text;
  private setInfo: Phaser.GameObjects.Text; private hist: Phaser.GameObjects.Text;
  private superHint: Phaser.GameObjects.Text;
  private crack: Phaser.GameObjects.Graphics;
  private goalText?: Phaser.GameObjects.Text;
  private last = '';
  private board: Phaser.GameObjects.Container;

  constructor(private scene: Phaser.Scene, private o: HudOpts) {
    const L = (this.layer = scene.add.container(0, 0));
    const b = (this.board = scene.add.container(GAME_W / 2, 44));
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.25); g.fillRoundedRect(-322, -30, 648, 72, 16);
    g.fillStyle(COL.dark, 0.92); g.fillRoundedRect(-325, -36, 650, 72, 16);
    g.lineStyle(4, 0xffffff, 0.9); g.strokeRoundedRect(-325, -36, 650, 72, 16);
    g.fillStyle(COL.accent, 1); g.fillRoundedRect(-64, -36, 60, 72, 0);
    g.fillStyle(COL.blue, 1); g.fillRoundedRect(4, -36, 60, 72, 0);
    b.add(g);
    for (const i of [0, 1]) {
      const s = i === 0 ? -1 : 1;
      const name = this.o.names[i].length > 13 ? this.o.names[i].slice(0, 12) + '…' : this.o.names[i];
      b.add(label(scene, s * 200, -6, `${i === 0 ? this.o.flags[0] + ' ' : ''}${name}${i === 1 ? ' ' + this.o.flags[1] : ''}`, 22, 0xffffff, { strokeW: 0 }));
      this.pts.push(label(scene, s * 34, 0, '0', 40, 0xffffff, { stroke: 0x000000, strokeW: 3 }));
      this.sets.push(label(scene, s * 94, 0, '0', 26, COL.gold, { strokeW: 0 }));
      this.serveDot.push(scene.add.circle(s * 306, -6, 8, COL.gold).setStrokeStyle(2, 0xffffff));
      b.add([this.pts[i], this.sets[i], this.serveDot[i]]);
    }
    this.setInfo = label(scene, 0, 50, '', 18, 0xffffff, { strokeW: 4 });
    this.hist = label(scene, 0, 72, '', 16, 0xcfe8ff, { strokeW: 3 });
    this.crack = scene.add.graphics();
    b.add([this.setInfo, this.hist, this.crack]);
    this.bars = scene.add.graphics();
    this.banner = label(scene, GAME_W / 2, 190, '', 64, COL.gold, { strokeW: 10 }).setAlpha(0);
    this.sub = label(scene, GAME_W / 2, 246, '', 28, 0xffffff).setAlpha(0);
    // комментатор
    this.comm = scene.add.container(GAME_W / 2, GAME_H - 34).setAlpha(0);
    const cg = scene.add.graphics(); cg.fillStyle(COL.dark, 0.8); cg.fillRoundedRect(-330, -22, 660, 44, 22);
    this.commText = label(scene, 0, 0, '', 20, 0xffffff, { strokeW: 0 });
    this.comm.add([cg, label(scene, -302, 0, '🎙', 22, 0xffffff, { strokeW: 0 }), this.commText]);
    // ветер
    this.wind = scene.add.container(GAME_W - 90, 168).setVisible(false);
    const wg = scene.add.graphics(); wg.fillStyle(COL.dark, 0.7); wg.fillRoundedRect(-66, -24, 132, 48, 14);
    this.windArrow = label(scene, 30, 0, '➤', 30, 0x9fe8ff, { strokeW: 0 });
    this.wind.add([wg, label(scene, -24, 0, T.hud.wind, 17, 0xffffff, { strokeW: 0 }), this.windArrow]);
    this.superHint = label(scene, 150, 128, T.hud.superReady, 20, COL.gold).setVisible(false);
    L.add([b, this.bars, this.banner, this.sub, this.comm, this.wind, this.superHint]);
    L.add(button(scene, GAME_W - 50, 44, 64, 56, 'II', o.onPause, { fill: COL.dark, size: 24 }));
    if (o.goal) { const gp = panel(scene, 16, 150, 300, 74, COL.dark, 0.8, 14, 0xffffff); this.goalText = plain(scene, 28, 158, o.goal, 18, 0xffffff, 280); L.add([gp, this.goalText]); }
    scene.tweens.add({ targets: this.superHint, scale: 1.12, duration: 380, yoyo: true, repeat: -1 });
  }

  setGoal(t: string) { this.goalText?.setText(t); }

  update(sim: MatchSim, dt: number) {
    const sb = sim.sb;
    const key = sb.points.join(':') + sb.sets.join(':') + sim.server;
    if (key !== this.last) {
      this.last = key;
      for (const i of [0, 1]) {
        if (this.pts[i].text !== String(sb.points[i])) { this.pts[i].setText(String(sb.points[i])); this.scene.tweens.add({ targets: this.pts[i], scale: 1.5, duration: 110, yoyo: true }); }
        this.sets[i].setText(String(sb.sets[i]));
        this.serveDot[i].setVisible(sim.server === i);
      }
      let info = sb.cfg.setsToWin > 1 ? `${T.hud.set} ${sb.setNumber}` : '';
      if (!sb.over) { for (const tm of [0, 1] as const) if (sb.isSetPoint(tm)) info = sb.isMatchPoint(tm) ? T.hud.matchPoint : T.hud.setPoint; }
      this.setInfo.setText(info).setColor(info === T.hud.matchPoint || info === T.hud.setPoint ? '#ffc21a' : '#ffffff');
      this.hist.setText(sb.setHistory.map((s) => s.join(':')).join('   '));
    }
    // шкалы: силы и супер
    const g = this.bars; g.clear();
    for (const i of [0, 1] as const) {
      const p = sim.players[i];
      const x0 = i === 0 ? 20 : GAME_W - 20 - 250 - 76, w = 250;
      g.fillStyle(COL.dark, 0.75); g.fillRoundedRect(x0 - 6, 84, w + 12, 40, 10);
      g.fillStyle(0x22384a, 1); g.fillRoundedRect(x0, 89, w, 11, 5); g.fillRoundedRect(x0, 106, w, 13, 6);
      const st = p.stamina / 100;
      g.fillStyle(st < 0.25 ? 0xff5a3a : 0x62d84e, 1); g.fillRoundedRect(x0, 89, Math.max(6, w * st), 11, 5);
      const m = p.meter / 100;
      g.fillStyle(m >= 1 ? (Math.sin(sim.time * 12) > 0 ? 0xfff36a : 0xff9a1f) : 0xffc21a, 1); g.fillRoundedRect(x0, 106, Math.max(6, w * m), 13, 6);
      let bx = x0;
      for (const [t, col] of [[p.buffJump, 0x62d84e], [p.buffSpeed, 0xffc21a], [p.buffMagnet, 0xff4d6d], [p.zoneT, 0x62ffb0]] as const) if (t > 0) { g.fillStyle(col, 1); g.fillCircle(bx + 8, 136, 7); bx += 20; }
    }
    this.superHint.setVisible(this.o.showSuperHint && sim.players[0].meter >= 100 && sim.phase === 'rally');
    // ветер
    const wl = Math.hypot(sim.env.windX, sim.env.windY);
    if (wl > 0.15) {
      this.wind.setVisible(true);
      const sx = sim.env.windX + sim.env.windY * -0.28, sy = sim.env.windY * 0.52 + sim.env.windX * 0.12;
      this.windArrow.setRotation(Math.atan2(sy, sx)).setScale(0.6 + Math.min(1, wl / 3) * 0.7);
    } else this.wind.setVisible(false);
    if (this.commT > 0) { this.commT -= dt; if (this.commT <= 0) this.scene.tweens.add({ targets: this.comm, alpha: 0, duration: 300 }); }
  }

  showBanner(text: string, sub = '', color = COL.gold, hold = 900) {
    this.scene.tweens.killTweensOf([this.banner, this.sub]);
    this.banner.setText(text).setColor('#' + color.toString(16).padStart(6, '0')).setAlpha(1).setScale(0.3);
    this.sub.setText(sub).setAlpha(sub ? 1 : 0);
    this.scene.tweens.add({ targets: this.banner, scale: 1, duration: 220, ease: 'Back.out' });
    this.scene.tweens.add({ targets: [this.banner, this.sub], alpha: 0, delay: hold, duration: 350 });
  }

  say(text: string, hold = 3.2) {
    if (!text) return;
    this.commText.setText(text.length > 62 ? text.slice(0, 61) + '…' : text);
    this.scene.tweens.killTweensOf(this.comm);
    this.comm.setAlpha(1); this.commT = hold;
  }
  get commBusy(): boolean { return this.commT > 0.8; }

  /** Табло трескается после добивающего приёма. */
  crackBoard() {
    const g = this.crack; g.clear(); g.lineStyle(3, 0xffffff, 0.95);
    let x = -40, y = -36;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 7; i++) { x += 14 + Math.random() * 26; y = -36 + ((i + 1) / 7) * 72 + (Math.random() - 0.5) * 16; g.lineTo(x, y); if (i % 2 === 0) { g.lineTo(x + 24, y - 12); g.moveTo(x, y); } }
    g.strokePath();
    this.scene.tweens.add({ targets: this.board, angle: { from: -3, to: 3 }, duration: 60, yoyo: true, repeat: 5, onComplete: () => this.board.setAngle(0) });
    this.scene.time.delayedCall(2600, () => g.clear());
  }
}
