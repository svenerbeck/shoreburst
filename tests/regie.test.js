import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path';
import { extractPlan, regie } from '../server/regie.js'; import { api } from '../server/api.js';
const PLAN = { titel: 'Test', abschnitte: [{ ab: 1, bis: 4, palette: ['#ffffff', '#ff0000'], figuren: [{ takt: 1, figur: 'welle' }] }] };
const input = (extra = {}) => ({ dauer: 60, bpm: 128, takte: 8, abschnitte: [{ ab: 1, bis: 8, typ: 'ruhig', laut: '01234567' }], gross: [{ id: 'weide', name: 'Goldweide' }], ...extra });
const dir = mkdtempSync(path.join(tmpdir(), 'fw-regie-')); let server, port;
before(async () => {
  const f = path.join(dir, 'claude'); writeFileSync(f, `#!${process.execPath}\nconst a = process.argv.slice(2), t = require('fs').readFileSync(0, 'utf8'); if (t.includes('"dauer":13')) setInterval(() => {}, 1000); else if (t.includes('"dauer":14')) process.exit(1); else console.log('Bitte: ' + JSON.stringify({ ...${JSON.stringify(PLAN)}, titel: 'w' + a[a.indexOf('--tools') + 1] + 'w' + /Geheim/.test(t) }));`); chmodSync(f, 0o755);
  Object.assign(process.env, { FEUERWERK_CLAUDE: f, FEUERWERK_REGIE_TIMEOUT_MS: '1200' }); server = http.createServer((q, s) => api(q, s, () => s.end())); await new Promise((r) => server.listen(0, '127.0.0.1', r)); port = server.address().port;
});
after(() => { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });
const post = async (body, headers = {}) => { const r = await fetch(`http://127.0.0.1:${port}/api/regie`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body }); return { status: r.status, data: await r.json() }; };
test('Plan aus Fließtext, Zaun und mit überzähligen Kommas', () => { assert.equal(extractPlan('Hier {x}: ```json\n{"abschnitte":[{"ab":1,},],}\n``` fertig').abschnitte[0].ab, 1); assert.equal(extractPlan('{"plan":{"abschnitte":[]}}').abschnitte.length, 0); for (const s of ['', '{', 'null', '{"a":1}', null]) assert.equal(extractPlan(s), null); });
test('Nur Messwerte gehen hinaus, Fehler ergeben die eingebaute Regie', async () => {
  let q; const r = await regie(input({ titel: 'Geheim', datei: 'Geheim.mp3', abschnitte: [{ ab: 1, bis: 8, songtext: 'Geheim' }] }), { runClaude: async (x) => { q = x; return JSON.stringify(PLAN); } }); assert.equal(r.source, 'claude'); assert.equal(r.plan.abschnitte[0].figuren[0].figur, 'welle'); assert.ok(!/Geheim/.test(q.input + q.system)); assert.ok(q.input.includes('Goldweide'));
  for (const antwort of ['nein', '{"abschnitte":[]}', '{"abschnitte":[{"ab":99}]}']) assert.equal((await regie(input(), { runClaude: async () => antwort })).source, 'lokal'); assert.equal((await regie(input(), { runClaude: async () => { throw new Error('zeit'); } })).plan, null);
  for (const x of [null, {}, { takte: 1e9, abschnitte: [] }, 'x']) assert.equal((await regie(x, { runClaude: () => assert.fail() })).source, 'lokal');
});
test('POST /api/regie: gleiche Prüfungen, ohne Werkzeuge, Rückfallebene', async () => {
  const ok = await post(JSON.stringify({ input: input({ titel: 'Geheim' }) })); assert.equal(ok.status, 200); assert.equal(ok.data.source, 'claude'); assert.equal(ok.data.plan.titel, 'wwfalse');
  assert.equal((await post('{}', { origin: 'https://evil.example' })).status, 403); assert.equal((await post('{')).status, 400); assert.equal((await post('x'.repeat(300_000))).status, 413); assert.equal((await fetch(`http://127.0.0.1:${port}/api/regie`)).status, 405);
  for (const dauer of [13, 14]) assert.deepEqual((await post(JSON.stringify({ input: input({ dauer }) }))).data, { plan: null, source: 'lokal' }); assert.deepEqual((await post('{}')).data, { plan: null, source: 'lokal' });
});
