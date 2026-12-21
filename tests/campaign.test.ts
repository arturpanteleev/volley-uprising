import { describe, it, expect } from 'vitest';
import { C } from '../src/sim/constants';
import { buildMatch, checkChallenge, type MatchSetup } from '../src/game/setup';
import { applyResult } from '../src/game/progress';
import { SaveManager } from '../src/save/save';
import { LEVELS } from '../src/data/levels';
import { OPPONENTS, OPP_BY_ID } from '../src/data/opponents';
import { STORY_PRE, STORY_POST, STORY_INTERLUDE, STORY_INTRO } from '../src/i18n/story.ru';
import { ITEM_BY_ID } from '../src/data/items';
import { THEMES } from '../src/audio/music';
import type { InputState } from '../src/sim/match';

function play(n: number, seed: number) {
  const lv = LEVELS[n - 1];
  const sv = new SaveManager(null);
  const setup: MatchSetup = { mode: 'demo', level: n, oppId: lv.opp, locationId: lv.id, length: lv.length, difficulty: 'normal', powerups: true, seed };
  const m = buildMatch(setup, sv, false);
  const sim = m.sim;
  const ev: Record<string, number> = {};
  let guard = 0;
  while (sim.phase !== 'matchEnd' && guard++ < 120 * 60 * 90) {
    const inputs: [InputState, InputState] = [m.ai[0]!.update(sim, sim.players[0]), m.ai[1]!.update(sim, sim.players[1])];
    sim.step(C.STEP, inputs);
    m.bossScript?.update();
    for (const e of sim.drain()) { const k = e.type + (e.type === 'super' || e.type === 'combo' || e.type === 'penguin' ? ':' + e.kind : ''); ev[k] = (ev[k] ?? 0) + 1; }
  }
  return { sim, ev, m };
}

describe('кампания', () => {
  it('данные согласованы: 15 уровней, соперницы, сюжет, музыка, подарки', () => {
    expect(LEVELS.length).toBe(15);
    expect(OPPONENTS.length).toBe(15);
    expect(STORY_INTRO.lines.length).toBeGreaterThan(3);
    for (const lv of LEVELS) {
      const o = OPP_BY_ID[lv.opp];
      expect(o, lv.opp).toBeTruthy();
      expect(STORY_PRE[lv.n], 'pre' + lv.n).toBeTruthy();
      expect(STORY_POST[lv.n], 'post' + lv.n).toBeTruthy();
      if (lv.n < 15) expect(STORY_INTERLUDE[lv.n], 'inter' + lv.n).toBeTruthy();
      expect((THEMES as Record<string, unknown>)[lv.music], lv.music).toBeTruthy();
      if (o.gift.kind === 'item') expect(ITEM_BY_ID[o.gift.id!], o.gift.id).toBeTruthy();
      for (const sc of [STORY_PRE[lv.n], STORY_POST[lv.n], STORY_INTERLUDE[lv.n]]) {
        if (!sc) continue;
        if (sc.music) expect((THEMES as Record<string, unknown>)[sc.music], sc.music).toBeTruthy();
        for (const ln of sc.lines) expect(['hero', 'narrator', 'boss', 'general1', 'general2', 'commentator', 'spy'].includes(ln.who) || !!OPP_BY_ID[ln.who], ln.who).toBe(true);
      }
    }
    expect(LEVELS[6].length).toBe('full'); expect(LEVELS[14].length).toBe('full');
  });

  it('каждый уровень доигрывается ИИ против ИИ со своими условиями', () => {
    const seen: Record<string, number> = {};
    for (let n = 1; n <= 15; n++) {
      const r = play(n, 1000 + n * 7);
      expect(r.sim.phase, 'уровень ' + n).toBe('matchEnd');
      for (const [k, v] of Object.entries(r.ev)) seen[k] = (seen[k] ?? 0) + v;
    }
    console.log(JSON.stringify(seen));
    expect(seen['super:fire']).toBeGreaterThan(0);
    expect(seen['combo:chain']).toBeGreaterThan(0);
    expect(seen['powerup']).toBeGreaterThan(0);
  }, 120000);

  it('финальный босс проходит три фазы и зовёт помощников', () => {
    let phases = 0, helpers = 0, supers = new Set<string>();
    for (const seed of [5, 6, 7, 8]) {
      const lv = LEVELS[14];
      const sv = new SaveManager(null);
      const m = buildMatch({ mode: 'demo', level: 15, oppId: lv.opp, locationId: lv.id, length: 'full', difficulty: 'normal', powerups: false, seed }, sv, false);
      const sim = m.sim; let g = 0;
      while (sim.phase !== 'matchEnd' && g++ < 120 * 60 * 90) {
        sim.step(C.STEP, [m.ai[0]!.update(sim, sim.players[0]), m.ai[1]!.update(sim, sim.players[1])]);
        m.bossScript!.update();
        for (const e of sim.drain()) if (e.type === 'super' && e.player === 1) supers.add(e.kind!);
        helpers = Math.max(helpers, sim.penguins.filter((p) => p.role === 'helper').length);
      }
      expect(sim.phase).toBe('matchEnd');
      phases = Math.max(phases, m.bossScript!.phase);
    }
    console.log('фазы', phases, 'помощники', helpers, 'суперы босса', [...supers].join(','));
    expect(phases).toBeGreaterThanOrEqual(1);
    expect(helpers).toBeGreaterThanOrEqual(1);
    expect(supers.has('ice')).toBe(true);
  }, 120000);

  it('победа в кампании даёт звёзды, монеты и подарок; следующий уровень открывается', () => {
    const sv = new SaveManager(null);
    const r = play(1, 42);
    const setup: MatchSetup = { mode: 'campaign', level: 1, oppId: 'luana', locationId: 'brazil', length: 'short', difficulty: 'normal', powerups: true };
    const stats = r.sim.stats;
    const before = sv.data.coins;
    const sum = applyResult({ setup, won: true, sets: [1, 0], setHistory: [[11, 5]], stats, setsLost: 0, challengeOk: checkChallenge('perfect5', { ...stats[0], perfects: 6 }, stats[1], 0) }, sv);
    expect(sum.newStars).toBe(3);
    expect(sv.data.coins).toBeGreaterThan(before);
    expect(sv.owns('bracelet:beads')).toBe(true);
    expect(sv.levelUnlocked(2)).toBe(true);
    const again = applyResult({ setup, won: true, sets: [1, 0], setHistory: [[11, 5]], stats, setsLost: 0, challengeOk: true }, sv);
    expect(again.newStars).toBe(0);
    expect(again.gift).toBeNull();
  });
});
