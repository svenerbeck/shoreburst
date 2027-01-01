// Eigenes Demo-Stück (128 BPM, 60 s) mit Aufbau und Drop – lizenzfrei, weil selbst erzeugt.
import { writeFileSync, mkdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const SR = 44100, BPM = 128, B = 60 / BPM, OFF = 0.35; const N = SR * 60 | 0, L = new Float32Array(N), R = new Float32Array(N);
let s = 9; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2147483648 - 1);
const put = (t, d, f, g = 1, pan = 0) => { const o = (OFF + t) * SR | 0; for (let i = 0; i < d * SR && o + i < N; i++) { const v = f(i / SR) * g; L[o + i] += v * (1 - Math.max(0, pan)); R[o + i] += v * (1 + Math.min(0, pan)); } };
const E = Math.exp, S = Math.sin, T = 2 * Math.PI, note = (m) => 440 * 2 ** ((m - 69) / 12);
const kick = (t, g = 1) => { let p = 0; put(t, 0.35, (x) => { p += T * (46 + 170 * E(-x / 0.028)) / SR; return Math.tanh(S(p) * 1.8) * E(-x / 0.16) + rnd() * E(-x / 0.002) * 0.4; }, 0.85 * g); };
const clap = (t) => { let y = 0; put(t, 0.25, (x) => { const n = rnd(); y += 0.5 * (n - y); return (n - y) * (E(-x / 0.07) + (x < 0.03 ? 0.6 * E(-((x % 0.01)) / 0.003) : 0)); }, 0.42); };
const hat = (t, g) => { let y = 0; put(t, 0.06, (x) => { const n = rnd(); y += 0.75 * (n - y); return (n - y) * E(-x / 0.018); }, g, 0.25); };
const saw = (t, d, m, g, cut, pan = 0) => { const f = note(m); let l = 0, l2 = 0, p1 = Math.abs(rnd()), p2 = Math.abs(rnd()); put(t, d, (x) => { p1 = (p1 + f * 1.004 / SR) % 1; p2 = (p2 + f * 0.996 / SR) % 1; const k = Math.min(0.9, cut(x) * T / SR); l += k * (p1 + p2 - 1 - l); l2 += k * (l - l2); return l2 * Math.min(1, x * 200) * Math.min(1, (d - x) * 40); }, g, pan); };
const CH = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]], bars = 31;
for (let b = 0; b < bars; b++) { const c = CH[b % 4], t = b * 4 * B, intro = b < 8, build = b >= 8 && b < 12, drop = b >= 12 && b < 20, brk = b >= 20 && b < 24, d2 = b >= 24;
  if (!drop && !d2) c.forEach((m, i) => saw(t, 4 * B, m + 12, 0.07, () => 500 + (build ? (b - 8) * 700 : 250 * (b % 4)), (i - 1) * 0.4));
  for (let q = 0; q < 4; q++) { const k = t + q * B; if (drop || d2 || (intro && b >= 4)) { kick(k, intro ? 0.7 : 1.05); if (q % 2) clap(k); } if (build) { const n = b < 10 ? 1 : b < 11 ? 2 : 4; if (!(b === 11 && q === 3)) for (let i = 0; i < n; i++) clap(k + i * B / n); }
    if (!brk) for (let i = 0; i < 4; i++) hat(k + i * B / 4, i === 2 ? 0.3 : 0.12);
    if (drop || d2) { for (let i = 1; i < 4; i++) saw(k + i * B / 4, B / 4.4, c[0] - 24, 0.5, (x) => 220 + 1400 * E(-x / 0.05)); const mel = [0, 2, 1, 2, 0, 1, 2, 2]; for (let i = 0; i < 2; i++) c.forEach((m) => saw(k + i * B / 2 + (i ? B / 8 : 0), B / 3, m + 12 + (mel[(q * 2 + i) % 8] === 2 ? 12 : 0), 0.13, (x) => 5200 * E(-x / 0.12) + 400, (rnd()) * 0.4)); } } }
{ let y = 0; const t0 = 8 * 4 * B, d = 15 * B; put(t0, d, (x) => { const n = rnd(); y += (0.02 + 0.6 * x / d) * (n - y); return (n - y) * (x / d) ** 2; }, 0.35); }
let m = 0; for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * 1.2); R[i] = Math.tanh(R[i] * 1.2); m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); }
const b = Buffer.alloc(44 + N * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { b.writeInt16LE(L[i] / m * 30000 | 0, 44 + i * 4); b.writeInt16LE(R[i] / m * 30000 | 0, 46 + i * 4); }
writeFileSync(new URL('../public/sounds/demo.wav', import.meta.url), b);
