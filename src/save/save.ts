import type { Look } from '../data/types';
import type { MatchLength } from '../sim/rules';
import type { Difficulty } from '../sim/ai';
import { DEFAULT_LOOK, cloneLook } from '../data/catalog';

export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;
const KEY_SLOT = (i: number) => `volley-uprising/slot${i}`;
const KEY_SETTINGS = 'volley-uprising/settings';
const KEY_ACTIVE = 'volley-uprising/active';

export interface Settings {
  music: number; sfx: number;         // 0..1
  vibration: boolean;
  matchLength: MatchLength;           // для быстрой игры
  powerups: boolean;
  quality: 'low' | 'medium' | 'high';
  difficulty: Difficulty;
  landingMarker: 'auto' | 'on' | 'off';
  touchControls: 'auto' | 'on' | 'off';
  commentary: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  music: 0.6, sfx: 0.8, vibration: true, matchLength: 'short', powerups: true, quality: 'high', difficulty: 'normal',
  landingMarker: 'auto', touchControls: 'auto', commentary: true,
};

export interface Photo { level: number; opp: string; date: number; data: string; }

export interface SaveData {
  version: number;
  created: number; updated: number;
  name: string;
  look: Look;
  coins: number;
  /** Звёзды по уровням кампании (индекс 0 — уровень 1). */
  stars: number[];
  /** Какие условия звёзд выполнены: биты 1 — победа, 2 — без проигранного сета, 4 — челлендж. */
  starBits: number[];
  storySeen: string[];
  owned: string[];              // id предметов гардероба: 'top:tankTop', 'hat:cap', 'ball:neon' ...
  supers: string[];             // открытые суперудары
  superEquipped: string;
  celebrations: string[];       // открытые празднования
  celebrationPicks: string[];   // 3 любимых
  ballSkin: string;
  trail: string;
  album: Photo[];
  challenges: Record<string, number>;  // id испытания → лучший результат (звёзды)
  stats: { matches: number; wins: number; points: number; perfects: number; aces: number; supers: number; };
}

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; }

export function newSave(name = 'Мира'): SaveData {
  const now = Date.now();
  return {
    version: SAVE_VERSION, created: now, updated: now, name, look: cloneLook(DEFAULT_LOOK), coins: 100,
    stars: new Array(15).fill(0), starBits: new Array(15).fill(0), storySeen: [],
    owned: ['top:sportTop', 'top:bikiniTop', 'bottom:shorts', 'bottom:bikiniBottom', 'shoes:barefoot', 'hat:none', 'glasses:none', 'bracelet:none', 'tape:none', 'ball:classic', 'trail:sand'],
    supers: ['fire'], superEquipped: 'fire',
    celebrations: ['fist', 'dance', 'wink'], celebrationPicks: ['fist', 'dance', 'wink'],
    ballSkin: 'classic', trail: 'sand', album: [], challenges: {},
    stats: { matches: 0, wins: 0, points: 0, perfects: 0, aces: 0, supers: 0 },
  };
}

/** Приводит произвольный объект к валидному сейву (миграции, защита от битых данных). */
export function sanitizeSave(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SaveData>;
  if (typeof r.version !== 'number' || r.version > SAVE_VERSION) return null;
  const base = newSave();
  const arr = <T>(v: unknown, d: T[]): T[] => (Array.isArray(v) ? (v as T[]) : d);
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const fix15 = (v: unknown) => { const a = arr<number>(v, []).slice(0, 15).map((x) => num(x, 0)); while (a.length < 15) a.push(0); return a; };
  const look = r.look && typeof r.look === 'object' ? { ...base.look, ...r.look, outfit: { ...base.look.outfit, ...(r.look.outfit ?? {}) } } : base.look;
  const owned = Array.from(new Set([...base.owned, ...arr<string>(r.owned, [])]));
  const celebrations = Array.from(new Set([...base.celebrations, ...arr<string>(r.celebrations, [])]));
  let picks = arr<string>(r.celebrationPicks, base.celebrationPicks).filter((c) => celebrations.includes(c)).slice(0, 3);
  if (picks.length === 0) picks = base.celebrationPicks;
  const supers = Array.from(new Set([...base.supers, ...arr<string>(r.supers, [])]));
  return {
    version: SAVE_VERSION,
    created: num(r.created, base.created), updated: num(r.updated, base.updated),
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 16) : base.name,
    look, coins: Math.max(0, Math.floor(num(r.coins, base.coins))),
    stars: fix15(r.stars).map((s) => Math.max(0, Math.min(3, s))), starBits: fix15(r.starBits),
    storySeen: arr<string>(r.storySeen, []), owned, supers,
    superEquipped: typeof r.superEquipped === 'string' && supers.includes(r.superEquipped) ? r.superEquipped : 'fire',
    celebrations, celebrationPicks: picks,
    ballSkin: typeof r.ballSkin === 'string' ? r.ballSkin : 'classic', trail: typeof r.trail === 'string' ? r.trail : 'sand',
    album: arr<Photo>(r.album, []).filter((p) => p && typeof p.data === 'string').slice(0, 40),
    challenges: r.challenges && typeof r.challenges === 'object' ? { ...r.challenges } : {},
    stats: { ...base.stats, ...(r.stats ?? {}) },
  };
}

