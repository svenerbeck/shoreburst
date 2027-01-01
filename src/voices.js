// Stimmenverwaltung und Mischpult. Voices ist reine Logik (ohne Browser testbar), PULT läuft als AudioWorklet auf dem Audio-Thread.

/** Endliche Zahl oder Ersatzwert, begrenzt: nichts Ungültiges darf in die Klangkette */
export const fin = (v, d = 0, a = -1e6, b = 1e6) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);

/** Begrenzte Zahl gleichzeitiger Klänge. Ist alles belegt, weicht die leiseste Stimme; ist die neue selbst die leiseste, entfällt sie.
 *  Freigabe hängt an der Audio-Uhr (sweep), nicht an setTimeout: hinkt der Ton hinterher, wird nichts vor dem Erklingen getrennt. */
export class Voices {
  constructor(max = 32) { this.max = max; this.base = max; this.set = new Set(); this.dying = new Set(); this.dropped = 0; this.stolen = 0; }
  /** Rest-Wichtigkeit: geplante Stimmen zählen voll, klingende fallen mit ihrer Abklingzeit */
  static now(v, t) { return v.level * Math.exp(-Math.max(0, t - v.t0) / v.dec); }
  /** Platz für eine Stimme dieser Lautstärke? Verdrängt nötigenfalls die leiseste. */
  room(level, t) {
    this.sweep(t); if (this.set.size < this.max) return true;
    let q = null, m = Infinity; for (const v of this.set) { const l = Voices.now(v, t); if (l < m) { m = l; q = v; } }
    if (!q || m >= level) { this.dropped++; return false; }
    this.stolen++; this.free(q, true); return true;
  }
  add(v) { v.dec = Math.max(0.05, fin(v.dec, 0.5)); v.level = fin(v.level); this.set.add(v); return v; }
  /** fade: kurz ausblenden (Verdrängung), sonst sofort trennen (fertig gespielt). release(true) liefert die Audiozeit, ab der getrennt werden darf */
  free(v, fade = false) { if (!this.set.delete(v)) return; const until = v.release?.(fade); if (until) this.dying.add({ until, kill: () => v.kill?.() }); }
  sweep(t) { for (const v of this.set) if (v.end < t) this.free(v); for (const q of this.dying) if (q.until < t) { this.dying.delete(q); q.kill(); } }
  clear(fade = true) { for (const v of [...this.set]) this.free(v, fade); if (!fade) { for (const q of this.dying) q.kill(); this.dying.clear(); } }
}

