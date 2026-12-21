import Phaser from 'phaser';
import { C } from '../sim/constants';
import { emptyInput, type InputState, type MatchSim, type SimEvent } from '../sim/match';
import { buildMatch, checkChallenge, type BuiltMatch, type MatchSetup, type MatchResult, type ChallengeRun } from '../game/setup';
import { WorldView, captureFrame, type Frame } from '../render/worldview';
import { GAME_W, GAME_H, proj } from '../render/iso';
import { Hud } from '../ui/hud';
import { button, label, panel, plain, COL, go, fadeIn } from '../ui/kit';
import { PlayerControls, TouchControls, isTouchDevice } from '../input/controls';
import { save } from '../save/save';
import { audio } from '../audio/audio';
import { music } from '../audio/music';
import { sfx, vibrate } from '../audio/sfx';
import { T } from '../i18n/ru';
import { COMMENTARY, COMMENTARY_PROPAGANDA, POSTERS } from '../i18n/story.ru';
import { isSetComplete } from '../data/items';

const pick = <X,>(a: X[]): X => a[Math.floor(Math.random() * a.length)];

export class MatchScene extends Phaser.Scene {
  private setup!: MatchSetup;
  private m!: BuiltMatch;
  private sim!: MatchSim;
  private view!: WorldView;
  private hud!: Hud;
  private ctl!: [PlayerControls, PlayerControls];
  private touch: TouchControls | null = null;
  private human: [boolean, boolean] = [true, false];
  private acc = 0;
  private timeScale = 1; private slowT = 0; private hitStop = 0;
  private paused = false; private pauseUI: Phaser.GameObjects.Container | null = null;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private frames: Frame[] = []; private replay: { i: number; t: number } | null = null;
  private letter!: Phaser.GameObjects.Graphics; private replayLabel!: Phaser.GameObjects.Text;
  private cine!: Phaser.GameObjects.Container;
  private celebrations: [string, string] = ['fist', 'fist'];
  private ended = false;
  private commCd = 0;
  private chal: { run: ChallengeRun; value: number; lives: number; done: boolean } | null = null;
  private fast = 1;
  private uiLayer!: Phaser.GameObjects.Container;
  private lastInputs: [InputState, InputState] = [emptyInput(), emptyInput()];

  constructor() { super('Match'); }
  init(data: MatchSetup) { this.setup = data; }

