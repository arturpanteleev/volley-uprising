import { describe, it, expect } from 'vitest';
import { RULES, Scoreboard, type Team } from '../src/sim/rules';

const give = (sb: Scoreboard, team: Team, n: number) => { let r; for (let i = 0; i < n; i++) r = sb.award(team); return r!; };

describe('правила счёта', () => {
  it('rally point: очко за розыгрыш, подаёт выигравший', () => {
    const sb = new Scoreboard(RULES.full, 0);
    sb.award(1);
    expect(sb.points).toEqual([0, 1]);
    expect(sb.server).toBe(1);
    sb.award(0);
    expect(sb.server).toBe(0);
  });

  it('сет до 21 с разницей в 2 очка', () => {
    const sb = new Scoreboard(RULES.full, 0);
    give(sb, 0, 20); give(sb, 1, 20);
    expect(sb.sets).toEqual([0, 0]);
    let r = sb.award(0); // 21:20 — мало
    expect(r.setWon).toBe(false);
    r = sb.award(1); r = sb.award(1); // 21:22
    expect(r.setWon).toBe(false);
    r = sb.award(1); // 21:23
    expect(r.setWon).toBe(true);
    expect(sb.sets).toEqual([0, 1]);
    expect(sb.points).toEqual([0, 0]);
    expect(sb.setHistory[0]).toEqual([21, 23]);
  });

  it('матч до двух сетов, решающий до 15', () => {
    const sb = new Scoreboard(RULES.full, 0);
    give(sb, 0, 21); give(sb, 1, 21);
    expect(sb.sets).toEqual([1, 1]);
    expect(sb.isFinalSet).toBe(true);
    expect(sb.target).toBe(15);
    give(sb, 0, 14);
    expect(sb.isMatchPoint(0)).toBe(true);
    const r = sb.award(0);
    expect(r.matchWon).toBe(true);
    expect(sb.winner).toBe(0);
    expect(() => sb.award(0)).toThrow();
  });

  it('смена сторон каждые 7 очков, в третьем сете каждые 5', () => {
    const sb = new Scoreboard(RULES.full, 0);
    const sw: number[] = [];
    for (let i = 1; i <= 20; i++) { const r = sb.award((i % 2) as Team); if (r.switchSides) sw.push(i); }
    expect(sw).toEqual([7, 14]);
    const sb2 = new Scoreboard(RULES.full, 0);
    give(sb2, 0, 21); give(sb2, 1, 21);
    const sw2: number[] = [];
    for (let i = 1; i <= 12; i++) { const r = sb2.award((i % 2) as Team); if (r.switchSides) sw2.push(i); }
    expect(sw2).toEqual([5, 10]);
  });

  it('сетбол и матчбол', () => {
    const sb = new Scoreboard(RULES.short, 0);
    give(sb, 0, 9); give(sb, 1, 9);
    expect(sb.isSetPoint(0)).toBe(false);
    sb.award(0);
    expect(sb.isSetPoint(0)).toBe(true);
    expect(sb.isMatchPoint(0)).toBe(true);
    expect(sb.isSetPoint(1)).toBe(false);
  });

  it('короткий матч — 1 сет до 11, блиц — до 7', () => {
    const s = new Scoreboard(RULES.short, 0);
    expect(give(s, 1, 11).matchWon).toBe(true);
    const b = new Scoreboard(RULES.blitz, 0);
    give(b, 0, 6);
    expect(b.over).toBe(false);
    expect(give(b, 0, 1).matchWon).toBe(true);
  });

  it('между сетами первой подаёт другая команда', () => {
    const sb = new Scoreboard(RULES.full, 0);
    const r = give(sb, 0, 21);
    expect(r.switchSides).toBe(true);
    expect(sb.server).toBe(1);
  });
});
