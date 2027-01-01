# Raytracing der Umgebung (Cycles): Ufer, Geländer, Lautsprechertürme. Ein Rundblick je Lichtquelle am Himmel; das Spiel mischt daraus live das Licht jeder Explosion.
# Aufruf: Blender --background --factory-startup --python blender/ufer.py -- <ausgabe> <breite> <samples> [nur=<n>]
import bpy, math, random, sys, os
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; OUT, BR, SA = A[0], int(A[1]), int(A[2]); NUR = [int(a[4:]) for a in A if a.startswith('nur=')]; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; random.seed(4)
G = lambda x, y, z: (x, -z, y)  # Spielkoordinaten (y oben, -z zum Wasser) -> Blender
def mat(name, base, rough, metal=0, bump=None, flecken=None, kratzer=0, scale=6):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Metallic'].default_value = metal
    tc = n.new('ShaderNodeTexCoord'); ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = scale; ns.inputs['Detail'].default_value = 12; ns.inputs['Roughness'].default_value = .68; l.new(tc.outputs['Object'], ns.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .72; f = flecken or [c * 1.7 for c in base]; r.color_ramp.elements[0].color = (*base, 1); r.color_ramp.elements[1].color = (*f, 1); l.new(ns.outputs['Fac'], r.inputs['Fac']); col = r.outputs['Color']
    rr = n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = max(.04, rough - .18); rr.inputs['To Max'].default_value = min(1, rough + .2); l.new(ns.outputs['Fac'], rr.inputs['Value']); ro = rr.outputs['Result']
    if kratzer:  # abgestoßene Kanten und feine Kratzer
        g = n.new('ShaderNodeNewGeometry'); k = n.new('ShaderNodeValToRGB'); k.color_ramp.elements[0].position = .52; k.color_ramp.elements[1].position = .60; l.new(g.outputs['Pointiness'], k.inputs['Fac']); w = n.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 3; w.inputs['Distortion'].default_value = 28; w.inputs['Detail'].default_value = 8; l.new(tc.outputs['Object'], w.inputs['Vector']); k2 = n.new('ShaderNodeValToRGB'); k2.color_ramp.elements[0].position = .965; k2.color_ramp.elements[1].position = .99; l.new(w.outputs['Fac'], k2.inputs['Fac']); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; ad = n.new('ShaderNodeMath'); ad.operation = 'MAXIMUM'; l.new(k.outputs['Color'], ad.inputs[0]); mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = .5; l.new(k2.outputs['Color'], mu.inputs[0]); l.new(mu.outputs[0], ad.inputs[1]); mm = n.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = kratzer; l.new(ad.outputs[0], mm.inputs[0]); l.new(mm.outputs[0], mx.inputs['Factor']); l.new(col, mx.inputs[6]); mx.inputs[7].default_value = (.32, .31, .29, 1); col = mx.outputs[2]
    l.new(col, b.inputs['Base Color']); l.new(ro, b.inputs['Roughness'])
    bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = bump or .15; bu.inputs['Distance'].default_value = .02; l.new(ns.outputs['Fac'], bu.inputs['Height']); l.new(bu.outputs['Normal'], b.inputs['Normal']); return m, n, l, b, tc, bu, ns
alu = mat('alu', (.30, .31, .32), .38, 1, .08, (.48, .49, .50), .3)[0]; stahl = mat('stahl', (.05, .055, .06), .5, .7, .3, (.16, .075, .035), .7, 9)[0]; lack = mat('lack', (.012, .012, .013), .55, 0, .25, (.03, .03, .032), .9, 14)[0]; plane = mat('plane', (.02, .024, .03), .42, 0, .6, (.045, .05, .055), 0, 3)[0]; gummi = mat('gummi', (.01, .01, .01), .6, 0, .2)[0]; holz = mat('kiste', (.018, .02, .025), .5, 0, .2, (.035, .037, .042), .6, 10)[0]
# Lochblech: runde Löcher im Sechseckraster, dahinter Schaumstoff
gi, n, l, b, tc, bu, ns = mat('gitter', (.03, .03, .031), .45, .6, .1, (.05, .05, .05), .5, 20); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (70, 70, 70); vo = n.new('ShaderNodeTexVoronoi'); vo.inputs['Randomness'].default_value = .0; l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], vo.inputs['Vector']); st = n.new('ShaderNodeMath'); st.operation = 'LESS_THAN'; st.inputs[1].default_value = .34; l.new(vo.outputs['Distance'], st.inputs[0]); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(st.outputs[0], mx.inputs['Factor']); l.new(b.inputs['Base Color'].links[0].from_socket, mx.inputs[6]); mx.inputs[7].default_value = (.002, .002, .002, 1); l.new(mx.outputs[2], b.inputs['Base Color'])
# Betonufer mit Fugen, Flecken und Pfützen
be, n, l, b, tc, bu, ns = mat('beton', (.13, .125, .115), .72, 0, .5, (.25, .24, .22), 0, 1.1); br = n.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1; br.inputs['Mortar Size'].default_value = .012; br.inputs['Brick Width'].default_value = 1.6; br.inputs['Row Height'].default_value = .8; br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (.72, .72, .72, 1); br.inputs['Mortar'].default_value = (.12, .12, .12, 1); l.new(tc.outputs['Object'], br.inputs['Vector']); mu = n.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs['Factor'].default_value = 1; l.new(b.inputs['Base Color'].links[0].from_socket, mu.inputs[6]); l.new(br.outputs['Color'], mu.inputs[7]); l.new(mu.outputs[2], b.inputs['Base Color'])
pf = n.new('ShaderNodeTexNoise'); pf.inputs['Scale'].default_value = .33; pf.inputs['Detail'].default_value = 5; l.new(tc.outputs['Object'], pf.inputs['Vector']); pr = n.new('ShaderNodeValToRGB'); pr.color_ramp.elements[0].position = .55; pr.color_ramp.elements[1].position = .62; l.new(pf.outputs['Fac'], pr.inputs['Fac']); rm = n.new('ShaderNodeMix'); l.new(pr.outputs['Color'], rm.inputs['Factor']); l.new(b.inputs['Roughness'].links[0].from_socket, rm.inputs[2]); rm.inputs[3].default_value = .13; l.new(rm.outputs[0], b.inputs['Roughness']); iv = n.new('ShaderNodeMapRange'); iv.inputs['To Min'].default_value = .55; iv.inputs['To Max'].default_value = .015; l.new(pr.outputs['Color'], iv.inputs['Value']); l.new(iv.outputs['Result'], bu.inputs['Strength'])
# Kaimauer: senkrechte Laufspuren, dunkler Algenrand an der Wasserlinie
wand, n, l, b, tc, bu, ns = mat('wand', (.10, .095, .085), .8, 0, .7, (.24, .23, .205), 0, 2.2); ge = n.new('ShaderNodeNewGeometry'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.6, 1.6, .16); l.new(ge.outputs['Position'], mp.inputs['Vector']); st = n.new('ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 1.4; st.inputs['Detail'].default_value = 9; l.new(mp.outputs['Vector'], st.inputs['Vector']); sp = n.new('ShaderNodeValToRGB'); sp.color_ramp.elements[0].position = .38; sp.color_ramp.elements[1].position = .60; sp.color_ramp.elements[0].color = (.22, .20, .17, 1); l.new(st.outputs['Fac'], sp.inputs['Fac'])
xy = n.new('ShaderNodeSeparateXYZ'); l.new(ge.outputs['Position'], xy.inputs['Vector']); ad = n.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .9; l.new(st.outputs['Fac'], ad.inputs[0]); l.new(xy.outputs['Z'], ad.inputs[2]); al = n.new('ShaderNodeValToRGB'); al.color_ramp.elements[0].position = .75; al.color_ramp.elements[1].position = 1.0; al.color_ramp.elements[0].color = (.07, .085, .05, 1); l.new(ad.outputs[0], al.inputs['Fac'])
for q in (sp, al): mu = n.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs['Factor'].default_value = 1; l.new(b.inputs['Base Color'].links[0].from_socket, mu.inputs[6]); l.new(q.outputs['Color'], mu.inputs[7]); l.new(mu.outputs[2], b.inputs['Base Color'])
def box(c, s, m, rot=(0, 0, 0), bev=.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=G(*c), rotation=rot); o = bpy.context.object; o.scale = (s[0], s[2], s[1]); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m)
    if bev: d = o.modifiers.new('b', 'BEVEL'); d.width = bev; d.segments = 2
    return o
