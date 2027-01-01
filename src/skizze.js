// Schlanke Vorschau fürs Planen: Strichzeichnung des Feuerwerks aus Sicht der Kamera und ein Plan von oben. Reines 2D, kostet fast nichts.
import { zerlege, laenger, AUSWURF } from './teile.js';
import * as THREE from 'three'; import { BREIT } from './echt/spiel.js'; import { REIHE, FERN } from './echt/orte.js'; import { wuerfel, saat, flugKurve, MITTE } from './regieplan.js';
const P = new THREE.Vector3(), KUGEL = Array.from({ length: 34 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 34, q = Math.sqrt(1 - y * y), a = i * 2.399963; return [q * Math.cos(a), y, q * Math.sin(a)]; }), proj = (cam, W, H, x, y, z) => { P.set(x, y, z).project(cam); return P.z > 1 ? null : [(P.x + 1) / 2 * W, (1 - P.y) / 2 * H]; };
const sterne = new WeakMap(); // Motive (Text, Zeichnung) mit wenigen Punkten andeuten
function form(s) { let L = sterne.get(s); if (!L) { const Q = s.points; if (Q?.length) { const n = Math.min(150, Q.length), c = (v) => Math.round(255 * Math.min(1, Math.max(0, v)) ** 0.45); L = Array.from({ length: n }, (_, i) => { const p = Q[Math.floor(i * Q.length / n)]; return [p[0], p[1], 0, p.length > 4 ? `rgb(${c(p[2])},${c(p[3])},${c(p[4])})` : null]; }); } else L = s.shape === 'herz' ? Array.from({ length: 34 }, (_, i) => { const a = i / 34 * 6.2832; return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16, 0]; }) : s.shape === 'ring' ? Array.from({ length: 34 }, (_, i) => [Math.cos(i / 34 * 6.2832), Math.sin(i / 34 * 6.2832), 0]) : KUGEL; sterne.set(s, L); } return L; }
/** Wie lange eine Zündung zu sehen ist (Sekunden nach dem Zeitpunkt der Marke) */
export const nachher = (r, c) => (r.type ? (c.dur || r.dur || 1.5) + 1.5 : r.stages.reduce((m, s) => { m.at += s.delay || 0; m.e = Math.max(m.e, m.at + s.life); return m; }, { at: 0, e: 0 }).e + laenger(r));
/** q: { T, cues, rakete(id), bahn(c) → {from,to}, steig(c), cam, wahl, dunkel } */
export function skizze(g, W, H, q) {
  const { T, cam } = q; g.fillStyle = '#05070c'; g.fillRect(0, 0, W, H); const h = proj(cam, W, H, cam.position.x + q.vor.x * 9000, 0, cam.position.z + q.vor.z * 9000), hy = h ? h[1] : H * 2; if (hy < H) { g.fillStyle = '#0a1018'; g.fillRect(0, hy, W, H); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, hy, W, 1); }
  // Abschussreihe im Wasser
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; { const a = proj(cam, W, H, -90, 1, REIHE), b = proj(cam, W, H, 90, 1, REIHE); if (a && b) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } }
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const k = Math.max(1, W / 400);
  for (const c of q.cues) {
    const r = q.rakete(c.id); if (!r) continue; const st = r.type ? 0 : q.steig(c), s = T - c.t; if (s < -st || s > nachher(r, c)) continue; const on = c === q.wahl;
    if (r.type) { boden(g, W, H, cam, r, c, s, k); continue; }
    const B = q.bahn(c), to = B.to, from = B.from; if (s < 0) { const u = 1 + s / st, e = (v) => 1 - (1 - v) ** 1.95, a = e(Math.max(0, u - 0.12)), b = e(u), L = (v) => proj(cam, W, H, from.x + (to.x - from.x) * v, from.y + (to.y - from.y) * v, from.z + (to.z - from.z) * v), p0 = L(a), p1 = L(b); if (p0 && p1) { g.strokeStyle = r.tail || '#ffc46b'; g.lineWidth = 1.6 * k; g.beginPath(); g.moveTo(...p0); g.lineTo(...p1); g.stroke(); } continue; }
    const Z = zerlege(r); if (Z) for (const G of Z.gruppen) for (const q of G.teile) { const e = q.r.stages[0], z = s - G.at - q.ab - (G.art === 'teile' ? AUSWURF : 0); if (z < 0 || z > e.life) continue; const gr = c.scale || 1, R = e.size * gr * Math.log(1 + 2.5 * z) / 1.609, ox = to.x + q.x * G.s.size * gr, oy = to.y + q.y * G.s.size * gr - 2 * z * z * 0.4; g.globalAlpha = Math.min(1, (e.life - z) / (e.life * 0.45)); for (const [x, y, , eigen] of form(e)) { const a = proj(cam, W, H, ox + x * R, oy + y * R, to.z); if (a) { g.fillStyle = eigen || (c.colors || e.colors)[0]; g.fillRect(a[0] - k, a[1] - k, 2 * k, 2 * k); } } g.globalAlpha = 1; }
    let at = 0; (Z ? Z.traeger?.stages || [] : r.stages).forEach((e, i) => { at += i ? e.delay : 0; const z = s - at; if (z < 0 || z > e.life) return; const R = e.size * (c.scale || 1) * Math.log(1 + 2.5 * z) / 1.609, fall = 4.9 * (e.gravity ?? 0.5) * z * z * 0.55, C = (i ? null : c.colors) || e.colors, auf = Math.min(1, (e.life - z) / (e.life * 0.45)); g.globalAlpha = auf; g.lineWidth = (on ? 2.4 : 1.6) * k;
      for (const [x, y, d, eigen] of form(e)) { const a = proj(cam, W, H, to.x + x * R, to.y + y * R - fall, to.z + d * R); if (!a) continue; g.strokeStyle = g.fillStyle = eigen || C[0]; if (e.trail > 0.3) { const b = proj(cam, W, H, to.x + x * R * 0.72, to.y + y * R * 0.72 - fall * 0.5, to.z + d * R * 0.72); if (b) { g.beginPath(); g.moveTo(...b); g.lineTo(...a); g.stroke(); } } else g.fillRect(a[0] - k, a[1] - k, 2 * k, 2 * k); } g.globalAlpha = 1;
      if (z < 0.12) { const m = proj(cam, W, H, to.x, to.y, to.z); if (m) { g.globalAlpha = 1 - z / 0.12; g.fillStyle = '#fff'; g.beginPath(); g.arc(...m, 9 * k, 0, 7); g.fill(); g.globalAlpha = 1; } } });
  }
  g.globalCompositeOperation = 'source-over';
  const w = q.wahl && !q.rakete(q.wahl.id)?.type && q.rakete(q.wahl.id) ? proj(cam, W, H, ...q.bahn(q.wahl).to.toArray()) : null; if (w) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.arc(...w, 7 * k, 0, 7); g.stroke(); }
}
function boden(g, W, H, cam, e, c, s, k) {
  const x = (c.x || 0) * BREIT, z = REIHE - 8 + (c.z || 0), h = (c.h || e.h || 20) * 1.6, dur = c.dur || e.dur || 1.5, w = (c.angle || 0) * Math.PI / 180, C = c.colors || e.colors, R = wuerfel(saat(c)), strich = (dx, a, b, farbe) => { const p = proj(cam, W, H, x + dx * a + Math.sin(w) * a, 2 + Math.cos(w) * a, z), q = proj(cam, W, H, x + dx * b + Math.sin(w) * b, 2 + Math.cos(w) * b, z); if (p && q) { g.strokeStyle = farbe; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } }; g.lineWidth = 1.5 * k;
  if (e.type === 'komet' || e.type === 'wirbel') { const v = Math.min(1, s / Math.max(0.6, dur * 0.8)), y = h * (1 - (1 - v) ** 2); g.globalAlpha = Math.max(0, 1 - Math.max(0, s - dur * 0.7) / 0.8); strich(0, Math.max(0, y - 14), y, C[0]); }
  else if (e.type === 'mine') { const y = h * (1 - Math.exp(-3 * s)); g.globalAlpha = Math.max(0, 1 - s / 1.8); for (let i = 0; i < 12; i++) strich((i - 5.5) * 0.075, y * 0.6, y * (0.8 + 0.3 * R()), C[i % 2]); }
  else if (s < dur + 0.4) { g.globalAlpha = Math.min(1, (dur + 0.4 - s) / 0.5); const n = e.type === 'wasserfall' ? 16 : 9; for (let i = 0; i < n; i++) { const a = e.type === 'wasserfall' ? 0 : (i - 4) * 0.045, y = h * Math.min(1, s * 3) * (0.7 + 0.3 * Math.sin(s * 9 + i * 2.1)); if (e.type === 'wasserfall') { const p = proj(cam, W, H, x - 30 + i * 4, h, z), q = proj(cam, W, H, x - 30 + i * 4, Math.max(1, h - y), z); if (p && q) { g.strokeStyle = C[0]; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } } else strich(a, 0, y, C[i % 2]); } }
  g.globalAlpha = 1;
}
// ---------- Plan von oben
/** Ausschnitt in Metern: Zuschauer unten, Feuerwerk oben. Für Drohnenflüge größer */
export const AUSSCHNITT = { raketen: { x: 175, vorn: 30, hinten: -700 }, drohne: { x: 620, vorn: 130, hinten: -1000 } };
export const karte = (W, H, A) => ({ x: (m) => W / 2 + m / A.x * W / 2, y: (z) => (A.vorn - z) / (A.vorn - A.hinten) * -H + H, mx: (p) => (p - W / 2) / (W / 2) * A.x, mz: (p) => A.vorn - (H - p) / H * (A.vorn - A.hinten) });
export const platz = (r, c) => (r?.type ? [(c.x || 0) * BREIT, REIHE - 8 + (c.z || 0)] : [(c.x || 0) * BREIT, (r?.mini ? -110 : c.id === 'komodo' ? -205 : -172) + FERN + (c.z || 0)]);
/** Umkehrung: Meter im Plan → x und z der Zündung, in den Grenzen des Spiels */
export function vonPlatz(r, X, Z) { const g = r?.type ? 45 : 75, z0 = r?.type ? REIHE - 8 : (r?.mini ? -110 : -172) + FERN, c = (v, a, b) => Math.min(b, Math.max(a, v)); return { x: Math.round(c(X / BREIT, -g, g) * 10) / 10, z: Math.round(c(Z - z0, r?.type ? -120 : -180, r?.type ? 130 : 230)) }; }
export function plan(g, W, H, A, { ort, texte, font }) {
  const K = karte(W, H, A); g.fillStyle = '#070b12'; g.fillRect(0, 0, W, H); g.font = `11px ${font}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const sch = A.hinten < -800 ? 200 : 100; for (let z = -sch; z > A.hinten; z -= sch) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, K.y(z), W, 1); g.fillStyle = 'rgba(255,255,255,.34)'; g.fillText(-z + ' m', 6, K.y(z) - 7); } g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(W / 2, 0, 1, H);
  g.fillStyle = 'rgba(79,184,255,.20)'; g.fillRect(K.x(-88), K.y(REIHE - 8) - 2.5, K.x(88) - K.x(-88), 5); g.fillStyle = 'rgba(255,255,255,.55)'; g.textAlign = 'right'; g.fillText(texte.boden, W - 6, K.y(REIHE - 8) + 10); g.fillText(texte.himmel, W - 6, K.y(-172 + FERN) - 9);
  const vx = K.x(0), vy = K.y(2); g.fillStyle = '#ffb454'; g.beginPath(); g.arc(vx, vy, 4.5, 0, 7); g.fill(); g.textAlign = 'left'; g.fillText(texte.du, vx + 9, vy - 1); if (ort) { const w = Math.tan(ort.fov * Math.PI / 360) * (ort.aspekt || 1.78), L = A.x * 1.6, a = Math.atan2(ort.vor.x, -ort.vor.z), b = Math.atan(w); g.fillStyle = 'rgba(255,255,255,.055)'; g.beginPath(); g.moveTo(K.x(ort.x), K.y(ort.z)); g.lineTo(K.x(ort.x + Math.sin(a - b) * L), K.y(ort.z - Math.cos(a - b) * L)); g.lineTo(K.x(ort.x + Math.sin(a + b) * L), K.y(ort.z - Math.cos(a + b) * L)); g.fill(); }
  return K;
}
export function punkt(g, x, y, r, farbe, { an = false, matt = false, text = '' } = {}) { g.globalAlpha = matt ? 0.45 : 1; g.fillStyle = farbe; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = an ? 2 : 1; g.strokeStyle = an ? '#fff' : 'rgba(5,7,12,.9)'; g.stroke(); if (text) { g.fillStyle = '#05070c'; g.textAlign = 'center'; g.font = `700 ${Math.round(r * 1.25)}px "Avenir Next",system-ui`; g.fillText(text, x, y + 0.5); } g.globalAlpha = 1; }
export function flugLinie(g, K, wp, wahl, ort) {
  const L = flugKurve(wp); g.strokeStyle = '#4fb8ff'; g.lineWidth = 2; g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(K.x(p[0]), K.y(p[2])) : g.moveTo(K.x(p[0]), K.y(p[2])))); g.stroke(); const m = [K.x(MITTE[0]), K.y(MITTE[2])]; g.strokeStyle = 'rgba(255,180,84,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(...m, 12, 0, 7); g.stroke();
  wp.forEach((p, i) => punkt(g, K.x(p[0]), K.y(p[2]), 8.5, '#4fb8ff', { an: i === wahl, text: String(i + 1) })); if (ort) { const p = ort; punkt(g, K.x(p[0]), K.y(p[2]), 4.5, '#ffffff'); }
}
