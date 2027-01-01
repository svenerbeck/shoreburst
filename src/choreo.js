// Choreografie: macht aus der Musikanalyse (beats.js) und einem Regieplan taktgenaue Zündungen.
// Ablauf: Abschnitte → Phrasen zu 4 Takten → Figuren → Bühne (prüft alle Grenzen) → Cue[]. Rein und deterministisch.
import { rng } from './shapes.js';
import { GROUND, MINIS, BOMBEN } from './pyro.js';
import { recipe, kraft, effektton } from './blast.js';

export const LIMITS = { first: 1.6, firstKomodo: 2.5, bigAlive: 4, groundAlive: 24, burst: 12, burstLauf: 16, burstWindow: 0.5, komodoDark: 1.1, komodoRest: 4 };
export const KOMODO_LIFE = 8.3; // Leuchtdauer aller vier Stufen
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
const HEX = /^#[0-9a-f]{6}$/i;
const DURABLE = new Set(['fontaene', 'wasserfall', 'bengal', 'rad', 'lanzen']); // Brenndauer frei wählbar
const HIGH_GROUND = new Set(['komet', 'roemisch', 'wirbel', 'salutkette']); // reichen ins Mittelbild

/** Figurenrepertoire: Kurzbeschreibung (geht auch an die KI-Regie) */
export const FIGUREN = {
  stille: 'bewusste Dunkelheit, nichts zündet',
  einzelstimme: 'eine einzelne leise Fontäne in der Mitte, sparsamer Beginn',
  bengal: 'Bengalfeuer färben die Bühne, 2-4 Takte, ruhig',
  lanzenbild: 'brennendes Herz als Lichterbild am Boden, 3-4 Takte, höchstens einmal',
  wasserfall: 'Funkenvorhang über die ganze Breite, 2-4 Takte, ruhig',
  sonnenraeder: 'drehende Räder außen, 2 Takte',
  vulkane: 'hohe knisternde Fontänen, 2 Takte, kräftig',
  lauf_innen: 'Fontänen laufen synchron von beiden Seiten in die Mitte',
  lauf_aussen: 'Fontänen laufen aus der Mitte nach außen',
  welle: 'Kometen als Welle über die Bühne, richtung links|rechts',
  frage_antwort: 'links ruft auf 1 und 2, rechts antwortet auf 3 und 4',
  kometenfaecher: 'Kometen fächern im gestaffelten Winkel aus der Mitte auf',
  kreuzkometen: 'Kometen kreuzen sich von beiden Seiten',
  treppe: 'kleine Raketen, deren Höhe der Melodie folgt',
  kanon: 'Paare kleiner Raketen wandern mit der Melodie, je Schlag ein Echo weiter außen',
  akzentsalve: 'symmetrischer Schlag: Feuertöpfe, Kometen und kleine Raketen auf 1, Echo auf 3',
  teppich: 'Fontänenteppich im Puls, gerade und ungerade Plätze im Wechsel',
  heuler_schwarm: 'pfeifende Raketen mit immer kürzeren Abständen, für den Aufbau',
  topf_kick: 'Feuertöpfe auf den Bassschlägen',
  flammen_kick: 'Flammenstöße auf den Bassschlägen',
  glitzer_hihat: 'hoch oben knisternde und blitzende Punkte auf den hellen Schlägen',
  roemisch: 'Römische Lichter gegenläufig geneigt, 2 Takte',
  salutwirbel: 'Salutketten als Trommelwirbel, letzter Takt vor dem Drop',
  kreisel: 'Kreiselschwärmer symmetrisch auf 1 und 3',
  signatur: 'Fontänenlauf in die Mitte auf 1, kleine Raketen auf 2 und 3, große Rakete auf der nächsten 1',
  batterie_rechts: 'Batterie: 12-14 Kometen, Feuertöpfe oder kleine Raketen im Sechzehntel von links nach rechts über die ganze Breite, dann genau auf der nächsten 1 eine große Rakete',
  batterie_links: 'Batterie von rechts nach links, große Rakete auf der nächsten 1',
  batterie_innen: 'Batterie paarweise von außen in die Mitte, große Rakete auf der nächsten 1',
  batterie_aussen: 'Batterie paarweise aus der Mitte nach außen, große Rakete auf der nächsten 1',
  batterie_zickzack: 'Batterie hin und zurück, große Rakete auf der nächsten 1',
  batterie_doppel: 'zwei gegenläufige Batterien, große Rakete auf der nächsten 1',
  batterie_treppe: 'Batterie als steigende Treppe, große Rakete auf der nächsten 1',
  bombe: 'eine große Rakete auf 1',
  solo: 'ein besonderes Bild (Herz, Saturn, mehrstufig) allein am freien Himmel, 2 Takte',
  grossakkord: 'zwei bis drei große Raketen gleichzeitig, symmetrisch',
  pendel: 'große Raketen links auf 1 und rechts auf 3',
  weidenvorhang: 'lang hängende goldene Weiden, ruhig',
  salutschlag: 'Titansalute als Schlag, nur für Drop oder Schluss',
  finale: 'Verdichtung auf allen Ebenen, nur für die letzten Takte',
};
const HIMMEL = new Set(['bombe', 'solo', 'grossakkord', 'pendel', 'weidenvorhang', 'salutschlag']);

// ---- Farbkonzepte (Haupt-, Neben-, Akzentfarbe) nach Stimmung
const PALETTEN = {
  ruhig: [['#ffc65a', '#ffe9b8', '#ff8a3a'], ['#8fc8ff', '#f4f8ff', '#4a6bff'], ['#b48cff', '#ffd0ea', '#6a7bff']],
  strophe: [['#2fe6d8', '#f4f8ff', '#2f7bff'], ['#ff5f9a', '#ffd27a', '#ff3b5a'], ['#6dff9a', '#ffe08a', '#1fd6b0'], ['#a45bff', '#39d6ff', '#ff6bd6']],
  aufbau: [['#ffb43a', '#fff0c8', '#ff5a1a'], ['#39a0ff', '#e8f4ff', '#a45bff'], ['#ff4a6a', '#ffd0a0', '#ffffff']],
  hoehepunkt: [['#ff2a1f', '#ffc84a', '#ffffff'], ['#ff3bb0', '#39d6ff', '#ffffff'], ['#2f6bff', '#ff6a2a', '#ffe9b8'], ['#2affa0', '#ffe27a', '#ff4a6a']],
  bruch: [['#5a7bff', '#bcdcff', '#a45bff'], ['#ff8ac0', '#ffe0f0', '#a47bff'], ['#dfe9ff', '#8fd6ff', '#5a7bff']],
  ausklang: [['#ffc65a', '#ffe9b8', '#ff9a2e'], ['#ffd890', '#f4f8ff', '#ffa03a']],
  finale: [['#ffc84a', '#fff4dc', '#ff3a1f']],
};
/** Die fünf Akte. Jeder Takt hat eine Rolle; sie legt hart fest, was dort zünden darf. */
export const AKT = { eroeffnung: 1, steigerung: 2, hoehe: 3, tal: 3, stufe: 4, klimax: 4, finale: 5, schluss: 5, nachbild: 5 };
const OHNE_GROSS = new Set(['eroeffnung', 'steigerung', 'tal', 'nachbild']);
const NUR_BRENNER = new Set(['eroeffnung', 'nachbild']); // nur Fontänen, Bengal, Räder, Lichterbild, Wasserfall
const LAEUFE = ['batterie_rechts', 'batterie_innen', 'batterie_links', 'batterie_treppe', 'batterie_aussen', 'batterie_doppel', 'batterie_zickzack'];
// Phrasen zu 4 Takten je Rolle und Stufe: je Takt [tragende Figur, Himmel?, Rhythmus?]; '' = nichts Neues, 'B' = Batterie mit Treffer auf der nächsten 1
const PHRASEN = {
  steigerung: [
    [[['kreuzkometen'], [''], ['lauf_innen'], ['']], [['lauf_aussen'], [''], ['kometenfaecher'], ['']]],
    [[['roemisch'], [''], ['treppe'], ['lauf_innen']], [['frage_antwort'], [''], ['kreisel'], ['treppe']]],
    [[['welle'], ['kanon'], ['frage_antwort'], ['signatur']], [['lauf_aussen'], ['treppe', null, 'topf_kick'], ['welle'], ['signatur']]],
  ],
  hoehe: [[
    [['kometenfaecher'], ['lauf_aussen', null, 'flammen_kick'], ['kreuzkometen', 'bombe'], ['B']],
    [['frage_antwort'], ['kanon', null, 'topf_kick'], ['', 'solo'], ['B']],
    [['welle'], ['kreuzkometen', null, 'flammen_kick'], ['treppe', 'bombe'], ['B']],
    [['vulkane'], ['frage_antwort', null, 'topf_kick'], ['', 'solo'], ['B']],
  ]],
  tal: [[
    [['wasserfall'], [''], ['treppe'], ['']],
    [['bengal'], [''], ['kanon'], ['']],
    [['lanzenbild'], [''], [''], ['treppe']],
    [['sonnenraeder'], ['treppe'], ['lauf_innen'], ['']],
  ]],
  stufe: [
    [[['lauf_innen'], ['treppe'], ['kreuzkometen'], ['kanon']], [['teppich'], ['treppe'], ['lauf_aussen'], ['kometenfaecher']]],
    [[['welle'], ['kanon', null, 'topf_kick'], ['lauf_innen'], ['B']], [['kreisel'], ['kometenfaecher'], ['frage_antwort', null, 'topf_kick'], ['B']]],
    [[['kreuzkometen', null, 'flammen_kick'], ['B'], ['frage_antwort', null, 'topf_kick'], ['B']], [['kometenfaecher', null, 'flammen_kick'], ['welle', 'solo'], ['vulkane'], ['B']]],
    [[['akzentsalve'], ['B'], ['kreuzkometen', null, 'flammen_kick'], ['B']], [['vulkane', null, 'flammen_kick'], ['B'], ['kometenfaecher', null, 'topf_kick'], ['B']]],
  ],
  klimax: [[
    [['akzentsalve', 'grossakkord'], ['B'], ['B'], ['B']], // Läufe hintereinander, jeder höher
    [['kreuzkometen', 'pendel', 'flammen_kick'], ['kometenfaecher', 'bombe', 'topf_kick'], ['welle', 'pendel', 'salutwirbel'], ['B']],
  ]],
};
const GEGEN = { links: 'rechts', rechts: 'links' };
const SPANNE = { bengal: 3, lanzenbild: 3, wasserfall: 3, sonnenraeder: 2, vulkane: 2, roemisch: 2, solo: 2 };

