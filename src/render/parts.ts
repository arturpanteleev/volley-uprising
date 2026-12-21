import Phaser from 'phaser';
import type { Look, Mood, HairId, HatId, GlassesId, TopId, BottomId } from '../data/types';
import { makeTex, blob, curve, limb, fillStroke, ell, hex, shade, star, rr, OUTLINE, type Ctx } from './draw';

/** Размеры частей тела в пикселях текстуры (150 px = 1 м). Голова и волосы рисуются в 2× (HD). */
export const B = {
  P: 150, HD: 2,
  TH: 54, SH: 55, FOOT: 9,       // бедро, голень, высота стопы
  UA: 40, FA: 44,                // плечо, предплечье (до центра кисти)
  CH: 45, PV: 26,                // грудная клетка, таз (до тазобедренного сустава)
  HEAD: 25,                      // полувысота головы
};

const W = '#ffffff', G1 = '#e2e2e6';

function shadeGrad(c: Ctx, x0: number, x1: number): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, G1); g.addColorStop(0.45, W); g.addColorStop(1, W);
  return g;
}

/** Общие (белые, под tint) текстуры тела и одежды. Создаются один раз. */
export function ensureBodyTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('b_thigh')) return;
  makeTex(scene, 'b_thigh', 44, 92, (c) => { limb(c, 22, 14, 14 + B.TH, 14, 10.5); fillStroke(c, shadeGrad(c, 8, 36)); });
  makeTex(scene, 'b_shin', 64, 96, (c) => {
    ell(c, 31, 12 + B.SH + 3, 15, 6.5); fillStroke(c, W);
    limb(c, 22, 12, 12 + B.SH, 10.5, 7); fillStroke(c, shadeGrad(c, 12, 32));
    ell(c, 30, 12 + B.SH + 3.5, 12.5, 4.5); c.fillStyle = W; c.fill();
  });
  makeTex(scene, 'b_uarm', 36, 66, (c) => { limb(c, 18, 12, 12 + B.UA, 8, 6.5); fillStroke(c, shadeGrad(c, 9, 27)); });
  makeTex(scene, 'b_farm', 36, 72, (c) => {
    limb(c, 18, 10, 10 + B.FA - 6, 6.5, 5); fillStroke(c, shadeGrad(c, 10, 26));
    ell(c, 18, 10 + B.FA, 7, 7.5); fillStroke(c, W);
  });
  makeTex(scene, 'b_chest', 80, 70, (c) => { c.translate(40, 62); chestPath(c); fillStroke(c, shadeGrad(c, -26, 26)); });
  makeTex(scene, 'b_pelvis', 80, 50, (c) => { c.translate(40, 8); pelvisPath(c); fillStroke(c, shadeGrad(c, -24, 24)); });

  // --- верх ---
  const top = (id: TopId, draw: (c: Ctx) => void) => makeTex(scene, 'c_top_' + id, 80, 70, (c) => {
    c.translate(40, 62); chestPath(c); c.save(); c.clip(); draw(c); c.restore();
  });
  const band = (c: Ctx, y0: number, y1: number) => { c.fillStyle = W; c.fillRect(-30, y0, 60, y1 - y0); };
  const edge = (c: Ctx, y: number) => { c.strokeStyle = OUTLINE; c.lineWidth = 2; c.beginPath(); c.moveTo(-30, y); c.lineTo(30, y); c.stroke(); };
  const stripe = (c: Ctx, y: number) => { c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(-30, y, 60, 3); };
  top('sportTop', (c) => {
    band(c, -40, -17); c.fillStyle = W; c.fillRect(-22, -50, 9, 12); c.fillRect(11, -50, 9, 12);
    stripe(c, -22); edge(c, -17);
    c.globalCompositeOperation = 'destination-out'; ell(c, 0, -47, 9, 7); c.fill(); c.globalCompositeOperation = 'source-over';
  });
  top('bikiniTop', (c) => {
    band(c, -35, -19); c.strokeStyle = W; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-15, -35); c.lineTo(-4, -48); c.moveTo(14, -35); c.lineTo(5, -48); c.stroke();
    edge(c, -19); edge(c, -35);
  });
  top('tankTop', (c) => {
    band(c, -50, 2); stripe(c, -8); stripe(c, -3);
    c.globalCompositeOperation = 'destination-out'; ell(c, 1, -48, 10, 9); c.fill();
    ell(c, -27, -36, 6, 10); c.fill(); ell(c, 27, -36, 6, 10); c.fill(); c.globalCompositeOperation = 'source-over';
  });
  top('crossTop', (c) => {
    band(c, -34, -16); c.strokeStyle = W; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-18, -34); c.lineTo(10, -50); c.moveTo(18, -34); c.lineTo(-10, -50); c.stroke();
    stripe(c, -30); edge(c, -16);
  });
  top('onePiece', (c) => {
    band(c, -40, 2); c.fillStyle = W; c.fillRect(-21, -50, 8, 12); c.fillRect(11, -50, 8, 12);
    c.fillStyle = 'rgba(0,0,0,0.14)'; c.beginPath(); c.moveTo(-30, -12); c.lineTo(30, -24); c.lineTo(30, -19); c.lineTo(-30, -7); c.fill();
    c.globalCompositeOperation = 'destination-out'; ell(c, 0, -46, 9, 8); c.fill(); c.globalCompositeOperation = 'source-over';
  });
  top('rashguard', (c) => {
    band(c, -52, 2); c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(-30, -52, 14, 54); stripe(c, -3);
  });
  makeTex(scene, 'c_sleeve', 36, 66, (c) => { limb(c, 18, 12, 36, 8.6, 7.6); fillStroke(c, W); });

  // --- низ ---
  const bot = (id: BottomId, draw: (c: Ctx) => void) => makeTex(scene, 'c_bot_' + id, 96, 70, (c) => { c.translate(48, 8); draw(c); });
  bot('shorts', (c) => { pelvisPath(c); fillStroke(c, W); stripe(c, 1); });
  bot('boyShorts', (c) => { pelvisPath(c); fillStroke(c, W); c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(-25, 0, 50, 5); });
  bot('bikiniBottom', (c) => {
    pelvisPath(c); c.save(); c.clip(); c.fillStyle = W; c.fillRect(-30, 5, 60, 40);
    c.strokeStyle = OUTLINE; c.lineWidth = 2; c.beginPath(); c.moveTo(-30, 5); c.lineTo(30, 5); c.stroke(); c.restore();
  });
  bot('skirt', (c) => {
    c.beginPath(); c.moveTo(-18, 0); c.lineTo(18, 0); c.lineTo(31, 40); c.quadraticCurveTo(0, 48, -31, 40); c.closePath(); fillStroke(c, W);
    c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 2;
    for (const x of [-12, 0, 12]) { c.beginPath(); c.moveTo(x * 0.6, 6); c.lineTo(x * 1.5, 42); c.stroke(); }
  });
  makeTex(scene, 'c_thigh_shorts', 44, 92, (c) => { limb(c, 22, 14, 44, 14, 12.5); fillStroke(c, W); });
  makeTex(scene, 'c_thigh_boyShorts', 44, 92, (c) => { limb(c, 22, 14, 27, 14, 13.4); fillStroke(c, W); });

  // --- обувь ---
  makeTex(scene, 'c_sneakers', 64, 96, (c) => {
    const y = 12 + B.SH;
    c.beginPath(); c.moveTo(13, y - 8); c.lineTo(30, y - 8); c.quadraticCurveTo(48, y - 4, 49, y + 5); c.lineTo(49, y + 9); c.lineTo(12, y + 9); c.closePath();
    fillStroke(c, W);
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(12, y + 6, 37, 3.5);
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(26, y - 5); c.lineTo(32, y - 1); c.moveTo(30, y - 6); c.lineTo(36, y - 2); c.stroke();
  });
  makeTex(scene, 'c_socks', 64, 96, (c) => {
    const y = 12 + B.SH;
    ell(c, 31, y + 3, 15.5, 7); fillStroke(c, W);
    limb(c, 22, y - 24, y, 8.2, 7.2); fillStroke(c, W);
    ell(c, 30, y + 3.5, 13, 5); c.fillStyle = W; c.fill();
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(13, y - 26, 18, 3);
  });

  // --- аксессуары на руку и тейпы ---
  makeTex(scene, 'c_br_band', 36, 72, (c) => { rr(c, 11, 38, 14, 7, 3); fillStroke(c, W, 1.5); });
  makeTex(scene, 'c_br_beads', 36, 72, (c) => { for (let i = 0; i < 4; i++) { ell(c, 12.5 + i * 3.7, 42, 2.6, 2.6); fillStroke(c, W, 1); } });
  makeTex(scene, 'c_br_watch', 36, 72, (c) => { rr(c, 11.5, 39, 13, 5, 2); fillStroke(c, '#555', 1); rr(c, 14, 36, 8, 10, 2.5); fillStroke(c, W, 1.5); });
  makeTex(scene, 'c_tape_shoulder', 36, 66, (c) => {
    c.strokeStyle = W; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(13, 8); c.lineTo(15, 34); c.moveTo(23, 8); c.lineTo(21, 34); c.stroke();
  });
  makeTex(scene, 'c_tape_knee', 44, 92, (c) => {
    c.strokeStyle = W; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(14, 56); c.quadraticCurveTo(22, 70, 15, 80); c.moveTo(30, 56); c.quadraticCurveTo(22, 70, 29, 80); c.stroke();
  });

  // --- волосы, шляпы, очки ---
  for (const h of HAIR_IDS) drawHair(scene, h);
  for (const h of HAT_IDS) if (h !== 'none') drawHat(scene, h);
  for (const g of GLASSES_IDS) if (g !== 'none') drawGlasses(scene, g);
}

