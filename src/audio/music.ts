/**
 * Генеративная музыка на чистом Web Audio API.
 * Тема описывается компактным DSL (лад, аккорды, строковые паттерны), общий секвенсор
 * планирует 16-е ноты с упреждением. Внешних файлов и зависимостей нет.
 */

export type ThemeId = 'menu' | 'map' | 'story' | 'penguins' | 'victory' | 'defeat' | 'finale' | 'boss'
  | 'brazil' | 'bali' | 'argentina' | 'hawaii' | 'thailand' | 'mexico' | 'australia' | 'greece' | 'ibiza' | 'maldives'
  | 'portugal' | 'southafrica' | 'japan' | 'iceland';

export const THEME_IDS: ThemeId[] = [
  'menu', 'map', 'story', 'penguins', 'victory', 'defeat', 'finale', 'boss',
  'brazil', 'bali', 'argentina', 'hawaii', 'thailand', 'mexico', 'australia', 'greece', 'ibiza', 'maldives',
  'portugal', 'southafrica', 'japan', 'iceland',
];

// ---------- инструменты ----------
export type InstrId = 'pluck' | 'uke' | 'koto' | 'marimba' | 'gamelan' | 'bell' | 'accordion' | 'brass' | 'lead'
  | 'flute' | 'piccolo' | 'bassSyn' | 'tuba' | 'sub' | 'organ';
export type PercId = 'shaker' | 'agogo' | 'clave' | 'bell' | 'tamb' | 'tom' | 'clap' | 'rim';

interface InstrDef {
  /** Осцилляторы: [форма, множитель частоты, громкость]. */
  w: [OscillatorType, number, number][];
  a: number;        // атака, с
  d: number;        // постоянная затухания, с
  s?: number;       // уровень сустейна (0 — щипок без удержания)
  r?: number;       // релиз, с
  lp?: number;      // срез фильтра в долях частоты ноты
  lpEnv?: number;   // доп. раскрытие фильтра на атаке
  det?: number;     // случайная расстройка, центы (для «фальшивящих» инструментов)
  vib?: number;     // вибрато, центы
}

const INSTR: Record<InstrId, InstrDef> = {
  pluck: { w: [['triangle', 1, 0.7], ['sawtooth', 1, 0.3]], a: 0.004, d: 0.16, lp: 3, lpEnv: 3 },
  uke: { w: [['triangle', 1, 0.8], ['square', 2, 0.08]], a: 0.003, d: 0.11, lp: 5, lpEnv: 2 },
  koto: { w: [['sawtooth', 1, 0.6], ['triangle', 2, 0.25]], a: 0.002, d: 0.22, lp: 2, lpEnv: 6 },
  marimba: { w: [['sine', 1, 0.9], ['sine', 4, 0.22]], a: 0.002, d: 0.12 },
  gamelan: { w: [['sine', 1, 0.7], ['sine', 2.76, 0.25], ['sine', 5.4, 0.1]], a: 0.002, d: 0.38 },
  bell: { w: [['sine', 1, 0.6], ['sine', 3.01, 0.2], ['sine', 6.3, 0.08]], a: 0.002, d: 0.5 },
  accordion: { w: [['square', 1, 0.35], ['sawtooth', 1.005, 0.35]], a: 0.02, d: 0.2, s: 0.75, r: 0.05, lp: 5, vib: 6 },
  brass: { w: [['sawtooth', 1, 0.6], ['sawtooth', 1.004, 0.3]], a: 0.03, d: 0.15, s: 0.7, r: 0.06, lp: 3, lpEnv: 2 },
  lead: { w: [['square', 1, 0.45], ['sawtooth', 1.003, 0.25]], a: 0.01, d: 0.2, s: 0.6, r: 0.07, lp: 4, lpEnv: 1.5, vib: 5 },
  flute: { w: [['sine', 1, 0.8], ['triangle', 2, 0.12]], a: 0.03, d: 0.2, s: 0.8, r: 0.08, vib: 8 },
  piccolo: { w: [['triangle', 1, 0.7], ['sine', 2, 0.15]], a: 0.012, d: 0.15, s: 0.7, r: 0.05, det: 28, vib: 10 },
  bassSyn: { w: [['sawtooth', 1, 0.6], ['sine', 1, 0.5]], a: 0.005, d: 0.18, s: 0.35, r: 0.04, lp: 4, lpEnv: 3 },
  tuba: { w: [['triangle', 1, 0.8], ['sawtooth', 1, 0.18]], a: 0.02, d: 0.18, s: 0.5, r: 0.05, lp: 5 },
  sub: { w: [['sine', 1, 1]], a: 0.006, d: 0.25, s: 0.6, r: 0.05 },
  organ: { w: [['sine', 1, 0.5], ['sine', 2, 0.25], ['sine', 3, 0.12]], a: 0.01, d: 0.2, s: 0.8, r: 0.06 },
};

