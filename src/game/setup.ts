import { MatchSim, type MatchConfig, type PlayerSetup, type SuperKind, type MatchStats } from '../sim/match';
import { RULES, type MatchLength } from '../sim/rules';
import { AIController, AI_BASE, type AIProfile, type Difficulty } from '../sim/ai';
import type { LevelDef, Look, OpponentDef } from '../data/types';
import { LEVELS, LEVEL_BY_ID } from '../data/levels';
import { OPP_BY_ID } from '../data/opponents';
import type { SaveManager } from '../save/save';

export type MatchMode = 'campaign' | 'quick' | 'versus' | 'demo' | 'challenge';

export interface ChallengeRun {
  id: string; title: string; goalText: string; target: number;
  /** Тип: что считаем. */
  kind: 'perfectStreak' | 'receive' | 'aces' | 'spikePoints' | 'survive' | 'blocks' | 'combo';
  reward: number;
  /** Сколько ошибок допускается (проигранных очков), -1 — без ограничения. */
  lives: number;
  oppDifficulty: Difficulty;
  onlyOppServes?: boolean; onlyHeroServes?: boolean;
}

export interface MatchSetup {
  mode: MatchMode;
  level?: number;             // номер уровня кампании
  oppId: string;
  locationId: string;
  length: MatchLength;
  difficulty: Difficulty;
  powerups: boolean;
  challenge?: ChallengeRun;
  /** Игра вдвоём: внешность и имя второго игрока берутся у соперницы oppId. */
  seed?: number;
  /** Отладка: героиней управляет ИИ. */
  autoHero?: boolean;
  /** Быстрая игра: играть за обыгранную соперницу (id). */
  heroAs?: string;
}

export interface BuiltMatch {
  sim: MatchSim;
  ai: [AIController | null, AIController | null];
  level: LevelDef;
  opp: OpponentDef;
  names: [string, string];
  looks: [Look | null, Look | null];
  bossScript: BossScript | null;
}

const DIFF_ASSIST: Record<Difficulty, number> = { easy: 1.5, normal: 1.2, hard: 1 };
/** Сложность игрока сдвигает уровень соперницы. */
const DIFF_SHIFT: Record<Difficulty, Partial<AIProfile> & { k: number }> = {
  easy: { k: 1.35 }, normal: { k: 1 }, hard: { k: 0.8 },
};

export function aiProfileFor(opp: OpponentDef, diff: Difficulty, campaign: boolean): AIProfile {
  // в кампании база задана соперницей, в быстрой игре — выбранной сложностью
  const base = campaign ? AI_BASE[opp.aiBase] : AI_BASE[diff];
  const p: AIProfile = { ...base, ...(campaign ? opp.ai : pickStyle(opp.ai)) };
  const k = campaign ? DIFF_SHIFT[diff].k : 1;
  p.reaction *= k; p.posErr *= k; p.timingErr *= k;
  if (k > 1) { p.aggression *= 0.85; p.serve *= 0.85; }
  return p;
}
/** В быстрой игре от соперницы берём только «характер», не точность. */
function pickStyle(a: Partial<AIProfile>): Partial<AIProfile> {
  const o: Partial<AIProfile> = {};
  for (const k of ['aggression', 'trick', 'block', 'dive'] as const) if (a[k] !== undefined) o[k] = a[k];
  return o;
}

export function buildMatch(setup: MatchSetup, sv: SaveManager, touch: boolean): BuiltMatch {
  const opp = OPP_BY_ID[setup.oppId] ?? OPP_BY_ID.luana;
  const level = LEVEL_BY_ID[setup.locationId] ?? LEVELS[0];
  const campaign = setup.mode === 'campaign';
  const hero: PlayerSetup = {
    superKind: (sv.data.superEquipped as SuperKind) ?? 'fire',
    assist: DIFF_ASSIST[setup.difficulty], autoDive: touch,
  };
  let p0: PlayerSetup = hero;
  let p1: PlayerSetup = { stats: opp.stats, superKind: opp.superKind, superCycle: opp.superCycle };
  if (setup.mode === 'versus') p1 = { superKind: opp.superKind, assist: DIFF_ASSIST[setup.difficulty] };
  if (setup.mode === 'demo') p0 = { superKind: 'fire' };
  if (!campaign && setup.mode !== 'versus') p1 = { ...p1, stats: softStats(opp.stats) };
  const ch = setup.challenge;
  const cfg: MatchConfig = {
    rules: ch ? { setsToWin: 1, setPoints: 99, finalSetPoints: 99, switchEvery: 999, finalSwitchEvery: 999 } : RULES[setup.length],
    seed: setup.seed ?? (Date.now() & 0xffffff),
    players: [p0, p1],
    env: level.env,
    firstServer: ch?.onlyOppServes ? 1 : 0,
    powerups: setup.powerups && !ch,
  };
  const sim = new MatchSim(cfg);
  if (!ch) {
    sim.penguinLevel = level.penguins * (setup.mode === 'versus' ? 0.5 : 1);
    if (level.penguinsHelpHero) sim.penguinTarget = 1;
  }
  const seed = cfg.seed!;
  const ai: [AIController | null, AIController | null] = [null, null];
  if (setup.mode === 'demo' || setup.autoHero) ai[0] = new AIController(setup.autoHero ? AI_BASE.hard : AI_BASE.normal, seed + 11);
  if (setup.mode !== 'versus') {
    const prof = ch ? AI_BASE[ch.oppDifficulty] : aiProfileFor(opp, setup.difficulty, campaign);
    ai[1] = new AIController(prof, seed + 23);
    if (level.visual.glare) ai[1].perceptionErr = 0.12;
  }
  let bossScript: BossScript | null = null;
  if (opp.id === 'boss' && !ch) { sim.bossTeam = 1; bossScript = new BossScript(sim, ai[1]); }
  const as = setup.heroAs ? OPP_BY_ID[setup.heroAs] : null;
  if (as) { sim.players[0].superKind = as.superKind; sim.players[0].superCycle = as.superCycle ?? []; }
  const heroName = as ? as.name : sv.data.name;
  return {
    sim, ai, level, opp,
    names: [setup.mode === 'demo' ? 'ИИ' : heroName, opp.name],
    looks: [as ? as.look : sv.data.look, opp.look],
    bossScript,
  };
}