export const HAIR_IDS: HairId[] = ['ponytail', 'bob', 'long', 'braids', 'bun', 'pixie', 'afro', 'twintails', 'wavy', 'mohawk'];
export const HAT_IDS: HatId[] = ['none', 'cap', 'visor', 'bandana', 'panama', 'headband', 'flower', 'crown'];
export const GLASSES_IDS: GlassesId[] = ['none', 'sport', 'aviator', 'round', 'star'];

function chestPath(c: Ctx) { blob(c, [-17, 0, -22, -20, -25, -39, -11, -47, 9, -47, 25, -39, 23, -21, 16, 0], 0.55); }
function pelvisPath(c: Ctx) { blob(c, [-17, 0, 17, 0, 23, 15, 19, 29, 0, 32, -19, 29, -23, 15], 0.5); }

// ---------- волосы ----------
const HW = 240, HH = 320, HCX = 110, HCY = 100;
export const HAIR_ORIGIN = { x: HCX / HW, y: HCY / HH };
/** У каких причёсок есть качающийся хвост и откуда он растёт (в координатах головы). */
export const HAIR_TAIL: Partial<Record<HairId, { x: number; y: number; far?: { x: number; y: number } }>> = {
  ponytail: { x: -19, y: -14 },
  braids: { x: -17, y: 6, far: { x: 2, y: 8 } },
  twintails: { x: -20, y: -16, far: { x: 6, y: -22 } },
};