// ---------- лады ----------
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const MIN = [0, 2, 3, 5, 7, 8, 10];
const HMIN = [0, 2, 3, 5, 7, 8, 11];
const DOR = [0, 2, 3, 5, 7, 9, 10];
const MIX = [0, 2, 4, 5, 7, 9, 10];
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const PMAJ = [0, 2, 4, 7, 9];
const PMIN = [0, 3, 5, 7, 10];
const PELOG = [0, 1, 3, 7, 8];
const INSEN = [0, 1, 5, 7, 10];

// ---------- описание темы ----------
export type LayerId = 'bass' | 'comp' | 'pad' | 'lead' | 'kick' | 'snare' | 'hat' | 'perc';

export interface ThemeDef {
  bpm: number;
  root: number;            // MIDI-нота тоники (ступень 0 в октаве аккомпанемента)
  scale: number[];
  chords: number[][];      // по одному аккорду на такт, ступенями лада
  bass: string;            // 16 символов на такт: r — тоника аккорда, t — терция, f — квинта, o — октава, . — пауза
  comp: string;            // x/X — аккорд (X с акцентом), 0..3 — отдельный тон аккорда, . — пауза
  drums: { k: string; s: string; h: string; p: string };  // x — удар, X — акцент, o — тихо
  lead: string;            // ступени восьмыми через пробел: число, '.' — пауза, '-' — тянуть, '3?' — нота по вероятности
  instr: { bass: InstrId; comp: InstrId; lead: InstrId; perc: PercId; hat?: 'hat' | 'shaker' };
  oct?: { bass?: number; comp?: number; lead?: number };
  vol?: Partial<Record<LayerId, number>>;
  swing?: number;          // 0..0.5 — задержка чётных 16-х
  pad?: boolean;           // тянущийся пэд по аккорду
  roll?: boolean;          // дробь малого барабана в конце четвёртого такта
  introBars?: number;      // джингл: после стольких тактов остаётся тихий луп из баса и пэда
  phased?: boolean;        // реагирует на setPhase
  gate?: Partial<Record<LayerId, number>>;  // слой звучит начиная с этой фазы
}

/** Трезвучие от ступени лада. */
const T = (d: number): number[] => [d, d + 2, d + 4];
/** Септаккорд от ступени лада. */
const T7 = (d: number): number[] => [d, d + 2, d + 4, d + 6];

