// Sprache der Oberfläche. Im Quelltext stehen die deutschen Texte als Schlüssel, die englischen in woerter.js; index.html ist auf Englisch geschrieben.
import { EN } from './woerter.js';
export const SPRACHEN = { en: 'English', de: 'Deutsch' };
export const ZURUECK = new Map(Object.entries(EN).map(([de, en]) => [en, de]).reverse());
let lang = 'en'; const horcher = new Set(), gemerkt = new Map(); let statisch = null;
export const sprache = () => lang;
const fuelle = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s);
/** Übersetzt einen deutschen Text; Unbekanntes (etwa selbst vergebene Namen) bleibt, wie es ist */
export const T = (de, v) => fuelle(lang === 'de' ? de : Object.hasOwn(EN, de) ? EN[de] : de, v);
/** Meldungen des lokalen Servers: Satz und angehängter Hinweis werden einzeln übersetzt */
const HINWEIS = ' Du kannst stattdessen eine Audiodatei laden.';
export const TM = (m) => { m = String(m ?? ''); return m.endsWith(HINWEIS) ? T(m.slice(0, -HINWEIS.length)) + ' ' + T(HINWEIS.trim()) : T(m); };
export const zahl = (v, d = 0) => v.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** Text setzen, der beim Umschalten der Sprache mitwechselt, solange ihn niemand ersetzt */
export function setze(el, de, v) { el.textContent = T(de, v); gemerkt.set(el, { de, v, war: el.textContent }); }
function sammle(wurzel) {
  const L = [], w = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.currentNode; n; n = w.nextNode()) {
    if (n.nodeType === 3) { const t = n.data.trim(), de = ZURUECK.get(t); if (de && !n.parentElement.closest('script,style,[data-fest]')) { const [a, b] = n.data.split(t); L.push(() => { n.data = a + T(de) + b; }); } }
    else for (const a of ['title', 'aria-label', 'placeholder']) { const de = ZURUECK.get(n.getAttribute?.(a)); if (de) L.push(() => n.setAttribute(a, T(de))); }
  } return L;
}
export const beiWechsel = (fn) => { horcher.add(fn); };
export function setzeSprache(l) {
  lang = Object.hasOwn(SPRACHEN, l) ? l : 'en'; statisch ??= sammle(document.body); document.documentElement.lang = lang; document.title = 'Shoreburst'; for (const f of statisch) f();
  for (const [el, m] of gemerkt) { if (!el.isConnected || el.textContent !== m.war) gemerkt.delete(el); else setze(el, m.de, m.v); }
  for (const f of horcher) f(lang);
}
