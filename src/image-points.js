// Bild, Zeichnung oder Text → Sternpunkte [[x, y, r, g, b]] (x,y in -1..1, y nach oben, Farbe linear 0..1).
// Oben reine Funktionen (auch in Node nutzbar), unten dünne Browser-Helfer.
// Die Punkte sind so sortiert, dass auch jeder vordere Teil der Liste das ganze Motiv abdeckt.
const WORK = 320; // Arbeitsgröße der längsten Bildseite
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** sRGB 0..1 → linear 0..1; dunkle Farben werden angehoben, fast schwarze zu neutralem Hell */
export function glowColor(r, g, b) {
  const m = Math.max(r, g, b), MIN = 0.75;
  if (m < 0.12) r = g = b = MIN;
  else if (m < MIN) { const k = MIN / m; r *= k; g *= k; b *= k; }
  return [r, g, b].map((v) => r4(toLinear(clamp(v, 0, 1))));
}
export function hexToGlow(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex), n = m ? parseInt(m[1], 16) : 0xffffff;
  return glowColor((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Reihenfolge „weitester Punkt zuerst“ */
export function spreadOrder(pts) {
  const n = pts.length; if (n < 3) return pts.slice();
  const d = new Float64Array(n).fill(Infinity), out = []; let cur = 0;
  for (let k = 0; k < n; k++) {
    out.push(pts[cur]); d[cur] = -1; const [x, y] = pts[cur]; let best = -1, bi = 0;
    for (let i = 0; i < n; i++) { if (d[i] < 0) continue; const q = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2; if (q < d[i]) d[i] = q; if (d[i] > best) { best = d[i]; bi = i; } }
    cur = bi;
  }
  return out;
}

/** Größte Auswahl (höchstens max) mit gleichmäßigem Mindestabstand; pts: [[x,y,…]] in Pixeln */
export function thin(pts, max, minGap = 0.8) {
  if (!pts.length || max < 1) return [];
  const run = (gap) => {
    const grid = new Map(), out = [], g2 = gap * gap;
    for (const p of pts) {
      const cx = Math.floor(p[0] / gap), cy = Math.floor(p[1] / gap); let ok = true;
      for (let y = cy - 1; ok && y <= cy + 1; y++) for (let x = cx - 1; ok && x <= cx + 1; x++) {
        const c = grid.get(y * 65536 + x); if (c) for (const q of c) if ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < g2) { ok = false; break; }
      }
      if (!ok) continue;
      const key = cy * 65536 + cx, c = grid.get(key); c ? c.push(p) : grid.set(key, [p]); out.push(p);
      if (out.length > max) return null;
    }
    return out;
  };
  let best = run(minGap); if (best) return best;
  let lo = minGap, hi = minGap * 2;
  while (!(best = run(hi))) { lo = hi; hi *= 2; }
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2, r = run(mid); if (r) { best = r; hi = mid; } else lo = mid; }
  return best;
}

/** Verkleinert per Flächenmittel; Ergebnis: Float32 mit vormultipliziertem Alpha, 4 Kanäle, 0..1, Rand pad */
function prepare(data, w, h, pad) {
  const s = Math.max(1, Math.max(w, h) / WORK), W = Math.max(1, Math.round(w / s)), H = Math.max(1, Math.round(h / s));
  const PW = W + 2 * pad, PH = H + 2 * pad, src = new Float32Array(PW * PH * 4); let clear = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor(x * w / W), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / W)), y0 = Math.floor(y * h / H), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / H));
    let r = 0, g = 0, b = 0, a = 0;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = (v * w + u) * 4, q = data[i + 3] / 255; r += data[i] * q; g += data[i + 1] * q; b += data[i + 2] * q; a += q; }
    const n = (x1 - x0) * (y1 - y0), o = ((y + pad) * PW + x + pad) * 4;
    src[o] = r / n / 255; src[o + 1] = g / n / 255; src[o + 2] = b / n / 255; src[o + 3] = a / n; if (a / n < 0.5) clear = true;
  }
  // Deckende Bilder am Rand fortsetzen (Bildrand ist keine Kante); bei Transparenz bleibt außen alles leer
  if (!clear) for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const cx = clamp(x, pad, pad + W - 1), cy = clamp(y, pad, pad + H - 1); if (cx === x && cy === y) continue;
    const o = (y * PW + x) * 4, i = (cy * PW + cx) * 4; for (let c = 0; c < 4; c++) src[o + c] = src[i + c];
  }
  return { src, W: PW, H: PH };
}
function blur(src, W, H, sigma) {
  const R = Math.ceil(sigma * 2.5), k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma))), sum = k.reduce((a, b) => a + b, 0);
  const pass = (a, dx) => { const out = new Float32Array(a.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) { let v = 0;
      for (let j = -R; j <= R; j++) { const X = dx ? clamp(x + j, 0, W - 1) : x, Y = dx ? y : clamp(y + j, 0, H - 1); v += a[(Y * W + X) * 4 + c] * k[j + R]; }
      out[(y * W + x) * 4 + c] = v / sum; }
    return out; };
  return pass(pass(src, true), false);
}

