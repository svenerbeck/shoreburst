// Reine Logik des Studios: Kameraspur, Drohnenflug, Kommentare, KI-Schnitt und leere Show. Läuft auch in Node (Server und Tests).
const zahl = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' && typeof v !== 'boolean' ? Math.min(b, Math.max(a, +v)) : d), r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
/** Kameras der Schnittspur: Name, Farbe auf der Zeitleiste, üblicher Bildwinkel */
export const KAMERAS = { zuschauer: { name: 'Zuschauer', farbe: '#ffb454', fov: 51 }, drohne: { name: 'Drohne', farbe: '#4fb8ff', fov: 56 }, rakete: { name: 'Rakete verfolgen', farbe: '#ff6a5a', fov: 60 }, dach: { name: 'Dachterrasse', farbe: '#b48cff', fov: 56 }, ponton: { name: 'Raketenbasis', farbe: '#ff9a3c', fov: 74 }, skyline: { name: 'Skyline', farbe: '#4fd8a0', fov: 48 } };
/** Mitte des Feuerwerks in Metern: dorthin schaut die Drohne */
export const MITTE = [0, 150, -455];
export const FLUEGE = {
  umkreisen: { name: 'Umkreisen', wp: [[0, 90, -60], [330, 120, -240], [390, 150, -520], [150, 170, -830]] }, ueberflug: { name: 'Überflug', wp: [[0, 40, 40], [0, 120, -120], [0, 250, -300], [30, 330, -520]] },
  aufstieg: { name: 'Aufstieg', wp: [[-60, 8, -90], [-40, 90, -110], [0, 210, -130], [50, 300, -150]] }, vorbei: { name: 'Vorbeiflug', wp: [[-420, 60, -180], [-150, 80, -190], [150, 95, -190], [420, 130, -200]] }, tief: { name: 'Tief übers Wasser', wp: [[-90, 7, 0], [-50, 8, -90], [10, 14, -170], [60, 60, -215]] } };
