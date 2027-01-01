// Klang: Knall und Abschuss sind echte Aufnahmen (blast.js: welche zu welcher Rakete gehört), im natürlichen Verlauf und nur leicht umgestimmt.
// Je Ereignis entsteht eine kleine Stimme (Quellen → Pegel → Luftfilter → Richtung); alles Weitere erledigt das Mischpult (voices.js).
import { pfad } from './web.js';
import { ambience, SR, KNALLE, TOENE, FAMILIE, FEST, PFEIFEN, HEULER, hash, kraft, ausklang, effektton, onset, recipe, korn, knistern, loudness } from './blast.js';
import { flyby, airCut, pa } from './acoustics.js'; import { Voices, PULT, fin } from './voices.js'; import { SPEAKERS, BOMBEN } from './pyro.js'; import { DEFAULTS } from './rockets.js'; import { Umgebung, AMB } from './umgebung.js';
const AI = ['donner', 'gross', 'mittel', 'klein'], MUSIK = -20;
const offline = (c) => typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext, live = (v = 0.04) => 1 - v + 2 * v * Math.random();
/** Antwort der Landschaft: Fluss, Häuserfront und Hügel werfen den Schall zurück. Vor 0,16 s kommt nichts (sonst klänge es nach Raum), danach immer dichter, dunkler und breiter.
 *  An der Tonspur eines echten Feuerwerksvideos abgeglichen: dort liegt der Pegel eine Sekunde nach dem Knall noch rund 10 bis 14 dB unter der Spitze */