function hairTex(scene: Phaser.Scene, key: string, draw: (c: Ctx) => void) {
  makeTex(scene, key, HW, HH, (c) => {
    c.scale(B.HD, B.HD); c.translate(HCX / B.HD, HCY / B.HD);
    draw(c);
  });
}
const hfill = (c: Ctx) => {
  const g = c.createLinearGradient(-30, -30, 25, 20);
  g.addColorStop(0, '#d9d9de'); g.addColorStop(0.5, W); g.addColorStop(1, '#ececf0');
  fillStroke(c, g, 2);
};
const strands = (c: Ctx, lines: number[][]) => {
  c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = 1.3; c.lineCap = 'round';
  for (const l of lines) { curve(c, l); c.stroke(); }
};
/** Базовая «шапка» волос с чёлкой. */
const capShape = [-22, 2, -24, -14, -15, -27, 2, -31, 17, -26, 23, -12, 22, -5, 15, -14, 5, -18, -5, -15, -12, -7, -15, 6, -19, 9];

function drawHair(scene: Phaser.Scene, id: HairId) {
  const front = (d: (c: Ctx) => void) => hairTex(scene, `hair_${id}_f`, d);
  const back = (d: (c: Ctx) => void) => hairTex(scene, `hair_${id}_b`, d);
  const tail = (d: (c: Ctx) => void) => makeTex(scene, `hair_${id}_t`, 80, 200, (c) => { c.scale(B.HD, B.HD); c.translate(20, 8); d(c); });
  const cap = (c: Ctx, pts = capShape) => { blob(c, pts, 0.5); hfill(c); strands(c, [[-10, -26, -16, -16, -19, -2], [3, -29, -4, -22, -9, -12], [14, -25, 10, -20, 6, -17]]); };
  switch (id) {
    case 'ponytail':
      front((c) => { cap(c); ell(c, -20, -15, 4, 5); fillStroke(c, '#cfcfd6', 1.5); });
      tail((c) => { blob(c, [0, 0, 7, 10, 9, 34, 4, 56, -2, 62, -7, 44, -8, 18, -5, 4], 0.5); hfill(c); strands(c, [[1, 6, 3, 30, 0, 54], [-3, 8, -3, 28, -3, 46]]); });
      break;
    case 'bob':
      back((c) => { blob(c, [-12, -24, -26, -14, -28, 6, -24, 22, -12, 26, -6, 12, -8, -12], 0.5); hfill(c); });
      front((c) => { cap(c, [-23, 6, -25, -14, -15, -27, 2, -31, 17, -26, 23, -12, 23, 2, 19, 10, 16, -8, 6, -18, -5, -15, -12, -5, -14, 12, -20, 16]); });
      break;
    case 'long':
      back((c) => { blob(c, [-10, -26, -26, -14, -30, 14, -30, 50, -22, 72, -8, 74, 0, 60, -4, 30, -6, 0], 0.5); hfill(c); strands(c, [[-20, 0, -23, 34, -18, 66], [-12, 6, -14, 40, -8, 68]]); });
      front((c) => cap(c));
      break;
    case 'braids':
      front((c) => { cap(c); });
      tail((c) => {
        for (let i = 0; i < 7; i++) { ell(c, (i % 2 ? 1.5 : -1.5), 4 + i * 7.5, 5.2 - i * 0.25, 5); hfill(c); }
        ell(c, 0, 58, 3, 5); hfill(c);
      });
      break;
    case 'bun':
      back((c) => { ell(c, -15, -29, 11, 10); hfill(c); strands(c, [[-22, -30, -15, -36, -8, -30]]); });
      front((c) => cap(c));
      break;
    case 'pixie':
      front((c) => {
        blob(c, [-21, 0, -24, -14, -16, -28, -2, -33, 14, -29, 23, -16, 24, -6, 18, -9, 13, -16, 8, -10, 3, -17, -4, -11, -10, -5, -14, 4], 0.4); hfill(c);
        strands(c, [[-12, -27, -17, -16, -18, -4], [2, -31, -3, -24, -6, -14], [14, -27, 11, -21, 10, -14]]);
      });
      break;
    case 'afro':
      back((c) => { blob(c, [-4, -46, 22, -38, 32, -14, 26, 10, 8, 16, -18, 20, -36, 6, -40, -18, -28, -40], 0.6); hfill(c);
        c.fillStyle = 'rgba(0,0,0,0.08)'; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 10 + (i * 7) % 24; ell(c, -4 + Math.cos(a) * r, -14 + Math.sin(a) * r * 0.9, 3, 3); c.fill(); } });
      front((c) => { blob(c, [-20, -2, -24, -16, -14, -28, 4, -31, 18, -25, 23, -12, 16, -15, 4, -19, -8, -15, -14, -6], 0.5); c.fillStyle = W; c.fill(); });
      break;
    case 'twintails':
      front((c) => { cap(c); ell(c, -20, -17, 4, 5); fillStroke(c, '#cfcfd6', 1.5); });
      tail((c) => { blob(c, [0, 0, 8, 8, 12, 28, 8, 46, 2, 52, -4, 40, -7, 20, -5, 4], 0.5); hfill(c); strands(c, [[2, 6, 5, 26, 3, 44]]); });
      break;
    case 'wavy':
      back((c) => { blob(c, [-10, -26, -27, -14, -31, 6, -27, 20, -32, 34, -24, 46, -12, 44, -4, 34, -8, 20, -4, 6, -6, -10], 0.55); hfill(c); strands(c, [[-22, -4, -26, 14, -22, 26, -26, 40], [-14, 0, -16, 16, -12, 30, -16, 42]]); });
      front((c) => cap(c, [-22, 2, -24, -14, -15, -27, 2, -31, 17, -26, 24, -10, 23, 6, 19, 0, 16, -12, 4, -19, -6, -14, -12, -6, -15, 6, -19, 9]));
      break;
    case 'mohawk':
      back((c) => { blob(c, [-20, -2, -23, -14, -14, -26, 2, -29, 16, -24, 21, -12, 12, -16, -4, -15, -13, -6], 0.5); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill(); });
      front((c) => {
        blob(c, [-22, -12, -24, -26, -14, -40, 0, -44, 14, -40, 22, -28, 20, -17, 10, -24, -2, -26, -12, -20], 0.5); hfill(c);
        strands(c, [[-14, -22, -12, -34, -6, -40], [0, -26, 2, -36, 8, -40], [10, -24, 14, -30, 16, -34]]);
      });
      break;
  }
}

