// Erschütterung der Kamera durch Knalle. Sie schaukelt sich nicht auf: Der stärkste Stoß zählt, nicht die Summe, und an Dauerfeuer gewöhnt man sich schnell.
export class Erschuetterung {
  constructor() { this.neu(); }
  neu() { this.wert = 0; this.gewohnt = 0; }
  /** a = Stärke eines einzelnen Knalls (0 … 1). Ein einzelner großer Knall ist spürbar, der zwanzigste in Folge fast nicht mehr */
  stoss(a, einmalig = false) { const s = einmalig ? Math.min(0.8, a) : Math.min(0.5, a) / (1 + 0.9 * this.gewohnt); this.wert = Math.max(this.wert, s); if (!einmalig) this.gewohnt = Math.min(8, this.gewohnt + 2 * Math.min(0.5, a)); }
  schritt(dt) { const w = this.wert; this.wert = Math.max(0, w - dt * 0.75); this.gewohnt *= Math.exp(-dt / 3.5); return w * w; }
}
