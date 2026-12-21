import Phaser from 'phaser';
import { ensureBodyTextures } from '../render/parts';
import { ensureFxTextures } from '../render/arena';
import { save } from '../save/save';
import { audio } from '../audio/audio';
import { LEVELS } from '../data/levels';
import type { MatchSetup } from '../game/setup';

/** Загрузка: генерирует общие текстуры и разбирает отладочные параметры адреса. */
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() {
    ensureBodyTextures(this); ensureFxTextures(this);
    const sv = save();
    audio.setVolumes(sv.settings.music, sv.settings.sfx);
    const unlock = () => audio.unlock();
    this.input.on('pointerdown', unlock);
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock); window.addEventListener('touchend', unlock);
    const q = new URLSearchParams(location.search);
    const scene = q.get('scene');
    if (scene === 'match' || q.get('demo') || q.get('auto')) {
      const lv = LEVELS[Math.max(0, Math.min(14, Number(q.get('level') ?? 1) - 1))];
      if (q.get('touch')) sv.settings.touchControls = 'on';
      const setup: MatchSetup = { autoHero: !!q.get('auto'), mode: q.get('auto') ? 'campaign' : q.get('demo') ? 'demo' : 'quick', level: lv.n, oppId: lv.opp, locationId: lv.id, length: 'short', difficulty: 'normal', powerups: true, seed: Number(q.get('seed') ?? 7) };
      this.scene.start('Match', setup); return;
    }
    if (scene === 'Cutscene') {
      import('../i18n/story.ru').then((st) => { const id = q.get('cs') ?? 'intro'; const n = Number(id.replace(/\D/g, '')); const sc = id === 'intro' ? st.STORY_INTRO : id.startsWith('pre') ? st.STORY_PRE[n] : id.startsWith('post') ? st.STORY_POST[n] : st.STORY_INTERLUDE[n]; this.scene.start('Cutscene', { scene: sc, next: { key: 'Menu' } }); });
      return;
    }
    if (scene) { this.scene.start(scene, q.get('data') ? JSON.parse(q.get('data')!) : undefined); return; }
    this.scene.start('Menu');
  }
}
