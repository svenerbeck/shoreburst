// Pyrotechnik neben den großen Raketen: Bodeneffekte und kleine Raketen. Reine Daten (auch in Node nutzbar).
import { normalizeRocket } from './rockets.js';
export const GROUND = [
  { id: 'f_gold', key: 'A', name: 'Goldfontäne', type: 'fontaene', h: 27, dur: 4, colors: ['#ffc65a', '#ff8a2a'] },
  { id: 'f_silber', key: 'S', name: 'Silberfontäne', type: 'fontaene', h: 32, dur: 3, colors: ['#f4f8ff', '#a9c8ff'] },
  { id: 'f_farbe', key: 'D', name: 'Farbfontäne', type: 'fontaene', h: 23, dur: 3, colors: ['#ff3b7a', '#7a4bff'] },
  { id: 'komet', key: 'F', name: 'Komet', type: 'komet', h: 62, dur: 1.5, colors: ['#ffd27a', '#ffb04a'] },
  { id: 'mine', key: 'G', name: 'Feuertopf', type: 'mine', h: 38, dur: 1.7, colors: ['#ff5a2a', '#ffd27a'] },
  { id: 'blinkmine', key: 'Y', name: 'Blitztopf', type: 'mine', h: 44, dur: 2.2, strobe: true, colors: ['#ffffff', '#cfe6ff'] },
  { id: 'wasserfall', key: 'X', name: 'Wasserfall', type: 'wasserfall', h: 16, dur: 7, colors: ['#fff0c8', '#ffc25a'] },
  { id: 'roemisch', key: 'J', name: 'Römisches Licht', type: 'roemisch', h: 46, dur: 3.2, shots: 8, colors: ['#ff4a3a', '#4affb0'] },
  { id: 'flamme', key: 'L', name: 'Flammenstoß', type: 'flamme', h: 15, dur: 0.7, colors: ['#ff9a2a', '#ff3a08'] },
  { id: 'salutkette', key: '', name: 'Salutkette', type: 'salutkette', h: 34, dur: 1.2, shots: 8, colors: ['#ffffff', '#fff0d0'] },
  { id: 'sonnenrad', key: '', name: 'Sonnenrad', type: 'rad', h: 11, dur: 5, colors: ['#ffd98a', '#ff7a3a'] },
  { id: 'vulkan', key: '', name: 'Vulkan', type: 'fontaene', h: 42, dur: 6, crackle: true, colors: ['#ffb23a', '#ff4a10'] },
  { id: 'bengal', key: '', name: 'Bengalfeuer', type: 'bengal', h: 8, dur: 7, colors: ['#ff2a2a', '#ff2a2a'] },
  { id: 'wirbel', key: '', name: 'Kreiselschwärmer', type: 'wirbel', h: 48, dur: 2.2, colors: ['#e8f4ff', '#8fd0ff'] },
  { id: 'lanzen', key: '', name: 'Lichterbild Herz', type: 'lanzen', h: 16, dur: 7, colors: ['#ff3a5a', '#ffd0a0'] },
];
const mini = (r) => ({ ...normalizeRocket({ model: 'classic', height: 70, ...r }), key: r.key, h: r.h, mini: true });
export const MINIS = [
  mini({ id: 'm_pfeife', key: 'V', name: 'Heuler', h: 62, color: '#c9ccd2', whistle: true, tail: '#dfe8ff', stages: [{ shape: 'kugel', count: 70, size: 14, life: 1.1, colors: ['#ffffff', '#ffe9b0'], trail: 0.1, gravity: 0.5, sound: 'klein' }] }),
  mini({ id: 'm_stern', key: 'B', name: 'Sternchen', h: 68, color: '#d6483a', stages: [{ shape: 'kugel', count: 110, size: 20, life: 1.5, colors: ['#ff4a6a', '#ffb0c0'], trail: 0.15, gravity: 0.5, sound: 'klein' }] }),
  mini({ id: 'm_knister', key: 'N', name: 'Knisterchen', h: 74, color: '#d09a2e', stages: [{ shape: 'kugel', count: 90, size: 21, life: 1.6, colors: ['#ffc45a', '#fff0c8'], trail: 0.25, gravity: 0.5, effect: 'knistern', sound: 'klein' }] }),
  mini({ id: 'm_blitz', key: 'M', name: 'Blitzknaller', h: 82, color: '#e8ebf2', stages: [{ shape: 'kugel', count: 60, size: 12, life: 0.45, colors: ['#ffffff', '#dfe9ff'], trail: 0, gravity: 0.2, sound: 'donner' }] }),
];
// Große Bomben nur für die Show (stehen nicht auf dem Ponton)
const bombe = (r) => normalizeRocket({ model: 'kugel', color: '#3a3f4a', height: 140, ...r });
export const BOMBEN = [
  { id: 'b_kamuro', name: 'Kamuro-Krone', height: 165, stages: [{ shape: 'kugel', count: 84, size: 104, life: 6.2, colors: ['#ffe0a0', '#ffb040'], trail: 1, gravity: 0.85, effect: 'funkeln', sound: 'gross' }] },
  { id: 'b_peonie', name: 'Päonie', stages: [{ shape: 'kugel', count: 170, size: 84, life: 2.2, colors: ['#ff3a8a', '#8a4bff'], trail: 0, gravity: 0.5, sound: 'gross' }] },
  { id: 'b_dahlie', name: 'Dahlie', stages: [{ shape: 'kugel', count: 58, size: 104, life: 2.8, colors: ['#ffffff', '#3dffa0'], trail: 0.92, effect: 'titan', gravity: 0.5, sound: 'gross' }] },
  { id: 'b_pferd', name: 'Pferdeschweif', height: 170, stages: [{ shape: 'weide', count: 120, size: 42, life: 5.6, colors: ['#ffd890', '#ffa03a'], trail: 1, gravity: 1.5, sound: 'mittel' }] },
  { id: 'b_crossette', name: 'Crossette', stages: [{ shape: 'kugel', count: 40, size: 66, life: 1.1, colors: ['#ffffff', '#9fd8ff'], trail: 0.9, gravity: 0.3, sound: 'mittel' }, { delay: 0.95, origin: 'sterne', shape: 'kreuz', count: 72, size: 32, life: 1.3, colors: ['#9fd8ff', '#ffffff'], trail: 0.8, gravity: 0.3, effect: 'knistern', sound: 'mittel' }] },
  { id: 'b_geist', name: 'Geisterbombe', stages: [{ shape: 'kugel', count: 230, size: 90, life: 4, colors: ['#39c8ff', '#ff4ad0'], trail: 0, gravity: 0.25, effect: 'geist', sound: 'gross' }] },
  { id: 'b_fische', name: 'Fischschwarm', stages: [{ shape: 'kugel', count: 70, size: 46, life: 2.6, colors: ['#e8f4ff', '#6fd8ff'], trail: 0.22, gravity: 0.3, motion: 'schwarm', sound: 'mittel' }] },
  { id: 'b_brokat', name: 'Brokat mit Kern', stages: [{ shape: 'doppelkugel', count: 96, size: 94, life: 4.4, colors: ['#ffcf7a', '#4affc8'], trail: 0.85, gravity: 0.6, sound: 'gross' }] },
  { id: 'b_salut', name: 'Titansalut', height: 150, stages: [{ shape: 'kugel', count: 220, size: 34, life: 0.6, colors: ['#ffffff', '#ffffff'], trail: 0.1, gravity: 0.2, sound: 'donner' }] },
  { id: 'b_tausend', name: 'Tausendblütler', stages: [{ shape: 'kugel', count: 24, size: 80, life: 0.8, colors: ['#ffe0b0', '#ffe0b0'], trail: 0.2, gravity: 0.2, sound: 'klein' }, { delay: 0.75, origin: 'sterne', shape: 'kugel', count: 290, size: 24, life: 1.6, colors: ['#ff5a9a', '#ffd25a'], trail: 0.05, gravity: 0.4, sound: 'gross' }] },
  { id: 'b_wechsel', name: 'Farbwechsler', stages: [{ shape: 'kugel', count: 130, size: 86, life: 3, colors: ['#2affb0', '#ff3a3a'], trail: 0.05, gravity: 0.4, sound: 'gross' }] },
  { id: 'b_diadem', name: 'Diadem', height: 160, stages: [{ shape: 'krone', count: 220, size: 90, life: 4.6, colors: ['#fff0d0', '#ffc050'], trail: 0.9, gravity: 0.9, effect: 'strobe', sound: 'gross' }] },
].map((b) => ({ ...bombe(b), bombe: true }));
export const PYRO = new Map([...GROUND, ...MINIS, ...BOMBEN].map((e) => [e.id, e]));
// Beschallung: vier Türme am Ufer, zwei Verzögerungstürme hinten (elektronisch auf die vorderen abgestimmt)
export const SPEAKERS = [{ x: -62, y: 7.5, z: -27 }, { x: -21, y: 7.5, z: -27 }, { x: 21, y: 7.5, z: -27 }, { x: 62, y: 7.5, z: -27 }, { x: -42, y: 7, z: 11, delay: true }, { x: 42, y: 7, z: 11, delay: true }];
/** Effektarten für die Ablage: Name, Zeichen und was dazugehört. Die Reihenfolge ist auch die Sortierung */
const SCHUSS = new Set(['komet', 'mine', 'roemisch', 'flamme', 'salutkette', 'wirbel']);
export const ARTEN = {
  raketen: { name: 'Raketen', bild: 'M12 3c3 2.5 4 6 4 9l-1 4H9l-1-4c0-3 1-6.5 4-9zM8 12l-3 4v3l4-3M16 12l3 4v3l-4-3M12 18v3' }, eigene: { name: 'Eigene Raketen', bild: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3' },
  bomben: { name: 'Kugelbomben', bild: 'M12 8V3M12 21v-5M8 12H3M21 12h-5M9 9L5.5 5.5M18.5 18.5L15 15M15 9l3.5-3.5M5.5 18.5L9 15' }, mini: { name: 'Kleine Raketen', bild: 'M12 4l2.5 4v5h-5V8zM12 13v8' },
  boden: { name: 'Fontänen und Bodenfeuerwerk', bild: 'M8 20h8M12 20V4M12 13c-1-4-3-6-6-6M12 13c1-4 3-6 6-6' }, schuss: { name: 'Kometen, Töpfe und Salven', bild: 'M4 20l9.5-10.5M9 20l6.5-7.5M17 4.5a2.8 2.8 0 1 0 .01 0z' } };
export const effektart = (r) => (r.id === 'komodo' || r.bombe ? 'bomben' : r.mini ? 'mini' : r.type ? (SCHUSS.has(r.type) ? 'schuss' : 'boden') : r.custom ? 'eigene' : 'raketen');