// ---- Eigenschaften der großen Raketen
const FIGUR_FORMEN = new Set(['herz', 'schmetterling', 'smiley', 'saturn', 'stern', 'wuerfel', 'helix', 'spirale', 'galaxie', 'punkte', 'text']);
/** Wie eine Rakete klingt: knall (1 = Bezugsbombe Königspalme), ton (Lautstärke des Knatterns), tonDauer in s, kreist (Spirale) */
export function klang(r) {
  let knall = 0, ton = 0, tonDauer = 0, kreist = false; (r.stages || []).forEach((s, i) => { const q = recipe(s, r.id + i).q, e = effektton(s, q); if (s.sound !== 'still') knall = Math.max(knall, kraft(q) / 0.84); if (e && e.laut > ton) { ton = e.laut; tonDauer = (s.life || 0) * (1.25 - e.von); kreist = e.dreh; } });
  return { knall, ton, tonDauer, kreist };
}
const klangText = (k) => `Knall ${k.knall < 0.3 ? 'leise' : k.knall < 0.75 ? 'mittel' : k.knall < 1.12 ? 'laut' : 'gewaltig'}` + (k.ton > 0.03 ? `, ${k.kreist ? 'kreisendes Knattern' : k.ton > 0.22 ? 'kräftiges Knattern' : k.ton > 0.14 ? 'Knistern' : 'leises Rieseln'} ${Math.round(k.tonDauer)} s` : '');
/** Leuchtdauer und Charakter einer Rakete aus ihren Stufen */
export function profile(r) {
  let at = 0, life = 0; const times = []; const st = r.stages || [];
  st.forEach((s, i) => { at += i ? s.delay || 0 : 0; times.push(at); life = Math.max(life, at + (s.life || 0)); });
  const last = st[st.length - 1] || {}, size = Math.max(10, ...st.map((s) => s.size || 0)), any = (f) => st.some(f);
  return { ...klang(r), life, times, size, figur: any((s) => FIGUR_FORMEN.has(s.shape)), bild: any((s) => s.points?.some?.((p) => p.length > 2)), multi: st.length > 1, glanz: any((s) => ['funkeln', 'strobe', 'knistern', 'geist', 'titan'].includes(s.effect)), haengt: any((s) => (s.trail >= 0.8 && s.life >= 3.5) || s.shape === 'weide'),
    salut: life < 1 && any((s) => s.sound === 'donner'), wucht: any((s) => s.sound === 'donner' || s.sound === 'gross'), bewegt: any((s) => s.motion && s.motion !== 'normal'), whistle: !!r.whistle, trail: last.trail || 0 };
}
const ROLLEN = {
  bombe: (p) => 1 + p.wucht * 0.5 + p.multi * 0.2 - p.figur * 1.6 - p.haengt * 0.6 - p.salut * 9,
  akkord: (p) => 1 + (p.life <= 3.3) * 1.4 + p.size / 90 - p.figur * 5 - p.multi * 1.4 - p.haengt - p.salut * 9,
  wucht: (p) => p.size / 45 + p.wucht + p.kreist * 0.6 - p.figur * 0.5 - p.haengt * 0.5 - p.salut * 9,
  solo: (p) => p.figur * 2.6 + p.multi * 1.4 + p.bild + p.bewegt * 0.6 - p.salut * 9,
  weich: (p) => p.haengt * 3 + p.life / 6 - p.multi - p.salut * 9 - p.figur,
  finale: (p) => (p.haengt && p.size >= 80) * 2.5 + p.glanz * 0.8 + p.size / 60 - p.figur * 2 - p.salut * 9,
  salut: (p) => (p.salut ? 5 : -99),
};

// Figuren mit eigenem Bewegungsbogen oder Dauerbrand; alle anderen zünden nur auf Einsätzen oder Taktanfängen
const OHNE_GRUND = new Set(['einzeln', 'eroeffnung', 'nachbild', 'bengal', 'lanzenbild', 'wasserfall', 'sonnenraeder', 'vulkane', 'lauf_innen', 'lauf_aussen', 'welle', 'kometenfaecher', 'signatur', 'salutwirbel', 'heuler_schwarm', 'finale', 'schluss', 'roemisch', 'solo']);
// ---- Bühne: nimmt Zündungen nur an, wenn alle Grenzen eingehalten sind
class Buehne {
  constructor(A, defs) { this.dur = A.duration; this.defs = defs; this.cues = []; this.dark = []; this.solo = []; this.lauf = new Set(); this.grund = new Map(); this.tor = () => true; }
  span(c) { return c.id === 'komodo' ? KOMODO_LIFE : this.defs.get(c.id).kind === 'boden' ? (c.dur ?? this.defs.get(c.id).e.dur) : this.defs.get(c.id).p.life; }
  /** Dauer kürzen statt verwerfen, wo die Physik es erlaubt */
  fit(c) {
    const d = this.defs.get(c.id); if (d?.kind !== 'boden' || !DURABLE.has(d.e.type)) return c;
    let end = Math.min(c.t + this.span(c), this.dur - 0.05); for (const w of this.dark) if (c.t < w.a && end > w.a) end = w.a;
    return { ...c, dur: Math.round(clamp(end - c.t, 0, 12) * 100) / 100 };
  }
  ok(c, all, frei) {
    const d = this.defs.get(c.id), k = c.id === 'komodo'; if (!k && !d) return false; if (!(c.t >= (k ? LIMITS.firstKomodo : LIMITS.first)) || (c.dur !== undefined && c.dur < 0.3)) return false;
    const L = this.span(c), end = c.t + L; if (end > this.dur + 1e-6) return false;
    for (const w of this.dark) { if (c.t >= w.a - 1e-6 && c.t < w.b - 1e-6 && c !== w.own) return false; if (w.hard && !this.jetztLauf && c.t < w.a && end > w.a + 0.75) return false; }
    if (!k && !this.tor(c, d, all)) return false;
    const big = k || d.kind === 'gross', boden = d?.kind === 'boden'; let near = 0;
    if (!boden || HIGH_GROUND.has(d.e.type)) for (const w of this.solo) if (c !== w.own && c.t < w.b && (big ? end : c.t + 0.2) > w.a) return false;
    const alive = []; // Beginn/Ende der gleichzeitigen Effekte derselben Ebene
    for (const o of all) {
      const dt = o.t - c.t; if (Math.abs(dt) <= LIMITS.burstWindow) { near++; }
      const od = this.defs.get(o.id), oe = o.t + this.span(o), over = o.t < end && oe > c.t, ob = o.id === 'komodo' || od.kind === 'gross';
      if (o.id === c.id && Math.abs(dt) < 0.06 && Math.abs(o.x - c.x) < 2 && (o.angle || 0) === (c.angle || 0)) return false;
      if (!over) continue;
      if (big && ob) { alive.push([o.t, oe]); if (Math.abs(dt) < 1.6 && Math.abs(o.x - c.x) < (frei ? 12 : 27)) return false; }
      if (boden && od?.kind === 'boden') { alive.push([o.t, oe]); if (DURABLE.has(d.e.type) && DURABLE.has(od.e.type) && Math.abs(o.x - c.x) < 3) return false; }
    }
    const grenze = this.jetztLauf ? LIMITS.burstLauf : LIMITS.burst;
    if (near + 1 > grenze) { const ts = all.filter((o) => Math.abs(o.t - c.t) <= LIMITS.burstWindow).map((o) => o.t).concat(c.t).sort((a, b) => a - b); for (let i = 0; i + grenze < ts.length; i++) if (ts[i + grenze] - ts[i] <= LIMITS.burstWindow) return false; }
    if (big || boden) { const max = big ? LIMITS.bigAlive : LIMITS.groundAlive; for (const s of [c.t, ...alive.map((a) => a[0]).filter((t) => t > c.t)]) if (alive.filter((a) => a[0] <= s + 1e-6 && a[1] > s + 1e-6).length + 1 > max) return false; }
    return true;
  }
  /** Gruppe ganz oder gar nicht zünden (hält Symmetrie) */
  put(unit, frei, lauf = false) {
    if (!lauf && this.figur && !OHNE_GRUND.has(this.figur) && [].concat(unit).some((c) => c && !this.grundIn(c.t))) return null;
    const list = [].concat(unit).filter(Boolean).map((c) => this.fit(c)); if (!list.length) return null; const all = this.cues.slice(); this.jetztLauf = lauf;
    for (const c of list) { if (!this.ok(c, all, frei)) return null; all.push(c); }
    this.cues = all; for (const c of list) { this.grund.set(c, this.figur); if (lauf) this.lauf.add(c); } return list;
  }
}

const EMPTY = { cues: [], takte: [], komodo: null, batterien: [], akte: null };
/**
 * Verteilt die Akte auf die Takte: Eröffnung → Steigerung → erster Höhepunkt → Tal → Aufbau in Stufen → Hauptklimax → Finale → Schlussschlag → Nachbild.
 * wunsch: { K (Takt des Komodo oder null), akte und leise (Akt und Zurückhaltung je Takt aus der KI-Regie) }
 */
