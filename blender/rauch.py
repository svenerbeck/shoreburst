"""Rendert plastische Rauchballen als Volumen (Cycles) aus drei Lichtrichtungen.
Ergebnis public/textures/rauch.png: 4x2 Ballen, R = Licht von rechts, G = von oben, B = von vorn, A = Dichte."""
import bpy, os, math, sys
import numpy as np
from mathutils import Vector
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PX=256; TMP=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=40; sc.cycles.use_denoising=True; sc.cycles.volume_bounces=5; sc.cycles.max_bounces=6
try:
    pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices()
    for d in pr.devices: d.use=True
    sc.cycles.device='GPU'
except Exception as e: print(e)
sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=PX; sc.view_settings.view_transform='Raw'; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_mode='RGBA'
sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; sc.world.node_tree.nodes['Background'].inputs[1].default_value=.03
bpy.ops.mesh.primitive_cube_add(size=2.2); c=bpy.context.object; m=bpy.data.materials.new('r'); m.use_nodes=True; c.data.materials.append(m); n=m.node_tree; n.nodes.clear(); L=n.links.new
def N(t,**k):
    o=n.nodes.new(t)
    for a,b in k.items(): setattr(o,a,b)
    return o
def M(op,a,b=None,cl=False):
    o=N('ShaderNodeMath',operation=op,use_clamp=cl)
    for i,v in enumerate((a,b)):
        if v is None: continue
        if isinstance(v,(int,float)): o.inputs[i].default_value=v
        else: L(v,o.inputs[i])
    return o.outputs[0]
out=N('ShaderNodeOutputMaterial'); vol=N('ShaderNodeVolumePrincipled'); vol.inputs['Color'].default_value=(.96,.96,.96,1); vol.inputs['Anisotropy'].default_value=.25; L(vol.outputs[0],out.inputs['Volume'])
co=N('ShaderNodeTexCoord').outputs['Object']; off=N('ShaderNodeVectorMath',operation='ADD'); L(co,off.inputs[0])
w=N('ShaderNodeTexNoise'); w.inputs['Scale'].default_value=1.7; w.inputs['Detail'].default_value=5; L(off.outputs[0],w.inputs['Vector'])
sub=N('ShaderNodeVectorMath',operation='SUBTRACT'); L(w.outputs['Color'],sub.inputs[0]); sub.inputs[1].default_value=(.5,.5,.5)
sc1=N('ShaderNodeVectorMath',operation='SCALE'); L(sub.outputs[0],sc1.inputs[0]); sc1.inputs['Scale'].default_value=1.0
wp=N('ShaderNodeVectorMath',operation='ADD'); L(co,wp.inputs[0]); L(sc1.outputs[0],wp.inputs[1])
ln=N('ShaderNodeVectorMath',operation='LENGTH'); L(wp.outputs[0],ln.inputs[0])
off2=N('ShaderNodeVectorMath',operation='ADD'); L(wp.outputs[0],off2.inputs[0]); L(off.outputs[0],off2.inputs[1])
def worley(scale):
    v=N('ShaderNodeTexVoronoi',feature='SMOOTH_F1'); v.inputs['Scale'].default_value=scale; v.inputs['Smoothness'].default_value=.25; L(off2.outputs[0],v.inputs['Vector']); return v.outputs['Distance']
bil=M('ADD',M('MULTIPLY',worley(1.6),.55),M('ADD',M('MULTIPLY',worley(3.6),.3),M('MULTIPLY',worley(8.),.17)))
fine=N('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value=7; fine.inputs['Detail'].default_value=8; fine.inputs['Roughness'].default_value=.62; L(off2.outputs[0],fine.inputs['Vector'])
shape=M('SUBTRACT',.86,M('ADD',ln.outputs['Value'],M('ADD',M('MULTIPLY',bil,.62),M('MULTIPLY',fine.outputs['Fac'],.34))))
L(M('MULTIPLY',M('MULTIPLY',shape,9.,True),26.),vol.inputs['Density'])
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); cam.data.type='ORTHO'; cam.data.ortho_scale=2.2; cam.location=(0,-6,0); cam.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(cam); sc.camera=cam
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); sun.data.energy=4; sun.data.angle=.35; sc.collection.objects.link(sun)
atlas=np.zeros((PX*2,PX*4,4),np.float32)
for i in range(8):
    off.inputs[1].default_value=(i*7.3,i*3.1,i*5.7); ch=[]
    for d in ((1,-.35,.1),(.1,-.35,1),(.05,-1,.1)):
        sun.rotation_euler=(-Vector(d)).to_track_quat('-Z','Y').to_euler(); p=os.path.join(TMP,'r.exr'); sc.render.filepath=p; bpy.ops.render.render(write_still=True)
        im=bpy.data.images.load(p,check_existing=False); a=np.empty(PX*PX*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(PX,PX,4); ch.append(a.copy()); bpy.data.images.remove(im)
    al=ch[0][...,3]; t=np.stack([np.where(al>.004,k[...,:3].mean(-1)/np.maximum(al,.02),0) for k in ch]+[al],-1); r,cx=1-i//4,i%4; atlas[r*PX:(r+1)*PX,cx*PX:(cx+1)*PX]=t
atlas[...,:3]/=max(1e-6,np.percentile(atlas[...,:3][atlas[...,3]>.3],99)); atlas=np.clip(atlas,0,1)
im=bpy.data.images.new('rauch',PX*4,PX*2,alpha=True,float_buffer=False); im.colorspace_settings.name='Non-Color'; im.alpha_mode='CHANNEL_PACKED'; im.pixels.foreach_set(atlas.ravel()); im.filepath_raw=os.path.join(ROOT,'public/textures/rauch.png'); im.file_format='PNG'; im.save(); print('RAUCH OK',float(atlas[...,3].mean()))
