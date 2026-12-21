import Phaser from 'phaser';
import type { LocationVisual } from '../data/types';
import { C } from '../sim/constants';
import { GAME_W, GAME_H, proj, projX, projY, depthOf, ISO } from './iso';
import { makeTex, hex, shade, mix, blob, ell, fillStroke, star, rr, type Ctx } from './draw';

const HORIZON = 205;

function rnd(seed: number) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

/** Рисует фон локации (небо, море, песок, площадка, декорации) в одну текстуру. */
export function arenaTexture(scene: Phaser.Scene, id: string, v: LocationVisual, posters: string[] = [], court = true): string {
  return makeTex(scene, 'bg_' + id + (court ? '' : '_nc'), GAME_W, GAME_H, (c) => {
    const R = rnd(id.length * 7919 + id.charCodeAt(0) * 131);
    const night = v.time === 'night' || v.time === 'aurora' || v.time === 'evening';
    // --- небо ---
    const sky = c.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, hex(v.sky[0])); sky.addColorStop(1, hex(v.sky[1]));
    c.fillStyle = sky; c.fillRect(0, 0, GAME_W, HORIZON);
    if (night) { c.fillStyle = '#fff'; for (let i = 0; i < 110; i++) { c.globalAlpha = 0.3 + R() * 0.7; const r = R() * 1.4 + 0.3; c.fillRect(R() * GAME_W, R() * (HORIZON - 30), r, r); } c.globalAlpha = 1; }
    if (v.time === 'aurora') {
      for (let k = 0; k < 4; k++) {
        const g = c.createLinearGradient(0, 10, 0, 170);
        const col = [0x4dffb0, 0x58c8ff, 0xb070ff, 0x4dffb0][k];
        g.addColorStop(0, hex(col, 0)); g.addColorStop(0.5, hex(col, 0.42)); g.addColorStop(1, hex(col, 0));
        c.fillStyle = g; c.beginPath(); c.moveTo(0, 20 + k * 22);
        for (let x = 0; x <= GAME_W; x += 40) c.lineTo(x, 30 + k * 24 + Math.sin(x * 0.006 + k * 1.7) * 26);
        for (let x = GAME_W; x >= 0; x -= 40) c.lineTo(x, 110 + k * 22 + Math.sin(x * 0.005 + k) * 30);
        c.fill();
      }
    }
    // солнце / луна
    if (v.time === 'day') { glow(c, 1040, 70, 46, '#fff6c0', 0xfff0a0); }
    else if (v.time === 'sunset') { glow(c, 900, HORIZON - 26, 58, '#ffd98a', 0xff9a50); }
    else if (v.time === 'storm') { /* без солнца */ }
    else { glow(c, 1060, 64, 30, '#f4f6ff', 0xcfd8ff); c.fillStyle = hex(v.sky[0]); ell(c, 1072, 58, 26, 26); if (v.time !== 'aurora') c.fill(); }
    // облака
    if (!night || v.time === 'evening') {
      c.fillStyle = v.time === 'storm' ? 'rgba(70,80,100,0.75)' : v.time === 'sunset' ? 'rgba(255,214,190,0.75)' : 'rgba(255,255,255,0.85)';
      const n = v.time === 'storm' ? 9 : 5;
      for (let i = 0; i < n; i++) { const x = R() * GAME_W, y = 24 + R() * 100, s = 0.6 + R() * 0.9; for (let j = 0; j < 5; j++) { ell(c, x + (j - 2) * 26 * s, y + Math.sin(j * 2) * 5, 30 * s, 15 * s); c.fill(); } }
    }
    // дальний план
    farProps(c, v, R);
    // --- море ---
    const sea = c.createLinearGradient(0, HORIZON - 42, 0, HORIZON + 14);
    sea.addColorStop(0, hex(shade(v.sea, -0.25))); sea.addColorStop(1, hex(v.sea));
    c.fillStyle = sea; c.fillRect(0, HORIZON - 42, GAME_W, 60);
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1.5;
    for (let i = 0; i < 46; i++) { const x = R() * GAME_W, y = HORIZON - 38 + R() * 46, w = 10 + R() * 40; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); }
    // --- песок ---
    const sand = c.createLinearGradient(0, HORIZON + 6, 0, GAME_H);
    sand.addColorStop(0, hex(shade(v.sand, 0.12))); sand.addColorStop(1, hex(v.sandDark));
    c.fillStyle = sand;
    c.beginPath(); c.moveTo(0, HORIZON + 12);
    for (let x = 0; x <= GAME_W; x += 32) c.lineTo(x, HORIZON + 10 + Math.sin(x * 0.02) * 4);
    c.lineTo(GAME_W, GAME_H); c.lineTo(0, GAME_H); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 4; c.beginPath();
    for (let x = 0; x <= GAME_W; x += 32) c.lineTo(x, HORIZON + 10 + Math.sin(x * 0.02) * 4);
    c.stroke();
    // зернистость и следы
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = R() > 0.5 ? hex(shade(v.sand, 0.3), 0.35) : hex(shade(v.sandDark, -0.25), 0.28);
      const x = R() * GAME_W, y = HORIZON + 16 + R() * (GAME_H - HORIZON - 16);
      c.fillRect(x, y, 1.6 + R() * 1.8, 1.2 + R());
    }
    for (let i = 0; i < 40; i++) { c.fillStyle = hex(shade(v.sandDark, -0.2), 0.16); ell(c, R() * GAME_W, HORIZON + 30 + R() * (GAME_H - HORIZON - 30), 8 + R() * 22, 3 + R() * 5); c.fill(); }
    if (v.props.includes('shoal')) {
      // отмель: вода вокруг площадки
      c.fillStyle = hex(v.sea, 0.55); c.fillRect(0, HORIZON + 12, GAME_W, GAME_H);
      const p = [proj(-9.5, -5.6), proj(9.5, -5.6), proj(9.5, 5.6), proj(-9.5, 5.6)];
      c.fillStyle = sand; c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q.x, q.y)); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 5; c.stroke();
    }
    // --- площадка ---
    if (court) {
    const corner = (x: number, y: number) => proj(x, y);
    const q = [corner(-C.HALF_LEN, -C.HALF_WID), corner(C.HALF_LEN, -C.HALF_WID), corner(C.HALF_LEN, C.HALF_WID), corner(-C.HALF_LEN, C.HALF_WID)];
    c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath();
    c.fillStyle = hex(shade(v.sand, 0.22), 0.5); c.fill();
    if (v.props.includes('icecourt')) { c.fillStyle = 'rgba(170,230,255,0.42)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5; for (let i = 0; i < 26; i++) { const a = proj(-6 + R() * 12, -3 + R() * 6), b = proj(-6 + R() * 12, -3 + R() * 6); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a.x + (b.x - a.x) * 0.2, a.y + (b.y - a.y) * 0.2); c.stroke(); } }
    c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = 'rgba(0,0,0,0.16)';
    c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x + 1, p.y + 3)); c.closePath(); c.stroke();
    c.lineWidth = 5; c.strokeStyle = hex(v.line);
    c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.stroke();
    // тень сетки
    const n0 = proj(0, -C.HALF_WID - 0.4), n1 = proj(0, C.HALF_WID + 0.4);
    c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 6; c.beginPath(); c.moveTo(n0.x + 10, n0.y + 2); c.lineTo(n1.x + 10, n1.y + 2); c.stroke();
    }
    // ближний и средний план
    midProps(c, v, R, posters);
  });
}

