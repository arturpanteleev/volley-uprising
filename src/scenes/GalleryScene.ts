import Phaser from 'phaser';
import { Character, idleActor, type ActorState } from '../render/character';
import { mkLook, SKIN_TONES, HAIR_COLORS, CLOTH_COLORS } from '../data/catalog';
import { HAIR_IDS, HAT_IDS, GLASSES_IDS } from '../render/parts';
import type { Mood } from '../data/types';

/** Отладочная галерея: риг в разных позах и вариантах внешности. */
export class GalleryScene extends Phaser.Scene {
  private chars: { c: Character; s: ActorState }[] = [];
  constructor() { super('Gallery'); }
  create() {
    this.cameras.main.setBackgroundColor('#e8d9a8');
    const tops = ['sportTop', 'bikiniTop', 'tankTop', 'crossTop', 'onePiece', 'rashguard'] as const;
    const bots = ['shorts', 'bikiniBottom', 'boyShorts', 'skirt'] as const;
    const builds = ['slim', 'athletic', 'muscular', 'solid'] as const;
    const moods: Mood[] = ['neutral', 'happy', 'angry', 'sad', 'smug', 'surprised', 'hypno', 'wink'];
    const states: Partial<ActorState>[] = [
      {}, { ready: true }, { action: 'run', speed: 1 }, { action: 'jump', z: 1, vz: 2, charge: 0.6 }, { anim: 'bump', animT: 0.1, ready: true },
      { anim: 'set', animT: 0.1 }, { action: 'jump', z: 1, anim: 'spike', animT: 0.2 }, { action: 'dive' }, { anim: 'cheer', animT: 0.4, celebration: 'dance' }, { anim: 'sad', animT: 1.2 },
    ];
    for (let i = 0; i < 10; i++) {
      const look = mkLook({
        skin: SKIN_TONES[(i * 5) % SKIN_TONES.length], hair: HAIR_IDS[i], hairColor: HAIR_COLORS[(i * 3) % HAIR_COLORS.length], hairColor2: HAIR_COLORS[(i * 3 + 5) % HAIR_COLORS.length],
        build: builds[i % 4], face: i % 4, eyes: i % 3, brows: i % 3, makeup: i % 4, freckles: i % 2 === 0, height: 0.94 + (i % 4) * 0.04,
        outfit: { top: tops[i % 6], bottom: bots[i % 4], topColor: CLOTH_COLORS[i % CLOTH_COLORS.length], bottomColor: CLOTH_COLORS[(i + 7) % CLOTH_COLORS.length],
          shoes: (['barefoot', 'sneakers', 'socks'] as const)[i % 3], hat: HAT_IDS[i % HAT_IDS.length], glasses: GLASSES_IDS[(i % 2) ? 0 : (i / 2) % GLASSES_IDS.length],
          bracelet: (['none', 'band', 'beads', 'watch'] as const)[i % 4], tape: (['none', 'shoulder', 'knee', 'both'] as const)[i % 4] },
      });
      // крупно
      const big = new Character(this, look); big.root.setPosition(70 + i * 124, 330); big.setBaseScale(1.15);
      big.setMood(moods[i % moods.length]);
      this.chars.push({ c: big, s: idleActor() });
      // в игровом масштабе, в позах
      const sm = new Character(this, look); sm.root.setPosition(70 + i * 124, 520); sm.setBaseScale(0.37);
      this.chars.push({ c: sm, s: { ...idleActor(), ...states[i] } });
      const md = new Character(this, look); md.root.setPosition(70 + i * 124, 690); md.setBaseScale(0.7); md.setFacing(i % 2 ? -1 : 1);
      this.chars.push({ c: md, s: { ...idleActor(), ...states[i] } });
    }
  }
  update(_t: number, d: number) {
    for (const ch of this.chars) { const s = ch.s; ch.c.update(d / 1000, s); if (s.anim === 'cheer') s.animT += d / 1000; }
  }
}