/** Fluggeschwindigkeit der Drohne in km/h, langsamste und schnellste */
export const TEMPO = [3, 400];
export const wegpunkt = (p) => (Array.isArray(p) ? [r1(zahl(p[0], -600, 600, 0)), r1(zahl(p[1], 5, 420, 90)), r1(zahl(p[2], -1000, 120, -60))] : null);
export function clipNormal(c) {
  if (!c || !Object.hasOwn(KAMERAS, c.art) || !Number.isFinite(+c.t)) return null; const K = KAMERAS[c.art], o = { t: r3(Math.max(0, +c.t)), art: c.art, fov: Math.round(zahl(c.fov, 18, 90, K.fov)) }; o.fov2 = Math.round(zahl(c.fov2, 18, 90, o.fov)); if (c.blende) o.blende = true; if (c.art === 'zuschauer') o.film = c.film !== false;
  if (c.art === 'drohne') { const w = Array.isArray(c.wp) ? c.wp.slice(0, 12).map(wegpunkt).filter(Boolean) : []; o.wp = w.length > 1 ? w : structuredClone((FLUEGE[c.flug] || FLUEGE.umkreisen).wp); o.blick = c.blick === 'flug' ? 'flug' : 'mitte'; if (Array.isArray(c.tempo) && c.tempo.length) o.tempo = o.wp.slice(1).map((_, i) => Math.round(zahl(c.tempo[i] ?? c.tempo.at(-1), TEMPO[0], TEMPO[1], 60))); } return o;
}
export const clipsNormal = (L) => (Array.isArray(L) ? L.map(clipNormal).filter(Boolean).sort((a, b) => a.t - b.t) : []);
/** Welche Kamera läuft zur Zeit T, wie weit ist sie (0–1) und wann endet sie? null vor dem ersten Schnitt */
export function kameraBei(clips, T, dauer) { let i = -1; while (i + 1 < clips.length && clips[i + 1].t <= T + 1e-4) i++; if (i < 0) return null; const c = clips[i], ende = Math.max(c.t + 0.01, clips[i + 1]?.t ?? dauer); return { clip: c, i, ende, u: Math.min(1, Math.max(0, (T - c.t) / (ende - c.t))), naechster: clips[i + 1] || null }; }
/** Schwarzblende: 1 = ganz schwarz. Jeder Clip mit blende beginnt aus dem Schwarz, der Clip davor endet darin */
export function blende(k, T, d = 0.35) { if (!k) return 0; let s = 0; if (k.clip.blende) s = Math.max(s, 1 - (T - k.clip.t) / d); if (k.naechster?.blende) s = Math.max(s, 1 - (k.ende - T) / d); return Math.min(1, Math.max(0, s)); }
// Flugbahn: weiche Kurve durch alle Wegpunkte, gleichmäßig schnell, sanft an- und abgebremst
const TAFEL = new WeakMap();
function tafel(wp) {
  let t = TAFEL.get(wp); const sig = wp.join(';'); if (t?.sig === sig) return t; const P = [], n = wp.length, q = (i) => (i < 0 ? wp[0].map((v, k) => 2 * v - wp[1][k]) : i >= n ? wp[n - 1].map((v, k) => 2 * v - wp[n - 2][k]) : wp[i]); let L = 0;
  for (let i = 0; i < n - 1; i++) for (let j = i ? 1 : 0; j <= 24; j++) { const f = j / 24, a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), p = [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); p[1] = Math.max(4, p[1]); const v = P.at(-1); if (v) L += Math.hypot(p[0] - v.p[0], p[1] - v.p[1], p[2] - v.p[2]); P.push({ p, L }); }
  t = { sig, P, L }; TAFEL.set(wp, t); return t;
}
/** Ort nach x Metern Weg */
function strecke(wp, x) { const { P, L } = tafel(wp); x = Math.min(L, Math.max(0, x)); let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].L <= x) a = m; else b = m; } const f = (x - P[a].L) / Math.max(1e-6, P[b].L - P[a].L); return P[a].p.map((v, k) => v + (P[b].p[k] - v) * f); }
const sanftWeg = (wp, u) => { const s = Math.min(1, Math.max(0, u)); return tafel(wp).L * (s * 0.55 + 0.45 * s * s * (3 - 2 * s)); };
export const flug = (wp, u) => strecke(wp, sanftWeg(wp, u));
/** Fahrplan bei eigener Geschwindigkeit: Zeit an jedem Kurvenpunkt. Um die Wegpunkte gleitet das Tempo über, am Anfang und Ende wird weich angefahren */
const PLAENE = new WeakMap();
function plan(c) {
  const t = tafel(c.wp), sig = c.tempo.join() + '|' + t.sig; let F = PLAENE.get(c); if (F?.sig === sig) return F; const { P, L } = t, n = c.wp.length - 1, M = Array.from({ length: n + 1 }, (_, i) => P[i * 24].L), v = Array.from({ length: n }, (_, i) => (c.tempo[i] ?? c.tempo.at(-1)) / 3.6);
  const bei = (x) => { let i = 0; while (i < n - 1 && M[i + 1] <= x) i++; const r = (j) => Math.max(0.01, Math.min(M[j] - M[j - 1], M[j + 1] - M[j]) * 0.25), g = (j) => { const k = Math.min(1, Math.max(0, (x - M[j] + r(j)) / (2 * r(j)))); return v[j - 1] + (v[j] - v[j - 1]) * k; }; let w = v[i]; if (i > 0 && x < M[i] + r(i)) w = g(i); else if (i < n - 1 && x > M[i + 1] - r(i + 1)) w = g(i + 1); const d = Math.max(0.01, Math.min(25, L * 0.12)); return w * Math.min(1, Math.sqrt(Math.max(0.02, Math.min(x, L - x) / d))); };
  const X = [0], Z = [0], N = Math.max(200, n * 80); for (let i = 1; i <= N; i++) { const a = L * (i - 1) / N, b = L * i / N; X.push(b); Z.push(Z.at(-1) + (b - a) / bei((a + b) / 2)); } F = { sig, X, Z, dauer: Z.at(-1) }; PLAENE.set(c, F); return F;
}
/** So lange braucht die Drohne für die ganze Bahn, in Sekunden; null = sie füllt die Einstellung */
export const flugDauer = (c) => (c.tempo?.length ? plan(c).dauer : null);
/** Ort der Drohne: u = Anteil der Einstellung, sek = Sekunden seit ihrem Beginn, vor = Anteil der Bahn voraus. Ist sie vor dem Schnitt am Ziel, schwebt sie dort */
export function flugBei(c, u, sek, vor = 0) {
  if (!c.tempo?.length) return flug(c.wp, Math.min(1, Math.max(0, u + vor))); const { X, Z } = plan(c); let a = 0, b = Z.length - 1; if (sek >= Z[b]) a = b - 1; else while (b - a > 1) { const m = (a + b) >> 1; if (Z[m] <= sek) a = m; else b = m; }
  const x = X[a] + (X[a + 1] - X[a]) * Math.min(1, Math.max(0, (sek - Z[a]) / Math.max(1e-6, Z[a + 1] - Z[a]))); return strecke(c.wp, x + vor * X.at(-1));
}
export const flugLaenge = (wp) => tafel(wp).L;
export const flugKurve = (wp) => tafel(wp).P.map((q) => q.p);