function glow(c: Ctx, x: number, y: number, r: number, core: string, halo: number) {
  const g = c.createRadialGradient(x, y, r * 0.4, x, y, r * 3.2);
  g.addColorStop(0, hex(halo, 0.55)); g.addColorStop(1, hex(halo, 0));
  c.fillStyle = g; c.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  ell(c, x, y, r, r); c.fillStyle = core; c.fill();
}

function farProps(c: Ctx, v: LocationVisual, R: () => number) {
  const has = (p: string) => v.props.includes(p);
  const far = hex(mix(v.sky[1], 0x304060, 0.45));
  const far2 = hex(mix(v.sky[1], 0x203050, 0.65));
  if (has('mountains') || has('volcano') || has('cliffs')) {
    c.fillStyle = far; c.beginPath(); c.moveTo(0, HORIZON - 40);
    let x = 0; while (x < GAME_W) { const w = 90 + R() * 160, h = 40 + R() * (has('cliffs') ? 60 : 90); c.lineTo(x + w * 0.5, HORIZON - 40 - h); c.lineTo(x + w, HORIZON - 40 - R() * 14); x += w; }
    c.lineTo(GAME_W, HORIZON - 40); c.fill();
  }
  if (has('volcano')) { c.fillStyle = far2; c.beginPath(); c.moveTo(180, HORIZON - 40); c.lineTo(300, HORIZON - 150); c.lineTo(350, HORIZON - 150); c.lineTo(480, HORIZON - 40); c.fill(); c.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 4; i++) { ell(c, 330 + i * 16, HORIZON - 165 - i * 14, 16 + i * 5, 10 + i * 3); c.fill(); } }
  if (has('sugarloaf')) { c.fillStyle = far2; blob(c, [60, HORIZON - 40, 120, HORIZON - 150, 180, HORIZON - 160, 230, HORIZON - 90, 300, HORIZON - 70, 380, HORIZON - 40], 0.5); c.fill(); c.fillStyle = far; blob(c, [880, HORIZON - 40, 960, HORIZON - 100, 1080, HORIZON - 120, 1200, HORIZON - 70, 1280, HORIZON - 40], 0.5); c.fill(); }
  if (has('whitehouses')) {
    c.fillStyle = far2; c.beginPath(); c.moveTo(0, HORIZON - 40); c.lineTo(0, HORIZON - 120); c.lineTo(420, HORIZON - 150); c.lineTo(640, HORIZON - 40); c.fill();
    for (let i = 0; i < 16; i++) { const x = 10 + R() * 420, y = HORIZON - 60 - R() * 80 * (1 - x / 620), w = 22 + R() * 24, h = 16 + R() * 16; c.fillStyle = '#fbfbff'; c.fillRect(x, y, w, h); if (R() > 0.55) { c.fillStyle = '#2f6ff0'; c.beginPath(); c.arc(x + w / 2, y, w * 0.36, Math.PI, 0); c.fill(); } c.fillStyle = '#35508a'; c.fillRect(x + w * 0.4, y + h * 0.4, 5, h * 0.6); }
  }
  if (has('skyline')) { for (let x = 0; x < GAME_W; x += 26 + R() * 30) { const h = 30 + R() * 90; c.fillStyle = far2; c.fillRect(x, HORIZON - 40 - h, 22 + R() * 22, h); c.fillStyle = 'rgba(255,220,120,0.8)'; for (let k = 0; k < 6; k++) c.fillRect(x + 4 + (k % 2) * 9, HORIZON - 40 - h + 8 + Math.floor(k / 2) * 14, 4, 5); } }
  if (has('icebergs')) { for (let i = 0; i < 7; i++) { const x = R() * GAME_W, s = 0.6 + R(); c.fillStyle = '#e8f8ff'; c.beginPath(); c.moveTo(x - 40 * s, HORIZON - 30); c.lineTo(x - 12 * s, HORIZON - 30 - 60 * s); c.lineTo(x + 8 * s, HORIZON - 30 - 40 * s); c.lineTo(x + 24 * s, HORIZON - 30 - 74 * s); c.lineTo(x + 50 * s, HORIZON - 30); c.fill(); c.fillStyle = 'rgba(120,190,230,0.6)'; c.beginPath(); c.moveTo(x + 8 * s, HORIZON - 30 - 40 * s); c.lineTo(x + 24 * s, HORIZON - 30 - 74 * s); c.lineTo(x + 50 * s, HORIZON - 30); c.lineTo(x + 14 * s, HORIZON - 30); c.fill(); } }
  if (has('boats')) { for (let i = 0; i < 3; i++) { const x = 120 + R() * 1000, y = HORIZON - 26 + R() * 14; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y - 30); c.lineTo(x + 16, y - 4); c.lineTo(x, y - 4); c.fill(); c.fillStyle = '#7a3a22'; c.fillRect(x - 12, y - 4, 32, 5); } }
  if (has('torii')) { const x = 250, y = HORIZON - 30; c.fillStyle = '#d8342a'; c.fillRect(x, y - 70, 9, 74); c.fillRect(x + 62, y - 70, 9, 74); c.fillRect(x - 14, y - 78, 100, 9); c.fillRect(x - 6, y - 58, 84, 6); }
  if (has('airship')) {
    // дирижабль пингвинов
    const x = 250, y = 70;
    ell(c, x, y, 88, 30); fillStroke(c, '#3a4660', 3); c.fillStyle = '#fbfbf5'; ell(c, x + 6, y + 4, 60, 15); c.fill();
    c.fillStyle = '#ff9a1f'; c.beginPath(); c.moveTo(x + 84, y - 6); c.lineTo(x + 112, y + 2); c.lineTo(x + 84, y + 8); c.fill();
    rr(c, x - 26, y + 28, 52, 14, 4); fillStroke(c, '#22262e', 2);
    c.fillStyle = '#c8203a'; c.beginPath(); c.moveTo(x - 86, y); c.lineTo(x - 114, y - 22); c.lineTo(x - 104, y); c.lineTo(x - 114, y + 22); c.fill();
  }
}

