import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path';
import { api, extractRocket, youtubeId } from '../server/api.js';

// Attrappen statt yt-dlp und claude: kein Netz, kein Modellaufruf
const dir = mkdtempSync(path.join(tmpdir(), 'fw-test-')), cache = path.join(dir, 'cache'), log = path.join(dir, 'log');
const fake = (name, body) => { const f = path.join(dir, name); writeFileSync(f, `#!${process.execPath}\nconst fs = require('fs'), a = process.argv.slice(2);\n${body}`); chmodSync(f, 0o755); return f; };
Object.assign(process.env, {
  FEUERWERK_CACHE: cache, FEUERWERK_SOUNDS: path.join(dir, 'ai'), FEUERWERK_YTDLP_TIMEOUT_MS: '1500', FEUERWERK_CLAUDE_TIMEOUT_MS: '1500',
  FEUERWERK_YTDLP: fake('yt', `fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n');
const id = a.at(-1).slice(-11), out = a[a.indexOf('-o') + 1].replace('%(ext)s', 'm4a');
if (id === 'altersgrenz') { console.error('ERROR: Sign in to confirm your age.'); process.exit(1); }
if (id === 'vielzulange') process.exit(101);
if (id === 'vielzugross') process.exit(0);
if (id === 'haengthaeng') setInterval(() => {}, 1000);
else setTimeout(() => { fs.writeFileSync(out, '0123456789'); console.log(JSON.stringify({ title: 'Ein Lied', duration: 61 })); }, 150);`),
  FEUERWERK_CLAUDE: fake('claude', `const t = fs.readFileSync(0, 'utf8');
if (t.includes('kaputt')) console.log('Leider {nein}');
else if (t.includes('absturz')) process.exit(1);
else if (t.includes('hängt')) setInterval(() => {}, 1000);
else { const alt = t.includes('"ALT:0"'); console.log('Gern:\\n\`\`\`json\\n' + JSON.stringify({ id: 'fremd', key: 'P', name: JSON.stringify({ leer: fs.readdirSync('.').length, tools: a[a.indexOf('--tools') + 1] }), stages: [{ shape: 'punkte', count: 9999, points: alt ? 'ALT:0:EINFARBIG' : [[0, 0], [1, 1]] }] }) + '\\n\`\`\`'); }`),
});
let server, port;
before(async () => { mkdirSync(cache); mkdirSync(path.join(dir, 'ai')); for (const f of ['b.mp3', 'a_1.mp3', 'x.txt']) writeFileSync(path.join(dir, 'ai', f), ''); server = http.createServer((q, s) => api(q, s, () => { s.statusCode = 299; s.end(); })); await new Promise((r) => server.listen(0, '127.0.0.1', r)); port = server.address().port; });
after(() => { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });
// http.request statt fetch: Host frei wählbar, Pfade werden nicht bereinigt
const ask = (method, url, { headers = {}, body } = {}) => new Promise((ok, no) => {
  const q = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (s) => { const c = []; s.on('data', (d) => c.push(d)); s.on('end', () => { const text = Buffer.concat(c).toString(); let data; try { data = JSON.parse(text); } catch { /* kein JSON */ } ok({ status: s.statusCode, headers: s.headers, text, data }); }); });
  q.on('error', no); q.end(body);
});
const post = (url, data, headers = {}) => ask('POST', url, { headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) });
const yt = (id) => post('/api/youtube', { url: 'https://youtu.be/' + id });
const calls = (id) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l.includes(id)) : []);

