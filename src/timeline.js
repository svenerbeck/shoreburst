// Zeitleiste: Übersicht, durchlaufende Wellenform mit Beats, Countdown zum nächsten Beat und verschiebbare Cues
import { T } from './sprache.js'; import { sprechdauer } from './regieplan.js';
if (typeof document !== 'undefined') import('./timeline.css').catch(() => { /* ohne Vite bindet die Seite das CSS selbst ein */ });

export const HEAD = 0.3, MIN_SPAN = 2, MAX_SPAN = 40;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Reine Rechenfunktionen ----------
export const timeToX = (t, now, span, w) => w * HEAD + (t - now) / span * w;
export const xToTime = (x, now, span, w) => now + (x - w * HEAD) / w * span;
/** Index des ersten Eintrags, der größer als t ist */
export function upperBound(a, t) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m + 1; else hi = m; } return lo; }
/** Zählzeit 1–4 und Taktnummer (0 = Auftakt) zum Beat k */
export const barInfo = (k, phase) => ({ count: (((k - phase) % 4) + 4) % 4 + 1, bar: Math.floor((k - phase) / 4) + 1 });
/** Nächster Beat oder halber Beat; außerhalb des Beat-Rasters bleibt t frei */
export function snapTime(t, beats) {
  const n = beats.length; if (!n) return t;
  const i = upperBound(beats, t);
  if (i === 0 || i === n) {
    const edge = beats[i ? n - 1 : 0], step = n > 1 ? (i ? beats[n - 1] - beats[n - 2] : beats[1] - beats[0]) : 0.5;
    return Math.abs(t - edge) <= step / 4 ? edge : t;
  }
  const a = beats[i - 1], b = beats[i], m = (a + b) / 2;
  return t - a < m - t ? a : b - t < t - m ? b : m;
}
/** next: Index des nächsten Beats (-1 = keiner), rest: 1 → 0 bis zum Beat, since: Sekunden seit dem letzten Beat */
export function beatState(t, beats, bpm = 120) {
  const i = upperBound(beats, t), period = 60 / (bpm || 120), next = i < beats.length ? i : -1, cur = i - 1;
  const gap = cur >= 0 && next >= 0 ? Math.min(beats[i] - beats[cur], period * 2) : period;
  return { cur, next, rest: next < 0 ? 0 : clamp((beats[next] - t) / gap, 0, 1), since: cur < 0 ? Infinity : t - beats[cur] };
}
export const zoomSpan = (span, delta) => clamp(span * Math.exp(delta * 0.002), MIN_SPAN, MAX_SPAN);
export const sortCues = (cues) => [...cues].sort((a, b) => a.t - b.t);
/** Platz innerhalb gleichzeitiger Cues (Eingabe sortiert): slot 0 … n-1, n = Größe der Gruppe */
export function stackCues(cues) {
  const out = [];
  for (let i = 0; i < cues.length;) { let j = i + 1; while (j < cues.length && cues[j].t - cues[i].t < 0.02) j++; for (let k = i; k < j; k++) out.push({ slot: k - i, n: j - i }); i = j; }
  return out;
}
export function formatTime(t) { const z = Math.max(0, Math.round(t * 100)), m = Math.floor(z / 6000), s = z % 6000; return `${m}:${String(Math.floor(s / 100)).padStart(2, '0')},${String(s % 100).padStart(2, '0')}`; }