// ---------- головные уборы и очки ----------
const AW = 200, AH = 200, ACX = 100, ACY = 110;
export const ACC_ORIGIN = { x: ACX / AW, y: ACY / AH };
function accTex(scene: Phaser.Scene, key: string, draw: (c: Ctx) => void) {
  makeTex(scene, key, AW, AH, (c) => { c.scale(B.HD, B.HD); c.translate(ACX / B.HD, ACY / B.HD); draw(c); });
}
function drawHat(scene: Phaser.Scene, id: HatId) {
  accTex(scene, 'hat_' + id, (c) => {
    switch (id) {
      case 'cap':
        blob(c, [14, -14, 38, -12, 40, -8, 16, -7], 0.4); fillStroke(c, '#d8d8de');
        blob(c, [-23, -10, -22, -24, -8, -33, 8, -33, 20, -24, 23, -10], 0.6); fillStroke(c, W);
        ell(c, 0, -33, 3, 2); fillStroke(c, '#d8d8de', 1.5);
        break;
      case 'visor':
        blob(c, [12, -15, 38, -12, 40, -8, 14, -8], 0.4); fillStroke(c, '#dcdce2');
        blob(c, [-23, -9, -23, -17, 0, -21, 23, -17, 23, -9, 0, -13], 0.5); fillStroke(c, W);
        break;
      case 'bandana':
        blob(c, [-23, -8, -23, -18, 0, -23, 23, -18, 23, -9, 0, -14], 0.5); fillStroke(c, W);
        blob(c, [-22, -13, -34, -18, -36, -8, -24, -9], 0.4); fillStroke(c, W);
        blob(c, [-22, -11, -33, -4, -30, 4, -22, -6], 0.4); fillStroke(c, '#dedee4');
        c.fillStyle = 'rgba(0,0,0,0.15)'; for (const [x, y] of [[-10, -18], [2, -19], [14, -16]]) { ell(c, x, y, 1.6, 1.6); c.fill(); }
        break;
      case 'panama':
        ell(c, 1, -14, 38, 8, -0.06); fillStroke(c, '#e6e6ea');
        blob(c, [-19, -14, -18, -30, -4, -37, 12, -36, 21, -28, 21, -15], 0.55); fillStroke(c, W);
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.moveTo(-19, -19); c.quadraticCurveTo(0, -14, 21, -19); c.lineTo(21, -15); c.quadraticCurveTo(0, -10, -19, -14); c.fill();
        break;
      case 'headband':
        blob(c, [-23, -11, -23, -16, 0, -20, 23, -16, 23, -11, 0, -15], 0.5); fillStroke(c, W, 1.8);
        break;
      case 'flower':
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ell(c, -15 + Math.cos(a) * 6, -14 + Math.sin(a) * 6, 4.6, 4.6); fillStroke(c, W, 1.3); }
        ell(c, -15, -14, 3.4, 3.4); fillStroke(c, '#8a8a90', 1);
        break;
      case 'crown':
        c.beginPath(); c.moveTo(-16, -22); c.lineTo(-18, -40); c.lineTo(-9, -31); c.lineTo(0, -44); c.lineTo(9, -31); c.lineTo(18, -40); c.lineTo(16, -22); c.closePath();
        fillStroke(c, W);
        c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(-16, -27, 32, 4);
        for (const x of [-18, 0, 18]) { ell(c, x, x === 0 ? -45 : -41, 2.6, 2.6); fillStroke(c, W, 1.2); }
        break;
    }
  });
}
function drawGlasses(scene: Phaser.Scene, id: GlassesId) {
  accTex(scene, 'gl_' + id, (c) => {
    const lens = 'rgba(40,40,60,0.72)';
    c.lineWidth = 2; c.strokeStyle = W;
    const arm = () => { c.beginPath(); c.moveTo(-4, -2); c.lineTo(-18, -3); c.stroke(); };
    switch (id) {
      case 'sport':
        blob(c, [-5, -6, 8, -8, 23, -6, 24, 1, 12, 5, 6, 1, -3, 4], 0.5); c.fillStyle = lens; c.fill(); c.stroke(); arm();
        c.strokeStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.moveTo(0, -4); c.lineTo(8, -5); c.stroke();
        break;
      case 'aviator':
        blob(c, [-5, -5, 7, -5, 8, 2, 2, 6, -4, 3], 0.6); c.fillStyle = lens; c.fill(); c.stroke();
        blob(c, [11, -5, 21, -5, 22, 1, 17, 5, 12, 2], 0.6); c.fillStyle = lens; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(8, -3); c.lineTo(11, -3); c.stroke(); arm();
        break;
      case 'round':
        ell(c, 2, -1, 6.5, 6.5); c.fillStyle = lens; c.fill(); c.stroke();
        ell(c, 16, -1, 5.5, 6.5); c.fillStyle = lens; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(8.5, -2); c.lineTo(10.5, -2); c.stroke(); arm();
        break;
      case 'star':
        star(c, 2, -1, 8.5, 5, 0.5); c.fillStyle = lens; c.fill(); c.stroke();
        star(c, 16.5, -1, 7.5, 5, 0.5); c.fillStyle = lens; c.fill(); c.stroke(); arm();
        break;
    }
  });
}

