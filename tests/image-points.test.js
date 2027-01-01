import test from 'node:test'; import assert from 'node:assert/strict';
import { imagePoints, strokesToPoints, maskPoints, glowColor } from '../src/image-points.js';
import { normalizeRocket } from '../src/rockets.js';
const img = (width, height, fn) => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(fn(x, y), (y * width + x) * 4); return { data, width, height }; };
const WHITE = [255, 255, 255, 255], BLACK = [0, 0, 0, 255], NONE = [0, 0, 0, 0];
const valid = (P, max) => { assert.ok(P.length > 0 && P.length <= max, 'Anzahl ' + P.length); for (const p of P) { assert.equal(p.length, 5); assert.ok(p.every(Number.isFinite)); assert.ok(Math.abs(p[0]) <= 1.0001 && Math.abs(p[1]) <= 1.0001); assert.ok(p.slice(2).every((v) => v >= 0 && v <= 1)); } };
const angularGap = (P) => { const a = P.map((p) => Math.atan2(p[1], p[0])).sort((x, y) => x - y); return Math.max(a[0] + 2 * Math.PI - a.at(-1), ...a.slice(1).map((v, i) => v - a[i])); };
const circle = (n, r, fg, bg) => img(n, n, (x, y) => (Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) < r ? fg : bg));

test('Kreis: geschlossene Kontur in Motivfarbe', () => {
  for (const n of [120, 800]) {
    const P = imagePoints(circle(n, n * 0.35, [230, 20, 20, 255], WHITE), { max: 300 }); valid(P, 300);
    assert.ok(P.length > 120, String(P.length)); assert.ok(P.every((p) => Math.abs(Math.hypot(p[0], p[1]) - 1) < 0.04)); assert.ok(angularGap(P) < 0.12, String(angularGap(P)));
    assert.ok(P.every((p) => p[2] > 0.5 && p[3] < 0.1), 'rot statt weißer Hintergrund');
    assert.ok(angularGap(P.slice(0, 40)) < 0.45, 'auch wenige Punkte zeigen den ganzen Kreis');
  }
});
test('Rechteck: Seitenverhältnis bleibt, alle vier Seiten vorhanden', () => {
  const P = imagePoints(img(400, 300, (x, y) => (x >= 50 && x < 350 && y >= 100 && y < 200 ? [40, 200, 90, 255] : BLACK)), { max: 400 }); valid(P, 400);
  const X = P.map((p) => p[0]), Y = P.map((p) => p[1]); assert.ok(Math.max(...X) > 0.99 && Math.min(...X) < -0.99); assert.ok(Math.abs(Math.max(...Y) - 1 / 3) < 0.03); assert.ok(Math.abs(Math.min(...Y) + 1 / 3) < 0.03);
  assert.ok(P.every((p) => Math.abs(Math.abs(p[0]) - 1) < 0.06 || Math.abs(Math.abs(p[1]) - 1 / 3) < 0.06), 'keine Punkte im Inneren');
  for (const side of [(p) => p[0] < -0.95, (p) => p[0] > 0.95, (p) => p[1] > 0.29, (p) => p[1] < -0.29]) assert.ok(P.filter(side).length > 20);
});
test('Transparentes schwarzes Logo: Kontur aus Alpha, leuchtet hell, y zeigt nach oben', () => {
  // Dreieck mit Spitze oben, füllt das Bild bis an den unteren Rand
  const P = imagePoints(img(200, 200, (x, y) => (y >= 20 && Math.abs(x - 100) < (y - 20) / 2 ? BLACK : NONE)), { max: 300 }); valid(P, 300);
  assert.ok(P.every((p) => Math.min(p[2], p[3], p[4]) > 0.4));
  const w = (t) => { const x = P.filter(t).map((p) => p[0]); return Math.max(...x) - Math.min(...x); };
  assert.ok(w((p) => p[1] > 0.8) < 0.4 && w((p) => p[1] < -0.8) > 1.6, 'Spitze oben'); assert.ok(P.filter((p) => p[1] < -0.95 && Math.abs(p[0]) < 0.7).length > 15, 'Unterkante am Bildrand');
});
test('Leere und einfarbige Bilder ergeben keine Punkte', () => {
  assert.deepEqual(imagePoints(img(64, 64, () => NONE)), []); assert.deepEqual(imagePoints(img(64, 64, () => WHITE)), []); assert.deepEqual(imagePoints(img(64, 64, () => [90, 20, 200, 255])), []);
  assert.deepEqual(imagePoints({ data: [], width: 0, height: 0 }), []); assert.deepEqual(imagePoints(img(1, 1, () => WHITE)), []);
});
test('Detail-Regler: mehr Detail findet schwächere Kanten', () => {
  const im = img(200, 200, (x, y) => (Math.hypot(x - 100, y - 100) < 20 ? [215, 215, 215, 255] : Math.hypot(x - 100, y - 100) < 80 ? WHITE : BLACK));
  const inner = (d) => imagePoints(im, { detail: d }).filter((p) => Math.hypot(p[0], p[1]) < 0.5).length; assert.equal(inner(0), 0); assert.ok(inner(1) > 20, String(inner(1)));
});
test('Punkte überstehen normalizeRocket', () => { const P = imagePoints(circle(100, 30, WHITE, BLACK)); assert.equal(normalizeRocket({ stages: [{ shape: 'punkte', points: P }] }).stages[0].points.length, P.length); });
test('Striche: gleichmäßig nach Bogenlänge, einzelne Tupfer bleiben', () => {
  const P = strokesToPoints([{ color: '#ff0000', pts: [[-1, 0], [-0.9, 0], [1, 0]] }, { color: '#0000ff', pts: [[0, 0.5]] }], 101); valid(P, 101);
  const x = P.filter((p) => p[1] === 0).map((p) => p[0]).sort((a, b) => a - b), d = x.slice(1).map((v, i) => v - x[i]); assert.ok(x.length > 90); assert.ok(Math.max(...d) - Math.min(...d) < 0.001);
  assert.deepEqual(P.filter((p) => p[1] === 0.5), [[0, 0.5, 0, 0, 1]]); assert.deepEqual(strokesToPoints([], 100), []);
  assert.ok(strokesToPoints(Array.from({ length: 50 }, () => ({ color: '#ffffff', pts: [[0, 0], [1, 1]] })), 20).length <= 20);
});
test('Fläche füllen und dunkle Farben aufhellen', () => { valid(maskPoints(img(100, 40, (x) => (x > 20 && x < 60 ? WHITE : NONE)), '#ffcc00', 200), 200); const c = glowColor(0.02, 0.05, 0.3); assert.ok(c[2] > 0.5 && c[0] < 0.05); });
