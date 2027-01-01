// Bildqualität: feste Stufen und eine Automatik, die an der gemessenen Bildrate eine Leiter hinauf- und hinuntersteigt. Reine Logik, auch in Node prüfbar.
// hoehe = höchste Bildhöhe in Pixeln, teilchen = Anteil der Funken und Rauchfäden, wasser = Proben der Spiegelung, schatten = Lichter mit Häuserschatten, reserve = ab wann ein voller Himmel ausgedünnt wird
export const LEITER = [
  { hoehe: 432, teilchen: 0.25, wasser: 6, schatten: 0, reserve: 1 }, { hoehe: 540, teilchen: 0.35, wasser: 8, schatten: 0, reserve: 1 }, { hoehe: 660, teilchen: 0.5, wasser: 10, schatten: 1, reserve: 1 },
  { hoehe: 780, teilchen: 0.65, wasser: 12, schatten: 2, reserve: 1 }, { hoehe: 920, teilchen: 0.8, wasser: 15, schatten: 3, reserve: 1 }, { hoehe: 1080, teilchen: 1, wasser: 18, schatten: 4, reserve: 1 }];
export const STUFEN = { niedrig: LEITER[1], mittel: { hoehe: 720, teilchen: 0.6, wasser: 12, schatten: 2, reserve: 1 }, hoch: LEITER[5], ultra: { hoehe: 1800, teilchen: 1, wasser: 24, schatten: 4, reserve: 2 } };
/** Werte für die gewählte Einstellung. opt = { qualitaet, aufloesung, teilchen }, stufe = Sprosse der Automatik */
export function werte(opt, stufe) {
  if (opt.qualitaet === 'eigen') { const k = opt.teilchen; return { hoehe: opt.aufloesung, teilchen: k, wasser: Math.round(6 + 12 * k), schatten: Math.round(4 * k), reserve: 1 }; }
  return STUFEN[opt.qualitaet] || LEITER[stufe];
}
export class Automatik {
  constructor(stufe = LEITER.length - 1) { this.stufe = Math.min(LEITER.length - 1, Math.max(0, Number.isInteger(stufe) ? stufe : LEITER.length - 1)); this.uhr = 0; this.sperre = 8000; this.ab = -1e9; this.auf = -1e9; this.leeren(); }
  leeren() { this.summe = 0; this.D = []; this.gut = this.schlecht = 0; }
  /** d = Dauer des letzten Bildes, ziel = angestrebte Dauer (ms). Rückgabe: true, wenn sich die Stufe geändert hat */
  messe(d, ziel) {
    if (!(d > 0) || d > 400) { this.summe = 0; this.D = []; return false; } // Fenster war verdeckt oder es wurde geladen
    this.uhr += d; this.summe += d; this.D.push(d); if (this.summe < 1000) return false; const D = this.D.sort((a, b) => a - b), m = D[Math.floor(D.length * 0.6)]; this.summe = 0; this.D = []; // einzelne Ruckler beim Laden zählen nicht, nur anhaltend langsame Bilder
    if (m > ziel * 1.2) { this.gut = 0; if (++this.schlecht < 2 || !this.stufe) return false; this.schlecht = 0; if (this.uhr - this.auf < 12000) this.sperre = Math.min(240000, this.sperre * 2); /* höher war zu viel: nächstes Mal länger warten */ this.stufe = Math.max(0, this.stufe - (m > ziel * 1.9 ? 2 : 1)); this.ab = this.uhr; return true; }
    this.schlecht = 0; if (m < ziel * 1.07) { if (++this.gut >= 5 && this.stufe < LEITER.length - 1 && this.uhr - this.ab > this.sperre) { this.stufe++; this.gut = 0; this.auf = this.uhr; return true; } } else this.gut = 0; return false;
  }
}
/** Angestrebte Bilddauer: gewünschte Bildrate, aber nie schneller, als der Bildschirm anzeigen kann */
export const zielDauer = (fps, anzeige) => Math.max(1000 / fps, Math.min(34, anzeige));
/** Ab wann das nächste Bild gerechnet wird; halbes Anzeigeintervall Luft, damit kein Bild wegen Messfehlern ausfällt */
export const bereit = (d, fps, anzeige) => d >= 1000 / fps - anzeige * 0.45;
/** Bildwiederholrate des Bildschirms im Leerlauf messen (Dauer eines Bildes in ms) */
export function messeAnzeige(raf, bilder = 30) { return new Promise((ok) => { const D = []; let alt = 0; const s = (ms) => { if (alt) D.push(ms - alt); alt = ms; if (D.length < bilder) return raf(s); D.sort((a, b) => a - b); ok(Math.min(34, Math.max(4, D[Math.floor(D.length * 0.3)]))); }; raf(s); setTimeout(() => ok(16.7), 3000); }); }
