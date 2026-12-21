import type { Outfit } from './types';

export type SlotId = 'top' | 'bottom' | 'shoes' | 'hat' | 'glasses' | 'bracelet' | 'tape' | 'ball' | 'trail';
export interface ItemDef { id: string; slot: SlotId; value: string; price: number; story?: boolean; }

const I = (slot: SlotId, value: string, price: number, story = false): ItemDef => ({ id: `${slot}:${value}`, slot, value, price, story });

/** Каталог гардероба. price 0 — выдаётся сразу; story — награда кампании (не продаётся). */
export const ITEMS: ItemDef[] = [
  I('top', 'sportTop', 0), I('top', 'bikiniTop', 0), I('top', 'tankTop', 120), I('top', 'crossTop', 180), I('top', 'onePiece', 220), I('top', 'rashguard', 260),
  I('bottom', 'shorts', 0), I('bottom', 'bikiniBottom', 0), I('bottom', 'boyShorts', 120), I('bottom', 'skirt', 200),
  I('shoes', 'barefoot', 0), I('shoes', 'sneakers', 240), I('shoes', 'socks', 0, true),
  I('hat', 'none', 0), I('hat', 'cap', 150), I('hat', 'visor', 0, true), I('hat', 'bandana', 0, true), I('hat', 'panama', 260), I('hat', 'headband', 0, true), I('hat', 'flower', 180), I('hat', 'crown', 0, true),
  I('glasses', 'none', 0), I('glasses', 'sport', 0, true), I('glasses', 'aviator', 220), I('glasses', 'round', 200), I('glasses', 'star', 400),
  I('bracelet', 'none', 0), I('bracelet', 'band', 90), I('bracelet', 'beads', 0, true), I('bracelet', 'watch', 300),
  I('tape', 'none', 0), I('tape', 'shoulder', 80), I('tape', 'knee', 80), I('tape', 'both', 140),
  I('ball', 'classic', 0), I('ball', 'sunset', 150), I('ball', 'watermelon', 200), I('ball', 'neon', 300), I('ball', 'globe', 350), I('ball', 'penguin', 500), I('ball', 'golden', 0, true),
  I('trail', 'sand', 0), I('trail', 'sparks', 250), I('trail', 'flowers', 250), I('trail', 'stars', 400), I('trail', 'ice', 0, true),
];
export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemsOf = (slot: SlotId) => ITEMS.filter((i) => i.slot === slot);

/** Наборы-сеты: дают только визуальный бонус (светящийся след). */
export const SETS: { name: string; match: Partial<Outfit> }[] = [
  { name: 'Сёрф', match: { top: 'rashguard', bottom: 'boyShorts', glasses: 'sport' } },
  { name: 'Тропики', match: { top: 'crossTop', bottom: 'skirt', hat: 'flower' } },
  { name: 'Турнир', match: { top: 'sportTop', bottom: 'shorts', hat: 'visor', tape: 'both' } },
  { name: 'Диско', match: { top: 'tankTop', glasses: 'star', shoes: 'sneakers' } },
  { name: 'Чемпионка', match: { top: 'onePiece', hat: 'crown' } },
];
export function completeSet(o: Outfit): string | null {
  for (const s of SETS) if (Object.entries(s.match).every(([k, v]) => (o as any)[k] === v)) return s.name;
  return null;
}
export const isSetComplete = (o: Outfit) => completeSet(o) !== null;

/** Цены суперударов и празднований в магазине (0 — только за сюжет/звёзды). */
export const SUPER_PRICES: Record<string, number> = { fire: 0, tsunami: 600, zigzag: 0, double: 0, comet: 0, lightning: 0 };
export const SUPER_STORY = ['zigzag', 'double', 'comet', 'lightning'];
export const CELEBRATION_PRICES: Record<string, number> = { fist: 0, dance: 0, wink: 0, highfive: 100, wave: 100, shimmy: 180, flex: 180, heart: 220, spin: 260, moonwalk: 400 };
