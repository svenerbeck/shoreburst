import { pfad } from './web.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SPEAKERS } from './pyro.js'; import { rng } from './shapes.js'; import { noiseTex, uShared } from './fx.js';
export const QUAY = 2.5, NEAR = 1; // Ebene 1 = Ufer/Publikum (nicht in der Spiegelung)
export const uDay = { value: 0 };
// Hellstes Feuerwerkslicht (Farbe, Richtung von der Kamera aus) – gemeinsam für Himmel, Dunst, Wasser und Lichtkanten
export const uAir = { uFlash: { value: new THREE.Color(0) }, uFDir: { value: new THREE.Vector3(0, 0.6, -0.8) }, uCity: { value: 1 } }; // uCity: 1 = Stadt beleuchtet, 0 = alle Lichter aus
export async function loadAssets() { const g = await new GLTFLoader().loadAsync(pfad('/models/assets.glb')), m = {}; g.scene.updateMatrixWorld(true); g.scene.children.forEach((c) => (m[c.name] = c)); return m; }
export const meshes = (o) => { const a = []; o.traverse((c) => c.isMesh && a.push(c)); return a; };
export function instances(scene, src, list, near = false) {
  const m = new THREE.Matrix4(); return meshes(src).map((c) => { const im = new THREE.InstancedMesh(c.geometry, c.material, list.length); list.forEach((q, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(...q.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q.r || 0, 0)), new THREE.Vector3(...(q.s || [1, 1, 1]))))); im.computeBoundingSphere(); if (near) { im.layers.set(NEAR); im.castShadow = true; } im.receiveShadow = near; scene.add(im); return im; });
}
// ---------------------------------------------------------------- Gemeinsames GLSL
// Luft: Dunst nimmt mit der Entfernung zu, trägt die Lichtglocke der Stadt und leuchtet in Richtung des Feuerwerks auf
const AIR = /* glsl */`
uniform float uDay,uCity; uniform vec3 uFlash,uFDir;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 dome(vec3 v){ float y=max(v.y,0.), c=.5-.5*v.z/max(length(v.xz),1e-4); return vec3(.0110,.0115,.0165)+uCity*vec3(.125,.076,.044)*(.35+.65*c*c)*(exp(-y*5.2)*.62+exp(-y*17.)*.5); }
vec3 air(vec3 c,vec3 w){ vec3 v=w-cameraPosition; float d=length(v); v/=d; float f=1.-exp(-max(d-25.,0.)*mix(.00125,.00055,smoothstep(0.,190.,w.y)));
  float k=max(dot(v,uFDir),0.); vec3 a=dome(vec3(v.x,.03*exp(-d*.001),v.z))*mix(.70,1.,smoothstep(500.,2600.,d))+min(uFlash,vec3(6.))*(.012+.06*k*k*k); return mix(c,mix(a,vec3(.60,.72,.90),uDay),f*(1.-.3*uDay)); }`;