function midProps(c: Ctx, v: LocationVisual, R: () => number, posters: string[]) {
  const has = (p: string) => v.props.includes(p);
  const palm = (x: number, y: number, s: number) => {
    c.strokeStyle = '#7a5230'; c.lineWidth = 9 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14 * s, y - 60 * s, x + 6 * s, y - 120 * s); c.stroke();
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.55; c.strokeStyle = i % 2 ? '#2f9a4a' : '#3fb85a'; c.lineWidth = 8 * s;
      c.beginPath(); c.moveTo(x + 6 * s, y - 120 * s); c.quadraticCurveTo(x + 6 * s + Math.cos(a) * 40 * s, y - 120 * s + Math.sin(a) * 40 * s - 12 * s, x + 6 * s + Math.cos(a) * 66 * s, y - 120 * s + Math.sin(a) * 30 * s + 16 * s); c.stroke(); }
  };
  const umbrella = (x: number, y: number, s: number, col: number) => {
    c.strokeStyle = '#eee'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 60 * s); c.stroke();
    c.beginPath(); c.arc(x, y - 56 * s, 38 * s, Math.PI, 0); c.closePath(); fillStroke(c, hex(col), 2.5);
    c.fillStyle = 'rgba(255,255,255,0.7)'; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(x, y - 94 * s); c.arc(x, y - 56 * s, 38 * s, -Math.PI / 2 + k * 0.35, -Math.PI / 2 + k * 0.9, k < 0); c.fill(); }
  };
  const fy = HORIZON + 22;
  if (has('palms')) { for (const [x, s] of [[70, 1], [190, 0.8], [1110, 0.9], [1230, 1.05], [900, 0.7]] as const) palm(x, fy + 14 + R() * 8, s); }
  if (has('umbrellas')) { const cols = [0xff4d6d, 0xffc21a, 0x18c29c, 0x2f6ff0, 0xff7a1a]; for (let i = 0; i < 5; i++) umbrella(120 + i * 250 + R() * 60, fy + 16, 0.7 + R() * 0.2, cols[i]); }
  if (has('huts')) { for (const x of [330, 980]) { c.fillStyle = '#8a5a2c'; c.fillRect(x, fy - 26, 80, 40); c.fillStyle = '#c9a25a'; c.beginPath(); c.moveTo(x - 14, fy - 24); c.lineTo(x + 40, fy - 62); c.lineTo(x + 94, fy - 24); c.fill(); c.fillStyle = '#3a2416'; c.fillRect(x + 30, fy - 10, 20, 24); } }
  if (has('rocks')) { for (let i = 0; i < 6; i++) { const x = R() * GAME_W, s = 0.6 + R(); blob(c, [x - 30 * s, fy + 12, x - 18 * s, fy - 22 * s, x + 6 * s, fy - 34 * s, x + 30 * s, fy - 14 * s, x + 36 * s, fy + 12], 0.4); fillStroke(c, '#6f6a72', 2.5); } }
  if (has('cliffs')) { for (const [x, w, h] of [[0, 190, 170], [1090, 190, 190]] as const) { c.fillStyle = '#b0703c'; c.beginPath(); c.moveTo(x, fy + 16); c.lineTo(x + 10, fy - h); c.lineTo(x + w * 0.5, fy - h - 16); c.lineTo(x + w, fy - h * 0.6); c.lineTo(x + w, fy + 16); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 3; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + 20 + k * 40, fy - h * 0.7); c.lineTo(x + 30 + k * 40, fy + 10); c.stroke(); } } }
  if (has('lanterns')) { c.strokeStyle = 'rgba(40,30,30,0.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 150); for (let x = 0; x <= GAME_W; x += 160) c.quadraticCurveTo(x + 80, 196, x + 160, 150); c.stroke();
    for (let i = 0; i < 16; i++) { const x = 40 + i * 80, y = 172 + Math.sin(i * 1.57) * 10; glow(c, x, y + 10, 9, '#ffd98a', 0xffb040); rr(c, x - 8, y, 16, 20, 5); fillStroke(c, ['#ff6a3a', '#ffc21a', '#ff4d6d'][i % 3], 1.5); } }
  if (has('neon')) { const cols = [0xff3df0, 0x3df0ff, 0xf0ff3d, 0x7a4ff0]; for (let i = 0; i < 9; i++) { const x = 40 + i * 150, col = cols[i % 4]; c.shadowColor = hex(col); c.shadowBlur = 18; c.strokeStyle = hex(col); c.lineWidth = 4; c.beginPath(); if (i % 3 === 0) { c.arc(x, fy - 40, 22, 0, Math.PI * 2); } else if (i % 3 === 1) { c.moveTo(x - 24, fy - 20); c.lineTo(x, fy - 62); c.lineTo(x + 24, fy - 20); c.closePath(); } else { c.moveTo(x - 26, fy - 56); c.lineTo(x + 26, fy - 56); c.moveTo(x - 26, fy - 38); c.lineTo(x + 26, fy - 38); c.moveTo(x - 26, fy - 20); c.lineTo(x + 26, fy - 20); } c.stroke(); } c.shadowBlur = 0;
    rr(c, 560, fy - 66, 160, 60, 8); fillStroke(c, '#1a1030', 3); c.fillStyle = '#3df0ff'; c.font = 'bold 26px system-ui'; c.textAlign = 'center'; c.fillText('DJ', 640, fy - 28); }
  if (has('surf')) { for (const [x, col] of [[260, 0xff7a1a], [300, 0x18c29c], [1010, 0xff4d6d]] as const) { c.save(); c.translate(x, fy + 14); c.rotate(-0.12); ell(c, 0, -44, 11, 46); fillStroke(c, hex(col), 2.5); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(-2, -84, 4, 80); c.restore(); } }
  if (has('cactus')) { for (const x of [90, 1180, 420]) { c.fillStyle = '#3f9a4a'; rr(c, x - 9, fy - 60, 18, 76, 9); c.fill(); rr(c, x - 30, fy - 40, 12, 30, 6); c.fill(); c.fillRect(x - 24, fy - 18, 18, 10); rr(c, x + 18, fy - 50, 12, 30, 6); c.fill(); c.fillRect(x + 8, fy - 30, 16, 10); } c.fillStyle = '#c9a25a'; c.beginPath(); c.moveTo(600, fy + 10); c.lineTo(640, fy - 70); c.lineTo(720, fy - 70); c.lineTo(760, fy + 10); c.fill(); c.fillStyle = 'rgba(0,0,0,0.15)'; for (let k = 0; k < 4; k++) c.fillRect(612 + k * 10, fy - 10 - k * 20, 136 - k * 20, 3); }
  if (has('fences') || has('posters')) {
    // пингвиньи заборы и плакаты
    c.strokeStyle = '#59606e'; c.lineWidth = 3;
    for (let x = 0; x < GAME_W; x += 26) { c.beginPath(); c.moveTo(x, fy + 8); c.lineTo(x, fy - 34); c.stroke(); }
    c.beginPath(); c.moveTo(0, fy - 28); c.lineTo(GAME_W, fy - 28); c.moveTo(0, fy - 6); c.lineTo(GAME_W, fy - 6); c.stroke();
    const list = posters.length ? posters : ['ПЕСОК — ДЛЯ СТРОЕВОЙ!'];
    for (let i = 0; i < 3; i++) { const x = 150 + i * 380, t = list[i % list.length]; rr(c, x, fy - 98, 230, 62, 6); fillStroke(c, '#f6efd8', 3, '#22262e'); c.fillStyle = '#c8203a'; c.fillRect(x, fy - 98, 230, 10); c.fillStyle = '#22262e'; c.font = 'bold 13px system-ui'; c.textAlign = 'center'; wrap(c, t.toUpperCase(), x + 115, fy - 68, 210, 15); }
  }
  if (has('flags')) { const cols = [0xff4d6d, 0xffc21a, 0x18c29c, 0x2f6ff0, 0xffffff]; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 170); c.quadraticCurveTo(640, 215, GAME_W, 170); c.stroke(); for (let i = 0; i < 40; i++) { const x = i * 33, y = 170 + Math.sin((x / GAME_W) * Math.PI) * 22; c.fillStyle = hex(cols[i % 5]); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 18, y + 1); c.lineTo(x + 9, y + 18); c.fill(); } }
}

