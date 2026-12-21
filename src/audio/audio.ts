import { music } from './music';

/** Общий аудио-контекст: мастер, шины музыки и эффектов. Создаётся по первому жесту пользователя. */
class AudioCore {
  ctx: AudioContext | null = null;
  master!: GainNode; musicBus!: GainNode; sfxBus!: GainNode;
  private noise: AudioBuffer | null = null;
  musicVol = 0.6; sfxVol = 0.8;
  private pendingTheme: string | null = null;

  /** Вызывать из обработчика жеста (клик/тап/клавиша). */
  unlock() {
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined = (window as any).AudioContext ?? (window as any).webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = this.musicVol * 0.55; this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(this.master);
      music.init(this.ctx, this.musicBus);
      if (this.pendingTheme) { const t = this.pendingTheme; this.pendingTheme = null; music.stop(0); music.play(t as any); }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  get ready(): boolean { return !!this.ctx && this.ctx.state === 'running'; }

  setVolumes(m: number, s: number) {
    this.musicVol = m; this.sfxVol = s;
    if (this.ctx) { this.musicBus.gain.setTargetAtTime(m * 0.55, this.ctx.currentTime, 0.05); this.sfxBus.gain.setTargetAtTime(s, this.ctx.currentTime, 0.05); }
  }

  playMusic(theme: string) {
    if (!this.ctx) { this.pendingTheme = theme; return; }
    try { music.play(theme as any); } catch { /* тема неизвестна — молчим */ }
  }
  stopMusic(fade = 0.6) { this.pendingTheme = null; if (this.ctx) music.stop(fade); }

  noiseBuf(): AudioBuffer {
    const ctx = this.ctx!;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }
}
export const audio = new AudioCore();

export interface Tone {
  type?: OscillatorType | 'noise';
  f0: number; f1?: number;       // частота в начале и конце
  dur: number; vol?: number;
  attack?: number; delay?: number;
  filter?: number; q?: number; filterEnd?: number; hp?: boolean;
  vib?: number; vibRate?: number;
}

/** Мини-синтезатор эффектов: один осциллятор/шум с огибающей и фильтром. */
export function tone(t: Tone) {
  const ctx = audio.ctx;
  if (!ctx || ctx.state !== 'running' || audio.sfxVol <= 0) return;
  const t0 = ctx.currentTime + (t.delay ?? 0);
  const g = ctx.createGain();
  const vol = (t.vol ?? 0.3);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + (t.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.dur);
  let src: AudioScheduledSourceNode;
  if (t.type === 'noise') {
    const n = ctx.createBufferSource(); n.buffer = audio.noiseBuf(); n.loop = true; n.playbackRate.value = 0.6 + Math.random() * 0.8; src = n;
  } else {
    const o = ctx.createOscillator(); o.type = t.type ?? 'sine';
    o.frequency.setValueAtTime(t.f0, t0);
    if (t.f1 !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, t.f1), t0 + t.dur);
    if (t.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = t.vibRate ?? 12; lg.gain.value = t.vib; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + t.dur + 0.05); }
    src = o;
  }
  let node: AudioNode = src;
  if (t.filter) {
    const f = ctx.createBiquadFilter(); f.type = t.hp ? 'highpass' : t.type === 'noise' ? 'bandpass' : 'lowpass';
    f.frequency.setValueAtTime(t.filter, t0); f.Q.value = t.q ?? 1;
    if (t.filterEnd) f.frequency.exponentialRampToValueAtTime(t.filterEnd, t0 + t.dur);
    src.connect(f); node = f;
  }
  node.connect(g); g.connect(audio.sfxBus);
  src.start(t0); src.stop(t0 + t.dur + 0.05);
  src.onended = () => { try { g.disconnect(); node.disconnect(); src.disconnect(); } catch { /* уже отключено */ } };
}
