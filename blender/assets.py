"""Erzeugt alle 3D-Modelle des Feuerwerksspiels und rendert die Vorschaubilder.
Aufruf: npm run assets   (nur Modelle: ... -- --no-render)"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RENDER = '--no-render' not in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)
MATS = {}

def mat(name, col=(.8,.8,.8), metal=0., rough=.5, emit=None, strength=0.):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    MATS[name] = m
    return m

def obj(name, bm, m, smooth=False):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    me.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(38))
    return o

def lathe(name, prof, m, seg=40, loc=(0,0,0), smooth=True, flute=0, depth=0):
    bm = bmesh.new(); rings = []
    for r, z in prof:
        if r < 1e-5: rings.append([bm.verts.new((0,0,z))]); continue
        ring = []
        for i in range(seg):
            a = 2*math.pi*i/seg
            rr = r*(1 + depth*math.cos(a*flute)) if flute else r
            ring.append(bm.verts.new((rr*math.cos(a), rr*math.sin(a), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i+1) % seg
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    o = obj(name, bm, m, smooth); o.location = loc
    return o

def box(name, size, loc, m, bevel=0.):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', profile=.6)
    o = obj(name, bm, m); o.location = loc
    return o

def rod(name, a, b, r, m, seg=8):
    a, b = Vector(a), Vector(b); d = b-a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    o = obj(name, bm, m, seg > 7)
    o.matrix_world = Matrix.Translation((a+b)/2) @ d.to_track_quat('Z','Y').to_matrix().to_4x4()
    return o

def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name; o.data.name = name
    bpy.context.scene.cursor.location = (0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return o

# ---------------------------------------------------------------- Raketen (~5 m, Fuß bei z=0)
gold = mat('gold', (1.,.62,.2), 1, .22); steel = mat('steel', (.55,.58,.62), 1, .3)
dark = mat('dark', (.02,.022,.028), .2, .45); wood = mat('wood', (.42,.24,.11), 0, .7)
tint = mat('tint', (.85,.05,.04), .35, .28); tint2 = mat('tint2', (.95,.9,.82), .1, .35)
fuse = mat('fuse', (.35,.6,.3), 0, .9)
glow = mat('glow', (1,.45,.1), 0, .4, (1,.35,.05), 6)

def fins(n, r, z0, z1, span, m, sweep=.35, th=.035):
    out = []
    for i in range(n):
        bm = bmesh.new()
        pts = [(r*.92,z0+sweep*.5),(r+span,z0-sweep),(r+span,z0+(z1-z0)*.35-sweep),(r*.92,z1)]
        a = [bm.verts.new((x,-th/2,z)) for x,z in pts]; b = [bm.verts.new((x,th/2,z)) for x,z in pts]
        bm.faces.new(a); bm.faces.new(b)
        for k in range(4): bm.faces.new((a[k],a[(k+1)%4],b[(k+1)%4],b[k]))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.01, segments=1, affect='EDGES')
        o = obj('fin', bm, m); o.rotation_euler = (0,0,2*math.pi*i/n); out.append(o)
    return out

def bands(r, zs, m, h=.05):
    return [lathe('band', [(r*.99,z-h),(r*1.035,z-h*.8),(r*1.035,z+h*.8),(r*.99,z+h)], m) for z in zs]

def nozzle(r, z):
    return lathe('noz', [(r*.45,z+.02),(r*.5,z-.1),(r*.82,z-.28),(r*.76,z-.28),(r*.4,z-.08),(0,z-.06)], steel)

def spiral(r, z0, z1, turns, w, m):
    bm = bmesh.new(); N = int(turns*40); prev = None
    for i in range(N+1):
        t = i/N; a = t*turns*2*math.pi; z = z0+(z1-w-z0)*t
        p = [bm.verts.new((r*math.cos(a)*k, r*math.sin(a)*k, zz)) for k, zz in ((1.0,z),(1.02,z+.015),(1.02,z+w-.015),(1.0,z+w))]
        if prev:
            for k in range(3): bm.faces.new((prev[k],p[k],p[k+1],prev[k+1]))
        prev = p
    return obj('spiral', bm, m, True)

R = {}
R['classic'] = join('rocket_classic', [
    rod('stick',(.36,0,0),(.36,0,3.6),.045,wood), nozzle(.32,2.05),
    lathe('tube',[(0,2.05),(.3,2.05),(.32,2.08),(.32,3.9),(.3,3.93)],tint),
    spiral(.323,2.15,3.85,3,.17,tint2), *bands(.32,[2.13,3.87],gold),
    lathe('cone',[(.4,3.9),(.41,3.95),(.2,4.5),(.05,4.92),(0,4.98)],gold)])
R['premium'] = join('rocket_premium', [nozzle(.42,.75),
    lathe('body',[(0,.75),(.38,.75),(.42,.85),(.44,2.),(.42,3.4),(.4,3.5)],tint),
    lathe('nose',[(.4,3.5),(.38,3.85),(.29,4.35),(.15,4.75),(.04,4.97),(0,5.0)],tint2),
    *bands(.43,[1.05,2.1,3.35],gold), *fins(4,.42,.75,2.0,.5,gold)])
bolts = []
for i in range(24):
    a = 2*math.pi*i/24; bolts.append(lathe('b',[(.05,0),(.05,.05),(.03,.075),(0,.08)],gold,10,(1.13*math.cos(a),1.13*math.sin(a),2.52)))
R['kugel'] = join('rocket_kugel', [
    lathe('ball',[(1.1*math.sin(math.pi*i/36), 2.55-1.1*math.cos(math.pi*i/36)) for i in range(37)],tint,56),
    lathe('eq',[(1.09,2.4),(1.17,2.43),(1.17,2.67),(1.09,2.7)],dark,56), *bolts,
    lathe('lift',[(0,.55),(.5,.55),(.55,.62),(.55,1.4),(.7,1.6)],tint2), *bands(.55,[.75,1.3],gold),
    nozzle(.5,.55), rod('fuse',(0,0,3.6),(.18,0,4.3),.045,fuse), *fins(4,.52,.6,1.35,.5,dark,.3)])
R['sputnik'] = join('rocket_sputnik', [nozzle(.4,.9),
    lathe('b',[(0,.9),(.4,.95),(.4,2.6),(.3,2.8)],steel),
    lathe('orb',[(.75*math.sin(math.pi*i/28), 3.35-.75*math.cos(math.pi*i/28)) for i in range(29)],tint,44),
    lathe('ring',[(.76,3.27),(1.1,3.31),(1.14,3.35),(1.1,3.39),(.76,3.43)],gold,56),
    *[rod('sp',Vector((0,0,3.35))+v*.7,Vector((0,0,3.35))+v*1.35,.03,gold) for v in
      [Vector((math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e))).normalized() for e in (.7,-.45) for a in [k*math.pi/3+e for k in range(6)]]],
    rod('top',(0,0,4.05),(0,0,4.95),.035,gold), *bands(.4,[1.1,2.45],tint2), *fins(3,.4,.95,1.9,.55,tint)])
R['zepter'] = join('rocket_zepter', [nozzle(.3,.6),
    lathe('b',[(0,.6),(.28,.62),(.3,3.1),(.34,3.2)],tint,48,(0,0,0),True,8,.06),
    lathe('crown',[(.3,3.15),(.62,3.55),(.66,3.8),(.5,4.0),(.42,4.05)],gold,48,(0,0,0),True,8,.08),
    lathe('gem',[(.42,4.02),(.5,4.2),(.28,4.75),(0,5.0)],glow,6,(0,0,0),False),
    *[lathe('c',[(0,.6),(.13,.62),(.14,2.0),(.08,2.25),(0,2.4)],tint2,20,(.42*math.cos(a),.42*math.sin(a),0)) for a in [k*math.pi/2+.78 for k in range(4)]],
    *bands(.31,[.85,2.7],gold), *bands(.56,[1.1,1.8],dark,.035)])
# Komodo 6000: Panzerkapsel mit überlappenden Schuppen, Krallenflossen und Glutschlitzen
scale_m = mat('scale', (.035,.16,.075), .75, .32)
komo = []
def kr(z):
    t = (z-.9)/3.4
    return .95*math.sin(math.pi*min(1,max(0,.17+t*.72)))**.75
komo.append(lathe('core',[(0,.8)]+[(kr(.85+i*.115)*.93,.85+i*.115) for i in range(31)]+[(0,4.5)],glow,48))
for row in range(17):
    z = .95+row*.2; n = 18; r = kr(z)
    for i in range(n):
        if (i % 6 == 0) and 2 < row < 15: continue
        a = 2*math.pi*(i+(row%2)*.5)/n; w = 2*math.pi*r/n*.56
        bm = bmesh.new()
        c = [(-w,.03,.0),(w,.03,.0),(w*.85,.05,.2),(0,.12,.32),(-w*.85,.05,.2)]
        top = [bm.verts.new((x,-(y+.02),zz)) for x,y,zz in c]; mid = bm.verts.new((0,-.15,.12)); bot=[bm.verts.new((x,.03,zz)) for x,y,zz in c]
        for k in range(5):
            bm.faces.new((top[k],top[(k+1)%5],mid)); bm.faces.new((top[k],bot[k],bot[(k+1)%5],top[(k+1)%5]))
        o = obj('sc',bm,scale_m); r2 = kr(z+.25); tilt = math.atan2(r-r2,.25)
        o.matrix_world = Matrix.Rotation(a+math.pi/2,4,'Z') @ Matrix.Translation((0,-r*.95,z)) @ Matrix.Rotation(-tilt,4,'X')
        komo.append(o)
komo += [lathe('tip',[(.36,4.25),(.34,4.4),(.16,4.75),(0,5.05)],gold), lathe('coll',[(.6,.62),(.74,.66),(.74,.95),(.62,1.0)],gold),
         lathe('n',[(.42,.8),(.5,.5),(.68,.3),(.6,.3),(.4,.55),(0,.55)],steel)]
komo += fins(5,.72,.85,2.1,.75,gold,.55,.07)
for i in range(5):
    a = 2*math.pi*(i+.5)/5
    komo.append(rod('horn',(kr(3.9)*math.cos(a),kr(3.9)*math.sin(a),3.85),(.95*math.cos(a),.95*math.sin(a),4.75),.05,gold))
R['komodo'] = join('rocket_komodo', komo)

# ---------------------------------------------------------------- Startanlage
hull = mat('hull',(.05,.055,.065),.5,.55); deck = mat('deck',(.12,.12,.125),.1,.85); warn = mat('warn',(.9,.55,.04),.1,.5)
join('pontoon', [box('h',(92,12,2.2),(0,0,-.2),hull,.25), box('d',(91,11.2,.14),(0,0,.95),deck),
    *[box('w',(1.2,.3,.05),(-44+i*2.4,-5.4,1.03),warn) for i in range(37)],
    *[rod('r',(-45+i*5,5.4,1),(-45+i*5,5.4,2.1),.05,steel) for i in range(19)], rod('rr',(-45,5.4,2.1),(45,5.4,2.1),.05,steel),
    rod('rr',(-45,5.4,1.55),(45,5.4,1.55),.035,steel),
    *[box('kiste',(1.8,1.2,1),(-43+(i*17.3)%86,3.9,1.5),mat('case',(.09,.1,.11),.4,.5),.06) for i in range(10)]])
join('pad', [lathe('base',[(0,0),(1.25,0),(1.25,.12),(1.05,.2),(.75,.2),(.7,.05),(0,.05)],steel),
    *[rod('l',(1.05*math.cos(a),1.05*math.sin(a),.15),(.8*math.cos(a),.8*math.sin(a),2.3),.05,steel) for a in [k*math.pi*2/3+.5 for k in range(3)]],
    lathe('ring',[(.78,2.2),(.86,2.2),(.86,2.32),(.78,2.32),(.78,2.2)],warn)])

# ---------------------------------------------------------------- Gebäude (UV = Fensterzellen)
fac = mat('facade',(.32,.32,.34),.1,.7); roof = mat('roof',(.07,.07,.08),.1,.85); ledge = mat('ledge',(.4,.39,.37),0,.75)
fac2 = mat('facade_b',(.3,.31,.33),.1,.6); slate = mat('slate',(.05,.052,.06),.1,.7)
def fbox(w,d,z0,z1,x=0,y=0,cell=(3.,3.4),m=None):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap')
    c = [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]
    off = 0
    for i in range(4):
        a,b = c[i],c[(i+1)%4]; L = w if i%2==0 else d; n = max(1,round(L/cell[0])); f = max(1,round((z1-z0)/cell[1]))
        vs = [bm.verts.new((a[0]+x,a[1]+y,z0)),bm.verts.new((b[0]+x,b[1]+y,z0)),bm.verts.new((b[0]+x,b[1]+y,z1)),bm.verts.new((a[0]+x,a[1]+y,z1))]
        fa = bm.faces.new(vs); z = round(z0/cell[1])
        for l,u in zip(fa.loops,[(off,z),(off+n,z),(off+n,z+f),(off,z+f)]): l[uv].uv = u
        off += n+3
    bm.normal_update()
    me = bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); me.materials.append(m or fac)
    o = bpy.data.objects.new('f',me); bpy.context.collection.objects.link(o)
    return o
def slab(w,d,z,h=.5,x=0,y=0,m=None): return box('s',(w,d,h),(x,y,z+h/2),m or ledge)
def hvac(w,d,z,n=4): return [box('ac',(random.uniform(1.5,4),random.uniform(1.5,4),random.uniform(1,2.6)),(random.uniform(-w,w)*.3,random.uniform(-d,d)*.3,z+1),roof) for _ in range(n)]
# Hochhäuser ohne Spitzen: nur Technikaufbauten und niedrige Brüstungen
join('b_tower_a',[fbox(24,24,0,95,m=fac2),slab(25,25,95,1.2),fbox(17,17,96,106,m=fac2),slab(18,18,106,1),*hvac(16,16,107,4),
    *[box('p',(.5,.7,95),(x,s*12.2,47.5),ledge) for x in range(-12,13,6) for s in (-1,1)],*[box('p',(.7,.5,95),(s*12.2,y,47.5),ledge) for y in range(-12,13,6) for s in (-1,1)]])
join('b_tower_b',[fbox(33,18,0,78),*[slab(34,19,z,.45) for z in range(13,79,13)],*hvac(30,15,78,7),fbox(9,9,78,86,8)])
join('b_tower_c',[fbox(30,20,0,14,m=fac2),slab(31,21,14,.6),fbox(22,18,14.6,104,m=fac2),slab(22.6,18.6,104,.5),box('kr',(22,.4,4),(0,-8.8,106.4),roof),box('kr',(22,.4,4),(0,8.8,106.4),roof),*hvac(18,12,104,5)])
join('b_office',[fbox(39,21,0,34,m=fac2),*[slab(39.8,21.8,z,.4) for z in range(7,35,9)],*hvac(36,18,34,8)])
# Uferzeile: Gründerzeithäuser mit Mansarddach, Gauben und Kaminen; Nachkriegsbau mit Staffelgeschoss
def mansard(w,d,z,h,ins=3.2):
    bm=bmesh.new(); v=[bm.verts.new(p) for p in ((-w/2,-d/2-.3,z),(w/2,-d/2-.3,z),(w/2,d/2+.3,z),(-w/2,d/2+.3,z),(-w/2,-d/2+ins*.45,z+h*.78),(w/2,-d/2+ins*.45,z+h*.78),(w/2,d/2-ins*.45,z+h*.78),(-w/2,d/2-ins*.45,z+h*.78),(-w/2,-1,z+h+1.4),(w/2,-1,z+h+1.4),(w/2,1,z+h+1.4),(-w/2,1,z+h+1.4))]
    for f in ((0,1,5,4),(2,3,7,6),(4,5,9,8),(6,7,11,10),(8,9,10,11),(1,2,6,5),(5,6,10,9),(3,0,4,7),(7,4,8,11),(3,2,1,0)): bm.faces.new([v[i] for i in f])
    return obj('ma',bm,slate)
def ufer(name,w,h,dorm,d=14):
    join(name,[fbox(w,d,0,h,cell=(2.7,3.6)),slab(w,d+.7,3.9,.28),slab(w,d+1.1,h-.3,.55),mansard(w,d,h+.25,4.6),
        *[q for i in range(dorm) for s in (-1,1) for q in (fbox(1.7,2.6,h+.8,h+3.,-w/2+(i+.5)*w/dorm,s*(d/2-1.5),cell=(1.7,2.2)),box('dd',(2.,2.9,.22),(-w/2+(i+.5)*w/dorm,s*(d/2-1.5),h+3.1),slate))],
        *[box('ch',(1.6,.8,2.4),(x,random.uniform(-1.5,1.5),h+6.6),roof) for x in (-w/2+.9,w*.12)],
        *[box('er',(3.2,1.1,h*.62),(x,s*(d/2+.45),h*.5),ledge) for x in ((-w*.28,) if w<22 else (-w*.32,w*.32)) for s in (-1,1)]])
ufer('b_ufer_a',27,18.,6); ufer('b_ufer_b',19,21.6,4)
join('b_ufer_c',[fbox(33,13,0,17),slab(33.4,13.4,17,.4),fbox(28,9,17.4,20.8),slab(28.6,9.6,20.8,.3),*hvac(24,6,20,3)])
join('b_block',[fbox(30,15,0,24),slab(31,16,24,.7),*hvac(28,13,24,5),*[box('bal',(2.4,1.3,.9),(-12+i*6,-8.1,4+f*3.4),ledge) for i in range(5) for f in range(6)]])
def gable(w,d,z,h,x=0):
    bm = bmesh.new(); v=[bm.verts.new(p) for p in ((x-w/2-.4,-d/2-.4,z),(x+w/2+.4,-d/2-.4,z),(x+w/2+.4,d/2+.4,z),(x-w/2-.4,d/2+.4,z),(x,-d/2-.4,z+h),(x,d/2+.4,z+h))]
    for f in ((0,1,4),(2,3,5),(1,2,5,4),(3,0,4,5),(0,3,2,1)): bm.faces.new([v[i] for i in f])
    return obj('g',bm,mat('tiles',(.17,.075,.05),0,.85))
join('b_altstadt',[p for i,(w,h) in enumerate([(9,15),(9,18.5),(9,13.6),(9,17)]) for p in (fbox(w,13,0,h,-13.5+i*9),gable(w,13,h,6,-13.5+i*9),slab(w,13.6,4,.25,-13.5+i*9),box('ch',(.9,.9,2.6),(-11.5+i*9,3,h+4),roof))])
stone = mat('stone',(.3,.27,.23),0,.9); copper = mat('copper',(.13,.21,.18),.3,.65)
join('landmark_dom',[box('nave',(16,46,22),(0,23,11),stone),gable(16,46,22,11).__class__ and gable(16,46,22,11),
    *[q for s in (-1,1) for q in (box('t',(9,9,50),(s*9,0,25),stone),lathe('h',[(5.6,50),(4.6,56),(1.2,78),(0,90)],copper,8,(s*9,0,0),False),*[box('w',(1.6,.3,7),(s*9,-4.55,z),glow) for z in (18,32,44)])],
    lathe('rose',[(0,0),(3.2,0),(3.2,.3),(0,.3)],glow,24).__class__ and box('port',(4,.4,8),(0,-.1,6),glow)])
for o in [o for o in bpy.data.objects if o.name.startswith(('rose','g.'))or o.name in('g','rose')]:
    bpy.data.objects.remove(o)
conc = mat('concrete',(.5,.5,.52),0,.7); red = mat('redlight',(1,.05,.03),0,.4,(1,.03,.01),14)
join('landmark_tvtower',[lathe('t',[(9,0),(6,12),(4,60),(3,150),(2.8,152)],conc,32),
    lathe('pod',[(3,148),(11,157),(13,161),(13,164),(11,169),(5,174),(3,176)],steel,48),lathe('win',[(13.05,161),(13.1,162.5),(13.05,164)],mat('podlight',(1,.8,.5),0,.4,(1,.72,.38),5),48),
    lathe('mast',[(2,176),(1.6,200),(.8,202),(.7,235),(.15,238),(0,238)],conc,16),*[lathe('l',[(0,z-.8),(1.1,z),(0,z+.8)],red,10) for z in (178,206,239)]])
# Hängebrücke entlang der X-Achse, 460 m
br=[box('d',(460,17,1.8),(0,0,17),conc)]
amber = mat('amber',(1,.7,.35),0,.4,(1,.6,.25),9)
for sx in (-115,115):
    for sy in (-8.5,8.5): br.append(box('p',(5,3,88),(sx,sy,44),conc,.3))
    br += [box('c',(4,17,3),(sx,0,z),conc) for z in (40,64,86)]
    br += [lathe('l',[(0,88),(1,89),(0,90)],red,8,(sx,sy,0)) for sy in (-8.5,8.5)]
def cab(x):
    if abs(x)<=115: return 24+62*(x/115)**2
    return max(18,86-68*((abs(x)-115)/115))
for sy in (-8.5,8.5):
    X=list(range(-230,231,10))
    for a,b in zip(X,X[1:]): br.append(rod('k',(a,sy,cab(a)),(b,sy,cab(b)),.32,steel,6))
    for x in X: br.append(rod('h',(x,sy,17),(x,sy,cab(x)),.09,steel,4))
    br += [lathe('al',[(0,-.3),(.32,0),(0,.3)],amber,6,(x,sy,cab(x)+.5)) for x in range(-225,226,10)]
join('landmark_bridge',br)
# Riesenrad (Rad um Nullpunkt, dreht sich im Spiel)
wh=[]; led = mat('led',(1,1,1),0,.4,(1,.25,.6),7)
for y in (-2,2):
    N=48
    for r in (30,27):
        P=[(r*math.cos(2*math.pi*i/N),y,r*math.sin(2*math.pi*i/N)) for i in range(N)]
        wh+=[rod('r',P[i],P[(i+1)%N],.22,steel,5) for i in range(N)]
    for i in range(24):
        a=2*math.pi*i/24; wh.append(rod('s',(0,y,0),(30*math.cos(a),y,30*math.sin(a)),.1,steel,4))
        wh+=[lathe('l',[(0,-.25),(.25,0),(0,.25)],led,6,(k*math.cos(a),y*1.12,k*math.sin(a))) for k in (6,10,14,18,22,26,30)]
wh.append(rod('hub',(0,-3,0),(0,3,0),1.6,steel,20))
join('wheel_rim',wh)
join('wheel_cabin',[lathe('k',[(0,-3.2),(1.1,-3.1),(1.35,-2.2),(1.35,-1),(.7,-.4),(0,-.3)],tint2,16),lathe('g',[(1.37,-2),(1.4,-1.6),(1.37,-1.2)],amber,16)])
join('wheel_stand',[rod('a',(s*16,y*6,-34),(0,y*2.8,0),.7,conc,10) for s in (-1,1) for y in (-1,1)])
# Uferdetails
join('railing',[*[rod('p',(x,0,0),(x,0,1.1),.035,steel) for x in (0,1,2,3)],rod('t',(0,0,1.1),(4,0,1.1),.05,steel),*[rod('m',(0,0,z),(4,0,z),.018,steel,6) for z in (.25,.45,.65,.85)]])
join('lamp',[lathe('p',[(.2,0),(.2,.3),(.09,.5),(.06,4.6),(.1,4.7)],dark,14),lathe('h',[(0,4.7),(.32,4.75),(.38,5.2),(0,5.25)],amber,16),lathe('c',[(.45,5.2),(.1,5.5),(0,5.55)],dark,16)])
join('bench',[*[box('s',(2,.11,.05),(0,-.2+i*.14,.46),wood,.01) for i in range(4)],*[box('b',(2,.05,.11),(0,.3+.03*i,.62+i*.14),wood,.01) for i in range(3)],*[box('l',(.07,.5,.46),(x,0,.23),dark) for x in (-.8,.8)]])
leaf = mat('leaf',(.05,.11,.035),0,.9)
bm = bmesh.new()
for i in range(620):
    d=Vector((random.gauss(0,1),random.gauss(0,1),random.gauss(0,1))).normalized()*random.uniform(.55,1)**.5
    c=Vector((d.x*2.2,d.y*2.2,5.2+d.z*2)); s=random.uniform(.25,.5)
    q=Matrix.Rotation(random.random()*6,3,'Z')@Matrix.Rotation(random.random()*6,3,'X')
    bm.faces.new([bm.verts.new(c+q@Vector(p)*s) for p in ((-1,0,-.6),(1,0,-.6),(.6,0,.7),(-.6,0,.7))])
me=bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free(); me.materials.append(leaf); lo=bpy.data.objects.new('l',me); bpy.context.collection.objects.link(lo)
join('tree',[lathe('t',[(.24,0),(.15,1.2),(.12,3.2),(.04,5)],wood,9),*[rod('a',(0,0,2.6+i*.3),(math.cos(i*2.4)*1.2,math.sin(i*2.4)*1.2,4.6+i*.2),.045,wood,5) for i in range(5)],lo])

from mathutils import noise
bm=bmesh.new()
for (x,y,z,r) in ((0,0,6.2,3.4),(1.8,.6,5.2,2.5),(-1.9,-.4,5.4,2.6),(.3,.2,8.6,2.1)):
    q=bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r)
    for v in q['verts']: v.co*=1+.34*noise.noise(v.co*.9+Vector((x,y,z))); v.co+=Vector((x,y,z))
bmesh.ops.create_cone(bm,segments=5,radius1=.3,radius2=.2,depth=4,matrix=Matrix.Translation((0,0,2)))
join('tree_far',[obj('tf',bm,mat('leaf_far',(.022,.034,.018),0,.95),True)])

# ---------------------------------------------------------------- Lautsprecherturm (Front nach -Y = im Spiel +Z), Bodenkoffer, Feuerräder
grid=mat('grille',(.012,.013,.016),.3,.55); cab=mat('cabinet',(.03,.032,.037),.1,.6); truss=mat('truss',(.62,.64,.67),1,.35)
sp=[]
for sx in (-1.15,1.15):
    for sy in (-.45,.45):
        sp.append(rod('t',(sx,sy,0),(sx,sy,9.2),.045,truss,8))
    for k in range(12):
        z=k*.76; a,b=(-.45,.45) if k%2 else (.45,-.45)
        sp.append(rod('d',(sx,a,z),(sx,b,z+.76),.022,truss,6)); sp.append(rod('q',(sx,-.45,z),(sx,.45,z),.022,truss,6))
sp+=[rod('top',(-1.3,y,9.2),(1.3,y,9.2),.05,truss,8) for y in (-.45,.45)]
z=8.75
for k in range(8):
    tilt=math.radians(-2+k*2.6); y=-.62-.012*k*k
    for part in ('c','g'):
        o=box(part,(1.9,.62 if part=='c' else .03,.42),(0,0,0),cab if part=='c' else grid,.03 if part=='c' else 0)
        o.matrix_world=Matrix.Translation((0,y,z))@Matrix.Rotation(tilt,4,'X')@Matrix.Translation((0,0 if part=='c' else -.325,0)); sp.append(o)
    z-=.445
for i in (-1,0,1):
    sp+=[box('sub',(1.25,1.0,.95),(i*1.32,-.75,.5),cab,.03),box('sg',(1.15,.03,.85),(i*1.32,-1.265,.5),grid),box('led',(.06,.02,.03),(i*1.32+.5,-1.285,.86),amber)]
sp+=[box('foot',(4.4,2.6,.08),(0,-.2,.04),steel)]
join('speaker',sp)
join('koffer',[box('k',(1.0,.7,.34),(0,0,.17),cab,.02),*[lathe('r',[(.07,.3),(.075,.62),(.055,.62),(.05,.34)],steel,14,(x,0,0)) for x in (-.33,0,.33)],box('w',(1.02,.02,.06),(0,-.36,.28),warn)])
arm=[lathe('nabe',[(0,-.12),(.2,-.1),(.2,.1),(0,.12)],steel,20)]
for i in range(6):
    a=2*math.pi*i/6; e=(2.6*math.cos(a),2.6*math.sin(a),0); arm+=[rod('a',(0,0,0),e,.035,wood,8),rod('tr',e,(e[0]-.55*math.sin(a),e[1]+.55*math.cos(a),0),.07,tint2,10)]
w=join('rad_rotor',arm)
# ---------------------------------------------------------------- Zuschauer (Blick nach -Y = im Spiel +Z)
# Jedes Teil gibt es dreimal: nah (name), mittel (name_lo) und fern (name_xs)
def cl(x,a,b): x=max(0,min(1,(x-a)/(b-a))); return x*x*(3-2*x)
def organic(name, blobs, m, vox=.012, tris=1200, lo=130, xs=40, disp=None, smooth=6):
    bm=bmesh.new()
    for bl in blobs:
        a,b,r1,r2,sq=bl[:5]; sx=bl[5] if len(bl)>5 else 1; a,b=Vector(a),Vector(b); n=max(2,min(16,int((b-a).length/(min(r1,r2)*.35))+1))
        for i in range(n+1):
            t=i/n; r=r1+(r2-r1)*t
            bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=1,matrix=Matrix.Translation(a.lerp(b,t))@Matrix.Diagonal((r*sx,r*sq,r,1)))
    o=obj(name,bm,m); bpy.context.view_layer.objects.active=o
    md=o.modifiers.new('r','REMESH'); md.mode='VOXEL'; md.voxel_size=vox
    md=o.modifiers.new('s','SMOOTH'); md.iterations=smooth; md.factor=.5
    for k in 'rs': bpy.ops.object.modifier_apply(modifier=k)
    if disp:
        no=[v.normal.copy() for v in o.data.vertices]
        for v,q in zip(o.data.vertices,no): v.co=disp(v.co.copy(),q)
    full=o.data; tri=sum(len(p.vertices)-2 for p in full.polygons)
    for suf,n in (('',tris),('_lo',lo),('_xs',xs)):
        q=o if not suf else bpy.data.objects.new(name+suf,full.copy())
        if suf: bpy.context.collection.objects.link(q)
        else: q.data=full.copy()
        bpy.context.view_layer.objects.active=q; md=q.modifiers.new('d','DECIMATE'); md.ratio=min(1,n/tri); bpy.ops.object.modifier_apply(modifier='d')
        q.name=name+suf; q.data.name=name+suf; q.data.materials.clear(); q.data.materials.append(m)
        for p in q.data.polygons: p.use_smooth=True
    return o
N3=lambda c,x,y,z,o=0: noise.noise(Vector((c.x*x+o,c.y*y+o*1.7,c.z*z-o)))
def folds(amp=.008,f=(9,9,14),o=0):  # weiche Falten mit scharfem Grat
    def g(c,n):
        a=N3(c,*f,o); b=N3(c,f[0]*2.1,f[1]*2.1,f[2]*2.1,o+5); return c+n*amp*((1-abs(a)*2.4)*1.2-.5+b*.45)
    return g
def quilt(c,n):
    k=abs(math.sin((c.z-.86)*math.pi/.082+.35*N3(c,5,5,3))); return c+n*(.013*k**.55-.006+.004*N3(c,22,22,10))
def strands(amp,cut=True,f=(75,75,9)):  # Haarsträhnen; die Stirn bleibt frei
    def g(c,n):
        c=c+n*amp*(N3(c,*f)+.3*N3(c,f[0]*.4,f[1]*.4,f[2]*.8,3))
        if cut:
            k=cl(-c.y,.015,.05)*(1-cl(c.z,.185,.215)); c=c.lerp(Vector((0,.03,.14)),.45*k)
        return c
    return g
def rib(c,n):
    a=math.atan2(c.x,c.y); return c+n*(.0022*math.sin(a*46)+.004*N3(c,18,18,14))
def opening(c,n):  # Kapuze: Gesicht frei
    c=folds(.006,(13,13,13),2)(c,n); k=cl(-c.y,.035,.075)*cl(c.z,.02,.07)*(1-cl(c.z,.2,.235)); return c.lerp(Vector((0,.05,.14)),.6*k)
skin=mat('skin',(.7,.45,.33),0,.6); cloth=mat('cloth',(.5,.5,.5),0,.9); hair=mat('hair',(.08,.05,.03),0,.55)
S2=(-1,1)
trunk=lambda b,c:[((0,0,b),(0,.005,1.04),.19,.172,.74),((0,.005,1.04),(0,.018,1.33),.172,.186,.74),*[q for s in S2 for q in (((0,.008,1.425),(s*.15,.006,1.392),.08,.077,.95),((s*.15,.006,1.392),(s*.185,.004,1.35),.077,.066,.95))],((0,.012,1.42),(0,.004,1.505),.092,c,1)]
hood=[((s*.085,.02,1.475),(s*.055,.105,1.45),.04,.05,1) for s in S2]+[((-.055,.105,1.45),(.055,.105,1.45),.05,.05,1),((0,.118,1.42),(0,.128,1.34),.072,.038,.7)]
collar=[((.075*math.cos(i*math.pi/6),.008+.075*math.sin(i*math.pi/6),1.49),(.08*math.cos(i*math.pi/6),.014+.082*math.sin(i*math.pi/6),1.545),.02,.017,1) for i in range(-1,8)]
organic('p_legs',[p for s in S2 for p in (((s*.095,.005,.92),(s*.1,-.012,.5),.108,.074,1.02),((s*.1,-.012,.5),(s*.115,.012,.09),.072,.058,1.05),((s*.12,.035,.045),(s*.135,-.125,.036),.05,.043,1))],cloth,.013,1000,280,54,folds(.009,(10,10,17),4))
organic('p_torso',trunk(.87,.066)+hood,cloth,.011,1700,340,64,folds(.009,(8,8,13)))
organic('p_puff',trunk(.88,.07)+collar,cloth,.011,2200,380,64,quilt)
organic('p_coat',[((0,0,.56),(0,0,.95),.225,.18,.8)]+trunk(.93,.07)+collar,cloth,.012,1700,340,70,folds(.01,(8,8,5),7))
organic('p_pack',[((x,.205+.012*(1-abs(x)*9),.96),(x*.9,.195+.012*(1-abs(x)*9),1.33),.066,.058,.95) for x in (-.095,-.05,0,.05,.095)]+[((x,.262,1.0),(x,.258,1.13),.044,.04,.8) for x in (-.07,-.025,.025,.07)]+[q for s in S2 for q in (((s*.1,.15,1.33),(s*.108,.05,1.425),.014,.014,1,1.5),((s*.108,.05,1.425),(s*.115,-.1,1.35),.014,.014,1,1.5))]+[((-.03,.2,1.39),(.03,.2,1.39),.012,.012,1)],cloth,.009,1100,200,40,folds(.004,(12,12,12),9),3)
organic('p_scarf',[((.082*math.cos(i*math.pi/6),.012+.088*math.sin(i*math.pi/6),1.488+.012*math.sin(i*2)),(.082*math.cos((i+1)*math.pi/6),.012+.088*math.sin((i+1)*math.pi/6),1.488+.012*math.sin(i*2+2)),.04,.04,1) for i in range(12)]+[((.05,.115,1.47),(.075,.15,1.24),.035,.045,.5)],cloth,.01,900,120,30,folds(.007,(16,16,26),3))
# Beine eines Kindes, das auf den Schultern sitzt (Hüfte bei z=.92, Knie nach vorn)
organic('p_legs_sit',[p for s in S2 for p in (((s*.09,.02,.9),(s*.16,-.24,.87),.1,.08,1),((s*.16,-.24,.87),(s*.13,-.27,.5),.072,.055,1),((s*.13,-.27,.46),(s*.135,-.36,.4),.05,.042,1))],cloth,.013,900,140,50,folds(.008,(11,11,13),6))
# Kopf: Drehpunkt am Hals, Arm: Drehpunkt an der Schulter, Arm hängt nach unten
organic('p_head',[((0,.012,-.05),(0,.004,.09),.058,.054,1.05),((0,.014,.155),(0,.012,.185),.079,.081,1.2),((0,-.03,.075),(0,-.024,.12),.046,.062,1.05),((0,-.098,.128),(0,-.088,.155),.013,.009,1),*[((s*.08,.012,.118),(s*.082,.018,.138),.010,.0145,1.05,.5) for s in S2]],skin,.0075,1500,260,46,None,3)
organic('p_hair_a',[((0,.018,.17),(0,.014,.198),.086,.084,1.19),((0,.05,.1),(0,.04,.14),.056,.07,1.05)],hair,.008,1700,220,40,strands(.009),3)
organic('p_hair_b',[((0,.018,.17),(0,.014,.2),.09,.088,1.18),((0,.052,.15),(0,.074,.02),.084,.078,.85),((0,.074,.02),(0,.098,-.13),.078,.05,.62,1.25)],hair,.009,2300,260,46,strands(.009,True,(85,85,5)),3)
organic('p_hair_c',[((0,.018,.17),(0,.014,.195),.085,.083,1.18),((0,.05,.1),(0,.04,.14),.054,.07,1.05),((0,.108,.21),(0,.135,.2),.024,.03,1),((0,.135,.2),(0,.15,.02),.032,.018,.9)],hair,.008,2000,240,44,strands(.007,True,(80,80,8)),3)
organic('p_beanie',[((0,.016,.175),(0,.026,.225),.092,.08,1.16),((0,.034,.24),(0,.04,.262),.06,.04,1.1)]+[((.088*math.cos(i*math.pi/8),.016+.104*math.sin(i*math.pi/8),.16+.012*math.sin(i*math.pi/8)*-1),(.088*math.cos(i*math.pi/8),.016+.104*math.sin(i*math.pi/8),.188-.012*math.sin(i*math.pi/8)),.013,.013,1) for i in range(16)],cloth,.0075,1700,150,40,rib,2)
organic('p_cap',[((0,.014,.178),(0,.014,.205),.088,.082,1.16),((0,-.09,.185),(0,-.16,.172),.034,.03,.9,1.9)],cloth,.008,1000,130,40,lambda c,n:Vector((c.x,c.y,c.z+(.0 if c.y>-.1 else -.012*(abs(c.x)/.07)**2))),3)
organic('p_hoodup',[((0,.022,.16),(0,.03,.2),.105,.1,1.2),((0,.045,.12),(0,.04,.0),.1,.105,1.05),((0,.05,.0),(0,.05,-.06),.105,.12,.9)],cloth,.01,1500,170,44,opening,4)
organic('p_upper',[((0,0,-.02),(0,0,-.1),.062,.066,1.04),((0,0,-.1),(0,0,-.29),.066,.054,1.02)],cloth,.009,520,84,14,folds(.008,(13,13,19),1))
organic('p_fore',[((0,0,0),(0,0,-.225),.053,.042,1.02)],cloth,.008,460,76,14,folds(.007,(15,15,24),8))
organic('p_hand',[((0,0,-.235),(0,.002,-.305),.028,.037,1,.45)]+[((0,-.028+i*.019,-.31),(.008,-.03+i*.02,-.372+.008*abs(i-1.3)),.0098,.0082,1) for i in range(4)]+[((0,-.024,-.262),(.004,-.056,-.316),.013,.01,1)],skin,.0052,620,70,12,None,3)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'public/models/assets.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True)
print('EXPORT', {o.name:len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'})
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender/feuerwerk.blend'))

# ---------------------------------------------------------------- Vorschaubilder + Komodo-Taste
if RENDER:
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=True
    try:
        pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices()
        for d in pr.devices: d.use=True
        sc.cycles.device='GPU'
    except Exception as e: print('CPU',e)
    sc.render.film_transparent=True; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.3,.45,1); w.node_tree.nodes['Background'].inputs[1].default_value=.35
    def area(loc,e,s,c,tgt):
        l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=s; l.color=c; o=bpy.data.objects.new('a',l); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); return o
    cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); sc.collection.objects.link(cam); sc.camera=cam
    for o in bpy.data.objects:
        if o.type=='MESH': o.hide_render=True
    L=[area((4,-5,6),900,3,(1,.85,.7),(0,0,2.5)),area((-5,-2,3),500,2,(.55,.7,1),(0,0,2.5)),area((1,5,5),900,2,(1,.6,.35),(0,0,2.5))]
    sc.render.resolution_x=200; sc.render.resolution_y=360; cd.lens=85
    cam.location=(0,-15.5,4.2); cam.rotation_euler=(Vector((0,0,2.5))-cam.location).to_track_quat('-Z','Y').to_euler()
    for k,o in ([] if '--only-button' in sys.argv else R.items()):
        o.hide_render=False; sc.render.filepath=os.path.join(ROOT,f'public/thumbs/{k}.png'); bpy.ops.render.render(write_still=True); o.hide_render=True
    for o in L: bpy.data.objects.remove(o)
    # Taste
    sc.view_settings.view_transform='Standard'; MATS['glow'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.3
    lava=mat('lava',(.9,.12,.02),.1,.18,(1,.06,.005),.12)
    base=lathe('bz',[(0,0),(2.5,0),(2.5,.25),(2.38,.42),(1.95,.5),(1.85,.38),(1.8,.1),(0,.1)],mat('bezel',(.09,.095,.1),1,.32),96)
    ringg=lathe('rg',[(1.84,.36),(1.8,.42),(1.74,.36)],glow,96)
    claws=[]
    for i in range(12):
        a=2*math.pi*i/12; q=lathe('cl',[(.13,0),(.12,.1),(.07,.2),(0,.24)],gold,6,(2.17*math.cos(a),2.17*math.sin(a),.42),False); claws.append(q)
    dome=lathe('dm',[(1.68,.1),(1.68,.62),(1.6,.78),(1.35,.92),(.9,1.02),(0,1.06)],lava,96)
    t=bpy.data.curves.new('t','FONT'); t.body='KOMODO'; t.align_x='CENTER'; t.align_y='CENTER'; t.size=.6; t.extrude=.05; t.bevel_depth=.012; to=bpy.data.objects.new('t',t); to.location=(0,.2,1.05); sc.collection.objects.link(to)
    t2=t.copy(); t2.body='6000'; t2.size=.72; to2=bpy.data.objects.new('t2',t2); to2.location=(0,-.42,1.04); sc.collection.objects.link(to2)
    cream=mat('cream',(1,.9,.72),0,.35,(1,.8,.5),.25)
    for q in (t,t2): q.materials.append(cream)
    area((3,4,6),330,2,(1,.9,.8),(0,0,0)); area((-5,-3,4),260,3,(.6,.75,1),(0,0,0))
    sc.render.resolution_x=sc.render.resolution_y=480; cd.type='ORTHO'; cd.ortho_scale=5.2; cam.location=(0,-4.2,9); cam.rotation_euler=(Vector((0,.12,.3))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(ROOT,'public/thumbs/komodo-up.png'); bpy.ops.render.render(write_still=True)
    for q in (dome,to,to2): q.location.z-=.38
    lava.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.1
    sc.render.filepath=os.path.join(ROOT,'public/thumbs/komodo-down.png'); bpy.ops.render.render(write_still=True)
print('FERTIG')
