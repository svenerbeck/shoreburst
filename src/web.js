// Zwei Fassungen: lokal mit kleinem Server (npm run dev) oder als reine Webseite (npm run web). Die Webseite speichert alles im Browser des Besuchers.
import { normalizeRocket, parsePrompt } from './rockets.js';
export const WEB = import.meta.env?.VITE_WEB === '1';
/** Dateien aus public/, auch wenn die Seite in einem Unterordner liegt */
export const pfad = (p) => (import.meta.env?.BASE_URL || '/') + p.replace(/^\//, '');
let db = null; const lager = () => (db ??= new Promise((ok, no) => { const r = indexedDB.open('shoreburst', 1); r.onupgradeneeded = () => { r.result.createObjectStore('projekte'); r.result.createObjectStore('dateien'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tu = async (ort, art, f) => { const d = await lager(); return new Promise((ok, no) => { const t = d.transaction(ort, art), r = f(t.objectStore(ort)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
const hole = (ort, k) => tu(ort, 'readonly', (s) => s.get(k)), lege = (ort, k, v) => tu(ort, 'readwrite', (s) => s.put(v, k));
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } }), fehler = (t, status = 400) => json({ error: t }, status);
const blobVon = async (b) => (b instanceof Blob ? b : new Blob([b])), kennung = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].slice(0, 16).map((v) => v.toString(16).padStart(2, '0')).join('');
const TON = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' };
/** Dieselben Adressen wie der lokale Server, beantwortet aus dem Speicher des Browsers */
export async function antworte(url, o = {}) {
  const p = url.split('?')[0], post = o.method === 'POST', d = post && typeof o.body === 'string' ? JSON.parse(o.body) : null;
  if (p === '/api/sounds') return json([]); if (p === '/api/dienste') return json({});
  if (p === '/api/raketen') { if (!post) return json((await hole('projekte', '#raketen')) || []); await lege('projekte', '#raketen', d.raketen); return json({ gespeichert: d.raketen.length }); }
  if (p === '/api/prompt') { const alt = d.previous, r = normalizeRocket({ ...parsePrompt(d.prompt ?? d.text ?? '', d.sprache === 'de' ? 'de' : 'en'), id: alt?.id, key: alt?.key, custom: true, prompt: d.prompt ?? d.text }); return json({ rocket: r, source: 'lokal' }); }
  if (p === '/api/projekte') { const L = []; await tu('projekte', 'readonly', (s) => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (c.key[0] !== '#') L.push({ id: c.key, name: c.value.name, geaendert: c.value.geaendert, musik: c.value.musik?.titel || '', zahl: c.value.cues.length }); c.continue(); }; return null; }); return json(L.sort((a, b) => b.geaendert - a.geaendert)); }
  if (p === '/api/projekt' && post) { navigator.storage?.persist?.().catch(() => {}); const id = d.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 10), geaendert = Date.now(); await lege('projekte', id, { ...d.projekt, geaendert }); return json({ id, geaendert }); }
  if (p === '/api/projekt-weg') { await tu('projekte', 'readwrite', (s) => s.delete(d.id)); return json({ ok: true }); }
  if (p === '/api/projekt-datei' && post) { const b = await blobVon(o.body), n = '/api/projekt-datei/' + await kennung(b) + '.bin'; await lege('dateien', n, b); return json({ datei: n }); }
  if (p === '/api/aufnahme' && post) { const e = TON[String(o.headers?.['content-type'] || '').split(';')[0].trim()]; if (!e) return fehler('Dieses Tonformat wird nicht unterstützt.', 415); const b = await blobVon(o.body), n = `/api/stimme/${await kennung(b)}.${e}`; await lege('dateien', n, b); return json({ file: n }); }
  if (/^\/api\/(projekt-datei|stimme)\//.test(p)) { const b = await hole('dateien', p); return b ? new Response(b) : fehler('Die Musik zu diesem Projekt fehlt.', 404); }
  if (p.startsWith('/api/projekt/')) { const v = await hole('projekte', p.slice(13)); return v ? json(v) : fehler('Dieses Projekt gibt es nicht.', 404); }
  return fehler('Das geht nur in der Fassung für den eigenen Computer.', 404);
}
/** Der Webspace weist bei vielen Dateien auf einmal manchmal eine ab: kurz warten und noch einmal holen */
export const beharrlich = (hole, pause = 400) => async (u, o) => { for (let i = 0; ; i++) { try { const r = await hole(u, o); if (r.status < 500 && r.status !== 429 || i >= 4 || (o?.method && o.method !== 'GET')) return r; } catch (e) { if (i >= 4 || o?.signal?.aborted || (o?.method && o.method !== 'GET')) throw e; } await new Promise((ok) => setTimeout(ok, pause * 2 ** i * (0.7 + 0.6 * Math.random()))); } };
if (WEB) { const netz = beharrlich(globalThis.fetch.bind(globalThis)); globalThis.fetch = (u, o) => (typeof u === 'string' && u.startsWith('/api/') ? antworte(u, o).catch(() => fehler('Der Speicher des Browsers ist nicht erreichbar.', 500)) : netz(u, o)); document.documentElement.classList.add('web'); }
