import bpy, numpy as np, sys
src,dst=sys.argv[-2:]
im=bpy.data.images.load(src); im.colorspace_settings.name='Non-Color'; W,H=im.size; a=np.empty(W*H*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(H,W,4)[::-1,:,:3]
wl=int(2924/4000*H); a=a[:wl]
def shrink(x,w):
    h=int(round(x.shape[0]*w/x.shape[1])); yi=np.linspace(0,x.shape[0],h+1).astype(int); xi=np.linspace(0,x.shape[1],w+1).astype(int)
    c=np.pad(x.cumsum(0,dtype=np.float64).cumsum(1),((1,0),(1,0),(0,0))); s=c[yi[1:]][:,xi[1:]]-c[yi[:-1]][:,xi[1:]]-c[yi[1:]][:,xi[:-1]]+c[yi[:-1]][:,xi[:-1]]
    return (s/((np.diff(yi)[:,None]*np.diff(xi)[None])[...,None])).astype(np.float32)
a=shrink(a,8192); h,w,_=a.shape; R,G,B=a[...,0],a[...,1],a[...,2]
# Himmel: bläulich und örtlich glatt
def box(x,r):
    c=np.pad(x,((r+1,r),(r+1,r)),mode='edge').cumsum(0,dtype=np.float64).cumsum(1); k=2*r+1; return ((c[k:,k:]-c[:-k,k:]-c[k:,:-k]+c[:-k,:-k])/k/k).astype(np.float32)
lum=.3*R+.59*G+.11*B; var=np.maximum(box(lum*lum,2)-box(lum,2)**2,0)**.5
blue=np.clip((B-np.maximum(R,G)*1.12-.012)/.05,0,1); smooth=np.clip(1-(var-.008)/.016,0,1); sky=blue*smooth
top=np.minimum.accumulate(np.where(box(sky,3)>.45,1.,0.),0)        # zusammenhängend von oben
sky=np.maximum(top*np.clip(blue*2,0,1),sky*(box(sky,6)>.55))
y=np.linspace(0,1,h)[:,None]; x=np.linspace(0,1,w)[None]
# spaltenweise weiter nach unten, solange es glatt bleibt (graurosa Horizont)
run=sky[0]>.0; run[:]=True; fl=np.zeros_like(sky,bool); v3=box(var,1)
for j in range(h):
    run&=(v3[j]<.0125)|(sky[j]>.5); fl[j]=run
fl[int(h*.955):]=False
acc=fl|(sky>.6)
# Himmelsfarbe je Zeile und Umgebung; alles Glatte in dieser Farbe ist ebenfalls Himmel (unter den Brückenseilen)
def wide(z,r):
    c=np.pad(z,((0,0),(r+1,r)),mode='edge').cumsum(1,dtype=np.float64); return (c[:,2*r+1:]-c[:,:-2*r-1]).astype(np.float32)
m=acc.astype(np.float32); den=wide(m,420)+1e-3; col=np.dstack([wide(a[...,k]*m,420)/den for k in range(3)]); dist=np.abs(a-col).max(-1)
near=(den>25)*np.clip((.05-dist)/.025,0,1)*np.clip((.02-var)/.01,0,1); near=np.where((x>.55)|(x<.06),near,0)
sky=np.maximum(np.maximum(sky,fl.astype(np.float32)),near*(y<.955))
al=np.clip(1-box(sky.astype(np.float32),1),0,1); al=np.clip((al-.5)/.45,0,1); al[:4]=0
edge=np.clip(np.minimum(x/.03,(1-x)/.03),0,1); al=al*(edge**1.2)
a=a.astype(np.float32); lin=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
rim=np.clip(1-box(al,3),0,1)[...,None]; lin*=1-.75*np.clip(rim*2.2,0,1)*(lin.max(-1,keepdims=True)<.35)
# blauen Dämmerungsschein aus den Fassaden nehmen
L=lin.mean(-1,keepdims=True); bl=np.clip(lin[...,2:3]-np.maximum(lin[...,0:1],lin[...,1:2]),0,1); lin[...,2:3]-=bl*.85
srgb=np.where(lin<=.0031308,lin*12.92,1.055*np.maximum(lin,1e-9)**(1/2.4)-.055)
out=np.dstack([np.clip(srgb,0,1),al]).astype(np.float32); o=bpy.data.images.new('o',w,h,alpha=True); o.colorspace_settings.name='Non-Color'; o.alpha_mode='CHANNEL_PACKED'; o.pixels.foreach_set(out[::-1].ravel()); o.filepath_raw=dst; o.file_format='PNG'; o.save(); print('STADT',w,h,al.mean())
