import type { Look, Outfit } from './types';

export const SKIN_TONES = [0xffe0c8, 0xf9d0b0, 0xf0bc94, 0xe3a67c, 0xd29468, 0xbf7f52, 0xa86a40, 0x8d5632, 0x744426, 0x5a331c, 0x45260f, 0xf5c9a8];
export const HAIR_COLORS = [0x1c1410, 0x3a2416, 0x5b3820, 0x8a5a2c, 0xb9813a, 0xe0b354, 0xf4dc8c, 0xc24a26, 0x8e1f2a, 0xf06292, 0xb565e0, 0x4f7df0, 0x35c2c0, 0x6ad06a, 0xf2f2f2, 0x9aa0a8];
export const EYE_COLORS = [0x4a2c14, 0x7a4a1e, 0x2f7d4f, 0x4f9a2f, 0x2a78c8, 0x5fb8e8, 0x6b6f7a, 0x8a4fd0, 0xc88a1e];
export const CLOTH_COLORS = [0xff4d6d, 0xff7a1a, 0xffc21a, 0xf4f000, 0x62d84e, 0x18c29c, 0x1ab6f0, 0x2f6ff0, 0x7a4ff0, 0xd04fe0, 0xff6fb5, 0xffffff, 0xcfd6e0, 0x30343c, 0x101216, 0x8a5a2c, 0xc8102e, 0x0b3d91];

export const DEFAULT_OUTFIT: Outfit = {
  top: 'sportTop', topColor: 0xff4d6d, bottom: 'shorts', bottomColor: 0x2f6ff0, shoes: 'barefoot', shoesColor: 0xffffff,
  hat: 'none', hatColor: 0xffffff, glasses: 'none', glassesColor: 0xffffff, bracelet: 'none', braceletColor: 0xffc21a,
  tape: 'none', tapeColor: 0x1ab6f0,
};

export const DEFAULT_LOOK: Look = {
  skin: 0xe3a67c, height: 1, build: 'athletic', shoulders: 0, hips: 0, legs: 0, face: 0, eyes: 0, eyeColor: 0x2f7d4f,
  brows: 0, makeup: 1, freckles: true, hair: 'ponytail', hairColor: 0x8a5a2c, hairColor2: 0xe0b354,
  outfit: { ...DEFAULT_OUTFIT },
};

export function cloneLook(l: Look): Look { return { ...l, outfit: { ...l.outfit } }; }

export function mkLook(p: Omit<Partial<Look>, 'outfit'> & { outfit?: Partial<Outfit> }): Look {
  return { ...DEFAULT_LOOK, ...p, outfit: { ...DEFAULT_OUTFIT, ...(p.outfit ?? {}) } };
}
