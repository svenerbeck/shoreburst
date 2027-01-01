// Alle Einstellungen an einer Stelle: Vorgaben, Grenzen und das Fenster mit Reitern. Was ein Wert bewirkt, steht in main.js (WIRKT).
import { T, zahl } from './sprache.js';
const proz = (v) => zahl(v * 100) + ' %', an = (k, label, std, hinweis) => ({ k, label, typ: 'an', std, hinweis }), regler = (k, label, std, min, max, step = 0.05, fmt = proz, hinweis = '') => ({ k, label, typ: 'regler', std, min, max, step, fmt, hinweis }), wahl = (k, label, std, werte, hinweis) => ({ k, label, typ: 'wahl', std, werte, hinweis });
const eigen = (o) => o.qualitaet === 'eigen';
export const REITER = [
  { id: 'kamera', name: 'Kamera', felder: [
    an('film', 'Hobbyfilmer', false, 'Zuschaueransicht wie mit dem Camcorder gefilmt'), regler('wackeln', 'Wackeln', 1, 0, 3, 0.05, proz, 'Wie stark die Hand zittert und schwankt'), regler('beben', 'Erschütterung bei Knall', 1, 0, 2.5),
    an('folgen', 'Schwenkt zum Geschehen', true), an('fokus', 'Autofokus sucht', true), an('rekAnzeige', 'REC-Anzeige', true), an('ruhig', 'Kamera ruhig', false, 'Schaltet Handzittern und Erschütterungen ab')] },
  { id: 'szene', name: 'Szene', felder: [
    wahl('seeufer', 'Ort', true, [[true, 'Seeufer'], [false, 'Manhattan']]), an('dunkel', 'Stadt dunkel', false), regler('stadtHell', 'Lichter am Ufer und in der Stadt', 1, 0.1, 2.5), regler('wellen', 'Wellen', 1, 0, 2),
    regler('wind', 'Wind', 1.4, -15, 15, 0.2, (v) => `${zahl(Math.abs(v), 1)} m/s ${v > 0.05 ? '→' : v < -0.05 ? '←' : ''}`, 'Treibt Rauch und Funken nach links oder rechts'), regler('rauch', 'Rauch', 1, 0, 2), regler('groesse', 'Größe der Explosionen', 1, 0.5, 1.6)] },
  { id: 'bild', name: 'Bild', felder: [
    regler('hell', 'Helligkeit', 1, 0.5, 2), regler('glanz', 'Leuchten um Lichter', 1, 0, 3), regler('satt', 'Farbsättigung', 1, 0, 1.6), regler('koernung', 'Bildrauschen', 1, 0, 3), an('flash', 'Blitze abschwächen', false, 'Für lichtempfindliche Augen')] },
  { id: 'qualitaet', name: 'Qualität', felder: [
    wahl('qualitaet', 'Qualität', 'auto', [['auto', 'Automatisch'], ['niedrig', 'Niedrig'], ['mittel', 'Mittel'], ['hoch', 'Hoch'], ['ultra', 'Ultra'], ['eigen', 'Eigene Werte']], 'Automatisch misst die Bildrate und passt Auflösung, Funken und Rauch an deinen Computer an'),
    { ...wahl('aufloesung', 'Auflösung', 1080, [[432, '432p'], [540, '540p'], [720, '720p'], [900, '900p'], [1080, '1080p'], [1440, '1440p'], [1800, '1800p']]), wenn: eigen }, { ...regler('teilchen', 'Funken und Rauch', 1, 0.2, 1), wenn: eigen },
    wahl('fps', 'Bilder pro Sekunde', 60, [[30, '30'], [60, '60'], [120, '120']]), an('fpsAnzeige', 'Bildrate anzeigen', false)] },
  { id: 'ton', name: 'Ton', felder: [regler('sfx', 'Explosionen', 0.9, 0, 1.2, 0.01), regler('bass', 'Wumms', 0.6, 0, 1, 0.01), regler('music', 'Musik', 0.75, 0, 1.2, 0.01), an('umgebung', 'Umgebung', true, 'Zuschauer, Vögel und Autoalarme, die auf das Feuerwerk reagieren'), regler('umgLaut', 'Lautstärke der Umgebung', 1, 0, 2)] },
  { id: 'show', name: 'Show', felder: [an('komo', 'Auto-Show darf den Komodo zünden', true), an('live3d', 'Live-3D im Studio', false, 'Aus: schlanke Vorschau, spart Leistung. Ein: volles 3D beim Abspielen'), an('monitor3d', 'Monitor im Schnittplatz in 3D', true), an('ansageMit', 'Ansagen in der Show speichern', true)] },
];
export const FELDER = new Map(REITER.flatMap((r) => r.felder).map((f) => [f.k, f]));
export const VORGABE = Object.fromEntries([...FELDER].map(([k, f]) => [k, f.std]));
/** Gespeicherte Werte prüfen: Unbekanntes und Unsinn fällt auf die Vorgabe zurück */
export function pruefe(roh) { const o = { lang: roh?.lang === 'de' ? 'de' : 'en' }; for (const [k, f] of FELDER) { const v = roh?.[k]; o[k] = f.typ === 'an' ? (typeof v === 'boolean' ? v : f.std) : f.typ === 'wahl' ? (f.werte.some(([w]) => w === v) ? v : f.std) : Number.isFinite(v) ? Math.min(f.max, Math.max(f.min, v)) : f.std; } return o; }