// Straßenlampen am Ufer als Rechenformel statt echter Lichtquellen: zwei Reihen, alle 24 m
const LAMP = /* glsl */`
vec3 lampAt(vec3 w,vec3 n,float wrap){ vec3 s=vec3(0.); for(int i=0;i<2;i++){ vec3 l=i==0?vec3(12.-(mod(w.x,24.)),7.5-w.y,4.2-w.z):vec3(12.-mod(w.x+12.,24.),7.5-w.y,60.-w.z); float r2=dot(l,l)+.4; s+=vec3(1.,.60,.27)*max((dot(n,l/sqrt(r2))+wrap)/(1.+wrap),0.)/r2*(i==0?1.:.16); } return s*9.*(1.-uDay)*uCity; }`;
const patched = new Set();
/** Hängt Dunst (und optional eigene Shaderteile) an ein eingebautes Material */
export function hazed(mat, key = '', ext = {}) {
  if (patched.has(mat)) return mat; patched.add(mat);
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, uAir, { uDay }, ext.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vHW; ${ext.vPars || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${ext.vMain || ''}`).replace('#include <project_vertex>', '#include <project_vertex>\nvec4 hw_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nhw_=instanceMatrix*hw_;\n#endif\nvHW=(modelMatrix*hw_).xyz;');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHW; ${AIR} ${LAMP} ${ext.fPars || ''}`).replace('#include <opaque_fragment>', `${ext.out || ''}\n#include <opaque_fragment>\n${ext.noAir ? '' : 'gl_FragColor.rgb=air(gl_FragColor.rgb,vHW);'}`);
    for (const [k, v] of Object.entries(ext.after || {})) f = f.replace(`#include <${k}>`, `#include <${k}>\n${v}`); s.fragmentShader = f.replace('#include <lights_fragment_begin>', 'totalEmissiveRadiance*=uCity;\n#include <lights_fragment_begin>'); };
  mat.customProgramCacheKey = () => 'air' + key; return mat;
}
// Fassaden: Lichter folgen Nutzungen – Wohnungen (einzelne Zimmer, Treppenhaus), Büros (Etagenbänder), Läden im Erdgeschoss
const facade = (mat, office) => hazed(mat, 'fac' + office, {
  vPars: 'varying vec2 vCell; varying float vSeed;', vMain: 'vCell=uv;\n#ifdef USE_INSTANCING\nvSeed=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);\n#else\nvSeed=.37;\n#endif', fPars: `varying vec2 vCell; varying float vSeed; const float OFF=${office.toFixed(1)};`,
  after: { color_fragment: `
    vec2 fc=fract(vCell),id=floor(vCell); id.x+=floor(vSeed*917.); float fl=id.y; vec2 w=fwidth(vCell); float mip=smoothstep(.45,1.2,max(w.x,w.y));
    float s1=h21(vec2(vSeed*31.7,2.3)), s2=h21(vec2(vSeed*57.1,8.9)), s3=h21(vec2(vSeed*83.3,4.1)); float ground=OFF<.5||s2>.4?step(fl,.5)*step(-.5,fl):0.;
    vec2 lo=mix(vec2(.27,.20),vec2(.05,.30),OFF), hi=mix(vec2(.73,.79),vec2(.95,.86),OFF); lo=mix(lo,vec2(.07,.08),ground); hi=mix(hi,vec2(.93,.80),ground);
    vec2 e=max(w*.85,vec2(.035)); vec2 q=smoothstep(lo-e,lo+e,fc)*smoothstep(hi+e,hi-e,fc); float win=mix(q.x*q.y,(hi.x-lo.x)*(hi.y-lo.y),mip);
    float act=s1<.22?.012:mix(.05,.33,s1*s1); float hh=h21(id+.5), lit, avg;
    if(OFF<.5){ float ap=floor((id.x+floor(h21(vec2(fl,s2))*3.))/2.); lit=step(h21(vec2(ap*1.7,fl+s3*9.)),act*1.35)*step(hh,.8); avg=act; if(s2>.45&&abs(mod(id.x,8.)-floor(s3*8.))<.5){ lit=.32; hh=.55; } }
    else { float seg=floor(id.x/4.), band=step(h21(vec2(fl*1.3,s3*41.)),act*.75); lit=max(band*step(h21(vec2(seg,fl)),.72)*(.55+.45*step(.25,hh)),step(hh,.012+act*.10)); avg=act*.55; }
    float shop=ground*step(h21(vec2(floor(id.x/3.),s2*77.)),.5)*(s1<.22?.25:1.); lit=mix(lit,shop,ground); lit=mix(lit,avg,mip*(1.-ground));
    float tc=h21(id*1.7+3.1); if(OFF>.5) tc=mix(tc,.55+.45*h21(vec2(fl,s2)),.8); if(ground>.5) tc=h21(vec2(floor(id.x/3.),s3*7.));
    vec3 wc=tc<.42?vec3(1.,.50,.19):tc<.72?vec3(1.,.66,.36):tc<.90?vec3(1.,.86,.66):tc<.97?vec3(.78,.92,1.):vec3(.30,.48,1.);
    float br=h21(id*2.3+7.7); br=mix(.10+.30*br+1.15*pow(br,7.),.26,mip); if(OFF>.5) br=.12+.42*h21(vec2(fl,s1*13.)); br*=mix(1.,1.7,ground); br*=(.62+.55*fc.y)*(1.-.62*step(.62,h21(id+9.4))*smoothstep(.62,.5,fc.y));
    vec3 wall=mix(vec3(.40,.36,.31),vec3(.62,.56,.47),s2)*mix(1.,.62,OFF)*(.8+.4*s3); wall*=.9+.1*step(.06,fc.y);
    diffuseColor.rgb=mix(wall,vec3(.045,.055,.07)+uDay*vec3(.10,.15,.20),win);`,
    roughnessmap_fragment: 'roughnessFactor=mix(.85,.2,win*(1.-mip));',
    emissivemap_fragment: `float sg=exp(-max(vHW.y-2.,0.)*.15); totalEmissiveRadiance+=(wc*win*lit*br*1.9+wall*(1.-win)*(vec3(1.,.60,.29)*sg*(.10+.16*s3)+vec3(.010,.0085,.0085)))*(1.-uDay*.93);` } });
