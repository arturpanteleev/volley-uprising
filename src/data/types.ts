import type { EnvConfig, Stats, SuperKind } from '../sim/match';
import type { AIProfile } from '../sim/ai';
import type { MatchLength } from '../sim/rules';

// ---------- внешность ----------
export type BuildId = 'slim' | 'athletic' | 'muscular' | 'solid';
export type HairId = 'ponytail' | 'bob' | 'long' | 'braids' | 'bun' | 'pixie' | 'afro' | 'twintails' | 'wavy' | 'mohawk';
export type TopId = 'sportTop' | 'bikiniTop' | 'tankTop' | 'crossTop' | 'onePiece' | 'rashguard';
export type BottomId = 'shorts' | 'bikiniBottom' | 'boyShorts' | 'skirt';
export type ShoesId = 'barefoot' | 'sneakers' | 'socks';
export type HatId = 'none' | 'cap' | 'visor' | 'bandana' | 'panama' | 'headband' | 'flower' | 'crown';
export type GlassesId = 'none' | 'sport' | 'aviator' | 'round' | 'star';
export type BraceletId = 'none' | 'band' | 'beads' | 'watch';
export type TapeId = 'none' | 'shoulder' | 'knee' | 'both';
export type BallSkinId = 'classic' | 'sunset' | 'watermelon' | 'neon' | 'golden' | 'penguin' | 'globe';
export type TrailId = 'sand' | 'sparks' | 'flowers' | 'stars' | 'ice';

export interface Outfit {
  top: TopId; topColor: number;
  bottom: BottomId; bottomColor: number;
  shoes: ShoesId; shoesColor: number;
  hat: HatId; hatColor: number;
  glasses: GlassesId; glassesColor: number;
  bracelet: BraceletId; braceletColor: number;
  tape: TapeId; tapeColor: number;
}

export interface Look {
  skin: number;
  height: number;      // 0.92..1.08
  build: BuildId;
  shoulders: number;   // -1..1 слайдеры пропорций
  hips: number;
  legs: number;
  face: number;        // 0..3 пресет овала лица
  eyes: number;        // 0..2 разрез глаз
  eyeColor: number;
  brows: number;       // 0..2
  makeup: number;      // 0..3 (0 — без макияжа)
  freckles: boolean;
  hair: HairId;
  hairColor: number;
  hairColor2: number;  // градиент к кончикам (равен hairColor — без градиента)
  outfit: Outfit;
}

export type Mood = 'neutral' | 'happy' | 'angry' | 'sad' | 'smug' | 'surprised' | 'hypno' | 'wink';

// ---------- сюжет ----------
/** who: 'hero' | 'narrator' | 'boss' | 'general1' | 'general2' | 'commentator' | 'spy' | id соперницы. */
export interface StoryLine { who: string; text: string; mood?: Mood; }
export interface Cutscene {
  id: string;
  /** Фон: id локации уровня ('brazil', 'bali'...), 'hq' (штаб пингвинов), 'airship', 'home', 'homeFree'. */
  bg: string;
  music?: string;
  lines: StoryLine[];
}

// ---------- соперницы и уровни ----------
export interface Gift { kind: 'item' | 'super' | 'celebration' | 'tip'; id?: string; text: string; }

export interface OpponentDef {
  id: string;
  name: string;
  country: string;
  flag: string;
  title: string;
  bio: string;
  look: Look | null;          // null — пингвин (босс)
  stats: Partial<Stats>;
  ai: Partial<AIProfile>;
  aiBase: 'easy' | 'normal' | 'hard';
  superKind: SuperKind;
  superCycle?: SuperKind[];
  celebration: string;
  quips: { win: string[]; lose: string[] };
  gift: Gift;
}

export type TimeOfDay = 'day' | 'sunset' | 'evening' | 'night' | 'aurora' | 'storm';

export interface LocationVisual {
  time: TimeOfDay;
  sky: [number, number];   // градиент сверху вниз
  sea: number;
  sand: number; sandDark: number;
  line: number;
  ambient: number;         // общий оттенок спрайтов
  props: string[];         // 'palms' | 'umbrellas' | 'lanterns' | 'rocks' | 'neon' | 'torii' | 'ice' | 'cliffs' | 'fences' | 'posters' ...
  weather?: 'none' | 'wind' | 'spray' | 'snow' | 'heat' | 'waves';
  glowBall?: boolean;
  glare?: boolean;
  shade?: boolean;
}

export interface ChallengeDef { id: string; text: string; }

export interface LevelDef {
  n: number;                // 1..15
  id: string;               // id локации: 'brazil' ...
  opp: string;
  country: string;
  place: string;
  feature: string;          // описание фишки локации
  map: { x: number; y: number };  // координаты на карте мира 0..1
  music: string;
  visual: LocationVisual;
  env: EnvConfig;
  length: MatchLength;
  boss?: boolean;
  penguins: number;         // интенсивность пингвинов-помех (0 — нет)
  penguinsHelpHero?: boolean;
  challenge: ChallengeDef;
  coins: number;
}
