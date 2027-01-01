import { SHAPES } from './shapes.js';
// Datenmodell der Raketen, Standard-Sortiment und Textbeschreibung → Effekt
export const EFFECTS = { keiner: 'Ruhig leuchten', funkeln: 'Funkeln', strobe: 'Flackern (Strobe)', knistern: 'Knistern', geist: 'Farbwelle (Geist)', titan: 'Titan (weißglühend)' };
export const MOTIONS = { normal: 'Normal', schweben: 'Schweben', implosion: 'Zusammenziehen', wirbel: 'Wirbeln', puls: 'Pulsieren', schwarm: 'Schwärmen (Fische)' };
export const ORIGINS = { zentrum: 'Neue Explosion in der Mitte', sterne: 'Jeder Stern explodiert erneut', verwandeln: 'Sterne formen sich um' };
/** Wie ein Schriftzug oder Bild entsteht */
export const AUFBAU = { zusammen: 'Eine Explosion', teile: 'Nacheinander aus einer Rakete', raketen: 'Mehrere kleine Raketen' };
export const FOLGE = { links: 'Von links nach rechts', rechts: 'Von rechts nach links', mitte: 'Aus der Mitte', zufall: 'Durcheinander' };
export const SOUNDS = { donner: 'Donnerschlag', gross: 'Groß', mittel: 'Mittel', klein: 'Klein', sog: 'Sog, dann Knall', still: 'Lautlos' };
export const MODELS = { classic: 'Klassiker', premium: 'Premium', kugel: 'Kugelbombe', sputnik: 'Sputnik', zepter: 'Zepter' };
export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'W', 'E', 'R', 'T', 'Z', 'U', 'I', 'O', 'P'];
const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d);
const pick = (v, map, d) => (Object.hasOwn(map, v) ? v : d);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
export const newId = () => 'r' + Math.random().toString(36).slice(2, 9);
export function normalizeStage(s = {}, i = 0) {
  const c = Array.isArray(s.colors) ? s.colors : [];
  const pts = Array.isArray(s.points) ? s.points.filter((p) => Array.isArray(p) && p.every(Number.isFinite) && (p.length === 2 || p.length === 5)).slice(0, 900) : null;
  const o = { delay: i ? num(s.delay, 0.1, 4, 1.2) : 0, origin: i ? pick(s.origin, ORIGINS, 'zentrum') : 'zentrum', shape: pick(s.shape, SHAPES, 'kugel'), count: Math.round(num(s.count, 20, 700, 260)), size: num(s.size, 10, 130, 60), life: num(s.life, 0.4, 7, 2.6),
    colors: [hex(c[0], '#ff5533'), hex(c[1], hex(c[0], '#ff5533'))], trail: num(s.trail, 0, 1, 0.35), gravity: num(s.gravity, 0, 1.5, 0.5), effect: pick(s.effect, EFFECTS, 'keiner'), motion: pick(s.motion, MOTIONS, 'normal'), sound: pick(s.sound, SOUNDS, i ? 'mittel' : 'gross') };
  if (pts?.length) o.points = pts; if (typeof s.text === 'string') o.text = s.text.slice(0, 14);
  if (o.shape === 'text' && Array.isArray(s.schnitte)) { const c = s.schnitte.filter(Number.isFinite).slice(0, 13); if (c.length) o.schnitte = c; }
  if (s.streuung > 0) o.streuung = num(s.streuung, 0, 1, 0); if (pick(s.aufbau, AUFBAU, 'zusammen') !== 'zusammen') Object.assign(o, { aufbau: s.aufbau, folge: pick(s.folge, FOLGE, 'links'), abstand: num(s.abstand, 0, 0.8, 0.16), teile: Math.round(num(s.teile, 1, 12, 1)), bunt: !!s.bunt });
  if (o.shape === 'punkte' && !o.points) o.shape = 'kugel';
  return o;
}
export function normalizeRocket(r = {}) {
  const st = Array.isArray(r.stages) && r.stages.length ? r.stages.slice(0, 5) : [{}];
  const tempo = num(r.tempo, 0.5, 2.5, 1);
  return { ...(tempo !== 1 ? { tempo } : {}), id: typeof r.id === 'string' ? r.id.slice(0, 20) : newId(), name: String(r.name || 'Neue Rakete').slice(0, 28), key: KEYS.includes(r.key) ? r.key : '', model: pick(r.model, MODELS, 'premium'), color: hex(r.color, '#d8261c'),
    height: num(r.height, 70, 190, 125), whistle: !!r.whistle, tail: hex(r.tail, '#ffc46b'), custom: !!r.custom, prompt: String(r.prompt || '').slice(0, 600), stages: st.map(normalizeStage) };
}
const D = [
  { id: 'weide', name: 'Goldweide', key: '1', model: 'classic', color: '#c98a1b', height: 135, stages: [{ shape: 'weide', count: 76, size: 88, life: 5.2, colors: ['#ffd27a', '#ff9a2e'], trail: 1, gravity: 0.75, sound: 'gross' }] },
  { id: 'chrys', name: 'Blutmond', key: '2', model: 'premium', color: '#c4161c', height: 130, stages: [{ shape: 'doppelkugel', count: 124, size: 82, life: 2.9, colors: ['#ff2a1a', '#3f7bff'], trail: 0.4, sound: 'gross' }] },
  { id: 'herz', name: 'Herzschlag', key: '3', model: 'kugel', color: '#d81b60', height: 118, stages: [{ shape: 'herz', count: 240, size: 50, life: 3.2, colors: ['#ff2f6d', '#ff86b0'], trail: 0.15, gravity: 0.15, motion: 'puls', sound: 'mittel' }] },
  { id: 'saturn', name: 'Saturn', key: '4', model: 'sputnik', color: '#1f5fd0', height: 128, stages: [{ shape: 'saturn', count: 420, size: 62, life: 2.9, colors: ['#39a0ff', '#ffd9a0'], trail: 0.22, gravity: 0.3, sound: 'gross' }] },
  { id: 'strobe', name: 'Eisgewitter', key: '5', model: 'premium', color: '#8fb8d8', height: 130, whistle: true, stages: [{ shape: 'kugel', count: 230, size: 82, life: 4.2, colors: ['#eef6ff', '#bcdcff'], trail: 0, gravity: 0.35, effect: 'strobe', sound: 'mittel' }] },
  { id: 'palme', name: 'Königspalme', key: '6', model: 'classic', color: '#1f8a3c', height: 122, stages: [{ shape: 'palme', count: 96, size: 76, life: 3.8, colors: ['#ffe2a0', '#48ff6a'], trail: 1, gravity: 0.95, sound: 'gross' }] },
  { id: 'drachenei', name: 'Drachenei', key: '7', model: 'kugel', color: '#7a2fbf', height: 124, stages: [{ shape: 'kugel', count: 104, size: 74, life: 2.4, colors: ['#ff9a3d', '#ffe9b8'], trail: 0.3, effect: 'knistern', sound: 'gross' }] },
  { id: 'falter', name: 'Nachtfalter', key: '8', model: 'zepter', color: '#6a34d6', height: 120, stages: [{ shape: 'schmetterling', count: 420, size: 52, life: 3, colors: ['#a45bff', '#39e6ff'], trail: 0.12, gravity: 0.12, sound: 'mittel' }] },
  { id: 'galaxie', name: 'Spiralnebel', key: '9', model: 'sputnik', color: '#153b8f', height: 132, stages: [{ shape: 'galaxie', count: 520, size: 74, life: 4.4, colors: ['#8fd0ff', '#ff6bd6'], trail: 0.3, gravity: 0.08, motion: 'wirbel', effect: 'funkeln', sound: 'sog' }] },
  { id: 'phoenix', name: 'Phönix', key: '0', model: 'zepter', color: '#e25210', height: 130, stages: [{ shape: 'kugel', count: 340, size: 62, life: 2, colors: ['#ff6a1f', '#ff2a10'], trail: 0.5, gravity: 0.1, motion: 'implosion', sound: 'gross' }, { delay: 1.7, origin: 'verwandeln', shape: 'schmetterling', count: 420, size: 72, life: 3.2, colors: ['#ffe08a', '#ff5a1a'], trail: 0.45, gravity: 0.2, sound: 'donner' }] },
  { id: 'kaskade', name: 'Kettenreaktion', key: 'Q', model: 'kugel', color: '#0f8f86', height: 138, stages: [{ shape: 'kugel', count: 90, size: 62, life: 1.2, colors: ['#ffffff', '#6fffe0'], trail: 0.8, gravity: 0.3, sound: 'mittel' }, { delay: 1, origin: 'sterne', shape: 'kugel', count: 270, size: 28, life: 1.7, colors: ['#36ffd0', '#2f7bff'], trail: 0.25, sound: 'gross' }, { delay: 0.9, origin: 'zentrum', shape: 'ring', count: 260, size: 100, life: 2, colors: ['#ffffff', '#ffcf5a'], trail: 0.3, effect: 'strobe', gravity: 0.1, sound: 'donner' }] },
  { id: 'quanten', name: 'Quantenblüte', key: 'W', model: 'premium', color: '#e0457b', height: 126, stages: [{ shape: 'kugel', count: 420, size: 58, life: 1.6, colors: ['#ff4fa3', '#ff4fa3'], trail: 0.2, gravity: 0, sound: 'mittel' }, { delay: 1.2, origin: 'verwandeln', shape: 'wuerfel', count: 420, size: 78, life: 1.7, colors: ['#4fd8ff', '#4fd8ff'], trail: 0.15, gravity: 0, motion: 'wirbel', sound: 'sog' }, { delay: 1.4, origin: 'verwandeln', shape: 'stern', count: 420, size: 88, life: 2.4, colors: ['#ffffff', '#ffe27a'], trail: 0.2, gravity: 0.2, effect: 'strobe', sound: 'donner' }] },
];
export const DEFAULTS = D.map(normalizeRocket);
export const KOMODO = { id: 'komodo', name: 'KOMODO 6000', key: 'K', model: 'komodo', color: '#1d6b3c', height: 205, whistle: false, tail: '#7dff9a', stages: [
  { delay: 0, origin: 'zentrum', shape: 'kugel', count: 620, size: 175, life: 6.8, colors: ['#fff3d0', '#ffb03a'], trail: 1, gravity: 0.6, effect: 'funkeln', motion: 'normal', sound: 'still' },
  { delay: 0.05, origin: 'zentrum', shape: 'ring', count: 420, size: 230, life: 2.4, colors: ['#ffffff', '#9fd8ff'], trail: 0.35, gravity: 0, effect: 'keiner', motion: 'normal', sound: 'still' },
  { delay: 2.6, origin: 'zentrum', shape: 'kugel', count: 700, size: 135, life: 4.6, colors: ['#7dff9a', '#ffe08a'], trail: 0.25, gravity: 0.4, effect: 'strobe', motion: 'normal', sound: 'donner' },
  { delay: 1.6, origin: 'zentrum', shape: 'weide', count: 420, size: 150, life: 4, colors: ['#ffb84a', '#ff5a1a'], trail: 0.6, gravity: 0.7, effect: 'knistern', motion: 'normal', sound: 'gross' }] };