// ---- Kommentare
/** Geschätzte Sprechdauer in Sekunden, solange noch keine Aufnahme da ist */
export const sprechdauer = (text) => Math.max(0.8, 0.35 + String(text).trim().length / 14.5);
export function wortNormal(w) { const text = typeof w?.text === 'string' ? w.text.replace(/\s+/g, ' ').trim().slice(0, 300) : ''; if (!Number.isFinite(+w?.t)) return null; const o = { t: r3(Math.max(0, +w.t)), text }; if (w.ansage) o.ansage = true; if (typeof w.datei === 'string' && /^\/api\/stimme\/[0-9a-f]{32}\.(mp3|webm|m4a|ogg)$/.test(w.datei) && (w.ansage || w.zu === text)) { o.datei = w.datei; o.zu = text; if (Number.isFinite(w.dauer)) o.dauer = w.dauer; } return o; }
export const worteNormal = (L) => (Array.isArray(L) ? L.map(wortNormal).filter(Boolean).sort((a, b) => a.t - b.t) : []);

// ---- KI-Schnitt
const naechst = (t, beats, r = 0.3) => { let b = t, d = r; for (const x of beats || []) if (Math.abs(x - t) < d) { d = Math.abs(x - t); b = x; } return b; };
/** Antwort der KI prüfen: nur bekannte Kameras, kein Flackern, Schnitte auf dem Beat, Kommentare ohne Überlappung. null, wenn nichts Brauchbares drin ist */
export function schnittNormal(roh, { dauer, beats = [], kommentar = false }) {
  const o = roh?.schnitt ?? roh, C = []; let alt = null;
  for (const c of clipsNormal((Array.isArray(o?.kamera) ? o.kamera : []).slice(0, 160).map((c) => ({ ...c, t: naechst(+c?.t, beats) })))) { if (c.t >= dauer - 0.8) continue; if (alt && c.t - alt.t < 1.1) continue; if (alt && alt.art === c.art && c.art !== 'drohne' && c.art !== 'rakete' && alt.fov === c.fov && alt.fov2 === c.fov2 && !!alt.film === !!c.film) continue; C.push(c); alt = c; }
  if (!C.length) return null; if (C[0].t < 3) C[0].t = 0; else C.unshift(clipNormal({ t: 0, art: 'zuschauer' })); const W = []; let frei = 0;
  if (kommentar) for (const w of worteNormal((Array.isArray(o.kommentar) ? o.kommentar : []).slice(0, 60))) { if (!w.text) continue; const t = Math.max(w.t, frei); if (t - w.t > 2.5 || t + sprechdauer(w.text) > dauer) continue; W.push({ t: r3(t), text: w.text }); frei = t + sprechdauer(w.text) + 0.4; }
  return { kamera: C, kommentar: W };
}
/** Was die KI über Stück und Show erfährt: Zeiten und Stärken, keine Titel */
export function schnittDaten(A, cues, art, { sprache = 'en', kommentar = false, wunsch = '' } = {}) {
  const D = A.duration, gross = cues.filter((c) => art(c.id).gross), n = Math.ceil(D / 2), dicht = Array.from({ length: n }, (_, i) => cues.filter((c) => c.t >= i * 2 && c.t < i * 2 + 2).reduce((s, c) => s + (art(c.id).gross ? 3 : 1), 0));
  return { dauer: r1(D), bpm: A.beats.length ? A.bpm : null, sprache, kommentar: !!kommentar, wunsch: String(wunsch).slice(0, 500), abschnitte: (A.sections || []).slice(0, 60).map((s) => ({ ab: r1(Math.max(0, s.t)), bis: r1(s.end), typ: s.type, energie: Math.round((s.energy || 0) * 100) / 100 })), drops: (A.drops || []).slice(0, 20).map((d) => r1(d.t)), komodo: cues.filter((c) => c.id === 'komodo').map((c) => r1(c.t)), dichte_je_2s: dicht, grosse: gross.slice(0, 120).map((c) => [r1(c.t), art(c.id).name, Math.round(c.x || 0)]), stille: dicht.flatMap((d, i) => (!d && !dicht[i - 1] ? [i * 2] : [])).slice(0, 40) };
}
// ---- Leere Show ohne Musik
export const leereAnalyse = (sek) => { const n = Math.ceil(sek * 20), z = () => new Float32Array(n); return { leer: true, bpm: 120, duration: sek, fps: 20, beats: [], strength: [], energy: [], phase: 0, drops: [], low: z(), mid: z(), high: z(), onsets: { low: [], mid: [], high: [] }, bars: [], sections: [] }; };
/** Feste Zufallszahlen je Zündung: dieselbe Rakete sieht im Standbild, in der Vorschau und im Video gleich aus */
export function saat(c) { let h = 2166136261; for (const ch of `${Math.round(c.t * 1000)}|${c.id}|${c.x || 0}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) % 2147483646 + 1; }
export const wuerfel = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
