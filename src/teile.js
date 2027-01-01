// Schriftzüge, Zeichnungen und Figuren in einzelne Ladungen zerlegen: jeder Buchstabe oder Strich platzt für sich, statt dass eine Explosion das fertige Bild ergibt.
import { shapePoints, rng } from './shapes.js';
/** Figuren, die flach sind und sich deshalb zerlegen lassen */
export const TEILBAR = new Set(['text', 'punkte', 'herz', 'stern', 'schmetterling', 'smiley', 'ring', 'spirale']);
export const MAX_TEILE = 14;
const mittel = (P) => [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length];
/** Gleichmäßige Aufteilung in k Gebiete; immer gleiches Ergebnis */
export function gebiete(P, k) {
  k = Math.min(k, P.length); const M = [P.reduce((a, p) => (p[0] < a[0] ? p : a))]; while (M.length < k) M.push(P.reduce((a, p) => { const d = Math.min(...M.map((m) => (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2)); return d > a[0] ? [d, p] : a; }, [-1, P[0]])[1]);
  let G = []; for (let r = 0; r < 12; r++) { G = M.map(() => []); for (const p of P) { let b = 0, bd = Infinity; M.forEach((m, i) => { const d = (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2; if (d < bd) { bd = d; b = i; } }); G[b].push(p); } G.forEach((g, i) => { if (g.length) M[i] = mittel(g); }); } return G.filter((g) => g.length);
}
/** Zusammenhängende Linien finden: Punkte, die dicht beieinander liegen, gehören zu einem Teil */
export function inseln(P) {
  const n = P.length, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), nn = P.map((p, i) => { let m = Infinity; for (let j = 0; j < n; j++) if (j !== i) { const q = d(p, P[j]); if (q > 1e-6 && q < m) m = q; } return m; }).filter(Number.isFinite).sort((a, b) => a - b), weit = Math.max(0.03, (nn[nn.length >> 1] || 0) * 2.6);
  const frei = new Set(P.keys()), G = []; while (frei.size) { const s = frei.values().next().value, L = [s]; frei.delete(s); for (let i = 0; i < L.length; i++) for (const j of frei) if (d(P[L[i]], P[j]) <= weit) { frei.delete(j); L.push(j); } G.push(L.map((i) => P[i])); } return G;
}
/** Winzige Teile (i-Punkt, Auge) hängen sich an den nächsten größeren */
function kleine(G, min) { G = G.slice().sort((a, b) => b.length - a.length); while (G.length > 1 && G.at(-1).length < min) { const g = G.pop(), m = mittel(g); let b = 0, bd = Infinity; G.forEach((q, i) => { for (const p of q) { const d = Math.hypot(p[0] - m[0], p[1] - m[1]); if (d < bd) { bd = d; b = i; } } }); G[b] = [...G[b], ...g]; } return G; }
/** Punkte einer Stufe in Gruppen, von links nach rechts */
export function gruppen(s) {
  const P = s.points?.length ? s.points : shapePoints(s, Math.min(300, s.count)).pos.map((p) => [p[0], p[1]]); let G;
  if (s.shape === 'text' && s.schnitte?.length) { G = Array.from({ length: s.schnitte.length + 1 }, () => []); for (const p of P) { let i = s.schnitte.findIndex((x) => p[0] < x); if (i < 0) i = s.schnitte.length; G[i].push(p); } G = G.filter((g) => g.length > 1); }
  else if (s.shape === 'text') { G = []; for (const g of inseln(P).sort((a, b) => Math.min(...a.map((p) => p[0])) - Math.min(...b.map((p) => p[0])))) { const l = G.at(-1); if (l && mittel(g)[0] < Math.max(...l.map((p) => p[0]))) l.push(...g); else G.push(g.slice()); } }
  else if (s.teile > 1) G = gebiete(P, s.teile);
  else { G = kleine(inseln(P), P.length * 0.03); if (G.length < 2) G = gebiete(P, 5); else if (G.length > 12) G = gebiete(P, 12); }
  if (!G.length) G = [P]; while (G.length > MAX_TEILE) G.splice(-2, 2, [...G.at(-2), ...G.at(-1)]); return G.map((g) => [mittel(g)[0], g]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
}
/** Wann welches Teil platzt, in Sekunden nach dem ersten */
export function zeiten(n, folge, abstand, R) {
  const I = Array.from({ length: n }, (_, i) => i), m = (n - 1) / 2; let rang = I; if (folge === 'rechts') rang = I.map((i) => n - 1 - i); else if (folge === 'mitte') rang = I.map((i) => Math.floor(Math.abs(i - m) + 0.01)); else if (folge === 'zufall') { const L = I.slice(); for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } rang = L; } return rang.map((r) => r * abstand);
}
const LEISE = { donner: 'mittel', gross: 'mittel', mittel: 'klein', klein: 'klein', sog: 'klein', still: 'still' }, teilt = (s) => s.aufbau && s.aufbau !== 'zusammen' && s.origin !== 'sterne' && s.origin !== 'verwandeln' && TEILBAR.has(s.shape) && (s.shape !== 'text' && s.shape !== 'punkte' || s.points?.length);
const merk = new WeakMap();
/** null = die Rakete bleibt, wie sie ist. Sonst {traeger, gruppen:[{s, art, at, dauer, teile:[{r, x, y, ab}]}]}; x und y in Einheiten der Ausdehnung */
export function zerlege(r) {
  if (!r?.stages || r.type) return null; if (merk.has(r)) return merk.get(r); let Z = null;
  if (r.stages.some(teilt)) {
    const rest = [], gr = []; let at = 0, letzt = 0;
    for (let k = 0; k < r.stages.length; k++) { const s = r.stages[k]; at += k ? s.delay || 0 : 0; if (!teilt(s)) { rest.push({ ...s, delay: rest.length ? at - letzt : 0 }); if (rest.length === 1) rest.ab = at; letzt = at; continue; }
      const folgt = []; let nach = 0; while (k + 1 < r.stages.length && ['sterne', 'verwandeln'].includes(r.stages[k + 1].origin)) { const f = r.stages[++k]; folgt.push(f); nach += f.delay || 0; }
      const v = s.streuung || 0, R = rng(k * 31 + 7), G = gruppen(s), N = G.reduce((a, g) => a + g.length, 0), ab = zeiten(G.length, s.folge, s.abstand ?? 0.16, R).map((t) => Math.max(0, t + (R() - 0.5) * v * 0.9 * (s.abstand ?? 0.16)));
      const teile = G.map((g, i) => { const X = g.map((p) => p[0]), Y = g.map((p) => p[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, m = Math.max(0.05, ...g.map((p) => Math.hypot(p[0] - cx, p[1] - cy))), w = (R() - 0.5) * 0.7 * v, c = Math.cos(w), q = Math.sin(w), f = m * (1 + (R() - 0.5) * 0.4 * v), anteil = g.length / N, farben = s.bunt && i % 2 ? [s.colors[1], s.colors[0]] : s.bunt ? [s.colors[0], s.colors[0]] : s.colors;
        const st = { ...s, shape: 'punkte', delay: 0, origin: 'zentrum', points: g.map((p) => { const a = (p[0] - cx) / m, b = (p[1] - cy) / m; return [a * c - b * q, a * q + b * c, ...p.slice(2)]; }), count: Math.max(g.length, Math.round(s.count * anteil)), size: s.size * f, colors: farben, sound: LEISE[s.sound] || 'klein', aufbau: undefined, teil: true };
        return { x: cx + (R() - 0.5) * 0.3 * v * m, y: cy + (R() - 0.5) * 0.5 * v * m, ab: ab[i], r: { ...r, id: `${r.id}~${k}.${i}`, whistle: r.whistle && !i, stages: [st, ...folgt.map((e) => ({ ...e, aufbau: undefined, size: e.size * f, count: Math.max(20, Math.round(e.count * anteil)), sound: LEISE[e.sound] || 'klein' }))] } }; });
      gr.push({ s, art: s.aufbau, at, teile, dauer: Math.max(...ab) }); at += nach; }
    // Bei „Buchstabe für Buchstabe“ trägt eine Rakete alle Ladungen hinauf und öffnet sich mit einem kleinen Schlag
    const s0 = gr[0].s, oeffnet = gr[0].at === 0 && gr[0].art === 'teile' ? [{ delay: 0, origin: 'zentrum', leicht: true, shape: 'kugel', count: 26, size: 10, life: 0.5, colors: [s0.colors[1], s0.colors[0]], trail: 0.1, gravity: 0.4, effect: 'keiner', motion: 'normal', sound: s0.sound === 'still' ? 'still' : 'klein' }] : [];
    if (rest.length) rest[0] = { ...rest[0], delay: oeffnet.length ? rest.ab : 0 }; const L = [...oeffnet, ...rest]; Z = { traeger: L.length ? { ...r, id: r.id + '~T', stages: L } : null, spaet: oeffnet.length ? 0 : rest.ab || 0, gruppen: gr };
  } merk.set(r, Z); return Z;
}
/** Vorlauf vom Öffnen der Trägerrakete bis zum ersten Buchstaben */
export const AUSWURF = 0.38;
/** So viel länger steht eine zerlegte Rakete am Himmel */
export const laenger = (r) => { const Z = zerlege(r); return Z ? Math.max(...Z.gruppen.map((g) => g.dauer)) + AUSWURF : 0; };
