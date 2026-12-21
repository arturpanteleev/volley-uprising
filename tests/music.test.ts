import { describe, it, expect } from 'vitest';
import { THEMES, THEME_IDS, degreeToFreq, midiToFreq, parseLead, music } from '../src/audio/music';

describe('генеративная музыка', () => {
  it('у каждой темы есть определение', () => {
    expect(THEME_IDS.length).toBe(22);
    expect(new Set(THEME_IDS).size).toBe(22);
    for (const id of THEME_IDS) expect(THEMES[id], id).toBeDefined();
    expect(Object.keys(THEMES).sort()).toEqual([...THEME_IDS].sort());
  });

  it('паттерны согласованы по длине', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      for (const p of [t.bass, t.comp, t.drums.k, t.drums.s, t.drums.h, t.drums.p]) {
        expect(p.length, `${id}: "${p}"`).toBeGreaterThan(0);
        expect(p.length % 16, `${id}: "${p}"`).toBe(0);
      }
      expect(t.bass).toMatch(/^[rtfo.]+$/);
      expect(t.comp).toMatch(/^[xX0-3.]+$/);
      for (const p of Object.values(t.drums)) expect(p).toMatch(/^[xXo.]+$/);
      const lead = parseLead(t.lead);
      expect(lead.length % 8, `${id}: мелодия`).toBe(0);
      expect(lead.every((k) => k.deg === null || Number.isFinite(k.deg)), id).toBe(true);
      expect(t.chords.length).toBeGreaterThan(0);
      expect(t.bpm).toBeGreaterThan(50); expect(t.bpm).toBeLessThan(180);
    }
  });

  it('ноты попадают в разумный диапазон частот', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      const ob = t.oct?.bass ?? -1, oc = t.oct?.comp ?? 0, ol = t.oct?.lead ?? 1;
      for (const tr of t.phased ? [0, 1, 3] : [0]) {
        for (const ch of t.chords) for (const d of ch) {
          const fb = degreeToFreq(t.root, t.scale, d, ob, tr), fc = degreeToFreq(t.root, t.scale, d, oc, tr);
          expect(fb, `${id} бас`).toBeGreaterThan(30); expect(fb).toBeLessThan(700);
          expect(fc, `${id} аккорд`).toBeGreaterThan(80); expect(fc).toBeLessThan(2500);
        }
        for (const k of parseLead(t.lead)) if (k.deg !== null) {
          const f = degreeToFreq(t.root, t.scale, k.deg, ol + 1, tr); // с учётом случайной октавы вверх
          expect(f, `${id} мелодия ${k.deg}`).toBeGreaterThan(150); expect(f).toBeLessThan(6000);
        }
      }
    }
  });

  it('degreeToFreq: октавы и отрицательные ступени', () => {
    const maj = [0, 2, 4, 5, 7, 9, 11];
    expect(degreeToFreq(69, maj, 0)).toBeCloseTo(440, 5);
    expect(degreeToFreq(69, maj, 7)).toBeCloseTo(880, 5);
    expect(degreeToFreq(69, maj, -7)).toBeCloseTo(220, 5);
    expect(degreeToFreq(69, maj, -1)).toBeCloseTo(midiToFreq(68), 5);
    expect(degreeToFreq(60, maj, 4, 1)).toBeCloseTo(midiToFreq(79), 5);
  });

  it('без AudioContext движок не падает', () => {
    music.setIntensity(2); music.setPhase(5);
    music.play('brazil');
    expect(music.current).toBe('brazil');
    music.stop();
    expect(music.current).toBeNull();
  });
});
