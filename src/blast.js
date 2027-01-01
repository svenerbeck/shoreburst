// Klangmaterial: Knall, Abschuss und Prasseln kommen aus echten Aufnahmen (public/sounds, siehe QUELLEN.md und scripts/klang-bibliothek.mjs).
// Hier steht nur, welche Aufnahme zu welcher Rakete gehört, und das Zusammensetzen längerer Geräuschbetten aus Aufnahme-Körnern.
import { rng } from './shapes.js';
export const SR = 48000, SIZE0 = 60, T0 = 0.0030; // Bezugsbombe: 60 m Radius, 3,0 ms Druckdauer
const CHARGE = { donner: 1.9, gross: 1.2, sog: 1.45, mittel: 0.66, klein: 0.38 };
export const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** Akustische Kennwerte einer Stufe. q = lineare Ladungsgröße (∝ Masse^⅓): Druckdauer und Schalldruck wachsen beide mit q. */
export function traits(s) { const q = s.size / SIZE0 * (CHARGE[s.sound] ?? 1); return { q, T: T0 * q, amp: q, each: s.origin === 'sterne' }; }
/** Knall-Aufnahmen nach Größe aus den Feuerwerks-Bibliotheken; fehlt eine Datei, springt eine andere derselben Größe ein */
export const FAMILIE = {
  tief: ['lib_tief1', 'lib_tief2', 'lib_tief3', 'rec_brokat', 'lib_tief5', 'lib_tief6', 'rec_weide', 'rec_tief2', 'rec_phoenix1', 'rec_phoenix2'], gross: ['lib_gross1', 'lib_gross2', 'lib_gross3', 'lib_gross4', 'lib_gross5'], schlag: ['rec_salut', 'lib_schlag2', 'lib_schlag3', 'lib_gross2'],
  mittel: ['lib_mittel1', 'lib_mittel2', 'lib_mittel3', 'lib_mittel4', 'lib_mittel5'], klein: ['lib_klein1', 'lib_klein2', 'lib_klein3', 'lib_klein4', 'lib_klein5', 'lib_klein6', 'lib_klein7', 'lib_klein8', 'lib_mittel4', 'lib_mittel5'],
  start: Array.from({ length: 8 }, (_, i) => 'lib_start' + (i + 1)), schuss: Array.from({ length: 5 }, (_, i) => 'lib_schuss' + (i + 1)), flamme: ['lib_flamme1', 'lib_flamme2', 'lib_flamme3', 'lib_flamme4'],
};
/** Goldweide (Taste 1) und Königspalme (Taste 6) behalten ihren Knall und teilen ihn mit niemandem */
export const FEST = ['rec_weide', 'rec_tief2'];
export const KNALLE = [...new Set(['tief', 'gross', 'schlag', 'mittel', 'klein'].flatMap((k) => FAMILIE[k]))];
export const PFEIFEN = [1, 2, 3, 4, 5].map((i) => 'lib_pfeifen' + i), HEULER = [1, 2, 3, 4].map((i) => 'lib_heuler' + i);
export const TOENE = [...PFEIFEN, ...HEULER, 'rec_schwarm', 'lib_funken', 'lib_strahl', 'lib_prassel', 'lib_knack', 'lib_knatter', 'rec_komodo', 'jubel'];
// Stammklang je Rakete und Stufe: [Aufnahme, Abspielrate 0,85–1,15]
const STAMM = {
  weide: [['rec_weide', 1]], chrys: [['lib_gross3', 0.97]], herz: [['lib_mittel1', 0.92]], saturn: [['lib_gross2', 1.04]], strobe: [['lib_mittel2', 0.95]], palme: [['rec_tief2', 1]], drachenei: [['lib_gross5', 1]], falter: [['lib_mittel3', 1.05]], galaxie: [['lib_tief5', 0.92]], phoenix: [['rec_phoenix1', 1], ['rec_phoenix2', 1]], kaskade: [['lib_mittel4', 0.96], ['lib_klein1', 1], ['lib_schlag3', 0.92]], quanten: [['lib_mittel5', 1], ['lib_tief6', 0.95], ['lib_schlag2', 1]],
  m_pfeife: [['lib_klein7', 1.06]], m_stern: [['lib_klein1', 1]], m_knister: [['lib_klein3', 0.93]], m_blitz: [['lib_klein4', 1.08]],
  b_kamuro: [['lib_tief1', 0.95]], b_peonie: [['lib_gross4', 1]], b_dahlie: [['lib_tief6', 1.1]], b_pferd: [['lib_tief3', 1.12]], b_crossette: [['lib_mittel1', 1.12], ['lib_klein5', 1]], b_geist: [['lib_tief3', 0.9]], b_fische: [['lib_mittel3', 0.88]], b_brokat: [['rec_brokat', 1]], b_salut: [['rec_salut', 1]], b_tausend: [['lib_klein7', 0.9], ['lib_klein2', 1]], b_wechsel: [['lib_gross1', 0.88]], b_diadem: [['lib_tief5', 1.12]], komodo: [null, null, ['lib_tief1', 0.9], ['lib_tief2', 0.88]],
};
/** Welche Aufnahme eine Stufe bekommt. Eigene Raketen: aus der Kennung, passend zur Ladung */
export function recipe(s, seed) {
  const t = traits(s), id = String(seed), key = Object.keys(STAMM).filter((k) => id.startsWith(k)).sort((a, b) => b.length - a.length)[0], st = key ? STAMM[key][+id.slice(key.length) || 0] : null, q = t.q, h = hash(id);
  const fam = s.sound === 'donner' && q > 0.6 ? 'schlag' : q > 1.35 ? 'tief' : q > 0.95 ? 'gross' : q > 0.45 ? 'mittel' : 'klein', L = FAMILIE[fam], own = L.filter((n) => !FEST.includes(n)), [name, rate] = st || [own[h % own.length], 0.88 + 0.26 * ((h >>> 8) % 100) / 100];
  return { t, q, fam: Object.keys(FAMILIE).find((k) => !FEST.includes(name) && FAMILIE[k].includes(name)) || 'tief', name, rate };
}
/** Lautstärke nach Ladung q (Bezug: Königspalme, q = 1,52). Darunter fast proportional zum Schalldruck, darüber flacher, weil die Anlage nach oben begrenzt ist */
export const kraft = (q) => 0.84 * (q / 1.52) ** (q < 1.52 ? 0.85 : 0.35);
/** Ausklang nach Ladung: kleine Knalle kurz und trocken (kurz = Sekunden bis Stille), große rollen tief über Wasser und Stadt nach (roll = Anteil, lang = Sekunden).
 *  Vorbild ist der Schlussring der Kettenreaktion (Taste Q, q = 3,2): dort klingt das Nachrollen richtig, kleinere Bomben bekommen es anteilig */
