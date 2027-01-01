// Projektdatei: alles, was zu einer Show gehört, in einer Datei. Aufbau: Kennung, Länge des Textteils, Textteil (JSON), danach Musik und Stimmen am Stück.
import { clipsNormal, worteNormal } from './regieplan.js'; import { normalizeRocket } from './rockets.js';
const KENNUNG = 'FWPROJEKT1\n', endlich = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : undefined);
/** Einstellungen, die zum Bild der Show gehören und mit dem Projekt wandern */
export const SZENE = ['seeufer', 'dunkel', 'stadtHell', 'wellen', 'wind', 'rauch', 'groesse', 'hell', 'glanz', 'satt', 'koernung'];
const FELDER = { x: [-400, 400], z: [-600, 600], h: [1, 400], scale: [0.1, 4], angle: [-90, 90], dur: [0.05, 60], rise: [0.05, 12] };
export function cueNormal(c) { if (!c || typeof c.id !== 'string' || !Number.isFinite(c.t)) return null; const o = { t: Math.max(0, c.t), id: c.id.slice(0, 40) }; for (const [k, [a, b]] of Object.entries(FELDER)) { const v = endlich(c[k], a, b); if (v !== undefined) o[k] = v; } if (Array.isArray(c.colors)) { const f = c.colors.filter((v) => /^#[0-9a-f]{6}$/i.test(v)).slice(0, 4); if (f.length) o.colors = f; } for (const k of ['syn', 'genau']) if (c[k]) o[k] = c[k] === true ? true : +c[k] || true; return o; }
/** Fremde oder alte Dateien prüfen; wirft bei Unbrauchbarem */
export function projektNormal(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.cues) || !d.musik) throw Error('Das ist keine gültige Projektdatei.'); const sek = endlich(d.musik.sek, 5, 1200), szene = {}; for (const k of SZENE) if (['number', 'boolean'].includes(typeof d.szene?.[k])) szene[k] = d.szene[k];
  const bild = (r) => ({ ...normalizeRocket(r), id: String(r.id).slice(0, 40), bild: true, stages: normalizeRocket(r).stages.map((s, i) => ({ ...s, ...(r.stages?.[i]?.schnell ? { schnell: true } : {}) })) });
  return { v: 1, name: String(d.name || 'Projekt').slice(0, 80), musik: sek ? { sek } : { titel: String(d.musik.titel || '').slice(0, 200), ...(/^\/api\/projekt-datei\/[0-9a-f]{32}\.bin$/.test(d.musik.datei) ? { datei: d.musik.datei } : {}) }, cues: d.cues.slice(0, 5000).map(cueNormal).filter(Boolean).sort((a, b) => a.t - b.t), clips: clipsNormal(d.clips), worte: worteNormal(d.worte), raketen: (Array.isArray(d.raketen) ? d.raketen : []).slice(0, 60).map(normalizeRocket), bilder: (Array.isArray(d.bilder) ? d.bilder : []).slice(0, 200).map(bild), szene };
}
/** dateien: [{rolle, name, bytes}] */
export function packe(projekt, dateien) { const kopf = new TextEncoder().encode(JSON.stringify({ projekt, dateien: dateien.map((d) => ({ rolle: d.rolle, name: d.name, laenge: d.bytes.byteLength })) })), L = new Uint8Array(4); new DataView(L.buffer).setUint32(0, kopf.length, true); return new Blob([KENNUNG, L, kopf, ...dateien.map((d) => d.bytes)], { type: 'application/octet-stream' }); }
export function entpacke(buf) {
  const falsch = () => Error('Das ist keine gültige Projektdatei.'), n = KENNUNG.length, b = new Uint8Array(buf); if (b.length < n + 4 || new TextDecoder().decode(b.subarray(0, n)) !== KENNUNG) throw falsch(); const l = new DataView(buf).getUint32(n, true); let p = n + 4 + l, k; if (p > b.length) throw falsch(); try { k = JSON.parse(new TextDecoder().decode(b.subarray(n + 4, p))); } catch { throw falsch(); }
  const D = []; for (const d of Array.isArray(k.dateien) ? k.dateien : []) { if (!Number.isInteger(d?.laenge) || d.laenge < 0 || p + d.laenge > b.length) throw falsch(); D.push({ rolle: String(d.rolle), name: String(d.name), bytes: b.slice(p, p + d.laenge) }); p += d.laenge; } return { projekt: projektNormal(k.projekt), dateien: D };
}
/** Raketen eines Projekts einordnen: Gleiches bleibt, Abweichendes kommt als Kopie dazu, damit die eigene Fassung nicht überschrieben wird. Liefert {neu, tausch} */
export function vereine(da, raketen, neueId) {
  const gleich = (a, b) => JSON.stringify({ ...normalizeRocket(a), key: '', custom: true }) === JSON.stringify({ ...normalizeRocket(b), key: '', custom: true, id: normalizeRocket(a).id }), neu = [], tausch = new Map();
  for (const r of raketen) { const a = da.get(r.id); if (a && gleich(a, r)) continue; if (!a) { neu.push({ ...r, key: '', custom: true }); continue; } const z = [...da.values()].find((q) => q.custom && gleich(q, r)); if (z) { tausch.set(r.id, z.id); continue; } const id = neueId(); tausch.set(r.id, id); neu.push({ ...r, id, key: '', custom: true }); } return { neu, tausch };
}
