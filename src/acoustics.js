// Schallausbreitung im Freien aus der Geometrie der Szene (Meter, Sekunden, 10 °C, 70 % Luftfeuchte).
export const C = 331.3 + 0.606 * 10, REF = 200, ABS = 2.06e-9; // m/s · Bezugsentfernung · Luftabsorption in dB/(m·Hz²)
// Hausfronten: [Achse, Lage, Höhe, Reflexionsgrad]. Boden: Wasser y=0, Kai y=2,5
const WALLS = [['z', -338, 60, 0.75], ['z', 128, 32, 0.6], ['x', -235, 32, 0.45], ['x', 235, 32, 0.45]];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const airLoss = (f, d) => ABS * f * f * d; // dB
/** Dämpfung ∝ f² ist im Zeitbereich eine Gauß-Glocke: exakte FIR-Koeffizienten für den Weg d */
export function airFir(d, sr = 48000) { const sig = Math.sqrt(Math.LN10 * ABS * d / (40 * Math.PI ** 2)) * sr, n = Math.max(1, Math.ceil(sig * 4)), h = Float32Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-0.5 * ((i - n) / Math.max(0.05, sig)) ** 2)), s = h.reduce((a, b) => a + b, 0); return h.map((v) => v / s); }
export function acoustics(src, ear, right) {
  const pan = (p, d) => Math.max(-0.9, Math.min(0.9, ((p.x - ear.x) * right.x + (p.y - ear.y) * right.y + (p.z - ear.z) * right.z) / Math.max(1, d) * 0.9));
  const d = Math.max(5, dist(src, ear)), lvl = (D) => Math.min(4, REF / D), paths = [{ kind: 'direkt', d, dt: 0, gain: lvl(d), pan: pan(src, d) }];
  const refl = (kind, im, r) => { const D = dist(im, ear); paths.push({ kind, d: D, dt: (D - d) / C, gain: r * lvl(D), pan: pan(im, D) }); };
  let y = 0; const spot = ear.z + (src.z - ear.z) * ear.y / Math.max(0.1, src.y + ear.y); if (spot > 2.2) y = 2.5; if (ear.y > y) refl('boden', { x: src.x, y: 2 * y - src.y, z: src.z }, y ? 0.85 : 0.95);
  for (const [ax, w, h, r] of WALLS) { if ((src[ax] - w) * (ear[ax] - w) <= 0) continue; const im = { x: src.x, y: src.y, z: src.z, [ax]: 2 * w - src[ax] }, k = (w - ear[ax]) / (im[ax] - ear[ax]), Y = ear.y + (im.y - ear.y) * k; refl('haus', im, r * (Y <= h ? 1 : Math.exp(-(Y - h) / 45))); }
  return { d, delay: d / C, gain: lvl(d), pan: paths[0].pan, wet: Math.min(1.8, (REF / d) ** 0.5), paths: paths.filter((p) => p.gain > 0.015) }; // Nachhall breitet sich zwischen den Fronten flächig aus: Pegel ∝ 1/√r
}
/** Bewegte Quelle: Empfangszeit, Dopplerfaktor und Pegel entlang der Flugbahn pts=[{t,p}] */
export function flyby(pts, ear) { const a = pts.map(({ t, p }) => { const d = Math.max(5, dist(p, ear)); return { te: t, tr: t + d / C, gain: Math.min(4, REF / d), d }; }); return a.map((q, i) => { const u = a[Math.max(0, i - 1)], v = a[Math.min(a.length - 1, i + 1)]; return { ...q, rate: (v.te - u.te) / (v.tr - u.tr) }; }); }

/** Grenzfrequenz (−3 dB) der Luft auf dem Weg d. Aufnahmen und Anlage gleichen einen Teil schon aus: dafür den wirksamen Weg kürzen */
export const airCut = (d, max = 18000) => Math.min(max, Math.sqrt(3 / (ABS * Math.max(1, d))));
// ---- Beschallungsanlage: jeder Turm strahlt nach +z, Zeilenlautsprecher fallen flacher als 1/r ab
export const TOWER0 = 36; // Bezugsabstand: vordere innere Türme bis Standardplatz
/** Was ein Turm am Ohr liefert: Laufzeit (samt elektronischer Verzögerung), Pegel, Grenzfrequenz, Richtung */
export function tower(sp, ear, right, front = -27) {
  const dx = ear.x - sp.x, dy = ear.y - sp.y, dz = ear.z - sp.z, d = Math.max(3, Math.hypot(dx, dy, dz)), c = dz / d, back = (1 - c) / 2; // back: 0 vor dem Turm, 1 dahinter
  return { d, delay: d / C + (sp.delay ? Math.abs(sp.z - front) / C : 0), gain: Math.min(1.6, (TOWER0 / d) ** 0.75) * (1 - 0.78 * back ** 0.8), cut: airCut(d * 0.35, 16000) * (1 - 0.72 * back), pan: Math.max(-0.75, Math.min(0.75, -(dx * right.x + dy * right.y + dz * right.z) / d * 0.75)) };
}
/** Alle Türme samt maßgeblichem (lautestem) und frühestem. Der Bass strahlt rundum und trägt weiter. */
export function pa(speakers, ear, right) { const T = speakers.map((s) => tower(s, ear, right)); let lead = T[0], first = Infinity, near = Infinity; for (const q of T) { if (q.gain > lead.gain) lead = q; first = Math.min(first, q.delay); near = Math.min(near, q.d); } return { T, lead, first, bass: { delay: lead.delay, gain: Math.min(1.4, (TOWER0 / near) ** 0.55) } }; }