export const ausklang = (q) => ({ kurz: q < 0.95 ? 0.35 + 1.6 * q : 0, roll: q > 0.85 ? 1.7 * Math.min(1, (q - 0.85) / 1.25) ** 0.5 : 0, lang: 2 + 0.92 * Math.min(3.2, q), zweit: 0.55 + 0.1 * Math.min(3.2, q), dunkel: 520 / Math.max(1, q) ** 0.45 });
/** Einsatz einer Aufnahme in Samples (mp3-Vorlauf entfernen) */
export const onset = (x, th = 0.05) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const i = x.findIndex((v) => Math.abs(v) > m * th); return Math.max(0, i - 40); };
/** Längeres Geräusch aus zufällig aneinandergeblendeten Körnern echter Aufnahmen. dichte(t) formt die Lautstärke; schleife: nahtlos */
export function korn(quellen, sec, seed, { rate = 1, streu = 0.12, grain = 0.16, dichte = null, schleife = true } = {}) {
  const Q = quellen.filter(Boolean), n = sec * SR | 0, R = rng(hash(seed)), out = [new Float32Array(n), new Float32Array(n)]; if (!Q.length) return out;
  const G = grain * SR | 0; for (let p = 0; p < n; p += G >> 1) for (let ch = 0; ch < 2; ch++) { const x = Q[R() * Q.length | 0], r = rate * (1 - streu + 2 * streu * R()), from = R() * Math.max(1, x.length - G * r - 2), g = (0.7 + 0.6 * R()) * (dichte ? dichte(p / SR) : 1); for (let i = 0; i < G; i++) { let k = p + i; if (k >= n) { if (!schleife) break; k -= n; } const u = from + i * r, a = u | 0; if (a + 1 >= x.length) break; out[ch][k] += (x[a] + (x[a + 1] - x[a]) * (u - a)) * Math.sin(Math.PI * i / G) * g; } }
  return pegel(out, 0.15);
}
const pegel = (xs, r) => { let e = 0; for (const x of xs) for (const v of x) e += v * v; const g = r / Math.sqrt(e / xs.length / xs[0].length + 1e-12); for (const x of xs) for (let i = 0; i < x.length; i++) x[i] = Number.isFinite(x[i]) ? Math.max(-1, Math.min(1, x[i] * g)) : 0; return xs; };
/** Welches Geräusch der sichtbare Effekt nach dem Knall macht: Dichte (Knackser je Sekunde), Wucht und Lautstärke wachsen mit der Ladung, die Dauer folgt der Brenndauer.
 *  von = Beginn als Anteil der Brenndauer, dreh = Spirale: das Knattern kreist und pulst mit. null = Leuchtsterne, die auch in echt lautlos brennen */