export function landschaft(sr = SR, sec = 4.6) {
  const n = sec * sr | 0; let z = 77; const R = () => (z = (z * 16807) % 2147483647) / 2147483647, E = [[0.21, 0.5, 0.03], [0.47, 0.9, 0.05], [0.83, 0.62, 0.07], [1.32, 0.42, 0.1], [2.05, 0.22, 0.16], [3.0, 0.09, 0.25]];
  return [0, 1].map((k) => { const x = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr; if (t < 0.16) continue; let e = 0.34 * Math.min(1, (t - 0.16) / 0.3) * Math.exp(-(t - 0.16) / 0.8); for (const [m, g, w] of E) { const u = (t - m * (k ? 1.035 : 1)) / w; if (u > -1) e += g * 0.55 * Math.exp(-(u > 0 ? u : u * u * 6)); } const f = Math.min(0.5, 0.17 * Math.exp(-t / 1.4) + 0.018), w = (R() * 2 - 1) * (R() < 0.10 + 0.5 * t ? 1.6 : 0.25); a += f * (w - a); b += f * (a - b); x[i] = b * e * Math.min(1, (sec - t) / 0.8) / Math.sqrt(f); } return x; });
}
export class Sound {
  constructor() { this.buf = {}; this.X = {}; this.vol = { sfx: 0.9, music: 0.75, bass: 0.6 }; this.ai = false; this.own = new Map(); this.voices = new Voices(64); this.players = new Set(); this.ear = { x: 0, y: 5, z: 34 }; this.right = { x: 1, y: 0, z: 0 }; this.beds = 0; this.dens = 0; this.densT = 0; this.howls = []; this.rebuilt = 0; this.meter = null; this.used = new Map(); this.last = {}; this.count = 0; this.cheerT = -99; this.umg = new Umgebung(this); }
  /** Zahl klingender Stimmen; bleibt aus Verträglichkeit als Menge erreichbar */
  get live() { return this.voices.set; }
  start() { if (!this.ready) this.ready = this._start().catch((e) => { this.ready = null; throw e; }); else this._wake(); return this.ready; }
  _wake() { const c = this.ctx; if (c && !offline(c) && c.state !== 'running' && c.state !== 'closed') return c.resume().catch(() => {}); }
  async _start() {
    const c = new AudioContext({ latencyHint: 'interactive', sampleRate: SR }); await this._bus(c); this._wake();
    const list = await fetch('/api/sounds').then((r) => r.json()).catch(() => []); this.ai = list.length > 0;
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw Error(u); return c.decodeAudioData(await r.arrayBuffer()); };
    await Promise.all([...AI.filter((n) => list.includes(n)).map(async (n) => { this.buf[n] = await get(pfad(`/sounds/ai/${n}.mp3`)); }), ...[...KNALLE, ...FAMILIE.start, ...FAMILIE.schuss, ...FAMILIE.flamme, ...TOENE].map(async (n) => { try { this._rec(n, await get(pfad(`/sounds/${n}.mp3`))); } catch { this.fehlt = (this.fehlt || 0) + 1; } })]);
    await Promise.all(AMB.map(async (n) => { try { const b = await get(pfad(`/sounds/${n}.mp3`)); this._umg(n, b); } catch { /* Aufnahme noch nicht vorhanden: dieses Geräusch entfällt */ } })); this.umg.murmeln();
    if (this.fehlt) console.warn(this.fehlt + ' Aufnahmen fehlen, andere springen ein.');
    const X = this.X, B = this.buf, F = [X.lib_strahl];
    B.strahl = B.lib_strahl; B.fein = B.lib_funken; B.prassel = B.lib_prassel; B.tief = this._mk(korn(F, 4, 'tief', { rate: 0.7, grain: 0.3 })); B.rad = this._mk(korn([X.lib_funken, ...F], 5, 'rad', { rate: 0.85, grain: 0.2, dichte: (t) => 0.3 + 0.7 * Math.max(0, Math.sin(Math.PI * 4 * t)) ** 1.5 }));
    // Nachrollen großer Bomben: nur der ferne, tiefe Ausklang echter Aufnahmen, weich anschwellend. Kein Raumhall, keine einzelnen Echos
    const H = ['rec_brokat', 'rec_phoenix2'].map((n) => X[n]?.subarray(0.3 * SR, 2.4 * SR)); for (const i of [1, 2]) B['roll' + i] = this._mk(korn(H, 5.5, 'roll' + i, { rate: 0.62, grain: 0.7, schleife: false, dichte: (t) => Math.min(1, t / 0.25) * Math.exp(-t / 1.5) }));
    B.komodo = B.rec_komodo;
  }
  /** Aufnahme auf den Einsatz schneiden und auf gleiche Anfangsenergie bringen (Spitze höchstens 1, ohne Verformung) */
  _rec(n, b) {
    const ton = TOENE.includes(n) || n.includes('flamme'), ch = Array.from({ length: b.numberOfChannels }, (_, k) => b.getChannelData(k)), o = ton ? 0 : Math.min(...ch.map((c) => onset(c))), y = ch.map((c) => c.slice(o)), m = Math.min(y[0].length, ton ? 1e9 : 0.12 * SR); let e = 0, p = 1e-9;
    for (const c of y) { for (let i = 0; i < m; i++) e += c[i] * c[i]; for (const v of c) p = Math.max(p, Math.abs(v)); } const g = Math.min((ton ? 0.15 : 0.25) / Math.sqrt(e / m / y.length + 1e-9), 1 / p); if (!ton && y.length > 1) { const [l, r] = y; for (let i = 0; i < l.length; i++) { const m = (l[i] + r[i]) / 2, s = (l[i] - r[i]) / 2 * 0.42; l[i] = m * 1.12 + s; r[i] = m * 1.12 - s; } } // im Freien kommt der Knall von einem Punkt
    for (const c of y) for (let i = 0; i < c.length; i++) c[i] = fin(c[i] * g); this.X[n] = y[0]; this.buf[n] = this._mk(y);
  }
  /** Umgebungsaufnahme auf gleiche Lautheit bringen; Schleife der Gespräche mit überblendeter Naht */
  _umg(n, b) {
    let y = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, k) => b.getChannelData(k).slice()); if (n === 'amb_reden') { const f = Math.min(2 * SR, y[0].length >> 2); y = y.map((c) => { const L = c.length - f, z = c.slice(0, L); for (let i = 0; i < f; i++) { const u = i / f; z[i] = c[i] * Math.sqrt(u) + c[L + i] * Math.sqrt(1 - u); } return z; }); }
    let e = 0, p = 1e-9; for (const c of y) for (const v of c) { e += v * v; p = Math.max(p, Math.abs(v)); } const g = Math.min(0.13 / Math.sqrt(e / y.length / y[0].length + 1e-9), 1 / p); for (const c of y) for (let i = 0; i < c.length; i++) c[i] *= g; this.buf[n] = this._mk(y);
  }
  /** Vorhandene Aufnahme: die gewünschte oder eine andere derselben Größe */
  _da(n) { if (this.buf[n]) return n; const f = Object.values(FAMILIE).find((L) => L.includes(n)) || []; return f.find((k) => this.buf[k]) || null; }
  /** Am längsten nicht gespielte Aufnahme einer Gruppe: nie zweimal hintereinander dieselbe */
  _next(fam) { const L = FAMILIE[fam].filter((n) => this.buf[n] && !FEST.includes(n)); if (!L.length) return null; const S = L.map((n) => [this.used.get(n) ?? -1, Math.random(), n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), n = S[Math.random() * Math.min(3, Math.ceil(S.length / 3)) | 0][2]; this.used.set(n, ++this.count); return n; }
  _mk(y) { const x = Array.isArray(y) ? y : [y], b = this.ctx.createBuffer(x.length, x[0].length, SR); x.forEach((q, i) => b.copyToChannel(q, i)); return b; }
  /** Feste Knoten eines Kontexts: Effektbus, Musikbus, fernes Rollen, Umgebung, Mischpult */
  async _bus(c) {
    let desk = null; try { const u = URL.createObjectURL(new Blob([PULT], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); URL.revokeObjectURL(u); desk = new AudioWorkletNode(c, 'pult', { numberOfInputs: 4, numberOfOutputs: 1, processorOptions: this._pegel(), outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' }); } catch (e) { console.warn('Mischpult ohne AudioWorklet:', e.message); }
    // Echte Aufnahmen haben oberhalb von 1 kHz etwas mehr Biss als die gedämpften Bibliotheksklänge
    const sfx = c.createGain(), biss = c.createBiquadFilter(), music = c.createGain(), air = c.createGain(), noise = c.createGain(), out = c.createGain();
    biss.type = 'highshelf'; biss.frequency.value = 1000; biss.gain.value = 4.5; sfx.connect(biss);
    if (desk) { biss.connect(desk, 0, 0); music.connect(desk, 0, 1); air.connect(desk, 0, 2); desk.connect(out); desk.onprocessorerror = () => this.neu('Mischpult ausgefallen'); desk.port.onmessage = (e) => this._stat(e.data); }
    else { const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12; lim.knee.value = 6; lim.attack.value = 0.002; lim.release.value = 0.15; const pre = c.createGain(); pre.gain.value = 0.6; for (const n of [biss, music, air]) n.connect(pre); pre.connect(lim).connect(out); }
    out.connect(c.destination); noise.connect(sfx);
    { const L = landschaft(), ib = c.createBuffer(2, L[0].length, SR); let e = 0; for (const x of L) for (const v of x) e += v * v; const g = 1 / Math.sqrt(e / 2); L.forEach((x, k) => ib.copyToChannel(x.map((v) => v * g), k)); const co = c.createConvolver(), hp = c.createBiquadFilter(), eg = (this.weite = c.createGain()); co.normalize = false; co.buffer = ib; hp.type = 'highpass'; hp.frequency.value = 55; eg.gain.value = 0.17; sfx.connect(hp).connect(co).connect(eg); if (desk) eg.connect(desk, 0, 0); else eg.connect(out); }
    if (!offline(c)) { const am = (this.am ??= ambience()), ab = c.createBuffer(2, am[0].length, SR), as = c.createBufferSource(), ag = c.createGain(), al = c.createBiquadFilter(); am.forEach((x, k) => ab.copyToChannel(x, k)); as.buffer = ab; as.loop = true; ag.gain.value = 0.007; al.frequency.value = 900; al.Q.value = 0.5; as.connect(al).connect(ag).connect(air); as.start(); }
    this.luft = air; this.ctx = c; this.desk = desk; this.sfx = sfx; this.music = music; this.noise = noise; this.outNode = out; this.beds = 0; this.lastStat = performance.now(); this.setVol(); clearInterval(this.timer); if (!offline(c)) this.timer = setInterval(() => this._watch(), 500);
  }
  // ---------------------------------------------------------------- Überwachung und Erholung
  _stat(m) {
    this.meter = m; this.lastStat = performance.now(); this.bad = m.nan ? (this.bad || 0) + 1 : 0; const t = this.ctx.currentTime; let loud = 0; for (const v of this.voices.set) if (!v.bed && v.t0 < t - 0.25 && v.end > t && Voices.now(v, t) * this.vol.sfx > 0.1) loud++;
    this.mute = loud && m.fx < -80 ? (this.mute || 0) + 1 : 0; if (this.bad >= 3) this.neu('ungültige Werte'); else if (this.mute >= 4) this.neu('Effekte stumm');
  }
  _watch() {
    const c = this.ctx, p = performance.now(); if (!c) return; this.voices.sweep(c.currentTime); if (c.state === 'closed') return this.neu('Kontext geschlossen'); if (c.state !== 'running') { this.stuck = p; this.lastStat = p; this._wake(); return; }
    if (c.currentTime !== this.lastT) { this.lastT = c.currentTime; this.stuck = p; } else if (p - this.stuck > 3000) return this.neu('Audio-Uhr steht'); if (this.desk && p - this.lastStat > 4000 && p - this.stuck < 1000) return this.neu('Mischpult antwortet nicht');
    // Kommt der Audio-Thread nicht nach, weniger Stimmen zulassen und langsam wieder öffnen
    const s = c.playbackStats, u = s?.underrunDuration || 0, d = u - (this.under ?? u); this.under = u; const V = this.voices; if (d > 0.02) V.max = Math.max(12, Math.floor(V.max * 0.8)); else if (V.max < V.base) V.max += 0.25;
  }
  /** Neuer Kontext und Bus, Aufnahmen und Musikposition bleiben erhalten */
  async neu(why = '') {
    const p = performance.now(); if (this.busy || offline(this.ctx) || p - (this.lastNew ?? -1e9) < (this.ctx.state === 'closed' ? 800 : 5000)) return; this.busy = true; this.lastNew = p; this.rebuilt++; console.warn('Ton neu aufgebaut: ' + why);
    const old = this.ctx, run = [...this.players].filter((q) => q.on), pos = run.map((q) => Math.max(0, q.t)); try { this.voices.clear(false); run.forEach((q) => q.pause()); await this._bus(new AudioContext({ latencyHint: 'interactive', sampleRate: SR })); this._wake(); run.forEach((q, i) => { q.pos = pos[i]; q.play(); }); this.under = undefined; this.stuck = performance.now(); this.bad = this.mute = 0; if (old.state !== 'closed') old.close().catch(() => {}); } catch (e) { console.warn('Neuaufbau misslungen:', e.message); } this.busy = false;
  }
  /** Messwerte: Stimmen, Quellen, Begrenzung (dB) der letzten halben Sekunde */
  stats() { let q = 0; for (const v of this.voices.set) q += v.src.length; const m = this.meter; return { stimmen: this.voices.set.size, quellen: q, max: Math.floor(this.voices.max), verdraengt: this.voices.stolen, entfallen: this.voices.dropped, neu: this.rebuilt, ...(m ? { spitze: +m.spitze.toFixed(3), rms: +m.rms.toFixed(1), redFx: +m.effekte.mittel.toFixed(1), redMusik: +m.musik.mittel.toFixed(1), redSumme: +m.summe.mittel.toFixed(1), nan: m.nan } : {}) }; }
  // Reglerstellungen 0,9 / 0,75 / 0,6 entsprechen der abgestimmten Mischung
  _pegel() { const v = this.vol; return { sfx: fin(v.sfx, 0.9, 0, 2) / 0.9, music: fin(v.music, 0.75, 0, 2) / 0.75, bass: (fin(v.bass, 0.6, 0, 1) - 0.6) * 16 }; }
  setVol() {
    if (!this.ctx) return; const q = this._pegel();
    if (this.desk) this.desk.port.postMessage(q); else { this.sfx.gain.value = q.sfx; this.music.gain.value = q.music; }
  }
  /** Ausgabelatenz samt Vorausschau des Mischpults (zweimal 3 ms) */
  get lat() { return (this.desk ? 0.006 : 0) + (this.ctx && !offline(this.ctx) ? fin(this.ctx.outputLatency || this.ctx.baseLatency, 0, 0, 1) : 0); }
  // ---------------------------------------------------------------- Stimmen
  /** Eine Stimme: src [{buf, at, gain, rate, from, dur, loop, env:[[s, Pegel]], rates:[[s, Rate]]}]. level = erwartete Spitze, dec = Abklingzeit für die Rangfolge */
  play(src, wait, g, { level = 0.3, dec = 0.5, max = 18000, out = null, bed = false, vol = 1, hell = 0 } = {}) {
    const c = this.ctx; if (!c) return null; src = src.filter((q) => q.buf); if (!src.length) return null; const now = c.currentTime, t0 = Math.max(now + 0.002, now + fin(wait, 0, 0, 30) - this.lat), G = fin(g?.gain, 1, 0, 4), d = fin(g?.d, 200, 1, 5000);
    if (!this.voices.room(level * G, now)) return null; const vg = c.createGain(), f = c.createBiquadFilter(), n = c.createStereoPanner(), nodes = [vg, f, n], S = []; vg.gain.value = G * fin(vol, 1, 0, 8); f.type = 'lowpass'; f.Q.value = -3; f.frequency.value = Math.min(max, airCut(Math.max(6, (d - 230) * 0.45))); n.pan.value = fin(g?.pan, 0, -0.9, 0.9); if (hell > 0) { // Biss des Schlags: Höhen nur im Moment des Knalls, danach sofort zurück – an echten Videos gemessen, ohne stehendes Zischen
      const h1 = c.createBiquadFilter(), h2 = c.createBiquadFilter(); h1.type = h2.type = 'highshelf'; h1.frequency.value = 900; h2.frequency.value = 3200; for (const [h, k] of [[h1, 1], [h2, 0.9]]) { h.gain.setValueAtTime(hell * k, t0); h.gain.setValueAtTime(hell * k, t0 + 0.05); h.gain.linearRampToValueAtTime(hell * k * 0.45, t0 + 0.3); h.gain.linearRampToValueAtTime(2, t0 + 1.1); } nodes.push(h1, h2); vg.connect(h1).connect(h2).connect(f).connect(n).connect(out || this.sfx);
    } else vg.connect(f).connect(n).connect(out || this.sfx);
    let end = 0, open = 0;
    const v = { weg: vg.gain, level: level * G, dec, t0, end: 0, src: S, bed }, ramp = (p, L, s, k, a, b) => { p.setValueAtTime(fin(L[0][1] * k, 0, a, b), s); for (let i = 1; i < L.length; i++) p.linearRampToValueAtTime(fin(L[i][1] * k, 0, a, b), s + Math.max(0, fin(L[i][0]))); };
    for (const q of src) { const s = c.createBufferSource(), a = c.createGain(), at = t0 + fin(q.at, 0, 0, 30), r = fin(q.rate, 1, 0.1, 4), k = fin(q.gain, 1, 0, 8); s.buffer = q.buf; s.loop = !!q.loop; if (q.rates) ramp(s.playbackRate, q.rates, at, r, 0.25, 4); else s.playbackRate.value = r; if (q.env) ramp(a.gain, q.env, at, k, 0, 8); else a.gain.value = k; s.connect(a).connect(vg);
      const from = Math.max(0, fin(q.from)), L = q.loop ? fin(q.dur, 1) : Math.min(fin(q.dur, 1e3), (q.buf.duration - from) / r * (q.rates ? 1.2 : 1)); s.start(at, from); if (q.dur) s.stop(at + L); end = Math.max(end, at + L); S.push(s); nodes.push(a); open++; s.onended = () => { s.onended = null; if (!--open) this.voices.free(v); }; }
    v.end = end + 0.3; v.kill = () => { for (const x of S) { x.onended = null; try { x.stop(); } catch { /* schon beendet */ } x.disconnect(); } for (const x of nodes) x.disconnect(); };
    v.release = (fade) => { if (bed) this._bed(-1); const t = c.currentTime; if (!fade || t < t0) { v.kill(); return 0; } for (const x of S) x.onended = null; vg.gain.cancelScheduledValues(t); vg.gain.setTargetAtTime(0, t, 0.012); return t + 0.08; };
    if (bed) this._bed(1); return this.voices.add(v);
  }
  // Viele Fontänen zusammen: die gemeinsame Rauschsumme bleibt etwa gleich laut
  _bed(k) { this.beds = Math.max(0, this.beds + k); this.noise.gain.setTargetAtTime(1 / Math.sqrt(1 + 0.8 * Math.max(0, this.beds - 1)), this.ctx.currentTime, 0.08); }
  // Dichte Folgen: jeder weitere Knall etwas leiser, statt dass der Begrenzer dauernd arbeitet
  _dense(t, w = 1) { this.dens = this.dens * Math.exp(-Math.max(0, t - this.densT) / 0.55) + w; this.densT = Math.max(this.densT, t); return 1 / (1 + 0.26 * Math.max(0, this.dens - 1)); }
  /** Einzelklänge (Sog, Komodo). wait = Sekunden bis zur Ankunft des Direktschalls */
  emit(srcs, wait, g) { if (srcs.some((q) => q.buf && q.buf === this.buf.komodo)) this._platz(wait); const v = this.play(srcs, wait, g, { level: Math.max(0, ...srcs.map((q) => q.gain ?? 1)), dec: 1.5 }); return v; }
  /** Komodo: Musik und alles, was noch klingt, weichen für zwei Sekunden fast ganz, damit er alles andere übertrifft */
  _platz(wait) {
    const c = this.ctx, t = c.currentTime + Math.max(0, wait) - 0.06; if (this.desk) { const p = this.music.gain; p.setTargetAtTime(0.12, t, 0.03); p.setTargetAtTime(1, t + 2.4, 1.1); }
    for (const v of this.voices.set) if (v.t0 < t && v.weg) { v.weg.setTargetAtTime(0.15, t, 0.04); }
  }
  /** Publikum: leise echte Reaktion nach ganz großen Momenten, höchstens alle 25 s */
  jubel(wait = 0, k = 1) { const t = this.ctx.currentTime + wait; if (!this.buf.jubel || t - this.cheerT < 25) return; this.cheerT = t; this.play([{ buf: this.buf.jubel, gain: 0.16 * k, rate: live(0.04) }], wait, { d: 30, gain: 1, pan: 0 }, { level: 0.05, dec: 2 }); }
  /** Klangwahl einer Stufe; nur das Knistern wird einmal je Rakete aus einzelnen echten Knacksern zusammengesetzt */
  prepare(s, seed) {
    if (!this.ctx) return null; const key = seed + JSON.stringify([s.size, s.life, s.effect, s.motion, s.trail, s.sound]); let o = this.own.get(key); if (o) { this.own.delete(key); this.own.set(key, o); return o; }
    o = { r: recipe(s, seed) }; const e = effektton(s, o.r.q); if (e) { o.crackle = this._mk(knistern(s, seed, this.X.lib_knack, { ...e, knatter: this.X.lib_knatter })); o.laut = e.laut; } while (this.own.size >= 120) this.own.delete(this.own.keys().next().value); this.own.set(key, o); return o;
  }
  /** Explosion einer Stufe: eine echte Aufnahme. subs = Zusatzwege der Tochterexplosionen in Sekunden */
  boom(s, seed, wait, g, { subs = null, power = 1 } = {}) {
    if (!this.ctx) return; const { r, crackle, laut } = this.prepare(s, seed), c = this.ctx, q = fin(r.q, 1, 0.05, 4); power = fin(power, 1, 0, 3); let lag = subs?.length ? subs.filter(Number.isFinite).sort((a, b) => a - b) : null; if (lag && !lag.length) lag = null; const m = lag ? lag[0] : 0; wait = fin(wait) + m; const at = c.currentTime + Math.max(0, wait);
    if (s.sound !== 'still') {
      const A0 = kraft(q) * power, H = ausklang(q), A = A0 * this._dense(at, Math.min(1, A0 * A0 * 1.6)), src = [];
      if (lag) { const n = Math.min(8, lag.length); for (let i = 0; i < n; i++) src.push({ buf: this.buf[this._next('klein')], at: lag[Math.round(i * (lag.length - 1) / Math.max(1, n - 1))] - m, gain: 0.5 * live(0.3), rate: live(0.08) }); }
      else { let n = this._da(r.name); const p = this.last[n]; if (p != null && Math.abs(at - p) < 0.7) n = this._next(r.fam) || n; this.last[n] = at; this.used.set(n, ++this.count); src.push({ buf: this.buf[s.sound] || this.buf[n], rate: r.rate * live(FEST.includes(n) ? 0.015 : 0.035) * (FEST.includes(n) ? 1 : Math.max(0.86, Math.min(1, 1.7 / q) ** 0.2)), ...(H.kurz && !FEST.includes(n) ? { env: [[0, 1], [0.1, 1], [0.1 + H.kurz * 0.4, 0.3], [H.kurz, 0]], dur: H.kurz } : {}) }); if (H.roll) this._roll(wait, g, A, H); }
      this.play(src, wait, { ...g, gain: Math.min(2, g.gain) }, { vol: A, level: A, dec: q > 1 ? 0.6 : 0.3, hell: 13 - 2.5 * Math.min(2, q) });
    }
    if (crackle) this.play([{ buf: crackle, gain: laut }], wait, g, { max: 4200, level: laut * 0.6, dec: s.life });
  }
  /** Nachrollen: zwei tiefe, breite Rückläufe (Häuserfront, dann das ferne Ufer), je größer die Ladung, desto lauter, länger und dunkler */
  _roll(wait, g, A, H) {
    const v = 0.13 * A * H.roll, L = H.lang, e = (l) => [[0, 1], [l * 0.55, 0.8], [l, 0]];
    this.play([{ buf: this.buf.roll1, rate: live(0.08), env: e(L), dur: L }], wait + 0.12, { ...g, gain: Math.min(1.5, g.gain), pan: g.pan * 0.4 - 0.25 }, { vol: v, level: v * 0.5, dec: L / 3, max: H.dunkel });
    this.play([{ buf: this.buf.roll2, rate: 0.9 * live(0.08), env: e(L * 0.9), dur: L * 0.9 }], wait + H.zweit, { ...g, gain: Math.min(1.5, g.gain), pan: g.pan * 0.4 + 0.3 }, { vol: v * 0.6, level: v * 0.3, dec: L / 3, max: H.dunkel * 0.75 });
  }
  /** Start: Mörserabschuss mit seinem Ausklang im Freien. Danach steigen alle still auf, ohne Zischen oder Fauchen. Pfeifen oder Heulen nur mit whistle.
   *  pts Zeiten relativ zu jetzt. id (Raketen-Kennung) bestimmt Startart und Pfeifart, mini: kleine Rakete */
  ascent(pts, ear, g, { gain, whistle, id = null, mini = gain < 0.035 }) {
    if (!this.ctx || !(pts?.length > 1)) return; const f = flyby(pts, ear).filter((q) => Number.isFinite(q.tr)); if (f.length < 2) return; const t0 = f[0].tr, T = Math.max(0.15, f.at(-1).tr - t0), G = Math.max(0.05, g.gain), B = this.buf, big = Math.min(2, Math.sqrt(fin(gain, 0.1, 0, 0.6) / 0.1)), bombe = !mini && (id === 'komodo' || MOERSER.has(id)), ga = { ...g, gain: Math.min(1.8, G ** 0.5) };
    const src = [{ buf: B[this._next(mini ? 'schuss' : 'start')], gain: (mini ? 0.07 : bombe ? 0.2 : 0.15) * Math.min(2, big ** 1.6) * live(0.12), rate: (mini ? 1.16 : id === 'komodo' ? 0.85 : 1) * live(0.07) }];
    this.play(src, t0, ga, { level: 0.2, dec: 0.12 });
    if (!whistle) return; const h = id == null ? Math.random() * 97 | 0 : hash(id), now = this.ctx.currentTime + t0; this.howls = this.howls.filter((t) => now - t < 1.3); const many = this.howls.length; this.howls.push(now);
    const fade = (L, k = 1) => [[0, 0], [Math.min(0.06, L / 4), k], [L * 0.8, k * 0.75], [L, 0]], q = 1 / Math.sqrt(1 + 0.6 * many), ge = { ...g, gain: Math.min(1, 0.62 * G ** 0.4) };
    if (mini || id === 'm_pfeife') { // Heuler: setzt hoch an und fällt schnell
      if (many >= 4) { if (now - (this.swarm ?? -9) > 2.2) { this.swarm = now; this.play([{ buf: B.rec_schwarm, from: Math.random() * 3, gain: 0.55, rate: live(0.06), env: fade(2.4), dur: 2.4 }], t0, ge, { level: 0.2, dec: 2 }); } return; }
      const n = HEULER[(h + many + (Math.random() * 3 | 0)) % HEULER.length], b = B[n]; if (!b) return; const r = live(0.13), L = Math.min(T, b.duration / r - 0.02), at = Math.max(0, (T - L) * 0.3); this.play([{ buf: b, at, gain: 0.42 * q, rate: r, env: fade(L), dur: L }], t0, ge, { level: 0.2 * q, dec: T }); return;
    }
    // Ganzer Flug einer echten Pfeifrakete, auf die Steigzeit gestreckt; der Doppler steckt schon in der Aufnahme
    const b = B[PFEIFEN[h % PFEIFEN.length]]; if (!b || many >= 5) return; const r = Math.min(1.5, Math.max(0.95, b.duration / T)) * live(0.03), L = Math.min(T, b.duration / r - 0.02); this.play([{ buf: b, gain: 0.6 * q, rate: r, env: fade(L), dur: L }], t0, ge, { level: 0.18 * q, dec: T });
  }
  /** Bodeneffekte, siehe GROUND in pyro.js. wait und g wie bei boom */
  ground(type, wait, g, { dur = 3, h = 20, strobe = false, crackle = false, shots = 1 } = {}) {
    if (!this.ctx) return; const fern = airCut((g.d || 5) * 0.6), play = (src, w, gg, o = {}) => this.play(src, w, gg, { ...o, max: Math.min(o.max ?? 18000, fern) }), B = this.buf, big = Math.sqrt(fin(h, 20, 5, 90) / 25), T = fin(dur, 3, 0.2, 15), any = (b) => Math.random() * (b?.duration || 1) * 0.9, bedO = (k = 0.06) => ({ level: k * 0.24, vol: 0.24, dec: T, bed: true, out: this.noise });
    // Einsatz deutlich, danach zurücknehmen: man hört das Zünden, aber keinen Rauschteppich
    const jet = (buf, k, rate = 1, L = T, a = 0.05) => ({ buf, loop: true, from: any(buf), gain: k, rate: rate * live(0.06), dur: L + 0.4, env: [[0, 0], [a, 1.5], [a + 0.25, 0.8], [Math.max(a + 0.3, L * 0.75), 0.55], [L + 0.35, 0]] }), D = (w) => this._dense(this.ctx.currentTime + wait, w);
    const st = () => B[this._next('schuss')], pop = (at, k, r) => ({ buf: st(), at, gain: 0.32 * k * live(0.15), rate: r * live(0.08) }), thump = (k, r) => [{ buf: st(), gain: 0.45 * k, rate: r * live() }];
    switch (type) {
      case 'fontaene': play([jet(B.strahl, 0.13 * big, 1.1 / big ** 0.3), jet(B.fein, 0.05), ...(crackle ? [jet(B.prassel, 0.13), jet(B.tief, 0.14)] : [])], wait, g, bedO(crackle ? 0.09 : 0.06)); break;
      case 'wasserfall': play([jet(B.fein, 0.08, 0.8, T, 0.4), jet(B.prassel, 0.05, 1.3, T, 0.6)], wait, g, bedO()); break;
      case 'bengal': play([jet(B.strahl, 0.035, 0.7, T, 0.3)], wait, g, bedO(0.03)); break;
      case 'lanzen': play([jet(B.fein, 0.035, 1.2, T, 0.2), jet(B.prassel, 0.03, 1.5)], wait, g, bedO(0.03)); break;
      case 'rad': play([jet(B.rad, 0.13, 1, T, 0.5), jet(B.prassel, 0.04)], wait, g, bedO(0.08)); break;
      case 'komet': play(thump(0.3 * D(0.3), 1.08), wait, g, { level: 0.12, vol: 0.5, dec: 0.3 }); break;
      case 'mine': { const k = 0.34 * D(0.5); play([...thump(k, 0.9), { buf: B.prassel, from: any(B.prassel), loop: true, at: 0.1, gain: 0.09, rate: strobe ? 1.12 : 0.9, dur: T, env: [[0, 0], [0.12, 1], [T * 0.5, 0.45], [T, 0]] }], wait, g, { level: k * 0.4, vol: 0.5, dec: 0.3 }); break; }
      case 'roemisch': { const n = Math.min(24, Math.max(1, shots | 0)), k = 0.4 * D(0.3); play(Array.from({ length: n }, (_, i) => pop(i * T / n, k, 1.12)), wait, g, { level: k * 0.35, vol: 0.35, dec: T }); break; }
      case 'salutkette': { const n = Math.min(24, Math.max(1, shots | 0)), k = 0.42 * D(1); play(Array.from({ length: n }, (_, i) => ({ buf: B[this._next('klein')], at: i * T / n, gain: k * live(0.12), rate: 1.08 * live(0.05) })), wait, g, { level: k * 0.4, vol: 0.34, dec: T }); break; }
      case 'flamme': play([{ buf: B[this._next('flamme')], gain: 0.036 * big * live(0.12), rate: Math.min(1.2, Math.max(0.8, 0.8 / T)) * live(0.06) }], wait, g, { level: 0.02, vol: 0.7, dec: 0.3, max: 1800 }); break;
      case 'wirbel': { const n = Math.random() < 0.5 ? 'lib_heuler3' : 'lib_heuler4', b = B[n]; if (!b) break; const r = 1.12 * live(0.1), L = Math.min(T, b.duration / r - 0.02), trem = Array.from({ length: Math.ceil(L * 18) }, (_, i) => [i / 18, i ? (i % 2 ? 1 : 0.55) * (1 - 0.35 * i / 18 / L) : 0]); trem.push([L, 0]); play([{ buf: b, gain: 0.16, rate: r, env: trem, dur: L }, jet(B.tief, 0.04, 1.2)], wait, g, { level: 0.07, vol: 0.55, dec: T }); break; }
      default: play([jet(B.strahl, 0.05)], wait, g, bedO(0.05));
    }
  }
  /** Kamerastandort für die Lautsprecher, jeden Frame */
  listener(ear, right) { if (![ear?.x, ear?.y, ear?.z, right?.x, right?.z].every(Number.isFinite)) return; Object.assign(this.ear, { x: ear.x, y: ear.y, z: ear.z }); Object.assign(this.right, { x: right.x, y: right.y || 0, z: right.z }); for (const p of this.players) p.move(); }
  /** Zweites Tonstudio für den Export: gleiche Aufnahmen, aber ein Kontext, der schneller als Echtzeit rechnet. uhr() sagt, bei welcher Sekunde das Bild gerade steht */
  async klon(off, uhr) {
    const V = new Voices(1e9); V.sweep = (t) => { for (const v of V.set) if (v.end < t) V.set.delete(v); }; V.free = (v) => V.set.delete(v); // gerechnet wird erst am Schluss: bis dahin darf nichts abgeklemmt werden
    const s = Object.assign(Object.create(Sound.prototype), this, { voices: V, players: new Set(), timer: null, howls: [], dens: 0, densT: 0, last: {}, swarm: undefined, cheerT: -99, used: new Map(this.used), busy: true }); s.umg = new Umgebung(s); s.umg.an = this.umg.an; s.umg.vol = this.umg.vol;
    await s._bus(off); s.ctx = new Proxy(off, { get: (c, k) => { if (k === 'currentTime') return uhr(); const v = Reflect.get(c, k, c); return typeof v === 'function' ? v.bind(c) : v; } }); s.umg.murmeln(); return s;
  }
  silence() { this.voices.clear(); this.dens = 0; }
}
const MOERSER = new Set([...DEFAULTS, ...BOMBEN].filter((r) => r.bombe || r.model === 'kugel').map((r) => r.id)), RESERVE = 0.05, SPRUNG = 0.03, SLEW = 0.02;
/** Ein Satz Lautsprecher-Wege: Quelle → Tiefpassteilung → je Turm Mischung, Verzögerung, Luftfilter, Pegel, Richtung → Musikbus.
 *  Die Grundlaufzeit steckt im Startpunkt der Quelle, in den Verzögerungen nur der Unterschied: ein neuer Satz klingt sofort an der richtigen Stelle. */
class Rig {
  constructor(snd, player, now, fade) {
    const c = snd.ctx, P = pa(SPEAKERS, snd.ear, snd.right); this.c = c; this.base = P.first - RESERVE; this.nodes = []; this.T = []; const add = (n) => (this.nodes.push(n), n), K = (n, set) => { n.channelCount = 1; n.channelCountMode = 'explicit'; set?.(n); return add(n); };
    const s = (this.src = c.createBufferSource()), pre = add(c.createGain()), sp = add(c.createChannelSplitter(2)), out = (this.out = add(c.createGain())), hp = [0, 1].map(() => K(c.createBiquadFilter(), (f) => { f.type = 'highpass'; f.frequency.value = 130; f.Q.value = -3; })), B = player.buffer; s.buffer = B; pre.gain.value = player.gain; pre.channelCount = 2; pre.channelCountMode = 'explicit'; s.connect(pre).connect(sp); sp.connect(hp[0], 0); sp.connect(hp[1], 1);
    P.T.forEach((q, i) => { const w = SPEAKERS[i].x < 0 ? 0.72 : 0.28, a = K(c.createGain()), b = K(c.createGain()), d = K(c.createDelay(2)), f = K(c.createBiquadFilter()), g = add(c.createGain()), n = add(c.createStereoPanner()); a.gain.value = w; b.gain.value = 1 - w; f.type = 'lowpass'; f.Q.value = -3; hp[0].connect(a).connect(d); hp[1].connect(b).connect(d); d.connect(f).connect(g).connect(n).connect(out); this.T.push({ d, f, g, n, cur: q.delay }); });
    const lp = K(c.createBiquadFilter()), mono = K(c.createGain()), bd = K(c.createDelay(2)), bg = add(c.createGain()); lp.type = 'lowpass'; lp.frequency.value = 130; lp.Q.value = -3; pre.connect(mono).connect(lp).connect(bd).connect(bg).connect(out); this.B = { d: bd, g: bg, cur: P.bass.delay };
    // leiser, dumpfer Rückwurf der Häuserzeile hinter dem Publikum: Außenklang, kein Raumhall
    const eg = add(c.createGain()), el = K(c.createBiquadFilter()), ed = K(c.createDelay(2)); el.type = 'lowpass'; el.frequency.value = 1300; ed.delayTime.value = 0.52; eg.gain.value = 0.07; hp[0].connect(el); hp[1].connect(el); el.connect(ed).connect(eg).connect(out);
    this._set(P, now, true); this.lead = P.lead.delay; out.gain.setValueAtTime(0, now); const t = Math.max(now, player.at + player.from + this.base), off = Math.max(0, t - player.at - this.base); this.start = t; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + fade); if (off < B.duration) s.start(t, off); else { s.start(t, B.duration); } out.connect(snd.music);
  }
  _set(P, t, hard) { const go = (p, v, k = 0.08) => (hard ? (p.value = v) : p.setTargetAtTime(v, t, k)), dl = (o, q) => { if (hard) { o.cur = q; o.d.delayTime.setValueAtTime(Math.max(0, q - this.base), t); } else { const m = SLEW * this.dt; o.cur += Math.min(m, Math.max(-m, q - o.cur)); o.d.delayTime.linearRampToValueAtTime(Math.max(0, o.cur - this.base), t + 0.05); } }; P.T.forEach((q, i) => { const o = this.T[i]; dl(o, q.delay); const w = 1 + 0.05 * Math.sin(t * 0.7 + i * 2.1); go(o.g.gain, 0.62 * q.gain * w); go(o.f.frequency, q.cut); go(o.n.pan, q.pan); }); dl(this.B, P.bass.delay); go(this.B.g.gain, 0.95 * P.bass.gain); }
  /** Glatt nachführen; true = Sprung zu groß, es braucht einen neuen Satz */
  move(P, t) { let j = 0; P.T.forEach((q, i) => { j = Math.max(j, Math.abs(q.delay - this.T[i].cur)); }); if (j > SPRUNG || P.first < this.base + 0.004) return true; this.dt = Math.min(0.2, t - (this.last ?? t - 0.03)); this.last = t; this._set(P, t, false); const k = P.T.indexOf(P.lead); this.lead = this.T[k].cur; return false; }
  end(fade) { if (this.over) return; this.over = true; const t = this.c.currentTime, s = this.src, g = this.out.gain; const off = (s.onended = () => { s.onended = null; s.disconnect(); for (const n of this.nodes) n.disconnect(); }); if (this.done) { setTimeout(off, 1500); return; } g.cancelScheduledValues(t); g.setTargetAtTime(0, t, fade / 4); try { s.stop(t + fade * 1.3); } catch { s.onended?.(); } }
}
/** Musikspieler mit samplegenauer Position, Wiedergabe über die Lautsprechertürme */
export class Player {
  constructor(snd) { this.s = snd; this.pos = 0; this.on = false; this.gain = 1; snd.players.add(this); }
  load(buffer) { this.pause(); this.buffer = buffer; this.pos = 0; const ch = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i)); this.lufs = loudness(ch, buffer.sampleRate); this.gain = this.lufs < -60 ? 1 : Math.min(4, Math.max(0.05, 10 ** ((MUSIK - this.lufs) / 20))); }
  get dur() { return this.buffer?.duration || 0; }
  /** Stückposition, die am Ohr gerade zu hören ist (Laufzeit vom lautesten Turm und Ausgabelatenz eingerechnet). Kurz nach dem Start noch vor der Startstelle. */
  get t() { return this.hand != null ? this.hand : this.on ? this.s.ctx.currentTime - this.s.lat - this.at - this.rig.lead : this.pos; }
  play() { if (!this.buffer || this.on || !this.s.ctx) return; if (this.pos >= this.dur - 0.05) this.pos = 0; const w = this.s.ctx.currentTime + 0.03; this.from = this.pos; this.at = w - this.pos; this.on = true; this._rig(w, 0.01); }
  _rig(t, fade) { const c = this.s.ctx, old = this.rig; this.rig = new Rig(this.s, this, Math.max(t, c.currentTime), fade); this.swap = c.currentTime; const r = this.rig; r.src.onended = () => { r.src.onended = null; r.done = true; if (this.rig !== r || !this.on) return; this._stop(); this.pos = 0; this.onend?.(); }; old?.end(fade); }
  /** Kamera bewegt: kleine Wege gleiten, große (Kamerawechsel) werden überblendet */
  move() { if (!this.on || !this.rig) return; const c = this.s.ctx, t = c.currentTime; if (this.moved === t || t - this.moved < 0.012) return; this.moved = t; const P = pa(SPEAKERS, this.s.ear, this.s.right); if (t - this.swap > 0.22 && t < this.at + this.dur - 0.3 && this.rig.move(P, t)) this._rig(t, 0.12); }
  _stop(fade = 0.02) { this.on = false; const r = this.rig; this.rig = null; r?.end(fade); }
  pause() { if (!this.on) return; const p = Math.max(this.from, Math.min(this.dur, this.t)); this._stop(); this.pos = p; }
  seek(t) { const w = this.on; this.pause(); this.pos = Math.max(0, Math.min(this.dur, fin(t))); if (w) this.play(); }
}