export const THEMES: Record<ThemeId, ThemeDef> = {
  menu: {
    bpm: 108, root: 60, scale: MAJ, chords: [T(0), T(4), T(5), T(3)],
    bass: 'r..r..r.r..r..f.', comp: 'x..x.x.x..x.x.x.',
    drums: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: '..x...x...x...xx' },
    lead: '4 . 4 5 4 2 0 . | 1 . 1 2 1 -1 -3 . | 0 . 0 2 4 . 2 . | 3 2 0 . -1 - . . | 4 . 7 5 4 2 0 . | 1 . 4 2 1 - -1 . | 0 2 4 7 9 . 7 . | 5 4 3 . 4 - - .',
    instr: { bass: 'bassSyn', comp: 'uke', lead: 'marimba', perc: 'shaker' }, swing: 0.12, pad: true, vol: { pad: 0.5 },
  },
  map: {
    bpm: 116, root: 57, scale: DOR, chords: [T(0), T(3), T(6), T(4)],
    bass: 'r.r...r.r.r...f.', comp: '0.1.2.1.0.1.2.3.',
    drums: { k: 'x...x...x...x.x.', s: '....x.......x...', h: '..x...x...x...x.', p: 'x..x..x.x..x..x.' },
    lead: '0 . 2 4 . 2 4 7 | 6 - . 4 3 - . . | 6 . 5 4 . 2 3 4 | 4 - - . 1 2 . . | 7 . 7 6 4 . 6 7 | 8 - . 7 5 - . . | 6 5 4 2 . 4 2 1 | 0 - - - . . . .',
    instr: { bass: 'bassSyn', comp: 'pluck', lead: 'flute', perc: 'tom' }, oct: { comp: 1 }, pad: true,
  },
  story: {
    bpm: 84, root: 55, scale: MAJ, chords: [T7(0), T7(5), T7(3), T7(4)],
    bass: 'r.......r.....f.', comp: '0.1.2.3.2.1.2.1.',
    drums: { k: 'x.........x.....', s: '................', h: '....o.......o...', p: '........x.......' },
    lead: '. . 4 . 2 . 0 . | . . 2 . 0 . -2 . | . . 3 . 5 . 4 - | - . 1 . 2 . . .',
    instr: { bass: 'sub', comp: 'pluck', lead: 'bell', perc: 'rim' }, oct: { comp: 1 }, pad: true,
    vol: { lead: 0.6, comp: 0.7 },
  },
  penguins: {
    bpm: 118, root: 58, scale: MAJ, chords: [T(0), T(0), T(4), T(0), T(3), T(0), T(4), T(0)],
    bass: 'r...f...r...f...', comp: '....x.......x...',
    drums: { k: 'x.......x.......', s: 'x..xx.x.x..xx.xx', h: '................', p: '........x.......' },
    lead: '0 . 0 0 2 . 0 . | 4 . 4 . 2 - . . | 1 . 1 1 3 . 1 . | 4 2 0 . 0 - . . | 5 . 5 5 7 . 5 . | 4 . 2 . 0 - . . | 1 2 3 4 6 . 4 . | 7 . 4 . 7 - . .',
    instr: { bass: 'tuba', comp: 'brass', lead: 'piccolo', perc: 'clap' }, oct: { lead: 2 }, roll: true,
    vol: { snare: 0.55, comp: 0.6 },
  },
  victory: {
    bpm: 132, root: 60, scale: MAJ, chords: [T(0), T(3), T(4), T(0)],
    bass: 'r..r..f.r..r..f.', comp: 'x.x..x.xx.x..x.x',
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x.xx', h: 'x.xxx.xxx.xxx.xx', p: 'X.x..X.x.X..x.X.' },
    lead: '0 2 4 7 . 7 9 7 | 5 7 9 12 . 9 10 9 | 8 . 8 9 11 . 8 . | 7 - 9 . 14 - - .',
    instr: { bass: 'bassSyn', comp: 'uke', lead: 'brass', perc: 'agogo', hat: 'shaker' }, oct: { lead: 1 }, pad: true,
    introBars: 8,
  },
  defeat: {
    bpm: 76, root: 55, scale: MIN, chords: [T(0), T(3), T(5), T(4)],
    bass: 'r.......f.......', comp: '....x.......x...',
    drums: { k: 'x...............', s: '................', h: '................', p: '........x.......' },
    lead: '7 - 6 - 5 - 4 - | 3 - - . 2 - 1 - | 0 - -1 - -2 - . . | -3 - - - - . . .',
    instr: { bass: 'tuba', comp: 'accordion', lead: 'brass', perc: 'rim' }, pad: true, introBars: 4,
    vol: { comp: 0.5 },
  },
  finale: {
    bpm: 112, root: 60, scale: MAJ, chords: [T(0), T(4), T(5), T(3), T(0), T(4), T(3), T(4)],
    bass: 'r..f..r.r..f..r.', comp: 'x..x.x.x..x.x.x.',
    drums: { k: 'x..xx..xx..xx..x', s: '....x..x....x.x.', h: 'XxxXXxxXXxxXXxxX', p: 'X.x..X.x.X..x.X.' },
    lead: '4 . 4 5 4 2 0 . | 1 . 1 2 1 -1 -3 . | 0 . 0 2 4 . 2 . | 3 2 0 . 3 5 7 . | 7 9 7 4 . 4 7 9 | 8 - 6 4 . 4 6 8 | 7 5 3 5 7 . 10 . | 8 - 11 . 8 - . .',
    instr: { bass: 'bassSyn', comp: 'uke', lead: 'brass', perc: 'agogo', hat: 'shaker' }, oct: { lead: 1 }, pad: true,
    swing: 0.08, vol: { hat: 0.7 },
  },
  boss: {
    bpm: 104, root: 50, scale: HMIN, chords: [T(0), T(0), T(5), T(4), T(0), T(3), T(5), T(4)],
    bass: 'r.r.r..rr.r.r.f.', comp: '0.2.1.2.0.2.1.2.',
    drums: { k: 'x...x...x...x.x.', s: '....x..x....x.xx', h: 'x.xxx.xxx.xxx.xx', p: 'x.......x...x...' },
    lead: '0 - . 2 4 - . 4 | 6 - 4 . 2 - . . | 5 - . 7 9 - 7 5 | 6 - - . 4 - . . | 7 - . 9 11 - . 9 | 10 - 9 7 5 - . . | 5 7 9 12 . 9 7 5 | 6 - 8 - 11 - - .',
    instr: { bass: 'bassSyn', comp: 'koto', lead: 'brass', perc: 'tom' }, oct: { comp: 1, lead: 1 }, pad: true, roll: true,
    phased: true, gate: { comp: 1, hat: 2, lead: 1 }, vol: { pad: 1.2 },
  },
  brazil: {
    bpm: 100, root: 57, scale: MAJ, chords: [T7(0), T7(5), T7(1), T7(4)],
    bass: 'r..f..r.r..f..r.', comp: 'x..x..x...x.x...',
    drums: { k: 'x..xx..xx..xx..x', s: '..x..x.x..x.x...', h: 'XxxXXxxXXxxXXxxX', p: 'X.x..X.x.X..x.X.' },
    lead: '4 . 4 2 . 4 . 5 | 4 - 2 . 0 . . . | 3 . 3 1 . 3 . 4 | 3 - 1 . -1 . . . | 7 . 7 5 . 4 . 2 | 4 - 5 . 7 . . . | 8 . 7 5 . 3 . 1 | 1 - 3 . 4 - . .',
    instr: { bass: 'bassSyn', comp: 'pluck', lead: 'flute', perc: 'agogo', hat: 'shaker' }, oct: { lead: 1 },
    vol: { hat: 0.6, snare: 0.5 },
  },
  bali: {
    bpm: 72, root: 62, scale: PELOG, chords: [[0, 2, 3], [1, 3, 5], [0, 3, 5], [2, 4, 5]],
    bass: 'r.......r...f...', comp: '0.2.1.2.0.2.1.3.',
    drums: { k: 'x.........x.....', s: '................', h: '..o...o...o...o.', p: 'x.......x.......' },
    lead: '5 . 4 3 . 4 5 . | 7 . 5 . 4 - . . | 3 4 5 . 3 . 2 . | 0 - . 2 3 - . .',
    instr: { bass: 'sub', comp: 'gamelan', lead: 'gamelan', perc: 'bell' }, oct: { comp: 1, lead: 1 }, pad: true,
    vol: { pad: 0.7 },
  },
  argentina: {
    bpm: 122, root: 57, scale: HMIN, chords: [T(0), T(0), T(3), T(4), T(0), T(5), T(3), T(4)],
    bass: 'r...r...r...r.fo', comp: 'X...x...x...x.xx',
    drums: { k: 'x...x...x...x...', s: '....x.......x..x', h: '..x...x...x...x.', p: '......x.......x.' },
    lead: '4 . . 4 3 2 4 . | 0 - . . . 2 1 0 | 3 . . 3 5 4 3 . | 6 - 4 . 1 - . . | 7 . . 7 6 5 4 . | 5 - 7 . 9 8 7 5 | 5 . 3 . 7 . 5 . | 4 6 8 11 8 - . .',
    instr: { bass: 'bassSyn', comp: 'accordion', lead: 'accordion', perc: 'clap' }, oct: { lead: 1 },
    vol: { comp: 0.55 },
  },
  hawaii: {
    bpm: 104, root: 60, scale: MAJ, chords: [T(0), T(5), T(3), T(4)],
    bass: 'r.....f.r.....f.', comp: 'x.xxx.xxx.xxx.xx',
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x...x...x...x...', p: '..x...x...x...x.' },
    lead: '4 . 2 4 . 7 . 4 | 5 - 4 2 . 0 . . | 3 . 5 7 . 5 . 3 | 4 - 2 1 . 4 . . | 9 . 7 9 . 7 4 . | 7 - 5 4 . 2 . . | 3 5 7 10 . 7 5 . | 4 - 6 - 8 - . .',
    instr: { bass: 'sub', comp: 'uke', lead: 'marimba', perc: 'shaker' }, oct: { comp: 1, lead: 1 }, swing: 0.3,
    vol: { comp: 0.7 },
  },
  thailand: {
    bpm: 88, root: 58, scale: PMAJ, chords: [[0, 2, 4], [3, 5, 7], [1, 3, 5], [2, 4, 6]],
    bass: 'r.....r...f.....', comp: '0..1..2.1..2..3.',
    drums: { k: 'x.......x.x.....', s: '....o.......o...', h: 'x.x.x.x.x.x.x.x.', p: '......x.......x.' },
    lead: '5 . 4 5 . 7 . . | 8 - 7 5 . 4 . . | 3 . 4 5 . 3 . 2 | 3 - - . 5 6 . .',
    instr: { bass: 'sub', comp: 'marimba', lead: 'bell', perc: 'bell' }, oct: { comp: 1, lead: 1 }, pad: true, swing: 0.15,
    vol: { hat: 0.45, lead: 0.7 },
  },
  mexico: {
    bpm: 126, root: 55, scale: MAJ, chords: [T(0), T(0), T(4), T(4), T(4), T(4), T(0), T(0)],
    bass: 'r...f...r...f...', comp: '..x.x...x.x.x...',
    drums: { k: 'x.......x.......', s: '....x.x.....x.x.', h: 'x.x.x.x.x.x.x.x.', p: 'x..x..x...x.x...' },
    lead: '2 . 2 4 . 2 4 7 | 7 - 4 . 2 - . . | 1 . 1 3 . 1 3 6 | 6 - 4 . 1 - . . | 8 . 8 6 . 4 6 8 | 10 - 8 . 6 - . . | 9 7 4 7 9 . 7 . | 7 - 4 . 7 - . .',
    instr: { bass: 'tuba', comp: 'pluck', lead: 'brass', perc: 'clave', hat: 'shaker' }, oct: { comp: 1, lead: 1 },
    vol: { hat: 0.5 },
  },
  australia: {
    bpm: 148, root: 52, scale: MIN, chords: [T(0), T(0), T(5), T(6), T(0), T(0), T(3), T(4)],
    bass: 'r.r.r.r.r.r.r.fo', comp: 'x.x.X..x.x.xX...',
    drums: { k: 'x.....x.x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: '............x.xx' },
    lead: '7 7 . 7 9 7 6 4 | 7 - . . 4 6 7 . | 5 5 . 5 7 5 4 2 | 6 - 8 - 6 4 . . | 7 7 . 7 9 7 6 4 | 11 - 9 . 7 - . . | 10 9 7 5 7 5 3 . | 6 - 8 - 11 - . .',
    instr: { bass: 'bassSyn', comp: 'koto', lead: 'lead', perc: 'tom' }, oct: { comp: 1, lead: 1 },
    vol: { comp: 0.7 },
  },
  greece: {
    bpm: 120, root: 57, scale: HIJAZ, chords: [T(0), T(0), T(1), T(0), T(3), T(0), T(6), T(0)],
    bass: 'r...f...r...f.r.', comp: '..x...x...x...xx',
    drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', p: 'x.x.x.x.x.x.x.x.' },
    lead: '0 1 2 1 0 . 2 . | 4 3 2 3 4 - . . | 5 4 3 2 1 . 3 . | 2 1 0 1 2 - . . | 7 8 9 8 7 . 5 . | 4 5 6 5 4 - . . | 6 5 4 3 2 3 1 2 | 0 - 0 . 7 - . .',
    instr: { bass: 'tuba', comp: 'pluck', lead: 'koto', perc: 'tamb' }, oct: { comp: 1, lead: 1 }, vol: { perc: 0.5 },
  },
  ibiza: {
    bpm: 124, root: 53, scale: MIN, chords: [T7(0), T7(5), T7(2), T7(6)],
    bass: '..r...r...r...ro', comp: '0123012301230123',
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..X...X...X...X.', p: '....x.......x..x' },
    lead: '7 - - . 6 - 4 . | 9 - - . 7 - 5 . | 8 - - . 6 - 4 . | 6 - 8 - 10 - . .',
    instr: { bass: 'bassSyn', comp: 'pluck', lead: 'lead', perc: 'clap' }, oct: { comp: 1, lead: 1 }, pad: true,
    vol: { comp: 0.55, pad: 0.8 },
  },
  maldives: {
    bpm: 106, root: 56, scale: MAJ, chords: [T7(3), T7(0), T7(5), T7(4)],
    bass: 'r.....r..r....f.', comp: 'x..x..x...x..x..',
    drums: { k: 'x...x...x...x...', s: '....o.......o...', h: '..x...x...x...x.', p: '..x..x....x..x..' },
    lead: '9 . 7 . 5 . 7 - | . . 4 . 5 7 . . | 9 . 7 . 5 . 4 - | . 2 . 4 . 5 . . ',
    instr: { bass: 'sub', comp: 'marimba', lead: 'flute', perc: 'rim', hat: 'shaker' }, oct: { comp: 1, lead: 1 }, pad: true,
    vol: { hat: 0.5, lead: 0.7 },
  },
  portugal: {
    bpm: 96, root: 57, scale: HMIN, chords: [T(0), T(3), T(4), T(0), T(5), T(3), T(4), T(4)],
    bass: 'r.....f.r.....f.', comp: '0.1.2.1.3.2.1.2.',
    drums: { k: 'x.........x.....', s: '....o.......o...', h: '..x...x...x...x.', p: '......x.......x.' },
    lead: '4 - 2 . 0 - . . | 5 - 3 . 5 7 . . | 6 - 4 . 1 - . . | 2 1 0 . 0 - . . | 7 - 5 . 7 9 . . | 10 - 8 . 5 - . . | 8 6 4 6 8 - . . | 6 - 4 . 6 - . .',
    instr: { bass: 'sub', comp: 'pluck', lead: 'accordion', perc: 'rim', hat: 'shaker' }, oct: { comp: 1, lead: 1 },
    swing: 0.1, vol: { lead: 0.6, hat: 0.4 },
  },
  southafrica: {
    bpm: 112, root: 55, scale: MAJ, chords: [T(0), T(3), T(4), T(3)],
    bass: 'r..r..f.r..o..f.', comp: 'x.0.x.2.x.1.x.2.',
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', p: '..x..x....x..x.x' },
    lead: '4 . 4 2 4 . 7 . | 5 . 5 3 5 . 7 . | 6 . 6 4 6 . 8 . | 7 5 3 . 5 - . . | 9 . 7 . 4 . 7 . | 10 . 7 . 5 . 7 . | 8 6 4 6 8 . 11 . | 10 - 7 . 5 - . .',
    instr: { bass: 'bassSyn', comp: 'marimba', lead: 'marimba', perc: 'clave', hat: 'shaker' }, oct: { comp: 1, lead: 1 },
    pad: true, vol: { hat: 0.5, pad: 0.5 },
  },
  japan: {
    bpm: 96, root: 57, scale: INSEN, chords: [[0, 2, 3], [1, 3, 5], [0, 3, 4], [2, 3, 5]],
    bass: 'r.......r.....f.', comp: '0..2..1.3..2..1.',
    drums: { k: 'x.....x...x.....', s: '....o.......o...', h: 'x.x.x.x.x.x.x.x.', p: 'x.......x.....x.' },
    lead: '5 . 4 3 . 2 3 . | 5 - 7 . 8 - . . | 7 . 5 4 . 3 2 . | 0 - 2 . 3 - . . | 5 . 7 8 . 7 5 . | 9 - 8 . 5 - . . | 4 3 2 . 3 4 5 . | 5 - - . . . . .',
    instr: { bass: 'sub', comp: 'koto', lead: 'koto', perc: 'tom' }, oct: { comp: 1, lead: 1 }, vol: { hat: 0.35, lead: 0.9 },
  },
  iceland: {
    bpm: 80, root: 54, scale: PMIN, chords: [[0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8]],
    bass: 'r...............', comp: '....0.....2.....',
    drums: { k: 'x.........x.....', s: '........o.......', h: '..o...o...o...oo', p: '....x.......x...' },
    lead: '9 . . 7 . . 5 . | . . 8 . . . . . | 7 . . 5 . . 4 . | . . 6 . 5 . . .',
    instr: { bass: 'sub', comp: 'bell', lead: 'bell', perc: 'bell' }, oct: { comp: 1, lead: 1 }, pad: true,
    vol: { pad: 1.5, lead: 0.6, hat: 0.4 },
  },
};