// ---- Beschreibung in Worten → Rakete (läuft komplett lokal, dient auch als Rückfallebene)
const COL = [[/hellblau|himmelblau|eis/, '#8fd6ff'], [/türkis|cyan|petrol/, '#2fe6d8'], [/dunkelblau|blau/, '#2f6bff'], [/hellgrün|limette|neongrün/, '#9dff3c'], [/grün|smaragd|gift/, '#2dff62'], [/rosa|pink|magenta/, '#ff4fa3'], [/lila|violett|purpur/, '#a04bff'], [/orange|feuer|lava|glut/, '#ff7a1f'], [/gold|gelb|sonne/, '#ffc84a'], [/silber|weiß|weiss|diamant|blitz/, '#f4f8ff'], [/rot|blut|rubin/, '#ff2a1f']];
const SH = [['herz', /herz/], ['schmetterling', /schmetterling|falter|flügel|vogel|phönix/], ['smiley', /smiley|gesicht|grins/], ['saturn', /saturn|planet/], ['galaxie', /galaxie|nebel|universum|milchstra/], ['spirale', /spiral|strudel|schnecke/], ['helix', /helix|dna/], ['wuerfel', /würfel|quadrat|kubus/], ['palme', /palme/], ['weide', /weide|regen|wasserfall|vorhang|trauer/], ['krone', /krone|fontäne|vulkan/], ['ring', /ring\b|ringe|kreis|schockwelle/], ['stern', /\bstern\b|sternform/], ['doppelkugel', /doppelkugel|kern/], ['kugel', /kugel|ball|chrysantheme|explosion|blume|blüte/]];
// Englische Beschreibungen: bekannte Wörter werden in die deutschen Schlüsselwörter übersetzt, der Rest fällt weg („rotate“ darf nicht als „rot“ gelten)
const ENGL = { 'light blue': 'hellblau', 'sky blue': 'himmelblau', 'ice blue': 'hellblau', ice: 'eis', turquoise: 'türkis', teal: 'türkis', cyan: 'cyan', 'dark blue': 'dunkelblau', blue: 'blau', 'light green': 'hellgrün', 'lime green': 'hellgrün', 'neon green': 'neongrün', lime: 'limette', green: 'grün', emerald: 'smaragd', pink: 'pink', magenta: 'magenta', rose: 'rosa', purple: 'lila', violet: 'violett', orange: 'orange', fire: 'feuer', fiery: 'feuer', lava: 'lava', gold: 'gold', golden: 'gold', yellow: 'gelb', silver: 'silber', white: 'weiß', diamond: 'diamant', red: 'rot', blood: 'blut', ruby: 'rubin', colorful: 'bunt', colourful: 'bunt', rainbow: 'regenbogen', multicolored: 'bunt',
  heart: 'herz', hearts: 'herz', butterfly: 'schmetterling', butterflies: 'schmetterling', moth: 'falter', wings: 'flügel', bird: 'vogel', phoenix: 'phönix', smiley: 'smiley', face: 'gesicht', grin: 'grins', saturn: 'saturn', planet: 'planet', galaxy: 'galaxie', nebula: 'nebel', universe: 'universum', 'milky way': 'milchstraße', spiral: 'spirale', vortex: 'strudel', helix: 'helix', dna: 'dna', cube: 'würfel', square: 'quadrat', palm: 'palme', 'palm tree': 'palme', willow: 'weide', rain: 'regen', waterfall: 'wasserfall', curtain: 'vorhang', crown: 'krone', fountain: 'fontäne', volcano: 'vulkan', ring: 'ring', rings: 'ringe', circle: 'kreis', shockwave: 'schockwelle', star: 'stern', 'star shape': 'sternform', core: 'kern', ball: 'ball', sphere: 'kugel', explosion: 'explosion', explodes: 'explosion', explode: 'explosion', flower: 'blume', blossom: 'blüte', chrysanthemum: 'chrysantheme',
  huge: 'riesig', giant: 'gigantisch', gigantic: 'gigantisch', massive: 'massiv', enormous: 'enorm', mega: 'mega', big: 'groß', large: 'groß', strong: 'stark', small: 'klein', little: 'klein', tiny: 'winzig', delicate: 'zart', slow: 'langsam', slowly: 'langsam', long: 'lange', forever: 'ewig', hangs: 'hängt', hanging: 'hängt', 'builds up': 'baut sich auf', short: 'kurz', quick: 'schnell', quickly: 'schnell', fast: 'schnell', turns: 'verwandelt', turn: 'verwandelt', transforms: 'verwandelt', transform: 'verwandelt', becomes: 'wird zu', become: 'wird zu', morphs: 'verwandelt', morph: 'verwandelt', form: 'formen', forms: 'formen', 'each star': 'jeder', 'every star': 'jeder', each: 'jeder', every: 'jeder', 'all stars': 'alle sterne', 'chain reaction': 'kettenreaktion', splits: 'teilt', split: 'teilt', fragments: 'splitter',
  flicker: 'flacker', flickers: 'flacker', flickering: 'flacker', strobe: 'strobe', blink: 'blink', blinks: 'blink', blinking: 'blink', flash: 'blitz', flashes: 'blitz', flashing: 'blitz', lightning: 'blitz', crackle: 'knister', crackles: 'knister', crackling: 'knister', sparkle: 'funkel', sparkles: 'funkel', sparkling: 'funkel', glitter: 'glitter', glittering: 'glitter', shrinks: 'schrumpf', shrink: 'schrumpf', implode: 'implo', implodes: 'implo', contracts: 'zusammenzieh', spin: 'dreh', spins: 'dreh', spinning: 'dreh', rotate: 'dreh', rotates: 'dreh', rotating: 'dreh', swirl: 'wirbel', swirls: 'wirbel', swirling: 'wirbel', pulse: 'pulsier', pulses: 'pulsier', pulsing: 'pulsier', beats: 'pocht', beating: 'pocht', float: 'schweb', floats: 'schweb', floating: 'schweb', hover: 'schweb', hovers: 'schweb', weightless: 'schwerelos', freeze: 'einfrier', freezes: 'einfrier', frozen: 'einfrier', trail: 'schweif', trails: 'schweif', quiet: 'leise', silent: 'lautlos', silently: 'lautlos', bang: 'knall', thunder: 'donner', brutal: 'brutal', powerful: 'gewaltig', whistle: 'pfeif', whistles: 'pfeif', whistling: 'pfeif', howling: 'heul', screaming: 'kreisch',
  'and then': 'dann', then: 'dann', afterwards: 'danach', 'after that': 'danach', 'in the end': 'am ende', 'at the end': 'am ende', finally: 'zuletzt', later: 'später', again: 'nochmal' };
