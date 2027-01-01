# Legt zu jedem Gebäude im Stadtfoto Wandrichtung, Entfernung und Material an, damit das Spiel echtes Licht auf Stein und Glas rechnen kann.
# Aufruf (Blenders Python wegen numpy): <Blender>/Contents/Resources/5.2/python/bin/python3.13 blender/stadt-form.py <ffmpeg> <stadt.webp> <ausgabeordner>
# stadt-form.png: R Wandrichtung (0..1 = -90..90 Grad), G Entfernung (0..1 = 600..1800 m), B Kennung | stadt-stoff.png: R Helligkeit der Wand, G Glas, B Glasturm
import sys, subprocess, numpy as np
FF, SRC, OUT = sys.argv[1:4]; W, H = 8192, 1871; SX, SY = W / 8192, H / 1871
raw = subprocess.run([FF, '-v', 'error', '-i', SRC, '-vf', f'scale={W}:{H}:flags=area,format=rgba', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
P = np.frombuffer(raw, np.uint8).reshape(H, W, 4).astype(np.float32) / 255; lum = (P[..., :3] @ np.array([.3, .59, .11], np.float32))
yaw = np.zeros((H, W), np.float32); dep = np.full((H, W), 780, np.float32); gl = np.full((H, W), .1, np.float32); idn = np.zeros((H, W), np.float32); seg = np.zeros((H, W), np.int32)
yy, xx = np.mgrid[0:H, 0:W]; n = 0; ecken = {}
def flaeche(ab, pts, y, d, g):
    """Vieleck in Pixeln des Abschnitts ab (0-4), von hinten nach vorn gemalt"""
    global n; n += 1; q = [((x + 150 + 1600 * ab) * SX, (v + 371) * SY) for x, v in pts]; x0, x1 = int(min(p[0] for p in q)), int(max(p[0] for p in q)) + 2; v0, v1 = max(0, int(min(p[1] for p in q))), min(H, int(max(p[1] for p in q)) + 2); x0 = max(0, x0); x1 = min(W, x1)
    X, Y = xx[v0:v1, x0:x1] + .5, yy[v0:v1, x0:x1] + .5; m = np.zeros(X.shape, bool)
    for (ax, ay), (bx, by) in zip(q, q[1:] + q[:1]):
        if ay != by: m ^= ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay) + ax)
    for a, w in ((yaw, y), (dep, d), (gl, g), (idn, (n * 0.618) % 1), (seg, n)): a[v0:v1, x0:x1][m] = w
def wand(ab, x0, t0, x1, t1, unten, y, d, g):
    ecken[n + 1] = (x0 + 150 + 1600 * ab, t0 + 357, x1 + 150 + 1600 * ab, t1 + 357, unten + 371); flaeche(ab, [(x0, t0 - 14), (x1, t1 - 14), (x1, unten), (x0, unten)], y, d, g)