function softStats(s: OpponentDef['stats']): OpponentDef['stats'] {
  const o: Record<string, number> = {};
  for (const [k, v] of Object.entries(s)) o[k] = 1 + ((v as number) - 1) * 0.6;
  return o;
}

/** Финальный босс: три фазы — меняет тактику, зовёт помощников, чередует суперудары. */
export class BossScript {
  phase = 0;
  private base: AIProfile | null;
  constructor(private sim: MatchSim, private ai: AIController | null) {
    this.base = ai ? { ...ai.profile } : null;
    this.apply();
  }
  /** Вызывать каждый кадр: фаза зависит от сетов и близости героини к победе. */
  update(): boolean {
    const sb = this.sim.sb;
    let ph = Math.min(2, sb.sets[0] + sb.sets[1]);
    if (sb.sets[0] >= sb.cfg.setsToWin - 1 && sb.points[0] >= sb.target - 5) ph = 2;
    if (ph > this.phase) { this.phase = ph; this.apply(); this.sim.bossPhase = ph; this.sim.emit({ type: 'bossPhase', value: ph }); return true; }
    return false;
  }
  private apply() {
    const boss = this.sim.players[1], b = this.base, ai = this.ai;
    this.sim.clearHelpers();
    if (this.phase === 0) {
      boss.superCycle = ['ice']; boss.meterRegen = 1.2;
      if (ai && b) ai.profile = { ...b, aggression: 0.6, trick: 0.2 };
    } else if (this.phase === 1) {
      boss.superCycle = ['ice', 'iceberg']; boss.meterRegen = 2.2;
      this.sim.addHelper(1);
      if (ai && b) ai.profile = { ...b, aggression: 0.8, trick: 0.55, block: 0.6 };
    } else {
      boss.superCycle = ['iceberg', 'ice', 'comet', 'zigzag', 'lightning', 'fire'] as SuperKind[]; boss.meterRegen = 3.4;
      boss.stats.speed *= 1.05; boss.stats.power *= 1.05;
      this.sim.addHelper(1); this.sim.addHelper(1);
      if (ai && b) ai.profile = { ...b, aggression: 1, trick: 0.4, block: 0.7, reaction: b.reaction * 0.85 };
    }
  }
}

// ---------- итоги матча ----------
export function checkChallenge(id: string, s: MatchStats, opp: MatchStats, setsLost: number): boolean {
  switch (id) {
    case 'perfect5': return s.perfects >= 5;
    case 'perfect8': return s.perfects >= 8;
    case 'noSetLost_ace1': return s.aces >= 1;
    case 'ace2': return s.aces >= 2;
    case 'block1': return s.blocks >= 1;
    case 'block2': return s.blocks >= 2;
    case 'combo4': return s.combosMax >= 4;
    case 'counter1': return s.counters >= 1;
    case 'counter2': return s.counters >= 2;
    case 'counter3': return s.counters >= 3;
    case 'super1': return s.supers >= 1;
    case 'finisher1': return s.finishers >= 1;
    case 'zone1': return s.perfectStreakMax >= 3;
    case 'noErrors3': return s.errors <= 3;
    case 'rally12': return s.longestRally >= 12;
  }
  void opp; void setsLost;
  return false;
}

export interface MatchResult {
  setup: MatchSetup;
  won: boolean;
  sets: [number, number];
  setHistory: [number, number][];
  stats: [MatchStats, MatchStats];
  setsLost: number;
  challengeOk: boolean;
  challengeValue?: number;
}
