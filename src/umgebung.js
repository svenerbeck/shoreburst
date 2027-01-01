// Umgebung am Ufer: redende Zuschauer, Jubel je nach Effekt, auffliegende Vögel bei der ersten großen Explosion, Autoalarme nach dem Komodo.
// Nur echte Aufnahmen (public/sounds/amb_*.mp3). Fehlt eine, bleibt genau dieses Geräusch weg. Alles leise, von der Seite oder von hinten und nie direkt am Ohr; kein Dauerrauschen.
import { WEB } from './web.js';
export const AMB = ['amb_reden', 'amb_jubel1', 'amb_jubel2', 'amb_fluegel', 'amb_schwarm', 'amb_alarm1', 'amb_alarm2', 'amb_alarm3', 'amb_ooh1', 'amb_ooh2', 'amb_ooh3', 'amb_ooh4', 'amb_ooh5', 'amb_staunen1', 'amb_staunen2', 'amb_staunen3', 'amb_guckmal1', 'amb_guckmal2'].filter((n) => !WEB || !n.startsWith('amb_guckmal'));
// Kurze Rufe: Staunen bei großen Bomben, „Guck mal“ eher am Anfang und wenn etwas Neues kommt
const RUFE = AMB.filter((n) => /ooh|staunen/.test(n)), GUCK = ['amb_guckmal1', 'amb_guckmal2'];
const klemme = (v, a, b) => Math.min(b, Math.max(a, v)), zw = (a, b, R) => a + (b - a) * R();
/** Wie stark ein Effekt die Leute bewegt: 0 = nichts, 1 = eine große Bombe, 3 = Komodo */
export function wirkung({ groesse = 60, art = 'mittel', effekt = 'keiner', schweif = 0, komodo = false, mini = false }) {
  if (komodo) return 3; if (mini) return 0.05; return klemme((groesse - 35) / 55, 0.05, 1.6) * (art === 'donner' ? 1.35 : 1) * (schweif > 0.8 || effekt === 'funkeln' ? 1.2 : effekt === 'knistern' ? 1.1 : 1);
}
export class Umgebung {
  constructor(snd, R = Math.random) { this.s = snd; this.R = R; this.an = false; this.vol = 1; this.neu(); }
  /** Neue Vorstellung: die Vögel sitzen wieder in den Bäumen, die Leute sind ruhig */
  neu() { this.voegel = true; this.spannung = 0; this.t = 0; this.jubelBis = -9; this.alarmBis = -9; this.letzter = -99; this.energie = this.klein = this.gross = 0; this.gipfel = 0; this.te = 0; this.gewohnt = 0; this.rufBis = -9; this.stillBis = -9; this.schluss = true; this.arten = new Set(); this.naechsterTakt = 0; }
  schalte(an) { this.an = an; const g = this.bett?.gain; if (g && this.s.ctx) g.gain.setTargetAtTime(an ? this.pegel() : 0, this.s.ctx.currentTime, 0.5); if (!an) { for (const v of this.laut || []) if (this.s.voices.set.has(v)) this.s.voices.free(v, true); this.laut = []; this.alarmBis = this.jubelBis = -9; } else this.murmeln(); }
  /** Wie viel gerade geredet wird (0 … 1,3). Vor der Show normal, bei Fontänen weniger, bei großen Raketen fast gar nicht, nach dem Schluss aufgeregt */
  redelust() { const x = klemme((this.energie - 0.04) / 0.56, 0, 1); return (1 - x * x * (3 - 2 * x)) * 0.96 + 0.04 + (this.gipfel > 0.6 && this.energie < 0.15 ? 0.25 : 0); }
  pegel() { return 0.15 * this.vol * this.redelust(); }
  /** Energie der Show: klingt über Sekunden ab, die Leute fangen also erst nach einer Pause wieder an zu reden */
  reiz(t, x, gross = false) { const d = Math.max(0, t - this.te); this.klein = Math.min(0.27, (this.klein || 0) * Math.exp(-d / 6) + (gross ? 0 : x)); this.gross = Math.min(1, (this.gross || 0) * Math.exp(-d / 6) + (gross ? x : 0)); this.energie = Math.min(1, this.klein + this.gross); this.gipfel = Math.max(this.gipfel * Math.exp(-d / 25), this.energie); this.te = Math.max(t, this.te); }
  /** Fontänen, Vulkane, Kometen am Boden: die Leute schauen hin, reden aber gedämpft weiter */
  boden(wait = 0) { if (!this.an || !this.s.ctx) return; const t = this.s.ctx.currentTime + wait; this.reiz(t, 0.02); this.letzter = Math.max(this.letzter, t); if (this.R() < 0.12) this.ruf(GUCK, wait + zw(0.6, 1.6, this.R), 0.09); }
  /** Ein einzelner Ruf aus der Menge, mal links, mal rechts, nie zwei gleichzeitig */
  ruf(L, wait, laut) { const t = this.s.ctx.currentTime + wait, D = L.filter((n) => this.s.buf[n] && n !== this.letzterRuf); if (t < this.rufBis || !D.length) return false; const n = D[Math.floor(this.R() * D.length)], b = this.s.buf[n], dauer = Math.min(3.2, b.duration - 0.1); if (!this.ort(n, wait, { d: 25, pan: zw(-0.7, 0.7, this.R), laut, dauer, rate: zw(0.94, 1.07, this.R), dumpf: 5200, auf: 0.06, ab: dauer * 0.4 })) return false; this.letzterRuf = n; this.rufBis = t + dauer + zw(1.5, 5, this.R); return true; }
  /** Läuft mit jedem Bild mit: Gespräche folgen der Show, nach dem Schluss kommt der Applaus */
  takt() {
    if (!this.an || !this.s.ctx) return; const t = this.s.ctx.currentTime; if (t < this.naechsterTakt) return; this.naechsterTakt = t + 0.25; if (t > this.te) this.reiz(t, 0); this.gewohnt *= Math.exp(-0.25 / 14);
    if (this.bett && t > this.stillBis) { const p = this.pegel() * (0.8 + 0.2 * Math.sin(t * 0.37) + 0.14 * Math.sin(t * 0.83 + 2)), g = this.bett.gain.gain; g.setTargetAtTime(p, t, p < (this.p0 ?? 1) ? 0.35 : 2.2); this.p0 = p; }
    if (!this.schluss && this.gipfel > 0.22 && t - this.letzter > 2.6 && t > (this.jubelEnde ?? -9)) { this.schluss = true; { this.jubelBis = t + 9; this.ort('amb_jubel1', 0.1, { d: 30, pan: -0.35, laut: 0.15, dauer: 9, dumpf: 5600, auf: 0.8, ab: 4 }); this.ort('amb_jubel2', 0.7, { d: 40, pan: 0.4, laut: 0.12, dauer: 9, dumpf: 5000, auf: 0.9, ab: 4 }); } }
  }
  /** Gespräche als Schleife mit weicher Naht; tiefes Brummen und Zischen sind herausgefiltert */
  murmeln() {
    const s = this.s, c = s.ctx, b = s.buf.amb_reden; if (!c || !b || !this.an || this.bett?.c === c) return; const q = c.createBufferSource(), h = c.createBiquadFilter(), l = c.createBiquadFilter(), g = c.createGain(); q.buffer = b; q.loop = true; h.type = 'highpass'; h.frequency.value = 170; l.type = 'lowpass'; l.frequency.value = 3600; l.Q.value = 0.4; g.gain.value = 0; q.connect(h).connect(l).connect(g).connect(s.luft || s.sfx); q.start(0, b.duration * this.R() * 0.8); g.gain.setTargetAtTime(this.pegel(), c.currentTime, 1.5); this.bett = { c, gain: g };
  }
  /** Eine Aufnahme an einem Ort: d Entfernung in m, pan −0,9 … 0,9, dumpf Grenzfrequenz */
  ort(n, wait, { d = 40, pan = 0, laut = 0.2, von = 0, dauer = 4, rate = 1, dumpf = 5000, auf = 0.15, ab = 0.8, mal = 1 }) {
    const b = this.s.buf[n]; if (!b) return null; const L = Math.min(dauer, (b.duration - von) / rate - 0.05); if (L < 0.3) return null; const v = this.s.play([{ buf: b, from: von, rate, dur: L, env: [[0, 0], [Math.min(auf, L / 4), mal], [Math.max(L / 2, L - ab), mal * 0.9], [L, 0]] }], wait, { d, gain: 1, pan }, { vol: laut * this.vol, level: laut * this.vol, dec: L, max: dumpf }); if (v) (this.laut ??= []).push(v); return v;
  }
  /** Ein Effekt ist am Ohr angekommen (in wait Sekunden). Die Leute brauchen einen Moment, bis sie reagieren */
  knall(e, wait = 0) {
    if (!this.an || !this.s.ctx) return []; const R = this.R, t = this.s.ctx.currentTime + wait, w = wirkung(e), los = []; this.reiz(t, w > 0.4 ? 0.10 * w : e.mini ? 0.0035 : 0.015, w > 0.4); if (w > 0.4) this.schluss = false; if (t - this.letzter > 90) this.neu(); this.letzter = t; this.spannung = this.spannung * Math.exp(-(t - this.t) / 7) + w * 0.5; this.t = t; this.laut = (this.laut || []).filter((v) => this.s.voices.set.has(v));
    // Vögel: genau einmal, bei der ersten wirklich großen Explosion. Flügelschläge ziehen von einer Seite über den Kopf davon
    if (this.voegel && (w >= 0.7 || e.komodo)) { this.voegel = false; const s = R() < 0.5 ? -1 : 1; for (const [n, dt, p, l] of [['amb_fluegel', 0.12, 0.65, 0.34], ['amb_fluegel', 0.42, 0.25, 0.24], ['amb_schwarm', 0.3, -0.1, 0.22], ['amb_fluegel', 0.95, -0.45, 0.14]]) if (this.ort(n, wait + dt, { d: 25, pan: s * p, laut: l, dauer: n === 'amb_schwarm' ? 6 : 2.6, rate: zw(0.92, 1.1, R), dumpf: 9000 - 3500 * dt, auf: 0.05, ab: 1.6, von: n === 'amb_schwarm' ? this.s.ambVon || 0 : 0 })) los.push('voegel'); }
    if (e.komodo) { // erst Schreck, dann Autoalarme der Reihe nach, dann der große Jubel
      if (this.bett) { const g = this.bett.gain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.004, t, 0.05); this.stillBis = t + 3; }
      if (t > this.alarmBis) { this.alarmBis = t + 26; const A = ['amb_alarm1', 'amb_alarm2', 'amb_alarm3', 'amb_alarm1', 'amb_alarm3'], P = [-0.7, 0.55, 0.85, -0.35, 0.2]; A.forEach((n, i) => { const d = zw(70, 190, R); if (this.ort(n, wait + 0.35 + i * zw(0.35, 0.95, R), { d, pan: P[i], laut: 0.12 * (80 / d) ** 0.8, dauer: zw(9, 22, R), rate: zw(0.94, 1.07, R), dumpf: 5200 - 14 * d, auf: 0.02, ab: 0.06, von: 0 })) los.push('alarm'); }); }
      this.jubelBis = t + 9; if (this.ort('amb_jubel1', wait + 2.1, { d: 30, pan: -0.3, laut: 0.17, dauer: 9, dumpf: 6000, auf: 0.7, ab: 3 })) los.push('jubel'); if (this.ort('amb_jubel2', wait + 2.7, { d: 45, pan: 0.45, laut: 0.14, dauer: 9, dumpf: 5000, auf: 0.9, ab: 3, von: 2 })) los.push('jubel'); return los;
    }
    // Staunen: das erste Mal ist am größten, danach gewöhnen sich die Leute; eine neue Art von Effekt weckt sie wieder auf
    const art = `${e.art}|${e.effekt}`, neu = !e.mini && !this.arten.has(art); if (!e.mini) this.arten.add(art); if (w > 0.5 && R() < klemme(w * (1 - this.gewohnt) + (neu ? 0.3 : 0), 0, 1)) { if (this.ruf(neu && R() < 0.35 ? [...GUCK, ...RUFE] : RUFE, wait + zw(0.1, 0.55, R), 0.07 + 0.07 * Math.min(1.5, w))) { los.push('ruf'); this.gewohnt = Math.min(0.85, this.gewohnt + 0.2); } }
    // Jubel: einzelne Rufe bei großen Bomben, langer Applaus erst, wenn viel zusammenkommt. Kleine Sternchen lassen alle weiterreden
    if (t > this.jubelBis && (this.spannung > 1.7 || (w > 0.75 && R() < 0.3 + 0.7 * (this.energie < 0.35)))) { const voll = this.spannung > 2, k = klemme(this.spannung / 3, 0.25, 1), L = voll ? zw(5, 8, R) : zw(1.8, 3, R), n = R() < 0.5 ? 'amb_jubel1' : 'amb_jubel2', b = this.s.buf[n] || this.s.buf.jubel; if (b) { const name = this.s.buf[n] ? n : 'jubel'; if (this.ort(name, wait + zw(0.45, 0.9, R), { d: 30, pan: zw(-0.6, 0.6, R), laut: 0.05 + 0.09 * k, dauer: L, rate: zw(0.96, 1.05, R), dumpf: 4200 + 1800 * k, auf: voll ? 0.7 : 0.25, ab: L * 0.45, von: R() * Math.max(0, b.duration - L - 0.5) * 0.7 })) los.push('jubel'); } this.jubelEnde = t + L; this.jubelBis = t + L + zw(voll ? 3 : 5, voll ? 6 : 11, R); }
    return los;
  }
}
