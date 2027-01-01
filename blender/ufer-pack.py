# Packt die Rundblicke: je drei Lichtquellen in ein RGB-Bild (Wurzel-kodiert), dazu Deckkraft und Stadtlicht
import bpy, sys, os, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; I, O = A[0], A[1]; os.makedirs(O, exist_ok=True)
def lade(n):
    p = os.path.join(I, f'{n:02}.exr')
    if not os.path.exists(p): return None
    m = bpy.data.images.load(p); w, h = m.size; a = np.empty(w * h * 4, np.float32); m.pixels.foreach_get(a); bpy.data.images.remove(m); return a.reshape(h, w, 4)
def speichere(n, x):
    h, w = x.shape[:2]; m = bpy.data.images.new(n, w, h, alpha=False, float_buffer=False); m.colorspace_settings.name = 'Non-Color'; y = np.ones((h, w, 4), np.float32); y[..., :3] = np.clip(x, 0, 1); m.pixels.foreach_set(y.ravel()); m.filepath_raw = os.path.join(O, n + '.png'); m.file_format = 'PNG'; m.save(); print('BILD', n, w, h)
B = [lade(i) for i in range(11)]; ref = next(b for b in B if b is not None); Z = np.zeros(ref.shape[:2], np.float32); lum = [Z if b is None else b[..., :3] @ np.array([.3, .59, .11], np.float32) for b in B]; mx = max(float(np.percentile(l[ref[..., 3] > .5], 97.5)) for l in lum[:10]); print('MAX', mx)
wz = lambda l: np.sqrt(np.clip(l / mx, 0, 1)); st = B[10] if B[10] is not None else ref * 0; ms = float(np.percentile(st[..., :3], 99.7)) + 1e-6
for k in range(3): speichere(f'ufer{k}', np.stack([wz(lum[k * 3 + j]) for j in range(3)], -1))
speichere('ufer3', np.stack([wz(lum[9]), ref[..., 3], Z], -1)); speichere('ufer4', np.sqrt(np.clip(st[..., :3] / ms, 0, 1)))
if len(A) > 2: v = [np.sqrt(np.clip(b[..., :3] / mx, 0, 1)) for b in B if b is not None]; speichere('vorschau', np.concatenate(v[::-1], 0))