/** Konturen eines RGBA-Bildes als Punkte. detail 0 = nur grobe Umrisse, 1 = auch feine Kanten */
export function imagePoints({ data, width, height }, { max = 600, detail = 0.5 } = {}) {
  max = Math.floor(clamp(+max || 0, 0, 900)); detail = clamp(Number.isFinite(+detail) ? +detail : 0.5, 0, 1);
  if (!(width > 0 && height > 0) || !data || data.length < width * height * 4 || !max) return [];
  const { src, W, H } = prepare(data, width, height, 4), N = W * H, sigma = 2.1 - 1.4 * detail, im = blur(src, W, H, sigma);
  // Sobel je Kanal (R, G, B, Alpha); der stärkste Kanal bestimmt Betrag und Richtung
  const M = new Float32Array(N), GX = new Float32Array(N), GY = new Float32Array(N);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; let best = -1;
    for (let c = 0; c < 4; c++) {
      const p = (dx, dy) => im[((y + dy) * W + x + dx) * 4 + c];
      const gx = (p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1)) / 8, gy = (p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1)) / 8, m = Math.hypot(gx, gy);
      if (m > best) { best = m; M[i] = m; GX[i] = gx; GY[i] = gy; }
    }
  }
  // Non-Maximum-Suppression quer zur Kante, mit Subpixel-Versatz
  const keep = new Float32Array(N), shift = new Float32Array(N), cand = [], floor = 0.012;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, m = M[i]; if (m < floor) continue;
    const q = Math.max(Math.abs(GX[i]), Math.abs(GY[i])), dx = Math.round(GX[i] / q * 0.99), dy = Math.round(GY[i] / q * 0.99), a = M[i - dy * W - dx], b = M[i + dy * W + dx];
    if (m > a * 1.00001 && m >= b * 0.99999) { keep[i] = m; const den = a - 2 * m + b; shift[i] = den < 0 ? clamp(0.5 * (a - b) / den, -0.5, 0.5) * Math.hypot(dx, dy) : 0; cand.push(m); }
  }
  if (!cand.length) return [];
  cand.sort((a, b) => a - b);
  const high = Math.max(floor, cand[Math.floor((cand.length - 1) * 0.95)] * (0.42 - 0.3 * detail)), low = high * 0.4;
  // Hysterese: von starken Kanten aus schwache verfolgen; zusammenhängende Stücke bleiben beieinander
  const seen = new Uint8Array(N), parts = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || keep[s] < high) continue;
    const stack = [s], part = []; seen[s] = 1;
    while (stack.length) { const i = stack.pop(); part.push(i);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (j >= 0 && j < N && !seen[j] && keep[j] >= low) { seen[j] = 1; stack.push(j); } } }
    parts.push(part);
  }
  if (!parts.length) return [];
  const longest = parts.reduce((a, p) => Math.max(a, p.length), 0), minLen = Math.min(longest * 0.5, (4 + 14 * (1 - detail)) * Math.max(W, H) / WORK), px = [];
  for (const part of parts) if (part.length >= minLen) for (const i of part) { const m = M[i] || 1; px.push([(i % W) + GX[i] / m * shift[i], Math.floor(i / W) + GY[i] / m * shift[i], i]); }
  const sel = thin(px, max);
  const at = (x, y) => { const o = (clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)) * 4, a = src[o + 3]; return a < 0.5 ? null : [src[o] / a, src[o + 1] / a, src[o + 2] / a]; };
  const color = (p) => { // hellere/gesättigtere Seite der Kante im unverwischten Bild
    const nx = GX[p[2]] / (M[p[2]] || 1), ny = GY[p[2]] / (M[p[2]] || 1); let best = null, bs = -1;
    for (const d of [2, -2, 3, -3, 1, -1, 0]) { const c = at(p[0] + nx * d, p[1] + ny * d); if (!c) continue; const v = Math.max(...c), s = v * 0.5 + (v - Math.min(...c)); if (s > bs + 0.02) { bs = s; best = c; } }
    return best ? glowColor(...best) : glowColor(1, 1, 1);
  };
  return fit(sel.map((p) => [p[0], -p[1], ...color(p)]));
}