export const el = (tag, p = {}, ...kinder) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) if (k in e && k !== 'role') e[k] = v; else e.setAttribute(k, v); e.append(...kinder.filter((x) => x != null && x !== false)); return e; };
export class Fenster {
  /** api: { opt, setze(k, v), status() → Text } */
  constructor(wurzel, api) { this.w = wurzel; this.api = api; this.reiter = 'kamera'; this.baue(); }
  get offen() { return !this.w.hidden; }
  baue() {
    const R = REITER.find((r) => r.id === this.reiter) || REITER[0], { opt } = this.api; this.zeilen = new Map();
    const tabs = el('div', { className: 'set-tabs', role: 'tablist' }, ...REITER.map((r) => { const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(r === R), textContent: T(r.name) }); b.dataset.r = r.id; b.tabIndex = r === R ? 0 : -1; b.onclick = () => this.zeige(r.id); return b; }));
    tabs.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = REITER.indexOf(R); this.zeige(REITER[(i + d + REITER.length) % REITER.length].id); };
    const seite = el('div', { className: 'set-seite', role: 'tabpanel', 'aria-label': T(R.name) }, ...R.felder.map((f) => this.zeile(f)));
    if (R.id === 'qualitaet') { this.stand = el('p', { className: 'set-stand' }); seite.append(this.stand); } else this.stand = null;
    if (R.id === 'show') for (const t of HILFE) seite.append(el('p', { textContent: T(t) }));
    seite.append(el('button', { type: 'button', className: 'set-zurueck', textContent: T('Diese Seite zurücksetzen'), onclick: () => { for (const f of R.felder) this.api.setze(f.k, f.std); } }));
    this.w.replaceChildren(tabs, seite); for (const f of R.felder) this.zeigeWert(f.k); this.takt();
  }
  zeige(id) { this.reiter = id; this.baue(); this.w.querySelector(`[data-r="${id}"]`).focus(); this.w.scrollTop = 0; }
  zeile(f) {
    const { api } = this, id = 'set-' + f.k, kopf = (x) => el('span', { className: 'set-name' }, el('span', { textContent: T(f.label) }), x); let z, ein;
    if (f.typ === 'an') { ein = el('input', { type: 'checkbox', role: 'switch', id }); ein.onchange = () => api.setze(f.k, ein.checked); z = el('label', { className: 'set-an' }, el('span', { textContent: T(f.label) }), ein); }
    else if (f.typ === 'wahl') { ein = el('select', { id }, ...f.werte.map(([, l], i) => el('option', { value: String(i), textContent: T(l) }))); ein.onchange = () => { api.setze(f.k, f.werte[+ein.value][0]); }; z = el('label', { className: 'set-wahl' }, el('span', { textContent: T(f.label) }), ein); }
    else { const aus = el('output'); ein = el('input', { type: 'range', id, min: f.min, max: f.max, step: f.step }); ein.oninput = () => api.setze(f.k, +ein.value); z = el('label', { className: 'set-regler' }, kopf(aus), ein); z.aus = aus; z.title = T('Doppelklick setzt zurück'); ein.ondblclick = () => api.setze(f.k, f.std); }
    const box = el('div', { className: 'set-zeile' }, z, f.hinweis ? el('small', { textContent: T(f.hinweis) }) : null); this.zeilen.set(f.k, { f, z, ein, box }); return box;
  }
  /** Ein Wert hat sich geändert, egal wo: Anzeige nachziehen */
  zeigeWert(k) {
    const q = this.zeilen.get(k), { opt } = this.api; if (q) { const v = opt[k], { f, ein } = q; if (f.typ === 'an') ein.checked = v; else if (f.typ === 'wahl') ein.value = String(f.werte.findIndex(([w]) => w === v)); else { if (+ein.value !== v) ein.value = v; q.z.aus.textContent = f.fmt(v); ein.setAttribute('aria-valuetext', f.fmt(v)); } }
    for (const { f, box } of this.zeilen.values()) if (f.wenn) box.hidden = !f.wenn(opt);
  }
  takt() { if (this.stand && this.offen) this.stand.textContent = this.api.status(); }
}
export const HILFE = [
  'Tasten: Raketen 1–0, Q, W … · Komodo K · Shift + Taste zündet sofort am Himmel · Leertaste Musik · C Kamera · O Stadt dunkel · H Vollbild ohne Anzeigen, zurück mit Escape · . halten für Ansagen · Cmd+Z oder Strg+Z macht rückgängig',
  'Klänge: „Whistling Rocket Firework 5th Nov 2013“ von crosbychris und „Fireworks, single, large, distant, long echo“ von Dan_AudioFile (freesound.org, CC BY 4.0, bearbeitet), The Designer’s Choice Fireworks von Nicholas Judy, außerdem qubodup und rubberduck (CC0).',
  'Umgebung (freesound.org, zugeschnitten und gefiltert): Zuschauer „240730_220854_FR_Crowd_outdoor“ und Autoalarm „260222_093528_FR_Car_alarm_in_calm_street“ von kevp888, „take-off 5000 starlings“ von klankbeeld, „pigeons_wings“ von Zabuhailo, „Car Alarm, Distant, A“ von InspectorJ (alle CC BY 4.0), „CarAlarm“ von Jlew (CC BY 3.0), Jubel und Staunen von FoolBoyMedia, deleted_user_2104797, CHallSmith, HowardV und dreamstobecome (CC0).',
  'Stadtkulisse: „Lower Manhattan from Brooklyn May 2015 panorama“ von King of Hearts, Wikimedia Commons, CC BY-SA 3.0, freigestellt und farblich angepasst.'];