  create() {
    const sv = save();
    const st = sv.settings;
    const touchOn = st.touchControls === 'on' || (st.touchControls === 'auto' && isTouchDevice());
    this.ended = false; this.paused = false; this.pauseUI = null; this.frames = []; this.replay = null; this.acc = 0; this.timeScale = 1; this.slowT = 0; this.hitStop = 0; this.chal = null;
    this.m = buildMatch(this.setup, sv, touchOn);
    this.sim = this.m.sim;
    const mode = this.setup.mode;
    this.human = [mode !== 'demo', mode === 'versus'];
    this.fast = Number(new URLSearchParams(location.search).get('fast') ?? 1) || 1;
    if (this.setup.challenge) this.chal = { run: this.setup.challenge, value: 0, lives: this.setup.challenge.lives, done: false };

    this.view = new WorldView(this, {
      level: this.m.level, looks: this.m.looks, ballSkin: sv.data.ballSkin, trail: sv.data.trail, quality: st.quality,
      posters: POSTERS, setBonus: isSetComplete(sv.data.look.outfit),
    });
    this.view.showMarker = st.landingMarker === 'on' || (st.landingMarker === 'auto' && st.difficulty === 'easy') || !!this.chal;
    this.view.ballAlphaGlare = !!this.m.level.visual.glare;
    this.view.onStep = () => { if (Math.random() < 0.5) sfx.step(); };

    // интерфейс на отдельной камере — тряска и зум мира его не трогают
    this.uiLayer = this.add.container(0, 0);
    const ch = this.chal?.run;
    this.hud = new Hud(this, {
      names: this.m.names, flags: ['', this.m.opp.flag], onPause: () => this.togglePause(), showSuperHint: !touchOn && this.human[0],
      goal: ch ? `${ch.title}\n${ch.goalText}` : undefined,
    });
    this.uiLayer.add(this.hud.layer);
    this.letter = this.add.graphics(); this.replayLabel = label(this, 120, 110, '● ПОВТОР', 30, 0xff4d6d).setVisible(false);
    this.cine = this.add.container(0, 0);
    this.uiLayer.add([this.letter, this.replayLabel, this.cine]);
    if (touchOn && (this.human[0])) {
      this.touch = new TouchControls(this, T.touch);
      this.uiLayer.add(this.touch.layer);
    } else this.touch = null;
    this.ctl = [new PlayerControls(this, mode === 'versus' ? 'p1' : 'solo', 0), new PlayerControls(this, 'p2', 1)];
    this.ctl[0].touch = this.touch;
    this.cameras.main.ignore(this.uiLayer);
    this.uiCam = this.cameras.add(0, 0, GAME_W, GAME_H);
    this.uiCam.ignore(this.view.layer);

    this.input.keyboard?.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur, this);
    this.events.once('shutdown', () => { this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur, this); this.input.keyboard?.removeAllListeners(); });

    this.pickCelebrations();
    audio.playMusic(this.m.level.music);
    music.setPhase(0); music.setIntensity(0);
    fadeIn(this);
    this.hud.showBanner(this.m.level.place, `${this.m.names[0]}  vs  ${this.m.names[1]}`, COL.white, 1400);
    if (mode === 'demo') this.uiLayer.add(button(this, 110, GAME_H - 44, 190, 54, T.common.toMenu, () => go(this, 'Menu'), { fill: COL.dark, size: 22 }));
    this.view.render(captureFrame(this.sim, this.celebrations), 0, this.human, this.sim);
  }

  private onBlur() { if (!this.paused && !this.ended && this.setup.mode !== 'demo') this.togglePause(); }

  private pickCelebrations() {
    const picks = save().data.celebrationPicks;
    this.celebrations = [picks.length ? pick(picks) : 'fist', this.m.opp.celebration];
  }

  // ---------- цикл ----------
  update(_t: number, dms: number) {
    const real = Math.min(0.05, dms / 1000);
    if (this.paused) return;
    for (const pad of [this.ctl[0].pad, this.ctl[1].pad]) if (pad.startPressed() && !this.pauseUI) { this.togglePause(); return; }
    if (this.replay) { this.runReplay(real); return; }
    if (this.hitStop > 0) { this.hitStop -= real; this.view.render(captureFrame(this.sim, this.celebrations), 0, this.human, this.sim); return; }
    if (this.slowT > 0) { this.slowT -= real; if (this.slowT <= 0) this.timeScale = 1; }
    const dt = real * this.timeScale * this.fast;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= C.STEP && steps < 40) {
      const inputs = this.readInputs();
      this.sim.step(C.STEP, inputs);
      this.acc -= C.STEP; steps++;
      const ev = this.sim.drain();
      if (ev.length) this.handleEvents(ev);
      if (this.hitStop > 0 || this.replay) break;
    }
    if (this.m.bossScript?.update()) this.onBossPhase();
    if (this.touch) this.touch.superReady = this.sim.players[0].meter >= 100;
    const f = captureFrame(this.sim, this.celebrations);
    this.frames.push(f); if (this.frames.length > 200) this.frames.shift();
    this.view.render(f, dt, this.human, this.sim);
    this.hud.update(this.sim, real);
    this.commCd -= real;
    // музыка реагирует на напряжение
    const sb = this.sim.sb;
    const tense = Math.min(1, Math.max(sb.points[0], sb.points[1]) / sb.target) * (Math.abs(sb.points[0] - sb.points[1]) <= 2 ? 1 : 0.5);
    music.setIntensity(sb.isSetPoint(0) || sb.isSetPoint(1) ? 1 : tense);
    if (this.sim.phase === 'matchEnd' && !this.ended) this.finish();
  }

  private readInputs(): [InputState, InputState] {
    const s = this.sim;
    const a = this.m.ai[0] ? this.m.ai[0].update(s, s.players[0]) : this.human[0] ? this.ctl[0].read() : emptyInput();
    const b = this.m.ai[1] ? this.m.ai[1].update(s, s.players[1]) : this.human[1] ? this.ctl[1].read() : emptyInput();
    this.lastInputs = [a, b];
    return this.lastInputs;
  }

  // ---------- события симуляции ----------
  private handleEvents(evs: SimEvent[]) {
    const v = this.view, sim = this.sim, vib = save().settings.vibration;
    for (const e of evs) {
      const x = e.x ?? 0, y = e.y ?? 0, z = e.z ?? 0;
      const mine = e.player === 0 || (e.player === 1 && this.human[1]);
      switch (e.type) {
        case 'touch': {
          const pw = e.power ?? 0.3;
          if (e.kind === 'spike' || e.kind === 'serve' || e.kind === 'shot') {
            sfx.hit(pw);
            if (pw > 0.6 && e.kind === 'spike') { this.hitStop = 0.05 + pw * 0.05; this.cameras.main.shake(140, 0.004 + pw * 0.006); if (mine) vibrate(30 + pw * 40, vib); }
            v.ringBurst(x, y, z, 0xffffff, 0.5 + pw * 0.6);
            if (e.kind === 'spike' && (sim.sb.isSetPoint(0) || sim.sb.isSetPoint(1)) && pw > 0.5) { this.timeScale = 0.4; this.slowT = 0.5; }
          } else if (e.kind === 'block') { sfx.block(); v.floatText(x, y, z + 0.5, T.float.block, 0x9fe8ff, 34); this.cameras.main.shake(120, 0.006); this.comment('block'); this.chalCount('blocks', e.player); }
          else if (e.kind === 'set') sfx.set(); else sfx.bump();
          if (e.kind === 'dig') v.sandPuff(x, y, 1);
          if (e.player !== undefined && e.player >= 0 && e.kind !== 'block') {
            const q = e.quality!;
            if (mine || this.setup.mode === 'demo') {
              v.floatText(x, y, z + 0.7, T.quality[q], q === 'perfect' ? 0xffe14a : q === 'good' ? 0x7dff8a : 0xff7a7a, q === 'perfect' ? 30 : 22);
              if (q === 'perfect') sfx.perfect(); else if (q === 'bad') sfx.bad();
            }
            if (q === 'perfect') { v.sparks(x, y, z, 0xffe14a, 14); this.comment('perfect', 0.25); }
            if (this.chal && e.player === 0) {
              if (this.chal.run.kind === 'perfectStreak') { this.chal.value = q === 'perfect' ? this.chal.value + 1 : 0; this.chalUpdate(); }
              if (this.chal.run.kind === 'receive' && e.kind === 'bump' && q !== 'bad' && sim.rallyTouches === 1) { this.chal.value++; this.chalUpdate(); }
            }
          }
          if (e.kind === 'spike' || e.kind === 'tip' || e.kind === 'lob' || e.kind === 'shot') this.touch?.clearAim();
          break;
        }
        case 'whiff': if (mine) sfx.whiff(); break;
        case 'jump': sfx.jump(); v.sandPuff(x, y, 0.4); break;
        case 'land': v.sandPuff(x, y, 0.35); break;
        case 'dive': sfx.dive(); v.sandPuff(x, y, 1.2); break;
        case 'net': sfx.net(); break;
        case 'bounce': {
          const pw = e.power ?? 0.4;
          if (e.kind !== 'dead') { sfx.sand(pw); v.sandPuff(x, y, 0.8 + pw * 1.6); }
          if (this.m.level.env.spray || (this.m.level.env.waves && sim.waveLevel > 0.3 && y > 1)) { v.splash(x, y); sfx.splash(); }
          if (this.m.level.env.slippery) v.shards(x, y, 0.1, 8);
          break;
        }
        case 'combo': this.onCombo(e); break;
        case 'meterFull': if (mine) { sfx.meterFull(); v.floatText(sim.players[e.player!].x, sim.players[e.player!].y, 2.6, T.float.superReady, 0xffc21a, 26); } break;
        case 'super': this.onSuper(e); break;
        case 'counter': sfx.counter(); v.floatText(x, y, z + 1, T.float.counter, 0x62ffb0, 38); v.sparks(x, y, z, 0x62ffb0, 30); v.ringBurst(x, y, z, 0x62ffb0, 1.6); this.cameras.main.flash(120, 180, 255, 220); this.comment('counter'); v.excitement = 2; break;
        case 'superFail':
          if (e.kind === 'ice') { sfx.ice(); v.shards(x, y, z, 22); }
          else if (e.kind === 'fake') { v.sparks(x, y, z, 0xff6fb5, 12); sfx.whiff(); v.floatText(x, y, z + 0.5, 'Пуф!', 0xff6fb5, 26); }
          else { sfx.bad(); this.cameras.main.shake(160, 0.008); }
          break;
        case 'finisher': if (e.kind === 'start') { v.floatText(x, y, z + 1, T.float.finisher, 0xff4d6d, 40); this.timeScale = 0.3; this.slowT = 0.7; sfx.superCharge(); } break;
        case 'point': this.onPoint(e); break;
        case 'switch': this.hud.showBanner(T.hud.switch, '', COL.white, 900); sfx.whistle(); break;
        case 'serveReady': sfx.whistle(); break;
        case 'powerupSpawn': v.sparks(x, y, 0.4, 0xffffff, 8); break;
        case 'powerup': sfx.powerup(); v.floatText(x, y, 2.4, (T.powerups as any)[e.kind!] ?? '', 0xffffff, 24); v.ringBurst(x, y, 0.5, 0xffffff, 1); break;
        case 'penguin':
          if (e.kind === 'steal') { sfx.quackQuack(); v.floatText(x, y, 1.4, T.float.stolen, 0xffffff, 24); this.comment('penguin'); }
          else if (e.kind === 'bump') { sfx.quack(1.2); v.sandPuff(x, y, 0.6); }
          else if (e.kind === 'save') { sfx.quack(0.8); v.floatText(x, y, 1.4, 'КРЯ!', 0x9fe8ff, 26); }
          else if (e.kind === 'spawn' && Math.random() < 0.6) sfx.quack(1 + Math.random() * 0.3);
          break;
      }
    }
  }

  private onCombo(e: SimEvent) {
    const p = this.sim.players[e.player!];
    const show = e.player === 0 || this.human[1] || this.setup.mode === 'demo';
    if (e.kind === 'chain') { if (show && (e.value ?? 0) >= 3) { sfx.combo(e.value); this.view.floatText(p.x, p.y, 3.2, `${T.float.combo} x${e.value}`, 0xffa01a, 22 + Math.min(10, e.value ?? 0)); }
      if (this.chal?.run.kind === 'combo' && e.player === 0) { this.chal.value = Math.max(this.chal.value, e.value ?? 0); this.chalUpdate(); } return; }
    sfx.comboBig();
    const txt = e.kind === 'troika' ? T.float.troika : e.kind === 'phoenix' ? T.float.phoenix : T.float.zone;
    this.view.floatText(p.x, p.y, 3.4, txt, e.kind === 'zone' ? 0x62ffb0 : 0xff6a1a, 38);
    this.view.ringBurst(p.x, p.y, 1, e.kind === 'zone' ? 0x62ffb0 : 0xff6a1a, 1.4);
    this.view.excitement = Math.max(this.view.excitement, 1.3);
  }

  /** Мини-кат-сцена суперудара: затемнение, крупный план, название, вспышка и тряска. */
  private onSuper(e: SimEvent) {
    const p = this.sim.players[e.player!];
    const cam = this.cameras.main;
    const pp = proj(p.x, p.y, p.z + 1.2);
    const kind = e.kind as keyof typeof T.supers;
    sfx.superCharge();
    cam.pan(pp.x, pp.y, 260, 'Cubic.easeOut'); cam.zoomTo(1.7, 260, 'Cubic.easeOut');
    const c = this.cine; c.removeAll(true);
    const shade = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000022, 0.45);
    const stripe = this.add.rectangle(GAME_W / 2, GAME_H - 150, GAME_W, 110, e.player === 0 ? COL.accent : COL.blue, 0.92).setScale(0, 1);
    const t = label(this, GAME_W / 2, GAME_H - 150, (T.supers[kind] ?? '').toUpperCase() + '!', 62, 0xffffff, { strokeW: 10 }).setScale(0.2);
    c.add([shade, stripe, t]);
    this.tweens.add({ targets: stripe, scaleX: 1, duration: 180 });
    this.tweens.add({ targets: t, scale: 1, duration: 240, ease: 'Back.out' });
    this.view.ringBurst(p.x, p.y, p.z + 1.6, 0xffffff, 2);
    this.view.excitement = 2;
    this.comment('super');
    this.time.delayedCall(1050, () => {
      c.removeAll(true);
      cam.pan(GAME_W / 2, GAME_H / 2, 200, 'Cubic.easeOut'); cam.zoomTo(1, 200, 'Cubic.easeOut');
      cam.flash(160, 255, 255, 255); cam.shake(320, 0.014);
      sfx.superHit(); vibrate([60, 40, 90], save().settings.vibration);
      if (kind === 'lightning') { sfx.thunder(); this.view.bolt(p.x, p.y); }
      if (kind === 'ice' || kind === 'iceberg') { sfx.ice(); sfx.crack(); }
      if (kind === 'tsunami') { const o = this.sim.opp(p); for (let i = 0; i < 6; i++) this.view.sandPuff(o.x + (Math.random() - 0.5) * 3, o.y + (Math.random() - 0.5) * 3, 2); }
    });
  }

  private onPoint(e: SimEvent) {
    const sim = this.sim, v = this.view, team = e.team as 0 | 1;
    const heroSide = team === 0;
    this.pickCelebrations();
    const reasonText: Record<string, string> = { out: T.float.out, net: T.float.net, touches: T.float.touches, ace: T.float.ace };
    if (reasonText[e.reason!]) v.floatText(e.x ?? 0, e.y ?? 0, 1.2, reasonText[e.reason!], e.reason === 'ace' ? 0xffe14a : 0xffffff, 36);
    sfx.whistle();
    sfx.crowd(heroSide ? 0.8 : 0.4);
    v.excitement = Math.max(v.excitement, heroSide || this.setup.mode !== 'campaign' ? 1.6 : 0.8);
    if (e.reason === 'ace') this.comment('ace'); else if (e.reason === 'out') this.comment('out', 0.6); else if (e.reason === 'net') this.comment('net', 0.6);
    else if ((e.value ?? 0) >= 9) this.comment('longRally'); else this.comment('generic', 0.35);
    if (e.finisher) this.startFinisher(team);
    const sb = sim.sb;
    if (!sb.over) this.time.delayedCall(1300, () => {
      for (const tm of [0, 1] as const) if (sb.isSetPoint(tm)) { this.hud.showBanner(sb.isMatchPoint(tm) ? T.hud.matchPoint : T.hud.setPoint, this.m.names[tm], COL.gold, 800); this.comment(sb.isMatchPoint(tm) ? 'matchPoint' : 'setPoint'); }
    });
    // испытания
    if (this.chal && !this.chal.done) {
      const r = this.chal.run;
      if (team === 0) {
        if (r.kind === 'aces' && e.ace) this.chal.value++;
        if (r.kind === 'spikePoints' && sim.players[0].anim === 'cheer' && sim.stats[0].spikes > 0 && e.reason === 'floor') this.chal.value++;
        if (r.kind === 'survive') this.chal.value++;
      } else if (r.lives >= 0) this.chal.lives--;
      if (r.kind === 'aces' && team === 0 && !e.ace && r.lives >= 0) this.chal.lives--;
      this.chalUpdate();
      if (r.onlyOppServes) { sim.server = 1; sim.sb.server = 1; }
      if (r.onlyHeroServes) { sim.server = 0; sim.sb.server = 0; }
    }
  }

  private chalCount(kind: string, player?: number) { if (this.chal && player === 0 && this.chal.run.kind === kind) { this.chal.value++; this.chalUpdate(); } }
  private chalUpdate() {
    const c = this.chal; if (!c || c.done) return;
    const lives = c.run.lives >= 0 ? `   ♥ ${Math.max(0, c.lives)}` : '';
    this.hud.setGoal(`${c.run.title}\n${c.value} / ${c.run.target}${lives}`);
    if (c.value >= c.run.target || (c.run.lives >= 0 && c.lives < 0)) {
      c.done = true;
      const won = c.value >= c.run.target;
      this.hud.showBanner(won ? T.challenges.done : T.challenges.fail, '', won ? COL.gold : COL.white, 1500);
      if (won) { this.view.confetti(); sfx.crowd(1); }
      this.ended = true;
      this.time.delayedCall(1900, () => this.toResults(won));
    }
  }

  /** Добивающий приём: повтор в замедлении, конфетти, песок, табло трескается. */
  private startFinisher(team: 0 | 1) {
    this.time.delayedCall(350, () => {
      const n = Math.min(this.frames.length, 110);
      this.replay = { i: this.frames.length - n, t: 0 };
      this.letter.clear(); this.letter.fillStyle(0x000000, 1); this.letter.fillRect(0, 0, GAME_W, 70); this.letter.fillRect(0, GAME_H - 70, GAME_W, 70);
      this.replayLabel.setVisible(true);
      this.hud.layer.setVisible(false); this.touch?.setVisible(false);
      this.cameras.main.zoomTo(1.35, 400);
      const end = () => {
        this.letter.clear(); this.replayLabel.setVisible(false); this.hud.layer.setVisible(true); this.touch?.setVisible(true);
        this.cameras.main.zoomTo(1, 250); this.cameras.main.pan(GAME_W / 2, GAME_H / 2, 250);
        this.view.confetti(140); for (let i = 0; i < 8; i++) this.view.sandPuff((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 6, 2);
        this.hud.crackBoard(); sfx.crack(); sfx.crowd(1); this.cameras.main.shake(400, 0.012);
        this.view.excitement = 2.4; this.comment('finisher');
        if (this.m.opp.id === 'boss' && team === 0) { this.view.blowPenguins(); sfx.quackQuack(); }
      };
      (this.replay as any).end = end;
    });
  }

  private runReplay(real: number) {
    const r = this.replay!;
    r.t += real * 0.42 * 60;
    const idx = Math.min(this.frames.length - 1, r.i + Math.floor(r.t));
    const f = this.frames[idx];
    this.view.render(f, real * 0.42, [false, false]);
    const b = f.balls[0];
    if (b) { const p = proj(b.x, b.y, b.z * 0.5); this.cameras.main.pan(p.x, p.y, 80); }
    if (idx >= this.frames.length - 1) { const end = (r as any).end as () => void; this.replay = null; end(); }
  }

  private onBossPhase() {
    const ph = this.m.bossScript!.phase;
    music.setPhase(ph);
    this.hud.showBanner(`ФАЗА ${ph + 1}`, ph === 1 ? 'Пингвины-помощники!' : 'Все суперудары!', 0x9fe8ff, 1500);
    this.cameras.main.shake(500, 0.01); sfx.thunder(); sfx.quackQuack();
    this.view.setMood(1, 'angry');
  }

  private comment(cat: keyof typeof COMMENTARY, chance = 1) {
    if (!save().settings.commentary || this.commCd > 0 || Math.random() > chance) return;
    let line = pick(COMMENTARY[cat]);
    if (this.m.opp.id === 'boss') {
      // пропагандист постепенно переходит на сторону героини
      const sb = this.sim.sb; const prog = (sb.sets[0] * sb.cfg.setPoints + sb.points[0]) / (sb.cfg.setPoints * 2);
      const pool = prog < 0.3 ? COMMENTARY_PROPAGANDA.early : prog < 0.7 ? COMMENTARY_PROPAGANDA.mid : COMMENTARY_PROPAGANDA.late;
      if (Math.random() < 0.7) line = pick(pool);
    }
    this.hud.say(line.replace(/\{hero\}/g, this.m.names[0]));
    this.commCd = 5;
  }

  // ---------- пауза ----------
  private togglePause() {
    if (this.ended) return;
    if (this.pauseUI) { this.pauseUI.destroy(); this.pauseUI = null; this.paused = false; this.touch?.setVisible(true); return; }
    this.paused = true; this.touch?.setVisible(false);
    const c = (this.pauseUI = this.add.container(0, 0));
    this.uiLayer.add(c);
    c.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x04121c, 0.72).setInteractive());
    c.add(panel(this, GAME_W / 2 - 400, 70, 800, 580));
    c.add(label(this, GAME_W / 2, 122, T.pause.title, 46, COL.accent, { stroke: 0xffffff, strokeW: 6 }));
    const help = this.setup.mode === 'versus' ? T.controls.versus : this.touch ? T.controls.touch : T.controls.solo + '\n' + T.controls.pad;
    c.add(plain(this, GAME_W / 2, 250, help, 19, COL.ink, 740, 'center').setOrigin(0.5));
    c.add(button(this, GAME_W / 2, 390, 420, 68, T.pause.resume, () => this.togglePause(), { fill: COL.green }));
    c.add(button(this, GAME_W / 2, 474, 420, 68, T.pause.restart, () => { this.paused = false; this.scene.restart(this.setup); }, { fill: COL.blue }));
    c.add(button(this, GAME_W / 2, 558, 420, 68, T.pause.quit, () => { this.paused = false; go(this, this.exitScene()); }, { fill: COL.accent }));
  }
  private exitScene(): string { return this.setup.mode === 'campaign' ? 'Map' : this.setup.mode === 'challenge' ? 'Challenges' : 'Menu'; }

  // ---------- конец матча ----------
  private finish() {
    this.ended = true;
    const won = this.sim.sb.winner === 0;
    this.hud.showBanner(won || this.setup.mode === 'versus' || this.setup.mode === 'demo' ? `${this.m.names[this.sim.sb.winner as 0 | 1]}` : T.results.lose, won ? T.results.win : '', COL.gold, 2200);
    if (won || this.setup.mode !== 'campaign') this.view.confetti(160);
    sfx.whistle(true); sfx.crowd(1);
    this.view.excitement = 2.5;
    this.time.delayedCall(2600, () => this.toResults(won));
  }

  private toResults(won: boolean) {
    if (this.setup.mode === 'demo') { go(this, 'Menu'); return; }
    const s = this.sim;
    const res: MatchResult = {
      setup: this.setup, won, sets: [s.sb.sets[0], s.sb.sets[1]], setHistory: s.sb.setHistory.slice(), stats: s.stats, setsLost: s.setsLost[0],
      challengeOk: this.setup.mode === 'campaign' ? checkChallenge(this.m.level.challenge.id, s.stats[0], s.stats[1], s.setsLost[0]) : false,
      challengeValue: this.chal?.value,
    };
    audio.playMusic(won ? 'victory' : 'defeat');
    go(this, 'Results', res);
  }
}
