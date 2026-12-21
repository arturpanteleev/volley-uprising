import { describe, it, expect } from 'vitest';
import { C } from '../src/sim/constants';
import { RULES, type MatchLength } from '../src/sim/rules';
import { MatchSim, type MatchConfig, type InputState } from '../src/sim/match';
import { AIController, AI_BASE, type Difficulty } from '../src/sim/ai';

export function runAIMatch(cfg: MatchConfig, d0: Difficulty, d1: Difficulty, seed: number, maxSimTime = 3600) {
  const sim = new MatchSim({ ...cfg, seed });
  const ai = [new AIController(AI_BASE[d0], seed * 3 + 1), new AIController(AI_BASE[d1], seed * 5 + 2)];
  const reasons: Record<string, number> = {};
  let rallies = 0, touches = 0;
  while (sim.phase !== 'matchEnd' && sim.time < maxSimTime) {
    const inputs: [InputState, InputState] = [ai[0].update(sim, sim.players[0]), ai[1].update(sim, sim.players[1])];
    sim.step(C.STEP, inputs);
    for (const e of sim.drain()) {
      if (e.type === 'point') { reasons[e.reason!] = (reasons[e.reason!] ?? 0) + 1; rallies++; touches += e.value ?? 0; }
    }
    for (const p of sim.players) {
      if (!Number.isFinite(p.x + p.y + p.z)) throw new Error('NaN в состоянии игрока');
    }
    if (!Number.isFinite(sim.ball.x + sim.ball.y + sim.ball.z)) throw new Error('NaN в состоянии мяча');
  }
  return { sim, reasons, rallies, avgTouches: touches / Math.max(1, rallies) };
}

describe('матч ИИ против ИИ', () => {
  for (const len of ['blitz', 'short', 'full'] as MatchLength[]) {
    it(`доходит до конца: ${len}`, () => {
      const r = runAIMatch({ rules: RULES[len] }, 'normal', 'normal', 11 + len.length);
      expect(r.sim.phase).toBe('matchEnd');
      expect(r.sim.sb.over).toBe(true);
      const w = r.sim.sb.winner as 0 | 1;
      expect(r.sim.sb.sets[w]).toBe(RULES[len].setsToWin);
      console.log(len, 'счёт', r.sim.sb.setHistory.map((s) => s.join(':')).join(' '), 'время', r.sim.time.toFixed(0) + 'с',
        'причины', JSON.stringify(r.reasons), 'касаний/розыгрыш', r.avgTouches.toFixed(1));
    });
  }

  it('детерминирован при одинаковом сиде', () => {
    const a = runAIMatch({ rules: RULES.blitz }, 'normal', 'hard', 5);
    const b = runAIMatch({ rules: RULES.blitz }, 'normal', 'hard', 5);
    expect(a.sim.sb.setHistory).toEqual(b.sim.sb.setHistory);
    expect(a.sim.time).toBeCloseTo(b.sim.time, 6);
  });

  it('сильный ИИ обыгрывает слабого в большинстве матчей', () => {
    let hard = 0;
    const n = 12;
    for (let s = 1; s <= n; s++) if (runAIMatch({ rules: RULES.short }, 'hard', 'easy', s * 17).sim.sb.winner === 0) hard++;
    console.log(`hard vs easy: ${hard}/${n}`);
    expect(hard).toBeGreaterThanOrEqual(8);
  });

  it('выдерживает ветер, лёд, жару, бонусы и пингвинов', () => {
    const sim = runAIMatch({
      rules: RULES.short, powerups: true,
      env: { wind: { x: 1.2, y: -1.5, gust: 0.6 }, slippery: 0.8, staminaMult: 1.6, waves: true },
    }, 'normal', 'normal', 99).sim;
    expect(sim.phase).toBe('matchEnd');
  });
});