// ---------- лицо: композит на каждую внешность и эмоцию ----------
export const FACE_W = 140, FACE_H = 170, FACE_CX = 70, FACE_CY = 76;
export const FACE_ORIGIN = { x: FACE_CX / FACE_W, y: FACE_CY / FACE_H };
export type FaceState = Mood | 'blink' | 'effort';

const HEAD_SHAPES = [
  [0, -25, 15, -20, 21, -6, 19, 9, 10, 21, 0, 25, -11, 21, -19, 10, -21, -6, -15, -20],
  [0, -25, 16, -20, 22, -5, 21, 11, 12, 22, 0, 25, -12, 22, -21, 11, -22, -5, -16, -20],
  [0, -25, 16, -20, 22, -7, 18, 8, 8, 20, 1, 25, -8, 20, -17, 9, -21, -7, -15, -20],
  [0, -25, 16, -20, 21, -5, 20, 12, 13, 22, 0, 25, -13, 22, -20, 12, -21, -5, -15, -20],
];

export function lookKey(l: Look): string {
  return [l.skin, l.face, l.eyes, l.eyeColor, l.brows, l.makeup, l.freckles ? 1 : 0, l.hairColor].join('_');
}

const MAKEUP = [
  null,
  { lips: 0xd9707a, blush: 0.22, shadow: 0, liner: 0 },
  { lips: 0xf06a55, blush: 0.2, shadow: 0x2fb7c4, liner: 1 },
  { lips: 0xd22244, blush: 0.32, shadow: 0x9a5bd0, liner: 2 },
];

