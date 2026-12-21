import type { LevelDef, LocationVisual } from './types';

const V = (v: Partial<LocationVisual> & Pick<LocationVisual, 'time' | 'sky' | 'sea' | 'sand' | 'props'>): LocationVisual => ({
  sandDark: 0xd9b56a, line: 0x2f6ff0, ambient: 0xffffff, weather: 'none', ...v,
});

/** 15 уровней кампании «Восстание». */
export const LEVELS: LevelDef[] = [
  { n: 1, id: 'brazil', opp: 'luana', country: 'Бразилия', place: 'Копакабана', feature: 'Обучение. В кустах кто-то крякает…', map: { x: 0.33, y: 0.66 }, music: 'brazil',
    visual: V({ time: 'day', sky: [0x2f9cf0, 0xbfe8ff], sea: 0x18b6d8, sand: 0xf4dc9a, sandDark: 0xe0bd6c, props: ['sugarloaf', 'palms', 'umbrellas', 'flags'] }),
    env: {}, length: 'short', penguins: 0.5, challenge: { id: 'perfect5', text: 'Сделай 5 Perfect-касаний' }, coins: 80 },
  { n: 2, id: 'bali', opp: 'putu', country: 'Индонезия', place: 'Бали', feature: 'Волны иногда заливают ближний край площадки', map: { x: 0.8, y: 0.62 }, music: 'bali',
    visual: V({ time: 'day', sky: [0x48b8e8, 0xd8f4e8], sea: 0x28c8b0, sand: 0xf0e0b0, sandDark: 0xd8c088, props: ['volcano', 'palms', 'huts', 'boats'], weather: 'waves', line: 0xff7a1a }),
    env: { waves: true }, length: 'short', penguins: 0.5, challenge: { id: 'noSetLost_ace1', text: 'Подай хотя бы 1 эйс' }, coins: 100 },
  { n: 3, id: 'argentina', opp: 'catalina', country: 'Аргентина', place: 'Мар-дель-Плата', feature: 'Соперница-техничка: скидки и обманки', map: { x: 0.31, y: 0.82 }, music: 'argentina',
    visual: V({ time: 'sunset', sky: [0x6a4a9a, 0xffb070], sea: 0x4a7ac8, sand: 0xe8c890, sandDark: 0xc8a060, props: ['skyline', 'umbrellas', 'flags'], line: 0xffffff, ambient: 0xffe8d0 }),
    env: {}, length: 'short', penguins: 0.6, challenge: { id: 'block1', text: 'Поставь хотя бы 1 блок' }, coins: 120 },
  { n: 4, id: 'hawaii', opp: 'leilani', country: 'Гавайи', place: 'Северный берег', feature: 'Ветер с моря сносит мяч', map: { x: 0.08, y: 0.5 }, music: 'hawaii',
    visual: V({ time: 'day', sky: [0x1e90e0, 0xa8e0ff], sea: 0x10a0d0, sand: 0xf8e8b8, sandDark: 0xe0c890, props: ['volcano', 'palms', 'surf'], weather: 'wind' }),
    env: { wind: { x: 0.3, y: 1.5, gust: 0.5 } }, length: 'short', penguins: 0.6, challenge: { id: 'combo4', text: 'Собери комбо x4' }, coins: 140 },
  { n: 5, id: 'thailand', opp: 'malai', country: 'Таиланд', place: 'Пхукет', feature: 'Вечер, фонарики, половина площадки в тени', map: { x: 0.76, y: 0.52 }, music: 'thailand',
    visual: V({ time: 'evening', sky: [0x2a2060, 0xe07850], sea: 0x304a90, sand: 0xe0c898, sandDark: 0xb89868, props: ['mountains', 'lanterns', 'palms', 'boats'], ambient: 0xd0b8e0, shade: true, line: 0xffc21a }),
    env: {}, length: 'short', penguins: 0.7, challenge: { id: 'counter1', text: 'Отбей суперудар соперницы (контр-супер)' }, coins: 160 },
  { n: 6, id: 'mexico', opp: 'ximena', country: 'Мексика', place: 'Тулум', feature: 'Жара: выносливость тратится быстрее', map: { x: 0.2, y: 0.5 }, music: 'mexico',
    visual: V({ time: 'day', sky: [0xf0a030, 0xffe8a0], sea: 0x20c0c0, sand: 0xfbe6a8, sandDark: 0xe8c070, props: ['cactus', 'palms', 'umbrellas'], weather: 'heat', line: 0xc8102e, ambient: 0xfff0d8 }),
    env: { staminaMult: 1.8 }, length: 'short', penguins: 0.7, challenge: { id: 'super1', text: 'Забей суперударом' }, coins: 180 },
  { n: 7, id: 'australia', opp: 'madison', country: 'Австралия', place: 'Бонди-Бич', feature: 'БОСС. Мощная атака под гипнозом пингвинов. Полный матч', map: { x: 0.86, y: 0.8 }, music: 'australia',
    visual: V({ time: 'day', sky: [0x1a78d8, 0x98d8ff], sea: 0x1088c8, sand: 0xf4e0a8, sandDark: 0xd8b870, props: ['skyline', 'surf', 'umbrellas', 'fences', 'airship'] }),
    env: {}, length: 'full', boss: true, penguins: 1, challenge: { id: 'finisher1', text: 'Заверши сет добивающим приёмом' }, coins: 350 },
  { n: 8, id: 'greece', opp: 'eleni', country: 'Греция', place: 'Санторини', feature: 'Белый песок слепит: в зените мяч плохо виден', map: { x: 0.545, y: 0.4 }, music: 'greece',
    visual: V({ time: 'day', sky: [0x2080e8, 0xc8ecff], sea: 0x2060c8, sand: 0xfdfaf0, sandDark: 0xe8e0c8, props: ['whitehouses', 'boats', 'umbrellas'], glare: true, line: 0x2f6ff0 }),
    env: {}, length: 'short', penguins: 0.8, challenge: { id: 'perfect8', text: 'Сделай 8 Perfect-касаний' }, coins: 220 },
  { n: 9, id: 'ibiza', opp: 'carmen', country: 'Испания', place: 'Ибица', feature: 'Ночной неон и светящийся мяч', map: { x: 0.475, y: 0.4 }, music: 'ibiza',
    visual: V({ time: 'night', sky: [0x0a0828, 0x3a1860], sea: 0x181850, sand: 0x8a7ab8, sandDark: 0x5a4a88, props: ['neon', 'palms'], ambient: 0xb8a8ff, glowBall: true, line: 0x3df0ff }),
    env: {}, length: 'short', penguins: 0.8, challenge: { id: 'zone1', text: 'Войди «в зону» (3 Perfect подряд)' }, coins: 240 },
  { n: 10, id: 'maldives', opp: 'aisha', country: 'Мальдивы', place: 'Отмель Нур', feature: 'Площадка на отмели: брызги и вязкие края', map: { x: 0.675, y: 0.6 }, music: 'maldives',
    visual: V({ time: 'day', sky: [0x30a8f0, 0xd0f4ff], sea: 0x30d8d0, sand: 0xfff4d0, sandDark: 0xf0d8a0, props: ['shoal', 'boats', 'palms'], weather: 'spray', line: 0xff6fb5 }),
    env: { spray: true, waves: true }, length: 'short', penguins: 0.9, challenge: { id: 'ace2', text: 'Подай 2 эйса' }, coins: 260 },
  { n: 11, id: 'portugal', opp: 'ines', country: 'Португалия', place: 'Алгарве', feature: 'Скалы и сильный боковой ветер', map: { x: 0.455, y: 0.415 }, music: 'portugal',
    visual: V({ time: 'sunset', sky: [0x4a5aa8, 0xffc890], sea: 0x2a6ab0, sand: 0xf0c880, sandDark: 0xd09850, props: ['cliffs', 'rocks', 'boats'], weather: 'wind', ambient: 0xffe4c8, line: 0xffffff }),
    env: { wind: { x: -0.4, y: -2.4, gust: 0.7 } }, length: 'short', penguins: 0.9, challenge: { id: 'noErrors3', text: 'Допусти не больше 3 ошибок (аут/сетка)' }, coins: 280 },
  { n: 12, id: 'southafrica', opp: 'thandiwe', country: 'ЮАР', place: 'Кейптаун', feature: 'Местные пингвины за тебя — они мешают сопернице', map: { x: 0.56, y: 0.83 }, music: 'southafrica',
    visual: V({ time: 'day', sky: [0x3890e0, 0xc0e4ff], sea: 0x2078b0, sand: 0xf4e4c0, sandDark: 0xd8c090, props: ['mountains', 'rocks', 'umbrellas', 'flags'], line: 0x18c29c }),
    env: {}, length: 'short', penguins: 1.4, penguinsHelpHero: true, challenge: { id: 'block2', text: 'Поставь 2 блока' }, coins: 300 },
  { n: 13, id: 'japan', opp: 'yuki', country: 'Япония', place: 'Окинава', feature: 'Соперница-защитница достаёт всё', map: { x: 0.87, y: 0.42 }, music: 'japan',
    visual: V({ time: 'sunset', sky: [0xe87898, 0xffe0c0], sea: 0x4898c8, sand: 0xf8e8d0, sandDark: 0xe0c8a0, props: ['torii', 'mountains', 'boats', 'lanterns'], ambient: 0xfff0e8, line: 0xc8102e }),
    env: {}, length: 'short', penguins: 1, challenge: { id: 'rally12', text: 'Выиграй розыгрыш из 12+ касаний' }, coins: 320 },
  { n: 14, id: 'iceland', opp: 'freya', country: 'Исландия', place: 'Чёрный пляж', feature: 'Северное сияние и ледяная площадка: всё скользит', map: { x: 0.43, y: 0.2 }, music: 'iceland',
    visual: V({ time: 'aurora', sky: [0x040818, 0x103050], sea: 0x183858, sand: 0x4a4e5a, sandDark: 0x2a2c36, props: ['icebergs', 'rocks', 'icecourt', 'mountains'], ambient: 0xb0d8f0, weather: 'snow', line: 0x7fe0ff, glowBall: true }),
    env: { slippery: 0.75 }, length: 'short', penguins: 1.2, challenge: { id: 'counter2', text: 'Отбей 2 суперудара' }, coins: 380 },
  { n: 15, id: 'home', opp: 'boss', country: 'Солария', place: 'Захваченная арена', feature: 'ФИНАЛ. Верховная Пингвиниха: 3 фазы, лёд, помощники, все суперудары', map: { x: 0.375, y: 0.46 }, music: 'boss',
    visual: V({ time: 'storm', sky: [0x283048, 0x6a7890], sea: 0x385878, sand: 0xe0d8c0, sandDark: 0xb8b0a0, props: ['fences', 'posters', 'icebergs', 'airship', 'icecourt'], ambient: 0xd0e0f0, weather: 'snow', line: 0xc8203a }),
    env: { slippery: 0.35 }, length: 'full', boss: true, penguins: 1.2, challenge: { id: 'counter3', text: 'Отбей 3 суперудара Пингвинихи' }, coins: 1000 },
];