export function effektton(s, q) {
  const w = Math.min(1, q / 2.6), k = Math.min(1.1, kraft(q) / 0.84) * (0.35 + 0.65 * w), T = (dichte, wucht, laut, von, dreh = false) => ({ dichte, wucht, laut: laut * 0.74 * k, von, dreh });
  if (s.motion === 'wirbel') return T(110 + 70 * w, 0.15 + 0.6 * w, 0.64, 0.03, true); if (s.motion === 'schwarm') return T(60, 0.15, 0.4, 0.08);
  switch (s.effect) { case 'knistern': return T(70 + 70 * w, w, 0.75, 0.39); case 'titan': return T(90, 0.8 * w, 0.52, 0.2); case 'strobe': return T(30 + 30 * w, 0.5 * w, 0.3, 0.39); case 'geist': return T(16, 0.3 * w, 0.16, 0.3); case 'funkeln': return q > 2.5 ? T(100, w, 0.42, 0.16) : T(75, 0.5 * w, 0.45, 0.2); }
  return s.trail >= 0.6 ? T(45, 0.12, 0.2, 0.25) : null; // Goldregen: leises Rieseln
}
/** Knistern und Knattern einer Bombe: einzelne echte Knackser aus der Entfernung (Fächer 0,3 s) und dazwischen kräftige Schläge (Fächer 0,5 s), zeitlich verteilt wie die sichtbaren Mikroexplosionen (fx.js).
 *  Jeder behält seinen scharfen Einsatz. wucht 0–1 (Ladung): mehr, tiefere und lautere Schläge; die Sättigung hält das Prasseln dicht */
