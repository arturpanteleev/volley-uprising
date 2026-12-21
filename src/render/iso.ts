/** Изометрическая (диметрическая) проекция мира (x,y,z в метрах) на экран 1280×720. */
export const ISO = { S: 58, ox: 640, oy: 440, kxy: -0.28, kyy: 0.52, kyx: 0.12, kz: 0.95 };
export const GAME_W = 1280, GAME_H = 720;

export function projX(x: number, y: number): number { return ISO.ox + (x + y * ISO.kxy) * ISO.S; }
export function projY(x: number, y: number, z = 0): number { return ISO.oy + (y * ISO.kyy + x * ISO.kyx) * ISO.S - z * ISO.kz * ISO.S; }
export function proj(x: number, y: number, z = 0): { x: number; y: number } { return { x: projX(x, y), y: projY(x, y, z) }; }
/** Глубина сортировки: чем ближе к зрителю точка на земле, тем больше. */
export function depthOf(x: number, y: number): number { return 1000 + (y * ISO.kyy + x * ISO.kyx) * 20; }
/** Пикселей на метр по вертикали (рост персонажей). */
export const PX_PER_M = ISO.S * ISO.kz;