// ---------- чистые функции (тестируются без AudioContext) ----------
export function midiToFreq(m: number): number { return 440 * Math.pow(2, (m - 69) / 12); }

/** Частота ступени лада (ступень может быть отрицательной или больше длины лада). */
export function degreeToFreq(root: number, scale: number[], degree: number, octave = 0, transpose = 0): number {
  const n = scale.length;
  const o = Math.floor(degree / n);
  const i = ((degree % n) + n) % n;
  return midiToFreq(root + transpose + 12 * (o + octave) + scale[i]);
}

export interface LeadTok { deg: number | null; hold: boolean; prob: number; }

/** Разбор строки мелодии в токены по восьмым. */
export function parseLead(s: string): LeadTok[] {
  return s.split(/[\s|]+/).filter((t) => t.length > 0).map((t): LeadTok => {
    if (t === '.') return { deg: null, hold: false, prob: 1 };
    if (t === '-') return { deg: null, hold: true, prob: 1 };
    const opt = t.endsWith('?');
    return { deg: parseInt(opt ? t.slice(0, -1) : t, 10), hold: false, prob: opt ? 0.5 : 1 };
  });
}

// ---------- движок ----------
const LOOKAHEAD = 0.12;
const TICK_MS = 25;
const MAX_VOICES = 14;
const MASTER = 0.42;

