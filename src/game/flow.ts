import type Phaser from 'phaser';
import { LEVELS } from '../data/levels';
import { STORY_INTRO, STORY_PRE, STORY_POST, STORY_INTERLUDE } from '../i18n/story.ru';
import type { MatchSetup } from './setup';
import type { CutsceneData } from '../scenes/CutsceneScene';
import { save } from '../save/save';
import { go } from '../ui/kit';

export function levelSetup(n: number): MatchSetup {
  const lv = LEVELS[n - 1], st = save().settings;
  return { mode: 'campaign', level: n, oppId: lv.opp, locationId: lv.id, length: lv.length, difficulty: st.difficulty, powerups: st.powerups };
}

/** Катсцена перед матчем → матч. */
export function startLevel(scene: Phaser.Scene, n: number) {
  const pre = STORY_PRE[n];
  const next = { key: 'Match', data: levelSetup(n) };
  if (pre) go(scene, 'Cutscene', { scene: pre, next } as CutsceneData); else go(scene, next.key, next.data);
}

/** После победы: сцена с соперницей → совещание генералов → карта. */
export function afterWin(scene: Phaser.Scene, n: number, first: boolean) {
  if (!first) { go(scene, 'Map'); return; }
  const post = STORY_POST[n], inter = STORY_INTERLUDE[n];
  let next: { key: string; data?: object } = { key: 'Map', data: { justWon: n } };
  if (inter) next = { key: 'Cutscene', data: { scene: inter, next } as CutsceneData };
  if (post) next = { key: 'Cutscene', data: { scene: post, next } as CutsceneData };
  go(scene, next.key, next.data);
}

export function startIntro(scene: Phaser.Scene) {
  go(scene, 'Cutscene', { scene: STORY_INTRO, next: { key: 'Map' } } as CutsceneData);
}