B = 1440
L = [  # Abschnitt, links, oben, rechts, oben, unten, Richtung, Entfernung, Glas
 # ganz hinten
 (2, 535, 365, 640, 365, 900, -20, 1700, 1), (2, 640, 365, 706, 375, 900, 25, 1700, 1), (2, 600, 30, 642, 30, 365, 0, 1700, 0),
 (2, 58, 530, 78, 530, 1000, -50, 1600, .95), (2, 78, 530, 248, 540, 1000, 8, 1600, .95), (2, 1246, 600, 1300, 600, 1100, -22, 1500, .5), (2, 1300, 600, 1360, 600, 1100, 22, 1500, .5),
 (2, 1370, 770, 1395, 760, 1140, -30, 1450, .1), (2, 1395, 690, 1440, 690, 1140, 0, 1450, .1), (2, 1440, 770, 1473, 780, 1140, 35, 1450, .1),
 (1, 1196, 60, 1250, 60, 800, -15, 1350, 0), (1, 1250, 250, 1352, 385, 800, 25, 1350, .15), (1, 378, 460, 485, 460, 900, -8, 1300, .1), (1, 485, 480, 502, 520, 900, 50, 1300, .1),
 (3, 958, 912, 1045, 912, 1100, 0, 1300, .7), (3, 1108, 928, 1396, 935, 1330, 4, 1250, .3), (4, 226, 975, 372, 970, 1300, -8, 1400, .1), (4, 372, 970, 446, 980, 1300, 32, 1400, .1),
 (2, 160, 680, 300, 680, 900, 0, 1250, .6), (3, 490, 1138, 577, 1138, 1330, 12, 1200, .3), (2, 1135, 806, 1217, 806, 1200, 10, 1200, .1),
 # mittlere Reihe
 (1, 1448, 388, 1592, 388, 1300, -6, 1150, .6), (1, 1592, 388, 1624, 440, 1300, 55, 1150, .5), (3, 850, 1000, 1010, 1000, 1330, -25, 1150, .1), (3, 1010, 830, 1140, 830, 1360, 0, 1150, .05), (3, 985, 1080, 1100, 1070, 1360, -10, 1150, .1), (3, 1100, 1070, 1236, 1090, 1360, 32, 1150, .1),
 (3, 32, 408, 50, 408, 1360, -58, 1100, .45), (3, 50, 408, 118, 410, 1360, -12, 1100, .45), (3, 118, 410, 214, 415, 1360, 16, 1100, .45),
 (1, 846, 395, 1040, 395, 1100, 6, 1100, .45), (2, 392, 705, 514, 705, 1000, 5, 1100, .4), (2, 1190, 912, 1262, 912, 1200, -5, 1100, .1), (2, 1460, 1000, 1546, 1025, 1200, 8, 1100, .1), (1, 205, 798, 380, 798, 900, 0, 1100, .2), (4, 1118, 1270, 1275, 1270, 1410, -8, 1100, .1), (4, 1275, 1245, 1530, 1245, 1410, 10, 1100, .1), (0, 585, 890, 614, 890, B, 0, 1100, .3),
 (1, 1475, 783, 1582, 783, 1050, 10, 1050, .15), (0, 238, 735, 318, 685, 1150, -48, 1000, .5), (0, 318, 685, 490, 698, 1150, 25, 1000, .45), (0, 1108, 922, 1254, 890, 1200, -10, 1000, .15), (1, 403, 735, 450, 722, 1000, -45, 1000, .1), (1, 450, 722, 640, 722, 1000, 12, 1000, .1), (1, 1622, 665, 1670, 665, B, 0, 1000, .7), (2, 500, 800, 552, 800, B, 5, 1000, .1),
 (1, 1428, 1005, 1590, 1005, B, -5, 900, .1), (1, 1590, 1060, 1670, 1060, B, 20, 900, .1), (1, 1425, 1110, 1510, 1140, B, 30, 860, .3), (2, 1160, 1110, 1300, 1080, 1400, -20, 900, .1), (2, 1300, 1060, 1610, 1170, 1400, 8, 900, .15), (1, 850, 815, 885, 815, B, -30, 900, .7), (1, 885, 815, 958, 830, B, 30, 900, .7), (2, 1100, 862, 1162, 862, 1400, 15, 900, .15),
 (3, 153, 1060, 180, 1050, 1340, -45, 900, .15), (3, 180, 1050, 327, 1075, 1340, 12, 900, .15), (3, 327, 1145, 357, 1145, 1340, 0, 950, .1), (3, 355, 1105, 385, 1105, 1360, -40, 900, .15), (3, 385, 1105, 490, 1130, 1360, 15, 900, .15), (3, 683, 1095, 830, 1080, 1330, -15, 880, .15), (3, 830, 1070, 864, 1070, 1330, 45, 880, .15), (3, 864, 1090, 984, 1100, 1330, 5, 880, .15),
 (3, 1394, 725, 1500, 718, 1330, -12, 900, .1), (3, 1500, 718, 1600, 718, 1330, -12, 900, .1), (4, -2, 672, 95, 680, 1300, 28, 900, 0), (4, 95, 745, 118, 745, 1300, 58, 900, .3),
 # vorderste Reihe
 (2, 85, 795, 160, 795, 1400, -6, 820, .5), (2, 160, 740, 342, 738, 1400, -6, 820, .5), (2, 342, 738, 406, 738, 1400, 28, 820, .92), (2, 406, 800, 446, 800, 1400, 52, 820, .3), (2, 434, 900, 505, 898, 1420, -4, 850, .45), (2, 505, 898, 537, 930, 1420, 50, 850, .4), (2, 986, 808, 1076, 805, 1400, -5, 850, .6), (2, 1076, 805, 1101, 820, 1400, 50, 850, .5),
 (0, 323, 805, 428, 770, B, -48, 850, .35), (0, 428, 770, 590, 772, B, 22, 850, .4), (1, 450, 965, 520, 990, B, 5, 850, .1), (0, 147, 1210, 215, 1195, B, -50, 800, .4), (0, 215, 1150, 326, 1150, B, 25, 800, .3),
 (0, 1290, 495, 1385, 495, 1390, -38, 800, .5), (0, 1252, 770, 1385, 770, 1390, -38, 800, .5), (0, 1385, 495, 1530, 495, 1390, 0, 800, .6), (0, 1530, 495, 1572, 520, 1390, 42, 800, .5), (0, 1530, 770, 1598, 770, 1390, 42, 800, .5),
 (1, 670, 660, 805, 655, B, -8, 800, .1), (1, 805, 655, 820, 670, B, 48, 800, .1), (1, 620, 770, 825, 768, B, -8, 800, .1), (1, 825, 768, 846, 775, B, 48, 800, .1), (1, 588, 832, 835, 825, B, -8, 800, .1), (1, 835, 825, 872, 835, B, 48, 800, .1), (1, 553, 945, 850, 940, B, -8, 800, .1), (1, 850, 940, 898, 955, B, 48, 800, .1), (1, 524, 1062, 882, 1050, B, -8, 800, .1), (1, 882, 1050, 926, 1070, B, 48, 800, .1),
 (1, 1336, 680, 1414, 680, B, -5, 800, .4), (1, 1414, 680, 1429, 690, B, 52, 800, .4), (0, 1008, 1160, 1242, 1150, 1400, 6, 780, .35), (2, 43, 868, 108, 868, 1300, -3, 780, 0), (2, 108, 868, 123, 880, 1300, 50, 780, 0),
 (1, -42, 868, 320, 848, B, -14, 780, .78), (1, 320, 848, 449, 880, B, 48, 780, .7), (2, 551, 692, 690, 660, 1410, -14, 780, .35), (2, 690, 652, 835, 652, 1410, 0, 780, .35), (2, 835, 660, 952, 685, 1410, 14, 780, .35), (2, 952, 685, 987, 690, 1410, 52, 780, .4),
 (1, 960, 440, 1055, 390, 1425, -40, 760, .96), (1, 1040, 320, 1240, 320, 1425, 10, 760, .96), (1, 1055, 392, 1316, 405, 1425, 10, 760, .96), (1, 1316, 405, 1338, 420, 1425, 46, 760, .96),
 (0, 611, 456, 800, 424, B, -44, 750, .55), (0, 800, 424, 1112, 500, B, 34, 750, .55), (4, 793, 860, 905, 850, 1490, -30, 650, 0), (4, 905, 850, 1096, 865, 1490, 25, 650, 0)]
