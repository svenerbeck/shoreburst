// Projekte liegen als lesbare JSON-Dateien im Ordner „projekte“, ihre Musik daneben in „projekte/dateien“. Gelöschtes wandert in „projekte/papierkorb“.
import { createHash, randomBytes } from 'node:crypto'; import { createReadStream } from 'node:fs'; import { lstat, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { pipeline } from 'node:stream';
const ordner = () => process.env.FEUERWERK_PROJEKTE || path.join(fileURLToPath(new URL('..', import.meta.url)), 'projekte'), ID = /^[a-z0-9]{10,24}$/, DATEI = /^[0-9a-f]{32}\.bin$/, MAX = 80 * 1024 * 1024;
export class ProjektFehler extends Error { constructor(status, message) { super(message); this.status = status; } }
const ort = (id) => { if (typeof id !== 'string' || !ID.test(id)) throw new ProjektFehler(404, 'Dieses Projekt gibt es nicht.'); return path.join(ordner(), id + '.json'); };
export async function projektListe() {
  const L = []; for (const f of await readdir(ordner()).catch(() => [])) { if (!f.endsWith('.json') || !ID.test(f.slice(0, -5))) continue; try { const d = JSON.parse(await readFile(path.join(ordner(), f), 'utf8')); L.push({ id: f.slice(0, -5), name: String(d.name || ''), geaendert: +d.geaendert || 0, musik: d.musik?.titel || '', zahl: Array.isArray(d.cues) ? d.cues.length : 0 }); } catch { /* beschädigte Datei überspringen */ } }
  return L.sort((a, b) => b.geaendert - a.geaendert);
}
export async function projektLesen(id) { const f = ort(id); try { return JSON.parse(await readFile(f, 'utf8')); } catch { throw new ProjektFehler(404, 'Dieses Projekt gibt es nicht.'); } }
let schlange = Promise.resolve();
/** Erst vollständig in eine zweite Datei schreiben, dann tauschen: bricht etwas ab, bleibt der alte Stand heil */
export function projektSichern({ id, projekt: p }) {
  if (!p || typeof p !== 'object' || typeof p.name !== 'string' || !p.name.trim() || !Array.isArray(p.cues) || !p.musik) throw new ProjektFehler(400, 'Das Projekt konnte nicht gespeichert werden.'); id ||= Date.now().toString(36) + randomBytes(4).toString('hex'); const f = ort(id), geaendert = Date.now();
  return (schlange = schlange.catch(() => {}).then(async () => { await mkdir(ordner(), { recursive: true }); await writeFile(f + '.neu', JSON.stringify({ ...p, name: p.name.trim().slice(0, 80), geaendert })); await rename(f + '.neu', f); return { id, geaendert }; }));
}
export async function projektWeg(id) { const f = ort(id), ziel = path.join(ordner(), 'papierkorb'); await mkdir(ziel, { recursive: true }); try { await rename(f, path.join(ziel, path.basename(f))); } catch { throw new ProjektFehler(404, 'Dieses Projekt gibt es nicht.'); } return { ok: true }; }
export function dateiSichern(req) {
  if (!/^application\/octet-stream\s*(;|$)/i.test(req.headers['content-type'] || '')) throw new ProjektFehler(415, 'Dieses Tonformat wird nicht unterstützt.');
  return new Promise((ok, no) => { const C = []; let n = 0; req.on('data', (c) => { n += c.length; if (n <= MAX) C.push(c); else no(new ProjektFehler(413, 'Die Musik ist größer als 80 MB.')); }); req.on('error', no); req.on('end', async () => { if (n > MAX) return; try { const b = Buffer.concat(C); if (!b.length) throw new ProjektFehler(400, 'Die Datei ist leer.'); const name = createHash('sha256').update(b).digest('hex').slice(0, 32) + '.bin', d = path.join(ordner(), 'dateien'), f = path.join(d, name); await mkdir(d, { recursive: true }); if (!(await lstat(f).catch(() => null))) { await writeFile(f + '.neu', b); await rename(f + '.neu', f); } ok({ datei: '/api/projekt-datei/' + name }); } catch (e) { no(e); } }); });
}
export async function dateiSenden(req, res, name) { const f = path.join(ordner(), 'dateien', name), st = DATEI.test(name) && await lstat(f).catch(() => null); if (!st || !st.isFile()) throw new ProjektFehler(404, 'Die Musik zu diesem Projekt fehlt.'); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }); if (req.method === 'HEAD') return res.end(); pipeline(createReadStream(f), res, () => {}); }