/** Kachelbare Wasser-/Bodentextur: RG = Neigung, B = Rauschen, mit Mipmaps gegen Flimmern */
function waveTex(N = 256) {
  const R = rng(91), wv = Array.from({ length: 46 }, (_, i) => { const k = 1.5 + 26 * (i / 46) ** 1.7, a = (R() - 0.5) * 2.5 + (R() < 0.5 ? 0 : Math.PI), x = Math.round(Math.cos(a) * k * 0.8), y = Math.round(Math.sin(a) * k) || 1; return [x, y, R() * 6.283, 0.24 / (1 + 0.09 * k)]; }), f = new Float32Array(N * N * 2), d = new Uint8Array(N * N * 4), nz = noiseTex(N).image.data; let q = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0; for (const [kx, ky, p, A] of wv) { const c = Math.cos((kx * x + ky * y) / N * 6.283185 + p) * A, l = Math.hypot(kx, ky); a += c * kx / l; b += c * ky / l; } const i = (y * N + x) * 2; f[i] = a; f[i + 1] = b; q = Math.max(q, Math.abs(a), Math.abs(b)); }
  for (let i = 0; i < N * N; i++) d.set([127.5 + f[i * 2] / q * 127, 127.5 + f[i * 2 + 1] / q * 127, nz[i * 4], 255], i * 4);
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function buildWorld(scene, renderer, A) {
  const R = rng(21), W = { spin: [] }, L = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.02;
  const hemi = new THREE.HemisphereLight(0x8fa4d0, 0x2a2018, 0.05); scene.add(hemi); W.hemi = hemi;
  const sun = new THREE.DirectionalLight(0xfff4e2, 0); sun.position.set(0, 205, -190); sun.target.position.set(0, 0, 25); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 60, bottom: -60, near: 60, far: 420 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target); W.sun = sun;
  const nt = noiseTex(), wt = waveTex(); W.nt = nt;
  // Himmel: Lichtglocke über der Stadt, tiefe weiche Wolken, von unten orange und vom Feuerwerk farbig beleuchtet
  W.sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uDay, uT: { value: 0 }, uN: { value: nt }, ...uAir }, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `${AIR} uniform float uT; uniform sampler2D uN; varying vec3 vD; float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float n2(vec2 p){ return texture2D(uN,p).r*.55+texture2D(uN,p*2.3+.37).r*.28+texture2D(uN,p*5.9+.71).r*.17; }
    void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 n=dome(d);
      vec2 cu=d.xz/(d.y+.22)*.105+uT*vec2(.00045,.0002); float wv=n2(cu*.6+3.1), c=smoothstep(.34,.72,n2(cu+wv*.09)), c2=smoothstep(.36,.75,n2(cu+wv*.09+vec2(0.,.022)));
      vec3 g=floor(d*170.), f=fract(d*170.)-.5; float s=h(g); n+=step(.9988,s)*exp(-dot(f,f)*26.)*(.05+.16*fract(s*991.))*vec3(.9,.95,1.)*smoothstep(.25,.6,y)*(1.-c);
      float edge=clamp(.55+1.5*(c-c2),.2,1.4), vis=smoothstep(.0,.16,y); n=mix(n,n*.55+mix(vec3(.004,.0045,.006),vec3(.034,.0235,.0175),uCity)*edge*(.35+1.1*exp(-y*2.6)),c*vis);
      float fd=max(dot(d,uFDir),0.); vec3 fc=min(uFlash,vec3(8.)); n+=fc*(.010*pow(fd,2.)+.035*pow(fd,9.)+c*vis*edge*(.018+.08*pow(fd,4.)));
      vec3 day=mix(vec3(.66,.80,.97),vec3(.10,.28,.74),pow(y,.5))*1.1; day=mix(day,vec3(1.2,1.18,1.15)*(.72+.4*edge),c*.8*vis); day+=vec3(1.,.94,.8)*(.8*pow(fd,40.)+.2*pow(fd,5.));
      gl_FragColor=vec4(mix(n,day,uDay),1.); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), W.sky); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  // Wasser: sichtbare Wellen verschieben das Spiegelbild, unsichtbar kleine ziehen es senkrecht zu Lichtstreifen
  const water = new Reflector(new THREE.PlaneGeometry(7000, 1400), { textureWidth: 1024, textureHeight: 640, clipBias: 0.02, multisample: 0, shader: { name: 'Wasser', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uN: { value: null }, uD: { value: 0 }, uDay: { value: 0 }, uFlash: { value: null }, uFDir: { value: null }, uCity: { value: 1 } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW; void main(){ vU=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${AIR} uniform sampler2D tDiffuse,uN; uniform float uT,uD; varying vec4 vU; varying vec3 vW;
    vec2 sl(vec2 p){ return texture2D(uN,p).rg*2.-1.; }
    void main(){ vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; vec2 p=vW.xz, fw=normalize(V.xz+1e-5);
      vec2 s=sl(p/97.+uT*vec2(.008,.012))*.35+sl(mat2(.8,.6,-.6,.8)*p/31.-uT*vec2(.019,.031))*.38+sl(mat2(.6,-.8,.8,.6)*p/8.3+uT*vec2(.055,.081))*.27; float calm=.55+.9*texture2D(uN,p/420.+uT*.0011).b; s*=calm;
      float sv=dot(s,fw), sh=dot(s,vec2(-fw.y,fw.x)); vec2 uv=vU.xy/vU.w; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float far=smoothstep(20.,260.,dist), sp=mix(.09,.17,far)*(.6+.55*calm); vec3 c=vec3(0.); float tw=0.;
      for(int i=0;i<8;i++){ float k=(float(i)+j)/8.; float g=exp(-k*1.9); vec2 o=vec2(sh*(.010+.05*V.y)+(k-.4)*sv*.012,-(sv*.075+k*k*sp-.012)); vec2 q=uv+o; q=vec2(clamp(q.x,.002,.998),abs(q.y)); c+=min(texture2D(tDiffuse,min(q,vec2(.998))).rgb,vec3(7.))*g; tw+=g; } c/=tw;
      float ct=clamp(V.y+sv*.10,0.,1.), f=.07+.93*pow(1.-ct,3.4); vec3 deep=mix(vec3(.0055,.0062,.0066)+min(uFlash,vec3(6.))*.0011,vec3(.035,.10,.11),uD); gl_FragColor=vec4(air(mix(deep,c*vec3(1.35,1.40,1.42),min(f,.80)),vW),1.); }` } });
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0, -600); scene.add(water); W.water = water; water.camera?.layers.set(0);
  const wu = water.material.uniforms; wu.uN.value = wt; wu.uDay = uDay; wu.uFlash = uAir.uFlash; wu.uFDir = uAir.uFDir; wu.uCity = uAir.uCity;
  // Uferpromenade: nasse Granitplatten, alles aus Weltkoordinaten gerechnet, damit sich nichts sichtbar wiederholt
  const near = (g, m, p) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.layers.set(NEAR); o.receiveShadow = true; scene.add(o); return o; };
  const gm = hazed(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), 'boden', { uniforms: { uN: { value: wt } }, fPars: 'uniform sampler2D uN; float nz(vec2 p){return texture2D(uN,p).b;}',
    after: { color_fragment: `vec2 P=vHW.xz; float m1=nz(P*.021), m2=nz(mat2(.8,.6,-.6,.8)*P*.13), m3=nz(mat2(.28,.96,-.96,.28)*P*.71); vec2 T=P/vec2(.78,.52), tw=fwidth(T); T.x+=.5*mod(floor(T.y),2.)+h21(vec2(floor(T.y),3.))*.3; vec2 ti=floor(T), tf=fract(T); float jt=1.-smoothstep(.004,.016+tw.x,min(tf.x,1.-tf.x))*smoothstep(.006,.024+tw.y,min(tf.y,1.-tf.y)); float tfd=exp(-max(tw.x,tw.y)*5.); jt=mix(.05,jt,tfd);
      float pud=smoothstep(.50,.60,m1*.62+m2*.38+m3*.10-.02), wet=smoothstep(.25,.6,m1*.4+m2*.6); vec3 gc=vec3(.135,.130,.122)*(1.+(h21(ti)-.5)*.38*tfd)*(.62+.75*m3)*(.75+.5*m2); gc*=1.-mix(.6,.4,uDay)*jt; gc*=mix(mix(1.,.5,wet)*mix(1.,.45,pud),1.05,uDay); diffuseColor.rgb=gc;`,
      roughnessmap_fragment: 'roughnessFactor=mix(mix(mix(.62,.30,wet)+.2*(m3-.4),.07,pud),.75,uDay);',
      normal_fragment_maps: `vec2 gs=(texture2D(uN,P*.9).rg*2.-1.)*.10+(texture2D(uN,mat2(.6,.8,-.8,.6)*P*.17).rg*2.-1.)*.035; gs*=mix(1.,.06,pud)*exp(-length(vHW-cameraPosition)*.03); normal=normalize((viewMatrix*vec4(gs.x+(h21(ti+.3)-.5)*.02*(1.-pud),1.,gs.y+(h21(ti+.6)-.5)*.02*(1.-pud),0.)).xyz);`,
      emissivemap_fragment: `totalEmissiveRadiance+=gc*lampAt(vHW,vec3(0.,1.,0.),0.)*1.6;` },
    out: `{ vec3 gv=normalize(vHW-cameraPosition), rf=reflect(gv,vec3(0.,1.,0.)); float fr=.02+.98*pow(1.-max(-gv.y,0.),5.); float ws=mix(.10+.2*wet,1.,pud); outgoingLight+=fr*ws*(dome(rf)+min(uFlash,vec3(6.))*.05*pow(max(dot(rf,uFDir),0.),6.))*(1.-uDay); }` });
  const gr = near(new THREE.PlaneGeometry(440, 110), gm, [0, QUAY, 57]); gr.rotation.x = -Math.PI / 2;
  near(new THREE.BoxGeometry(440, 5, 1.2), hazed(new THREE.MeshStandardMaterial({ color: 0x3a3833, roughness: 0.9 })), [0, QUAY - 2.38, 2.2]);
  const back = new THREE.Mesh(new THREE.BoxGeometry(7000, 4, 1200), hazed(new THREE.MeshStandardMaterial({ color: 0x0f0f11, roughness: 0.95 }))); back.position.set(0, QUAY - 2.15, 602.5); scene.add(back);
  instances(scene, A.railing, L(90, (i) => ({ p: [-180 + i * 4, QUAY, 2.7] })), true);
  instances(scene, A.lamp, L(16, (i) => ({ p: [-180 + i * 24, QUAY, 4.2] })), true);
  instances(scene, A.lamp, L(15, (i) => ({ p: [-168 + i * 24, QUAY, 60] })), true);
  instances(scene, A.tree, L(16, (i) => ({ p: [-170 + i * 22 + R() * 4, QUAY, 48 + R() * 8], r: R() * 6, s: [1.2, 1.1 + R() * 0.5, 1.2] })), true);
  instances(scene, A.bench, L(12, (i) => ({ p: [-150 + i * 27, QUAY, 46], r: Math.PI })), true);
  // ---------------------------------------------------------------- Stadt
  const KIND = ['b_tower_a', 'b_tower_b', 'b_tower_c', 'b_office', 'b_block', 'b_altstadt', 'b_ufer_a', 'b_ufer_b', 'b_ufer_c'], WID = { b_office: 40, b_block: 31, b_altstadt: 36, b_ufer_a: 27, b_ufer_b: 19, b_ufer_c: 33.4 };
  KIND.flatMap((k) => meshes(A[k])).forEach((m) => { if (m.material.name.startsWith('facade')) facade(m.material, m.material.name === 'facade_b' ? 1 : 0); });
  const far = new THREE.Group(); scene.add(far); W.far = far; // gebaute Stadt am anderen Ufer (nur Drohne), sonst Fotokulisse
  const place = Object.fromEntries(KIND.map((k) => [k, []])), here = Object.fromEntries(KIND.map((k) => [k, []])), pick = (o) => { let r = R(), k; for (k in o) if ((r -= o[k]) < 0) return k; return k; };
  const put = (k, X, Z, s = 1, r = 0) => (Z > 0 ? here : place)[k].push({ p: [X, 1.5, Z], r: r + (R() < 0.5 ? 0 : Math.PI), s: [1, s, 1] });
  // Uferzeile: Haus an Haus, unterbrochen von Querstraßen, Park und Domplatz
  const free = (X) => (X > -138 && X < -66) || (X > 34 && X < 92), sh = [];
  for (let X = -660; X < 660;) { const k = pick({ b_ufer_a: 0.4, b_ufer_b: 0.26, b_ufer_c: 0.14, b_altstadt: 0.12, b_block: 0.08 }), w = WID[k]; if (!free(X) && !free(X + w)) { put(k, X + w / 2, -339, 0.92 + R() * 0.2); sh.push(X + w / 2); } X += w + (R() < 0.17 ? 11 + R() * 6 : 0.05); }
  // Dahinter Blockbebauung, nach hinten lockerer und etwas höher
  for (let r = 0; r < 8; r++) { const Z = -374 - r * 47, half = 640 + r * 70; for (let X = -half + R() * 30; X < half;) { const k = pick({ b_ufer_a: 0.3, b_ufer_b: 0.2, b_block: 0.24, b_altstadt: 0.1, b_ufer_c: 0.08, b_office: 0.08 }), w = WID[k]; if (!(r < 2 && X > 28 && X < 88) && R() > 0.06) put(k, X + w / 2, Z - R() * 12, 0.9 + R() * 0.28 + r * 0.035); X += w + (R() < 0.3 ? 8 + R() * 22 : 0.5); } }
  // Zwei Gruppen von Hochhäusern
  const towers = [['c', -252, -470, 0.86], ['a', -214, -512, 1.02], ['b', -286, -520, 0.8], ['c', -178, -560, 1.12], ['b', -236, -585, 0.95], ['c', 318, -505, 0.95], ['b', 356, -545, 0.88], ['a', 292, -575, 0.94], ['c', 398, -600, 1.1], ['b', -486, -560, 0.62], ['b', 74, -690, 0.6]]; towers.forEach(([k, x, z, s]) => put('b_tower_' + k, x, z, s, R() < 0.4 ? Math.PI / 2 : 0));
  for (let X = -380; X <= 380; X += 44) put(R() < 0.4 ? 'b_office' : 'b_block', X, 128 + R() * 10, 0.9 + R() * 0.5);
  for (const s of [-1, 1]) for (let Z = 20; Z < 130; Z += 38) put('b_block', s * 235, Z, 1 + R(), Math.PI / 2);
  for (const k in place) { if (place[k].length) instances(far, A[k], place[k]); if (here[k].length) instances(scene, A[k], here[k]); }
  // Bäume am anderen Ufer: dichter Park, sonst einzelne Baumreihen mit Lücken
  const tr = []; for (let X = -640; X < 640; X += 6.5 + R() * 5) { const park = X > -140 && X < -64; if (!park && Math.sin(X * 0.021) + R() * 0.9 < 0.35) continue; tr.push({ p: [X, 1.4, -322 - R() * 4], r: R() * 6, s: [1, 0.85 + R() * 0.5, 1] }); if (park) for (let j = 0; j < 3; j++) tr.push({ p: [X + R() * 6, 1.4, -330 - j * 9 - R() * 6], r: R() * 6, s: [1.3, 1.1 + R() * 0.7, 1.3] }); } instances(far, A.tree_far, tr);
  const land = new THREE.Mesh(new THREE.BoxGeometry(7000, 4, 3400), hazed(new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 0.95 }))); land.position.set(0, -0.4, -2015); far.add(land);
  const add = (n, p, r = 0, to = far) => { const o = A[n]; o.position.set(...p); o.rotation.y = r; to.add(o); return o; };
  meshes(A.landmark_dom).forEach((m) => { if (m.material.name === 'stone') hazed(m.material, 'dom', { after: { emissivemap_fragment: 'totalEmissiveRadiance+=vec3(1.,.66,.34)*(.15*exp(-max(vHW.y-2.,0.)*.055)+.012)*(.45+.55*abs(normalize(cross(dFdx(vHW),dFdy(vHW))).z))*(1.-uDay);' } }); });
  add('landmark_dom', [62, 1.5, -345]); add('landmark_tvtower', [168, 1.5, -560]); add('landmark_bridge', [285, 0, -150], Math.PI / 2);
  add('wheel_stand', [-178, 35.6, -322]); const wheel = add('wheel_rim', [-178, 35.6, -322]); W.spin.push(wheel); W.cab = L(24, () => { const c = A.wheel_cabin.clone(); far.add(c); return c; });
  W.ledMat = meshes(wheel).find((m) => m.material.name === 'led')?.material;
  // Punktlichter der Stadt in einem Zug: Uferlampen, rote Warnlichter, Autos auf der Uferstraße
  const lp = [], lc = [], lm = [], pt = (x, y, z, c, size, mode = 0, sp = 0) => { lp.push(x, y, z); lc.push(...c); lm.push(size, mode, sp || R() * 6.28); };
  for (let X = -640; X < 640; X += 13 + R() * 9) { if (X > -132 && X < -72 && R() < 0.7) continue; const q = R(), k = 0.45 + R() * 0.9, c = q < 0.62 ? [1, 0.52, 0.16] : q < 0.9 ? [1, 0.74, 0.42] : [0.85, 0.93, 1]; pt(X, 6.4 + R(), -316.5 - R(), c.map((v) => v * k * 5), 1.5); }
  for (let i = 0; i < 90; i++) { const q = R(), k = 0.2 + R() * 0.7; pt((R() - 0.5) * 1500, 5 + R() * 5, -360 - R() * 330, (q < 0.7 ? [1, 0.5, 0.17] : [0.9, 0.93, 1]).map((v) => v * k), 1.6); }
  for (let i = 0; i < 260; i++) { const z = -760 - 2200 * R() ** 1.6, q = R(), k = 0.5 + R() * 1.6; pt((R() - 0.5) * (1700 - z * 1.3), 5 + R() * 14, z, (q < 0.72 ? [1, 0.5, 0.17] : [0.9, 0.93, 1]).map((v) => v * k), 2.2); }
  for (const s of [-1, 1]) for (let i = 0; i < 70; i++) { const x = s * (640 + R() ** 1.5 * 1500), k = 0.4 + R() * 1.6; pt(x, 5 + R() * 9, -318 - R() ** 2 * 260, (R() < 0.75 ? [1, 0.52, 0.18] : [0.9, 0.93, 1]).map((v) => v * k), 1.6); }
  towers.filter((_, i) => [1, 3, 5, 8].includes(i)).forEach(([k, x, z, s]) => pt(x, { a: 113, b: 90, c: 112 }[k] * s + 1.5, z + 6, [2.6, 0.1, 0.05], 1.5, 1));
  for (let i = 0; i < 22; i++) pt((R() - 0.5) * 1200, 2.9, -318.5, i % 2 ? [1.5, 1.35, 1.1] : [1, 0.05, 0.03], 0.8, 2, (i % 2 ? 1 : -1) * (9 + R() * 5));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('aC', new THREE.Float32BufferAttribute(lc, 3)); lg.setAttribute('aM', new THREE.Float32BufferAttribute(lm, 3));
  W.lights = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...uAir, uDay, uT: { value: 0 }, uPx: uShared.uPx }, vertexShader: 'attribute vec3 aC,aM; uniform float uT,uPx; varying vec3 vC; void main(){ vec3 p=position; float b=1.; if(aM.y>1.5) p.x=mod(p.x+uT*aM.z+640.,1280.)-640.; else if(aM.y>.5) b=.25+.75*smoothstep(-.2,.5,sin(uT*2.1+aM.z)); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float px=aM.x*uPx/max(1.,-m.z), q=max(px,1.6); gl_PointSize=q*5.; vC=aC*b*min(1.,px*px/(q*q))*exp(m.z*.0009); }',
    fragmentShader: 'uniform float uDay,uCity; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; float g=exp(-r*r*26.)+.045*(1.-r)*(1.-r); gl_FragColor=vec4(vC*g*(1.-uDay*.9)*uCity,1.); }' });
  const lights = new THREE.Points(lg, W.lights); lights.frustumCulled = false; far.add(lights);
  // Wenige Leuchtschriften mit allgemeinen Wörtern
  [['HOTEL', '#ff4a30', -26, 27, 11], ['KINO', '#ffb347', 138, 25.5, 9], ['THEATER', '#ffd9a8', -330, 26, 14], ['APOTHEKE', '#3dff8a', 212, 7.2, 8]].forEach(([t, c, x, y, w]) => { const X = sh.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), o = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), hazed(new THREE.MeshBasicMaterial({ map: sign(t), color: new THREE.Color(c).multiplyScalar(0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 'schrift', { noAir: 1, out: 'outgoingLight*=(1.-uDay*.8)*uCity*diffuseColor.a;' })); o.position.set(X, y, -330.6); far.add(o); });
  // Vordere Plattform für Bodeneffekte, dahinter eine große leere Abschussplattform; bestückt nur mit flachen Mörserkisten
  const steel = hazed(new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.8, metalness: 0.25 })), raft = (w, d, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, d), steel); o.position.set(0, 0.62, z); scene.add(o); }; raft(96, 13, -26); raft(196, 124, -147);
  instances(scene, A.koffer, Array.from({ length: 200 }, (_, i) => ({ p: [-88 + (i % 25) * 7.3 + R() * 2, 1.42, -92 - Math.floor(i / 25) * 15 - R() * 4], r: R() < 0.5 ? 0 : Math.PI / 2, s: [1.6, 1.5, 1.6] })));
  // Echte Stadt: Panorama „Lower Manhattan from Brooklyn“ (King of Hearts, CC BY-SA 3.0) auf einem Zylinderbogen um den Zuschauerplatz
  const ARC = 112 * Math.PI / 180, RAD = 470, HIGH = RAD * ARC * 1871 / 8192, cyl = new THREE.CylinderGeometry(RAD, RAD, HIGH, 96, 1, true, Math.PI - ARC / 2, ARC), pic = new THREE.TextureLoader().load(pfad('/textures/stadt.webp')); pic.colorSpace = THREE.SRGBColorSpace; pic.anisotropy = 8; pic.minFilter = THREE.LinearMipmapLinearFilter;
  const photo = new THREE.Mesh(cyl, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { ...uAir, uDay, uPic: { value: pic } }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=vec2(1.-uv.x,uv.y); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D uPic; varying vec2 vU; varying vec3 vW; ${AIR} void main(){ vec4 t=texture2D(uPic,vU); float al=smoothstep(.72,.99,t.a); if(al<.01) discard; float ed=min(min(texture2D(uPic,vU+vec2(.0005,0.)).a,texture2D(uPic,vU-vec2(.0005,0.)).a),texture2D(uPic,vU+vec2(0.,.0022)).a); vec3 c=t.rgb*mix(.3,1.,smoothstep(.5,1.,ed)); float l=dot(c,vec3(.3,.59,.11)); vec3 n=c*(.26+1.8*l)*.74*uCity+vec3(.0022,.0025,.0034)*(1.-uCity); vec3 v=normalize(vW-cameraPosition); float k=max(dot(v,uFDir),0.); n+=min(uFlash,vec3(6.))*mix(.012+.05*sqrt(min(l,.05)),.012+.2*sqrt(l),uCity)*(.25+.75*k*k);
      n=mix(n,air(n,vW),.62); float d=sqrt(clamp(l,0.,1.)); vec3 day=mix(vec3(.30,.32,.36),c/max(l,.02)*.34,.3)*(.62+1.25*d); day=mix(day,vec3(.60,.72,.90),.42+.18*smoothstep(0.,90.,vW.y)); gl_FragColor=vec4(mix(n,day,uDay),al); }` }));
  photo.position.set(0, 1.2 + HIGH / 2, 34); photo.renderOrder = -5; photo.frustumCulled = false; scene.add(photo); W.photo = (on) => { photo.visible = on; far.visible = !on; }; W.photo(true);
  instances(scene, A.koffer, L(23, (i) => ({ p: [-44 + i * 4, 1.42, -23.2] })));
  instances(scene, A.speaker, SPEAKERS.map((q) => ({ p: [q.x, QUAY, q.z], s: q.delay ? [0.8, 0.85, 0.8] : [1, 1, 1] })), true);
  const DIM = { amber: 0.3, led: 0.16, glow: 0.3, podlight: 0.3, redlight: 0.4 };
  scene.traverse((o) => { const m = o.material; if (!o.isMesh || !m?.isMeshStandardMaterial) return; if (!m.userData.dim && DIM[m.name]) { m.userData.dim = 1; m.emissiveIntensity *= DIM[m.name]; } hazed(m); });
  W.update = (t) => { const d = uDay.value; W.sky.uniforms.uT.value = W.lights.uniforms.uT.value = t; wu.uT.value = t; wu.uD.value = d; wheel.rotation.z = t * 0.05; W.cab.forEach((c, i) => { const a = t * 0.05 + i * Math.PI / 12; c.position.set(-178 + Math.cos(a) * 30, 35.6 + Math.sin(a) * 30, -322); }); if (W.ledMat) W.ledMat.emissive.setHSL(0.07 + 0.05 * Math.sin(t * 0.11), 0.75, 0.55);
    hemi.intensity = 0.13 + d * 0.85; sun.intensity = d * 11; scene.environmentIntensity = 0.02 + d * 0.16; };
  return W;
}
function sign(t) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.font = '600 92px Helvetica, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = x.shadowColor = '#fff'; x.shadowBlur = 16; x.fillText(t, 256, 66, 470); const q = new THREE.CanvasTexture(c); q.anisotropy = 4; return q; }
