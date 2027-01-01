// Führung beim ersten Start: hebt nacheinander hervor, was man tun kann. Alles bleibt dabei bedienbar, überspringen geht jederzeit.
import { T, beiWechsel } from './sprache.js'; import { el } from './einstellungen.js';
export const TOUREN = {
  start: [
    ['#ablage', 'Zünde deine erste Rakete', 'Klick auf eine Rakete oder drück die 1. Jede Taste zündet eine andere, der große rote Knopf die größte.'],
    ['#arten', 'Nach Art sortieren', 'Mit diesen Zeichen siehst du nur Raketen, Kugelbomben, Fontänen, Kometen oder deine eigenen.'],
    ['[data-neu=text]', 'Eigener Text, eigenes Bild', 'Schreib einen Namen in den Himmel, zeichne etwas oder lade ein Foto. Daraus wird eine Rakete.'],
    ['.bar.tl', 'Ansicht, Ort und Licht', 'Schau als Zuschauer, Drohne oder von der Dachterrasse zu. Wechsle zwischen See und Manhattan und schalte die Lichter aus.'],
    ['#bMusic', 'Musik dazu', 'Lade ein Lied, und die Beats werden erkannt. Daraus entsteht auf Wunsch von selbst eine ganze Show.'],
    ['#bRec', 'Live aufnehmen', 'Ist der rote Punkt an, landet jede Zündung sofort auf der Zeitleiste.'],
    ['#tlGross', 'Der große Editor', 'Hier wird die Zeitleiste bildschirmfüllend: Raketen schieben, Kameras schneiden, Kommentare sprechen.'],
    ['#bExport', 'Als Video speichern', 'Jedes Bild wird einzeln in voller Qualität gerechnet, bis 4K. Das klappt auch auf langsamen Computern.'],
    ['#bProj', 'Projekt sichern', 'Gib der Show einen Namen, danach wird alles automatisch gespeichert. Mit dem Fragezeichen startest du diese Führung neu.']],
  editor: [
    ['.wk-bin', 'Alles zum Reinziehen', 'Zieh Raketen von hier auf die Zeitleiste oder in den Plan daneben.'],
    ['.wk-mitte', 'Feinheiten einstellen', 'Wähl eine Rakete aus und ändere hier Ort, Höhe, Farbe und Geschwindigkeit. Das kleine i erklärt jeden Regler.'],
    ['#spuren', 'Raketen, Kameras, Sprecher', 'Beim Kamera-Zeichen siehst du alle sechs Kameras gleichzeitig. Mit 1 bis 6 schneidest du beim Abspielen um.'],
    ['.wk-mon', 'Dein Monitor', 'So sieht die Show an dieser Stelle aus, in 3D oder schlank für langsame Computer.'],
    ['.wk-feld', 'Zeitleiste und Schleife', 'Zieh oben im Lineal einen Bereich auf, dann wiederholt Play genau diesen. Links klappst du Spuren ein und aus.']] };
let F = null; const merk = (k, v) => { try { return v === undefined ? localStorage.getItem('fw.tour.' + k) : localStorage.setItem('fw.tour.' + k, v); } catch { return '1'; } };
export const warSchon = (k) => merk(k) === '1';
export function fuehre(name) {
  F?.ende(); const S = TOUREN[name].filter(([q]) => document.querySelector(q)), vorher = document.activeElement; let i = 0; const loch = el('div', { className: 'fu-loch' }), karte = el('section', { className: 'fu-karte', role: 'dialog', 'aria-label': T('Führung') }); document.body.append(loch, karte);
  const ende = () => { merk(name, '1'); loch.remove(); karte.remove(); removeEventListener('resize', platz); clearInterval(takt); F = null; if (vorher?.isConnected && vorher !== document.body) vorher.focus({ preventScroll: true }); }, geh = (n) => { if (n >= S.length) return ende(); i = Math.max(0, n); baue(); };
  const platz = () => {
    const z = document.querySelector(S[i][0]); if (!z || !z.getClientRects().length) { loch.hidden = true; karte.style.left = `${(innerWidth - karte.offsetWidth) / 2}px`; karte.style.top = `${(innerHeight - karte.offsetHeight) / 2}px`; return; } loch.hidden = false; const r = z.getBoundingClientRect(), x = Math.max(4, r.left - 6), y = Math.max(4, r.top - 6), b = Math.min(innerWidth - 4, r.right + 6), u = Math.min(innerHeight - 4, r.bottom + 6), w = karte.offsetWidth, h = karte.offsetHeight; Object.assign(loch.style, { left: x + 'px', top: y + 'px', width: b - x + 'px', height: u - y + 'px' });
    const L = [[x, u + 12], [x, y - h - 12], [b + 12, y], [x - w - 12, y], [(x + b - w) / 2, (y + u - h) / 2]], passt = ([a, c]) => c >= 8 && c + h <= innerHeight - 8 && (a >= 8 || a === x) && a + w <= innerWidth - 8 || (a === x && c >= 8 && c + h <= innerHeight - 8), [a, c] = L.find(passt) || L[4]; karte.style.left = Math.max(8, Math.min(innerWidth - w - 8, a)) + 'px'; karte.style.top = Math.max(8, Math.min(innerHeight - h - 8, c)) + 'px'; };
  const baue = (fokus = true) => { const [q, titel, text] = S[i]; document.querySelector(q)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); const kn = (t, f, c = '') => el('button', { type: 'button', className: c, textContent: T(t), onclick: f }), weiter = kn(i === S.length - 1 ? 'Fertig' : 'Weiter', () => geh(i + 1), 'st-haupt'); karte.replaceChildren(el('small', { textContent: T('{n} von {m}', { n: i + 1, m: S.length }) }), el('h2', { textContent: T(titel) }), el('p', { textContent: T(text) }), el('div', { className: 'fu-knoepfe' }, i < S.length - 1 && kn('Überspringen', ende, 'fu-weg'), el('span', {}), i > 0 && kn('Zurück', () => geh(i - 1)), weiter)); platz(); if (fokus) weiter.focus({ preventScroll: true }); };
  // Raketentasten bleiben scharf, nur die Bedienung der Karte gehört der Karte
  karte.addEventListener('keydown', (e) => { const k = { Escape: ende, ArrowRight: () => geh(i + 1), ArrowLeft: () => geh(i - 1) }[e.key]; if (k) { e.preventDefault(); k(); } if (k || e.key === ' ' || e.key === 'Enter') e.stopPropagation(); }); const takt = setInterval(platz, 400); addEventListener('resize', platz); F = { ende, neu: () => baue(false) }; baue();
}
beiWechsel(() => F?.neu()); export const beende = () => F?.ende();