export function akte(A, wunsch = {}) {
  const bars = A.bars, M = bars.length, laut = (b) => bars[b].loud > 0.045, sec = bars.map(() => null); A.sections.forEach((s) => { for (let b = s.bar; b < s.bar + s.bars && b < M; b++) sec[b] = s; });
  let start = 0, last = M - 1; while (start < M && !laut(start)) start++; if (start >= M) return null; while (!laut(last)) last--; while (start < last && bars[start].t < LIMITS.first) start++;
  // Schlusspunkt: Ende des letzten lauten Teils, wenn danach nur noch ein kurzer Ausklang kommt; sonst der letzte Taktanfang, der noch ausbrennen kann
  let E = last; while (E > start && bars[E].t + 1.75 > A.duration) E--;
  const hoch = A.sections.filter((s) => s.type === 'hoehepunkt' && s.bar + s.bars > start), hi = hoch[hoch.length - 1], hEnde = hi ? hi.bar + hi.bars : 0;
  if (hi && hEnde < E && sec[Math.min(last, hEnde)].energy < hi.energy - 0.2 && A.duration - bars[hEnde].t <= Math.max(12, A.duration * 0.22)) E = hEnde;
  const n = E - start, rolle = new Array(M).fill('nachbild'), setze = (a, b, r) => { for (let i = Math.max(start, a); i < Math.min(E, b); i++) rolle[i] = r; }; rolle[E] = 'schluss';
  let fin = E - Math.min(8, Math.max(n > 1 ? 1 : 0, Math.round(n / 8))), K = null, H = null;
  if (n < 10) { const a = Math.max(1, Math.round(n * 0.25)); setze(start, start + a, 'eroeffnung'); setze(start + a, fin, 'steigerung'); if (n > 5) setze(fin - 1, fin, 'stufe'); setze(fin, E, 'finale'); return { rolle, start, E, fin, K, H, last }; }
  const barOf = (t) => { let b = 0; while (b < M - 1 && bars[b + 1].t <= t + (bars[b].end - bars[b].t) * 0.125) b++; return t - bars[b].t > (bars[b].end - bars[b].t) / 2 && b < M - 1 ? b + 1 : b; };
  // Eröffnung: alle leisen Teile am Anfang, höchstens ein gutes Fünftel; bei sofort lautem Beginn nur wenige Takte
  let a1 = start; for (const s of A.sections) { if (s.bar + s.bars <= start) continue; if (s.bar > a1 || s.type === 'hoehepunkt' || s.energy >= 0.5) break; a1 = s.bar + s.bars; }
  a1 = Math.min(a1, start + Math.max(2, Math.round(n * 0.22))); if (a1 < start + 2) a1 = start + (n >= 24 ? 4 : 2);
  // Hauptklimax: stärkster, eher später Moment; der erste Höhepunkt bleibt nach Möglichkeit Vorbote
  const erster = hoch.find((s) => s.bar >= a1 + 2) || hoch[0], top = Math.max(1e-6, ...A.drops.map((d) => d.power)), rest = (b) => { let k = b; while (k < E && bars[k].t < bars[b].t + LIMITS.komodoRest) k++; return k; };
  const geht = (b) => b >= Math.max(a1 + 3, start + n * 0.25) && rest(b) <= E - 2;
  if (wunsch.K !== undefined && wunsch.K !== null && geht(wunsch.K)) K = wunsch.K;
  else {
    const kand = A.drops.map((d) => ({ b: barOf(d.t), w: d.power / top })).concat(hoch.map((s) => ({ b: s.bar, w: s.energy * 0.8 }))).filter((q) => geht(q.b)).map((q) => ({ b: q.b, w: q.w + 0.45 * q.b / M + (sec[q.b].type === 'hoehepunkt' ? 0.4 : 0) - (hoch.length > 1 && sec[q.b] === erster ? 0.5 : 0) }));
    K = kand.sort((x, y) => y.w - x.w)[0]?.b ?? null; if (K === null) { const b = Math.max(a1 + 4, fin - Math.max(3, Math.round(n * 0.12))); if (n >= 16 && geht(b)) K = b; }
  }
  if (K !== null) fin = Math.max(fin, rest(K));
  const bis = K ?? fin; let H2 = null;
  // Erster Höhepunkt: höchstens 12 Takte, danach bewusst wieder herunter
  let h = hoch.find((s) => s.bar + s.bars > a1 + 3 && s.bar < bis - 3); if (!h && bis - a1 >= 14) h = A.sections.filter((s) => s.bar >= a1 + 4 && s.bar + 4 <= bis - 6 && s.energy > 0.45).sort((x, y) => y.energy - x.energy)[0];
  if (h) { H = h.bar; if (H < a1 + 2) { H = a1 + Math.max(2, Math.min(12, Math.round(n * 0.12))); } H2 = Math.min(H + 12, h.bar + h.bars, bis); if (H2 === bis || (sec[H2].type === 'hoehepunkt' && H2 + 6 > bis)) H2 = Math.max(H + 2, Math.min(H2, bis - Math.max(2, Math.min(8, Math.round((bis - H) * 0.4))))); if (H2 >= bis || H >= bis - 3) { H = null; H2 = null; } }
  setze(start, a1, 'eroeffnung');
  if (H !== null) {
    setze(a1, H, 'steigerung'); setze(H, H2, 'hoehe'); setze(H2, bis, 'tal'); let q = Math.min(bis, H2 + Math.max(1, Math.min(4, (bis - H2) >> 1)));
    for (let b = q; b < bis; b++) if (sec[b].energy > 0.45 || sec[b].type === 'aufbau' || (bis - b <= 4 && bars[b].loud > 0.3)) rolle[b] = 'stufe'; // leise Takte bleiben Tal
    const ersteStufe = rolle.indexOf('stufe', H2); if (ersteStufe > 0 && ersteStufe < bis) for (let b = ersteStufe; b < bis; b++) if (bars[b].loud > 0.25) rolle[b] = 'stufe';
  } else { const m = Math.max(a1 + 1, bis - Math.min(8, Math.round((bis - a1) * 0.45))); setze(a1, m, 'steigerung'); setze(m, bis, 'stufe'); }
  if (K !== null) setze(K, fin, 'klimax'); setze(fin, E, 'finale');
  // Akte der KI übernehmen, soweit sie den Bogen nicht verletzen
  const w = wunsch.akte, w3 = w ? w.indexOf(3) : -1, echt = w3 < 0 || (sec[w3].bar === w3 && sec[w3].energy >= 0.85 * Math.max(...A.sections.map((s) => s.energy))); // erster Höhepunkt nur auf einem wirklich starken Teil
  if (w && echt && [1, 2, 4, 5].every((x) => w.slice(start, E).includes(x)) && w.lastIndexOf(1) - start < n * 0.32 && w.indexOf(2) >= start + 1) {
    const kf = Math.max(w.indexOf(5), rest(K ?? 0), E - 12); for (let b = start; b < E; b++) { const x = w[b]; if (K !== null && b >= K) { rolle[b] = b < Math.min(kf, E - 2) ? 'klimax' : 'finale'; continue; } if (x === 5) { rolle[b] = 'finale'; continue; }
      rolle[b] = x === 1 ? 'eroeffnung' : x === 2 ? 'steigerung' : x === 3 ? (sec[b].energy > 0.55 && !(b > w3 && wunsch.leise?.[b]) ? 'hoehe' : 'tal') : bars[b].loud > 0.25 ? 'stufe' : 'tal'; }
    const f = rolle.indexOf('finale'); fin = f < 0 ? fin : f; const h1 = rolle.indexOf('hoehe'); H = h1 < 0 ? null : h1;
  }
  return { rolle, start, E, fin, K, H, last };
}
/** Wie choreograph, liefert zusätzlich den Ablauf je Takt (für Kontrolle und Tests) */
export function planShow(A, { rockets = [], ground = GROUND, minis = MINIS, bomben = BOMBEN, komodo = true, seed = 1, plan = null } = {}) {
  if (!A?.bars?.length || !A.sections?.length || !(A.duration > 2)) return EMPTY;
  const R = rng((Number.isFinite(+seed) ? +seed : 1) * 7919 + 17), bars = A.bars, M = bars.length, KI = plan ? normalizePlan(plan, A) : null;
  // Effekte nachschlagen
  const defs = new Map(), dlist = [];
  for (const e of ground || []) if (e?.id) defs.set(e.id, { kind: 'boden', e });
  for (const e of minis || []) if (e?.id && e.stages) defs.set(e.id, { kind: 'mini', e, p: profile(e) });
  for (const [l, eigen] of [[rockets || [], 0.35], [bomben || [], 0]]) for (const e of l) if (e?.id && e.id !== 'komodo' && e.stages?.length && !defs.has(e.id)) { const d = { kind: 'gross', e, p: profile(e), eigen: eigen + (e.custom ? 0.5 : 0), used: 0, last: -99, j: R() * 0.5 }; defs.set(e.id, d); dlist.push(d); }
  const B = new Buehne(A, defs);
  // Raster: fortlaufende Beats, Zeit auf beliebigem Bruchteil
  const G = bars.flatMap((b) => b.b); G.push(bars[M - 1].end);
  const T = (bar, q = 0) => { const k = bar * 4 + q, i = clamp(Math.floor(k), 0, G.length - 2); return G[i] + (G[i + 1] - G[i]) * (k - i); };
  const step = (G[G.length - 1] - G[0]) / (G.length - 1), r3 = (v) => Math.round(v * 1000) / 1000;
  const pitchAt = (t) => { const b = A.beats; let lo = 0, hi = b.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m] < t - step * 0.4) lo = m + 1; else hi = m; } return b.length && Math.abs(b[lo] - t) < step ? A.pitch[lo] ?? 0.5 : 0.5; };
  // ---- Akte: Komodo-Wunsch der KI prüfen, dann den Bogen festlegen
  const kiK = KI && KI.komodo ? KI.komodo.takt - 1 : null, kiVon = (b) => KI.abschnitte.find((k) => b >= k.ab - 1 && b < k.bis), kiAkte = KI?.abschnitte.some((k) => k.akt) ? bars.map((_, b) => kiVon(b)?.akt || 0) : null, kiLeise = KI ? bars.map((_, b) => (kiVon(b)?.intensitaet ?? 0.6) < 0.5) : null;
  const plan5 = akte(A, { K: kiK, akte: kiAkte, leise: kiLeise }); if (!plan5) return EMPTY; // nur Stille
  const { rolle, start, E, fin, K, H, last } = plan5, tE = bars[E].t, tFirst = H !== null ? bars[H].t : K !== null ? bars[K].t : bars[fin].t;

  // ---- Takte: Farbdramaturgie je Abschnitt, Stärke je Rolle (Musik moduliert sie)
  const seenGroup = new Map(), kinds = {}, takt = bars.map(() => null); let prevPal = '';
  const ZIEL = { eroeffnung: [0.12, 0.22], steigerung: [0.3, 0.56], hoehe: [0.68, 0.74], tal: [0.26, 0.32], stufe: [0.42, 0.86], klimax: [0.88, 0.94], finale: [0.95, 1], schluss: [1, 1], nachbild: [0.15, 0.15] };
  A.sections.forEach((s) => {
    const alt = seenGroup.get(s.group), pool = PALETTEN[s.type] || PALETTEN.strophe; let pal, idx;
    if (alt) ({ pal, idx } = alt); else { idx = kinds[s.type] = (kinds[s.type] ?? Math.floor(R() * 7) - 1) + 1; pal = pool[idx % pool.length]; if (pal.join() === prevPal) pal = pool[(idx + 1) % pool.length]; seenGroup.set(s.group, { pal, idx }); }
    if (pal.join() === prevPal) pal = [pal[2], pal[0], pal[1]]; prevPal = pal.join(); // Leitfarben bleiben, Gewichtung wechselt
    for (let b = s.bar; b < s.bar + s.bars && b < M; b++) takt[b] = { s, idx, pal, dir: (s.rep + (b >> 2)) % 2 ? -1 : 1, fig: [], ki: false };
  });
  const bloecke = []; for (let b = start; b <= last; b++) { const v = bloecke[bloecke.length - 1]; if (v && v.r === rolle[b]) v.n++; else bloecke.push({ r: rolle[b], b, n: 1 }); }
  for (const { r, b: b0, n } of bloecke) for (let k = 0; k < n; k++) { const tk = takt[b0 + k], u = (k + 0.5) / n, z = lerp(...ZIEL[r], u); Object.assign(tk, { r, k, n, u, z, I: clamp(z * (0.78 + 0.3 * bars[b0 + k].loud), 0.05, 1), hg: r === 'stufe' ? lerp(0.8, 1.15, u) : r === 'steigerung' ? lerp(0.78, 0.98, u) : r === 'klimax' || r === 'finale' ? 1.12 : 1 }); if (r === 'finale' || r === 'schluss') tk.pal = PALETTEN.finale[0]; }
  takt.forEach((tk) => { if (!tk.r) Object.assign(tk, { r: 'still', k: 0, n: 1, u: 0, z: 0.1, I: 0.1, hg: 1 }); });
  for (const k of KI?.abschnitte || []) for (let b = k.ab - 1; b < k.bis; b++) { const tk = takt[b]; if (k.palette) tk.pal = k.palette; if (k.intensitaet !== null) tk.I = clamp(tk.I * 0.6 + k.intensitaet * 0.4, tk.z * 0.7, Math.min(1, tk.z * 1.2)); }

  // ---- Harte Regeln der Akte: was in welchem Takt zünden darf
  const barAt = (t) => { let lo = 0, hi = M - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].t <= t + 0.004) lo = m; else hi = m - 1; } return lo; };
  const DECKEL = { eroeffnung: () => 4, steigerung: (tk) => lerp(7, 12, tk.u), hoehe: () => 13, tal: () => 5, stufe: (tk) => lerp(8, 15, tk.u), klimax: () => 17, nachbild: () => 2 }; let akzent = false;
  B.tor = (c, d, all) => {
    const b = barAt(c.t), tk = takt[b], r = rolle[b], big = d.kind === 'gross'; if (b < start || b > last) return false;
    if (NUR_BRENNER.has(r) || c.t > tE + 0.004) { if (d.kind !== 'boden' || !DURABLE.has(d.e.type)) return false; const da = all.filter((o) => rolle[barAt(o.t)] === r).length; if (da >= (r === 'eroeffnung' ? 2 + 1.5 * tk.n : 4)) return false; }
    if (b === start && r === 'eroeffnung' && c.x !== 0) return false; // die Show beginnt mit einem einzigen Licht in der Mitte
    if (big && OHNE_GROSS.has(r) && !akzent) return false;
    if (big && (r === 'hoehe' || r === 'stufe')) { const luft = (bars[b].end - bars[b].t) * (r === 'hoehe' ? 1.4 : 0.95); if (all.some((o) => o !== c && (o.id === 'komodo' || defs.get(o.id).kind === 'gross') && Math.abs(o.t - c.t) < luft && (r === 'hoehe' || Math.abs(o.t - c.t) > 0.05))) return false; }
    if (!B.jetztLauf && !big && DECKEL[r]) { let n = 0; for (const o of all) if (o.t >= bars[b].t - 0.004 && o.t < bars[b].end - 0.004) n++; if (n >= DECKEL[r](tk)) return false; }
    return true;
  };
  // Grund im Song: Taktanfang oder ein erkannter Einsatz in der Nähe
  const ons = [...(A.onsets?.low || []), ...(A.onsets?.mid || []), ...(A.onsets?.high || [])].filter((o) => o.s >= 0.25).map((o) => o.t).sort((a, b) => a - b);
  const grund = (t) => { if (Math.abs(bars[barAt(t)].t - t) < 0.01) return true; let lo = 0, hi = ons.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ons[m] < t - 0.09) lo = m + 1; else hi = m; } return lo < ons.length && ons[lo] <= t + 0.09; };

  // ---- Komodo auf den Hauptklimax, davor dunkel, danach Ruhe
  let kom = null;
  if (komodo && K !== null && !(KI && KI.komodo === null)) {
    const q = kiK === K ? KI.komodo.schlag - 1 : 0, cue = { t: r3(T(K, q)), id: 'komodo', x: 0 };
    if (cue.t >= Math.max(LIMITS.firstKomodo, 8) && B.put(cue)) { const own = B.cues[0]; B.dark.push({ a: cue.t - Math.max(LIMITS.komodoDark, step * 1.9), b: cue.t, hard: true, own }, { a: cue.t, b: cue.t + LIMITS.komodoRest, own }); kom = { t: cue.t, bar: K }; }
  }
  // Dunkler Moment vor jedem Höhepunkt: der letzte Schlag bleibt leer, Fontänen gehen aus
  const hoehen = [...new Set([H, K, E, ...A.sections.filter((s) => s.type === 'hoehepunkt').map((s) => s.bar)])].filter((b) => b !== null && b > start && b <= E && bars[b].t > 3); for (const b of hoehen) B.dark.push({ a: bars[b].t - step * 0.97, b: bars[b].t - 0.02 });

  // ---- Zündungen bauen
  const col = (tk, i) => { const [a, b, c = a] = tk.pal; return i % 3 === 0 ? [a, b] : i % 3 === 1 ? [c, a] : [b, c]; };
  const byType = (type, i = 0) => { const l = [...defs.values()].filter((d) => d.kind === 'boden' && d.e.type === type); return l[i % Math.max(1, l.length)]?.e; };
  const font = (c, i = 0) => (c.o.boden && defs.get(c.o.boden)?.kind === 'boden' ? defs.get(c.o.boden).e : [...defs.values()].filter((d) => d.kind === 'boden' && d.e.type === 'fontaene' && !d.e.crackle).map((d) => d.e)[(c.tk.idx + i) % 3] || byType('fontaene'));
  const miniOf = (c, art) => { if (c.o.minis && defs.get(c.o.minis)?.kind === 'mini') return defs.get(c.o.minis).e; const l = [...defs.values()].filter((d) => d.kind === 'mini'); const f = { heuler: (d) => d.p.whistle, glanz: (d) => d.p.glanz, blitz: (d) => d.p.salut }[art] || ((d) => !d.p.whistle && !d.p.glanz && !d.p.salut); return (l.find(f) || (art === 'blitz' ? null : l[0]))?.e; };
  const boden = (c, e, t, x, o = {}) => e && { t: r3(t), id: e.id, x: Math.round(clamp(x, -44, 44) * 10) / 10, h: Math.round(clamp((o.h ?? e.h * (0.7 + 0.5 * c.I)) * c.gr * c.tk.hg, 8, 70)), scale: Math.round(clamp((0.75 + 0.45 * c.I) * c.gr, 0.5, 1.5) * 100) / 100, angle: Math.round(clamp(o.angle || 0, -50, 50)), ...(DURABLE.has(e.type) || e.shots ? { dur: Math.round(clamp(o.dur ?? e.dur, 0.3, 12) * 100) / 100 } : {}), colors: o.colors || col(c.tk, o.ci || 0) };
  const mini = (c, art, t, x, o = {}) => { const e = miniOf(c, art); if (!e) return null; const p = c.o.hoehe ?? pitchAt(t); return { t: r3(t), id: e.id, x: Math.round(clamp(x, -60, 60) * 10) / 10, h: Math.round(clamp(46 + 50 * p + (c.tk.hg - 1) * 40 + (art === 'glanz' ? 6 : 0) + (o.dh || 0), 45, 100)), scale: Math.round(clamp((0.72 + 0.45 * c.I + 0.12 * (0.5 - p)) * c.gr, 0.5, 1.5) * 100) / 100, angle: Math.round(clamp(o.angle || 0, -50, 50)), colors: o.colors || col(c.tk, o.ci ?? 1) }; };
  const err = (r, t0) => { let e = 0; for (let i = 1; i < r.p.times.length; i++) { const q = (t0 + r.p.times[i] - G[0]) / step * 2; e += Math.abs(q - Math.round(q)) * step; } return e / Math.max(1, r.p.times.length - 1); };
  const wahl = (c, rolle, t, maxLife = 99) => {
    if (c.o.gross && defs.get(c.o.gross)?.kind === 'gross') return defs.get(c.o.gross);
    const hell = pitchAt(t), l = dlist.filter((d) => d.p.life <= Math.min(maxLife, A.duration - t)).map((d) => [ROLLEN[rolle](d.p) + d.eigen + d.j + (d.used ? 0 : 0.9) - Math.min(6, d.used) * 0.75 + (c.I - 0.65) * (d.p.knall - 0.8) * 3 + (d.p.ton > 0.22 ? (bars[c.bar].high - 0.4) * 1.2 : 0) - (c.bar - d.last < 6 ? 2.2 : 0) - err(d, t) * 2 + (d.p.glanz ? hell - 0.5 : 0) + (bars[c.bar].low - 0.5) * (d.p.size - 65) / 50, d]).filter(([w]) => w > -5).sort((a, b) => b[0] - a[0]); return l[0]?.[1];
  };
  /** Große Rakete; Mehrstufige beginnen so, dass die Hauptstufe auf den Zielschlag fällt */
  const gross = (c, d, t, x, o = {}) => {
    if (!d) return null; const p = c.o.hoehe ?? pitchAt(t), low = bars[c.bar].low;
    const scale = clamp((0.68 + 0.4 * c.I + 0.22 * (low - 0.5) + 0.16 * (0.5 - p) + (o.ds || 0)) * c.gr, 0.5, 1.5), rad = d.p.size * scale, soll = 94 + 90 * p - 10 * (low - 0.5) + (o.dh || 0);
    let t0 = t; if (d.p.multi && !o.fest && !takt[c.bar - 1]?.still) { const D = d.p.times[d.p.times.length - 1], q0 = Math.round((t - bars[c.bar].t) / step * 2) / 2, u = c.t(q0 - Math.round(D / step * 2) / 2); if (Math.abs(u + D - t) < step * 0.2 && u > LIMITS.first) t0 = u; }
    return { t: r3(t0), id: d.e.id, x: Math.round(clamp(x, -75, 75) * 10) / 10, h: Math.round(clamp(Math.max(soll, rad * 0.75 + 22), 90, 190)), scale: Math.round(scale * 100) / 100, ...(d.p.bild ? {} : { colors: o.colors || col(c.tk, o.ci || 0) }) };
  };
  const nimm = (c, d, list, lauf) => { const r = B.put(list, c.ki, lauf); if (r && d) { d.used += r.length > 1 ? 1.2 : 1; d.last = c.bar; } return r; };
  // Einsätze eines Bandes im Takt; nahe am Raster auf das Raster gezogen
  const schlaege = (c, band, min, gap, n) => { const a = c.t(0) - 0.03, b = c.t(4) - 0.03, out = []; for (const o of A.onsets?.[band] || []) { if (o.t < a || o.t >= b || o.s < min) continue; let i = c.bar * 4; while (i < G.length - 2 && G[i + 1] <= o.t) i++; const l = (G[i + 1] - G[i]) / 4, q = Math.round((o.t - G[i]) / l), t = Math.abs(o.t - G[i] - q * l) < 0.05 ? G[i] + q * l : o.t; if (!out.length || t - out[out.length - 1] >= gap) out.push(t); } return out.slice(0, n); };
  let seite = 1; const pendelX = [0, -38, 38, -58, 58, -22, 22]; let pi = 0;

  const ohne = (c) => ({ ...c, o: { ...c.o, gross: undefined } }); // Wunschrakete passt nicht: eigene Wahl
  const batterien = [], bigAt = (t) => B.cues.some((q) => (q.id === 'komodo' || defs.get(q.id).kind === 'gross') && Math.abs(q.t - t) < 0.05);
  let mat = Math.floor(R() * 5);
  const batterie = (c, v) => { // Lauf über den ganzen Ponton, gerechnet vom Treffer auf der nächsten 1 rückwärts
    const ziel = c.bar + 1; if (ziel >= bars.length) return false; const tz = T(ziel), kz = kom && Math.abs(kom.t - tz) < 0.05, paar = ['innen', 'aussen', 'doppel'].includes(v);
    const dq = step < 0.39 || c.I < 0.4 ? 0.5 : 0.25, luft = kz ? Math.ceil(1.15 / step * 2) / 2 : hoehen.includes(ziel) ? 1 : 0.5, n = v === 'innen' || v === 'aussen' ? 16 : paar || dq === 0.5 ? 8 : v === 'zickzack' ? 14 : luft === 1 ? 12 : 14;
    const da = bigAt(tz), stufen = [c.tk.lv ?? c.tk.u, 0.5], wahlen = c.o.boden || c.o.minis ? [c.o.boden || c.o.minis] : [], alle = ['komet', 'stern', 'mine', 'blitz', 'glanz'];
    const treffer = da ? [null] : [[c.tk.r === 'finale' ? 'finale' : 'wucht', 99], ['wucht', 3], ['wucht', 2.3], ['salut', 1]].map(([rl, max]) => wahl(ohne({ ...c, bar: ziel }), rl, tz, max)); if (!da && c.o.gross) treffer.unshift(wahl(c, 'wucht', tz));
    for (let i = 0; i < 5; i++) wahlen.push(alle[(mat + i) % 5]); mat++;
    for (const m of wahlen) for (const lv of stufen) {
      const X = (i, N) => lerp(-42, 42, i / (N - 1)), shots = [], N = v === 'zickzack' ? n / 2 : n;
      const plan = (i) => { const x = X(i, n); switch (v) { case 'links': return [[-x, -1]]; case 'innen': return i < n / 2 ? [[X(i, n), 1], [-X(i, n), -1]] : []; case 'aussen': { const k = n / 2 - 1 - i; return k >= 0 ? [[X(k, n), -1], [-X(k, n), 1]] : []; } case 'doppel': return [[x, 1], [-x, -1]]; case 'zickzack': return i < N ? [[X(i, N), 1]] : [[-X(i - N, N), -1]]; default: return [[x, 1]]; } };
      const S = v === 'innen' || v === 'aussen' ? n / 2 : n, sq = dq;
      for (let i = 0; i < S; i++) { const t = T(ziel, -(luft + (S - 1 - i) * sq)), w = i / (S - 1), form = v === 'treppe' ? lerp(0.62, 1.15, w) : v === 'innen' ? lerp(0.75, 1.1, w) : v === 'aussen' || v === 'doppel' ? 1 : 0.8 + 0.25 * Math.sin(w * Math.PI);
        for (const [x, ri] of plan(i)) { const def = defs.get(m), art = def ? def.kind : ['stern', 'blitz', 'glanz'].includes(m) ? 'mini' : 'boden';
          if (art === 'mini') { const q = mini(def ? { ...c, o: { minis: m } } : { ...c, o: {} }, m, t, x, { angle: ri * 8, ci: i % 2 }); shots.push(q && { ...q, x: r3(x), h: Math.round(clamp(lerp(58, 88, lv) * form, 45, 100)) }); }
          else { const e = def ? def.e : byType(m), top = e && (e.type === 'mine' ? lerp(30, 52, lv) : lerp(40, 64, lv)); const q = boden({ ...c, gr: 1, tk: { ...c.tk, hg: 1 } }, e, t, x, { angle: ri * 14, h: top * form, ci: i % 2, dur: 1 }); shots.push(q && { ...q, x: r3(x) }); } } }
      if (shots.some((q) => !q)) continue;
      for (const d of treffer) { if (!da && !d) continue; const r = nimm({ ...c, bar: ziel }, d, [...shots, ...(da ? [] : [gross(ohne({ ...c, bar: ziel, tk: takt[ziel], I: takt[ziel].I }), d, tz, 0, { fest: true, ds: 0.2 })])], true); if (r) { batterien.push({ variante: v, takt: c.bar + 1, treffer: r3(tz), luft: luft * step, schuesse: r.slice(0, shots.length), abstand: sq }); return true; } }
    }
    return false;
  };
  const F = {
    stille() {},
    ...Object.fromEntries(['rechts', 'links', 'innen', 'aussen', 'zickzack', 'doppel', 'treppe'].map((v) => ['batterie_' + v, (c) => { if (OHNE_GROSS.has(rolle[c.bar + 1]) || !batterie(c, v)) { if (c.bar < fin) { c.name = v === 'aussen' ? 'lauf_aussen' : 'lauf_innen'; F[c.name](c); } return; } c.tk.batterie = true; }])),
    eroeffnung(c) { // Mitte, dann Paar für Paar nach außen; jedes brennt, bis das nächste übernimmt
      const x = [0, 14, 28, 41][c.o.schritt % 4], e = font(c, 0); B.put((x ? [-x, x] : [0]).map((s) => boden(c, e, c.t(0), s, { dur: Math.min(9, c.t(4 * c.n) - c.t(0) - 0.1), h: 14 + 4 * (c.o.schritt % 4) }))); },
    einzelstimme(c) { B.put(boden(c, font(c), c.t(0), 0, { dur: Math.min(3.5, c.len) })); },
    bengal(c) { const e = byType('bengal'), d = c.t(4 * c.n) - c.t(0); [38, 16].forEach((x, i) => B.put([-x, x].map((s) => boden(c, e, c.t(0), s, { dur: d, h: 8, ci: i }))));
      if (!e) F.einzelstimme(c); },
    lanzenbild(c) { const e = byType('lanzen'), d = c.t(4 * c.n) - c.t(0); if (!B.put(boden(c, e, c.t(0), 0, { dur: d }))) return F.bengal(c); B.put([-34, 34].map((x) => boden(c, byType('bengal'), c.t(0), x, { dur: d, h: 8, ci: 1 }))); },
    wasserfall(c) { const e = byType('wasserfall'), d = c.t(4 * c.n) - c.t(0); B.put(boden(c, e, c.t(0), 0, { dur: d })); B.put([-30, 30].map((x) => boden(c, e, c.t(1), x, { dur: d - (c.t(1) - c.t(0)) }))); if (!e) F.bengal(c); },
    sonnenraeder(c) { const e = byType('rad'), d = c.t(4 * c.n) - c.t(0); B.put([-28, 28].map((x) => boden(c, e, c.t(0), x, { dur: d }))); if (c.I > 0.35) B.put(boden(c, e, c.t(2), 0, { dur: d - (c.t(2) - c.t(0)), ci: 1 })); if (!e) F.einzelstimme(c); },
    vulkane(c) { const e = [...defs.values()].find((d) => d.e.crackle && d.kind === 'boden')?.e || font(c), d = c.t(4 * c.n) - c.t(0); B.put([-32, 32].map((x) => boden(c, e, c.t(0), x, { dur: d }))); B.put([-12, 12].map((x) => boden(c, e, c.t(2), x, { dur: d - (c.t(2) - c.t(0)), ci: 1 }))); },
    lauf(c, xs, q0, dq, opt = {}) { xs.forEach((x, i) => { const t = c.t(q0 + i * dq), e = font(c); B.put((x ? [-x, x] : [0]).map((s) => boden(c, e, t, s, { dur: Math.max(0.5, (opt.bis ?? c.t(4)) - t), angle: opt.kipp ? -Math.sign(s) * 14 : 0, h: e && e.h * lerp(0.6, 1.15, i / Math.max(1, xs.length - 1)) * (0.75 + 0.4 * c.I), ci: i === xs.length - 1 ? 1 : 0 })), c.ki); }); },
    lauf_innen(c) { F.lauf(c, [42, 31, 20, 9], 0, c.I > 0.6 ? 0.5 : 1); if (c.I > 0.6) { B.put(boden(c, byType('mine'), c.t(2), 0, { ci: 1 })); B.put([-9, 9].map((x) => mini(c, 'stern', c.t(3), x))); } else B.put(mini(c, 'stern', c.t(3), 0)); },
    lauf_aussen(c) { F.lauf(c, [6, 18, 30, 42], 0, c.I > 0.6 ? 0.5 : 1); if (c.I > 0.45) B.put([-42, 42].map((x) => boden(c, byType('mine'), c.t(c.I > 0.6 ? 2 : 3), x, { ci: 1, angle: -Math.sign(x) * 12 }))); },
    welle(c) { const n = c.I > 0.45 ? 8 : 4, r = c.o.richtung === 'links' ? -1 : c.o.richtung === 'rechts' ? 1 : c.tk.dir * (c.bar % 4 < 2 ? 1 : -1), e = c.o.boden ? font(c) : byType('komet') || font(c); for (let i = 0; i < n; i++) { const x = r * lerp(-42, 42, i / (n - 1)), t = c.t(i * 4 / n); B.put(boden(c, e, t, x, { h: e && lerp(0.7, 1.1, Math.sin(i / (n - 1) * Math.PI)) * e.h, angle: r * 14, ci: i % 2, dur: 1.2 })); } },
    frage_antwort(c) { for (const [q, s] of [[0, 1], [2, -1]]) { const m = s * c.tk.dir * -1, k = byType('komet') || font(c); B.put([24, 38].map((x) => boden(c, font(c), c.t(q), m * x, { dur: c.t(q + 1.5) - c.t(q), ci: q ? 1 : 0 }))); B.put([20, 32].map((x) => boden(c, k, c.t(q + 1), m * x, { angle: -m * 16, ci: q ? 1 : 0, dur: 1 }))); B.put(mini(c, c.I > 0.5 ? 'glanz' : 'stern', c.t(q + 1), m * 30, { ci: q ? 1 : 0 })); } },
    kometenfaecher(c) { const e = byType('komet') || font(c), n = c.I > 0.55 ? 4 : 3; for (let i = 0; i <= n; i++) { const w = i * (44 / n), t = c.t(i * (c.I > 0.55 ? 0.5 : 0.75)); B.put((i ? [-1, 1] : [0]).map((s) => boden(c, e, t, s * i * 2.5, { angle: s * w, ci: i % 2, dur: 1 }))); } if (c.I > 0.5) B.put([-36, 36].map((x) => boden(c, e, c.t(3), x, { angle: -Math.sign(x) * 28, ci: 1, dur: 1 }))); },
    kreuzkometen(c) { const e = byType('komet') || font(c); (c.I > 0.5 ? [0, 1, 2, 3] : [0, 2]).forEach((q, i) => B.put([-1, 1].map((s) => boden(c, e, c.t(q), s * (38 - i * 8), { angle: -s * (34 - i * 5), ci: i % 2, dur: 1 })))); },
    treppe(c) { const n = 4, r = c.o.richtung === 'links' ? -1 : c.o.richtung === 'rechts' ? 1 : c.tk.dir; for (let i = 0; i < n; i++) if (c.I > 0.3 || i % 2 === 0) B.put(mini(c, c.I > 0.5 && i === n - 1 ? 'glanz' : 'stern', c.t(i), r * lerp(-42, 42, i / (n - 1)), { ci: i % 2 })); if (c.I > 0.45) B.put([-40, 40].map((x) => boden(c, font(c), c.t(0), x, { dur: c.len * 0.8 }))); },
    kanon(c) { [0, 1, 2, 3].forEach((q) => { if (c.I < 0.35 && q % 2) return; const x = 12 + q * 13; B.put([-x, x].map((s) => mini(c, q === 3 ? 'glanz' : 'stern', c.t(q), s, { ci: q % 2 }))); }); },
    akzentsalve(c) { const m = byType('mine'), k = byType('komet'); B.put([-34, -12, 12, 34].map((x) => boden(c, m || font(c), c.t(0), x, { angle: x * 0.4, dur: 1.2 }))); B.put([-24, 24].map((x) => boden(c, k || font(c), c.t(0), x, { angle: x * 0.6, ci: 1, dur: 1 }))); if (c.o.schluss) return void B.put([-22, 22].map((x) => mini(c, 'glanz', c.t(0), x))); /* ein Schlag, kein Echo */ B.put([-28, 28].map((x) => mini(c, 'stern', c.t(1), x))); B.put([-24, 0, 24].map((x) => boden(c, byType('mine', 1) || m || font(c), c.t(2), x, { ci: 2, dur: 1.2 }))); B.put([-44, 44].map((x) => mini(c, 'glanz', c.t(3), x, { ci: 1 }))); },
    teppich(c) { const e = font(c), xs = c.I > 0.5 ? [38, 23, 8] : [34, 12], ys = c.I > 0.5 ? [30.5, 15.5] : [23]; for (let q = 0; q < 4; q++) (q % 2 ? ys : xs).forEach((x) => B.put([-x, x].map((s) => boden(c, e, c.t(q), s, { dur: Math.max(0.35, (c.t(q + 1) - c.t(q)) * 0.9), ci: q % 2 })))); if (c.I > 0.4) B.put([-20, 20].map((x) => mini(c, 'stern', c.t(3), x))); },
    heuler_schwarm(c) { const u = (c.tk.k + 0.5) / Math.max(1, c.tk.n), dq = u < 0.3 ? 2 : u < 0.55 ? 1 : u < 0.8 ? 0.5 : 0.25; for (let q = 0, i = 0; q < 4 - 1e-6; q += dq, i++) B.put(mini(c, 'heuler', c.t(q), (i % 2 ? 1 : -1) * c.tk.dir * (10 + ((i * 17) % 44)), { dh: 22 * u + (i % 3) * 4, angle: (i % 2 ? 1 : -1) * c.tk.dir * 8, ci: i % 3 })); },
    topf_kick(c) { const ts = schlaege(c, 'low', 0.45, step * 0.9, 4); (ts.length ? ts : [c.t(0), c.t(2)]).forEach((t, i) => B.put([-1, 1].map((s) => boden(c, byType('mine'), t, s * [16, 38, 27, 40][i % 4], { angle: s * 8, ci: i % 2 })))); },
    flammen_kick(c) { const ts = schlaege(c, 'low', 0.45, step * 0.9, 4), e = byType('flamme') || byType('mine'); (ts.length ? ts : [c.t(0), c.t(2)]).forEach((t, i) => B.put((i % 2 ? [-20, 20] : [-41, 41]).map((x) => boden(c, e, t, x, { colors: i % 2 ? col(c.tk, 1) : col(c.tk, 0) })))); },
    glitzer_hihat(c) { const ts = schlaege(c, 'high', 0.35, step * 0.45, 6); (ts.length ? ts : [c.t(1), c.t(3)]).forEach((t, i) => B.put(mini(c, i % 3 === 2 ? 'blitz' : 'glanz', t, (i % 2 ? 1 : -1) * c.tk.dir * (14 + (i * 19) % 40), { dh: 12, ci: 2 }))); },
    roemisch(c) { const e = byType('roemisch') || byType('komet') || font(c), d = Math.min(5.5, c.t(4 * c.n) - c.t(0) - 0.1); B.put([-1, 1].map((s) => boden(c, e, c.t(0), s * 36, { angle: -s * 22, dur: d }))); B.put([-1, 1].map((s) => boden(c, e, c.t(c.n > 1 ? 4 : 2), s * 14, { angle: s * 22, dur: d * 0.6, ci: 1 }))); if (c.I > 0.5) B.put([-24, 24].map((x) => mini(c, 'stern', c.t(3), x))); },
    salutwirbel(c) { const e = byType('salutkette'); const d = c.t(1) - c.t(0); if (!e) return F.topf_kick(c); [[0, 38], [1, 24], [2, 10]].forEach(([q, x], i) => B.put([-x, x].map((s) => boden(c, e, c.t(q), s, { dur: d * 0.95, h: 24 + i * 9, ci: 2 })))); },
    kreisel(c) { const e = byType('wirbel') || byType('komet') || font(c); B.put([-30, 30].map((x) => boden(c, e, c.t(0), x, { dur: 1.5 }))); B.put([-14, 14].map((x) => boden(c, e, c.t(2), x, { ci: 1, dur: 1.5 }))); if (c.I > 0.45) B.put([-40, 40].map((x) => mini(c, 'stern', c.t(3), x))); },
    signatur(c) {
      F.lauf(c, [42, 30, 18, 6], 0, 0.25, { bis: c.t(3) }); B.put([-34, 34].map((x) => mini(c, 'stern', c.t(1), x))); B.put([-16, 16].map((x) => mini(c, 'glanz', c.t(2), x, { dh: 8 })));
      const t1 = c.t(4), da = B.cues.some((q) => (defs.get(q.id)?.kind === 'gross' || q.id === 'komodo') && Math.abs(q.t - t1) < 0.05); if (da) return; if (OHNE_GROSS.has(rolle[c.bar + 1]) && !c.o.akzent) return void B.put([-10, 10].map((x) => boden(c, byType('mine'), c.t(3), x, { ci: 1, angle: x }))); // ohne große Rakete: kleiner Schlag
      for (const [t, max] of [[t1, c.tk.s.type === 'strophe' ? 2.4 : 99], [t1, 2.4], [t1, 1.3], [c.t(3), 2.4]]) { const d = wahl(c, 'wucht', t, max) || wahl(c, 'salut', t, max); if (nimm(c, d, gross(c, d, t, 0, { fest: true, ds: 0.15 }))) return; }
    },
    bombe(c) { if (c.o.mitte) pi = 0; // ist der Himmel fast voll, kommt eine kürzere Rakete zum Zug
      if (c.o.gross) { const d = wahl(c, 'bombe', c.t(0)); if (d) for (const x of pendelX) if (nimm(c, d, gross(c, d, c.t(0), x * c.tk.dir))) return; c = ohne(c); }
      for (const max of [99, 3, 2.3, 1.3]) { const d = wahl(c, 'bombe', c.t(0), max); for (let i = 0; i < pendelX.length; i++) { const x = pendelX[(pi + i) % pendelX.length]; if (nimm(c, d, gross(c, d, c.t(0), x * c.tk.dir))) { pi += i + 1; return; } } } },
    solo(c) {
      const t = c.t(0), d = wahl(c, 'solo', t); if (!d) return; const q = gross(c, d, t, 0, { ds: 0.12 }), a = q.t - 0.2, b = q.t + Math.min(d.p.life, 4), hit = B.cues.some((o) => { const od = defs.get(o.id), k = o.id === 'komodo'; return (k || od.kind !== 'boden' || HIGH_GROUND.has(od.e.type)) && o.t < b && o.t + B.span(o) > a + 0.5; });
      if (hit && !c.ki) return F.bombe(c); const r = nimm(c, d, q); if (!r) return F.bombe(ohne(c)); B.solo.push({ a, b, own: r[0] });
      // leiser Boden rahmt das Bild: ein Fontänenpaar je Stufe und je halbem Takt, von außen nach innen
      const pulse = [...d.p.times.map((x) => c.t(Math.round((q.t + x - t) / step * 4) / 4)), ...[2, 4, 6].map((k) => c.t(k))].filter((x) => x < b - 0.4).sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > step * 0.9);
      pulse.forEach((x, i) => B.put([-1, 1].map((s) => boden(c, font(c), x, s * [40, 28, 16, 34, 22][i % 5], { dur: 1.4, h: 13, ci: i % 2 }))));
    },
    grossakkord(c) { const d = wahl(c, 'akkord', c.t(0), 4.5), x = 46; const drei = c.o.gross || c.I > 0.72; const seiten = [-x, x].map((s) => gross(c, d, c.t(0), s, { fest: true })); if (drei) { const m = wahl(ohne(c), 'wucht', c.t(0)); if (m && m !== d && nimm(c, d, [...seiten, gross(c, m, c.t(0), 0, { fest: true, ds: 0.2, dh: 14, ci: 1 })])) { m.used++; m.last = c.bar; return; } } nimm(c, d, seiten) || F.bombe(c); },
    pendel(c) { const d = wahl(c, 'akkord', c.t(0), 4.5); for (const [q, s] of [[0, -1], [2, 1]]) if (!nimm(c, d, gross(c, d, c.t(q), s * c.tk.dir * 50, { fest: true, ci: q ? 1 : 0 })) && !q) return F.bombe(ohne(c)); },
    weidenvorhang(c) { const d = wahl(c, 'weich', c.t(0)), t = c.t(0); if (c.I > 0.4 || c.o.gross) { if (nimm(c, d, [-40, 40].map((x) => gross(c, d, t, x, { fest: true })))) return; } seite = -seite; nimm(c, d, gross(c, d, t, c.tk.s.rep ? 0 : seite * 24, { fest: true })); },
    salutschlag(c) { const d = wahl(ohne(c), 'salut', c.t(0)); if (d) for (const xs of [[-48, 0, 48], [-48, 48], [0]]) if (nimm(c, d, xs.map((x) => gross(c, d, c.t(0), x, { colors: ['#ffffff', col(c.tk, 0)[0]] })))) return; B.put([-40, 0, 40].map((x) => mini(c, 'blitz', c.t(0), x))); },
    schluss(c) { // letzter Schlag: Goldvorhang, wenn er noch ausbrennen kann, sonst Titansalute
      const g = wahl(ohne(c), 'finale', c.t(0)); const vorhang = g?.p.haengt && g.p.size >= 80 && nimm(c, g, [-50, 0, 50].map((x) => gross(ohne(c), g, c.t(0), x, { fest: true, ds: 0.25, dh: 20, ci: 0 })));
      if (!vorhang) F.salutschlag(c); else B.put(mini(c, 'blitz', c.t(0), 0)); c.o = { schluss: true }; F.akzentsalve(c);
    },
    finale(c) {
      const u = c.u ?? 0.5, m = byType('mine'), k = byType('komet'), f = wahl(c, 'finale', c.t(0)); if (!bigAt(c.t(0))) nimm(c, f, (c.bar % 2 && u < 0.7 ? [-40, 40] : [0]).map((s) => gross(c, f, c.t(0), s, { fest: true, ds: 0.15, dh: 12 }))) || F.salutschlag(c);
      for (const [rl, max] of [['akkord', 3.4], ['akkord', 2.3], ['salut', 1]]) { const w = wahl(c, rl, c.t(2), max); if (nimm(c, w, [-60, 60].map((s) => gross(c, w, c.t(2), s, { fest: true, ci: 1 })))) break; }
      [0, 1, 2, 3].forEach((q) => { const xs = q % 2 ? [26, 10] : [42, 18]; xs.forEach((y) => B.put([-y, y].map((s) => boden(c, q % 2 ? k || font(c) : m || font(c), c.t(q), s, { angle: s * (q % 2 ? 0.9 : 0.3), ci: q % 3, dur: 0.8 })))); if (u > 0.4) B.put([-33, 33].map((s) => boden(c, byType('flamme'), c.t(q), s, { ci: 1 }))); });
      const dq = u > 0.6 ? 0.5 : 1; for (let q = 0.5, i = 0; q < 4; q += dq, i++) B.put([-1, 1].map((s) => mini(c, i % 2 ? 'glanz' : 'stern', c.t(q), s * (14 + (i * 13) % 42), { ci: i % 3, dh: u * 14 })));
    },
  };
  const zuende = (figur, bar, o = {}, x = {}) => { const tk = takt[bar]; B.figur = figur; if (!tk || !Object.hasOwn(F, figur)) return; const n = clamp(o.laenge || 1, 1, 4), c = { bar, tk, o, n, I: clamp(tk.I + (x.dI || 0), 0.05, 1), gr: o.groesse ?? 1, len: T(bar, 4) - T(bar, 0), t: (q) => T(bar, q), ki: !!x.ki, u: x.u ?? tk.u }; const vor = B.cues.length; F[figur](c); if (B.cues.length > vor || figur === 'stille') tk.fig.push((c.name || figur) + (x.ki ? '*' : '')); };

  B.grundIn = grund;
  // ---- 1. Feste Punkte: Schlussschlag, dann Batterien vor den Höhepunkten
  zuende('schluss', E); if (rolle[start] === 'eroeffnung') zuende('eroeffnung', start, { schritt: 0, laenge: Math.min(2, takt[start].n) });
  const lautGenug = (b) => bars[b].loud > 0.2 || ons.filter((t) => t >= bars[b].t && t < bars[b].end).length >= 4; let bi = Math.floor(R() * LAEUFE.length); const naechste = () => LAEUFE[bi++ % LAEUFE.length];
  const kiFig = (KI?.abschnitte || []).flatMap((k) => k.figuren), still = new Set(kiFig.filter((f) => f.figur === 'stille').flatMap((f) => Array.from({ length: f.laenge }, (_, i) => f.takt - 1 + i))), kiLauf = new Set(kiFig.filter((f) => f.figur.startsWith('batterie')).map((f) => f.takt - 1));
  for (const b of still) if (takt[b]) takt[b].still = true;
  if (H !== null) { if (!kiFig.some((f) => HIMMEL.has(f.figur) && f.takt - 1 === H)) zuende('bombe', H, { mitte: true }, { dI: 0.15 }); zuende('akzentsalve', H, { schluss: true }, { dI: 0.1 }); }
  if (K !== null && !kom) { zuende('grossakkord', K, {}, { dI: 0.1 }); zuende('akzentsalve', K, { schluss: true }, { dI: 0.1 }); }
  if (E - 1 >= start && fin < E && !kiLauf.has(E - 1)) zuende('batterie_innen', E - 1);
  for (const b of [K, H]) if (b !== null && b - 1 > start && !kiLauf.has(b - 1) && !NUR_BRENNER.has(rolle[b - 1]) && bars[b - 1].loud > 0.08) zuende(b === K ? 'batterie_treppe' : naechste(), b - 1, {}, { dI: 0.5 });

  for (const { r, b, n } of bloecke) if (KI && r === 'hoehe' && n > 3 && !still.has(b + n - 2) && ![...kiLauf].some((x) => x >= b && x < b + n - 1)) zuende(naechste(), b + n - 2); // die Leitfigur fehlt nie

  // ---- 2. Regie der KI: Batterien, Einzelzündungen, Himmel, Boden. Das Tor der Akte gilt auch hier
  const kiSetzen = (f) => { const n = clamp(f.laenge, 1, M - f.takt + 1), sp = SPANNE[f.figur] || 1; for (let i = 0; i < n; i++) takt[f.takt - 1 + i].ki = true;
    for (let i = 0; i < n; i += sp > 1 ? 4 : 1) { const b = f.takt - 1 + i; if (b < start || b > last || b === E) continue; zuende(f.figur, b, { ...f, laenge: sp > 1 ? Math.min(4, n - i) : 1, richtung: i % 2 && f.richtung ? GEGEN[f.richtung] : f.richtung }, { ki: true }); }
    if (f.gross && !HIMMEL.has(f.figur) && !f.figur.startsWith('batterie') && f.figur !== 'signatur' && f.figur !== 'finale') zuende('bombe', f.takt - 1, f, { ki: true }); };
  kiFig.filter((f) => f.figur.startsWith('batterie')).forEach(kiSetzen);
  for (const k of KI?.abschnitte || []) {
    for (const e of k.einzeln) { const d = defs.get(e.id), b = e.takt - 1, tk = takt[b]; if (!d || e.schlag === undefined) continue; B.figur = 'einzeln'; const c = { bar: b, tk, o: {}, n: 1, I: tk.I, gr: 1 }, t = T(b, e.schlag - 1);
      const q = d.kind === 'boden' ? boden(c, d.e, t, e.x, { angle: e.angle ?? 0, ...(e.dur ? { dur: e.dur } : {}), ...(e.h ? { h: e.h } : {}) }) : d.kind === 'gross' ? gross(c, d, t, e.x, { fest: true }) : mini({ ...c, o: { minis: e.id } }, 'stern', t, e.x, { angle: e.angle ?? 0 });
      if (e.h && d.kind !== 'boden') q.h = clamp(e.h, d.kind === 'mini' ? 45 : 70, d.kind === 'mini' ? 100 : 190); if (e.scale) q.scale = e.scale; if (e.colors && !d.p?.bild) q.colors = e.colors; if (nimm(c, d.kind === 'gross' ? d : null, q)) { tk.ki = true; if (!tk.fig.includes('einzeln*')) tk.fig.push('einzeln*'); } }
  }
  kiFig.filter((f) => HIMMEL.has(f.figur)).forEach(kiSetzen); kiFig.filter((f) => !HIMMEL.has(f.figur) && !f.figur.startsWith('batterie')).forEach(kiSetzen);
  const imTakt = (a, b, f = () => true) => B.cues.filter((q) => q.t >= T(a) - 0.01 && q.t < T(b, 4) - 0.01 && f(q)).length, istGross = (q) => q.id === 'komodo' || defs.get(q.id).kind === 'gross';
  // Takte, in denen die Regeln alles verworfen haben, gelten wieder als offen
  for (let b = start; b < E; b++) if (takt[b].ki && !still.has(b) && !B.cues.some((q) => q.t < bars[b].end && q.t + B.span(q) > bars[b].t + 0.3)) takt[b].ki = false;

  // ---- 3. Eingebaute Regie füllt alle offenen Takte
  const jobs = [], hist = [], frei = (b) => b >= start && b < E && !takt[b].ki && !takt[b].batterie, job = (p, b, figur, o, x) => jobs.push({ p, b, figur, o, x }); let lanze = 0, vs = Math.floor(R() * 6);
  for (const { r, b: b0, n } of bloecke) {
    const V = PHRASEN[r], v0 = vs + Math.floor(R() * 4); vs++; if (r === 'finale') { for (let b = b0; b < b0 + n; b++) { if (b < E - 1 && (b - b0) % 2 === 0 && !takt[b].batterie) job(1, b, ['batterie_doppel', 'batterie_zickzack', 'batterie_aussen'][((b - b0) >> 1) % 3]); if (!still.has(b)) job(2, b, 'finale', {}, { u: (b - b0 + 1) / n }); } continue; }
    if (r === 'eroeffnung') { const weit = n >= 4 ? 2 : 1; for (let k = weit, i = 1; k < n; k += weit, i++) if (frei(b0 + k)) job(5, b0 + k, i === 2 ? ['wasserfall', 'sonnenraeder', 'bengal'][vs % 3] : i < 4 ? 'eroeffnung' : i % 2 ? 'bengal' : 'wasserfall', { schritt: i, laenge: Math.min(weit, n - k) }); continue; }
    if (r === 'nachbild') { const e = last - E; if (b0 > E && e >= 4 && !still.has(b0)) { zuende('eroeffnung', E + Math.min(4, e - 1), { schritt: 2, laenge: 2 }); if (e >= 7) zuende('eroeffnung', E + 6, { schritt: 0, laenge: 2 }); } continue; } // spiegelt den Anfang
    if (!V) continue;
    const vomEnde = r === 'stufe' || r === 'steigerung', sl = V.length > 1 ? (r === 'stufe' ? (n >= 12 ? 4 : n >= 6 ? 2 : 1) : Math.max(1, Math.ceil(n / V.length))) : 1;
    for (let k = 0; k < n; k++) {
      const b = b0 + k, tk = takt[b], hinten = n - 1 - k, p = vomEnde ? 3 - (hinten % 4) : k % 4, L = V.length > 1 ? Math.max(0, V.length - 1 - Math.floor(hinten / sl)) : 0, tab = V[L], row = tab[(v0 + Math.floor((vomEnde ? hinten : k) / 4)) % tab.length]; tk.lv = r === 'klimax' ? [0.4, 0.45, 0.7, 1][p] : r === 'stufe' ? tk.u : 0.5;
      let [haupt, himmel, textur] = row[p]; const danach = rolle[b + 1];
      if (r === 'hoehe') { if (k === 0) { hist.push('akzentsalve'); continue; } if (hinten === 1 && n > 3) [haupt, himmel, textur] = ['B']; if (hinten === 0) [haupt, himmel, textur] = ['']; }
      if (b === K) { hist.push('akzentsalve'); continue; }
      if (haupt === 'B' && (OHNE_GROSS.has(danach) || !danach)) haupt = 'lauf_aussen'; if (haupt === 'B') { if (frei(b)) job(1, b, naechste()); hist.push('B'); continue; }
      if (!haupt && r !== 'tal' && r !== 'hoehe' && b === tk.s.bar) haupt = 'lauf_innen'; // neuer Musikteil beginnt sichtbar
      if (hoehen.includes(b + 1) && rolle[b + 1] !== r && haupt && r !== 'tal') haupt = 'lauf_innen';
      if (haupt === 'lanzenbild' && lanze++) haupt = 'wasserfall'; const h = hist.length; if (haupt && haupt === hist[h - 1] && haupt === hist[h - 2]) haupt = haupt === 'lauf_innen' ? 'lauf_aussen' : 'lauf_innen'; hist.push(haupt);
      if (!frei(b)) continue; if (!lautGenug(b) && bars[b].loud < 0.08 && r !== 'tal') continue; // fast stiller Takt: dunkel lassen
      if (r === 'stufe' && tk.s.type === 'aufbau') textur = 'heuler_schwarm'; if (r === 'steigerung' && tk.s.type === 'aufbau' && hinten < 8) textur = 'heuler_schwarm'; if (A.clarity !== undefined && A.clarity < 0.12 && textur !== 'heuler_schwarm') textur = null;
      const akz = r === 'steigerung' && n >= 14 && k === (n >> 1); if (akz) haupt = 'signatur'; // ein einziger Vorgeschmack
      if (himmel) job(himmel === 'solo' ? 2 : 3, b, himmel); if (haupt) job(akz ? 1.8 : haupt === 'signatur' ? 1.95 : 5, b, haupt, { laenge: Math.min(SPANNE[haupt] || 1, hinten + 1), akzent: akz }); if (textur) job(6, b, textur);
    }
  }
  // Selbst gebaute Raketen bekommen ihren eigenen Auftritt in den Teilen, die große Bilder erlauben
  const eigene = dlist.filter((d) => d.e.custom && !d.used).slice(0, 12), platz = []; for (let b = start; b < fin; b++) if (['hoehe', 'stufe', 'klimax'].includes(rolle[b]) && b !== H && b !== K && takt[b].k % 4 === 2 && !takt[b].batterie) platz.push(b);
  eigene.slice(0, platz.length).forEach((d, i, l) => job(0.9, platz[Math.floor((i + 0.5) * platz.length / l.length)], 'solo', { gross: d.e.id }));
  jobs.sort((a, b) => a.p - b.p || a.b - b.b); for (const j of jobs) { akzent = !!j.o?.akzent; zuende(j.figur, j.b, j.o, j.x); akzent = false; }
  // Noch ungenutzte Raketen: wo Musik und Charakter wirklich zusammenpassen, bekommt jede einen Platz auf einer freien 1. Was nirgends passt, bleibt weg
  const passt = (d, b) => { const m = bars[b], p = d.p, I = takt[b].I; return 1.4 - Math.abs(clamp(p.knall / 1.2, 0, 1) - clamp(I * 0.7 + m.low * 0.4, 0, 1)) * 1.6 + (p.ton > 0.22 ? m.high - 0.35 : 0) + (p.haengt ? (rolle[b] === 'klimax' ? 0.2 : -0.1) : 0) + (p.figur && b === takt[b].s.bar ? 0.4 : 0) + (p.bewegt ? 0.15 : 0) - (p.salut ? 1 : 0); };
  let rest = dlist.filter((d) => !d.used), mehr = Math.round(A.duration / (KI ? 32 : 18)); /* die KI-Regie behält das Sagen, bekommt aber wenige passende Bilder dazu */ B.figur = 'einzeln';
  const freieEins = []; for (let b = start; b < fin; b++) if (['hoehe', 'stufe', 'klimax'].includes(rolle[b]) && !still.has(b) && b !== K && !bigAt(bars[b].t)) freieEins.push(b);
  while (rest.length && mehr > 0) {
    const l = rest.flatMap((d) => freieEins.map((b) => [passt(d, b) + d.j * 0.3, d, b])).filter(([w]) => w > 0.9).sort((x, y) => y[0] - x[0]); let r = null;
    for (const [, d, b] of l) { const tk = takt[b], c = { bar: b, tk, o: {}, n: 1, I: tk.I, gr: 1, t: (q) => T(b, q) }; for (const x of [0, -34, 34]) if ((r = nimm(c, d, gross(c, d, c.t(0), x, { fest: !d.p.multi })))) { tk.fig.push('bild'); freieEins.splice(freieEins.indexOf(b), 1); break; } if (r) { rest = rest.filter((y) => y !== d); break; } }
    if (!r) break; mehr--;
  }
  // Laute Takte der KI-Regie ohne großes Bild ergänzen; bewusste Stille bleibt
  for (let b = start; b < fin; b++) { const tk = takt[b]; if (!tk.ki || still.has(b) || !(rolle[b] === 'klimax' || (rolle[b] === 'stufe' && tk.u > 0.5) || rolle[b] === 'hoehe')) continue; if (!imTakt(Math.max(0, b - 1), b, istGross)) zuende('bombe', b); if (rolle[b] === 'klimax' && imTakt(b, b) < 6) zuende(b % 2 ? 'flammen_kick' : 'kreuzkometen', b); }

  // ---- 4. Bogen prüfen: Finale bleibt die dichteste Stelle, das meiste Pulver gehört den stärksten Teilen
  const weg = (q) => { B.cues = B.cues.filter((x) => !q.includes(x)); }, fest = new Set(batterien.map((x) => x.treffer));
  const starkeSek = A.sections.filter((s) => s.bar < E && s.bar + s.bars > start && !NUR_BRENNER.has(rolle[clamp(s.bar, start, E)])).sort((a, b) => b.energy - a.energy || b.t - a.t).slice(0, 2), stark = new Set(); for (const s of starkeSek) for (let b = s.bar; b < s.bar + s.bars; b++) stark.add(b); for (let b = fin; b <= E; b++) stark.add(b);
  for (let i = 0; i < 200; i++) { const g = B.cues.filter((q) => q.id !== 'komodo' && istGross(q)), aussen = g.filter((q) => !stark.has(barAt(q.t))); if (g.length - aussen.length >= g.length * 0.45) break; const l = aussen.filter((q) => !fest.has(q.t) && Math.abs(q.t - (H !== null ? bars[H].t : -9)) > 0.05); if (!l.length) break; const q = l[(i * 7) % l.length]; weg(aussen.filter((x) => x.t === q.t)); }
  if (fin < E) for (let i = 0, w = Math.min(4, E - fin); i < 300; i++) {
    const n = bars.map((_, b) => (b < fin && b >= start ? imTakt(b, b) : 0)), dicht = imTakt(fin, E - 1) / (E - fin); let q = -1; for (let b = start; b + w <= fin; b++) { let x = 0; for (let j = 0; j < w; j++) x += n[b + j]; if (x / w > dicht * 0.9) { q = b; for (let j = 1; j < w; j++) if (n[b + j] > n[q]) q = b + j; break; } } if (q < 0) break;
    const l = B.cues.filter((x) => barAt(x.t) === q && !istGross(x) && !B.lauf.has(x)), f = l.length ? B.grund.get(l[l.length - 1]) : null; if (!f) { const z = batterien.find((x) => x.schuesse.some((y) => barAt(y.t) === q)); if (!z) break; weg(z.schuesse); batterien.splice(batterien.indexOf(z), 1); continue; } weg(l.filter((x) => B.grund.get(x) === f));
  }
  B.cues.sort((a, b) => a.t - b.t || a.x - b.x);
  return { cues: B.cues, komodo: kom, raster: G, defs, batterien, akte: plan5, stark, grund, figurVon: B.grund, lauf: B.lauf, dunkel: hoehen, erster: tFirst, takte: bars.map((b, i) => ({ takt: i + 1, t: b.t, akt: AKT[rolle[i]], rolle: i < start || i > last ? 'still' : rolle[i], typ: takt[i].s.type, I: takt[i].I, pal: takt[i].pal, figuren: takt[i].fig })) };
}
/** Choreografie eines Stücks. A aus analyze(); plan (optional) aus der KI-Regie. → Cue[] nach Zeit sortiert */
export function choreograph(A, opts) { return planShow(A, opts).cues; }

