// Muster: liefern Zielpunkte (Einheitsradius ≈ 1) für die Sterne einer Stufe.
const TAU = Math.PI * 2;
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fib = (n, r = 1, j = 0, R = Math.random) => Array.from({ length: n }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / n, a = i * 2.399963, q = Math.sqrt(1 - y * y), k = r * (1 + (R() - 0.5) * j);
  const w = 2.1 / Math.sqrt(n), v = [q * Math.cos(a) + (R() - 0.5) * w, y + (R() - 0.5) * w, q * Math.sin(a) + (R() - 0.5) * w], l = k / Math.hypot(...v); return [v[0] * l, v[1] * l, v[2] * l]; });
// Punkte gleichmäßig entlang eines 2D-Kurvenzugs
function along(fn, n, R, thick = 0.02) {
  const M = 900, P = []; let L = 0;
  for (let i = 0; i <= M; i++) { const p = fn(i / M); if (i && !p[2]) L += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); P.push([p[0], p[1], L]); }
  const out = []; let k = 0;
  for (let i = 0; i < n; i++) { const d = L * i / n; while (k < M - 1 && P[k + 1][2] < d) k++; const a = P[k], b = P[k + 1], f = (d - a[2]) / Math.max(1e-6, b[2] - a[2]);
    out.push([a[0] + (b[0] - a[0]) * f + (R() - 0.5) * thick, a[1] + (b[1] - a[1]) * f + (R() - 0.5) * thick, (R() - 0.5) * 0.12]); }
  return out;
}
const poly = (pts) => (t) => { const m = pts.length, x = Math.min(t, 0.99999) * m, i = x | 0, f = x - i, a = pts[i], b = pts[(i + 1) % m]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
export const SHAPES = {
  kugel: { label: 'Kugel (Chrysantheme)', fn: (n, R) => fib(n, 1, 0.1, R) },
  doppelkugel: { label: 'Kugel mit Kern', fn: (n, R) => [...fib(Math.round(n * 0.7), 1, 0.06, R), ...fib(n - Math.round(n * 0.7), 0.42, 0.1, R)] },
  weide: { label: 'Weide', fn: (n, R) => fib(n, 1, 0.35, R).map(([x, y, z]) => [x, y * 0.75 + 0.2, z]) },
  palme: { label: 'Palme', fn: (n, R) => Array.from({ length: n }, (_, i) => { const arm = i % 11, a = arm / 11 * TAU + 0.2, k = 0.72 + 0.28 * R(), up = 0.45 + 0.3 * ((arm * 7) % 5) / 5; return [Math.cos(a) * k + (R() - 0.5) * 0.07, up * k + (R() - 0.5) * 0.07, Math.sin(a) * k]; }) },
  ring: { label: 'Ring', fn: (n, R) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [Math.cos(a), Math.sin(a), (R() - 0.5) * 0.05]; }) },
  saturn: { label: 'Saturn', fn: (n, R) => { const m = n * 0.62 | 0, t = 0.42; return [...fib(m, 0.58, 0.05, R), ...Array.from({ length: n - m }, (_, i) => { const a = i / (n - m) * TAU, x = Math.cos(a) * 1.15, z = Math.sin(a) * 1.15; return [x, z * Math.sin(t) + x * 0.25, z * Math.cos(t)]; })]; } },
  herz: { label: 'Herz', fn: (n, R) => along((t) => { const a = t * TAU; return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 + 0.12]; }, n, R) },
  stern: { label: 'Stern', fn: (n, R) => along(poly(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1.05; return [Math.cos(a) * r, Math.sin(a) * r]; })), n, R) },
  schmetterling: { label: 'Schmetterling', fn: (n, R) => { const w = [[0.04, 0.12], [0.2, 0.5], [0.55, 0.88], [0.95, 0.95], [1.1, 0.68], [0.98, 0.32], [0.62, 0.04], [0.82, -0.18], [0.84, -0.55], [0.6, -0.85], [0.32, -0.72], [0.12, -0.3], [0.04, 0.12]], cr = (a, b, c, d, f) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3), m = w.length - 1, wing = (t) => { const x = Math.min(0.9999, t) * m, i = x | 0, q = (k) => w[Math.max(0, Math.min(m, k))]; return [0, 1].map((k) => cr(q(i - 1)[k], q(i)[k], q(i + 1)[k], q(i + 2)[k], x - i)); }; const a = Math.round(n * 0.4), b = Math.round(n * 0.05), P = along(wing, a, R), Q = along((t) => [0.04 + 0.3 * t * t + 0.02 * t, 0.3 + 0.62 * t], b, R, 0.01), o = [...P, ...P.map(([x, y, z]) => [-x, y, z]), ...Q, ...Q.map(([x, y, z]) => [-x, y, z])]; while (o.length < n) o.push([(R() - 0.5) * 0.05, 0.34 - 0.8 * R(), 0]); return o.slice(0, n); } },
  smiley: { label: 'Smiley', fn: (n, R) => { const q = (f) => Math.round(n * f), c = (x, y, r, m) => Array.from({ length: m }, (_, i) => [x + Math.cos(i / m * TAU) * r, y + Math.sin(i / m * TAU) * r, 0]); const a = q(0.55), b = q(0.1), m = n - a - 2 * b; return [...c(0, 0, 1, a), ...c(-0.35, 0.3, 0.12, b), ...c(0.35, 0.3, 0.12, b), ...Array.from({ length: m }, (_, i) => { const w = Math.PI * (1.12 + 0.76 * i / m); return [Math.cos(w) * 0.6, Math.sin(w) * 0.6 + 0.05, (R() - 0.5) * 0.04]; })]; } },
  spirale: { label: 'Spirale', fn: (n, R) => Array.from({ length: n }, (_, i) => { const u = Math.sqrt((i + 0.5) / n), a = u * TAU * 3; return [Math.cos(a) * u * 1.1, Math.sin(a) * u * 1.1, (R() - 0.5) * 0.06]; }) },
  galaxie: { label: 'Galaxie', fn: (n, R) => Array.from({ length: n }, (_, i) => { const u = Math.pow(R(), 0.6), a = u * 4.2 + (i % 4) * TAU / 4 + (R() - 0.5) * 0.4 * (1.3 - u), z = (R() - 0.5) * 0.35 * (1 - u); const x = Math.cos(a) * u * 1.2, y = Math.sin(a) * u * 1.2; return [x, y * 0.62 + z, y * 0.78]; }) },
  wuerfel: { label: 'Würfel', fn: (n, R) => { const V = [-0.62, 0.62], E = []; for (const a of V) for (const b of V) E.push([[-0.62, a, b], [0.62, a, b]], [[a, -0.62, b], [a, 0.62, b]], [[a, b, -0.62], [a, b, 0.62]]); const c = Math.cos(0.6), s = Math.sin(0.6), d = Math.cos(0.45), e = Math.sin(0.45); return Array.from({ length: n }, (_, i) => { const [p, q] = E[i % 12], f = (Math.floor(i / 12) + R() * 0.2) / Math.ceil(n / 12), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, z = p[2] + (q[2] - p[2]) * f, X = x * c + z * s, Z = z * c - x * s; return [X, y * d - Z * e, y * e + Z * d]; }); } },
  helix: { label: 'Doppelhelix', fn: (n) => Array.from({ length: n }, (_, i) => { const y = (i / n) * 2.4 - 1.2, a = y * 4.2 + (i % 2) * Math.PI; return [Math.cos(a) * 0.5, y, Math.sin(a) * 0.5]; }) },
  krone: { label: 'Krone (Fontäne)', fn: (n, R) => Array.from({ length: n }, () => { const a = R() * TAU, k = 0.35 + 0.3 * R(); return [Math.cos(a) * k, 0.8 + 0.35 * R(), Math.sin(a) * k]; }) },
  kreuz: { label: 'Kreuz (Crossette)', fn: (n, R) => Array.from({ length: n }, (_, i) => { const a = i % 4 * TAU / 4 + 0.78, k = 0.94 + 0.12 * R(); return [Math.cos(a) * k, Math.sin(a) * k * 0.8, (i % 2 ? 0.45 : -0.45) * k]; }) },
  punkte: { label: 'Eigene Zeichnung / Bild', fn: null },
  text: { label: 'Text', fn: null },
};
/** Liefert { pos:[[x,y,z]…], col:[[r,g,b]…]|null } für eine Stufe */
export function shapePoints(stage, n, seed = 3) {
  const R = rng(seed);
  if ((stage.shape === 'punkte' || stage.shape === 'text') && stage.points?.length) {
    const P = stage.points, pos = [], col = [];
    for (let i = 0; i < n; i++) { const p = P[i % P.length]; pos.push([p[0] + (R() - 0.5) * 0.012, p[1] + (R() - 0.5) * 0.012, (R() - 0.5) * 0.06]); if (p.length > 4) col.push([p[2], p[3], p[4]]); }
    return { pos, col: col.length ? col : null, flat: true };
  }
  const def = SHAPES[stage.shape]?.fn ? SHAPES[stage.shape] : SHAPES.kugel;
  return { pos: def.fn(n, R), col: null, flat: !['kugel', 'doppelkugel', 'weide', 'palme', 'krone'].includes(stage.shape) };
}