// ---------- Darstellung ----------
const H = 104, OV = 14, RULER = 18, WAVE = 34, TRACK = 70, WAVE_H = TRACK - WAVE - 2, TILE = 512, MAX_TILES = 72;
const inField = () => { const e = document.activeElement; return !!e && (e.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)); };
const inkOn = (hex) => { const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0x808080; return (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 > 140 ? '#0b0e14' : '#ffffff'; };

export class Timeline {
  constructor(rootEl, api) {
    this.api = api; this.A = null; this.cues = []; this.slots = []; this.span = 8; this.w = 0; this.dpr = 1;
    this.modus = 'raketen'; this.bloecke = []; this.vor = null;
    this.sel = null; this.hover = null; this.drag = null; this.tiles = new Map(); this.flashes = [];
    this.el = document.createElement('div'); this.el.className = 'timeline';
    const c = (this.canvas = document.createElement('canvas')); c.setAttribute('role', 'img'); c.setAttribute('aria-label', T('Zeitleiste mit Beats und Raketen'));
    this.tip = document.createElement('div'); this.tip.className = 'timeline-tip'; this.tip.hidden = true;
    this.el.append(c, this.tip); rootEl.append(this.el); this.g = c.getContext('2d');
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    c.addEventListener('pointerdown', (e) => this._down(e));
    c.addEventListener('pointermove', (e) => this._move(e));
    c.addEventListener('pointerup', (e) => this._up(e));
    c.addEventListener('pointercancel', () => this._cancel());
    c.addEventListener('lostpointercapture', () => this._cancel());
    c.addEventListener('pointerleave', () => { if (!this.drag) this.hover = null; });
    c.addEventListener('dblclick', () => { if (this.twice && (this.cues.includes(this.twice) || this.bloecke.includes(this.twice))) this._remove(this.twice); this.twice = null; });
    c.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    this._key = (e) => {
      if (e.key === 'Escape' && this.drag) return this._cancel();
      if ((e.key !== 'Delete' && e.key !== 'Backspace') || e.metaKey || e.ctrlKey || e.altKey || !this.sel || this.drag || inField() || document.querySelector('dialog[open]')) return;
      e.preventDefault(); this._remove(this.sel);
    };
    addEventListener('keydown', this._key);
    this.ro = new ResizeObserver(() => { this._resize(); this.draw(); }); this.ro.observe(this.el); this._resize();
  }
  dispose() { this.ro.disconnect(); removeEventListener('keydown', this._key); this.el.remove(); }

  setAnalysis(A) {
    this._cancel(); this.A = A || null; this.tiles.clear(); this.hover = null; if (!A) this.sel = null;
    this._overview();
  }
  /** Welche Spur unten liegt: raketen, kamera oder sprecher */
  setModus(m, bloecke = []) { this._cancel(); this.modus = m; this.bloecke = bloecke; this.sel = this.hover = null; }
  setBloecke(L) { const o = this.sel; this.bloecke = L; if (this.modus !== 'raketen') { this.sel = L.find((b) => b === o) || null; if (!L.includes(this.hover)) this.hover = null; } }
  waehle(c) { if (this.sel === c) return; this.sel = c; this.api.onWahl?.(c); }
  /** Etwas wird von außen hereingezogen: Zeit unter dem Zeiger, null außerhalb. Zeigt die Einfügemarke */
  ziehe(cx, cy, frei = false) { const r = this.canvas.getBoundingClientRect(); this.vor = null; if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null; if (!this.A) return 0; const t = clamp(xToTime((cx - r.left) * (this.w / r.width), this._now(), this.span, this.w), 0, this.A.duration); this.vor = { t: frei || !this.A.beats.length ? Math.round(t * 20) / 20 : clamp(snapTime(t, this.A.beats), 0, this.A.duration) }; return this.vor.t; }
  setCues(cues) {
    if (this.modus !== 'raketen') { this.cues = sortCues(cues || []); this.slots = stackCues(this.cues); return; }
    const old = this.sel; this.cues = sortCues(cues || []); this.slots = stackCues(this.cues);
    // Auswahl behalten, auch wenn das Spiel Kopien übergibt
    this.sel = old && (this.cues.includes(old) ? old : this.cues.find((c) => c.t === old.t && c.id === old.id && c.x === old.x)) || null;
    if (this.hover && !this.cues.includes(this.hover)) this.hover = null;
    if (this.drag?.cue && !this.cues.includes(this.drag.cue)) this._cancel();
  }
  /** Marke(n) zum Explosionszeitpunkt cueT kurz aufleuchten lassen */
  flash(cueT) { this.flashes.push({ t: cueT, at: performance.now() }); if (this.flashes.length > 24) this.flashes.shift(); }

  // ----- Eingabe -----
  _now() { return this.drag?.view ?? this.api.getTime(); }
  _pos(e) { const r = this.canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (this.w / (r.width || 1)), e.clientY - r.top]; }
  _seek(t) { this.api.seek(clamp(t, 0, this.A.duration)); }
  _box(i, now) {
    const c = this.cues[i], { slot, n } = this.slots[i], d = this.drag, x = timeToX(d?.cue === c ? d.t : c.t, now, this.span, this.w), k = c.id === 'komodo';
    if (k) return { x: x - 11, y: TRACK + 4, w: 22, h: 26 };
    return n === 1 ? { x: x - 8, y: TRACK + 9, w: 16, h: 16 } : { x: x - 8 + (slot >> 1) * 11, y: TRACK + 2 + (slot & 1) * 16, w: 15, h: 15 };
  }
  _ende(i) { const b = this.bloecke[i]; return this.modus === 'kamera' ? this.bloecke[i + 1]?.t ?? this.A.duration : b.t + (b.dauer || sprechdauer(b.text)); }
  _hit(x, y, now) {
    if (this.modus !== 'raketen') { if (y < TRACK) return null; const t = xToTime(x, now, this.span, this.w); for (let i = this.bloecke.length - 1; i >= 0; i--) if (t >= this.bloecke[i].t - 0.02 && t < Math.max(this._ende(i), this.bloecke[i].t + 18 / this.w * this.span)) return this.bloecke[i]; return null; }
    if (y < TRACK) return null; let best = null, bd = Infinity;
    for (let i = this.cues.length - 1; i >= 0; i--) {
      const b = this._box(i, now), pad = 3; if (x < b.x - pad || x > b.x + b.w + pad || y < b.y - pad || y > b.y + b.h + pad) continue;
      const d = Math.hypot(x - b.x - b.w / 2, y - b.y - b.h / 2); if (d < bd - 0.01) { bd = d; best = this.cues[i]; }
    }
    return best;
  }
  _down(e) {
    if (e.button || this.drag) return; this.api.onKlick?.(); if (!this.A) return;
    const [x, y] = this._pos(e), now = this._now(), stamp = performance.now(), last = this.last;
    this.canvas.setPointerCapture(e.pointerId);
    const near = last && stamp - last.at < 450 && Math.hypot(x - last.x, y - last.y) < 6;
    if (y < OV + 2) { this.last = null; this.drag = { id: e.pointerId, over: true, view: now, at: 0 }; return this._scrub(x / this.w * this.A.duration); }
    const cue = this._hit(x, y, now);
    // Doppelklick zählt nur, wenn beide Klicks dieselbe Marke treffen
    this.twice = near && cue && last.cue === cue ? cue : null; this.last = { x, y, at: stamp, cue }; this.waehle(cue);
    this.drag = cue ? { id: e.pointerId, cue, t: cue.t, grab: xToTime(x, now, this.span, this.w) - cue.t, x0: x, x, moved: false }
      : { id: e.pointerId, x0: x, t0: now, moved: false, second: near, at: 0 };
    this.hover = cue;
  }
  _move(e) {
    if (!this.A) return; const [x, y] = this._pos(e), d = this.drag;
    if (!d) { this.hover = this._hit(x, y, this._now()); this.canvas.style.cursor = this.hover ? 'grab' : y < OV + 2 ? 'pointer' : 'default'; return; }
    if (d.id !== e.pointerId) return;
    if (d.over) return this._scrub(x / this.w * this.A.duration);
    if (!d.moved && Math.abs(x - d.x0) < 4) return;
    d.moved = true; this.canvas.style.cursor = 'grabbing';
    if (d.cue) { d.x = x; d.free = e.altKey; this._place(); } else this._scrub(d.t0 - (x - d.x0) / this.w * this.span);
  }
  /** Lage der gezogenen Marke; läuft auch pro Frame, weil sich die Zeit unter dem Zeiger bewegt */
  _place() {
    const d = this.drag, t = clamp(xToTime(d.x, this._now(), this.span, this.w) - d.grab, 0, this.A.duration);
    d.t = d.free || !this.A.beats.length ? Math.round(t * 100) / 100 : clamp(snapTime(t, this.A.beats), 0, this.A.duration);
  }
  /** Bild folgt sofort; bei laufender Musik wird seltener gesprungen, damit der Ton nicht zerhackt wird */
  _scrub(t) {
    const d = this.drag, n = performance.now(); d.view = clamp(t, 0, this.A.duration);
    if (!this.api.isPlaying() || n - d.at > 120) { d.at = n; this._seek(d.view); }
  }
  _up(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    if (d.cue && d.moved) { d.x = this._pos(e)[0]; d.free = e.altKey; this._place(); }
    this.drag = null; this.canvas.style.cursor = 'default';
    if (d.cue) { if (d.moved && d.t !== d.cue.t) { const c = { ...d.cue, t: d.t }; this.hover = c; this._commit((this.modus === 'raketen' ? this.cues : this.bloecke).map((q) => (q === d.cue ? c : q)), c); } }
    else if (d.view !== undefined) this._seek(d.view);
    else if (!d.second) this._seek(xToTime(d.x0, this.api.getTime(), this.span, this.w));
  }
  _cancel() { if (!this.drag) return; this.drag = null; this.hover = null; this.canvas.style.cursor = 'default'; }
  _wheel(e) {
    if (!this.A) return; e.preventDefault(); const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1, dx = e.deltaX * u, dy = e.deltaY * u;
    if (Math.abs(dx) > Math.abs(dy)) { if (!this.api.isPlaying() && !this.drag) this._seek(this.api.getTime() + dx / this.w * this.span); }
    else this.span = zoomSpan(this.span, clamp(dy, -120, 120) * (e.ctrlKey ? 4 : 1));
  }
  _remove(cue) { this.hover = null; this._commit((this.modus === 'raketen' ? this.cues : this.bloecke).filter((c) => c !== cue), null); }
  _commit(L, wahl = this.sel) { L = sortCues(L); if (this.modus === 'raketen') { this.setCues(L); this.sel = wahl; this.api.onChange([...this.cues]); } else { this.bloecke = L; this.sel = wahl; this.api.onBloecke(this.modus, L); } this.api.onWahl?.(wahl); }

  // ----- Vorberechnung -----
  _resize() {
    const w = this.el.clientWidth, dpr = window.devicePixelRatio || 1; if (w === this.w && dpr === this.dpr && this.col) return;
    if (dpr !== this.dpr) this.tiles.clear(); this.w = w; this.dpr = dpr; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(H * dpr);
    const s = getComputedStyle(this.el), v = (n, d) => s.getPropertyValue(n).trim() || d;
    this.col = { text: v('--text', '#eef0f4'), dim: v('--dim', '#9aa3b2'), amber: v('--amber', '#ffb454'), red: v('--red', '#ff4a2e'), ink: v('--ink', '#0b0e14'), font: v('--font', '"Avenir Next",system-ui') };
    this._overview();
  }
  _overview() {
    this.ov = null; const A = this.A, W = this.canvas.width; if (!A || !W) return;
    const c = document.createElement('canvas'), h = (c.height = Math.round(OV * this.dpr)), g = c.getContext('2d'), F = A.low.length; c.width = W; g.fillStyle = this.col.dim; g.globalAlpha = 0.6;
    for (let x = 0; x < W; x++) {
      const a = Math.floor(x / W * F), b = Math.max(a + 1, Math.floor((x + 1) / W * F)); let s = 0; for (let i = a; i < b && i < F; i++) s += A.low[i] + A.mid[i];
      const v = Math.min(1, s / (b - a) / 2) * h; g.fillRect(x, h - v, 1, v);
    }
    this.ov = c;
  }
  /** Kachel i der Stufe lv: 2^lv Gerätepixel pro Sekunde. Oben Bass, unten gespiegelt Mitten und Höhen. */
  _tile(lv, i) {
    const A = this.A, p = 2 ** lv, c = document.createElement('canvas'), h = Math.round(WAVE_H * this.dpr), ax = Math.round(h * 0.6), g = c.getContext('2d'); c.width = TILE; c.height = h;
    const val = (a, x) => { // Wert je Spalte: Maximum beim Verkleinern, sonst linear; Analysefenster ist um einen Wert versetzt
      const f0 = (i * TILE + x) / p * A.fps - 1, f1 = f0 + A.fps / p;
      if (f1 - f0 > 1) { let m = 0; for (let k = Math.max(0, Math.floor(f0)); k < f1 && k < a.length; k++) if (a[k] > m) m = a[k]; return m; }
      const k = Math.floor(f0), q = f0 - k; return (a[k] || 0) * (1 - q) + (a[k + 1] || 0) * q;
    };
    const band = (a, dir, size, color, alpha) => {
      g.fillStyle = color; g.globalAlpha = alpha; g.beginPath(); g.moveTo(0, ax);
      for (let x = 0; x <= TILE; x += 2) g.lineTo(x, ax + dir * Math.min(1, val(a, x) / 1.2) * size);
      g.lineTo(TILE, ax); g.fill();
    };
    band(A.low, -1, ax, this.col.text, 0.92); band(A.mid, 1, h - ax, this.col.dim, 0.5); band(A.high, 1, (h - ax) * 0.55, this.col.dim, 0.9);
    return c;
  }
  _put(key, c) { this.tiles.set(key, c); if (this.tiles.size > MAX_TILES) this.tiles.delete(this.tiles.keys().next().value); return c; }
  _get(key) { const c = this.tiles.get(key); if (c) { this.tiles.delete(key); this.tiles.set(key, c); } return c; }
  _wave(g, now) {
    const { dpr, span, A } = this, W = this.canvas.width, pps = W / span, lv = Math.ceil(Math.log2(pps)), dur = TILE / 2 ** lv, y = Math.round(WAVE * dpr), h = Math.round(WAVE_H * dpr);
    const from = now - HEAD * span, i0 = Math.max(0, Math.floor(from / dur)), i1 = Math.floor(Math.min(A.duration, from + span) / dur), X = (t) => Math.round((t - from) * pps);
    const end = performance.now() + 0.3; let made = 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = i0; i <= i1; i++) {
      const key = lv + ':' + i; let c = this._get(key); if (!c && (!made || performance.now() < end)) { made++; c = this._put(key, this._tile(lv, i)); }
      const x0 = X(i * dur), x1 = X((i + 1) * dur); if (c) { g.drawImage(c, x0, y, x1 - x0, h); continue; }
      // Fehlende Kachel: bis sie an der Reihe ist, die Nachbarstufe strecken oder stauchen
      const lo = this.tiles.get(lv - 1 + ':' + (i >> 1)); if (lo) { g.drawImage(lo, (i & 1) * TILE / 2, 0, TILE / 2, h, x0, y, x1 - x0, h); continue; }
      const xm = X((i + 0.5) * dur), a = this.tiles.get(lv + 1 + ':' + i * 2), b = this.tiles.get(lv + 1 + ':' + (i * 2 + 1)); if (a) g.drawImage(a, x0, y, xm - x0, h); if (b) g.drawImage(b, xm, y, x1 - xm, h);
    }
    const nx = lv + ':' + (i1 + 1); if (!made && (i1 + 1) * dur < A.duration && !this.tiles.has(nx)) this._put(nx, this._tile(lv, i1 + 1));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ----- Zeichnen -----
  draw() {
    if ((window.devicePixelRatio || 1) !== this.dpr) this._resize();
    const { g, w, A, col, span } = this; if (!w) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, w, H); g.globalAlpha = 1; g.textBaseline = 'middle';
    if (!A) {
      this.tip.hidden = true; g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(16, H / 2 + 16, w - 32, 1);
      g.fillStyle = col.dim; g.font = `14px ${col.font}`; g.textAlign = 'center'; g.fillText(T('Lade Musik oder zieh eine Rakete hierher, um ohne Musik zu planen'), w / 2, H / 2 - 2); return;
    }
    if (this.drag?.cue && this.drag.moved) this._place();
    const now = this._now(), hx = w * HEAD, X = (t) => timeToX(t, now, span, w), t0 = xToTime(0, now, span, w), t1 = t0 + span, st = beatState(now, A.beats, A.bpm), calm = this.calm.matches;
    this._wave(g, now);
    g.fillStyle = 'rgba(11,14,20,.5)'; g.fillRect(0, WAVE, hx, WAVE_H); // Vergangenes zurücknehmen
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, TRACK, w, 1);

    // Beats und Takte
    const px = w / span * 60 / (A.bpm || 120), every = 2 ** Math.max(0, Math.ceil(Math.log2(30 / (px * 4)))); g.font = `11px ${col.font}`; g.textAlign = 'left';
    for (let k = Math.max(0, upperBound(A.beats, t0) - 1); k < A.beats.length && A.beats[k] <= t1; k++) {
      const { count, bar } = barInfo(k, A.phase), x = X(A.beats[k]);
      if (count === 1) {
        g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x - 0.75, RULER, 1.5, H - RULER);
        if ((bar - 1) % every === 0) { g.fillStyle = col.dim; g.fillText(bar, x + 4, RULER + 8); }
      } else if (px >= 5) { g.fillStyle = 'rgba(255,255,255,.24)'; g.fillRect(x - 0.5, WAVE, 1, H - WAVE); }
    }
    for (const d of A.drops) {
      const x = X(d.t); if (x < -40 || x > w) continue;
      g.fillStyle = col.text; g.fillRect(x - 1, RULER, 2, H - RULER); g.fillRect(x - 1, RULER, 34, 15); g.fillStyle = col.ink; g.font = `600 11px ${col.font}`; g.fillText('Drop', x + 5, RULER + 8);
    }
    if (!A.beats.length) { // ohne Musik: Sekunden statt Takte
      const st = [0.5, 1, 2, 5, 10, 15, 30].find((s) => s / span * w > 46) || 60; for (let s = Math.max(0, Math.ceil(t0 / st) * st); s <= Math.min(t1, A.duration); s += st) { const x = X(s); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x - 0.5, RULER, 1, H - RULER); g.fillStyle = col.dim; g.fillText(`${s % 60 === 0 && s ? s / 60 + ':00' : s % 1 ? s : s + ' s'}`, x + 4, RULER + 8); }
      const xe = X(A.duration); if (xe < w) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(xe, RULER, w - xe, H - RULER); }
    }
    // Nächster Beat
    if (st.next >= 0) {
      const x = X(A.beats[st.next]); g.fillStyle = col.amber; g.fillRect(x - 1.5, WAVE - 2, 3, H - WAVE + 2);
      g.beginPath(); g.moveTo(x - 6, WAVE - 7); g.lineTo(x + 6, WAVE - 7); g.lineTo(x, WAVE + 1); g.fill();
    }
    const hit = !calm && st.since < 0.14 ? 1 - st.since / 0.14 : 0, reach = Math.min(70, hx - 4);
    if (hit) { g.globalAlpha = hit; g.fillStyle = col.amber; g.fillRect(hx - 6, WAVE, 12, H - WAVE); g.globalAlpha = 1; }
    if (this.modus === 'raketen') this._cues(g, now); else this._blocks(g, now);
    if (this.vor) { const x = X(this.vor.t); g.fillStyle = '#ffffff'; g.fillRect(x - 1, RULER, 2, H - RULER); g.beginPath(); g.moveTo(x - 7, RULER); g.lineTo(x + 7, RULER); g.lineTo(x, RULER + 9); g.fill(); }

    // Abspielkopf mit Countdown-Balken, die zum Beat hin zusammenlaufen
    g.fillStyle = col.ink; g.fillRect(hx - 2.5, RULER, 5, H - RULER);
    g.fillStyle = '#ffffff'; g.fillRect(hx - 1, RULER, 2, H - RULER);
    if (st.next >= 0 && !calm) { const r = st.rest * reach; g.fillStyle = col.ink; g.fillRect(hx - r - 1, WAVE, 2 * r + 2, 5); g.fillStyle = col.amber; g.fillRect(hx - r, WAVE + 1, 2 * r, 3); }
    // Taktzähler
    if (A.beats.length) { g.fillStyle = col.ink; g.fillRect(hx - 35, RULER - 1, 70, 17); const cnt = st.cur >= 0 ? barInfo(st.cur, A.phase).count : 0; g.textAlign = 'center';
    for (let i = 1; i <= 4; i++) {
      const x = hx - 42.5 + i * 17, on = i === cnt;
      if (on) { g.fillStyle = hit ? col.amber : col.text; g.fillRect(x - 8, RULER, 16, 15); }
      g.fillStyle = on ? col.ink : col.dim; g.font = `${on ? 700 : 400} 12px ${col.font}`; g.fillText(i, x, RULER + 8);
    } }

    // Übersicht
    const D = A.duration || 1; if (this.ov) g.drawImage(this.ov, 0, 0, w, OV);
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, OV, w, 1); g.fillStyle = col.text; for (const d of A.drops) g.fillRect(d.t / D * w - 1, 0, 2, OV);
    const a = clamp(t0 / D * w, 0, w), b = clamp(t1 / D * w, 0, w); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(a, 0, b - a, OV); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.strokeRect(a + 0.5, 0.5, Math.max(1, b - a - 1), OV - 1);
    g.fillStyle = col.amber; g.fillRect(clamp(now / D * w - 1, 0, w - 2), 0, 2, OV);
    this._tip(now);
  }
  _cues(g, now) {
    const { col, w, cues } = this, clock = performance.now(); this.flashes = this.flashes.filter((f) => clock - f.at < 350); g.textAlign = 'center';
    const one = (i) => {
      const c = cues[i], b = this._box(i, now); if (b.x + b.w < 0 || b.x > w) return;
      const k = c.id === 'komodo', r = this.api.getRocket(c.id), fill = k ? col.red : r?.color || '#6b7484', x = timeToX(this.drag?.cue === c ? this.drag.t : c.t, now, this.span, w);
      g.fillStyle = fill; if (!this.slots[i].slot || k) g.fillRect(x - 0.5, WAVE, 1, b.y - WAVE); g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, k ? 5 : 4); g.fill();
      g.lineWidth = 1; g.strokeStyle = 'rgba(11,14,20,.9)'; g.stroke();
      const lit = this.flashes.some((f) => Math.abs(f.t - c.t) < 0.01), on = c === this.sel;
      if (lit) { g.fillStyle = '#ffffff'; g.fill(); }
      if (on || lit || c === this.hover) { g.lineWidth = on || lit ? 2 : 1; g.strokeStyle = '#ffffff'; g.stroke(); }
      g.fillStyle = lit || k ? col.ink : inkOn(fill); g.font = `700 ${k ? 15 : 11}px ${col.font}`; g.fillText(k ? 'K' : r ? r.key || '–' : '?', b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    };
    const top = cues.indexOf(this.drag?.cue || this.sel); for (let i = 0; i < cues.length; i++) if (i !== top) one(i); if (top >= 0) one(top);
  }
  /** Kameraschnitte und Kommentare als Balken */
  _blocks(g, now) {
    const { col, w, span } = this; g.textAlign = 'left'; g.font = `600 12px ${col.font}`;
    if (!this.bloecke.length) { g.fillStyle = col.dim; g.font = `12px ${col.font}`; g.fillText(T(this.modus === 'kamera' ? 'Zieh eine Kamera von oben auf diese Spur' : 'Noch keine Kommentare'), w * HEAD + 12, TRACK + 17); return; }
    this.bloecke.forEach((b, i) => { const q = this.api.blockBild(b), t = this.drag?.cue === b && this.drag.moved ? this.drag.t : b.t, x0 = timeToX(t, now, span, w), x1 = Math.max(x0 + 14, timeToX(this._ende(i), now, span, w)); if (x1 < 0 || x0 > w) return; const on = b === this.sel;
      g.save(); g.beginPath(); g.roundRect(x0 + 0.5, TRACK + 5, x1 - x0 - 1, 24, 4); g.globalAlpha = on ? 1 : 0.78; g.fillStyle = q.farbe; g.fill(); g.globalAlpha = 1; if (on || b === this.hover) { g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke(); } g.clip(); g.fillStyle = col.ink; g.fillText(q.name, Math.max(x0 + 8, 6), TRACK + 17.5); g.restore(); });
  }
  _tip(now) {
    if (this.modus !== 'raketen') { const b = this.drag?.cue || this.hover; if (!b) { this.tip.hidden = true; return; } const text = `${this.api.blockBild(b).name}, ${formatTime(this.drag?.cue && this.drag.moved ? this.drag.t : b.t)}`; this.tip.hidden = false; if (text !== this.tipText) { this.tip.textContent = this.tipText = text; this.tipW = this.tip.offsetWidth; } this.tip.style.transform = `translateX(${Math.round(clamp(timeToX(b.t, now, this.span, this.w), 4, Math.max(4, this.w - this.tipW - 4)))}px)`; return; }
    const d = this.drag, c = d?.cue || this.hover, i = c ? this.cues.indexOf(c) : -1; if (i < 0 || (d && !d.cue)) { this.tip.hidden = true; return; }
    const text = `${this.api.getRocket(c.id)?.name || (c.id === 'komodo' ? 'Komodo 6000' : T('Unbekannte Rakete'))}, ${formatTime(d?.cue ? d.t : c.t)}`; this.tip.hidden = false;
    if (text !== this.tipText) { this.tip.textContent = this.tipText = text; this.tipW = this.tip.offsetWidth; }
    const b = this._box(i, now); this.tip.style.transform = `translateX(${Math.round(clamp(b.x + b.w / 2 - this.tipW / 2, 4, Math.max(4, this.w - this.tipW - 4)))}px)`;
  }
}