function wrap(c: Ctx, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' '); let line = ''; const lines: string[] = [];
  for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  lines.push(line);
  lines.slice(0, 3).forEach((l, i) => c.fillText(l, x, y + i * lh - ((Math.min(lines.length, 3) - 1) * lh) / 2 + 4));
}

/** Сетка: стойки и полосы полотна, каждая со своей глубиной, чтобы игроки правильно перекрывались. */
export function buildNet(scene: Phaser.Scene, layer: Phaser.GameObjects.Container | null, color = 0xffffff): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  const N = 8, y0 = -C.HALF_WID - 0.3, y1 = C.HALF_WID + 0.3;
  for (let i = 0; i < N; i++) {
    const a = y0 + ((y1 - y0) * i) / N, b = y0 + ((y1 - y0) * (i + 1)) / N;
    const g = scene.add.graphics();
    const p = [proj(0, a, C.NET_H), proj(0, b, C.NET_H), proj(0, b, C.NET_H - 1.0), proj(0, a, C.NET_H - 1.0)];
    g.fillStyle(0x16324a, 0.28); g.fillPoints(p as any, true);
    g.lineStyle(1, 0xffffff, 0.55);
    for (let k = 1; k < 5; k++) { const z = C.NET_H - k * 0.2; const s = proj(0, a, z), e = proj(0, b, z); g.lineBetween(s.x, s.y, e.x, e.y); }
    for (let k = 0; k <= 2; k++) { const yy = a + ((b - a) * k) / 2; const s = proj(0, yy, C.NET_H), e = proj(0, yy, C.NET_H - 1); g.lineBetween(s.x, s.y, e.x, e.y); }
    g.lineStyle(5, color, 1); g.lineBetween(p[0].x, p[0].y, p[1].x, p[1].y);
    g.lineStyle(3, color, 0.9); g.lineBetween(p[3].x, p[3].y, p[2].x, p[2].y);
    g.setDepth(depthOf(0, (a + b) / 2));
    out.push(g);
  }
  for (const y of [y0, y1]) {
    const g = scene.add.graphics();
    const s = proj(0, y, 0), e = proj(0, y, C.NET_H + 0.15);
    g.lineStyle(9, 0x2a3a4a, 1); g.lineBetween(s.x, s.y, e.x, e.y);
    g.lineStyle(5, 0xffd23a, 1); g.lineBetween(s.x, s.y - 30, e.x, e.y);
    g.fillStyle(0xff4d6d, 1); g.fillCircle(e.x, e.y, 6);
    g.setDepth(depthOf(0, y) + 0.5);
    out.push(g);
  }
  void layer; void projX; void projY; void ISO;
  return out;
}