// Mischpult: Effekte und Musik haben je einen eigenen vorausschauenden Begrenzer, dazwischen kurzes Ducking, am Ende die Summe.
// Der Verstärkungsverlauf ist Minimum über das Fenster, dann gleitendes Mittel: die Obergrenze gilt exakt, ohne Wellenform-Kappen.
function pultCode() {
  class Lim {
    constructor(ceil, look, rel, sr) { this.c = ceil; this.n = Math.round(look * sr); this.k = 1 - Math.exp(-1 / (rel * sr)); this.reset(); }
    reset() { const n = this.n; this.l = new Float32Array(n); this.r = new Float32Array(n); this.q = new Float32Array(n).fill(1); this.sum = n; this.i = 0; this.g = 1; this.dv = new Float32Array(n + 1); this.dt = new Float64Array(n + 1); this.h = 0; this.len = 0; this.t = 0; this.min = 1; this.acc = 0; this.over = 0; this.cnt = 0; }
    run(L, R, out) {
      const n = this.n, M = n + 1, p = Math.max(Math.abs(L), Math.abs(R)), need = p > this.c ? this.c / p : 1; this.t++;
      while (this.len && this.dv[(this.h + this.len - 1) % M] >= need) this.len--;
      const w = (this.h + this.len) % M; this.dv[w] = need; this.dt[w] = this.t; this.len++; while (this.dt[this.h] <= this.t - n) { this.h = (this.h + 1) % M; this.len--; }
      const m = this.dv[this.h]; this.g = m < this.g ? m : this.g + (m - this.g) * this.k;
      const i = this.i; this.sum += this.g - this.q[i]; this.q[i] = this.g; const g = Math.min(1, this.sum / n);
      out[0] = this.l[i] * g; out[1] = this.r[i] * g; this.l[i] = L; this.r[i] = R; this.i = i + 1 === n ? 0 : i + 1;
      if (g < this.min) this.min = g; this.acc += g; this.cnt++; if (g < 0.891) this.over++;
    }
    stat() { const c = this.cnt || 1, o = { mittel: -20 * Math.log10(Math.max(1e-6, this.acc / c)), max: -20 * Math.log10(Math.max(1e-6, this.min)), anteil: this.over / c }; this.min = 1; this.acc = this.over = this.cnt = 0; return o; }
  }
  class Pult extends AudioWorkletProcessor {
    constructor(o) {
      super(); const sr = sampleRate; this.a = new Lim(0.8, 0.003, 0.14, sr); this.b = new Lim(0.5, 0.003, 0.3, sr); this.s = new Lim(0.96, 0.003, 0.12, sr);
      this.p = { sfx: 1, music: 1, bass: 0 }; this.v = { sfx: 1, music: 1 }; this.z = new Float64Array(8); this.env = 0; this.duck = 1; this.nan = 0; this.nr = 0; this.pk = 0; this.e2 = 0; this.fx2 = 0; this.n = 0; this.o = new Float32Array(2); this.alive = true; const P = o?.processorOptions; if (P) { Object.assign(this.p, P); this.v = { sfx: P.sfx, music: P.music }; } this.shelf(this.p.bass);
      this.port.onmessage = (e) => { if (e.data === 'ende') { this.alive = false; return; } Object.assign(this.p, e.data); this.shelf(this.p.bass); };
    }
    shelf(db) { const A = 10 ** (db / 40), w = 2 * Math.PI * 170 / sampleRate, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * al, a0 = A + 1 + (A - 1) * c + q; this.k = [A * (A + 1 - (A - 1) * c + q) / a0, 2 * A * (A - 1 - (A + 1) * c) / a0, A * (A + 1 - (A - 1) * c - q) / a0, -2 * (A - 1 + (A + 1) * c) / a0, (A + 1 + (A - 1) * c - q) / a0]; }
    bass(x, j) { const z = this.z, k = this.k, y = k[0] * x + z[j]; z[j] = k[1] * x - k[3] * y + z[j + 1]; z[j + 1] = k[2] * x - k[4] * y; const h = 0.9952, u = z[j + 2] + (1 - h) * (y - z[j + 2]); z[j + 2] = u; return y - u; }
    process(inp, outp) {
      const O = outp[0], N = O[0].length, X = inp[0], M = inp[1], A = inp[2], C = inp[3] || [], o = this.o, z = this.z;
      for (let i = 0; i < N; i++) {
        let l = X[0] ? X[0][i] : 0, r = X[1] ? X[1][i] : l, ml = M[0] ? M[0][i] : 0, mr = M[1] ? M[1][i] : ml, al = A[0] ? A[0][i] : 0, ar = A[1] ? A[1][i] : al;
        if (!(Math.abs(l) < 1e4 && Math.abs(r) < 1e4)) { l = r = 0; this.nan++; } if (!(Math.abs(ml) < 1e4 && Math.abs(mr) < 1e4)) { ml = mr = 0; this.nan++; } if (!(Math.abs(al) + Math.abs(ar) < 1e4)) al = ar = 0; let cl = C[0] ? C[0][i] : 0, cr = C[1] ? C[1][i] : cl; if (!(Math.abs(cl) + Math.abs(cr) < 1e4)) { cl = cr = 0; this.nr++; } l += cl; r += cr;
        const v = this.v; v.sfx += (this.p.sfx - v.sfx) * 0.002; v.music += (this.p.music - v.music) * 0.002;
        l = this.bass(l, 0) * v.sfx; r = this.bass(r, 4) * v.sfx; if (!(Math.abs(l) + Math.abs(r) < 1e6)) { z.fill(0); l = r = 0; this.nan++; }
        this.a.run(l, r, o); l = o[0]; r = o[1]; this.b.run(ml * v.music, mr * v.music, o); ml = o[0]; mr = o[1];
        const e = Math.max(Math.abs(l), Math.abs(r)); this.env = e > this.env ? this.env + (e - this.env) * 0.03 : this.env * 0.99984; const d = 1 - 0.5 * Math.min(1, Math.max(0, this.env - 0.1) / 0.5); this.duck += (d - this.duck) * (d < this.duck ? 0.006 : 0.0004);
        this.fx2 += l * l + r * r; this.s.run(l + ml * this.duck + al * v.sfx, r + mr * this.duck + ar * v.sfx, o); O[0][i] = o[0]; if (O[1]) O[1][i] = o[1]; const q = Math.max(Math.abs(o[0]), Math.abs(o[1])); if (q > this.pk) this.pk = q; this.e2 += o[0] * o[0] + o[1] * o[1];
      }
      this.n += N; if (this.n >= sampleRate / 2) { this.port.postMessage({ t: currentTime, spitze: this.pk, rms: 10 * Math.log10(this.e2 / this.n / 2 + 1e-12), fx: 10 * Math.log10(this.fx2 / this.n / 2 + 1e-12), nan: this.nan, rollen: this.nr, effekte: this.a.stat(), musik: this.b.stat(), summe: this.s.stat(), duck: this.duck }); this.n = this.pk = this.e2 = this.fx2 = this.nan = this.nr = 0; }
      return this.alive;
    }
  }
  registerProcessor('pult', Pult); globalThis.PultKlasse = Pult;
}
export const PULT = `(${pultCode})()`;