/** Zentriert und skaliert auf -1..1 (Seitenverhältnis bleibt), sortiert für gleichmäßige Abdeckung */
function fit(pts) {
  if (!pts.length) return [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = 2 / Math.max(x1 - x0, y1 - y0, 1e-6);
  return spreadOrder(pts.map((p) => [r4((p[0] - cx) * k), r4((p[1] - cy) * k), p[2], p[3], p[4]]));
}

/** Striche [{color:'#rrggbb', pts:[[x,y]…]}] (x,y schon in -1..1, y nach oben) gleichmäßig nach Bogenlänge abtasten */
export function strokesToPoints(strokes, max = 600) {
  max = Math.floor(clamp(+max || 0, 0, 900));
  const S = (strokes || []).map((s) => { const pts = (s.pts || []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])); let L = 0; const at = pts.map((p, i) => (L += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0)); return { pts, at, L, c: hexToGlow(s.color) }; }).filter((s) => s.pts.length);
  if (!S.length || !max) return [];
  const total = S.reduce((a, s) => a + s.L, 0), step = Math.max(0.012, total / Math.max(1, max - S.length)), out = [];
  for (const s of S) {
    const n = Math.floor(s.L / step + 1e-9); let k = 0;
    for (let i = 0; i <= n; i++) {
      const d = n ? s.L * i / n : 0; while (k < s.pts.length - 2 && s.at[k + 1] < d) k++;
      const a = s.pts[k], b = s.pts[k + 1] || a, f = clamp((d - s.at[k]) / Math.max(1e-9, (s.at[k + 1] ?? s.at[k]) - s.at[k]), 0, 1);
      out.push([r4(clamp(a[0] + (b[0] - a[0]) * f, -1, 1)), r4(clamp(a[1] + (b[1] - a[1]) * f, -1, 1)), ...s.c]);
    }
  }
  return spreadOrder(out).slice(0, max);
}

/** Deckende Fläche eines RGBA-Bildes gleichmäßig mit einfarbigen Punkten füllen */
export function maskPoints({ data, width, height }, color, max = 600) {
  const px = [], c = hexToGlow(color);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 127) px.push([x, y]);
  return fit(thin(px, Math.floor(clamp(+max || 0, 0, 900)), 2).map((p) => [p[0], -p[1], ...c]));
}

// ---- Browser
export function textPoints(text, color = '#ffffff', max = 600) {
  text = String(text ?? '').trim().slice(0, 14); if (!text) return [];
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), font = '500 100px "Avenir Next", system-ui, sans-serif';
  g.font = font; cv.width = Math.ceil(g.measureText(text).width) + 60; cv.height = 170;
  g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, 30, 85);
  return maskPoints(g.getImageData(0, 0, cv.width, cv.height), color, max);
}
/** x-Werte zwischen den Buchstaben, im Maßstab der Punkte aus textPoints */
export function textSchnitte(text, pts) {
  text = String(text ?? '').trim().slice(0, 14); const Z = [...text]; if (Z.length < 2 || !pts.length) return [];
  const g = document.createElement('canvas').getContext('2d'); g.font = '500 100px "Avenir Next", system-ui, sans-serif'; const m = g.measureText(text), a = -m.actualBoundingBoxLeft, b = m.actualBoundingBoxRight, X = pts.map((p) => p[0]), x0 = Math.min(...X), x1 = Math.max(...X);
  return Z.slice(1).map((_, i) => r4(x0 + (g.measureText(Z.slice(0, i + 1).join('')).width - a) / Math.max(1, b - a) * (x1 - x0)));
}
/** Bilddatei → verkleinertes ImageData; wirft bei nicht lesbaren Dateien */
export async function fileToImageData(file, side = WORK * 2) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const w = img.naturalWidth || 300, h = img.naturalHeight || 300, k = Math.min(1, side / Math.max(w, h)), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, cv.width, cv.height);
    return g.getImageData(0, 0, cv.width, cv.height);
  } finally { URL.revokeObjectURL(url); }
}