// ---------- мяч и мелкие текстуры ----------
export function ballTexture(scene: Phaser.Scene, skin: string): string {
  return makeTex(scene, 'ball_' + skin, 64, 64, (c) => {
    c.translate(32, 32);
    const pal: Record<string, number[]> = {
      classic: [0xffffff, 0xffd23a, 0x2f6ff0], sunset: [0xff7a1a, 0xffc21a, 0xff4d6d], watermelon: [0x3fb85a, 0xff4d6d, 0x1a6a30],
      neon: [0x3df0ff, 0xff3df0, 0xf0ff3d], golden: [0xffd23a, 0xfff2a0, 0xc8961a], penguin: [0x22262e, 0xfbfbf5, 0xff9a1f], globe: [0x2f8ff0, 0x3fb85a, 0xffffff],
    };
    const p = pal[skin] ?? pal.classic;
    ell(c, 0, 0, 28, 28); c.save(); c.clip();
    c.fillStyle = hex(p[0]); c.fillRect(-30, -30, 60, 60);
    c.fillStyle = hex(p[1]); c.beginPath(); c.moveTo(-30, -6); c.quadraticCurveTo(0, -26, 30, -2); c.lineTo(30, 12); c.quadraticCurveTo(0, -10, -30, 10); c.fill();
    c.fillStyle = hex(p[2]); c.beginPath(); c.moveTo(-8, -30); c.quadraticCurveTo(-22, 0, -6, 30); c.lineTo(6, 30); c.quadraticCurveTo(-8, 0, 6, -30); c.fill();
    const g = c.createRadialGradient(-9, -11, 3, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,30,0.3)');
    c.fillStyle = g; c.fillRect(-30, -30, 60, 60);
    c.restore();
    ell(c, 0, 0, 28, 28); c.lineWidth = 3; c.strokeStyle = 'rgba(40,20,30,0.75)'; c.stroke();
  });
}