export class SaveManager {
  slot = 0;
  data: SaveData = newSave();
  settings: Settings = { ...DEFAULT_SETTINGS };
  private mem = new Map<string, string>();

  constructor(private storage: StorageLike | null = null) {
    this.settings = this.loadSettings();
    const a = Number(this.get(KEY_ACTIVE) ?? '0');
    this.slot = a >= 0 && a < SLOT_COUNT ? a : 0;
    const d = this.readSlot(this.slot);
    if (d) this.data = d;
  }

  private get(k: string): string | null {
    try { return this.storage ? this.storage.getItem(k) : this.mem.get(k) ?? null; } catch { return this.mem.get(k) ?? null; }
  }
  private set(k: string, v: string): boolean {
    this.mem.set(k, v);
    try { this.storage?.setItem(k, v); return true; } catch { return false; }
  }
  private del(k: string) { this.mem.delete(k); try { this.storage?.removeItem(k); } catch { /* ignore */ } }

  readSlot(i: number): SaveData | null {
    const s = this.get(KEY_SLOT(i));
    if (!s) return null;
    try { return sanitizeSave(JSON.parse(s)); } catch { return null; }
  }
  slotExists(i: number): boolean { return this.readSlot(i) !== null; }

  /** Сохраняет текущий слот. При переполнении хранилища выбрасывает самые старые фото. */
  save(): boolean {
    this.data.updated = Date.now();
    for (let tries = 0; tries < 6; tries++) {
      if (this.set(KEY_SLOT(this.slot), JSON.stringify(this.data))) return true;
      if (this.data.album.length === 0) break;
      this.data.album.shift();
    }
    return false;
  }

  selectSlot(i: number, createName?: string): SaveData {
    this.slot = i;
    this.set(KEY_ACTIVE, String(i));
    const d = this.readSlot(i);
    this.data = d ?? newSave(createName);
    if (!d) this.save();
    return this.data;
  }

  deleteSlot(i: number) { this.del(KEY_SLOT(i)); if (i === this.slot) this.data = newSave(); }

  loadSettings(): Settings {
    const s = this.get(KEY_SETTINGS);
    if (!s) return { ...DEFAULT_SETTINGS };
    try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(s) as Partial<Settings>) }; } catch { return { ...DEFAULT_SETTINGS }; }
  }
  saveSettings() { this.set(KEY_SETTINGS, JSON.stringify(this.settings)); }

  exportSlot(i = this.slot): string {
    const d = i === this.slot ? this.data : this.readSlot(i);
    return JSON.stringify({ game: 'volley-uprising', save: d });
  }

  /** Импорт сейва из текста файла в слот. Возвращает false, если файл не подходит. */
  importSlot(text: string, i = this.slot): boolean {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { return false; }
    const p = parsed as { game?: string; save?: unknown };
    if (!p || p.game !== 'volley-uprising') return false;
    const d = sanitizeSave(p.save);
    if (!d) return false;
    this.set(KEY_SLOT(i), JSON.stringify(d));
    if (i === this.slot) this.data = d;
    return true;
  }

  // ---------- игровые операции ----------
  owns(id: string): boolean { return this.data.owned.includes(id); }
  buy(id: string, price: number): boolean {
    if (this.owns(id)) return true;
    if (this.data.coins < price) return false;
    this.data.coins -= price; this.data.owned.push(id); this.save();
    return true;
  }
  grant(id: string) { if (!this.owns(id)) this.data.owned.push(id); }
  addCoins(n: number) { this.data.coins = Math.max(0, this.data.coins + Math.floor(n)); }

  /** Записывает результат уровня; возвращает число новых звёзд. */
  recordLevel(n: number, bits: number): number {
    const i = n - 1;
    const before = this.data.stars[i];
    const merged = (this.data.starBits[i] | bits) & 7;
    this.data.starBits[i] = merged;
    const stars = (merged & 1 ? 1 : 0) + (merged & 2 ? 1 : 0) + (merged & 4 ? 1 : 0);
    this.data.stars[i] = Math.max(before, merged & 1 ? stars : 0);
    return this.data.stars[i] - before;
  }
  levelUnlocked(n: number): boolean { return n <= 1 || this.data.stars[n - 2] > 0; }
  get totalStars(): number { return this.data.stars.reduce((a, b) => a + b, 0); }
  get campaignDone(): boolean { return this.data.stars[14] > 0; }
  /** Номер следующего непройденного уровня (16 — всё пройдено). */
  get nextLevel(): number { const i = this.data.stars.findIndex((s) => s === 0); return i === -1 ? 16 : i + 1; }
}

let _save: SaveManager | null = null;
/** Глобальный менеджер сохранений (localStorage в браузере). */
export function save(): SaveManager {
  if (!_save) {
    let ls: StorageLike | null = null;
    try { ls = typeof localStorage !== 'undefined' ? localStorage : null; } catch { ls = null; }
    _save = new SaveManager(ls);
  }
  return _save;
}