def rohr(a, b_, r, m):
    a, b_ = Vector(G(*a)), Vector(G(*b_)); d = b_ - a; bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, location=(a + b_) / 2, vertices=14); o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def kabel(P, r=.018):
    c = bpy.data.curves.new('k', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; s = c.splines.new('NURBS'); s.points.add(len(P) - 1); s.use_endpoint_u = True
    for i, p in enumerate(P): s.points[i].co = (*G(*p), 1)
    o = bpy.data.objects.new('k', c); sc.collection.objects.link(o); c.materials.append(gummi)
K = 2.5  # Kaihöhe
# Zwei ungleiche Kaistücke in der Ferne; dazwischen und davor offenes Wasser. Kamera auf einem Schwimmsteg an der Wasserkante
K = 1.7; far = [mat('blech%d' % i, c, .55, .3, .3, [q * 1.5 for q in c], .8, 5)[0] for i, c in enumerate([(.16, .035, .02), (.03, .06, .10), (.12, .12, .11), (.05, .08, .04)])]
def mensch(x, y, z):
    h = random.uniform(1.55, 1.88); m = random.choice([lack, plane, holz, gummi]); w = random.uniform(-.06, .06)
    for dx in (-.09, .09): rohr((x + dx, y, z), (x + dx * .8 + w, y + h * .5, z), .07, m)
    rohr((x + w, y + h * .47, z), (x + w * 1.4, y + h * .83, z), .17, m); bpy.ops.mesh.primitive_uv_sphere_add(radius=.115, location=G(x + w * 1.5, y + h * .94, z), segments=12, ring_count=8); bpy.context.object.data.materials.append(holz)
    if random.random() < .35: rohr((x + .18, y + h * .78, z), (x + .3, y + h * 1.02, z + .2), .04, m)
def kai(x0, x1, z0, z1, n):
    box(((x0 + x1) / 2, K - 1.6, (z0 + z1) / 2), (x1 - x0, 3, z1 - z0), wand, bev=.05); box(((x0 + x1) / 2, K - .05, (z0 + z1) / 2), (x1 - x0 - .1, .1, z1 - z0 - .1), be, bev=0)
    x = x0 + .4
    while x < x1:
        rohr((x, K, z1 - .3), (x + random.uniform(-.03, .03), K + 1.05, z1 - .3), .03, stahl); x += 2.2
        if random.random() < .5: rohr((x - 1, -1, z1 + .15), (x - 1 + random.uniform(-.06, .06), K + random.uniform(-.3, .7), z1 + .15), .15, holz)
    rohr((x0 + .4, K + 1.05, z1 - .3), (x1, K + 1.05, z1 - .3), .03, stahl); rohr((x0 + .4, K + .55, z1 - .3), (x1, K + .55, z1 - .3), .015, stahl)
    for _ in range(n): mensch(random.uniform(x0 + 1, x1 - 1), K, random.uniform(z1 - 4.5, z1 - .8))
kai(-125, -39, -84, -66, 58); kai(79, 190, -124, -101, 46)
for x, z, w, a, m in ((-53, -78, 6.1, .04, 0), (-60, -77.2, 6.1, -.02, 1), (-59.7, -77.4, 6.1, .05, 2), (-84, -79, 12.2, .0, 3), (101, -114, 12.2, .06, 1), (116, -112, 6.1, -.09, 0), (130, -116, 6.1, .02, 2)):
    y = K + 1.3 + (2.6 if x == -59.7 else 0); box((x, y, z), (w, 2.59, 2.44), far[m], (0, 0, a), .03)
    for q in range(int(w / .28)): box((x - w / 2 + .14 + q * .28, y, z + 1.235), (.12, 2.3, .05), far[m], (0, 0, 0), 0)
for x, z in ((-49, -73), (-72, -71), (82, -106), (122, -108)): rohr((x, K, z), (x + .05, K + 6.4, z), .06, stahl); rohr((x, K + 6.4, z), (x + .9, K + 6.6, z), .035, stahl); box((x + 1.1, K + 6.58, z), (.55, .1, .24), lack)
def traverse(x, z, H, w=.5):
    for dx in (-w / 2, w / 2):
        for dz in (-w / 2, w / 2): rohr((x + dx, K, z + dz), (x + dx, K + H, z + dz), .026, alu)
    n_ = int(H / w)
    for i in range(n_):
        y, y2 = K + i * w, K + (i + 1) * w; s = 1 if i % 2 else -1
        for dz in (-w / 2, w / 2): rohr((x - s * w / 2, y, z + dz), (x + s * w / 2, y2, z + dz), .013, alu); rohr((x - w / 2, y2, z + dz), (x + w / 2, y2, z + dz), .011, alu)
        for dx in (-w / 2, w / 2): rohr((x + dx, y, z - s * w / 2), (x + dx, y2, z + s * w / 2), .013, alu); rohr((x + dx, y2, z - w / 2), (x + dx, y2, z + w / 2), .011, alu)
def turm(x, z, H=9.2, nb=9):
    dreh = math.radians(-6 if x > 0 else 6)
    for dx in (-1.5, 1.5): traverse(x + dx, z, H); box((x + dx, K + .05, z), (1.1, .1, 1.1), stahl); rohr((x + dx, K + 2.6, z - .3), (x + dx * 1.35, K + .05, z - 2.1), .024, alu)
    for dz in (-.25, .25): rohr((x - 1.9, K + H, z + dz), (x + 1.9, K + H, z + dz), .026, alu); rohr((x - 1.9, K + H + .45, z + dz), (x + 1.9, K + H + .45, z + dz), .026, alu)
    for i in range(12):
        a = x - 1.9 + i * .316; rohr((a, K + H + (.45 if i % 2 else 0), z + .25), (a + .316, K + H + (0 if i % 2 else .45), z + .25), .012, alu)
    y, t = K + H - .5, 0; zz = z + .15  # gebogene Zeile, zeigt zum Publikum (+z)
    for i in range(nb):
        t += math.radians(.4 + i * .62); c, s_ = math.cos(t), math.sin(t); yy, z2 = y - .17 * c, zz - .17 * s_ * .4
        o = box((x, yy, z2), (1.18, .335, .52), lack, (t, 0, dreh * .4), .014); o = box((x, yy - .26 * s_, z2 + .265 * c), (1.10, .285, .022), gi, (t, 0, dreh * .4), .006)
        for dx in (-.61, .61): box((x + dx, yy, z2 - .1), (.03, .25, .2), alu, (t, 0, 0), .004)
        y -= .345 * c; zz -= .345 * s_ * .5
    for dx in (-.4, .4): rohr((x + dx, K + H - .45, z + .1), (x + dx, K + H, z + .1), .012, stahl)
    for i in range(3):  # Bassboxen gestapelt, Plane halb darüber
        for j in range(2): bx = x - 1.35 + i * 1.32; box((bx, K + .42 + j * .74, z + 1.15 + random.uniform(-.03, .03)), (1.28, .71, .95), lack, bev=.018); box((bx, K + .42 + j * .74, z + 1.635), (1.18, .61, .024), gi, bev=.006); [box((bx + q * .5, K + .16 + j * .74 - .06, z + 1.6), (.1, .05, .05), stahl, bev=.004) for q in (-1, 1)]
    for i in range(3): px = x + (2.6 if x < 0 else -2.6) + random.uniform(-.2, .2); box((px, K + .36 + (i % 2) * .72, z + .3 + (i // 2) * 1.05), (1.15, .7, .62), holz, (0, 0, random.uniform(-.25, .25)), .012)
    kabel([(x - .5, K + H - 3.5, z), (x - 1.35, K + 4, z + .2), (x - 1.3, K + 1.6, z + .3), (x - 1.5, K + .03, z + .8), (x - 2.4, K + .02, z + 2.6), (x - 1.2, K + .02, z + 5), (x + 1.5, K + .02, z + 8)]); kabel([(x + .2, K + .02, z + 1.9), (x + 1.8, K + .02, z + 2.4), (x + 2.2, K + .02, z + 4.4), (x + .6, K + .02, z + 7)], .024)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=30, size=1, location=G(x, K + 1.62, z + 1.05)); o = bpy.context.object; o.scale = (4.3, 1.35, 1); o.data.materials.append(plane)
    for v in o.data.vertices:
        u, w = v.co.x * 2, v.co.y * 2; e = max(abs(u) - .9, 0) * 8 + max(abs(w) - .72, 0) * 2.6; v.co.z += -e * .55 + .035 * math.sin(u * 9 + w * 4) + .025 * math.sin(u * 23 - w * 11) + .015 * random.random()
    bpy.ops.object.shade_smooth()
turm(-44.5, -73); turm(90, -110, 8.4, 8)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = G(0, 2.3, 2); co.rotation_euler = (math.pi / 2, 0, 0)
cam.type = 'PANO'; 
try: cam.panorama_type = 'EQUIRECTANGULAR'; C = cam
except Exception: cam.cycles.panorama_type = 'EQUIRECTANGULAR'; C = cam.cycles
C.latitude_min, C.latitude_max, C.longitude_min, C.longitude_max = (math.radians(v) for v in (-26, 24, -75, 75))
sc.render.engine = 'CYCLES'; pf = bpy.context.preferences.addons['cycles'].preferences; pf.compute_device_type = 'METAL'; pf.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in pf.devices]; sc.cycles.device = 'GPU'
sc.cycles.samples = SA; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.sample_clamp_indirect = 4; sc.render.film_transparent = True; sc.render.resolution_x = BR; sc.render.resolution_y = BR // 3; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'; sc.view_settings.view_transform = 'Raw'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0, 0, 0, 1)
# Lichter: 4x2 am Himmel, 2 am Boden, dazu Stadtlicht (Rundumhimmel, Laternen)
L = [(x, y, -165, 42) for y in (70, 150) for x in (-120, -40, 40, 120)] + [(-28, 12, -86, 6), (28, 12, -86, 6)]
la = bpy.data.lights.new('l', 'POINT'); lo = bpy.data.objects.new('l', la); sc.collection.objects.link(lo)
for i in range(len(L) + 1):
    if NUR and i not in NUR: continue
    if i < len(L):
        x, y, z, r = L[i]; lo.location = G(x, y, z); la.shadow_soft_size = r; d2 = (z + 85) ** 2 + x * x * .3 + y * y; la.energy = d2 * 4 * math.pi * math.pi; lo.hide_render = False; bg.inputs[1].default_value = 0
    else:
        lo.hide_render = True; bg.inputs[0].default_value = (.55, .62, .85, 1); bg.inputs[1].default_value = .35
        for x, z in ((-47.9, -73), (-70.9, -71), (83.1, -106), (123.1, -108)): q = bpy.data.lights.new('s', 'POINT'); q.energy = 500; q.color = (1, .55, .22); q.shadow_soft_size = .25; o = bpy.data.objects.new('s', q); o.location = G(x, K + 6.4, z); sc.collection.objects.link(o)
    sc.render.filepath = os.path.join(OUT, f'{i:02}.exr'); bpy.ops.render.render(write_still=True); print('FERTIG', i, flush=True)