const ENGL_RE = new RegExp('\\b(' + Object.keys(ENGL).sort((a, b) => b.length - a.length).join('|') + ')\\b|[.,;]|→|->', 'g');
const ausEnglisch = (s) => { let n = 0; const w = (s.match(ENGL_RE) || []).map((x) => (ENGL[x] ? (n++, ENGL[x]) : x)); return n ? w.join(' ').replace(/ ([.,;])/g, '$1') : null; };
export function parsePrompt(text, sprache = 'de') {
  const roh = text.toLowerCase().replace(/\s+/g, ' '), t = ' ' + ((sprache === 'en' && ausEnglisch(roh)) || roh) + ' ';
  const parts = t.split(/(?:[.,;]| und)?\s(?:und dann|dann|danach|anschließend|daraufhin|im nachhinein|nachträglich|später|zum schluss|am ende|zuletzt|zweite stufe|dritte stufe|nochmal|noch mal|erneut)\s|→|->/).map((s) => s.trim()).filter((s) => s.length > 2);
  let last = ['#ff5a2a', '#ffc84a'];
  const stages = (parts.length ? parts : [t]).slice(0, 5).map((p, i) => {
    const cols = COL.map(([re, c]) => [p.search(re), c]).filter((x) => x[0] >= 0).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (/bunt|regenbogen/.test(p)) cols.push('#ff3b6b', '#3bd0ff');
    if (cols.length) last = [cols[0], cols[1] || cols[0]];
    const shape = SH.find(([, re]) => re.test(p))?.[0] || (i ? 'ring' : 'kugel');
    const big = /riesig|gigantisch|gewaltig|fett|mega|massiv|enorm/.test(p) ? 1.45 : /groß|gross|stark/.test(p) ? 1.2 : /klein|winzig|zart/.test(p) ? 0.6 : 1;
    const slow = /langsam|lange|ewig|hängt|baut sich auf|aufbau/.test(p) ? 1.6 : /kurz|schnell|zack/.test(p) ? 0.6 : 1;
    const morph = /verwandel|formen|wird zu|werden zu|morph|umform/.test(p), each = /jeder|jede|alle sterne|einzeln|kettenreaktion|splitter|teilt/.test(p);
    return { shape, delay: 1.3 * (slow > 1 ? 1.3 : 1), origin: morph ? 'verwandeln' : each ? 'sterne' : 'zentrum', count: each ? 480 : 340, size: Math.min(130, 62 * big * (each ? 0.45 : 1)), life: Math.min(7, 2.6 * slow), colors: last,
      effect: /flacker|strobe|blink|blitz/.test(p) ? 'strobe' : /knister|prassel|crackl/.test(p) ? 'knistern' : /funkel|glitzer|glitter/.test(p) ? 'funkeln' : 'keiner',
      motion: /zusammenzieh|implo|schrumpf|sog/.test(p) ? 'implosion' : /wirbel|dreh|rotier|strudel/.test(p) ? 'wirbel' : /pulsier|atme|schlägt|pocht/.test(p) ? 'puls' : /schweb|schwerelos|bleibt stehen|einfrier/.test(p) ? 'schweben' : 'normal',
      trail: /schweif|spur|weide|regen/.test(p) ? 0.95 : shape === 'palme' || shape === 'weide' ? 0.9 : 0.3, gravity: /schweb|schwerelos/.test(p) ? 0 : shape === 'weide' ? 0.8 : 0.35, sound: /leise|lautlos|still/.test(p) ? 'still' : /donner|knall|brutal|fett|gewaltig|riesig/.test(p) ? 'donner' : i ? 'mittel' : 'gross' };
  });
  return normalizeRocket({ name: text.trim().split(/[.,;]/)[0].slice(0, 26) || (sprache === 'en' ? 'Prompt rocket' : 'Prompt-Rakete'), color: stages[0].colors[0], prompt: text, custom: true, whistle: /pfeif|heul|kreisch/.test(t), stages });
}