// ---- KI-Regie: Eingabe und Plan
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, n) : '');
const z = (v) => Math.round(clamp(v || 0, 0, 1) * 9);
const TYPEN = { fontaene: 'Funkenstrahl', komet: 'steigender Stern mit Schweif', mine: 'schlagartiger Auswurf', wasserfall: 'Funkenvorhang', roemisch: 'mehrere Leuchtkugeln nacheinander', flamme: 'kurzer Feuerstoß', salutkette: 'Reihe schneller Knalle', rad: 'drehendes Funkenrad', bengal: 'farbiges Leuchten', wirbel: 'kreiselnder Schwärmer', lanzen: 'brennendes Lichterbild' };
const LEISE = { fontaene: 'leise', wasserfall: 'leise', bengal: 'fast lautlos', lanzen: 'fast lautlos', rad: 'leises Sprühen', komet: 'dumpfer Abschuss', mine: 'kurzer Schlag', roemisch: 'Reihe leiser Schüsse', flamme: 'dumpfes Fauchen', salutkette: 'Trommelwirbel aus Knallen', wirbel: 'pfeift' };
/** Vorgeschlagene Akte als Taktspannen (leisester Teil bis Schlusspunkt) */
function bogen(A) { const p = akte(A), o = []; if (!p) return o; const NAME = { hoehe: 'erster Höhepunkt', tal: 'Tal', stufe: 'Aufbau', klimax: 'Hauptklimax', schluss: 'letzter Schlag', eroeffnung: 'Eröffnung', steigerung: 'Steigerung', finale: 'Finale', nachbild: 'Nachbild' }; for (let b = p.start; b <= p.last; b++) { const r = p.rolle[b], v = o[o.length - 1]; if (v?.teil === NAME[r]) v.bis = b + 1; else o.push({ akt: AKT[r], teil: NAME[r], ab: b + 1, bis: b + 1 }); } return o; }
/** Kompakte Messwerte für die KI, ohne Titel oder Dateinamen. katalog: { rockets, ground, minis, bomben } */
export function planInput(A, { rockets = [], ground = GROUND, minis = MINIS, bomben = BOMBEN } = {}) {
  const s1 = (v) => Math.round(v * 10) / 10, reihe = (l, f) => l.map(f).join(''), on = (b) => { let n = 0; for (const k of ['low', 'mid', 'high']) for (const o of A.onsets?.[k] || []) if (o.t >= b.t && o.t < b.end) n++; return clamp(n / 28, 0, 1); };
  const rakete = (r) => { const p = profile(r); return { id: r.id, name: text(r.name, 28), was: [...new Set((r.stages || []).map((s) => s.shape))].join('+') + (p.glanz ? ', glitzert' : '') + (p.haengt ? ', hängt lange' : '') + (p.salut ? ', harter Knall' : '') + '; ' + klangText(p), m: Math.round(p.size), s: s1(p.life), ...(p.multi ? { stufen: p.times.map(s1) } : {}) }; };
  return { dauer: s1(A.duration), bpm: A.bpm, takte: A.bars.length, puls: s1(A.clarity ?? 1), skala: 'laut, bass, hoehen, melodie, dichte: eine Ziffer 0-9 je Takt',
    abschnitte: A.sections.map((s) => { const l = A.bars.slice(s.bar, s.bar + s.bars); return { ab: s.bar + 1, bis: s.bar + s.bars, t: s1(Math.max(0, s.t)), typ: s.type, energie: Math.round(s.energy * 100) / 100, gruppe: s.group, laut: reihe(l, (b) => z(b.loud)), bass: reihe(l, (b) => z(b.low)), hoehen: reihe(l, (b) => z(b.high)), melodie: reihe(l, (b) => z(b.pitch)), dichte: reihe(l, (b) => z(on(b))) }; }),
    bogen: bogen(A), drops: A.drops.map((d) => { let i = 0; A.bars.forEach((b, k) => { if (b.t <= d.t + 0.1) i = k; }); const b = A.bars[i]; return { takt: i + 1, schlag: clamp(Math.round((d.t - b.t) / (b.end - b.t) * 4) + 1, 1, 4), t: s1(d.t), kraft: s1(d.power) }; }),
    figuren: FIGUREN, boden: ground.map((e) => ({ id: e.id, name: e.name, was: (TYPEN[e.type] || e.type) + (LEISE[e.type] ? '; ' + LEISE[e.type] : '') + (e.crackle ? ', knistert' : ''), h: e.h, s: e.dur })), minis: minis.map(rakete), gross: [...rockets.slice(0, 40), ...bomben].map(rakete) };
}
/** Fremden Plan streng begrenzen; null, wenn nichts Brauchbares darin steht */
export function normalizePlan(roh, A) {
  const M = A?.bars?.length || 0; if (!roh || typeof roh !== 'object' || !Array.isArray(roh.abschnitte) || !M) return null;
  const num = (v, a, b, d) => ((typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(+v) ? clamp(+v, a, b) : d), id = (v) => (typeof v === 'string' && /^[\w-]{1,20}$/.test(v) ? v : undefined);
  const farben = (l, min, max) => { const c = Array.isArray(l) ? l.slice(0, 8).filter((x) => typeof x === 'string' && HEX.test(x)).slice(0, max).map((x) => x.toLowerCase()) : []; return c.length >= min ? c : null; };
  const zahl = (v) => (num(v, 1, 1e6, null) === null ? null : Math.round(+v)), schlag = (v) => Math.round((num(v, 1, 4.75, 1) - 1) * 4) / 4 + 1, clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
  const drin = (v) => { const t = zahl(v); return t !== null && t >= 1 && t <= M ? t : null; };
  let aktMax = 0, nf = 0, ne = 0, bis0 = 0, inhalt = 0; const abschnitte = [];
  const l = roh.abschnitte.slice(0, 80).filter((s) => s && typeof s === 'object' && zahl(s.ab) !== null && zahl(s.ab) <= M).sort((a, b) => a.ab - b.ab);
  for (const s of l) {
    const ab = Math.max(bis0 + 1, zahl(s.ab)), bis = Math.min(M, zahl(s.bis) ?? ab); if (bis < ab) continue; bis0 = bis;
    const je = new Map(), figuren = [], einzeln = [];
    for (const f of Array.isArray(s.figuren) ? s.figuren.slice(0, 200) : []) { const t = drin(f?.takt), n = f && typeof f.figur === 'string' && Object.hasOwn(FIGUREN, f.figur) ? f.figur : null; if (!t || !n || nf >= 700 || (je.get(t) || 0) >= 4) continue; je.set(t, (je.get(t) || 0) + 1); nf++;
      figuren.push(clean({ takt: t, laenge: Math.round(num(f.laenge, 1, Math.min(16, M - t + 1), 1)), figur: n, boden: id(f.boden), minis: id(f.minis), gross: id(f.gross), hoehe: num(f.hoehe, 0, 1), groesse: num(f.groesse, 0.5, 1.5), richtung: ['links', 'rechts', 'innen', 'aussen'].includes(f.richtung) ? f.richtung : undefined })); }
    for (const e of Array.isArray(s.einzeln) ? s.einzeln.slice(0, 400) : []) { const t = drin(e?.takt), i = id(e?.id); if (!t || !i || i === 'komodo' || ne >= 1200) continue; ne++;
      einzeln.push(clean({ takt: t, schlag: schlag(e.schlag), id: i, x: num(e.x, -75, 75, 0), h: num(e.h, 8, 190), scale: num(e.scale, 0.5, 1.5), angle: num(e.angle, -50, 50), dur: num(e.dur, 0.3, 12), colors: farben(e.colors, 2, 2) })); }
    const palette = farben(s.palette, 2, 3), intensitaet = num(s.intensitaet, 0, 1, null); inhalt += figuren.length + einzeln.length + !!palette;
    const akt = Math.round(num(s.akt, 1, 5, 0)); aktMax = akt ? Math.max(aktMax, akt) : aktMax; // Akte laufen nur vorwärts
    abschnitte.push({ ab, bis, ...(akt ? { akt: aktMax } : {}), stimmung: text(s.stimmung, 120), palette, intensitaet, figuren, einzeln });
  }
  if (!inhalt) return null; const k = roh.komodo, kt = k && typeof k === 'object' ? drin(k.takt) : null;
  return { titel: text(roh.titel, 60), idee: text(roh.idee, 400), abschnitte, ...(k === null ? { komodo: null } : kt ? { komodo: { takt: kt, schlag: schlag(k.schlag) } } : {}) };
}