export class MusicEngine {
  private ctx: AudioContext | null = null;
  private bus: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private out: GainNode | null = null;      // гейн текущей темы
  private def: ThemeDef | null = null;
  private lead: LeadTok[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private intensity = 0;
  private phase = 0;
  private voices = 0;
  private seed = 1;
  private _current: ThemeId | null = null;

  get current(): ThemeId | null { return this._current; }

  init(ctx: AudioContext, dest: AudioNode): void {
    if (this.ctx) return;
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    comp.connect(dest);
    this.bus = comp;
    const len = Math.floor(ctx.sampleRate * 1);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  play(theme: ThemeId, fade = 0.6): void {
    if (!this.ctx || !this.bus) { this._current = theme; return; }  // запомним, но звука без контекста нет
    if (this._current === theme && this.out) return;
    const ctx = this.ctx;
    this.fadeOut(fade);
    this._current = theme;
    this.def = THEMES[theme];
    this.lead = parseLead(this.def.lead);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(MASTER, ctx.currentTime + Math.max(0.05, fade * 0.5));
    g.connect(this.bus);
    this.out = g;
    this.step = 0;
    this.seed = 1 + THEME_IDS.indexOf(theme) * 7919;
    this.nextTime = ctx.currentTime + 0.08;
    if (this.timer === null) this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(fade = 0.5): void {
    this.fadeOut(fade);
    this._current = null; this.def = null;
    if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
  }

  setIntensity(v: number): void { this.intensity = Math.min(1, Math.max(0, v)); }
  setPhase(n: number): void { this.phase = Math.min(2, Math.max(0, Math.round(n))); }

  private fadeOut(fade: number) {
    const g = this.out, ctx = this.ctx;
    this.out = null;
    if (!g || !ctx) return;
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0.0001, t + Math.max(0.03, fade));
    setTimeout(() => { try { g.disconnect(); } catch { /* уже отключён */ } }, (fade + 1.5) * 1000);
  }

  private rnd(): number {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private tick() {
    const ctx = this.ctx, def = this.def;
    if (!ctx || !def || !this.out) return;
    if (ctx.state !== 'running') { this.nextTime = ctx.currentTime + 0.08; return; }
    // вкладка была в фоне — не догоняем пропущенное
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    const ph = def.phased ? this.phase : 0;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      const bpm = def.bpm * (1 + 0.14 * this.intensity) * (1 + 0.07 * ph);
      const sd = 60 / bpm / 4;
      const sw = this.step % 2 === 1 ? (def.swing ?? 0) * sd : 0;
      this.schedule(def, this.step, this.nextTime + sw, sd, ph);
      this.nextTime += sd;
      this.step++;
    }
  }

  private on(def: ThemeDef, layer: LayerId, ph: number): boolean { return (def.gate?.[layer] ?? 0) <= ph; }

  private schedule(def: ThemeDef, step: number, t: number, sd: number, ph: number) {
    const bar = Math.floor(step / 16), s = step % 16;
    const v = (l: LayerId) => def.vol?.[l] ?? 1;
    const tr = ph === 2 ? 3 : ph === 1 ? 1 : 0;     // фазы босса поднимают тональность
    const chord = def.chords[bar % def.chords.length];
    const quiet = def.introBars !== undefined && bar >= def.introBars;
    const q = quiet ? 0.35 : 1;
    const ob = def.oct?.bass ?? -1, oc = def.oct?.comp ?? 0, ol = def.oct?.lead ?? 1;
    const f = (deg: number, oct: number) => degreeToFreq(def.root, def.scale, deg, oct, tr);

    // пэд — раз в такт
    if (def.pad && s === 0 && this.on(def, 'pad', ph)) this.pad(t, chord.slice(0, 3).map((d) => f(d, 0)), sd * 16, 0.05 * v('pad') * q);

    // бас
    const bc = def.bass[step % def.bass.length];
    if (bc !== '.' && this.on(def, 'bass', ph)) {
      const deg = bc === 't' ? chord[1] : bc === 'f' ? chord[2] : chord[0];
      this.tone(def.instr.bass, t, f(deg, bc === 'o' ? ob + 1 : ob), sd * 1.8, 0.3 * v('bass') * q);
    }
    if (quiet) return;

    // аккомпанемент
    const cc = def.comp[step % def.comp.length];
    if (cc !== '.' && this.on(def, 'comp', ph) && this.voices < MAX_VOICES) {
      const vel = (cc === 'X' ? 0.17 : 0.12) * v('comp');
      if (cc === 'x' || cc === 'X') chord.slice(0, 3).forEach((d, i) => this.tone(def.instr.comp, t + i * 0.012, f(d, oc), sd * 1.6, vel));
      else this.tone(def.instr.comp, t, f(chord[parseInt(cc, 10) % chord.length], oc), sd * 2, vel * 1.25);
    }

    // мелодия (восьмыми)
    if (s % 2 === 0 && this.on(def, 'lead', ph) && this.lead.length) {
      const i = (step / 2) % this.lead.length;
      const tok = this.lead[i];
      if (tok.deg !== null && (tok.prob >= 1 || this.rnd() < tok.prob)) {
        let n = 1;
        while (n < 8 && this.lead[(i + n) % this.lead.length].hold) n++;
        // лёгкая вариативность: изредка нота уходит на октаву вверх
        const up = bar % 8 >= 4 && this.rnd() < 0.06 ? 1 : 0;
        this.tone(def.instr.lead, t, f(tok.deg, ol + up), sd * 2 * n * 0.92, 0.17 * v('lead'));
      }
    }

    // ударные
    const dr = def.drums;
    const hit = (p: string): number => { const c = p[step % p.length]; return c === 'X' ? 1 : c === 'x' ? 0.75 : c === 'o' ? 0.4 : 0; };
    let h = hit(dr.k); if (h && this.on(def, 'kick', ph)) this.kick(t, 0.55 * h * v('kick'));
    h = hit(dr.s); if (h && this.on(def, 'snare', ph)) this.snare(t, 0.3 * h * v('snare'));
    h = hit(dr.h);
    if (this.on(def, 'hat', ph)) {
      if (h) this.hat(t, 0.13 * h * v('hat'), def.instr.hat === 'shaker');
      else if (this.intensity > 0.45 && s % 2 === 1) this.hat(t, 0.07 * this.intensity * v('hat'), false); // напряжённый счёт
    }
    h = hit(dr.p); if (h && this.on(def, 'perc', ph)) this.perc(def.instr.perc, t, 0.2 * h * v('perc'), dr.p[step % dr.p.length] === 'X');
    if (this.intensity > 0.8 && s % 4 === 2) this.perc('clap', t, 0.08, false);
    // сбивка в конце каждого четвёртого такта
    if (bar % 4 === 3 && s >= 12) {
      if (def.roll) { this.snare(t, 0.2, true); this.snare(t + sd / 2, 0.14, true); }
      else if (this.rnd() < 0.4 && this.on(def, 'snare', ph)) this.snare(t, 0.16);
    }
  }

  // ---------- голоса ----------
  private tone(id: InstrId, t: number, freq: number, dur: number, vel: number) {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || freq < 20 || freq > 6000) return;
    const d = INSTR[id];
    const g = ctx.createGain();
    let last: AudioNode = g;
    let lp: BiquadFilterNode | null = null;
    if (d.lp) {
      lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.8;
      const base = Math.min(11000, freq * d.lp);
      lp.frequency.setValueAtTime(Math.min(13000, base * (1 + (d.lpEnv ?? 0))), t);
      lp.frequency.setTargetAtTime(base, t, d.d * 0.6);
      g.connect(lp); last = lp;
    }
    last.connect(out);
    const sus = d.s ?? 0, rel = d.r ?? 0.05;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + d.a);
    let end: number;
    if (sus > 0) {
      g.gain.setTargetAtTime(vel * sus, t + d.a, d.d);
      g.gain.setTargetAtTime(0.0001, t + dur, rel);
      end = t + dur + rel * 6;
    } else {
      g.gain.setTargetAtTime(0.0001, t + d.a, d.d);
      end = t + d.a + d.d * 6;
    }
    const det = d.det ? (this.rnd() - 0.5) * 2 * d.det : 0;
    let first = true;
    for (const [type, ratio, lvl] of d.w) {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = freq * ratio; o.detune.value = det;
      const og = ctx.createGain(); og.gain.value = lvl;
      o.connect(og); og.connect(g);
      if (d.vib && first && sus > 0) {
        // вибрато только на долгих нотах
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(d.vib, t + 0.25);
        l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(end);
        l.onended = () => { l.disconnect(); lg.disconnect(); };
      }
      o.start(t); o.stop(end);
      if (first) {
        this.voices++;
        o.onended = () => { this.voices--; o.disconnect(); og.disconnect(); g.disconnect(); lp?.disconnect(); };
        first = false;
      } else o.onended = () => { o.disconnect(); og.disconnect(); };
    }
  }

