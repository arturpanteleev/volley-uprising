import Phaser from 'phaser';
import { GAME_W, GAME_H } from './render/iso';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { MatchScene } from './scenes/MatchScene';
import { GalleryScene } from './scenes/GalleryScene';
import { CutsceneScene } from './scenes/CutsceneScene';
import { MapScene } from './scenes/MapScene';
import { ResultsScene } from './scenes/ResultsScene';
import { EditorScene } from './scenes/EditorScene';
import { WardrobeScene } from './scenes/WardrobeScene';
import { PhotoScene } from './scenes/PhotoScene';
import { SettingsScene, SlotsScene, AlbumScene, QuickScene, ChallengesScene } from './scenes/MetaScenes';

const params = new URLSearchParams(location.search);
const game = new Phaser.Game({
  type: params.get('canvas') ? Phaser.CANVAS : Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0b3a55',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: GAME_W, height: GAME_H },
  input: { activePointers: 4, gamepad: true },
  render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
  fps: { smoothStep: true },
  scene: [BootScene, MenuScene, MatchScene, CutsceneScene, MapScene, ResultsScene, EditorScene, WardrobeScene, PhotoScene, SettingsScene, SlotsScene, AlbumScene, QuickScene, ChallengesScene, GalleryScene],
});
(window as any).__game = game;
// отладка: ?warp=N прокручивает N кадров сразу (для скриншотов в headless-браузере)
const warp = Number(params.get('warp') ?? 0);
if (warp > 0) game.events.once('ready', () => setTimeout(() => {
  game.loop.stop(); let t = performance.now();
  for (let i = 0; i < warp; i++) { t += 1000 / 60; try { game.step(t, 1000 / 60); } catch (e) { document.title = 'ERR ' + (e as Error).message; console.error(e); break; } }
  document.title = (document.title.startsWith('ERR') ? document.title : 'warped');
}, 300));
window.addEventListener('error', (e) => { document.title = 'ERR ' + e.message; });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* офлайн-кэш недоступен */ }); });
}
