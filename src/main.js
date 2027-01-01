import { WEB, pfad } from './web.js';
import { Filmer } from './filmer.js';
import { Erschuetterung } from './erschuetterung.js';
import * as THREE from 'three';
import { buildShow, disposeShow, uShared, uRes } from './fx.js'; import { Echt, Schweife, Boden, amHimmel, wuchs, BREIT } from './echt/spiel.js'; import { REIHE, FERN } from './echt/orte.js';
/** Himmelsbilder aus geöffneten Projekten */
const BILDER = new Map();
import { loadAssets, meshes, QUAY } from './world.js';
import { Sound, Player } from './audio.js';
import { acoustics, C } from './acoustics.js'; import { newId, DEFAULTS, KOMODO, KEYS, normalizeRocket } from './rockets.js'; import { choreograph, planInput, normalizePlan } from './choreo.js'; import { ARTEN, effektart, GROUND, MINIS, BOMBEN, PYRO } from './pyro.js';
import { Timeline } from './timeline.js'; import { Editor } from './editor.js'; import './timeline.css'; import './editor.css'; import './studio.css'; import './werkbank.css'; import { T, TM, setze as schreibe, setzeSprache, sprache, beiWechsel, zahl } from './sprache.js'; import { Fenster, pruefe } from './einstellungen.js'; import { Automatik, werte, zielDauer, bereit, messeAnzeige } from './qualitaet.js'; import { uK } from './echt/kern.js'; import { fest as HOEHE } from './echt/spiel.js'; import { zerlege, AUSWURF } from './teile.js'; import { Studio, symbol } from './studio.js'; import { Werkbank } from './werkbank.js'; import { Projekte } from './projektfenster.js'; import { SZENE, vereine } from './projekt.js'; import { hilfeStarten } from './hilfe.js'; import { fuehre, beende, warSchon } from './fuehrung.js'; import { KAMERAS, MITTE, flugBei, flugDauer, kameraBei, blende, clipsNormal, worteNormal, leereAnalyse, saat, wuerfel } from './regieplan.js'; import { nachher } from './skizze.js'; import { exportiere, masse } from './export.js';
const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('fw.' + k)); localStorage.setItem('fw.' + k, JSON.stringify(v)); } catch { return null; } };
const opt = pruefe(store('opt'));
// ---------------------------------------------------------------- Renderer
const canvas = $('#c'), R3 = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, 1, 0.15, 3000); 
const echt = new Echt(R3, cam);
// Rechenbudget: Bildgröße passt sich an, damit es auf dem Laptop flüssig bleibt und kühl läuft
const auto = new Automatik(store('auto') ?? undefined); let pr = 1, anzeige = 16.7, stufe = werte(opt, auto.stufe); messeAnzeige(requestAnimationFrame.bind(window)).then((d) => { anzeige = d; });
/** Platz für das 3D-Bild: das ganze Fenster oder der Monitor im Schnittplatz */
const platzBild = () => (werk?.offen ? [Math.max(16, canvas.parentNode.clientWidth), Math.max(16, canvas.parentNode.clientHeight)] : [innerWidth, innerHeight]);
function resize() { if (ausgabe) return; const [w, h] = platzBild(); cam.aspect = w / h; cam.updateProjectionMatrix(); pr = Math.min(devicePixelRatio, stufe.hoehe / h); R3.setPixelRatio(pr); R3.setSize(w, h, false); const q = R3.getDrawingBufferSize(new THREE.Vector2()); echt.groesse(q.x, q.y); uRes.value.set(q.x, q.y); } addEventListener('resize', () => { resize(); fensterPlatz(); studioPlatz(); schmutzig(); });
/** Gewählte oder von der Automatik gefundene Stufe auf Bild und Bildkern übertragen */
function guete() { const alt = stufe.hoehe; stufe = werte(opt, auto.stufe); echt.kern.fein = stufe.teilchen; echt.kern.reserve = stufe.reserve; echt.ans.wasser(stufe.wasser); echt.ans.schatten = stufe.schatten; if (alt !== stufe.hoehe) resize(); fenster?.takt(); }
// ---------------------------------------------------------------- Zustand
let virt = null; const now = () => virt ?? performance.now() / 1000;
let snd = new Sound(); const player = new Player(snd); snd.vol = { sfx: opt.sfx, music: opt.music, bass: opt.bass }; snd.umg.an = opt.umgebung;
let plan = null, own = false;
// Studio: Kameraspur, Sprecherspur und was gerade läuft. player.hand ist beim Export die Spielposition von Hand
let studio = null, werk = null, clips = [], worte = [], spurAn = true, kclip = null, freiMode = 'zuschauer', schmutz = 0, probeBis = -1, passage = null, ausgabe = null, liste = null, mitRec = true; const laeuft = () => player.on || player.hand != null, schmutzig = () => { schmutz = performance.now(); };
/** Etwas mit festen statt zufälligen Zufallszahlen ausführen: geplante Zündungen sehen immer gleich aus */
function mitSaat(c, fn) { const R = Math.random, s = echt.seed; Math.random = wuerfel(saat(c)); echt.seed = saat(c) % 9973 + 20000; HOEHE.zeit = c.t; try { return fn(); } finally { Math.random = R; echt.seed = s; HOEHE.zeit = null; } }
let A, W, fx, gnd, trails,  tl, editor, analysis = null, cues = [], fired = new Set(), trackKey = '', rec = false, snap = true, started = false;
let rockets = [...DEFAULTS, ...(store('rockets') || []).map(normalizeRocket)].reduce((m, r) => m.set(r.id, r), new Map());
const shows = new Map(), flights = [], komo = { t: -99 }; let beben = new Erschuetterung(), focus = new THREE.Vector3(0, 90, -170);
const get = (id) => (id === 'komodo' ? KOMODO : rockets.get(id) || PYRO.get(id) || BILDER.get(id)); const show = (r) => { if (!shows.has(r.id)) shows.set(r.id, buildShow(r)); return shows.get(r.id); };
const tints = new Map();
const model = (r) => { const g = A['rocket_' + r.model].clone(); g.position.set(0, 0, 0); g.visible = true; meshes(g).forEach((m) => { if (m.material.name === 'tint') { const key = r.color; if (!tints.has(key)) { const c = m.material.clone(); c.color.set(key); tints.set(key, c); } m.material = tints.get(key); } }); return g; };
let toastT; const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.remove('tipp'); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); };
const wire = (b, id) => { b.onpointerdown = (e) => { e.preventDefault(); const r = get(id); studio.ziehe(e, { art: 'rakete', id, name: T(r.name), farbe: (r.colors || r.stages[0].colors)[0] }, () => fire(id, { instant: e.shiftKey })); }; b.onkeydown = (e) => { if (e.key === 'Enter') fire(id); }; };
// ---------------------------------------------------------------- Tasten
let artWahl = store('artwahl') || 'alle'; const zeichen = (pfad) => { const n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', pfad); s.append(p); return s; };
function kachel(r) {
  const b = document.createElement('button'), im = new Image(), k = document.createElement('kbd'), s = document.createElement('span'), i = document.createElement('i'), hsl = {}; b.className = 'key'; b.dataset.id = r.id; b.title = T(r.name); im.src = pfad(`/thumbs/${r.model}.png`); im.alt = ''; new THREE.Color(r.color).getHSL(hsl); b.style.setProperty('--h', Math.round(hsl.h * 360) + 'deg'); b.style.setProperty('--k', r.stages[0].colors[0]); k.textContent = r.key; s.textContent = T(r.name); b.append(im, k, s, i); wire(b, r.id); return b;
}
function marke(e) { const b = document.createElement('button'), k = document.createElement('kbd'), n = document.createElement('span'); b.className = 'chip'; b.dataset.id = e.id; b.title = T(e.name); b.style.setProperty('--k', e.id === 'komodo' ? '#ff4a2e' : (e.colors || e.stages[0].colors)[0]); k.textContent = e.id === 'komodo' ? 'K' : e.key || ''; n.textContent = T(e.name); b.append(k, n); wire(b, e.id); return b; }
/** Ablage: nach Effektart sortiert, die Zeichen links zeigen nur eine Art oder alle */
function layout() {
  const box = $('#keys'), leiste = $('#arten'), links = box.scrollLeft; if (studio?.ablage(box)) { leiste.hidden = true; return; } leiste.hidden = false;
  const L = [...rockets.values(), ...(werk?.offen ? [KOMODO] : []), ...PYRO.values()], G = Object.keys(ARTEN).map((k) => [k, L.filter((r) => effektart(r) === k)]).filter(([k, q]) => q.length || k === 'eigene'); if (artWahl !== 'alle' && !G.some(([k]) => k === artWahl)) artWahl = 'alle';
  const taste = (k, name, bild) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ik'; b.dataset.art = k; b.title = T(name); b.setAttribute('aria-label', T(name)); b.setAttribute('aria-pressed', String(k === artWahl)); b.append(zeichen(bild)); b.onclick = () => { artWahl = k; store('artwahl', k); layout(); box.scrollLeft = box.scrollTop = 0; }; return b; };
  leiste.replaceChildren(taste('alle', 'Alle anzeigen', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'), ...G.map(([k]) => taste(k, ARTEN[k].name, ARTEN[k].bild)));
  const teile = []; let chips = null; for (const [k, Q] of G) { if (artWahl !== 'alle' && k !== artWahl) continue; const gross = k === 'raketen' || k === 'eigene'; if (werk?.offen) { const h = document.createElement('h3'); h.className = 'art-kopf'; h.textContent = T(ARTEN[k].name); teile.push(h); chips = null; } if (k === 'eigene') teile.push(...[['text', '+ Text', 'Eigenen Schriftzug schreiben', 'M5 7V5h14v2M12 5v14M9 19h6'], ['punkte', '+ Bild', 'Bild laden oder selbst zeichnen', 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9a1 1 0 1 0 .01 0z']].map(([form, t, lang, bild]) => { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.className = 'key neu'; b.dataset.neu = form; b.title = T(lang); s.textContent = T(t); b.append(zeichen(bild), s); b.onclick = () => editor.neu(form); return b; })); if (gross) teile.push(...Q.map(kachel)); else { if (!chips) { chips = document.createElement('div'); chips.className = 'chips'; teile.push(chips); } chips.append(...Q.map(marke)); } }
  box.replaceChildren(...teile); if (werk?.offen) werk.filtere(); box.scrollLeft = links;
}
// ---------------------------------------------------------------- Zünden
// Steigzeit: Bomben fliegen antriebslos bis zum Scheitelpunkt (t ∝ √h), Raketen werden geschoben und sind schneller oben
const isShell = (r) => r.bombe || r.model === 'kugel' || r.id === 'komodo', RISE = (r, h) => (r.type ? 0 : Math.min(6.8, Math.sqrt(h || r.h || r.height || 125) * (isShell(r) ? 0.35 : r.mini ? 0.2 : 0.27) / (r.tempo || 1))), beatLen = () => (analysis ? 60 / analysis.bpm : 0);
const camDist = (p) => (mode === 'rakete' ? 22 : p.distanceTo(cam.position));
/** Rückt den Zielpunkt in der Tiefe so, dass Licht UND Knall aufs Raster fallen: Laufzeit = Vielfaches des halben (oder viertel) Beats */
function tune(to, lo, hi) {
  if (!laeuft() || !analysis?.beats.length || (mode !== 'zuschauer' && mode !== 'dach')) return to; const c = cam.position, d = to.distanceTo(c), P = beatLen(), h2 = (to.x - c.x) ** 2 + (to.y - c.y) ** 2;
  for (const st of [P / 2, P / 4]) { const n0 = Math.round(d / C / st); let best = null; for (let n = Math.max(1, n0 - 1); n <= n0 + 1; n++) { const D = n * st * C; if (D * D <= h2) continue; const z = c.z - Math.sqrt(D * D - h2); if (z > lo && z < hi && (!best || Math.abs(z - to.z) < Math.abs(best - to.z))) best = z; } if (best !== null) { to.z = best; return to; } } return to;
}
function aim(r, x, o = {}) {
  const k = r.id === 'komodo'; if (k) return new THREE.Vector3(0, r.height, -205); if (r.bild) return Object.assign(new THREE.Vector3(x, o.h || r.height, -172), { fest: true }); if (o.syn || o.genau) return new THREE.Vector3(x, o.h || r.h || r.height, r.mini ? -110 : -172); if (r.mini) { const h = o.h || r.h, a = (o.angle || 0) * Math.PI / 180; return tune(new THREE.Vector3(x + Math.tan(a) * h * 0.8, h, -104 - Math.random() * 14), -132, -88); }
  return tune(new THREE.Vector3(x, o.h || r.height + (Math.random() - 0.5) * 16, -172 + (Math.random() - 0.5) * 30), -206, -138);
}
/** Zerlegte Schriftzüge und Bilder: eine Rakete wirft alle Ladungen aus, oder jede Ladung steigt als eigene kleine Rakete */
function gruppe(Z, r, hit, x, instant, to, o) {
  const sc = o.scale || 1, m = amHimmel(to, Math.max(...r.stages.map((s) => s.size)) * sc, hit), k = sc * 0.95 * (to.fest ? 1 : wuchs(to) * (echt.groesseK ?? 1)), ort = (X, Y) => Object.assign(new THREE.Vector3(X, Y, m.z - FERN), { fest: true }), t = now(), alt = virt; let f = null;
  const ponton = (X) => new THREE.Vector3(clamp(X, -92, 92), 1.8, to.z);
  try {
    if (Z.traeger) f = launch(Z.traeger, hit + Z.spaet, x, instant, ort(m.x, m.y), { ...o, scale: sc * k / (sc * 0.95), teil: true, from: ponton(m.x / BREIT * 0.94) });
    for (const G of Z.gruppen) { const R = G.s.size * k * 1.06, n = G.teile.length, offen = hit + G.at; G.teile.forEach((q, i) => { const p = ort(m.x + q.x * R, m.y + q.y * R), h = offen + q.ab, c = { ...o, teil: true, scale: k / 0.95 };
      if (G.art === 'teile') { virt = offen; launch(q.r, h + AUSWURF, x, false, p, { ...c, from: Object.assign(m.clone(), { welt: true }) }); }
      else { virt = t + q.ab; const g = launch(q.r, h, x, instant, p, { ...c, from: ponton((n > 1 ? i / (n - 1) - 0.5 : 0) * Math.min(70, 9 * n) + m.x / BREIT * 0.6) }); f ??= g; } virt = alt; }); motive.push({ x: m.x, y: m.y, ab: offen - 0.9, bis: offen + G.dauer + G.s.life * 0.8 }); }
  } finally { virt = alt; } return f;
}
/** hit = Zeitpunkt des Aufplatzens (Spieluhr); o = {h, scale, colors, angle}; from nur bei Teilen einer zerlegten Rakete */
function launch(r, hit, x, instant, to = aim(r, x), o = {}) {
  const Z = o.teil ? null : zerlege(r); if (Z) return gruppe(Z, r, hit, x, instant, to, o); const auswurf = o.from?.welt;
  const k = r.id === 'komodo', t = now(), sc = o.scale || 1, q4 = Math.max(0.5, Math.round(sc * 4) / 4), sh = show(r), from = o.from || new THREE.Vector3(clamp(r.mini && o.angle ? x : to.x + (Math.random() - 0.5) * (r.mini ? 7 : 16) - to.x * 0.06, -92, 92), 1.8, to.z + (Math.random() - 0.5) * 10);
  if (snd.ctx) {
    sh.forEach((q, i) => { const s = q4 === 1 ? q.s : { ...q.s, size: q.s.size * q4 }; sounds.push({ syn: o.syn, t: hit + q.at, p: to, f: (w, g) => snd.boom(s, r.id + i, w, g, { subs: subLag(q, to, sc), power: k ? 1.5 : 1 }) }); });
    if (!instant && !auswurf) { const T = hit - t, tmp = new THREE.Vector3(), fl = { from, to, wob: 0 }; sounds.push({ syn: o.syn, t, p: from, f: (w, g) => snd.ascent(Array.from({ length: 24 }, (_, i) => ({ t: w - g.delay + T * i / 23, p: at(fl, i / 23, tmp).clone() })), ear, g, { gain: k ? 0.42 : (r.mini ? 0.05 : 0.1) * Math.sqrt(r.stages[0].size / 60), rate: k ? 0.62 : clamp((60 / r.stages[0].size) ** 0.5, 0.75, 1.45), whistle: r.whistle, id: r.id, mini: !!r.mini }) }); }
    if (k) sounds.push({ syn: o.syn, t: hit, p: to, f: (w, g) => snd.emit([{ buf: snd.buf.komodo, gain: 1.9 }], w, g) });
    if (!r.mini) sounds.push({ t: hit, p: to, f: () => { const g = Math.max(...r.stages.map((s) => s.size)) * sc / 60; if (filmt()) filmer.knall(now(), g, k); } });
    { const q = r.stages[0]; sounds.push({ t: hit, p: to, f: (w) => snd.umg.knall({ groesse: Math.max(...r.stages.map((s) => s.size)) * sc, art: q.sound, effekt: q.effect, schweif: q.trail, komodo: k, mini: !!r.mini }, w) }); }
  }
  fx.explode(sh, to, hit, k ? 1.6 : 1, { scale: sc, colors: o.colors, dot: r.mini ? 0.62 * Math.min(1, 0.35 + 0.7 * sc) : 1 }); if (k) komo.t = hit; if (r.bild) motive.push({ x: to.x, y: to.y, ab: hit - 0.9, bis: hit + r.stages[0].life * 0.8 });
  const gr = Math.max(...sh.map((q) => q.s.size)) * sc, B = echt.bahn(from, to, gr, hit), f = { r, k, mini: r.mini, sc, t0: t, hit, to: B.to, x, burst: false, from: B.from, prev: null, acc: 0, wob: Math.random() * 6, col: new THREE.Color(r.tail), smoke: 0 };
  if (!instant) { // Schweif je nach Bauart: Gold- und Silberbomben ziehen einen kräftigen, die meisten nur einen dünnen
    const s0 = r.stages[0], shell = isShell(r), heavy = k || s0.trail > 0.7, lean = s0.trail < 0.3 && shell, rnd = 0.75 + 0.5 * Math.random(), hc = new THREE.Color(k ? '#9dffb4' : r.tail); trails.add(t, { gr, mini: r.mini, heavy, from, to, rise: hit - t, head: hc, tail: hc.clone().lerp(new THREE.Color(1, 0.88, 0.72), 0.7), width: k ? 1.9 : r.mini ? 0.42 : heavy ? 0.95 : 0.5, strength: (k ? 1.4 : heavy ? 1 : lean ? 0.2 : r.mini ? 0.7 : 0.6) * rnd, motor: !shell, wob: k ? 0.5 : shell ? 0.16 * rnd : (r.mini ? 0.5 : 0.75) * rnd, freq: shell ? 1.1 + Math.random() : 2 + 1.6 * Math.random(), flick: k ? 0.25 : heavy ? 0.4 : shell ? 0.85 : 0.6, burnout: shell ? (heavy ? 0.93 : 0.8 + 0.3 * Math.random()) : 0.46 + 0.2 * Math.random(), len: k ? 1.8 : heavy ? 1.5 : r.mini ? 0.6 : 0.85, smoke: heavy ? 0.34 : lean ? 0.16 : 0.22, size: k ? 1.4 : r.mini ? 0.32 : heavy ? 0.7 : 0.42 });
    if (auswurf) { f.from = from; flights.push(f); return f; } if (mode === 'rakete') { f.m = model(r); f.m.scale.setScalar(r.mini ? 0.45 : 0.8); scene.add(f.m); } f.up = true; if (shell) { const fire = new THREE.Color(1, 0.5, 0.16); trails.add(t - 0.01, { from, vel: new THREE.Vector3(0, k ? 70 : 38, 0), burn: 0.16, head: fire, tail: fire, width: k ? 5 : 2.4, strength: 1.3, len: 0.22, smoke: 0, size: k ? 3 : 1.5 }); fx.light(from, fire, 9000, 40000); } for (let i = 0; i < (r.mini ? 2 : 4); i++) fx.puff(new THREE.Vector3(from.x + (Math.random() - 0.5) * 3, 2, from.z), r.mini ? 1.6 : 3, 5, 0.3); }
  flights.push(f); return f;
}
function burn(e, t0, o) { const L = gnd.start(e, t0, o); if (!L || !snd.ctx) return; snd.umg.boden(Math.max(0, t0 - now())); const p = new THREE.Vector3(L.x, e.type === 'salutkette' ? L.h : 4, L.z); /* der Klang kommt von dort, wo der Effekt zu sehen ist */ sounds.push({ syn: o.syn, t: t0, p, f: (w, g) => snd.ground(e.type, w, g, { dur: L.dur, h: L.h, strobe: !!e.strobe, crackle: !!e.crackle, shots: e.shots || 1 }) });  }
/** Aufnahme ohne laufendes Stück: die Zeit läuft mit der ersten Zündung los, ohne Musik auf einer leeren Zeitleiste */
function aufnahmeStart() { if (!player.buffer) leereShow(180); else if (analysis?.leer && player.t > player.dur - 2) { const t = player.t; leereShow(Math.min(1200, player.dur + 120)); player.seek(t); } if (player.buffer) toggle(); }
let sideFlip = 1;
function fire(id, { instant = false } = {}) {
  const r = get(id); if (!r || !started) return; const k = id === 'komodo', soil = !!r.type; if (k && now() < komo.t + 5) return; if (rec && !player.on) aufnahmeStart(); const t = now(); let T = soil || instant ? 0.02 : RISE(r), cue = null;
  if (player.on && analysis) { const m = player.t; if (snap) { const min = soil || instant ? 0.03 : T * 0.86, b = analysis.beats.find((b) => b - m >= min); if (b && b - m < min + 1.6) T = b - m; } cue = m + T; }
  if (studio?.offen && !laeuft()) { if (probeBis < t) { fx.clear(); echt.ans.sofort = 0; } probeBis = t + 9; } sideFlip = -sideFlip; const x = k ? 0 : sideFlip * (3 + Math.random() * (soil ? 38 : 62));
  if (soil) burn(r, t + T, { x }); else launch(r, t + T, x, instant); hitKey(id);
  if (rec && player.buffer) { const c = { t: Math.min(player.dur, cue ?? player.t), id, x }; fired.add(c); merke(); own = true; setCues([...cues, c].sort((a, b) => a.t - b.t)); }
}
// Klänge werden erst kurz vor dem Ereignis berechnet, damit der aktuelle Kamerastandort zählt (auch beim Raketenflug)
const sounds = [], ear = new THREE.Vector3(), right = new THREE.Vector3();
// Wegunterschied jeder Tochterexplosion zur Kamera, in Sekunden
function subLag(q, o, k = 1) { if (!q.subs) return null; const d0 = o.distanceTo(ear), v = new THREE.Vector3(); return q.subs.map((a) => (v.set(...a).multiplyScalar(k).add(o).distanceTo(ear) - d0) / C); }
// syn: Pyromusical – der Knall ist auf den Ton gezogen, wie im geschnittenen Video; sonst kommt er mit der echten Laufzeit
// Mit Kameraspur bleibt der Ton beim Zuschauer, sonst spränge er bei jedem Schnitt um den Schallweg. Auch freie Fernansichten hören die Musik von dort
const STAND = new THREE.Vector3(0, 2.3, 2), RECHTS = new THREE.Vector3(1, 0, 0);
function listen(t) { if (kclip) { ear.copy(STAND); right.copy(RECHTS); } else { cam.getWorldPosition(ear); right.setFromMatrixColumn(cam.matrixWorld, 0); } const nah = mode === 'zuschauer' || mode === 'dach'; if (snd.ctx) snd.listener?.(nah ? ear : STAND, nah ? right : RECHTS); for (let i = sounds.length - 1; i >= 0; i--) { const s = sounds[i]; if (s.t - t > 0.12 + (s.syn ? snd.lat : 0)) continue; sounds.splice(i, 1); if (t - s.t > 0.5) continue; const g = acoustics(s.p, ear, right); s.f(s.syn ? Math.max(0, s.t - t - snd.lat) : s.t - t + g.delay, g); } }
function hitKey(id) { const e = id === 'komodo' ? $('#komodo') : document.querySelector(`#keys [data-id="${CSS.escape(id)}"]`); if (!e) return; const c = id === 'komodo' ? 'on' : 'hit'; e.classList.add(c); setTimeout(() => e.classList.remove(c), id === 'komodo' ? 2600 : 220); }
function setClips(L) { clips = clipsNormal(L); if (trackKey) store('kamera.' + trackKey, clips); if (studio?.modus === 'kamera') tl.setBloecke(clips); schmutzig(); }
function setWorte(L) { worte = worteNormal(L); if (trackKey) store('worte.' + trackKey, worte); for (const w of worte) if (w.datei) stimme(w.datei).catch(() => {}); if (studio?.modus === 'sprecher') tl.setBloecke(worte); }
function setCues(c, quiet) { cues = c; if (!quiet) tl.setCues(c); $('#bClear').disabled = !c.length; if (trackKey && own) store('eigen.' + trackKey, c.map(({ t, id, x, z, h, scale, angle, dur, colors, rise, syn, genau }) => ({ t, id, x, z, h, scale, angle, dur, colors, rise, syn, genau }))); schmutzig(); }
const steigzeit = (r, c) => (r.type ? 0.12 : c.rise || RISE(r, c.h)), optionen = (c) => ({ x: c.x || 0, z: c.z || 0, h: c.h, scale: c.scale, angle: c.angle, dur: c.dur, colors: c.colors, syn: c.syn, genau: c.genau }), ziel = (r, c, o) => { const to = aim(r, o.x, o); if (o.z && !r.bild) to.z += o.z; return to; };
/** Eine geplante Zündung ausführen; left = Sekunden bis zu ihrem Zeitpunkt */
function zuende(r, c, left) { const o = optionen(c); mitSaat(c, () => { if (r.type) burn(r, now() + left, o); else launch(r, now() + left, o.x, left < (c.genau ? 0.02 : 0.35), ziel(r, c, o), o); }); }
function schedule() {
  if (!laeuft()) return; const m = player.t;
  for (const c of cues) { if (c.t - m > 7) break; if (fired.has(c)) continue; const r = get(c.id); if (!r) continue; const left = c.t - m;
    if (left <= steigzeit(r, c)) { fired.add(c); if (left < -0.25) continue; zuende(r, c, left); if (player.hand == null) { hitKey(c.id); tl.flash?.(c.t); } } }
}
/** Alles, was zur Spielzeit m schon am Himmel ist, nachträglich entstehen lassen. Die Bilder werden aus der Zeit gerechnet, deshalb geht das sofort */
function aufbauen(m, mitTon = false) {
  fx.clear(); flights.length = sounds.length = motive.length = 0; komo.t = -99; beben.neu(); fired = new Set(); const jetzt = now(), alt = virt; let vorher = 0;
  for (const c of cues) { const r = get(c.id); if (!r) continue; const st = steigzeit(r, c); if (c.t - 7 > m) break; if (c.t - st > m) continue; fired.add(c); vorher++; if (m - c.t > nachher(r, c) + 3) continue; virt = jetzt - (m - (c.t - st)); zuende(r, c, c.t - (c.t - st)); }
  virt = alt; if (mitTon) { for (let i = sounds.length - 1; i >= 0; i--) if (sounds[i].t < jetzt - 0.05) sounds.splice(i, 1); } else sounds.length = 0; echt.ans.bank = Math.min(0.7, vorher * 0.03);
}
const rearm = () => { const m = player.t; fired = new Set(cues.filter((c) => c.t < m + 0.05)); };
// ---------------------------------------------------------------- Kamera
const filmer = new Filmer(); const MODES = { zuschauer: 'Zuschauer', drohne: 'Drohne', rakete: 'Rakete verfolgen', dach: 'Dachterrasse', ponton: 'Raketenbasis', skyline: 'Skyline' }; let mode = 'zuschauer'; const me = { x: 0, z: 2, yaw: 0, pitch: 0.236 }, orb = { a: 0.35, p: 0.2, r: 250 }, look = new THREE.Vector3(0, 80, -150), cp = new THREE.Vector3(0, 2.3, 2), held = new Set();
const weiter = () => { const m = Object.keys(MODES); setMode(m[(m.indexOf(mode) + 1) % m.length]); };
Object.entries(MODES).forEach(([k, l]) => { const b = document.createElement('button'); b.type = 'button'; schreibe(b, l); b.dataset.m = k; b.onclick = () => setMode(k); $('#filmL').before(b); }); $('#camKnopf').onclick = weiter;
const ORTE = [[true, 'Seeufer'], [false, 'Manhattan']];
ORTE.forEach(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; schreibe(b, l); b.dataset.v = v; b.onclick = () => stelle('seeufer', v); $('#ortListe').append(b); }); $('#ortKnopf').onclick = () => stelle('seeufer', !opt.seeufer);
const filmt = () => (kclip ? kclip.clip.film : opt.film) && mode === 'zuschauer'; let recAb = 0, recS = -1;
function setMode(m, vonSpur = false) { if (!vonSpur) { freiMode = m; if (kclip) { spurAn = false; kclip = null; $('#blende').style.opacity = 0; toast(T('Kameraspur ausgeschaltet')); if (studio?.offen) studio.werte(); } } schreibe($('#camName'), MODES[m]); schmutzig(); mode = m; echt.kam.film = filmt(); $('#rec').hidden = !filmt() || !opt.rekAnzeige; recAb = now(); recS = -1; $('#filmL').hidden = m !== 'zuschauer' || !!kclip; filmer.neu(); document.querySelectorAll('#camListe button').forEach((b) => b.setAttribute('aria-current', b.dataset.m === m)); if (m === 'dach') Object.assign(me, { yaw: -0.25, pitch: 0.08 }); if (m === 'zuschauer') Object.assign(me, { x: 0, z: 2, yaw: 0, pitch: 0.236 }); echt.kam.unscharf = 0; cam.fov = KAMERAS[m].fov; cam.updateProjectionMatrix(); }
let drag = null; canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, d: 0 }; canvas.setPointerCapture(e.pointerId); });
let flugplan = (() => { const f = store('flug'), c = f && clipsNormal([{ t: 0, art: 'drohne', ...f }])[0]; return c ? { wp: c.wp, blick: c.blick, tempo: c.tempo, dauer: clamp(+f.dauer || 30, 5, 300) } : null; })();
canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.d += Math.abs(dx) + Math.abs(dy); if (mode === 'drohne') { orb.a -= dx * 0.004; orb.p = clamp(orb.p + dy * 0.003, -0.25, 1.3); } else { me.yaw += dx * 0.0028; me.pitch = clamp(me.pitch + dy * 0.0028, 0.12, 1.2), me.yaw = clamp(me.yaw, -0.75, 0.75); filmer.hand(now(), { yaw: me.yaw, pitch: me.pitch, fov: cam.fov }); } schmutzig(); });
canvas.addEventListener('pointerup', (e) => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (mode === 'drohne') orb.r = clamp(orb.r * (1 + e.deltaY * 0.001), 60, 520); else { cam.fov = clamp(cam.fov + e.deltaY * 0.03, 16, 64); cam.updateProjectionMatrix(); filmer.hand(now(), { yaw: me.yaw, pitch: me.pitch, fov: cam.fov }); } }, { passive: false });
// Ruhige Hand statt Stativ
const hand = (t, f, p = 0) => Math.sin(t * f * 6.28 + p) * 0.6 + Math.sin(t * f * 13.1 + p * 2.3) * 0.28 + Math.sin(t * f * 27.7 + p * 3.1) * 0.12;
/** Was der Hobbyfilmer gerade sieht: leuchtende Explosionen und Fontänen, dazu große aufsteigende Raketen */
function blickfang(t) {
  const u = echt.ans.u, L = [], P = u.uLP.value, C = u.uLC.value; for (let i = 0; i < P.length; i++) { const s = C[i].x + C[i].y + C[i].z; if (s > 0) L.push({ x: P[i].x, y: P[i].y - 2.3, z: P[i].z - 2, s }); }
  for (const f of flights) if (f.up && !f.burst && !f.mini && f.pos && t - f.t0 > 0.5) L.push({ x: f.to.x, y: f.pos.y * 0.45 + f.to.y * 0.55 - 2.3, z: f.to.z - 2, rak: Math.max(...f.r.stages.map((s) => s.size)) * f.sc / 60 }); return L;
}
/** Steht eine Schrift oder ein Bild am Himmel (oder steigt gerade auf), schwenkt der Filmer dorthin, damit man es lesen kann */
const motive = []; let motivSeit = -9;
function lesen(t) {
  if (!opt.folgen) return;
  for (let i = motive.length - 1; i >= 0; i--) if (t > motive[i].bis) motive.splice(i, 1); const L = motive.filter((m) => t > m.ab); if (!L.length || t - motivSeit < 1.3) return;
  const yaw = L.reduce((a, m) => a - Math.atan2(m.x, 464), 0) / L.length, pitch = clamp(L.reduce((a, m) => a + Math.atan2(m.y, 464), 0) / L.length - 0.09, 0.18, 0.42), Z = filmer.ziel, schmal = cam.aspect < 1;
  if (Math.abs(yaw - Z.yaw) < (schmal ? 0.035 : 0.12) && Math.abs(pitch - Z.pitch) < 0.09 && Z.fov > 49) return; motivSeit = t; Object.assign(Z, { yaw: yaw + (Math.random() - 0.5) * 0.03, pitch: pitch + (Math.random() - 0.5) * 0.03, fov: clamp(Z.fov, 52, 57) }); filmer.geste(t, Z, 0.2); filmer.seit = t; filmer.lauert = 0; filmer.halten = 3; filmer.neugier = Math.max(filmer.neugier, t + 5); filmer.rueckt = t + 4;
}
/** Kameraspur: schaltet im Schnitt um und liefert den laufenden Clip */
function spur() {
  const K = spurAn && clips.length && player.buffer && (laeuft() || studio?.offen) ? kameraBei(clips, player.t, player.dur) : null, neu = K?.clip !== kclip?.clip; if (neu) { const art = K?.clip.art || freiMode, gleich = art === mode && K && kclip && art !== 'rakete'; kclip = K; if (!gleich || filmt() !== echt.kam.film) setMode(art, true); } kclip = K;
  const s = blende(K, player.t), e = $('#blende'); if (player.hand == null && e.dataset.v !== String(s)) { e.dataset.v = s; e.style.opacity = s; } return K;
}
const sanft = (u) => u * u * (3 - 2 * u);
/** Hängt sich an die nächste große Rakete; cp und look sind Ort und Blickpunkt und gleiten mit */
function verfolge(f, t, dt, cp, look) { const k = 1 - Math.exp(-dt * 5); if (f) { const v = f.dir || new THREE.Vector3(0, 1, 0), s = f.k ? 1.7 : 1; cp.lerp(f.pos.clone().addScaledVector(v, -13 * s).add(new THREE.Vector3(5 * s, 1, 9 * s)), 1 - Math.exp(-dt * 9)); look.lerp(f.pos.clone().addScaledVector(v, 5), 1 - Math.exp(-dt * 14)); } else if (focus.y > 30 && t - (focus.t || 0) < 7) { cp.lerp(new THREE.Vector3(focus.x + 40, Math.max(30, focus.y - 35), focus.z + 150), k * 0.5); look.lerp(focus, k); } else { cp.lerp(new THREE.Vector3(14 * Math.sin(t * 0.15), 5.5, -4), k * 0.4); look.lerp(new THREE.Vector3(0, 6, -26), k * 0.4); } }
function camera(t, dt) {
  const KS = spur();
  const f = flights.findLast((q) => !q.burst && q.up && !q.mini), sp = dt * 5; if (false) { const s = (held.has('ArrowUp') - held.has('ArrowDown')) * sp, q = (held.has('ArrowRight') - held.has('ArrowLeft')) * sp; me.x = clamp(me.x - Math.sin(me.yaw) * s + Math.cos(me.yaw) * q, -90, 90); me.z = clamp(me.z - Math.cos(me.yaw) * s - Math.sin(me.yaw) * q, 4.2, 95); }
  if (mode === 'zuschauer' || mode === 'dach') { if (mode === 'dach') cam.position.set(-74, 58, 92); else cam.position.set(0, 2.3, 2); const film = filmt(); if (film) { lesen(t); filmer.schritt(t, dt, blickfang(t)); me.yaw = filmer.yaw; me.pitch = filmer.pitch + filmer.bogen; if (Math.abs(cam.fov - filmer.fov) > 0.02) { cam.fov = filmer.fov; cam.updateProjectionMatrix(); } } echt.kam.unscharf = film ? filmer.unscharf : 0; if (film) { const s = Math.max(0, Math.floor(t - recAb)); if (s !== recS) { recS = s; $('#recT').textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; } } const w0 = opt.ruhig ? 0 : opt.wackeln, W = w0 * (film ? 0.5 : 1), K = film ? filmer.zusatz.map((x) => x * w0) : [0, 0, 0]; cam.rotation.set(me.pitch + W * (hand(t, 0.22, 2) * 0.0028 + hand(t, 1.1, 7) * 0.0005) + K[0], me.yaw + W * (hand(t, 0.17, 9) * 0.0034 + hand(t, 1.3, 3) * 0.0005) + K[1], W * hand(t, 0.13, 4) * 0.003 + (film ? w0 * (0.013 * hand(t, 0.045, 1) + 0.006) : 0) + (film ? filmer.kipp * Math.min(1.5, w0) : 0) + K[2], 'YXZ'); cp.copy(cam.position); }
  else if (mode === 'ponton') { cam.position.set(0, 2.4, -186); cam.lookAt(0, 150, -380); cp.copy(cam.position); }
  else if (mode === 'skyline') { cam.position.set(-150, 105, -1120); cam.lookAt(0, 135, -455); cp.copy(cam.position); }
  else if (mode === 'drohne' && (KS || flugplan)) { const D = (!KS && flugDauer(flugplan)) || flugplan?.dauer || 30, z = (t / D) % 2, u = KS ? KS.u : z > 1 ? 2 - z : z, FP = KS?.clip || flugplan, sek = KS ? u * (KS.ende - KS.clip.t) : u * D, p = flugBei(FP, u, sek), v = flugBei(FP, u, sek, 0.03), w = flugBei(FP, u, sek, -0.03); cam.position.set(...p); if ((KS?.clip || flugplan).blick === 'flug') cam.lookAt(p[0] + (v[0] - w[0]) * 10, p[1] + (v[1] - w[1]) * 10 + 6, p[2] + (v[2] - w[2]) * 10); else cam.lookAt(...MITTE); cam.rotation.z += hand(t, 0.12, 5) * 0.006; cp.copy(cam.position); }
  else if (mode === 'drohne') { orb.a += dt * 0.025; cam.position.set(Math.sin(orb.a) * Math.cos(orb.p) * orb.r, Math.max(6, 85 + Math.sin(orb.p) * orb.r), -270 + Math.cos(orb.a) * Math.cos(orb.p) * orb.r); cam.lookAt(0, 92, -275); cp.copy(cam.position); }
  else { verfolge(f, t, dt, cp, look); cam.position.copy(cp); cam.lookAt(look); }
  if (KS) { const f = KS.clip.fov + (KS.clip.fov2 - KS.clip.fov) * sanft(KS.u), v = filmt() ? clamp(filmer.fov * f / 51, 16, 90) : f; if (Math.abs(cam.fov - v) > 0.01) { cam.fov = v; cam.updateProjectionMatrix(); } }
  const st = beben.schritt(dt), s = opt.ruhig ? 0 : st * (opt.flash ? 0.4 : 1) * opt.beben; cam.rotation.x += Math.sin(t * 61) * 0.012 * s; cam.rotation.y += Math.sin(t * 53 + 1) * 0.012 * s; cam.rotation.z += Math.sin(t * 47 + 2) * 0.014 * s; cam.updateMatrixWorld();
}
// Regieraum: jede Kamera als kleines Livebild. Reihum entsteht pro Bild eine Miniatur, auf langsamen Computern seltener
const rakKam = { cp: new THREE.Vector3(0, 5.5, -4), look: new THREE.Vector3(0, 6, -26) }, START = new Map(); let raumNr = 0, raumMs = 16;
function stelleAuf(art) {
  if (art === 'zuschauer') { cam.position.set(0, 2.3, 2); cam.rotation.set(0.236, 0, 0, 'YXZ'); } else if (art === 'dach') { cam.position.set(-74, 58, 92); cam.rotation.set(0.08, -0.25, 0, 'YXZ'); }
  else if (art === 'ponton') { cam.position.set(0, 2.4, -186); cam.lookAt(0, 150, -380); } else if (art === 'skyline') { cam.position.set(-150, 105, -1120); cam.lookAt(0, 135, -455); }
  else if (art === 'drohne') { if (!START.has(art)) START.set(art, clipsNormal([{ t: 0, art }])[0].wp[0]); cam.position.set(...START.get(art)); cam.lookAt(...MITTE); } else { cam.position.copy(rakKam.cp); cam.lookAt(rakKam.look); }
}
/** fn aus Sicht einer anderen Kamera ausführen. Läuft sie gerade, gilt ihr echter Stand */
function ausSicht(art, aspekt, fn) {
  const p = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov, a = cam.aspect; if (art !== mode) { stelleAuf(art); cam.fov = KAMERAS[art].fov; } cam.aspect = aspekt; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  try { fn(art === 'zuschauer'); } finally { cam.position.copy(p); cam.quaternion.copy(q); cam.fov = f; cam.aspect = a; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
}
function miniatur(art, t, o) { const c = werk.fenster(art); if (!c) return; const w = Math.min(416, canvas.width, Math.floor(canvas.height * 16 / 9)) & ~1, h = Math.round(w * 9 / 16); ausSicht(art, 16 / 9, (ufer) => echt.miniatur(w, h, t, { ...o, ufer })); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.getContext('2d', { alpha: false }).drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h); }
const grossesBild = (t, dt, o) => { const v = !ausgabe && werk?.vorschau; if (v && v !== mode) { const film = echt.kam.film, un = echt.kam.unscharf; echt.kam.film = false; echt.kam.unscharf = 0; try { ausSicht(v, cam.aspect, (ufer) => echt.bild(t, dt, { ...o, ufer })); } finally { echt.kam.film = film; echt.kam.unscharf = un; } } else echt.bild(t, dt, o); };
function regieraum(t, dt, o) { if (ausgabe || !werk?.braucht3d) return; verfolge(flights.findLast((q) => !q.burst && q.up && !q.mini), t, dt, rakKam.cp, rakKam.look); if (!werk.raumAn) return; const n = raumMs > 34 ? 4 : raumMs > 22 ? 2 : 1; if (++raumNr % n === 0) miniatur(Object.keys(KAMERAS)[raumNr / n % 6], t, o); }
// ---------------------------------------------------------------- Flug
const UP = new THREE.Vector3(0, 1, 0), WARM = new THREE.Color('#ffb46a');
const at = (f, u, o) => { return o.copy(f.to).sub(f.from).multiplyScalar(1 - (1 - u) ** 1.95).add(f.from); };
function fly(t, dt) {
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = flights.length - 1; i >= 0; i--) { const f = flights[i];
    if (t >= f.hit) { if (!f.burst) { f.burst = true; if (f.m) scene.remove(f.m); const s = f.r.stages[0].size * f.sc / 60; if (!f.mini) { focus = f.to.clone(); focus.t = t; } beben.stoss(f.k ? 1 : 0.42 * s * ({ donner: 1.5, klein: 0.5, mittel: 0.75, still: 0 }[f.r.stages[0].sound] ?? 1), f.k);    } if (t > f.hit + 0.1) flights.splice(i, 1); continue; }
    if (!f.up) continue; const T = f.hit - f.t0, u = clamp((t - f.t0) / T, 0, 1); at(f, u, a); at(f, Math.min(1, u + 0.012), b); f.dir = b.clone().sub(a).normalize(); f.pos = a.clone(); if (f.m) { f.m.position.copy(a); f.m.quaternion.setFromUnitVectors(UP, f.dir); f.m.rotateY(t * 7); } 
  }
}
// ---------------------------------------------------------------- Bild
let stadt = opt.dunkel ? 0 : 1, last = now(), slow = 0, frames = 0;
function frame() {
  const t = now(), dt = clamp(t - last, 0, 0.1); last = t; const k = t - komo.t, red = opt.flash;
  // Komodo: greller Blitz, der die ganze Stadt für Sekunden taghell anleuchtet
  const tag = k < 0 ? 0 : (red ? 0.25 : 1) * (k < 0.05 ? k / 0.05 : Math.exp(-(k - 0.05) / 0.55) + 0.25 * Math.exp(-((k / 3.2) ** 2))); if (k > 0 && k < 6) echt.kern.extra.push([4e6 * tag, new THREE.Vector3(0, 205, -315), [1.6e6 * tag, 1.45e6 * tag, 1.2e6 * tag], 900]);
  if (k > 0 && k < 5) beben.stoss(0.45 * Math.exp(-k / 1.1), true);
  schedule(); fly(t, dt); camera(t, dt); listen(t); snd.umg.takt(); stadt = clamp(stadt + (opt.dunkel ? -dt : dt) / 0.9, 0, 1);
  reden(); uShared.uPx.value = platzBild()[1] * pr / (2 * Math.tan(cam.fov * Math.PI / 360)); { const o = { stadt: stadt * opt.stadtHell, tag, ufer: mode === 'zuschauer', ruhig: red }; regieraum(t, dt, o); grossesBild(t, dt, o); } if (player.hand != null) return; zeitleiste(); angaben();
}
const zeitleiste = () => (werk?.offen ? werk.zeichne() : tl?.draw()), voll3d = () => (werk?.offen ? opt.monitor3d || werk.braucht3d : opt.live3d);
function angaben() {
  if (tl && player.buffer) { const s = Math.max(0, player.t), nx = analysis?.beats.find((b) => b > s); if (++frames % 6 === 0) $('#meta').textContent = `${mmss(s)} / ${mmss(player.dur)} · ` + (analysis?.leer ? T('ohne Musik') : analysis ? `${zahl(analysis.bpm, analysis.bpm % 1 ? 1 : 0)} BPM · ${T('nächster Beat')} ${nx ? zahl(nx - s, 2) + ' s' : '–'}` : T('Beats werden erkannt …')); }
}
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, mmss = (s) => `${s / 60 | 0}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// Bildrate messen: die Automatik senkt oder hebt die Stufe, die Anzeige zeigt den Mittelwert der letzten Sekunde
let startZeit = 0, fps = 0, fSumme = 0, fZahl = 0;
function messe(d) {
  if (d < 400) { fSumme += d; if (++fZahl && fSumme >= 1000) { fps = Math.round(1000 * fZahl / fSumme); fSumme = fZahl = 0; if (opt.fpsAnzeige) $('#fps').textContent = `${fps} fps · ${stufe.hoehe}p`; fenster?.takt(); } }
  if (opt.qualitaet === 'auto' && !werk?.raumAn && started && now() - startZeit > 3 && auto.messe(d, zielDauer(opt.fps, anzeige))) { guete(); store('auto', auto.stufe); }
}
let lastReal = 0; function loop(ms) { requestAnimationFrame(loop); if (virt !== null) return; const d = ms - lastReal; if (!bereit(d, opt.fps, anzeige)) return; lastReal = ms; if (d < 400) raumMs += (d - raumMs) * 0.08;
  { const B = !passage && player.on && werk?.offen && werk.bereich; if (B && player.t >= Math.min(B[1], player.dur - 0.05)) { stillReden(); gesagt.clear(); player.seek(B[0]); aufbauen(B[0], true); } }
  if (passage && player.on && player.t >= passage.bis) { if (passage.schleife) { player.seek(passage.von); aufbauen(passage.von, true); } else { player.pause(); stillReden(); player.seek(passage.zurueck); passage = null; playBtn(); schmutzig(); } }
  if (studio?.offen && !laeuft() && now() > probeBis) { if (schmutz && performance.now() - schmutz > 50) { schmutz = 0; standbild(); } else if (!schmutz) spur(); zeitleiste(); angaben(); studio.zeichne(ms); return; }
  if (studio?.offen && !voll3d() && player.on) leicht(); else { messe(d); frame(); } studio?.zeichne(ms); }
/** Studio im Sparbetrieb: Ton, Zeitleiste und schlanke Vorschau laufen, das große Bild bleibt stehen */
function leicht() { const t = now(), dt = clamp(t - last, 0, 0.1); last = t; echt.kern.aus = true; try { schedule(); } finally { echt.kern.aus = false; } fly(t, dt); camera(t, dt); listen(t); snd.umg.takt(); reden(); zeitleiste(); angaben(); schmutz = 1; }
/** Genau diesen Augenblick in voller Qualität zeigen, ohne dass etwas läuft */
function standbild() {
  virt = last = performance.now() / 1000; echt.still = true; try { aufbauen(player.t); kclip = null; for (let i = mode === 'rakete' || kameraBei(clips, player.t, player.dur)?.clip.art === 'rakete' ? 50 : 1; i > 0; i--) { fly(virt, 0); camera(virt, 0.06); } stadt = opt.dunkel ? 0 : 1; const o = { stadt: stadt * opt.stadtHell, tag: 0, ufer: mode === 'zuschauer', ruhig: opt.flash }; if (!ausgabe && werk?.braucht3d) { fly(virt, 0); const f = flights.findLast((q) => !q.burst && q.up && !q.mini); for (let i = 0; i < 50; i++) verfolge(f, virt, 0.06, rakKam.cp, rakKam.look); } grossesBild(virt, 0, o); if (!ausgabe && werk?.raumAn) { for (const k of Object.keys(KAMERAS)) miniatur(k, virt, o); grossesBild(virt, 0, o); } } finally { echt.still = false; virt = null; sounds.length = 0; }
}
// ---------------------------------------------------------------- Musik
// Projekt: quelle = Musik im Original, ladend = Projekt, das gerade geöffnet wird
let projekte = null, quelle = null, ladend = null;
async function loadTrack(data, title) {
  const P = ladend; if (!P && projekte && !projekte.wechsel()) return; const blob = new Blob([data]);
  snd.umg.neu(); passage = null; gesagt.clear(); stillReden(); verlauf.length = 0;
  const msg = $('#dMsg'); schreibe(msg, 'Stück wird gelesen …'); await snd.start(); const buf = await snd.ctx.decodeAudioData(data); player.load(buf); quelle = { blob, titel: title, datei: P?.musik.datei }; analysis = null; tl.setAnalysis(null); schreibe($('#title'), title); $('#bPlay').disabled = false; trackKey = title.slice(0, 60) + '|' + Math.round(buf.duration); own = false; setCues(P ? P.cues : (store('eigen.' + trackKey) || []).filter((c) => Number.isFinite(c?.t))); own = !!P; fired = new Set(); setClips(P ? P.clips : store('kamera.' + trackKey)); setWorte(P ? P.worte : store('worte.' + trackKey)); spurAn = true; studio?.waehle(null); if (studio?.offen) { studio.baue(); tl.setModus(studio.modus, { kamera: clips, sprecher: worte }[studio.modus]); } playBtn(); schreibe(msg, 'Beats werden erkannt …');
  const sr = 22050, off = new OfflineAudioContext(1, Math.ceil(buf.duration * sr), sr), s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start(); const x = (await off.startRendering()).getChannelData(0).slice();
  const w = new Worker(new URL('./beat-worker.js', import.meta.url), { type: 'module' }); const r = await new Promise((ok, no) => { w.onmessage = (e) => (e.data.ok ? ok(e.data.ok) : no(Error(e.data.error))); w.onerror = no; w.postMessage({ x, sr }, [x.buffer]); }); w.terminate(); if (player.buffer !== buf) return;
  analysis = r; tl.setAnalysis(r); $('#bAuto').disabled = false; msg.textContent = ''; plan = null; own = !!P || cues.length > 0; if (P) { $('#dlg').close(); warm(); return; } if (!own) direct(false); else toast(T('Deine gespeicherte Show ist geladen. „Auto-Show“ baut eine neue.')); $('#dlg').close(); toast(T('{bpm} BPM, {b} Beats und {d} Drops erkannt', { bpm: r.bpm, b: r.beats.length, d: r.drops.length }));
}
// ---------------------------------------------------------------- Regie: Claude plant, choreo.js setzt taktgenau um
let seed = 1, job = 0;
const kit = () => ({ rockets: [...rockets.values()], ground: GROUND, minis: MINIS, bomben: BOMBEN, komodo: opt.komo });
function buildAuto() { own = false; setCues(choreograph(analysis, { ...kit(), seed, plan })); own = false; rearm(); const L = cues.filter((c) => !PYRO.get(c.id)?.type).length; toast(T('Show steht: {n} Effekte, davon {l} Raketen', { n: cues.length, l: L }) + (plan?.titel && sprache() === 'de' ? ` – „${plan.titel}“` : '')); warm(); }
const say = (t) => { schreibe($('#regie'), t); $('#regie').hidden = !t; };
async function direct(force) {
  if (liste || WEB) return buildAuto(); // Playlist: eingebaute Regie, damit nicht für jedes Lied ein KI-Aufruf anfällt
  const id = ++job, a = analysis, key = trackKey; plan = normalizePlan(store('regie4.' + key), a); if (!force) return buildAuto(); /* Claude nur auf Knopfdruck, nie von selbst */ buildAuto(); say('Claude plant die Choreografie …');
  try { const res = await fetch('/api/regie', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: planInput(a, kit()) }) }), j = await res.json(); if (id !== job || analysis !== a) return; const p = normalizePlan(j.plan, a); if (p) { plan = p; store('regie4.' + key, p); if (!own) buildAuto(); else toast(T('Claudes Show ist fertig – mit „Auto-Show“ übernehmen')); } else toast(T('Claude war nicht erreichbar, die eingebaute Regie übernimmt')); } catch { if (id === job) toast(T('Claude war nicht erreichbar, die eingebaute Regie übernimmt')); } if (id === job) say('');
}
// Klänge und Formen der Show im Leerlauf vorbereiten, damit beim Zünden nichts stockt
function warm() { const L = [...new Map(cues.map((c) => { const q = Math.max(0.5, Math.round((c.scale || 1) * 4) / 4); return [c.id + q, [get(c.id), q]]; })).values()].filter(([r]) => r?.stages); const step = () => { const n = L.shift(); if (!n) return; const [r, q] = n, Z = zerlege(r); if (Z) { for (const k of [Z.traeger, ...Z.gruppen.flatMap((g) => g.teile.map((p) => p.r))]) if (k) L.push([k, q]); setTimeout(step, 12); return; } show(r); if (snd.ctx) r.stages.forEach((s, i) => snd.prepare(q === 1 ? s : { ...s, size: s.size * q }, r.id + i)); setTimeout(step, 12); }; step(); }
const playBtn = () => { schreibe($('#bPlay'), player.on ? 'Pause' : 'Abspielen'); };
const toggle = () => { if (!player.buffer) return $('#dlg').showModal(); passage = null; if (player.on) { player.pause(); stillReden(); schmutzig(); } else { snd.start(); gesagt.clear(); { const B = werk?.offen && werk.bereich; if (B && (player.t < B[0] - 0.01 || player.t >= B[1] - 0.05)) player.seek(B[0]); else if (player.pos >= player.dur - 0.05) player.seek(0); } rearm(); player.play(); if (studio?.offen) aufbauen(player.t, true); } playBtn(); };
player.onend = () => { stillReden(); gesagt.clear(); fired = new Set(); if (passage?.schleife) { player.seek(passage.von); player.play(); aufbauen(passage.von, true); return; } passage = null; playBtn(); schmutzig(); if (liste) naechstes(1); };
const post = async (url, d) => { let r, j; try { r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }); j = await r.json(); } catch { throw Error('Der lokale Server antwortet nicht.'); } if (!r.ok) throw Error(j.error); return j; };
// ---------------------------------------------------------------- Show ohne Musik
function leereShow(sek) {
  if (!snd.ctx) return; const P = ladend, weiter = !P && analysis?.leer; if (!P && !weiter && projekte && !projekte.wechsel()) return; quelle = null; const C = weiter ? cues : null, K = weiter ? clips : null, W = weiter ? worte : null, pos = weiter ? player.t : 0; job++; say(''); liste = null; zeigeListe(); store('leer', { sek }); passage = null; player.load(snd.ctx.createBuffer(1, Math.ceil(sek * 48000), 48000)); analysis = leereAnalyse(sek); trackKey = 'leer'; schreibe($('#title'), 'Show ohne Musik'); for (const id of ['#bPlay']) $(id).disabled = false; $('#bAuto').disabled = true;
  own = true; tl.setAnalysis(analysis); setCues((P?.cues || C || store('eigen.leer') || []).filter((c) => Number.isFinite(c?.t) && c.t <= sek)); setClips(P?.clips || K || store('kamera.leer')); setWorte(P?.worte || W || store('worte.leer')); player.seek(Math.min(pos, sek)); fired = new Set(); if (studio?.offen) { tl.setModus(studio.modus, { kamera: clips, sprecher: worte }[studio.modus]); studio.sel = null; studio.werte(); } playBtn(); schmutzig();
}
/** Alles, was die aktuelle Show ausmacht, als einfache Daten; null, solange nichts geladen ist */
function projektStand() {
  if (!analysis || !player.buffer) return null; const ids = [...new Set(cues.map((c) => c.id))], grund = new Map(DEFAULTS.map((d) => [d.id, JSON.stringify(d)])), szene = Object.fromEntries(SZENE.map((k) => [k, opt[k]]));
  return { musik: analysis.leer ? { sek: Math.round(player.dur * 100) / 100 } : { titel: quelle?.titel || '' }, cues: cues.map(({ t, id, x, z, h, scale, angle, dur, colors, rise, syn, genau }) => ({ t, id, x, z, h, scale, angle, dur, colors, rise, syn, genau })), clips, worte, raketen: ids.map((id) => rockets.get(id)).filter((r) => r && grund.get(r.id) !== JSON.stringify(r)), bilder: ids.map((id) => BILDER.get(id)).filter(Boolean), szene };
}
async function projektLaden(d) {
  if (player.on) player.pause(); stillReden(); liste = null; zeigeListe(); for (const b of d.bilder) if (!BILDER.has(b.id)) BILDER.set(b.id, b); const { neu, tausch } = vereine(rockets, d.raketen, newId);
  let voll = false; for (const r of neu) { if (rockets.size >= 60) { voll = true; break; } rockets.set(r.id, r); } if (neu.length) { layout(); sichere(); } if (voll) toast(T('Es passen höchstens 60 Raketen auf den Ponton')); d = { ...d, cues: d.cues.map((c) => (tausch.has(c.id) ? { ...c, id: tausch.get(c.id) } : c)).filter((c) => get(c.id)) };
  let data = null; if (!d.musik.sek) { const r = d.musik.datei && await fetch(d.musik.datei); if (!r || !r.ok) throw Error('Die Musik zu diesem Projekt fehlt.'); data = await r.arrayBuffer(); }
  ladend = d; try { if (data) await loadTrack(data, d.musik.titel); else { analysis = null; await snd.start(); leereShow(d.musik.sek); } } finally { ladend = null; } verlauf.length = wieder.length = 0; for (const [k, v] of Object.entries(d.szene)) if (opt[k] !== v) stelle(k, v); player.seek(0); rearm(); werk?.neueShow(); schmutzig();
}
// ---------------------------------------------------------------- Sprecher und Ansagen
const STIMMEN = new Map(), gesagt = new Set(); let redet = [];
/** Aufnahme laden und auf gleiche Lautheit bringen */
function stimme(datei) { if (!STIMMEN.has(datei)) STIMMEN.set(datei, (async () => { const r = await fetch(datei); if (!r.ok) throw Error('Diese Audiodatei gibt es nicht.'); const b = await snd.ctx.decodeAudioData(await r.arrayBuffer()), x = b.getChannelData(0); let e = 0, n = 0, p = 1e-6; for (const v of x) { const a = Math.abs(v); p = Math.max(p, a); if (a > 0.01) { e += v * v; n++; } } const q = { b, laut: n ? Math.min(0.17 / Math.sqrt(e / n), 1.6 / p, 8) : 1 }; STIMMEN.get(datei).fertig = q; return q; })()); return STIMMEN.get(datei); }
/** Klang der Lautsprechertürme am Ufer: schmales Horn, leicht übersteuert, dazu der Rückwurf vom anderen Ufer */
function turm(c, aus) {
  const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), mi = c.createBiquadFilter(), sh = c.createWaveShaper(), g = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 340; lp.type = 'lowpass'; lp.frequency.value = 3900; mi.type = 'peaking'; mi.frequency.value = 1700; mi.gain.value = 5; sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.2) / Math.tanh(2.2)); hp.connect(lp).connect(mi).connect(sh).connect(g); g.gain.value = 0.8; g.connect(aus); const L = [];
  for (const [d, k, f] of [[0.17, 0.34, 2600], [0.39, 0.2, 1700], [0.83, 0.1, 1100]]) { const z = c.createDelay(1), a = c.createGain(), w = c.createBiquadFilter(); z.delayTime.value = d; a.gain.value = k; w.type = 'lowpass'; w.frequency.value = f; sh.connect(z).connect(w).connect(a).connect(aus); L.push(a); } return { ein: hp, weg: () => { g.disconnect(); for (const a of L) a.disconnect(); } };
}
function leiser(s, t, dauer) { for (const [p, k] of [[s.sfx.gain, 0.5], [s.music.gain, 0.34]]) { p.setTargetAtTime(k, t, 0.07); p.setTargetAtTime(1, t + dauer, 0.3); } }
function spreche(s, w, q, warte = 0, ab = 0) { const c = s.ctx, n = c.createBufferSource(), g = c.createGain(), t = c.currentTime + warte; n.buffer = q.b; g.gain.value = q.laut; n.connect(g); if (w.ansage) g.connect(turm(c, s.outNode).ein); else g.connect(s.outNode); n.start(t, ab); leiser(s, t, q.b.duration - ab); return n; }
function reden() { if (!player.on || player.hand != null) return; const m = player.t; for (const w of worte) { if (!w.datei || gesagt.has(w) || m < w.t || m > w.t + 0.4) continue; const q = STIMMEN.get(w.datei)?.fertig; if (q) { gesagt.add(w); redet.push(spreche(snd, w, q)); } } }
function stillReden() { for (const n of redet) { try { n.stop(); } catch { /* schon fertig */ } } redet = []; if (snd.ctx) for (const p of [snd.sfx.gain, snd.music.gain]) { p.cancelScheduledValues(snd.ctx.currentTime); p.setTargetAtTime(1, snd.ctx.currentTime, 0.1); } }
/** Push-to-Talk: solange gedrückt, kommt die Stimme aus den Lautsprechern; auf Wunsch landet sie auf der Sprecherspur */
const mikro = {
  an: false, spricht: false,
  async start() { try { await snd.start(); this.strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); this.an = true; for (const s of this.strom.getTracks()) s.onended = () => { this.an = false; }; } catch { toast(T('Kein Zugriff auf das Mikrofon. Erlaube es im Browser.')); } },
  druecke() {
    if (!this.an || this.spricht) return; this.spricht = true; studio.mikKnopf?.classList.add('an'); const c = snd.ctx, q = c.createMediaStreamSource(this.strom), tu = turm(c, snd.outNode), g = c.createGain(); g.gain.value = 2.2; q.connect(g).connect(tu.ein); for (const [p, k] of [[snd.sfx.gain, 0.5], [snd.music.gain, 0.34]]) { p.cancelScheduledValues(c.currentTime); p.setTargetAtTime(k, c.currentTime, 0.07); } this.ende = () => { q.disconnect(); g.disconnect(); setTimeout(tu.weg, 1500); for (const p of [snd.sfx.gain, snd.music.gain]) p.setTargetAtTime(1, c.currentTime, 0.3); };
    if (opt.ansageMit && player.buffer) { const art = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((a) => MediaRecorder.isTypeSupported(a)), r = new MediaRecorder(this.strom, { mimeType: art, audioBitsPerSecond: 128000 }), C = [], ab = player.t, key = trackKey; r.ondataavailable = (e) => C.push(e.data); r.onstop = async () => { try { const b = new Blob(C, { type: art.split(';')[0] }), a = await fetch('/api/aufnahme', { method: 'POST', headers: { 'content-type': b.type }, body: b }), j = await a.json(); if (!a.ok) throw Error(j.error); const s = await stimme(j.file); if (s.b.duration < 0.35 || trackKey !== key) return; merke(); const w = { t: ab, text: '', ansage: true, datei: j.file, dauer: Math.round(s.b.duration * 100) / 100 }; setWorte([...worte, w]); const neu = worte.find((x) => x.datei === j.file && x.t === Math.round(ab * 1000) / 1000); if (neu) gesagt.add(neu); toast(T('Ansage gespeichert')); if (studio.offen) studio.werte(); } catch (e) { toast(TM(e.message)); } }; r.start(); this.rek = r; }
  },
  lasse() { if (!this.spricht) return; this.spricht = false; studio.mikKnopf?.classList.remove('an'); this.ende(); if (this.rek?.state === 'recording') this.rek.stop(); this.rek = null; },
};
// ---------------------------------------------------------------- Playlist
const zeigeListe = () => { $('#plist').hidden = !liste; if (liste) { $('#plText').textContent = `${liste.i + 1} / ${liste.L.length}`; $('#plText').title = liste.titel; } };
async function ladeListe(url) { if (!url) return; const b = $('#dListe'); b.disabled = $('#dYt').disabled = true; schreibe($('#dMsg'), 'Playlist wird gelesen …'); try { const d = await post('/api/playlist', { url }); let v = ''; try { v = new URL(url).searchParams.get('v') || ''; } catch { /* kein Startstück */ } liste = { titel: d.titel, L: d.stuecke, i: Math.max(0, d.stuecke.findIndex((s) => s.id === v)) }; zeigeListe(); await spieleStueck(0); } catch (e) { liste = null; zeigeListe(); fail(e); } b.disabled = $('#dYt').disabled = false; }
const holeStueck = (s) => post('/api/youtube', { url: 'https://youtu.be/' + s.id, liste: true });
/** Stück i laden und abspielen; was sich nicht laden lässt, wird übersprungen. Nach dem letzten geht es von vorn los */
async function spieleStueck(fehler) {
  const l = liste; if (!l) return; const s = l.L[l.i], nr = (l.nr = (l.nr || 0) + 1); zeigeListe(); if (player.on) player.pause(); playBtn(); schreibe($('#title'), s.titel); $('#meta').textContent = T('Ton wird von YouTube geholt …');
  try { const j = await holeStueck(s); if (liste !== l || l.nr !== nr) return; await loadTrack(await (await fetch(j.file)).arrayBuffer(), j.title); if (liste !== l || l.nr !== nr) return; rearm(); player.play(); playBtn(); if (l.L.length > 1) holeStueck(l.L[(l.i + 1) % l.L.length]).catch(() => {}); }
  catch (e) { if (liste !== l || l.nr !== nr) return; if (fehler + 1 >= Math.min(8, l.L.length)) { liste = null; zeigeListe(); $('#dlg').close(); return toast(TM(e.message)); } l.i = (l.i + 1) % l.L.length; await spieleStueck(fehler + 1); }
}
function naechstes(d) { if (!liste) return; liste.i = (liste.i + d + liste.L.length) % liste.L.length; spieleStueck(0); }
function mische() { if (!liste) return; const a = liste.L[liste.i], R = liste.L.filter((s) => s !== a); for (let i = R.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [R[i], R[j]] = [R[j], R[i]]; } liste.L = [a, ...R]; liste.i = 0; zeigeListe(); toast(T('Playlist gemischt')); }
// ---------------------------------------------------------------- Studio: Anbindung und Rückgängig
const verlauf = [], wieder = [], jetzige = () => ({ key: trackKey, cues, clips, worte });
function merke() { wieder.length = 0; verlauf.push(jetzige()); if (verlauf.length > 60) verlauf.shift(); }
function vorwaerts() { zurueck(wieder, verlauf); }
function zurueck(von = verlauf, nach = wieder) { const v = von.pop(); if (!v || v.key !== trackKey) return; nach.push(jetzige()); own = true; studio.sel = null; setCues(v.cues); setClips(v.clips); setWorte(v.worte); tl.setBloecke({ kamera: clips, sprecher: worte }[studio.modus] || []); rearm(); if (werk?.offen) werk.setze([]); else if (studio.offen) studio.werte(); }
const pCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 20000), vorn = new THREE.Vector3(), BAHN = new WeakMap(), LISTE = { raketen: () => cues, kamera: () => clips, sprecher: () => worte };
const studioApi = {
  opt, stelle, T: () => player.t, dauer: () => player.dur, musik: () => !!analysis && !analysis.leer, analyse: () => analysis, cues: () => cues, clips: () => clips, worte: () => worte, rakete: get, get tl() { return tl; }, get ziel() { return werk?.offen ? werk : tl; }, mikro, post, schmutzig, aspekt: () => cam.aspect, zeit: (t) => `${Math.floor(t / 60)}:${zahl(t % 60, 1).padStart(4, '0')}`,
  steig: (c) => steigzeit(get(c.id), c), blende: () => blende(kclip, player.t), leer: leereShow,
  bahn(c) { let b = BAHN.get(c); if (!b) { const r = get(c.id), o = optionen(c); b = mitSaat(c, () => { const to = ziel(r, c, o), from = new THREE.Vector3(clamp(r.mini && o.angle ? o.x : to.x + (Math.random() - 0.5) * (r.mini ? 7 : 16) - to.x * 0.06, -92, 92), 1.8, to.z + (Math.random() - 0.5) * 10); return echt.bahn(from, to, Math.max(...r.stages.map((s) => s.size)) * (o.scale || 1), c.t); }); BAHN.set(c, b); } return b; },
  sicht(a) { pCam.position.copy(cam.position); pCam.quaternion.copy(cam.quaternion); pCam.fov = cam.fov; pCam.aspect = a; pCam.updateProjectionMatrix(); pCam.updateMatrixWorld(); cam.getWorldDirection(vorn); return { cam: pCam, vor: vorn }; },
  modus(m) { if (werk) werk.frisch = true; tl.setModus(m, m === 'raketen' ? [] : LISTE[m]()); layout(); werk?.zeigeRaum(); requestAnimationFrame(studioPlatz); }, zu() { passage = null; probeBis = -1; if (player.on) aufbauen(player.t, true); else fx.clear(); kclip = null; $('#blende').style.opacity = 0; $('#blende').dataset.v = 0; setMode(freiMode, true); }, tlWahl: (c) => { tl.sel = c; },
  setze(m, L) { merke(); if (m === 'raketen') { own = true; setCues(L); rearm(); } else if (m === 'kamera') setClips(L); else setWorte(L); if (studio.modus === m && m !== 'raketen') tl.setBloecke(LISTE[m]()); },
  fuege(m, o) { const L = LISTE[m]; this.setze(m, [...L(), o].sort((a, b) => a.t - b.t)); const neu = L().find((x) => x === o) || L().findLast((x) => x.t === Math.round(o.t * 1000) / 1000) || null; tl.sel = neu; if (werk?.offen) { werk.ordne(); werk.setze(neu ? [neu] : []); } else studio.waehle(neu); },
  entferne(m, o) { this.setze(m, LISTE[m]().filter((x) => x !== o)); tl.sel = null; studio.waehle(null); },
  /** Während ein Regler bewegt wird, nur anzeigen; gespeichert und gemerkt wird beim Loslassen */
  ersetze(m, alt, o, fertig) { const L = LISTE[m]().map((x) => (x === alt ? o : x)); if (!this.vorher) this.vorher = { key: trackKey, cues, clips, worte }; if (m === 'raketen') { own = fertig; cues = L; tl.setCues(L); if (fertig) { own = true; setCues(L); } rearm(); } else { if (m === 'kamera') { clips = L; if (fertig) store('kamera.' + trackKey, clips); } else { worte = L; if (fertig) store('worte.' + trackKey, worteNormal(worte)); } tl.setBloecke(L); } tl.sel = o; if (fertig) { wieder.length = 0; verlauf.push(this.vorher); this.vorher = null; } werk?.getauscht(alt, o); schmutzig(); },
  /** Mehrere Stücke auf einmal tauschen, löschen (neu = null) oder einfügen (alt = null); zählt als ein Schritt */
  viele(E) { merke(); for (const m of new Set(E.map((e) => e.m))) { const X = new Map(E.filter((e) => e.m === m && e.alt).map((e) => [e.alt, e.neu])), L = [...LISTE[m]().map((o) => (X.has(o) ? X.get(o) : o)).filter(Boolean), ...E.filter((e) => e.m === m && !e.alt).map((e) => e.neu)].sort((a, b) => a.t - b.t); if (m === 'raketen') { own = true; setCues(L); rearm(); } else if (m === 'kamera') { clips = L; store('kamera.' + trackKey, L); } else { worte = L; store('worte.' + trackKey, L); } if (studio.modus === m && m !== 'raketen') tl.setBloecke(L); } if (player.on && voll3d()) rearm(); schmutzig(); },
  nachholen() { if (player.on) aufbauen(player.t, true); }, get werk() { return werk; }, get studio() { return studio; }, spielt: () => player.on, einrasten: () => snap, layout, zurueck: () => zurueck(), vor: vorwaerts, modusName: () => mode, ansicht: (m) => setMode(m), neuesFenster() { resize(); schmutzig(); }, spiele(von, bis) { this.passage(bis - von, null, von); },
  passage(sek, sel, ab) { if (!player.buffer) return; const t = ab != null ? ab : sel && studio.modus !== 'sprecher' ? Math.max(0, sel.t - (studio.modus === 'raketen' ? 2.2 : 1)) : player.t, von = Math.min(t, Math.max(0, player.dur - 1)); if (player.on) player.pause(); passage = { von, bis: Math.min(player.dur - 0.05, von + sek), zurueck: player.t, schleife: localStorage.getItem('fw.studio.schleife') === '1' }; snd.start(); gesagt.clear(); stillReden(); player.seek(von); player.play(); aufbauen(von, true); playBtn(); },
  schleife: (v) => { if (passage) passage.schleife = v; }, spurAn: () => spurAn, spurSchalten(v) { spurAn = v; kclip = null; if (!v) { $('#blende').style.opacity = 0; $('#blende').dataset.v = 0; setMode(freiMode, true); } schmutzig(); },
  flugMerken(c) { const K = kameraBei(clips, c.t, player.dur); flugplan = { wp: c.wp, blick: c.blick, tempo: c.tempo, dauer: Math.max(8, K.ende - c.t) }; store('flug', flugplan); toast(T('Die Drohnenansicht fliegt jetzt diesen Plan')); },
  hoere(w) { stimme(w.datei).then((q) => { snd.start(); stillReden(); redet.push(spreche(snd, w, q)); }).catch((e) => toast(TM(e.message))); }, async dauerVon(d) { return Math.round((await stimme(d)).b.duration * 100) / 100; },
};
// ---------------------------------------------------------------- Videoexport
async function starteExport({ kurz, form, fps: bps, von, bis, rek }, zumSpeichern = true) {
  if (ausgabe) return; const [w, h] = masse(kurz, form), dauer = bis - von, name = ($('#title').textContent.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'feuerwerk') + `-${kurz}p.mp4`, box = $('#xlauf'), text = box.querySelector('p'), balken = box.querySelector('progress'), bild = box.querySelector('canvas'), ab = new AbortController(); let datei = null;
  if (zumSpeichern && window.showSaveFilePicker) { try { datei = await showSaveFilePicker({ suggestedName: name, types: [{ description: 'MP4', accept: { 'video/mp4': ['.mp4'] } }] }); } catch (e) { if (e.name === 'AbortError') return; } }
  if (player.on) player.pause(); stillReden(); passage = null; playBtn(); await snd.start(); const live = snd, posAlt = player.t, st = { ...stufe }, rand = Math.random, film = mode, sperre = await navigator.wakeLock?.request('screen').catch(() => null); box.hidden = false; $('#xAb').onclick = () => ab.abort(); bild.width = w; bild.height = h; const g = bild.getContext('2d', { alpha: false, willReadFrequently: false }), off = new OfflineAudioContext(2, Math.ceil(dauer * 48000), 48000); let jetzt = 0, blob, fehler = null; const basis = performance.now() / 1000;
  try {
    for (const q of worte) if (q.datei) await stimme(q.datei).catch(() => {});
    const ton = await live.klon(off, () => jetzt); ausgabe = { w, h }; snd = ton; virt = basis; last = basis - 1 / bps; player.hand = von; R3.setPixelRatio(1); R3.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); echt.groesse(w, h); uRes.value.set(w, h); echt.kern.fein = 1; echt.kern.reserve = 3; echt.ans.wasser(24); echt.ans.schatten = 4; echt.ans.bank = 0; kclip = null; stadt = opt.dunkel ? 0 : 1; filmer.neu(); Math.random = wuerfel(4711); beben.neu(); setMode(freiMode, true); echt.still = true; aufbauen(von, true); let erst = true;
    { const q = off.createBufferSource(), k = off.createGain(); q.buffer = player.buffer; k.gain.value = player.gain * 1.25; q.connect(k).connect(ton.music); q.start(0, von); }
    for (const q of worte) { const s = STIMMEN.get(q.datei)?.fertig; if (s && q.t + s.b.duration > von && q.t < bis) spreche(ton, q, s, Math.max(0, q.t - von), Math.max(0, von - q.t)); }
    blob = await exportiere({ w, h, fps: bps, dauer, datei, signal: ab.signal, fortschritt: ({ teil, anteil, rest }) => { balken.value = anteil; text.textContent = teil === 'ton' ? T('Ton wird gemischt …') : `${zahl(Math.floor(anteil * 100))} %` + (rest != null ? ' · ' + T('noch etwa {m} min', { m: rest < 60 ? '<1' : zahl(Math.ceil(rest / 60)) }) : ''); },
      szene: { bild(i, s) { jetzt = s; virt = basis + s; player.hand = von + s; frame(); if (erst) { erst = false; echt.still = false; } g.globalAlpha = 1; g.drawImage(canvas, 0, 0, w, h); const d = blende(kclip, player.hand); if (d > 0) { g.globalAlpha = d; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; } if (rek && filmt()) recBild(g, w, h, s); return bild; }, ton: () => off.startRendering() } });
  } catch (e) { fehler = e; } finally { Math.random = rand; snd = live; virt = null; last = now(); player.hand = null; ausgabe = null; echt.still = false; fx.clear(); flights.length = sounds.length = motive.length = 0; echt.ans.bank = 0; kclip = null; stufe = { ...st, hoehe: -1 }; guete(); resize(); setMode(freiMode, true); player.seek(posAlt); rearm(); schmutzig(); box.hidden = true; $('#blende').dataset.v = ''; sperre?.release().catch(() => {}); }
  if (fehler) { if (fehler.name === 'AbortError') toast(T('Export abgebrochen')); else { console.error(fehler); toast(T('Export fehlgeschlagen: {m}', { m: TM(fehler.message) })); } return null; }
  if (blob && zumSpeichern) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } toast(T('Video ist fertig')); return blob;
}
function recBild(g, w, h, s) { const k = Math.min(w, h) / 1080, x = 58 * k, y = 62 * k; g.font = `600 ${26 * k}px ui-monospace,Menlo,monospace`; g.textBaseline = 'middle'; g.textAlign = 'left'; if (s % 1.6 < 0.96) { g.fillStyle = '#e0312b'; g.beginPath(); g.arc(x, y, 9 * k, 0, 7); g.fill(); } g.fillStyle = 'rgba(240,240,232,.78)'; g.fillText(`REC ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`, x + 20 * k, y); }

const fail = (e) => { $('#dMsg').textContent = TM(e?.message?.includes('decode') || e?.name === 'EncodingError' ? 'Diese Datei lässt sich nicht als Audio lesen.' : e?.message || 'Das hat nicht geklappt.'); };
const file = async (f) => { if (!f) return; liste = null; zeigeListe(); if (!$('#dlg').open) $('#dlg').showModal(); try { await loadTrack(await f.arrayBuffer(), f.name.replace(/\.[^.]+$/, '')); } catch (e) { fail(e); } };
function ui() {
  $('#bMusic').onclick = () => $('#dlg').showModal(); $('#dFile').onclick = () => $('#fIn').click(); $('#fIn').onchange = (e) => { file(e.target.files[0]); e.target.value = ''; };
  $('#dDemo').onclick = async () => { try { await loadTrack(await (await fetch(pfad('/sounds/demo.mp3'))).arrayBuffer(), 'Demo-Stück'); } catch (e) { fail(e); } };
  const yt = async () => { const b = $('#dYt'), url = $('#yt').value.trim(); if (!url) return; liste = null; zeigeListe(); b.disabled = true; schreibe($('#dMsg'), 'Ton wird von YouTube geholt …'); try { const r = await fetch('/api/youtube', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }), j = await r.json(); if (!r.ok) throw Error(j.error); await loadTrack(await (await fetch(j.file)).arrayBuffer(), j.title); } catch (e) { fail(e); } b.disabled = false; }; $('#dYt').onclick = () => (/[?&]list=/.test($('#yt').value) && !/[?&]v=|youtu\.be\/[\w-]{11}/.test($('#yt').value) ? ladeListe($('#yt').value.trim()) : yt()); $('#dListe').onclick = () => ladeListe($('#yt').value.trim()); $('#yt').oninput = () => { $('#dListe').hidden = !/[?&]list=/.test($('#yt').value); }; $('#plVor').onclick = () => naechstes(1); $('#plZur').onclick = () => naechstes(-1); $('#plMix').onclick = () => mische(); $('#plAus').onclick = () => { liste = null; zeigeListe(); }; $('#yt').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#dYt').click(); } };
  addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { if (e.defaultPrevented) return; e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !f.type.startsWith('image/')) file(f); });
  $('#keys').addEventListener('wheel', (e) => { if (!e.deltaX) { $('#keys').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  $('#dLeer').onclick = () => { $('#dlg').close(); leereShow(store('leer')?.sek || 60); studio.oeffne('raketen'); }; $('#bExport').onclick = () => { if (!analysis) return toast(T('Lade zuerst ein Stück oder lege eine leere Show an.')); studio.exportFenster(starteExport); };
  $('#bPlay').onclick = toggle; const tog = (id, fn) => { const b = $(id); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); fn(v); }; }; tog('#bRec', (v) => { rec = v; if (v) toast(T('Aufnahme an: Jede Zündung landet auf der Zeitleiste, die Zeit läuft mit der ersten los')); }); tog('#bSnap', (v) => { snap = v; });
  $('#bAuto').onclick = () => { seed++; if (plan) buildAuto(); else direct(true); }; $('#bClear').onclick = () => { const old = cues; own = true; setCues([]); own = false; toast(T('{n} Zündungen entfernt', { n: old.length })); };
  fenster = new Fenster($('#set'), { opt, setze: stelle, status: () => { const c = R3.domElement; return T('Gerade: {w} × {h} Pixel, {t} % Funken, {f} Bilder pro Sekunde', { w: c.width, h: c.height, t: Math.round(stufe.teilchen * 100), f: fps || '–' }); } });
  const auf = (v) => { $('#set').hidden = !v; $('#bSet').setAttribute('aria-expanded', v); if (v) { fenster.baue(); fensterPlatz(); } }; $('#bSet').onclick = () => { const zu = $('#set').hidden || editor.isOpen; if (editor.isOpen) editor.close(); auf(zu); };
  for (const q of ['#lang', '#langS']) $(q)?.addEventListener('change', () => schmutzig());
  // Tasten im Fenster gehören den Reglern, nicht den Raketen
  $('#set').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { auf(false); $('#bSet').focus(); } });
  $('#oLicht').onchange = (e) => { stelle('dunkel', !e.target.checked); e.target.blur(); };
  for (const [id, k] of Object.entries(SCHALTER)) $(id).onchange = (e) => { stelle(k, e.target.checked); e.target.blur(); };
  for (const id of ['#lang', '#langS']) $(id).onchange = (e) => { stelle('lang', e.target.value); e.target.blur(); };
  beiWechsel(() => { for (const id of ['#lang', '#langS']) if ($(id)) $(id).value = sprache(); layout(); fenster.baue(); fensterPlatz(); editor.neuZeichnen(); });
  for (const k of Object.keys(opt)) { WIRKT[k]?.(opt[k]); gleiche(k); }
  $('#oPur').checked = false; $('#oPur').onchange = (e) => { setPur(e.target.checked); e.target.blur(); };
  $('#komodo').onclick = () => fire('komodo'); $('#bEdit').onclick = () => (editor.isOpen ? editor.close() : editor.open());
  addEventListener('keydown', (e) => { if (started && !ausgabe && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!$('dialog[open]')) projekte.sichere().catch(() => {}); return; } if (started && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); return e.shiftKey ? vorwaerts() : zurueck(); } if (started && !ausgabe && !$('dialog[open]') && !e.target.closest?.('#editor') && werk?.taste(e)) return; if (!started || ausgabe || e.repeat || e.metaKey || e.ctrlKey || e.altKey || $('#dlg').open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') return; if (e.key.startsWith('Arrow')) { held.add(e.key); return; }
    if (e.code === 'Space') { e.preventDefault(); return toggle(); } const u = e.code.startsWith('Digit') ? e.code.slice(5) : e.key.toUpperCase(); if (studio?.offen && studio.modus === 'kamera' && /^\d$/.test(u)) { const k = Object.keys(KAMERAS)[u - 1]; if (k) studio.kameraHier(k); return; } if (u === 'K') return fire('komodo', { instant: false }); if (u === 'C') return weiter(); if (e.key === '.' && mikro.an) { e.preventDefault(); return mikro.druecke(); } if (u === 'H') return setPur(!pur); if (u === 'ESCAPE' && pur) return setPur(false); const r = [...rockets.values(), ...PYRO.values()].find((q) => q.key === u); if (r) return fire(r.id, { instant: e.shiftKey }); if (u === 'O') stelle('dunkel', !opt.dunkel); });
  // Escape verlässt das Vollbild, ohne dass die Seite einen Tastendruck bekommt: deshalb hier die Anzeigen zurückholen
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && pur) setPur(false); });
  addEventListener('keyup', (e) => { held.delete(e.key); if (e.key === '.') mikro.lasse(); }); addEventListener('blur', () => { held.clear(); mikro.lasse(); });
}
// Was jede Einstellung bewirkt. „dunkel“, „ruhig“, „wackeln“, „beben“, „stadtHell“, „komo“ und „fps“ werden in jedem Bild direkt gelesen
let fenster = null; const SCHALTER = { '#oFilm': 'film', '#sFlash': 'flash' }, kam = echt.kam.regler, klang = (k) => (v) => { snd.vol[k] = v; snd.setVol(); };
const WIRKT = {
  lang: setzeSprache, film: () => { if (mode === 'zuschauer') setMode('zuschauer'); }, rekAnzeige: (v) => { $('#rec').hidden = !filmt() || !v; }, folgen: (v) => filmer.stehe(!v, now()), fokus: (v) => { filmer.sucht = v; }, wackeln: (v) => { if (v > 0 && opt.ruhig && started) stelle('ruhig', false); },
  seeufer: (v) => { echt.ans.u.uSee.value = v ? 1 : 0; }, wellen: (v) => { echt.ans.u.uWel.value = v; }, wind: (v) => { uK.uWind.value.x = v; }, rauch: (v) => { echt.kern.rauch = echt.ans.rauch = v; }, groesse: (v) => { echt.groesseK = v; },
  monitor3d: (v) => { if (v && werk?.offen && player.on) aufbauen(player.t, true); werk?.offen && werk.monitor(); },
  live3d: (v) => { if (v && studio?.offen && player.on) aufbauen(player.t, true); if (studio?.offen) studio.baue(); },
  hell: (v) => { kam.hell = v ** 1.6; }, glanz: (v) => { kam.glanz = v > 1 ? v ** 2 : v; }, satt: (v) => { kam.satt = v; }, koernung: (v) => { kam.korn = v; },
  qualitaet: () => { auto.leeren(); guete(); }, aufloesung: () => guete(), teilchen: () => guete(), fps: () => auto.leeren(), fpsAnzeige: (v) => { $('#fps').hidden = !v; $('#fps').textContent = ''; },
  sfx: klang('sfx'), music: klang('music'), bass: klang('bass'), umgebung: (v) => { if (snd.umg.an !== v) snd.umg.schalte(v); }, umgLaut: (v) => { snd.umg.vol = v; },
};
function gleiche(k) { for (const [id, q] of Object.entries(SCHALTER)) if (q === k && $(id)) $(id).checked = opt[k]; if (k === 'dunkel') $('#oLicht').checked = !opt.dunkel; if (k === 'seeufer') { schreibe($('#ortName'), ORTE.find(([v]) => v === !!opt.seeufer)[1]); document.querySelectorAll('#ortListe button').forEach((b) => b.setAttribute('aria-current', b.dataset.v === String(!!opt.seeufer))); } fenster?.zeigeWert(k); }
function stelle(k, v) { opt[k] = v; store('opt', opt); WIRKT[k]?.(v); gleiche(k); schmutzig(); }
/** Das Fenster sitzt unter der Leiste, auch wenn sie in zwei Zeilen umbricht, und endet über dem Pult */
function fensterPlatz() { const s = $('#set'); if (s.hidden) return; const o = $('.tr').getBoundingClientRect().bottom + 8; s.style.top = o + 'px'; s.style.maxHeight = Math.max(180, innerHeight - o - 12) + 'px'; }
function studioPlatz() { const s = $('#studio'); if (!s.hidden) s.style.maxHeight = Math.max(200, $('#desk').getBoundingClientRect().top - s.getBoundingClientRect().top - 10) + 'px'; }
// „Vollbild“: echtes Vollbild ohne jede Anzeige; Escape oder H beendet beides. Der Schalter erscheint nur, wenn die Maus in seiner Ecke ist
let pur = false; const setPur = (v) => { pur = v; $('#oPur').checked = v; document.body.classList.toggle('pur', v); $('#toast').classList.remove('on'); if (v) { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); toast(T('Zurück mit Escape')); $('#toast').classList.add('tipp'); } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
// Beim Zuschauen blendet sich die Bedienung aus; jede Bewegung holt sie zurück
let idle = 0; const wake = () => { idle = performance.now(); document.body.classList.remove('still'); }; for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, wake, { capture: true, passive: true });
setInterval(() => { if (started && !werk?.offen && (pur || player.on && !editor?.isOpen) && !$('#dlg').open && performance.now() - idle > 4500) document.body.classList.add('still'); else if (!player.on && !pur) document.body.classList.remove('still'); }, 400);
const persist = () => store('rockets', [...rockets.values()].filter((r) => r.custom || JSON.stringify(r) !== JSON.stringify(DEFAULTS.find((d) => d.id === r.id)))), sichere = () => { persist(); const L = store('rockets') || []; post('/api/raketen', { raketen: L }).catch(() => toast(T('Die Raketen liegen nur im Browser, der lokale Server antwortet nicht.'))); };
/** Eigene Raketen kommen aus der Datei auf dem Computer; fehlt sie noch, gilt der Browserspeicher und wird übernommen */
async function holeRaketen() { let L = null; try { L = await (await fetch('/api/raketen', { signal: AbortSignal.timeout(4000) })).json(); } catch { return; } if (!Array.isArray(L)) return; if (L.length) { rockets = [...DEFAULTS, ...L.map(normalizeRocket)].reduce((m, r) => m.set(r.id, r), new Map()); persist(); } else if (store('rockets')?.length) sichere(); }
const drop = (id) => { for (const k of [...shows.keys()]) if (k === id || k.startsWith(id + '~')) { const s = shows.get(k); shows.delete(k); setTimeout(() => disposeShow(s), 20000); } };
/** Spendenseite, leer: die Knöpfe bleiben unsichtbar */
const SPENDE = ''; if (SPENDE) for (const a of document.querySelectorAll('[data-spende]')) { a.href = SPENDE; a.hidden = false; }
let prevShow = null, probeNr = 0, gewollt = false; if (WEB) $('#nurPC').hidden = !matchMedia('(pointer: coarse), (max-width: 900px)').matches; const go = $('#go'); go.disabled = false; go.onclick = () => { gewollt = true; go.classList.add('wartet'); go.setAttribute('aria-busy', 'true'); snd.start().catch(() => {}); };
{ const v = $('#startFilm'); if (matchMedia('(prefers-reduced-motion: reduce)').matches) v.removeAttribute('autoplay'), v.pause(); else v.play().catch(() => {}); }
(async () => {
  await holeRaketen(); A = await loadAssets(); fx = echt; trails = new Schweife(echt); gnd = new Boden(echt); resize();
  tl = new Timeline($('#tl'), { onKlick: () => studio.klick(), onWahl: (c) => studio.waehle(c), blockBild: (b) => (b.art ? { name: T(KAMERAS[b.art].name), farbe: KAMERAS[b.art].farbe } : { name: b.ansage ? '● ' + T('Ansage') : b.text || '…', farbe: b.ansage ? '#ff8a76' : b.datei ? '#4fd8a0' : '#c4cad5' }), onBloecke: (m, L) => { merke(); if (m === 'kamera') setClips(L); else setWorte(L); tl.setBloecke(m === 'kamera' ? clips : worte); },
    getTime: () => player.t, isPlaying: () => player.on, seek: (t) => { passage = null; player.seek(t); gesagt.clear(); stillReden(); if (studio.offen && player.on) aufbauen(t, true); else rearm(); schmutzig(); playBtn(); }, getRocket: (id) => (PYRO.has(id) ? { name: T(PYRO.get(id).name), key: PYRO.get(id).key || PYRO.get(id).name[0], color: (PYRO.get(id).colors || PYRO.get(id).stages[0].colors)[0], small: true } : id === 'komodo' ? { name: KOMODO.name, key: 'K', color: '#ff4a2e' } : rockets.has(id) ? { name: T(rockets.get(id).name), key: rockets.get(id).key, color: rockets.get(id).stages[0].colors[0] } : get(id) ? { name: get(id).name, key: '✎', color: '#ffd27a' } : null), onChange: (c) => { merke(); own = true; setCues(c, true); rearm(); } });
  studio = new Studio(studioApi); werk = new Werkbank(studioApi); hilfeStarten(); $('#tlGross').onclick = () => { beende(); werk.oeffne(); if (!warSchon('editor')) fuehre('editor'); }; $('#bTour').onclick = () => fuehre(werk.offen ? 'editor' : 'start'); projekte = new Projekte({ stand: projektStand, quelle: () => quelle, lade: projektLaden, leer: async () => { await projektLaden({ musik: { sek: 60 }, cues: [], clips: [], worte: [], raketen: [], bilder: [], szene: {} }); }, belegt: () => !!ausgabe || !!ladend, post, toast });
  editor = new Editor($('#editor'), { getRockets: () => [...rockets.values()], save: (r) => { const n = normalizeRocket({ ...r, custom: !DEFAULTS.some((d) => d.id === r.id) }); if (!rockets.has(n.id) && rockets.size >= 60) { toast(T('Es passen höchstens 60 Raketen auf den Ponton')); return; } if (n.key) for (const [i, q] of rockets) if (i !== n.id && q.key === n.key) rockets.set(i, { ...q, key: '' }); rockets.set(n.id, n); drop(n.id); show(n); layout(); sichere(); toast(T(n.key ? '„{name}“ steht auf dem Ponton, Taste {k}' : '„{name}“ steht auf dem Ponton', { name: T(n.name), k: n.key })); }, remove: (id) => { const d = DEFAULTS.find((q) => q.id === id); if (d) rockets.set(id, d); else rockets.delete(id); drop(id); layout(); sichere(); }, entwurf: (d) => store('entwurf', d),
    preview: (r) => { if (studio?.offen && !laeuft()) probeBis = now() + 9; if (zerlege(r)) { snd.start(); fx.clear(); sounds.length = flights.length = 0; snd.silence(); const auf = r.stages.some((s) => s.aufbau === 'raketen'), id = 'probe' + ++probeNr, q = { ...r, id }; drop('probe' + (probeNr - 1)); launch(q, now() + (auf ? 1.7 : 0.15), -34, !auf, new THREE.Vector3(-34, r.height, -178)); return; } snd.start(); fx.clear(); const s = buildShow(r); if (prevShow) { const o = prevShow; setTimeout(() => disposeShow(o), 500); } prevShow = s; const t = now() + 0.08, p = new THREE.Vector3(-34, r.height, -178); fx.explode(s, p, t); snd.silence(); sounds.length = 0; if (snd.ctx) s.forEach((q, i) => sounds.push({ t: t + q.at, p, f: (w, g) => snd.boom(q.s, r.id + i, w, g, { subs: subLag(q, p) }) }));  }, onOpen: () => document.body.classList.add('ed'), onClose: () => document.body.classList.remove('ed') });
  setMode('zuschauer'); ui(); [...rockets.values(), KOMODO, ...MINIS].forEach(show); setTimeout(function nextBomb(i = 0) { if (i < BOMBEN.length) { show(BOMBEN[i]); setTimeout(nextBomb, 30, i + 1); } }, 50); echt.vorwaermen(now()); requestAnimationFrame(loop);
  window.__fw = { projekte, rockets: () => rockets, werk, studio, studioApi, standbild, aufbauen, starteExport, get clips() { return clips; }, get worte() { return worte; }, get liste() { return liste; }, get mode() { return mode; }, get kclip() { return kclip; }, tl, opt, stelle, auto, get stufe() { return stufe; }, filmer, fire, frame, set virt(v) { virt = v; last = Math.min(last, v); }, get virt() { return virt; }, komo, setMode, me, orb, cam, R3, fx, gnd, player, launch, burn, get, get analysis() { return analysis; }, get cues() { return cues; }, scene, echt, snd, run(sec, step = 1 / 30) { virt ??= now(); for (let i = 0; i < sec / step; i++) { virt += step; frame(); } return virt; } };
  const los = async () => { go.classList.add('wartet'); go.setAttribute('aria-busy', 'true'); try { await snd.start(); for (const r of [...rockets.values(), KOMODO]) r.stages.forEach((q, i) => snd.prepare(q, r.id + i)); } catch (e) { toast(T('Ton konnte nicht geladen werden: {m}', { m: e.message })); } $('#start').remove(); $('#hud').hidden = false; started = true; last = startZeit = now(); if (!warSchon('start')) fuehre('start'); }; go.onclick = los; go.dataset.bereit = '1'; if (gewollt) los(); else go.focus();
})().catch((e) => { console.error(e); go.classList.remove('wartet'); go.disabled = true; schreibe(go, 'Start fehlgeschlagen: {m}', { m: e.message }); });
