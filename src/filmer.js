// Hobbyfilmer: führt die Kamera wie jemand, der mit dem Camcorder am Ufer steht. Meistens steht er. Er schwenkt nur, wenn sich das Geschehen verlagert,
// und geht schon mit, wenn dort viele Raketen aufsteigen; kein Schwenk gleicht dem anderen. Dazu die kleinen Fehler echter Aufnahmen: suchender Autofokus, Wackler, leicht schiefer Horizont.
const klemme = (v, a, b) => Math.min(b, Math.max(a, v)), TOTALE = { yaw: 0, pitch: 0.236, fov: 51 };
export class Filmer {
  constructor(R = Math.random) { this.R = R; this.steht = false; this.sucht = true; this.neu(); }
  /** Steht still und hält nur die Totale, statt dem Geschehen zu folgen */
  stehe(v, t) { if (this.steht === v) return; this.steht = v; if (v) { Object.assign(this.ziel, TOTALE); this.geste(t, this.ziel, 0); this.m = null; } }
  neu(p = TOTALE) { this.yaw = p.yaw; this.pitch = p.pitch; this.fov = p.fov; this.v = [0, 0, 0]; this.ziel = { ...p }; this.m = null; this.seit = -99; this.rueckt = 6; this.geduld = 0.4; this.schwenks = 0; this.neugier = 9 + 8 * this.R(); this.muede = 0; this.zuletzt = -99; this.pause = -99; this.lauert = 0; this.fokus = null; this.unscharf = 0; this.zuck = -9; this.w = [0, 0, 0]; this.wv = [0, 0, 0]; this.tw = this.tf = null; this.g = null; this.bogen = 0; this.halten = 3; this.ou = [0, 0, 0, 0, 0, 0]; this.zusatz = [0, 0, 0]; this.kipp = 0; }
  /** Der Nutzer greift selbst ein: der Filmer übernimmt erst nach ein paar Sekunden wieder */
  hand(t, p) { Object.assign(this, p); Object.assign(this.ziel, p); this.v = [0, 0, 0]; this.m = null; this.seit = t; this.pause = t + 4; }
  /** Autofokus verliert das Motiv: schnell unscharf, dann sucht er sich pendelnd zurück */
  verliereFokus(t, a, dauer) { if (this.sucht && (!this.fokus || t > this.fokus.t + this.fokus.d)) this.fokus = { t, a, d: dauer }; }
  /** Normalverteilter Zufall */
  n() { return Math.sqrt(-2 * Math.log(1 - this.R() * 0.999999)) * Math.cos(6.2832 * this.R()); }
  /** Jeder Schwenk ist eine eigene Geste: mal ruhig, mal hastig mit Korrektur, mal in Etappen, mal zögernd, mal schleichend. Nichts davon wiederholt sich genau */
  geste(t, Z, not = 0) {
    const R = this.R, zw = (a, b) => a + (b - a) * R(), von = { yaw: this.yaw, pitch: this.pitch }, dy = Z.yaw - von.yaw, dp = Z.pitch - von.pitch, weg = Math.hypot(dy, dp), r = R(), hast = not > 0.6 ? 0.12 : 0.04, art = weg < 0.06 ? 'nachfuehren' : r < hast ? 'hastig' : r < 0.45 ? 'ruhig' : r < 0.65 ? 'etappen' : r < 0.78 ? 'zoegernd' : 'schleichend';
    const P = { nachfuehren: [zw(0.8, 1.5), zw(0.6, 0.95)], ruhig: [zw(1.2, 1.8), zw(0.6, 0.8)], hastig: [zw(2.4, 3.3), zw(0.36, 0.52)], etappen: [zw(1.6, 2.4), zw(0.55, 0.75)], zoegernd: [zw(1.4, 2.1), zw(0.45, 0.7)], schleichend: [zw(0.7, 1.05), zw(0.7, 0.95)] }[art];
    const stopp = (k) => ({ yaw: von.yaw + dy * k * zw(0.94, 1.06), pitch: von.pitch + dp * k * zw(0.75, 1.25) + zw(-0.02, 0.02) }), L = []; // Zwischenziele: Etappe, falscher Ansatz oder übers Ziel hinaus und zurück
    if (art === 'etappen') { L.push({ bis: t + zw(0.6, 1.1), ...stopp(zw(0.4, 0.75)) }); if (R() < 0.3) L.push({ bis: L[0].bis + zw(0.4, 0.7), ...stopp(zw(0.8, 1.1)) }); } else if (art === 'hastig') L.push({ bis: t + zw(0.5, 0.85), ...stopp(zw(1.08, 1.28)) }); else if (art === 'zoegernd') L.push({ bis: t + zw(0.25, 0.6), ...stopp(zw(0.04, 0.16)) }); else if (R() < 0.45) L.push({ bis: t + zw(0.9, 1.5), ...stopp(zw(1.03, 1.14)) });
    this.g = { art, w: P[0], wp: P[0] * zw(0.7, 1.25), z: P[1], zp: klemme(P[1] * zw(0.75, 1.2), 0.34, 1), L, von, weg, dy, dp, krumm: this.n() * 0.13 * weg + (R() < 0.5 ? -1 : 1) * 0.05 * weg, spitz: zw(0.35, 0.7), kipp: zw(0.02, 0.11), nach: zw(0.1, 0.55) * (art === 'hastig' ? 1.7 : art === 'schleichend' ? 0.4 : 1), fertig: weg < 0.06 };
  }
  /** Rempler, Schrittwechsel oder Schreck: ein Stoß, der in der Hand ausfedert */
  stoss(a) { const R = this.R; for (const [i, k] of [[0, 0.30], [1, 0.36], [2, 0.20]]) this.wv[i] += a * k * (0.6 + 0.6 * R()) * (R() < 0.5 ? -1 : 1); }
  /** Knall kommt an: der Komodo lässt ihn zusammenzucken und den Autofokus aussteigen */
  knall(t, s, komodo) { if (komodo) { this.stoss(1.9); this.verliereFokus(t + 0.15, 1, 2.1); } else if (s > 1.15 && t > (this.zuck ?? -9) && this.R() < 0.3) { this.stoss(0.45); this.zuck = t + 7; } } // im Dauerfeuer zuckt niemand bei jedem Knall
  /** Wo ist gerade am meisten los? Schwerpunkt aus allem, was leuchtet, und aus aufsteigenden Raketen – die zählen schon dort, wo sie gleich aufgehen (rak = Größe) */
  geschehen(q) {
    let W = 0, a = 0, h = 0; const P = []; for (const e of q) { const w = e.rak ? 34 * e.rak : e.s > 0 ? e.s ** 0.4 : 0; if (!w) continue; const p = { a: -Math.atan2(e.x, -e.z), h: Math.atan2(e.y, Math.hypot(e.x, e.z)), w }; P.push(p); W += w; a += p.a * w; h += p.h * w; } if (!W) return null; a /= W; h /= W;
    let sa = 0, sh = 0; for (const p of P) { sa += p.w * (p.a - a) ** 2; sh += p.w * (p.h - h) ** 2; } return { a, h, sa: Math.sqrt(sa / W), sh: Math.sqrt(sh / W), W, P };
  }
  /** Er schwenkt nur, wenn sich das Geschehen wirklich verlagert hat und eine Weile dort bleibt. Sonst steht er und rückt höchstens minimal nach */
  entscheide(t, dt, q) {
    if (this.steht) return;
    const R = this.R, Z = this.ziel, zw = (a, b) => a + (b - a) * R(), G = this.geschehen(q);
    if (G) { this.zuletzt = t; if (!this.m) this.m = { ...G }; else { const k = 1 - Math.exp(-dt / 0.8); for (const n of ['a', 'h', 'sa', 'sh', 'W']) this.m[n] += (G[n] - this.m[n]) * k; } } else if (this.m && t - this.zuletzt > 3.5) { this.m = null; Object.assign(Z, TOTALE, { yaw: zw(-0.06, 0.06) }); this.geste(t, Z, 0); this.seit = t; return; }
    this.muede *= Math.exp(-dt / 14); const m = this.m; if (!m) return; const hoehe = this.fov / 57.3 / 2, breite = hoehe * 1.75, soll = klemme(m.h * 0.82 + 0.02, 0.14, 0.54), fov = klemme((0.60 + 0.40 * m.h + 0.95 * Math.max(m.sh, m.sa / 1.7)) * 57.3, 38, 59), dy = klemme(m.a, -0.5, 0.5) - Z.yaw, dp = soll - Z.pitch, not = Math.max(Math.abs(dy) / breite, Math.abs(dp) / hoehe);
    this.lauert = not > 0.24 ? this.lauert + dt : Math.max(0, this.lauert - 2 * dt); // not = wie weit das Geschehen schon aus der Bildmitte gerutscht ist
    if (this.lauert > this.geduld * (not > 0.6 ? 0.45 : 1) && t - this.seit > (not > 0.6 ? 2.2 : this.halten) * (1 + 1.1 * this.muede)) { const enger = 1 / (1 + 0.45 * this.muede); this.muede += 1; // nach mehreren Schwenks hat er genug: aufziehen und stehen bleiben
      Object.assign(Z, { yaw: Z.yaw + dy * zw(0.68, 0.98) * enger, pitch: klemme(Z.pitch + dp * zw(0.65, 1), 0.13, 0.55), fov: Math.min(59, fov + 5 * (this.muede - 1)) }); this.geste(t, Z, not); this.schwenks++; this.seit = t; this.lauert = 0; this.halten = zw(3.5, 8); this.geduld = zw(0.45, 1); this.rueckt = t + zw(3, 8); if (Math.abs(dy) > 0.25 && R() < 0.3) this.verliereFokus(t + zw(0.4, 0.9), 0.55, 1.1); }
    else if (G && t > this.neugier && t - this.seit > 4) { // Neugier: ab und zu geht er ein Stück auf den größten Effekt oder die nächste große Rakete zu
      const p = G.P.filter((p) => Math.abs(p.a - Z.yaw) > 0.09).map((p) => ({ ...p, n: G.P.reduce((s, o) => s + (Math.abs(o.a - p.a) < 0.14 ? o.w : 0), 0) })).sort((x, y) => y.n - x.n)[0]; this.neugier = p ? t + zw(14, 28) : t + 1; if (p) { Object.assign(Z, { yaw: Z.yaw + (klemme(p.a, -0.45, 0.45) - Z.yaw) * zw(0.4, 0.75), pitch: klemme(Z.pitch + (p.h * 0.82 + 0.02 - Z.pitch) * zw(0.2, 0.6), 0.13, 0.55), fov: klemme(fov - zw(0, 6), 38, 59) }); this.geste(t, Z, 0.4); this.schwenks++; this.seit = t; this.halten = zw(4, 8); this.rueckt = t + zw(4, 8); } }
    else if (t > this.rueckt) { Object.assign(Z, { yaw: Z.yaw + klemme(dy * 0.3, -0.035, 0.035) + zw(-0.012, 0.012), pitch: klemme(Z.pitch + klemme(dp * 0.45, -0.05, 0.035) - zw(0, 0.014), 0.13, 0.55), fov: Z.fov + klemme(fov - Z.fov, -5, 5) * R() }); this.geste(t, Z, 0); this.rueckt = t + zw(3.5, 10); }
  }
  schritt(t, dt, q) {
    if (t < this.pause) return this; const R = this.R, Z = this.ziel; this.entscheide(t, dt, q); this.tw ??= t + 5 + 8 * R(); this.tf ??= t + 9 + 14 * R(); if (t > this.tw) { this.stoss(0.5 + 0.7 * R()); this.tw = t + 8 + 15 * R(); } if (t > this.tf) { this.verliereFokus(t, 0.4 + 0.45 * R(), 0.9 + 0.9 * R()); this.tf = t + 16 + 24 * R(); }
    { const f = this.fokus, u = f ? (t - f.t) / f.d : 2; this.unscharf = u < 0 || u > 1 ? 0 : f.a * Math.min(1, u / 0.16) * (1 - u) ** 0.8 * (0.62 + 0.38 * Math.cos(u * 15)); }
    const G = this.g; while (G?.L.length && t > G.L[0].bis) G.L.shift(); const zi = G?.L[0] || Z, gw = G?.w ?? 1.8, gz = G?.z ?? 0.75;
    // Bogen: Wer seitlich schwenkt, hält die Höhe nie; die Hand hebt oder senkt sich unterwegs und kommt am Ende wieder an
    { const u = G && G.weg > 0.02 ? klemme(((this.yaw - G.von.yaw) * G.dy + (this.pitch - G.von.pitch) * G.dp) / G.weg ** 2, 0, 1) : 1, b = G ? G.krumm * Math.sin(Math.PI * u ** (0.5 + G.spitz)) : 0; this.bogen += (b - this.bogen) * (1 - Math.exp(-dt * 7)); if (G && !G.fertig && u > 0.9 && !G.L.length) { G.fertig = true; this.stoss(G.nach); } } // Anhalten gibt einen kleinen Nachwackler
    for (let n = Math.max(1, Math.ceil(dt / 0.02)), i = 0, d = dt / n; i < n; i++) {
      for (const [k, name, w, z, vm] of [[0, 'yaw', gw, gz, 0.7], [1, 'pitch', G?.wp ?? 1.8, G?.zp ?? 0.8, 0.5], [2, 'fov', 1.2, 0.85, 13]]) { this.v[k] = klemme(this.v[k] + (w * w * ((zi[name] ?? Z[name]) - this[name]) - 2 * z * w * this.v[k]) * d, -vm, vm); this[name] += this.v[k] * d; }
      for (let k = 0; k < 3; k++) { this.wv[k] += (-190 * this.w[k] - 7.5 * this.wv[k]) * d; this.w[k] += this.wv[k] * d; }
      // Freie Hand: zwei Zufallswege je Achse (Atmen und Nachfassen), beim Schwenken unruhiger; wiederholt sich nie wie ein Sinus
      const un = 1 + 3.2 * Math.hypot(this.v[0], this.v[1]); for (let k = 0; k < 3; k++) { const a = [0.0062, 0.0058, 0.0075][k]; this.ou[k] += -this.ou[k] * d / 1.9 + a * Math.sqrt(2 * d / 1.9) * this.n(); this.ou[k + 3] += -this.ou[k + 3] * d / 0.22 + a * 0.24 * un * Math.sqrt(2 * d / 0.22) * this.n(); }
      this.kipp += (-(G?.kipp ?? 0.05) * this.v[0] - this.kipp) * (1 - Math.exp(-d * 4));
    }
    for (let k = 0; k < 3; k++) { const z = this.w[k] + this.ou[k] + this.ou[k + 3]; this.zusatz[k] += (z - this.zusatz[k]) * (1 - Math.exp(-dt * 26)); }
    return this;
  }
}