for e in L: wand(*e)
g3 = (seg >= 1) & (np.isin(np.round(dep), [1100])) & (np.abs(gl - .45) < .01) & (xx > (4950 + 150 - 150) * SX) & (xx < 5180 * SX)  # Gehry-Turm: gewellter Edelstahl
yaw[g3] += (28 * np.sin(yy[g3] * .0275 + xx[g3] * .11) * np.sin(xx[g3] * .095 + 1)).astype(np.float32)
# Fenster: Fassaden sind ein Raster aus Stockwerken und Achsen. Im Foto ist jedes Fenster zufällig hell oder dunkel, deshalb je Wand entzerren,
# über viele Fenster mitteln und daraus das regelmäßige Raster zurückrechnen
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def lauf(a, r, ax, f):  # gleitendes Maximum/Minimum
    o = a.copy(); s = 1
    while s <= r:
        for v in (s, -s):
            q = np.roll(o, v, ax); k = [slice(None)] * 2; k[ax] = slice(0, v) if v > 0 else slice(v, None); q[tuple(k)] = o[tuple(k)]; o = f(o, q)
        s *= 2
    return o
def mittel(a, r, ax):  # gleitender Mittelwert
    c = np.cumsum(np.concatenate([np.zeros_like(np.take(a, [0], ax)), a], ax), ax); N = a.shape[ax]; i = np.arange(N); hi, lo = np.minimum(i + r + 1, N), np.maximum(i - r, 0); d = (hi - lo).astype(np.float32); return (np.take(c, hi, ax) - np.take(c, lo, ax)) / (d[:, None] if ax == 0 else d[None, :])