test('Host: nur lokale Namen', async () => {
  for (const host of ['127.0.0.1:5173', 'localhost:5173', '[::1]:5173', 'localhost']) assert.equal((await ask('GET', '/api/sounds', { headers: { host } })).status, 200, host);
  for (const host of ['evil.example', 'localhost.evil.example', '127.0.0.1.evil.example:5173', '192.168.0.2:5173']) assert.equal((await ask('GET', '/api/sounds', { headers: { host } })).status, 403, host);
});
test('Origin, Content-Type, Methode und Größe', async () => {
  for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1:1', `https://127.0.0.1:${port}`]) assert.equal((await post('/api/prompt', { prompt: 'x' }, { origin })).status, 403, origin);
  assert.equal((await post('/api/prompt', { prompt: 'x' }, { origin: `http://127.0.0.1:${port}` })).status, 200);
  assert.equal((await ask('POST', '/api/prompt', { headers: { 'content-type': 'text/plain' }, body: '{"prompt":"x"}' })).status, 415);
  assert.equal((await ask('GET', '/api/prompt')).status, 405);
  assert.equal((await post('/api/prompt', { prompt: 'x'.repeat(300_000) })).status, 413);
  assert.equal((await ask('POST', '/api/prompt', { headers: { 'content-type': 'application/json' }, body: '{' })).status, 400);
  assert.equal((await post('/api/prompt', { prompt: ' ' })).status, 400);
  assert.equal((await ask('GET', '/api/nix')).status, 404); assert.equal((await ask('GET', '/index.html')).status, 299);
});
test('YouTube-Links', async () => {
  const id = 'dQw4w9WgXcQ';
  for (const u of [`https://www.youtube.com/watch?list=PL1&v=${id}&t=3`, `https://youtube.com/shorts/${id}`, `https://m.youtube.com/watch?v=${id}`, `https://music.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?si=abc`]) assert.equal(youtubeId(u), id, u);
  for (const u of [`http://youtu.be/${id}`, `https://youtube.com.evil.example/watch?v=${id}`, `https://evil.example/?u=https://youtu.be/${id}`, `https://youtube.com@evil.example/watch?v=${id}`, `https://youtu.be:444/${id}`, 'https://youtu.be/--exec=x;ls', 'https://youtube.com/playlist?list=PL1', 'file:///etc/passwd', '', null]) assert.equal(youtubeId(u), null, String(u));
  assert.equal((await post('/api/youtube', { url: 'https://evil.example/' })).status, 400); assert.equal(calls('').length, 0);
});
test('Laden: parallel zusammengelegt, danach aus dem Cache', async () => {
  const want = { file: '/api/audio/-abcdefghij.m4a', title: 'Ein Lied', duration: 61 };
  for (const r of await Promise.all([yt('-abcdefghij'), yt('-abcdefghij'), yt('-abcdefghij')])) assert.deepEqual(r.data, want);
  assert.deepEqual((await yt('-abcdefghij')).data, want);
  const c = calls('-abcdefghij'); assert.equal(c.length, 1);
  const a = JSON.parse(c[0]); assert.ok(a.includes('--no-playlist') && !a.some((x) => /^--cookies/.test(x))); assert.deepEqual(a.slice(-2), ['--', 'https://www.youtube.com/watch?v=-abcdefghij']);
});
test('Laden: Fehler werden erklärt und hinterlassen nichts', async () => {
  for (const [id, status, re] of [['altersgrenz', 403, /Altersbeschränkung.*Audiodatei/], ['vielzulange', 413, /20 Minuten/], ['vielzugross', 413, /80 MB/], ['haengthaeng', 504, /zu lange/]]) { const r = await yt(id); assert.equal(r.status, status, id); assert.match(r.data.error, re); }
  assert.deepEqual(readdirSync(cache).filter((f) => !f.startsWith('-abc')), []);
});
test('Audio: Range und Pfad-Ausbruch', async () => {
  writeFileSync(path.join(cache, 'AAAAAAAAAAA.m4a'), '0123456789'); symlinkSync('/etc/hosts', path.join(cache, 'BBBBBBBBBBB.m4a'));
  const get = (range) => ask('GET', '/api/audio/AAAAAAAAAAA.m4a', { headers: range ? { range } : {} });
  let r = await get(); assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'audio/mp4'); assert.equal(r.headers['accept-ranges'], 'bytes'); assert.equal(r.text, '0123456789');
  for (const [range, text, cr] of [['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=-2', '89', 'bytes 8-9/10'], ['bytes=5-99', '56789', 'bytes 5-9/10']]) { r = await get(range); assert.equal(r.status, 206); assert.equal(r.text, text); assert.equal(r.headers['content-range'], cr); assert.equal(+r.headers['content-length'], text.length); }
  for (const x of ['bytes=10-', 'bytes=4-2', 'bytes=-0']) { r = await get(x); assert.equal(r.status, 416, x); assert.equal(r.headers['content-range'], 'bytes */10'); }
  for (const p of ['../../package.json', '..%2f..%2fpackage.json', '%2e%2e/AAAAAAAAAAA.m4a', 'AAAAAAAAAAA.json', 'AAAAAAAAAAA.m4a%00', 'BBBBBBBBBBB.m4a', '/etc/hosts', '']) assert.equal((await ask('GET', '/api/audio/' + p)).status, 404, p);
});
test('Prompt: Antwort wird begrenzt, Claude ohne Werkzeuge im leeren Ordner', async () => {
  const { data } = await post('/api/prompt', { prompt: 'ein Pfeil' });
  assert.equal(data.source, 'claude'); assert.deepEqual(JSON.parse(data.rocket.name), { leer: 0, tools: '' });
  assert.equal(data.rocket.stages[0].count, 700); assert.deepEqual(data.rocket.stages[0].points, [[0, 0], [1, 1]]); assert.notEqual(data.rocket.id, 'fremd'); assert.equal(data.rocket.key, '');
});
test('Prompt: Änderung behält Kennung, Taste und Zeichnung', async () => {
  const { data } = await post('/api/prompt', { prompt: 'jetzt rot', previous: { id: 'meine', key: 'E', stages: [{ shape: 'punkte', points: [[0.5, 0.5, 1, 0, 0]] }] } });
  assert.equal(data.rocket.id, 'meine'); assert.equal(data.rocket.key, 'E'); assert.deepEqual(data.rocket.stages[0].points, [[0.5, 0.5]]);
});
test('Prompt: Rückfallebene bei Unsinn, Absturz, Zeitablauf und fehlendem Programm', async () => {
  const check = async (p) => { const r = await post('/api/prompt', { prompt: 'rotes Herz ' + p }); assert.equal(r.status, 200); assert.equal(r.data.source, 'lokal', p); assert.equal(r.data.rocket.stages[0].shape, 'herz'); };
  for (const p of ['kaputt', 'absturz', 'hängt']) await check(p);
  const old = process.env.FEUERWERK_CLAUDE; process.env.FEUERWERK_CLAUDE = path.join(dir, 'fehlt'); try { await check(''); } finally { process.env.FEUERWERK_CLAUDE = old; }
});
test('JSON aus Fließtext', () => {
  assert.equal(extractRocket('a {b} {"name":"}{","stages":[{}]} c').name, '}{'); assert.equal(extractRocket('{"rocket":{"name":"x","stages":[{}]}}').name, 'x');
  for (const s of ['', '{', '{"stages":[]}', '{"stages":[null]}', 'null']) assert.equal(extractRocket(s), null, s);
});
test('Sounds: Namen ohne Endung', async () => assert.deepEqual((await ask('GET', '/api/sounds')).data, ['a_1', 'b']));