export function faceTexture(scene: Phaser.Scene, l: Look, st: FaceState): string {
  const key = `face_${lookKey(l)}_${st}`;
  return makeTex(scene, key, FACE_W, FACE_H, (c) => {
    c.scale(B.HD, B.HD); c.translate(FACE_CX / B.HD, FACE_CY / B.HD);
    const skin = hex(l.skin), skinD = hex(shade(l.skin, -0.14)), skinDD = hex(shade(l.skin, -0.3));
    const mk = MAKEUP[l.makeup] ?? null;
    // шея
    c.beginPath(); c.moveTo(-9, 16); c.lineTo(-10, 36); c.lineTo(6, 36); c.lineTo(6, 18); c.closePath(); fillStroke(c, skinD, 2);
    // ухо
    ell(c, -18, 2, 5, 7); fillStroke(c, skin, 2);
    ell(c, -18, 2, 2.2, 3.6); c.fillStyle = skinD; c.fill();
    // голова
    blob(c, HEAD_SHAPES[l.face] ?? HEAD_SHAPES[0], 0.55);
    const g = c.createLinearGradient(-22, 0, 22, 0); g.addColorStop(0, skinD); g.addColorStop(0.4, skin);
    fillStroke(c, g, 2.2);
    // румянец и веснушки
    const blush = (mk?.blush ?? 0.1) + (st === 'happy' || st === 'wink' ? 0.1 : 0);
    c.fillStyle = `rgba(240,90,90,${blush})`; ell(c, -3, 9, 6, 4); c.fill(); ell(c, 17, 8, 4, 3.6); c.fill();
    if (l.freckles) { c.fillStyle = skinDD; for (const [x, y] of [[-5, 6], [-1, 8], [3, 6], [-3, 10], [13, 7], [16, 9], [18, 6], [8, 5]]) { ell(c, x, y, 0.9, 0.9); c.fill(); } }
    // нос
    c.strokeStyle = skinDD; c.lineWidth = 1.5; c.lineCap = 'round'; curve(c, [10, 1, 13, 7, 10, 8]); c.stroke();

    // --- глаза ---
    const browCol = hex(shade(l.hairColor, -0.45));
    const eye = (cx: number, cy: number, w: number, near: boolean) => {
      const h = 5.2;
      let mode: string = st;
      if (st === 'wink') mode = near ? 'happy' : 'neutral';
      if (mode === 'blink') { c.strokeStyle = '#2a1820'; c.lineWidth = 2; curve(c, [cx - w, cy, cx, cy + 2.5, cx + w, cy]); c.stroke(); return; }
      if (mode === 'happy') { c.strokeStyle = '#2a1820'; c.lineWidth = 2.2; curve(c, [cx - w, cy + 1.5, cx, cy - 3.5, cx + w, cy + 1.5]); c.stroke(); return; }
      if (mode === 'hypno') {
        ell(c, cx, cy, w + 0.5, h + 0.8); fillStroke(c, '#eaffea', 1.5, '#2a1820');
        c.strokeStyle = '#4bbf3a'; c.lineWidth = 1.2; c.beginPath();
        for (let a = 0; a < 13; a += 0.3) { const r = a * 0.36; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.stroke();
        return;
      }
      const wide = mode === 'surprised';
      const hh = wide ? h + 1.6 : l.eyes === 1 ? h - 0.8 : h;
      if (mk?.shadow) { c.fillStyle = hex(mk.shadow, 0.55); ell(c, cx, cy - 2.5, w + 1.5, hh); c.fill(); }
      c.save();
      ell(c, cx, cy, w, hh); c.fillStyle = '#fff'; c.fill(); c.clip();
      const ir = wide ? 2.9 : 3.5;
      ell(c, cx + 1, cy + 0.4, ir, ir + 0.4); c.fillStyle = hex(l.eyeColor); c.fill();
      ell(c, cx + 1, cy + 0.4, ir * 0.5, ir * 0.55); c.fillStyle = '#1a1014'; c.fill();
      ell(c, cx + 2.2, cy - 1.2, 1.1, 1.1); c.fillStyle = '#fff'; c.fill();
      // веки по настроению
      c.fillStyle = skinD;
      if (mode === 'smug' || l.eyes === 2) c.fillRect(cx - w - 1, cy - hh - 1, w * 2 + 2, hh * (mode === 'smug' ? 0.85 : 0.55));
      if (mode === 'angry' || mode === 'effort') { c.beginPath(); c.moveTo(cx - w - 1, cy - hh - 1); c.lineTo(cx + w + 1, cy - hh - 1); c.lineTo(cx + w + 1, cy - hh * (near ? 0.1 : 0.9)); c.lineTo(cx - w - 1, cy - hh * (near ? 0.9 : 0.1)); c.fill(); }
      if (mode === 'sad') { c.beginPath(); c.moveTo(cx - w - 1, cy - hh - 1); c.lineTo(cx + w + 1, cy - hh - 1); c.lineTo(cx + w + 1, cy - hh * (near ? 0.8 : 0.2)); c.lineTo(cx - w - 1, cy - hh * (near ? 0.2 : 0.8)); c.fill(); }
      c.restore();
      // ресницы
      c.strokeStyle = '#2a1820'; c.lineWidth = mk?.liner ? 2.2 : 1.7;
      c.beginPath(); c.ellipse(cx, cy, w, hh, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      if (l.eyes >= 1 || mk?.liner === 2) { c.beginPath(); c.moveTo(cx - w, cy - 1); c.lineTo(cx - w - 2.6, cy - 3.4); c.stroke(); }
    };
    eye(3, -2, 5, true); eye(15.5, -2, 3.9, false);

    // --- брови ---
    c.strokeStyle = browCol; c.lineCap = 'round'; c.lineWidth = l.brows === 2 ? 2.8 : l.brows === 1 ? 1.5 : 2.1;
    const brow = (x0: number, x1: number, y: number, tilt: number, arch: number) => { curve(c, [x0, y + tilt, (x0 + x1) / 2, y - arch, x1, y - tilt]); c.stroke(); };
    let t1 = 0, t2 = 0, by = -10, arch = l.brows === 1 ? 2.4 : 1.4;
    if (st === 'angry' || st === 'effort') { t1 = -2.6; t2 = 2.6; by = -8.5; arch = 0; }
    else if (st === 'sad') { t1 = 2.2; t2 = -2.2; }
    else if (st === 'surprised') { by = -13; arch = 3; }
    else if (st === 'smug') { t2 = -1; by = -10; }
    else if (st === 'happy' || st === 'wink') { by = -11.5; arch = 2.6; }
    else if (st === 'hypno') { arch = 0; }
    brow(-3, 8, by, t1, arch); brow(12, 19, st === 'smug' ? by - 2.5 : by, t2, arch);

    // --- рот ---
    const lip = mk ? hex(mk.lips) : hex(shade(l.skin, -0.42));
    c.strokeStyle = lip; c.lineWidth = mk ? 2.6 : 1.9; c.lineCap = 'round';
    const mx = 8.5, my = 15;
    switch (st) {
      case 'happy': case 'wink':
        c.beginPath(); c.moveTo(mx - 7, my - 2); c.quadraticCurveTo(mx, my + 9, mx + 6.5, my - 2); c.closePath();
        c.fillStyle = '#7a2030'; c.fill(); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - 8, my - 3, 16, 3.2); c.fillStyle = '#e87080'; ell(c, mx, my + 6, 4, 2.5); c.fill(); c.restore();
        c.stroke(); break;
      case 'effort':
        ell(c, mx, my + 1, 5, 4.6); c.fillStyle = '#7a2030'; c.fill(); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - 6, my - 4, 12, 2.6); c.restore(); c.stroke(); break;
      case 'surprised':
        ell(c, mx, my + 1.5, 2.8, 3.6); c.fillStyle = '#7a2030'; c.fill(); c.stroke(); break;
      case 'sad':
        curve(c, [mx - 5, my + 3, mx, my - 0.5, mx + 5, my + 3]); c.stroke(); break;
      case 'angry':
        rr(c, mx - 5, my - 1.5, 10.5, 5, 2); c.fillStyle = '#fff'; c.fill(); c.stroke();
        c.lineWidth = 0.8; c.beginPath(); c.moveTo(mx - 5, my + 1); c.lineTo(mx + 5.5, my + 1); c.stroke(); break;
      case 'smug':
        curve(c, [mx - 5, my + 1, mx + 1, my + 2.5, mx + 6, my - 2]); c.stroke(); break;
      case 'hypno':
        c.beginPath(); c.moveTo(mx - 4, my + 1); c.lineTo(mx + 4, my + 1); c.stroke(); break;
      default:
        curve(c, [mx - 5, my - 0.5, mx, my + 3, mx + 5, my - 0.5]); c.stroke();
    }
    if (l.makeup === 3) { c.fillStyle = 'rgba(255,255,255,0.9)'; for (const [x, y] of [[-4, 4], [19, 4], [-6, 7]]) { star(c, x, y, 1.6, 4, 0.4); c.fill(); } }
  });
}

/** Удаляет закэшированные лица (после правки внешности в редакторе). */
export function dropFaceTextures(scene: Phaser.Scene, l: Look) {
  const prefix = `face_${lookKey(l)}_`;
  for (const k of scene.textures.getTextureKeys()) if (k.startsWith(prefix)) scene.textures.remove(k);
}