export function knistern(s, seed, knack, { dichte = 85, wucht = 0.4, knatter = null, von = 0.39, dreh = false } = {}) {
  const L = s.life, a = L * von, b = L * 1.25, n = (L * 1.3 + 0.6) * SR | 0, out = [new Float32Array(n), new Float32Array(n)], R = rng(hash(seed)); let m = 1e-9;
  const breit = Math.min(1, 0.25 + 0.4 * (s.size || 60) / 100); // so breit, wie die Kugel am Himmel erscheint – nicht von Ohr zu Ohr
  const lage = (quelle, fach, rate, tief, laut, streu) => { const F = fach * SR | 0, Z = quelle ? quelle.length / F | 0 : 0; if (!Z || !rate) return; let t = a; while (true) { const h = Math.max(0.05, Math.sin(Math.PI * Math.min(1, (t - a) / (b - a))) ** (dreh ? 0.5 : 1.2)), kreis = (t - a) < 0 ? 0 : 5 * (1 - Math.exp(-(t - a) / 2.2)) * 2 * Math.PI, puls = dreh ? 0.12 + 0.88 * (0.5 + 0.5 * Math.cos(kreis)) ** 1.6 : 1; t += -Math.log(1 - R() * 0.999) / (rate * h * puls); if (t >= b) break;
    const g = laut * Math.exp(streu * (R() + R() + R() - 1.5)), r = tief * (0.8 + 0.4 * R()), p = dreh ? 0.5 + 0.42 * breit * Math.sin(kreis) + 0.1 * (R() - 0.5) : 0.5 + breit * (R() + R() - 1) * 0.55, gl = g * Math.sqrt(1 - p * 0.8), gr = g * Math.sqrt(0.2 + p * 0.8), q = (R() * Z | 0) * F, o = t * SR | 0; for (let i = 0; i < (F * 0.92) / r - 1 && o + i < n; i++) { const u = i * r, k = u | 0, x = quelle[q + k] + (quelle[q + k + 1] - quelle[q + k]) * (u - k); out[0][o + i] += x * gl; out[1][o + i] += x * gr; } } };
  lage(knack, 0.3, dichte * 0.6, 1.05 - 0.25 * wucht, 0.5, 1.5); lage(knatter, 0.5, dichte * (0.06 + 0.12 * wucht), 1.1 - 0.35 * wucht, 0.75 + 0.6 * wucht, 0.9);
  for (const x of out) for (const v of x) m = Math.max(m, Math.abs(v)); const D = 0.9 + 1.1 * wucht; for (const x of out) for (let i = 0; i < n; i++) x[i] = 0.95 * Math.tanh(D * x[i] / m) / Math.tanh(D); return out;
}
/** Nachtluft am Fluss: Wind, ferne Stadt, Wasser an der Kaimauer. Nahtlose Schleife */
export function ambience(sec = 16) {
  const n = sec * SR | 0, R = rng(5), f = SR | 0, laps = Array.from({ length: 34 }, () => [R() * sec, 0.12 + R() * 0.35, 0.2 + R(), R()]);
  return [0, 1].map((ch) => { const x = new Float32Array(n + f); let a = 0, b = 0, c = 0, d = 0; for (let i = 0; i < n + f; i++) { const t = i / SR, w = R() * 2 - 1; a += 0.012 * (w - a); b += 0.05 * (w - b); c += 0.25 * (w - c); d += 0.04 * (c - d); let l = 0; for (const [m, s, g, p] of laps) { const u = (t % sec - m) / s; if (u > 0 && u < 1) l += g * Math.sin(Math.PI * u) ** 2 * (ch ? p : 1 - p); } x[i] = a * (5 + 2.2 * Math.sin(t * 0.39 * 2 * Math.PI / 6.24 + ch)) + b * 0.7 + (c - d) * 0.32 * l; } const o = x.slice(0, n); for (let i = 0; i < f; i++) { const u = i / f; o[i] = x[i] * Math.sqrt(u) + x[n + i] * Math.sqrt(1 - u); } return o; });
}
/** Empfundene Lautheit (vereinfachtes K-Filter, leise Stellen ausgeblendet) in dB */
export function loudness(ch, sr = SR) { const st = 0.4 * sr | 0, E = []; const F = ch.map((x) => { const w = 1 - Math.exp(-2 * Math.PI * 60 / sr), v = 1 - Math.exp(-2 * Math.PI * 1500 / sr); let a = 0, b = 0; return (i) => { const s = x[i]; a += w * (s - a); b += v * (s - b); return s - a + 0.58 * (s - b); }; }); for (let o = 0; o + st <= ch[0].length; o += st) { let e = 0; for (const f of F) for (let i = o; i < o + st; i++) { const y = f(i); e += y * y; } E.push(e / st); } const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length), g = E.filter((e) => e > 1e-7), m = mean(g), k = g.filter((e) => e > m * 0.1); return k.length ? 10 * Math.log10(mean(k)) - 0.69 : -70; }
