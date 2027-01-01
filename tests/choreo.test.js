import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { analyze } from '../src/beats.js'; import { DEFAULTS, normalizeRocket } from '../src/rockets.js'; import { GROUND, MINIS, BOMBEN } from '../src/pyro.js';
import { AKT, choreograph, planShow, planInput, normalizePlan, profile, FIGUREN, LIMITS, KOMODO_LIFE } from '../src/choreo.js';
const SR = 22050, wav = () => { const b = readFileSync(new URL('../public/sounds/demo.wav', import.meta.url)), n = (b.length - 44) / 8 | 0, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = (b.readInt16LE(44 + i * 8) + b.readInt16LE(48 + i * 8)) / 65536; return x; };
const A = analyze(wav(), SR), opts = { rockets: DEFAULTS, seed: 1 }, S = planShow(A, opts);
const rnd = (s = 7) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2147483648 - 1);
const ton = (sec, f) => Float32Array.from({ length: sec * SR | 0 }, (_, i) => f(i / SR));
const kick = (t, P) => { const u = t % P; return Math.sin(2 * Math.PI * 55 * u) * Math.exp(-u / 0.12); };
const corr = (p) => { const n = p.length, m = (i) => p.reduce((s, q) => s + q[i], 0) / n, a = m(0), b = m(1); let x = 0, y = 0, z = 0; for (const q of p) { x += (q[0] - a) * (q[1] - b); y += (q[0] - a) ** 2; z += (q[1] - b) ** 2; } return x / Math.sqrt(y * z || 1); };
const EFF = new Map([...GROUND, ...MINIS, ...BOMBEN, ...DEFAULTS].map((e) => [e.id, e]));
const art = (id) => (id === 'komodo' ? 'komodo' : GROUND.some((e) => e.id === id) ? 'boden' : MINIS.some((e) => e.id === id) ? 'mini' : 'gross');
const span = (c, eff = EFF) => (c.id === 'komodo' ? KOMODO_LIFE : art(c.id) === 'boden' ? c.dur ?? eff.get(c.id).dur : profile(eff.get(c.id)).life);
/** Alle Vertrags- und Sicherheitsgrenzen */
function pruefe(cues, dur, name = '', eff = EFF, lauf = cues) {
  const inR = (v, a, b, w) => v === undefined || assert.ok(Number.isFinite(v) && v >= a && v <= b, `${name} ${w}=${v}`);
  cues.forEach((c, i) => {
    const k = art(c.id); assert.ok(c.id === 'komodo' || eff.has(c.id), c.id); assert.ok(!i || cues[i - 1].t <= c.t); assert.ok(c.t >= LIMITS.first && c.t + span(c, eff) <= dur + 0.01, `${name} ${c.id} ${c.t}`);
    inR(c.x, k === 'boden' ? -44 : -75, k === 'boden' ? 44 : 75, 'x'); if (k !== 'komodo') inR(c.h, k === 'boden' ? 8 : k === 'mini' ? 45 : 70, k === 'boden' ? 70 : k === 'mini' ? 100 : 190, 'h'); inR(c.scale, 0.5, 1.5, 'scale'); inR(c.angle, -50, 50, 'angle'); inR(c.dur, 0.3, 12, 'dur');
    if (c.colors) assert.ok(c.colors.length === 2 && c.colors.every((x) => /^#[0-9a-f]{6}$/i.test(x)));
    const lebt = (f) => cues.filter((o) => f(art(o.id)) && o.t <= c.t + 1e-6 && o.t + span(o, eff) > c.t + 2e-3).length;
    assert.ok(lebt((a) => a === 'gross' || a === 'komodo') <= LIMITS.bigAlive, `${name} Himmel ${c.t}`); assert.ok(lebt((a) => a === 'boden') <= LIMITS.groundAlive, `${name} Boden ${c.t}`);
    assert.ok(cues.filter((o) => o.t >= c.t && o.t <= c.t + LIMITS.burstWindow - 0.002).length <= (lauf && [...lauf].some((o) => Math.abs(o.t - c.t) <= 0.5) ? LIMITS.burstLauf : LIMITS.burst), `${name} Dichte ${c.t}`);
  });
  const K = cues.filter((c) => c.id === 'komodo'); assert.ok(K.length <= 1);
  if (K[0]) { const t = K[0].t; assert.ok(!cues.some((c) => c.id !== 'komodo' && c.t >= t - LIMITS.komodoDark + 0.01 && c.t < t + LIMITS.komodoRest - 0.01), name + ' Ruhe um Komodo'); }
}
test('Analyse: Abschnitte, Takte und Wiederholung des Demo-Stücks', () => {
  assert.deepEqual(A.sections.map((s) => s.type), ['ruhig', 'strophe', 'aufbau', 'hoehepunkt', 'bruch', 'hoehepunkt', 'ausklang']);
  const h = A.sections.filter((s) => s.type === 'hoehepunkt'); assert.ok(Math.abs(h[0].t - 22.85) < 0.1 && Math.abs(h[1].t - 45.35) < 0.1); assert.equal(h[0].group, h[1].group); assert.equal(h[1].rep, 1);
  assert.equal(A.pitch.length, A.beats.length); assert.equal(A.bright.length, A.beats.length); assert.ok(A.bars.every((b) => b.b.length === 4 && b.loud >= 0 && b.loud <= 1)); for (const k of ['low', 'mid', 'high']) assert.ok(A.onsets[k].length > 50, k);
});
test('Analyse: 4 Minuten unter 3 s', () => { const r = rnd(), x = ton(240, (t) => kick(t, 0.5) * 0.6 + r() * 0.05), t = performance.now(); analyze(x, SR); assert.ok(performance.now() - t < 3000); });
test('Demo-Show hält alle Grenzen', () => { pruefe(S.cues, A.duration, 'demo', EFF, S.lauf); assert.ok(S.cues.length > 150); const letzte = S.cues.at(-1).t; assert.ok(Math.abs(letzte - A.bars[31].t) < 0.01 && S.cues.filter((c) => c.t === letzte).length >= 9, 'gemeinsamer Schlussschlag'); });
test('Zeiten liegen auf Beats, Bruchteilen oder Einsätzen', () => {
  const G = S.raster, on = [...A.onsets.low, ...A.onsets.mid, ...A.onsets.high].map((o) => o.t); let raster = 0;
  for (const c of S.cues) { let i = 0; while (i < G.length - 2 && G[i + 1] <= c.t) i++; const q = (c.t - G[i]) / (G[i + 1] - G[i]) * 4, e = Math.abs(q - Math.round(q)) * (G[i + 1] - G[i]) / 4; if (e < 0.004) raster++; else assert.ok(on.some((t) => Math.abs(t - c.t) < 0.002), String(c.t)); }
  assert.ok(raster / S.cues.length > 0.9);
});
test('Signatur: Lauf symmetrisch von außen nach innen, kleine auf 2 und 3, große danach', () => {
  const plan = { abschnitte: [{ ab: 15, bis: 17, figuren: [{ takt: 15, figur: 'stille' }, { takt: 16, figur: 'signatur' }, { takt: 17, figur: 'stille' }] }], komodo: null }, C = choreograph(A, { ...opts, plan }), b = A.bars[15], in_ = C.filter((c) => c.t > b.t - 0.01 && c.t < b.end - 0.01), f = in_.filter((c) => art(c.id) === 'boden');
  assert.equal(f.length, 8); for (const c of f) assert.ok(f.some((o) => o.x === -c.x && o.t === c.t && o.h === c.h)); const rechts = f.filter((c) => c.x > 0); assert.ok(rechts.every((c, i) => !i || (c.x < rechts[i - 1].x && c.t > rechts[i - 1].t)));
  const m = in_.filter((c) => art(c.id) === 'mini'); for (const q of [1, 2]) assert.equal(m.filter((c) => Math.abs(c.t - b.b[q]) < 0.01).length, 2); assert.ok(C.some((c) => art(c.id) === 'gross' && Math.abs(c.t - b.end) < 0.01));
});
test('Komodo: einmal, auf einem Drop, davor dunkel, abschaltbar', () => { assert.ok(A.drops.some((d) => Math.abs(d.t - S.cues.find((c) => c.id === 'komodo').t) < 0.1)); assert.ok(!choreograph(A, { ...opts, komodo: false }).some((c) => c.id === 'komodo')); });
// ---- Harte Regeln des Bogens, über viele Startwerte und sehr verschiedene Stücke
const laut = (sek, teile, P = 0.5) => { const r = rnd(11); return analyze(ton(sek, (t) => { const g = teile.findLast(([a]) => t >= a)[1], u = t % P; return g * (kick(t, P) * 0.55 + 0.25 * Math.sin(2 * Math.PI * (330 + 110 * ((t / P | 0) % 5)) * t) * Math.exp(-u * 4) + (u % 0.25 < 0.03 ? r() * 0.2 : 0)); }), SR); };
const STUECKE = { demo: A, sofort: laut(100, [[0, 1]]), wellen: laut(170, [[0, 0.12], [20, 0.4], [50, 1], [74, 0.15], [90, 0.5], [106, 1], [150, 0.1]]), leiseaus: laut(120, [[0, 0.2], [24, 0.5], [60, 1], [104, 0.08]]), kurz: laut(24, [[0, 0.3], [8, 0.6], [16, 1]]), schnell: laut(90, [[0, 0.2], [20, 1], [40, 0.3], [55, 1]], 60 / 172) };
const jede = (f) => { for (const [n, a] of Object.entries(STUECKE)) for (let seed = 1; seed <= 12; seed++) f(planShow(a, { ...opts, seed }), a, `${n}/${seed}`); };
const barVon = (a, t) => a.bars.findLastIndex((b) => b.t <= t + 0.004), imTakt = (Z, a, b) => Z.cues.filter((c) => barVon(a, c.t) === b).length, ist = (c, k) => art(c.id) === k;
test('Alle Stücke halten die Grenzen', () => jede((Z, a, n) => { pruefe(Z.cues, a.duration, n, EFF, Z.lauf); assert.ok(Z.cues.length > (n.startsWith('kurz') ? 20 : 100), n + Z.cues.length); }));
test('Akte laufen vorwärts und sind vollständig', () => jede((Z, a, n) => { const { rolle, start, E, last } = Z.akte, x = rolle.slice(start, last + 1).map((r) => AKT[r]); assert.equal(x[0], 1, n); assert.equal(rolle[E], 'schluss'); for (const k of n.startsWith('kurz') ? [1, 2, 5] : [1, 2, 4, 5]) assert.ok(x.includes(k), n + ' Akt ' + k); if (/demo|wellen/.test(n)) assert.ok(x.includes(3)); rolle.slice(start, E).reduce((v, r) => { assert.ok(AKT[r] >= v || r === 'tal', n); return Math.max(v, AKT[r]); }, 1); assert.equal(rolle.filter((r) => r === 'schluss').length, 1); }));
test('Akt 1 nur ruhige Bodeneffekte, Beginn mit einer Fontäne in der Mitte; Akt 2 und Tal ohne große Bombe', () => jede((Z, a, n) => {
  assert.ok(Z.cues[0].x === 0 && Z.cues[1].t > Z.cues[0].t, n + ' Beginn'); let akz = 0;
  for (const c of Z.cues) { const r = Z.akte.rolle[barVon(a, c.t)]; if (r === 'eroeffnung') assert.ok(['fontaene', 'bengal', 'wasserfall', 'rad', 'lanzen'].includes(EFF.get(c.id)?.type), n + c.id); if (r === 'steigerung' && ist(c, 'gross')) akz++; if (r === 'tal') assert.ok(!ist(c, 'gross'), n); }
  assert.ok(akz <= 1, n + ' Akzente ' + akz);
}));
test('Budget: höchstens 15 % der Bomben vor dem ersten Höhepunkt, mindestens 45 % in den starken Teilen', () => jede((Z, a, n) => { const g = Z.cues.filter((c) => ist(c, 'gross')); assert.ok(g.filter((c) => c.t < Z.erster - 0.01).length <= Math.max(g.length * 0.15, 0), n); assert.ok(g.filter((c) => Z.stark.has(barVon(a, c.t))).length >= g.length * 0.45, n); }));
test('Batterien: gleichmäßig in x und t, Luft davor, Treffer auf der 1', () => jede((Z, a, n) => {
  if (!n.startsWith('kurz')) assert.ok(Z.batterien.length >= 3, n + Z.batterien.length); if (/demo|wellen/.test(n)) assert.ok(new Set(Z.batterien.map((b) => b.variante)).size >= 3, n);
  for (const b of Z.batterien) {
    assert.ok(b.schuesse.length >= 8 && b.schuesse.length <= 16, n); const ts = [...new Set(b.schuesse.map((c) => c.t))].sort((x, y) => x - y), xs = [...new Set(b.schuesse.map((c) => c.x))].sort((x, y) => x - y), d = ts.slice(1).map((t, i) => t - ts[i]), e = xs.slice(1).map((t, i) => t - xs[i]);
    assert.ok(Math.max(...d) / Math.min(...d) < 1.35, `${n} t ${b.variante} ${d}`); assert.ok(Math.max(...e) - Math.min(...e) < 0.02, `${n} x ${b.variante} ${e}`); assert.equal(xs[0], -42); assert.equal(xs.at(-1), 42);
    assert.ok(a.bars.some((q) => Math.abs(q.t - b.treffer) < 0.002), n); assert.ok(Z.cues.some((c) => ['gross', 'komodo'].includes(art(c.id)) && Math.abs(c.t - b.treffer) < 0.002), n + ' Treffer'); const beat = 60 / a.bpm, l = b.treffer - ts.at(-1); assert.ok(l > beat * 0.4 && l < Math.max(1.75, beat * 1.2), n + l);
    if (['rechts', 'treppe'].includes(b.variante)) assert.ok(b.schuesse.every((c, i, q) => !i || c.x > q[i - 1].x)); if (b.variante === 'links') assert.ok(b.schuesse.every((c, i, q) => !i || c.x < q[i - 1].x)); if (b.variante === 'treppe') assert.ok(b.schuesse.at(-1).h > b.schuesse[0].h);
  }
}));
test('Kontrast: lautester gegen leisesten Abschnitt mindestens Faktor 6', () => jede((Z, a, n) => { if (/sofort|kurz/.test(n)) return; const { start, E } = Z.akte, d = a.sections.filter((s) => s.bar >= start - 3 && s.bars > 1 && s.bar < E).map((s) => { let x = 0, m = 0; for (let b = Math.max(start, s.bar); b < Math.min(E, s.bar + s.bars); b++) { x += imTakt(Z, a, b); m++; } return [s.energy, x / Math.max(1, m)]; }).sort((x, y) => x[0] - y[0]); assert.ok(d.at(-1)[1] >= d[0][1] * 6 || Math.max(...d.map((x) => x[1])) >= d[0][1] * 6 && d.at(-1)[0] - d.at(-2)[0] < 0.1, `${n} ${JSON.stringify(d)}`); }));
test('Dunkler Moment vor jedem Höhepunkt', () => jede((Z, a, n) => { const beat = 60 / a.bpm; for (const b of Z.dunkel) { const t = a.bars[b].t, vor = Z.cues.filter((c) => c.t > t - beat * 0.9 && c.t < t - 0.03); assert.equal(vor.length, 0, `${n} ${t}`); assert.ok(!Z.cues.some((c) => EFF.get(c.id)?.type === 'fontaene' && c.t < t - 0.1 && c.t + c.dur > t - beat * 0.8), n + ' Fontäne'); } }));
test('Finale ist die dichteste Stelle, letzter Schlag auf dem Schlusspunkt, dann dunkel', () => jede((Z, a, n) => {
  const { start, fin, E } = Z.akte, z = a.bars.map((_, b) => imTakt(Z, a, b)), f = z.slice(fin, E).reduce((x, y) => x + y, 0) / (E - fin), w = Math.min(4, E - fin); for (let b = start; b + w <= fin; b++) assert.ok(z.slice(b, b + w).reduce((x, y) => x + y, 0) / w < f, `${n} ${b}`);
  const schlag = Z.cues.filter((c) => EFF.get(c.id)?.type !== 'fontaene' && c.t + 0 >= 0), t = schlag.at(-1).t; assert.ok(Math.abs(t - a.bars[E].t) < 0.003, n); assert.ok(schlag.filter((c) => c.t === t).length >= 8 && schlag.some((c) => c.t === t && ist(c, 'gross')), n); assert.ok(Z.cues.filter((c) => c.t > t).length <= 4);
}));
test('Aufbau: Dichte steigt bis zum Hauptklimax', () => { const a = STUECKE.wellen; for (let seed = 1; seed <= 12; seed++) { const Z = planShow(a, { ...opts, seed }), m = (r) => { const b = a.bars.map((_, i) => i).filter((i) => Z.akte.rolle[i] === r); return b.reduce((x, i) => x + imTakt(Z, a, i), 0) / Math.max(1, b.length); }; assert.ok(m('eroeffnung') < m('steigerung') && m('steigerung') < m('hoehe') && m('tal') < m('steigerung') && m('hoehe') < m('finale'), `${seed} ${['eroeffnung', 'steigerung', 'hoehe', 'tal', 'stufe', 'finale'].map(m)}`); } });
test('Jede Einzelzündung hat einen Grund im Song', () => jede((Z, a, n) => { for (const [c, f] of Z.figurVon) if (!Z.lauf.has(c) && ['treppe', 'kanon', 'frage_antwort', 'kreuzkometen', 'topf_kick', 'flammen_kick', 'teppich', 'kreisel', 'glitzer_hihat', 'akzentsalve'].includes(f)) assert.ok(Z.grund(c.t), `${n} ${f} ${c.t}`); }));
test('Höhe folgt der Tonhöhe', () => {
  const P = 0.5, tief = 220, x = ton(64, (t) => { const n = (t / P | 0) % 16, f = tief * 2 ** (n * 3 / 12), u = t % P; return kick(t, P) * 0.4 + 0.35 * Math.sin(2 * Math.PI * f * t) * Math.min(1, u * 60) * Math.min(1, (P - u) * 30); }), B = analyze(x, SR);
  assert.ok(corr(B.beats.map((t, i) => [((t + 0.1) / P | 0) % 16, B.pitch[i]])) > 0.9);
  const Z = planShow(B, opts), p = Z.cues.filter((c) => ['treppe', 'kanon', 'frage_antwort', 'kreisel'].includes(Z.figurVon.get(c)) && art(c.id) === 'mini' && c.id !== 'm_pfeife').map((c) => [((c.t + 0.1) / P | 0) % 16, c.h]); assert.ok(p.length > 6 && corr(p) > 0.8, String(corr(p)));
});
test('Deterministisch, anderer Startwert gibt andere Show', () => { assert.deepEqual(choreograph(A, opts), S.cues); assert.notDeepEqual(choreograph(A, { ...opts, seed: 2 }), S.cues); });
test('Figuren: vielfältig, keine dreimal hintereinander', () => {
  assert.ok(Object.keys(FIGUREN).length >= 12); assert.ok(new Set(S.takte.flatMap((t) => t.figuren)).size >= 12);
  for (let seed = 1; seed < 9; seed++) { const T = planShow(A, { ...opts, seed }).takte; for (let i = 2; i < T.length; i++) for (const f of T[i].figuren) assert.ok(['eroeffnung', 'finale', 'heuler_schwarm', 'stille', 'bombe'].includes(f) || !(T[i - 1].figuren.includes(f) && T[i - 2].figuren.includes(f)), `${seed}/${i} ${f}`); }
});
test('Ungewöhnliche Eingaben', () => {
  const r = rnd(3), faelle = { leer: new Float32Array(0), winzig: ton(0.01, () => 0.5), stille: ton(20, () => 0), kurz: ton(3, (t) => kick(t, 0.5)), zehn: ton(10, (t) => kick(t, 0.4)), rauschen: ton(40, () => r() * 0.3), flaeche: ton(60, (t) => 0.3 * Math.sin(2 * Math.PI * 220 * t) * (0.6 + 0.4 * Math.sin(t / 5))), rand: ton(50, (t) => (t > 12 && t < 38 ? kick(t, 0.47) : 0)), schnell: ton(60, (t) => kick(t, 60 / 178)), langsam: ton(60, (t) => kick(t, 60 / 68)), nan: ton(10, (t) => (t < 1 ? NaN : kick(t, 0.5))) };
  for (const [n, x] of Object.entries(faelle)) for (const seed of [1, 5]) { const a = analyze(x, SR), Z = planShow(a, { ...opts, seed }), c = Z.cues; pruefe(c, a.duration, n, EFF, Z.lauf); if (['leer', 'winzig', 'stille'].includes(n)) assert.equal(c.length, 0, n); if (['zehn', 'rauschen', 'flaeche', 'rand', 'schnell', 'langsam'].includes(n)) assert.ok(c.length > 3, n + c.length); if (n === 'rand') assert.deepEqual(c.filter((q) => q.t < 10 || q.t > 40).map((q) => [q.t, q.id]), []); }
  assert.deepEqual(choreograph(null, opts), []); assert.deepEqual(choreograph({}, opts), []);
});
test('Leere und eigene Raketenlisten', () => {
  const nur = choreograph(A, { rockets: [], bomben: [], seed: 1 }); pruefe(nur, A.duration); assert.ok(nur.length > 100 && nur.every((c) => ['boden', 'mini', 'komodo'].includes(art(c.id)))); assert.deepEqual(choreograph(A, { rockets: [], bomben: [], ground: [], minis: [], komodo: false }), []);
  const eigen = normalizeRocket({ id: 'meine', custom: true, stages: [{ shape: 'kugel', life: 1.5 }, { delay: 1.9, shape: 'herz', life: 2.5 }] }), eff = new Map(EFF).set('meine', eigen), C = choreograph(A, { rockets: [...DEFAULTS, eigen], seed: 1 }); pruefe(C, A.duration, 'eigen', eff); assert.ok(C.some((c) => c.id === 'meine'));
});
test('Plan der KI: Verstöße gegen die Akte werden repariert', () => {
  const alles = A.bars.map((_, i) => ({ takt: i + 1, figur: ['grossakkord', 'batterie_rechts', 'bombe', 'finale', 'pendel'][i % 5] })), P = planShow(A, { ...opts, plan: { abschnitte: [{ ab: 1, bis: 33, akt: 5, figuren: alles }] } }), g = P.cues.filter((c) => ist(c, 'gross')); pruefe(P.cues, A.duration, 'ki', EFF, P.lauf);
  assert.ok(P.cues[0].x === 0 && P.cues[0].id.startsWith('f_') && P.cues[1].t > P.cues[0].t); assert.ok(!P.cues.some((c) => ['eroeffnung', 'steigerung', 'tal'].includes(P.akte.rolle[barVon(A, c.t)]) && ist(c, 'gross'))); assert.ok(g.filter((c) => P.stark.has(barVon(A, c.t))).length >= g.length * 0.45); assert.ok(Math.abs(P.cues.filter((c) => !['fontaene'].includes(EFF.get(c.id)?.type)).at(-1).t - A.bars[P.akte.E].t) < 0.003);
  const n = normalizePlan({ abschnitte: [{ ab: 1, bis: 5, akt: 1, palette: ['#ffffff', '#ff0000'] }, { ab: 6, bis: 13, akt: 3 }, { ab: 14, bis: 20, akt: 2 }, { ab: 21, bis: 33, akt: 99 }] }, A); assert.deepEqual(n.abschnitte.map((s) => s.akt), [1, 3, 3, 5]);
});
test('Plan der KI hat Vorrang, Lücken werden gefüllt', () => {
  const plan = { titel: 'T', abschnitte: [{ ab: 14, bis: 17, palette: ['#112233', '#445566'], intensitaet: 1, figuren: [{ takt: 14, figur: 'kreuzkometen' }], einzeln: [{ takt: 16, schlag: 2.5, id: 'weide', x: 11, h: 150, scale: 1.2 }] }], komodo: null }, P = planShow(A, { ...opts, plan }); pruefe(P.cues, A.duration, 'plan');
  assert.ok(P.takte[13].figuren.includes('kreuzkometen*')); assert.ok(!P.cues.some((c) => c.id === 'komodo')); assert.ok(P.takte[16].figuren.length && P.takte[18].figuren.length);
  const w = P.cues.find((c) => c.id === 'weide' && c.x === 11); assert.ok(w && w.h === 150 && w.scale === 1.2 && Math.abs(w.t - (A.bars[15].b[1] + A.bars[15].b[2]) / 2) < 0.002); assert.ok(P.cues.filter((c) => c.t >= A.bars[13].t && c.t < A.bars[16].t).every((c) => c.colors.every((x) => ['#112233', '#445566'].includes(x))));
  const wild = { abschnitte: [{ ab: 1, bis: 33, figuren: A.bars.flatMap((_, i) => ['finale', 'grossakkord', 'teppich'].map((figur) => ({ takt: i + 1, figur }))), einzeln: Array.from({ length: 400 }, (_, i) => ({ takt: 1 + i % 33, schlag: 1 + (i % 16) / 4, id: ['b_kamuro', 'mine', 'm_blitz'][i % 3], x: i % 70 })) }], komodo: { takt: 14, schlag: 1 } }; pruefe(choreograph(A, { ...opts, plan: wild }), A.duration, 'wild');
});
test('Schlussschlag der KI bekommt freien Himmel', () => {
  const plan = { abschnitte: [{ ab: 28, bis: 33, figuren: [28, 29, 30, 31].flatMap((takt) => [{ takt, figur: 'finale' }, { takt, figur: 'pendel', gross: 'b_brokat' }]).concat({ takt: 32, figur: 'salutschlag' }, { takt: 33, figur: 'stille' }), einzeln: [{ takt: 31, schlag: 1, id: 'b_kamuro', x: 0 }] }], komodo: null }, C = choreograph(A, { ...opts, plan }), t = A.bars[31].t; pruefe(C, A.duration, 'schluss');
  assert.equal(C.filter((c) => c.id === 'b_salut' && Math.abs(c.t - t) < 0.01).length, 3); assert.ok(C.filter((c) => Math.abs(c.t - t) < 0.01).length >= 7);
});
test('normalizePlan begrenzt Fremddaten', () => {
  for (const x of [null, 1, 'x', [], {}, { abschnitte: [] }, { abschnitte: [null, 3, {}] }, { abschnitte: [{ ab: 1, bis: 4 }] }]) assert.equal(normalizePlan(x, A), null, JSON.stringify(x));
  const p = normalizePlan({ titel: '<b>' + 'x'.repeat(999), abschnitte: [{ ab: -5, bis: 1e9, palette: ['red', '#FF0000', '#00ff00', 'javascript:1'], intensitaet: 7, figuren: [{ takt: 2, figur: '__proto__' }, { takt: 2, figur: 'constructor' }, { takt: 99, figur: 'welle' }, { takt: '3', laenge: 1e9, figur: 'welle', groesse: -4, gross: '../x', richtung: 'oben' }], einzeln: [{ takt: 4, schlag: 9.9, id: 'mine', x: 1e9, h: NaN, colors: ['#ffffff', 'x'] }, { takt: 4, id: 'komodo' }, { takt: 5, id: { a: 1 } }] }, { ab: 3, bis: 4 }], komodo: { takt: 1e6 } }, A);
  assert.equal(p.titel.length, 60); assert.ok(!/[<>]/.test(p.titel)); assert.equal(p.abschnitte.length, 1); const s = p.abschnitte[0]; assert.deepEqual([s.ab, s.bis, s.intensitaet, s.palette], [1, 33, 1, ['#ff0000', '#00ff00']]);
  assert.deepEqual(s.figuren, [{ takt: 3, laenge: 16, figur: 'welle', groesse: 0.5 }]); assert.deepEqual(s.einzeln, [{ takt: 4, schlag: 4.75, id: 'mine', x: 75 }]); assert.equal(p.komodo, undefined); assert.deepEqual(normalizePlan(p, A), p);
});
test('planInput bleibt klein', () => { const kat = { rockets: Array.from({ length: 90 }, (_, i) => ({ ...DEFAULTS[11], id: 'r' + i })) }; assert.ok(JSON.stringify(planInput(A, { rockets: DEFAULTS })).length < 9000); const lang = { ...A, bars: Array.from({ length: 400 }, (_, i) => A.bars[i % 33]), sections: Array.from({ length: 50 }, (_, i) => ({ ...A.sections[3], i, bar: i * 8, bars: 8 })) }; assert.ok(JSON.stringify(planInput(lang, kat)).length < 25_000); });
test('Klang fließt in die Auswahl ein und kein Effekttyp ist grundsätzlich ausgeschlossen', () => { const g = planInput(A, { rockets: DEFAULTS }).gross, w = (id) => g.find((r) => r.id === id).was; assert.match(w('galaxie'), /kreisendes Knattern \d s/); assert.match(w('weide'), /Rieseln/); const da = new Set(); jede((Z) => Z.cues.forEach((c) => da.add(c.id))); for (const id of ['galaxie', 'herz', 'saturn', 'falter', 'phoenix', 'quanten', 'vulkan', 'salutkette']) assert.ok(da.has(id), id + ' kommt nie vor'); });