export function ensureFxTextures(scene: Phaser.Scene) {
  makeTex(scene, 'fx_dot', 16, 16, (c) => { const g = c.createRadialGradient(8, 8, 0, 8, 8, 8); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 16, 16); });
  makeTex(scene, 'fx_grain', 8, 8, (c) => { ell(c, 4, 4, 3, 3); c.fillStyle = '#fff'; c.fill(); });
  makeTex(scene, 'fx_star', 32, 32, (c) => { star(c, 16, 16, 14, 4, 0.3); c.fillStyle = '#fff'; c.fill(); });
  makeTex(scene, 'fx_conf', 12, 8, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 12, 8); });
  makeTex(scene, 'fx_shard', 16, 16, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(8, 0); c.lineTo(14, 10); c.lineTo(5, 16); c.lineTo(1, 7); c.fill(); });
  makeTex(scene, 'fx_flower', 20, 20, (c) => { c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; ell(c, 10 + Math.cos(a) * 5, 10 + Math.sin(a) * 5, 4, 4); c.fill(); } c.fillStyle = '#ffd23a'; ell(c, 10, 10, 3, 3); c.fill(); });
  makeTex(scene, 'fx_shadow', 64, 32, (c) => { const g = c.createRadialGradient(32, 16, 2, 32, 16, 30); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.scale(1, 0.5); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.restore();
    c.clearRect(0, 0, 64, 32); const g2 = c.createRadialGradient(32, 32, 2, 32, 32, 30); g2.addColorStop(0, 'rgba(0,0,0,0.55)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); c.setTransform(1, 0, 0, 0.5, 0, 0); c.fillStyle = g2; c.fillRect(0, 0, 64, 64); c.setTransform(1, 0, 0, 1, 0, 0); });
  makeTex(scene, 'fx_ring', 128, 128, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 7; ell(c, 64, 64, 58, 58); c.stroke(); });
  makeTex(scene, 'fx_bolt', 40, 160, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(24, 0); c.lineTo(6, 70); c.lineTo(20, 70); c.lineTo(10, 160); c.lineTo(36, 56); c.lineTo(22, 56); c.lineTo(34, 0); c.fill(); });
  makeTex(scene, 'fx_crab', 40, 28, (c) => { ell(c, 20, 16, 12, 8); fillStroke(c, '#ff5a3a', 2); c.strokeStyle = '#c8301a'; c.lineWidth = 2.5; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(20 + s * 10, 12); c.lineTo(20 + s * 17, 5); c.stroke(); ell(c, 20 + s * 17, 5, 3.5, 3); fillStroke(c, '#ff5a3a', 1.5); c.beginPath(); c.moveTo(20 + s * 8, 22); c.lineTo(20 + s * 15, 26); c.stroke(); } c.fillStyle = '#111'; ell(c, 16, 11, 1.6, 2); c.fill(); ell(c, 24, 11, 1.6, 2); c.fill(); });
  makeTex(scene, 'fx_iceberg', 160, 150, (c) => { c.beginPath(); c.moveTo(10, 140); c.lineTo(36, 50); c.lineTo(62, 76); c.lineTo(88, 8); c.lineTo(122, 64); c.lineTo(150, 140); c.closePath(); fillStroke(c, '#dff6ff', 3, 'rgba(40,90,130,0.7)'); c.fillStyle = 'rgba(110,190,235,0.6)'; c.beginPath(); c.moveTo(88, 8); c.lineTo(122, 64); c.lineTo(150, 140); c.lineTo(96, 140); c.closePath(); c.fill(); });
  for (const [k, col, sym] of [['jump', 0x62d84e, '⇧'], ['magnet', 0xff4d6d, 'U'], ['speed', 0xffc21a, '»'], ['fog', 0x9aa0a8, '☁'], ['crabs', 0xff7a1a, 'Ж'], ['double', 0x1ab6f0, '2']] as const) {
    makeTex(scene, 'pu_' + k, 56, 56, (c) => { ell(c, 28, 28, 24, 24); fillStroke(c, hex(col), 3.5, '#fff'); c.fillStyle = '#fff'; c.font = 'bold 28px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sym, 28, 30); });
  }
  // зрители
  for (let i = 0; i < 6; i++) makeTex(scene, 'crowd_' + i, 36, 56, (c) => {
    const skin = [0xf0bc94, 0xbf7f52, 0x8d5632, 0xffe0c8, 0xd29468, 0x5a331c][i], shirt = [0xff4d6d, 0xffc21a, 0x18c29c, 0x2f6ff0, 0xffffff, 0xd04fe0][(i * 5) % 6], hair = [0x1c1410, 0x8a5a2c, 0xe0b354, 0xc24a26, 0x3a2416, 0xf2f2f2][(i * 2) % 6];
    rr(c, 6, 26, 24, 30, 8); fillStroke(c, hex(shirt), 2);
    ell(c, 18, 16, 10, 11); fillStroke(c, hex(skin), 2);
    c.fillStyle = hex(hair); c.beginPath(); c.arc(18, 13, 10.5, Math.PI, 0); c.fill();
    c.fillStyle = '#222'; ell(c, 14, 17, 1.3, 1.6); c.fill(); ell(c, 22, 17, 1.3, 1.6); c.fill();
  });
  makeTex(scene, 'bush', 120, 80, (c) => { c.fillStyle = '#2f8a44'; for (const [x, y, r] of [[30, 50, 26], [60, 38, 32], [90, 52, 26], [60, 60, 30]]) { ell(c, x, y, r, r * 0.8); c.fill(); } c.fillStyle = '#3fb85a'; for (const [x, y, r] of [[40, 42, 12], [72, 34, 14], [86, 50, 10]]) { ell(c, x, y, r, r * 0.8); c.fill(); } });
}