alb = np.zeros((H, W), np.float32); glas = np.zeros((H, W), np.float32); turm = np.zeros((H, W), np.float32); m0 = seg == 0; alb[m0] = np.clip(lum[m0] * .35, .015, .12)
rng = np.random.default_rng(5)
for s in range(1, n + 1):
    m = seg == s
    if m.sum() < 80: continue
    x0, t0, x1, t1, bu = ecken[s]; g = gl[m][0]; X, Y = xx[m], yy[m]; bw, bh = max(8, int(round(x1 - x0))), max(8, int(round(bu - min(t0, t1))))
    U, V = np.meshgrid((np.arange(bw) + .5) / bw, (np.arange(bh) + .5) / bh); top = t0 + (t1 - t0) * U; px = np.clip((x0 + (x1 - x0) * U).astype(int), 0, W - 1); py = np.clip((top + (bu - top) * V).astype(int), 0, H - 1); L_ = lum[py, px]; da = (seg[py, px] == s).astype(np.float32)
    ref = np.zeros((bh, 1), np.float32); fill = np.median(lum[m])
    for y in range(0, bh, 20):
        q = da[max(0, y - 60):y + 60] > 0; v = L_[max(0, y - 60):y + 60][q]; ref[y:y + 20] = np.percentile(v, 60) if v.size > 50 else fill
    r = L_ / np.maximum(ref, .02); f = np.clip(1 - st(.55, .88, r) + st(1.4, 2., r), 0, 1); f = lauf(lauf(f, 2, 0, np.maximum), 2, 0, np.minimum); f = lauf(lauf(f, 2, 1, np.maximum), 2, 1, np.minimum); mw = f[da > 0].mean(); f = f * da + mw * (1 - da)
    def raster(prof, fest, lo, hi, anteil):
        """Abstand der Streifen im Profil bestimmen und als sauberes, gleichmäßiges Muster zurückgeben (1 = Fenster)"""
        N = len(prof); d = prof - mittel(prof[None], int(hi * .9), 1)[0]; e = float((d * d).mean()); T, stark = fest, 0.
        if N > 3 * lo and e > 1e-6:
            Ts = np.arange(lo, min(hi, N / 2.5), .1); i = np.arange(N); amp = np.abs(np.exp(-2j * np.pi * i[None] / Ts[:, None]) @ d) / N * 2; k = int(amp.argmax()); stark = float(amp[k] / np.sqrt(2 * e)); 
            if stark > .30: T = float(Ts[k])
        i = np.arange(N); z = d * np.exp(-2j * np.pi * i / T); w = int(T * 5); ph = np.angle(mittel(z.real[None], w, 1)[0] + 1j * mittel(z.imag[None], w, 1)[0]) if stark > .30 else 0
        return st(-.22, .22, np.cos(2 * np.pi * i / T + ph) - np.cos(np.pi * anteil)), stark, T
    dm = np.maximum(da.sum(1), 1), np.maximum(da.sum(0), 1); etage = 22 * 780 / dep[m][0]; za, zs, zT = raster((f * da).sum(1) / dm[0], etage, max(9, etage * .6), etage * 1.7, .60); breit = max(.25, np.cos(np.radians(yaw[m][0]))); sa, ss, sT = raster((f * da).sum(0) / dm[1], etage * .95 * breit, max(7, etage * .5 * breit), etage * 2.6, .58)
    if g >= .3 and ss <= .30: sa = .80 + .20 * sa      # Bänder: durchlaufende Fensterreihen mit schmalen Pfosten
    if g >= .3 and ss > .45 and zs < .30: za = .72 + .28 * za  # Lisenen: senkrechte Streifen, Brüstungen nur angedeutet
    fen = za[:, None] * sa[None, :]; kappe = max(4, int(min(bh * .03, 18))); fen[:kappe] = 0; fen = fen.astype(np.float32)
    # Gebrauchsspuren: Wasserläufe von oben nach unten, fleckiger Stein, einzelne Fenster mit hellen Jalousien
    roh = rng.random((bh, bw)).astype(np.float32); lauf_ = mittel(mittel(roh, 45, 0), 1, 1); lauf_ = (lauf_ - lauf_.mean()) / max(lauf_.std(), 1e-4); fl = mittel(mittel(rng.random((bh, bw)).astype(np.float32), 16, 0), 16, 1); fl = (fl - fl.mean()) / max(fl.std(), 1e-4)
    ton = np.clip(1 + .10 * lauf_ + .11 * fl + .14 * (roh - .5) - .16 * np.linspace(0, 1, bh)[:, None] ** 2, .45, 1.45).astype(np.float32)
    zi, si = (np.arange(bh) / zT).astype(int), (np.arange(bw) / sT).astype(int); wuerfel = rng.random((zi.max() + 1, si.max() + 1)).astype(np.float32)[zi][:, si]; jal = fen * (wuerfel > .80) * (.25 + .45 * (wuerfel - .8) / .2)
    basis = float(np.clip(np.percentile(lum[m], 55) * 1.6, .10, .48)); tp = t0 + (t1 - t0) * (X + .5 - x0) / (x1 - x0); u = np.clip(((X + .5 - x0) / (x1 - x0) * bw).astype(int), 0, bw - 1); v = np.clip(((Y + .5 - tp) / (bu - tp) * bh).astype(int), 0, bh - 1); F = fen[v, u]; J = jal[v, u]
    if g >= .9: glas[m] = .92; turm[m] = 1; alb[m] = .03
    elif g == 0: alb[m] = np.clip(basis * ton[v, u] * np.clip(lum[m] / max(fill, .02), .45, 1.2), 0, .6)
    else: glas[m] = np.clip(F * (.60 + .6 * g), 0, .95) * (1 - J); alb[m] = np.clip(basis * ton[v, u], 0, .6) * (1 - F * .93) + J * .16
