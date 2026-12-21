import type { MatchResult } from './setup';
import type { SaveManager } from '../save/save';
import { LEVELS } from '../data/levels';
import { OPP_BY_ID } from '../data/opponents';
import type { Gift } from '../data/types';

export interface RewardSummary {
  coins: number; starsNow: number; newStars: number; bits: number;
  gift: Gift | null; firstWin: boolean; unlockedOpp: boolean; extra: string[];
}

/** Применяет итог матча к сохранению: звёзды, монеты, подарки соперниц, статистика. */
export function applyResult(res: MatchResult, sv: SaveManager): RewardSummary {
  const d = sv.data, s = res.stats[0];
  const out: RewardSummary = { coins: 0, starsNow: 0, newStars: 0, bits: 0, gift: null, firstWin: false, unlockedOpp: false, extra: [] };
  d.stats.matches++; d.stats.points += s.points; d.stats.perfects += s.perfects; d.stats.aces += s.aces; d.stats.supers += s.supers;
  if (res.won) d.stats.wins++;
  const mode = res.setup.mode;
  if (mode === 'campaign' && res.setup.level) {
    const lv = LEVELS[res.setup.level - 1];
    const before = d.stars[lv.n - 1];
    if (res.won) {
      out.bits = 1 | (res.setsLost === 0 ? 2 : 0) | (res.challengeOk ? 4 : 0);
      out.firstWin = before === 0;
      out.newStars = sv.recordLevel(lv.n, out.bits);
      out.coins = Math.round(lv.coins * (out.firstWin ? 1 : 0.3)) + out.newStars * 40;
      if (out.firstWin) {
        out.unlockedOpp = true;
        const g = OPP_BY_ID[lv.opp].gift;
        out.gift = g;
        if (g.kind === 'item' && g.id) sv.grant(g.id);
        if (g.kind === 'super' && g.id && !d.supers.includes(g.id)) d.supers.push(g.id);
        if (lv.n === 14) { sv.grant('trail:ice'); out.extra.push('След «Льдинки»'); }
        if (lv.n === 15) { sv.grant('ball:golden'); out.extra.push('Золотой мяч'); }
      }
    } else {
      // челлендж без победы не засчитывается, но утешительные монеты даём
      out.coins = 10 + Math.min(40, s.points * 2);
    }
    out.starsNow = d.stars[lv.n - 1];
  } else if (mode === 'quick') {
    out.coins = res.won ? 40 + s.perfects : 10;
  } else if (mode === 'challenge' && res.setup.challenge) {
    const ch = res.setup.challenge;
    if (res.won) { const first = !d.challenges[ch.id]; d.challenges[ch.id] = 1; out.coins = first ? ch.reward : Math.round(ch.reward * 0.25); out.firstWin = first; }
    else out.coins = 5;
  }
  sv.addCoins(out.coins);
  sv.save();
  return out;
}