  /** Пэд: по две расстроенные пилы на ноту через общий низкочастотный фильтр. */
  private pad(t: number, freqs: number[], dur: number, vel: number) {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || this.voices >= MAX_VOICES) return;
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900 + 500 * this.intensity; lp.Q.value = 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + dur * 0.3);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.85, dur * 0.12);
    g.connect(lp); lp.connect(out);
    const end = t + dur * 1.5;
    let first = true;
    for (const fr of freqs) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det;
        o.connect(g); o.start(t); o.stop(end);
        if (first) {
          this.voices++;
          o.onended = () => { this.voices--; o.disconnect(); g.disconnect(); lp.disconnect(); };
          first = false;
        } else o.onended = () => o.disconnect();
      }
    }
  }

  private noiseHit(t: number, vel: number, type: BiquadFilterType, freq: number, decay: number, q = 0.8) {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = freq; fl.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(fl); fl.connect(g); g.connect(out);
    src.start(t, this.rnd() * 0.5, decay + 0.02);
    src.onended = () => { src.disconnect(); fl.disconnect(); g.disconnect(); };
  }

  private blip(t: number, type: OscillatorType, f0: number, f1: number, decay: number, vel: number) {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.6);
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + decay + 0.02);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  private kick(t: number, vel: number) { this.blip(t, 'sine', 150, 45, 0.22, vel); }

  private snare(t: number, vel: number, soft = false) {
    this.noiseHit(t, vel, 'bandpass', soft ? 2600 : 1900, soft ? 0.07 : 0.14, 0.7);
    if (!soft) this.blip(t, 'triangle', 210, 150, 0.08, vel * 0.5);
  }

  private hat(t: number, vel: number, shaker: boolean) {
    if (shaker) this.noiseHit(t, vel, 'bandpass', 5200, 0.06, 1.2);
    else this.noiseHit(t, vel, 'highpass', 7500, 0.04);
  }

  private perc(id: PercId, t: number, vel: number, accent: boolean) {
    switch (id) {
      case 'shaker': this.noiseHit(t, vel * 0.7, 'bandpass', 5200, 0.07, 1.2); break;
      case 'agogo': this.blip(t, 'square', accent ? 1175 : 880, accent ? 1175 : 880, 0.09, vel * 0.35); break;
      case 'clave': this.blip(t, 'sine', 2300, 2300, 0.045, vel * 0.8); break;
      case 'rim': this.blip(t, 'triangle', 1700, 1500, 0.03, vel * 0.7); break;
      case 'bell': this.blip(t, 'sine', accent ? 2637 : 2093, accent ? 2637 : 2093, 0.4, vel * 0.3); break;
      case 'tamb': this.noiseHit(t, vel * 0.6, 'highpass', 6000, 0.09); break;
      case 'tom': this.blip(t, 'sine', accent ? 220 : 165, accent ? 130 : 95, 0.2, vel * 1.1); break;
      case 'clap': this.noiseHit(t, vel, 'bandpass', 1300, 0.11, 1.1); break;
    }
  }
}

export const music = new MusicEngine();