# Schatten an den Übergängen: wo ein näheres Haus davor steht, kommt weniger Licht hin
nah = lauf(lauf(np.where(seg > 0, dep, 9999), 16, 0, np.minimum), 16, 1, np.minimum); sch = mittel(mittel(((dep - nah) > 40).astype(np.float32) * (seg > 0), 14, 0), 14, 1); alb *= 1 - .55 * sch
def png(name, c):
    d = (np.clip(np.stack(c, -1), 0, 1) * 255 + .5).astype(np.uint8).tobytes(); subprocess.run([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-i', '-', f'{OUT}/{name}'], input=d, check=True)
png('stadt-form.png', [yaw / 180 + .5, (dep - 600) / 1200, idn]); png('stadt-stoff.png', [alb, glas, turm]); print('stadt-stoff.png danach verlustfrei nach webp umwandeln'); print('Flächen', n, 'Glas', round(float(glas.mean()), 3))
# Gebäudekörper für die Schattenstrahlen: senkrechte Platten im Grundriss (Anfang x/z, Ende x/z in m vor der Kamera) mit Oberkante; schmale Nachbarflächen gleicher Tiefe verschmelzen
import math
K = []
for s, (x0, t0, x1, t1, bu) in ecken.items():
    m = seg == s
    if m.sum() < 500: continue
    e = float(dep[m][0]); az = lambda x: (x / 8192 - .5) * 1.9547; el = lambda y: (1 - y / 1871) * (1.9547 * 1871 / 8192) - .006
    K.append([az(x0), az(x1), e, max(4., el(min(t0, t1) + 8) * e)])
K.sort(key=lambda k: (k[2], k[0])); G_ = []
for k in K:
    v = next((g for g in G_ if g[2] == k[2] and k[0] <= g[1] + .004 and k[1] >= g[0] - .004 and abs(g[3] - k[3]) < 9), None)
    if v: v[0], v[1], v[3] = min(v[0], k[0]), max(v[1], k[1]), (v[3] + k[3]) / 2
    else: G_.append(list(k))
G_.sort(key=lambda g: -(g[1] - g[0]) * g[2] * g[3]); G_ = G_[:48]
z = ','.join('[%.1f,%.1f,%.1f,%.1f,%.1f]' % (math.sin(a) * e, -math.cos(a) * e, math.sin(b) * e, -math.cos(b) * e, h) for a, b, e, h in G_)
open(sys.argv[4], 'w').write('// Erzeugt von blender/stadt-form.py: Gebäudekörper der Skyline als Platten [x0, z0, x1, z1, Höhe], für Schattenstrahlen\nexport const KOERPER = [' + z + '];\n') if len(sys.argv) > 4 else None; print('Körper', len(K), '->', len(G_))
