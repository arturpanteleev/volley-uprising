import { describe, it, expect } from 'vitest';
import { SaveManager, newSave, sanitizeSave, type StorageLike } from '../src/save/save';

class MemStorage implements StorageLike {
  m = new Map<string, string>(); quota = Infinity;
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { if (v.length > this.quota) throw new Error('QuotaExceeded'); this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

describe('сохранения', () => {
  it('сохраняет и читает прогресс между сессиями', () => {
    const st = new MemStorage();
    const a = new SaveManager(st);
    a.data.name = 'Тест'; a.addCoins(250); a.data.look.hair = 'afro'; a.recordLevel(1, 3);
    a.save();
    const b = new SaveManager(st);
    expect(b.data.name).toBe('Тест');
    expect(b.data.coins).toBe(350);
    expect(b.data.look.hair).toBe('afro');
    expect(b.data.stars[0]).toBe(2);
  });

  it('три независимых слота', () => {
    const st = new MemStorage();
    const s = new SaveManager(st);
    s.selectSlot(0, 'А'); s.addCoins(10); s.save();
    s.selectSlot(1, 'Б'); s.addCoins(500); s.save();
    s.selectSlot(2, 'В');
    expect(s.readSlot(0)!.name).toBe('А');
    expect(s.readSlot(1)!.coins).toBe(600);
    expect(s.readSlot(2)!.name).toBe('В');
    s.deleteSlot(1);
    expect(s.slotExists(1)).toBe(false);
    expect(new SaveManager(st).slot).toBe(2);
  });

  it('экспорт и импорт сейва', () => {
    const s = new SaveManager(new MemStorage());
    s.data.coins = 777; s.grant('hat:crown'); s.save();
    const text = s.exportSlot();
    const t = new SaveManager(new MemStorage());
    expect(t.importSlot(text, 1)).toBe(true);
    expect(t.readSlot(1)!.coins).toBe(777);
    expect(t.readSlot(1)!.owned).toContain('hat:crown');
    expect(t.importSlot('не json')).toBe(false);
    expect(t.importSlot(JSON.stringify({ game: 'other', save: {} }))).toBe(false);
  });

  it('чинит битые данные', () => {
    const d = sanitizeSave({ version: 1, coins: -5, stars: [9, 1], name: '', celebrationPicks: ['нет такого'], look: { hair: 'bob' } })!;
    expect(d.coins).toBe(0);
    expect(d.stars.length).toBe(15);
    expect(d.stars[0]).toBe(3);
    expect(d.name).toBe('Мира');
    expect(d.celebrationPicks.length).toBeGreaterThan(0);
    expect(d.look.hair).toBe('bob');
    expect(d.look.outfit.top).toBe('sportTop');
    expect(sanitizeSave(null)).toBeNull();
    expect(sanitizeSave({ version: 999 })).toBeNull();
  });

  it('звёзды: биты условий накапливаются, без победы звёзд нет', () => {
    const s = new SaveManager(new MemStorage());
    expect(s.recordLevel(1, 4)).toBe(0);
    expect(s.levelUnlocked(2)).toBe(false);
    expect(s.recordLevel(1, 1)).toBe(2); // победа + ранее выполненный челлендж
    expect(s.recordLevel(1, 2)).toBe(1);
    expect(s.data.stars[0]).toBe(3);
    expect(s.levelUnlocked(2)).toBe(true);
    expect(s.nextLevel).toBe(2);
  });

  it('покупки за монеты', () => {
    const s = new SaveManager(new MemStorage());
    expect(s.buy('hat:cap', 500)).toBe(false);
    expect(s.buy('hat:cap', 60)).toBe(true);
    expect(s.data.coins).toBe(40);
    expect(s.buy('hat:cap', 60)).toBe(true); // уже куплено — монеты не списываются
    expect(s.data.coins).toBe(40);
  });

  it('переполнение хранилища: жертвует старыми фото, но сохраняет прогресс', () => {
    const st = new MemStorage();
    const s = new SaveManager(st);
    for (let i = 0; i < 5; i++) s.data.album.push({ level: i + 1, opp: 'x', date: i, data: 'x'.repeat(2000) });
    st.quota = 7000;
    expect(s.save()).toBe(true);
    expect(s.data.album.length).toBeLessThan(5);
    expect(new SaveManager(st).data.album.length).toBe(s.data.album.length);
  });

  it('настройки хранятся отдельно от слотов', () => {
    const st = new MemStorage();
    const s = new SaveManager(st);
    s.settings.music = 0.1; s.settings.matchLength = 'blitz'; s.saveSettings();
    s.selectSlot(2);
    const t = new SaveManager(st);
    expect(t.settings.music).toBe(0.1);
    expect(t.settings.matchLength).toBe('blitz');
    expect(newSave().version).toBe(1);
  });
});