export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

/** Локации для сюжетных сцен вне уровней. */
export const EXTRA_VISUALS: Record<string, LocationVisual> = {
  hq: V({ time: 'storm', sky: [0x1a2238, 0x3a4a68], sea: 0x2a4868, sand: 0xc8d8e8, sandDark: 0x98a8c0, props: ['icebergs', 'fences', 'posters'], ambient: 0xc0d0e8 }),
  airship: V({ time: 'sunset', sky: [0x3a3a78, 0xf0a070], sea: 0x4a6aa0, sand: 0xe0c898, sandDark: 0xb89868, props: ['airship', 'mountains'] }),
  homeFree: V({ time: 'day', sky: [0x2f9cf0, 0xc8ecff], sea: 0x18b6d8, sand: 0xf8e4a8, sandDark: 0xe0c070, props: ['palms', 'umbrellas', 'flags', 'boats'] }),
  menu: V({ time: 'day', sky: [0x2f9cf0, 0xc8ecff], sea: 0x18b6d8, sand: 0xf8e4a8, sandDark: 0xe0c070, props: ['palms', 'umbrellas', 'flags', 'boats', 'sugarloaf'] }),
};
export function visualOf(id: string): LocationVisual { return LEVEL_BY_ID[id]?.visual ?? EXTRA_VISUALS[id] ?? EXTRA_VISUALS.menu; }
