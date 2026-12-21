/** Правила счёта пляжного волейбола: rally point, сеты, смена сторон. Чистая логика без рендера. */
export interface RulesConfig {
  setsToWin: number;
  setPoints: number;
  finalSetPoints: number;
  switchEvery: number;
  finalSwitchEvery: number;
}

export type MatchLength = 'full' | 'short' | 'blitz';

export const RULES: Record<MatchLength, RulesConfig> = {
  full: { setsToWin: 2, setPoints: 21, finalSetPoints: 15, switchEvery: 7, finalSwitchEvery: 5 },
  short: { setsToWin: 1, setPoints: 11, finalSetPoints: 11, switchEvery: 7, finalSwitchEvery: 7 },
  blitz: { setsToWin: 1, setPoints: 7, finalSetPoints: 7, switchEvery: 7, finalSwitchEvery: 7 },
};

export type Team = 0 | 1;

export interface PointResult {
  setWon: boolean;
  matchWon: boolean;
  switchSides: boolean;
  setScore: [number, number];
}

export class Scoreboard {
  points: [number, number] = [0, 0];
  sets: [number, number] = [0, 0];
  setHistory: [number, number][] = [];
  server: Team;
  winner: Team | -1 = -1;
  private setFirstServer: Team;

  constructor(public cfg: RulesConfig, firstServer: Team = 0) {
    this.server = firstServer;
    this.setFirstServer = firstServer;
  }

  get over(): boolean { return this.winner !== -1; }

  /** Решающий сет: обе стороны в одном сете от победы (при матче до 2+ сетов). */
  get isFinalSet(): boolean {
    const n = this.cfg.setsToWin - 1;
    return this.cfg.setsToWin > 1 && this.sets[0] === n && this.sets[1] === n;
  }

  get target(): number { return this.isFinalSet ? this.cfg.finalSetPoints : this.cfg.setPoints; }
  get switchEvery(): number { return this.isFinalSet ? this.cfg.finalSwitchEvery : this.cfg.switchEvery; }
  get setNumber(): number { return this.sets[0] + this.sets[1] + 1; }

  /** Выиграет ли команда сет следующим очком. */
  isSetPoint(team: Team): boolean {
    if (this.over) return false;
    const mine = this.points[team] + 1, other = this.points[1 - team];
    return mine >= this.target && mine - other >= 2;
  }

  isMatchPoint(team: Team): boolean {
    return this.isSetPoint(team) && this.sets[team] === this.cfg.setsToWin - 1;
  }

  award(team: Team): PointResult {
    if (this.over) throw new Error('match is over');
    this.points[team]++;
    this.server = team; // подаёт выигравший розыгрыш
    const res: PointResult = { setWon: false, matchWon: false, switchSides: false, setScore: [this.points[0], this.points[1]] };
    const mine = this.points[team], other = this.points[1 - team];
    if (mine >= this.target && mine - other >= 2) {
      res.setWon = true;
      this.setHistory.push([this.points[0], this.points[1]]);
      this.sets[team]++;
      if (this.sets[team] >= this.cfg.setsToWin) {
        res.matchWon = true;
        this.winner = team;
      } else {
        this.points = [0, 0];
        this.setFirstServer = (1 - this.setFirstServer) as Team;
        this.server = this.setFirstServer;
        res.switchSides = true; // между сетами стороны меняются
      }
    } else if ((mine + other) % this.switchEvery === 0) {
      res.switchSides = true;
    }
    return res;
  }
}
