// Beat-Analyse: spektraler Fluss → Tempo (Autokorrelation) → Beats (dynamische Programmierung) → Taktanfänge, Drops
export const HOP = 512, WIN = 1024;
export function fftMag(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, h = len >> 1; for (let k = 0; k < h; k++) { const wr = Math.cos(a * k), wi = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + h, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr; re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi; } } }
}
const smooth = (a, r) => { const o = new Float32Array(a.length); let s = 0; for (let i = 0; i < a.length + r; i++) { if (i < a.length) s += a[i]; if (i - 2 * r - 1 >= 0) s -= a[i - 2 * r - 1]; if (i - r >= 0) o[i - r] = s / (2 * r + 1); } return o; };
const norm = (a) => { const q = Float32Array.from(a).sort()[Math.floor(a.length * 0.98)] || 1; return a.map((v) => Math.min(1.5, v / (q || 1))); };
const clamp01 = (v) => (v > 0 ? Math.min(1, v) : 0);
const quant = (a, p) => { const s = Float64Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
/** Wie deutlich der Puls ist (0 = keiner, 1 = sehr klar) */
const clarity = (ac, P) => { const z = ac(0), off = (ac(P * 0.75) + ac(P * 1.31)) / 2; return z > 0 ? clamp01((Math.max(ac(P), ac(P * 2), ac(P * 4)) - off) / z * 1.8) : 0; };
/** Einsätze eines Bandes: lokale Spitzen des Flusses über gleitendem Mittel → [{ t, s: 0..1 }] */
function onsets(flux, fps, toT, gap) {
  const F = flux.length, base = smooth(flux, Math.round(fps * 0.3)), d = new Float32Array(F); let sd = 0;
  for (let i = 0; i < F; i++) { d[i] = Math.max(0, flux[i] - base[i]); sd += d[i] * d[i]; } sd = Math.sqrt(sd / F); if (!(sd > 1e-6)) return [];
  const g = Math.max(2, Math.round(fps * gap)), out = [];
  for (let i = 1; i < F - 1; i++) {
    if (d[i] < sd * 1.1 || d[i] < d[i - 1] || d[i] <= d[i + 1]) continue;
    const q = d[i - 1] - 2 * d[i] + d[i + 1], u = i + (q ? 0.5 * (d[i - 1] - d[i + 1]) / q : 0), l = out[out.length - 1];
    if (l && i - l.i < g) { if (d[i] > l.s) { l.i = i; l.u = u; l.s = d[i]; } } else out.push({ i, u, s: d[i] });
  }
  const top = quant(out.map((o) => o.s), 0.95) || 1; return out.map(({ u, s }) => ({ t: toT(u), s: Math.min(1, s / top) }));
}
/**
 * Musikalischer Aufbau. Ergänzt die Analyse um
 * - pitch[], bright[]: je Beat Lage der Melodie und Klanghelligkeit (0..1 über das Stück)
 * - bars[]: { t, end, b:[4 Beatzeiten], beat, loud, low, mid, high, pitch, bright, rise } (Raster bis Anfang/Ende fortgesetzt)
 * - sections[]: { i, t, end, bar, bars, type, energy 0..1, group, rep, slope }
 */
function structure({ beats, phase, drops, duration, P, F, S, k0, K, cl, cm, ch, cb, on, sr }) {
  const frame = (t) => Math.max(0, Math.min(F - 1, Math.round((t * sr - WIN * 0.62) / HOP)));
  // Raster nach vorn und hinten fortsetzen, damit auch Anfang und Ende Takte haben
  const g = beats.slice(); let first = 0; while (g[0] - P > 0.02) { g.unshift(g[0] - P); first--; } while (g[g.length - 1] + P < duration) g.push(g[g.length - 1] + P);
  const N = g.length; g.push(g[N - 1] + P);
  // Melodielage: Spitze der Obertonsumme (200–4000 Hz) je Beat
  const chroma = [], pit = [], bri = [], sp = new Float32Array(K), pc = Array.from({ length: K }, (_, k) => ((Math.round(12 * Math.log2((k + k0) * sr / WIN / 440)) % 12) + 12) % 12); let nPrev = null;
  for (let q = 0; q < N; q++) {
    const a = frame(g[q]), b = Math.max(a + 1, Math.min(F, frame(g[q + 1]))), c = new Array(12).fill(0); sp.fill(0);
    for (let f = a; f < b; f++) for (let k = 0, o = f * K; k < K; k++) sp[k] += S[o + k];
    let bk = 0, bs = 0, sum = 0; const at = (j) => (j < K ? sp[j] : 0);
    for (let k = 1; k < K - 1; k++) {
      const v = sp[k], n = k + k0; sum += v; c[pc[k]] += v; if (v < sp[k - 1] || v < sp[k + 1]) continue;
      const s = (v + 0.5 * at(2 * n - k0) + 0.3 * at(3 * n - k0)) * (nPrev && Math.abs(Math.log2(n / nPrev)) < 0.6 ? 1.15 : 1); if (s > bs) { bs = s; bk = k; }
    }
    if (bk && sum / (b - a) > 0.02) { const d = sp[bk - 1] - 2 * sp[bk] + sp[bk + 1]; nPrev = bk + k0 + (d ? Math.max(-0.5, Math.min(0.5, 0.5 * (sp[bk - 1] - sp[bk + 1]) / d)) : 0); pit.push(Math.log2(nPrev * sr / WIN)); } else pit.push(null);
    const m = Math.hypot(...c) || 1; chroma.push(c.map((v) => v / m)); bri.push(cb(a, b));
  }
  const spread = (a, min) => { const v = a.filter((x) => x !== null), lo = quant(v, 0.05), hi = quant(v, 0.95), w = Math.max(min, hi - lo), m = (lo + hi) / 2; return a.map((x) => (x === null ? 0.5 : clamp01((x - m) / w + 0.5))); };
  const pitch = spread(pit, 0.5), bright = spread(bri, 0.05), mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  // Takte
  const s0 = ((phase - first) % 4 + 4) % 4, raw = [], loudOf = (a, b) => [cl(a, b), cm(a, b), ch(a, b)];
  const T = (j) => (j < 0 ? g[0] + j * P : j < g.length ? g[j] : g[g.length - 1] + (j - g.length + 1) * P);
  for (let q = s0 ? s0 - 4 : 0; q < N; q += 4) {
    const a = frame(Math.max(0, T(q))), b = Math.max(a + 1, frame(T(q + 4))), js = [q, q + 1, q + 2, q + 3].filter((j) => j >= 0 && j < N), h = Math.max(a + 1, (a + b) >> 1), l1 = loudOf(a, h);
    raw.push({ t: T(q), end: T(q + 4), b: [0, 1, 2, 3].map((d) => T(q + d)), beat: q + first, v: loudOf(a, b), r: loudOf(h, b).map((v, i) => v - l1[i]), pitch: mean(js.map((j) => pitch[j])), bright: mean(js.map((j) => bright[j])), c: Array.from({ length: 12 }, (_, i) => mean(js.map((j) => chroma[j][i]))) });
  }
  if (raw.length > 1 && raw[raw.length - 1].t > duration - P) raw.pop();
  const top = [0, 1, 2].map((i) => Math.max(1e-3, quant(raw.map((b) => b.v[i]), 0.92))), W = [0.45, 0.35, 0.2];
  const rate = (o, a, b) => o.reduce((n, e) => n + (e.t >= a && e.t < b ? e.s : 0), 0);
  const bars = raw.map((b) => { const [low, mid, high] = b.v.map((v, i) => Math.min(1.2, v / top[i])); return { t: b.t, end: b.end, b: b.b, beat: b.beat, loud: clamp01(low * W[0] + mid * W[1] + high * W[2]), low: clamp01(low), mid: clamp01(mid), high: clamp01(high), pitch: b.pitch, bright: b.bright, rise: b.r.reduce((s, v, i) => s + v / top[i] * W[i], 0) }; });
  // Abschnitte: beste Einteilung per dynamischer Programmierung; 4/8/16 Takte bevorzugt, Drops und Sprünge ziehen Grenzen an
  const M = bars.length, feat = bars.map((b, i) => [b.low * 1.3, b.mid * 0.8, b.high * 0.8, b.loud, Math.min(8, rate(on.low, b.t, b.end)) / 7, Math.min(16, rate(on.high, b.t, b.end)) / 16, ...raw[i].c.map((v) => v * 0.22)]), D = feat[0].length;
  const cs = [new Array(D).fill(0)], cq = [0]; feat.forEach((f, i) => { cs.push(cs[i].map((v, d) => v + f[d])); cq.push(cq[i] + f.reduce((s, v) => s + v * v, 0)); });
  const sse = (a, b) => { let m = 0; for (let d = 0; d < D; d++) m += (cs[b][d] - cs[a][d]) ** 2; return cq[b] - cq[a] - m / (b - a); };
  const dropBar = new Set(drops.map((d) => bars.findIndex((b) => d.beat >= b.beat - 1 && d.beat < b.beat + 3)).filter((i) => i > 0)), jump = bars.map((b, i) => (i ? Math.abs(b.loud - bars[i - 1].loud) + 0.6 * Math.abs(b.low - bars[i - 1].low) : 0));
  const lenCost = (n) => ({ 4: 0.16, 8: 0, 12: 0.1, 16: 0 }[n] ?? (n < 4 ? 0.9 : n < 8 ? 0.45 : 0.3)), J = new Float64Array(M + 1).fill(Infinity), from = new Int32Array(M + 1); J[0] = 0;
  for (let e = 1; e <= M; e++) for (let n = 1; n <= 16 && n <= e; n++) { const a = e - n, edge = a === 0 || e === M, c = J[a] + sse(a, e) + 0.42 + lenCost(n) * (edge ? 0.45 : 1) - (dropBar.has(a) ? 0.8 : 0) - Math.min(0.5, jump[a] * 0.7); if (c < J[e]) { J[e] = c; from[e] = a; } }
  const cuts = []; for (let e = M; e > 0; e = from[e]) cuts.unshift([from[e], e]);
  const sec = cuts.map(([a, b], i) => { const L = bars.slice(a, b), n = L.length, l = L.map((q) => q.loud), k = Math.max(1, n >> 2); return { i, t: L[0].t, end: L[n - 1].end, bar: a, bars: n, type: 'strophe', energy: mean(l), group: i, rep: 0, slope: mean(l.slice(-k)) - mean(l.slice(0, k)), f: cs[b].map((v, d) => (v - cs[a][d]) / n) }; });
  // Energie: über das Stück gespreizt, bei durchgehend gleicher Lautheit nur mäßig
  const lo = Math.min(...sec.map((s) => s.energy)), hi = Math.max(...sec.map((s) => s.energy)), w = hi - lo; if (hi > 0) sec.forEach((s) => { s.energy = clamp01(0.45 * s.energy + 0.55 * (w > 0.3 ? (s.energy - lo) / w : s.energy / hi * 0.75)); });
  // Höhepunkte: laute Abschnitte, höchstens gut die Hälfte des Stücks; mindestens einer, sofern überhaupt Ton da ist
  const best = Math.max(...sec.map((s) => s.energy)), late = (s) => s.energy + 0.12 * s.t / Math.max(1, duration) + (dropBar.has(s.bar) ? 0.12 : 0); let used = 0;
  if (hi > 0.02) sec.slice().sort((a, b) => late(b) - late(a)).forEach((s, i) => { if (!i || (s.energy > Math.max(0.6, best - 0.16) && used + s.bars <= M * 0.55)) { s.type = 'hoehepunkt'; used += s.bars; } });
  sec.forEach((s, i) => {
    if (s.type === 'hoehepunkt') return; const p = sec[i - 1], q = sec.slice(i + 1).find((o) => o.energy > 0.04), gain = q ? q.energy - s.energy : 0;
    if (!q && p && (s.energy < 0.5 || s.energy < p.energy - 0.2)) s.type = 'ausklang';
    else if (q?.type === 'hoehepunkt' && i && (s.slope > 0.1 || (gain > 0.12 && s.energy > 0.3 && s.bars <= 8))) s.type = 'aufbau';
    else if (p && p.energy - s.energy > 0.25 && q) s.type = 'bruch';
    else if (s.energy < 0.4 || (!i && s.energy < 0.5 && q)) s.type = 'ruhig';
  });
  // Wiederholungen: ähnliche Klangsignatur und verwandter Typ
  let G = 0; sec.forEach((s, i) => { const m = sec.slice(0, i).filter((o) => o.type === s.type).map((o) => [Math.hypot(...o.f.map((v, d) => v - s.f[d])), o]).sort((a, b) => a[0] - b[0])[0]; if (m && m[0] < 0.42) { s.group = m[1].group; s.rep = sec.slice(0, i).filter((o) => o.group === s.group).length; } else s.group = G++; });
  return { pitch: pitch.slice(-first, beats.length - first), bright: bright.slice(-first, beats.length - first), bars, sections: sec.map(({ f, ...s }) => s) };
}
/** @param {Float32Array} x Mono-Signal  @param {number} sr Abtastrate (ideal ~22050) */
export function analyze(x, sr) {
  const F = Math.max(1, Math.floor((x.length - WIN) / HOP)), fps = sr / HOP, H = WIN / 2;
  const hann = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN));
  const hz = (f) => Math.max(1, Math.round(f * WIN / sr)), b1 = hz(150), b2 = hz(2000);
  const low = new Float32Array(F), mid = new Float32Array(F), high = new Float32Array(F), flux = new Float32Array(F), lowFlux = new Float32Array(F), midFlux = new Float32Array(F), highFlux = new Float32Array(F), lit = new Float32Array(F);
  const k0 = hz(200), K = Math.max(3, Math.min(H, hz(4000)) - k0), kh = hz(5000), S = new Float32Array(F * K); // S: Spektren 200–4000 Hz für die Melodielage
  let prev = new Float32Array(H), cur = new Float32Array(H); const re = new Float32Array(WIN), im = new Float32Array(WIN);
  for (let f = 0; f < F; f++) {
    for (let i = 0; i < WIN; i++) { re[i] = (x[f * HOP + i] || 0) * hann[i]; im[i] = 0; }
    fftMag(re, im);
    for (let k = 1; k < H; k++) { const m = Math.hypot(re[k], im[k]); if (k <= b1) low[f] += m * m; else if (k <= b2) mid[f] += m * m; else high[f] += m * m;
      cur[k] = Math.log1p(m * 3); const d = cur[k] - prev[k]; if (d > 0 && f) { flux[f] += d * (k <= b1 ? 3 : 1); if (k <= b1) lowFlux[f] += d; else if (k <= b2) midFlux[f] += d; else if (k >= kh) highFlux[f] += d; }
      if (k >= k0 && k < k0 + K) S[f * K + k - k0] = m; }
    lit[f] = (high[f] + 0.25 * mid[f]) / (low[f] + mid[f] + high[f] + 1e-3);
    [prev, cur] = [cur, prev];
  }
  for (const a of [low, mid, high]) for (let i = 0; i < F; i++) a[i] = Math.sqrt(a[i]);
  const base = smooth(flux, Math.round(fps * 0.35)), on = new Float32Array(F); let sd = 0;
  for (let i = 0; i < F; i++) { on[i] = Math.max(0, flux[i] - base[i]); sd += on[i] ** 2; } sd = Math.sqrt(sd / F) || 1; for (let i = 0; i < F; i++) on[i] /= sd;
  const env = smooth(on, 1);
  // Tempo: Autokorrelation mit Kammfilter, sanft bei 125 BPM gewichtet
  const ac = (lag) => { const l = Math.floor(lag), fr = lag - l; let s = 0; for (let i = 0; i + l + 1 < F; i++) s += env[i] * (env[i + l] * (1 - fr) + env[i + l + 1] * fr); return s / Math.max(1, F - l); };
  let best = 0, bpm = 120;
  const score = (b) => { const L = 60 * fps / b; return (ac(L) + 0.5 * ac(L * 2) + 0.35 * ac(L * 4) ) * Math.exp(-0.5 * (Math.log2(b / 125) / 0.75) ** 2); };
  for (let b = 65; b <= 195; b += 0.5) { const s = score(b); if (s > best) { best = s; bpm = b; } }
  for (let b = bpm - 0.6, c = bpm; b <= c + 0.6; b += 0.05) { const L = 60 * fps / b, s = (ac(L * 4) + ac(L * 8) + ac(L * 16)); if (b < c - 0.59 || s > best) { best = s; bpm = b; } }
  // Beats per DP (Ellis 2007)
  const P = 60 * fps / bpm, C = new Float32Array(F), B = new Int32Array(F).fill(-1), lo = Math.round(P * 0.5), hi = Math.round(P * 2);
  for (let i = 0; i < F; i++) { let m = 0, a = -1; for (let l = lo; l <= hi && i - l >= 0; l++) { const s = C[i - l] - 90 * Math.log(l / P) ** 2; if (s > m) { m = s; a = i - l; } } C[i] = env[i] + m; B[i] = a; }
  let e = F - 1; for (let i = Math.max(0, F - Math.round(P * 1.5)); i < F; i++) if (C[i] > C[e]) e = i;
  const idx = []; while (e >= 0) { idx.push(e); e = B[e]; } idx.reverse();
  // Feinjustierung auf den Einsatz; +0,5 Fenster = Mitte des Analysefensters
  const pk = (i) => { let m = i; for (let k = Math.max(1, i - 2); k <= Math.min(F - 2, i + 2); k++) if (on[k] > on[m]) m = k; const a = on[m - 1] || 0, b = on[m], c = on[m + 1] || 0, d = a - 2 * b + c; return m + (d ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / d)) : 0); };
  const toT = (i) => Math.max(0, (i * HOP + WIN * 0.62) / sr);
  const beats = idx.map((i) => toT(on[i] > 0.4 || env[i] > 0.5 ? pk(i) : i));
  const str = idx.map((i) => { let m = 0; for (let k = Math.max(0, i - 2); k <= Math.min(F - 1, i + 2); k++) m = Math.max(m, on[k]); return m; });
  const sMax = Math.max(...str, 1e-6), strength = str.map((v) => Math.min(1, v / sMax * 1.3));
  // Takt: Phase mit den stärksten Bass-Einsätzen
  const ph = [0, 0, 0, 0]; idx.forEach((i, k) => { let l = 0; for (let q = Math.max(0, i - 2); q <= Math.min(F - 1, i + 2); q++) l = Math.max(l, lowFlux[q]); ph[k % 4] += l + str[k] * 0.4; });
  // Drops: starker Energiesprung (4 Beats danach gegenüber 4 davor), am stärksten im Bass
  const cum = (a) => { const c = new Float64Array(F + 1); for (let i = 0; i < F; i++) c[i + 1] = c[i] + a[i]; return (p, q) => { p = Math.max(0, Math.min(F, p | 0)); q = Math.max(p + 1, Math.min(F, q | 0)); return (c[q] - c[p]) / Math.max(1, q - p); }; };
  const cl = cum(low), cm = cum(mid), ch = cum(high), tl = cl(0, F) || 1, tm = cm(0, F) || 1, th = ch(0, F) || 1, W = P * 4;
  const nov = idx.map((i) => (i < W || i > F - W ? 0 : 1.4 * (cl(i, i + W) - cl(i - W, i)) / tl + 0.6 * (cm(i, i + W) - cm(i - W, i)) / tm + 0.4 * (ch(i, i + W) - ch(i - W, i)) / th));
  const drops = []; nov.map((v, k) => [v, k]).filter(([v]) => v > 0.9).sort((a, b) => b[0] - a[0]).forEach(([v, k]) => { if (drops.length < 6 && drops.every((d) => Math.abs(d.beat - k) >= 16)) drops.push({ t: beats[k], beat: k, power: v }); });
  drops.forEach((d) => { ph[d.beat % 4] += d.power * idx.length * 0.05; }); drops.sort((a, b) => a.t - b.t);
  const phase = ph.indexOf(Math.max(...ph));
  const on3 = { low: onsets(lowFlux, fps, toT, 0.1), mid: onsets(midFlux, fps, toT, 0.09), high: onsets(highFlux, fps, toT, 0.06) };
  const form = structure({ beats, phase, drops, duration: x.length / sr, P: 60 / bpm, F, S, k0, K, cl, cm, ch, cb: cum(lit), on: on3, sr });
  const energy = idx.map((i) => Math.min(1.5, (cl(i, i + P) / tl + cm(i, i + P) / tm) / 2.4));
  return { bpm: Math.round(bpm * 10) / 10, duration: x.length / sr, fps, beats, strength, energy, phase, drops: drops.map(({ t, beat, power }) => ({ t, beat, power })), low: norm(low), mid: norm(mid), high: norm(high), onsets: on3, clarity: clarity(ac, P), ...form };
}
/** Schlägt aus der Analyse eine komplette Show vor. */
export function autoShow(A, rockets, withKomodo = true, rand = Math.random) {
  const cues = [], add = (t, id, x) => cues.push({ t, id, x }); if (!rockets.length) return cues;
  const big = A.drops.length ? A.drops.reduce((a, b) => (b.power > a.power ? b : a)) : null; let r = 0, side = 1, last = -9;
  A.beats.forEach((t, k) => {
    if (t < 1.2) return; const bar = (k - A.phase) % 4 === 0, en = A.energy[k], drop = A.drops.find((d) => d.beat === k);
    if (big && withKomodo && t > big.t - 3 && t < big.t + 3.5) { if (k === big.beat) add(t, 'komodo', 0); return; }
    if (drop) { for (const x of [-60, 0, 60]) add(t, rockets[r++ % rockets.length].id, x); last = k; return; }
    const need = en > 0.95 ? 2 : en > 0.55 ? 4 : 8;
    if ((bar || (need === 2 && (k - A.phase) % 2 === 0)) && k - last >= need) { last = k; side = -side; const q = rockets[(r++) % rockets.length]; add(t, q.id, side * (15 + rand() * 55)); if (en > 1.1 && bar) add(t, q.id, -side * 60); }
  });
  return cues;
}
