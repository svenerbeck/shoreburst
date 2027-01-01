import { pfad } from './web.js';
import * as THREE from 'three';
import { shapePoints, rng } from './shapes.js';
// ---------------------------------------------------------------------------
// Partikelphysik läuft geschlossen im Vertex-Shader: Luftwiderstand, Schwerkraft, Wind,
// nachglühende Funken entlang der Flugbahn, Flackern, Knistern, Umformen.
// ---------------------------------------------------------------------------
const DRAG = 1.12; // am echten Aufnahmen gemessen: Radius 110/230/330 px nach 0,35/0,7/1,2 s
export const uShared = { uPx: { value: 700 }, uWind: { value: new THREE.Vector3(1.6, 0, 0.4) }, uGain: { value: 1 } };
// Luftwirbel: überlagerte ABC-Strömungen – exakte, quellfreie Lösungen der Strömungsgleichungen, die Teilchen chaotisch falten.
// Drei Wirbelgrößen (22, 8, 3 m), Geschwindigkeit nach Kolmogorow ∝ Größe^⅓. Funken und Rauch hängen im selben Feld,
// deshalb verbiegen sich benachbarte Spuren gemeinsam. Vermessen am echten Aufnahmen: rund 5 % des Radius nach 2 s.
export const TURB = `
vec3 abc(vec3 q){ return vec3(sin(q.z)+.8*cos(q.y),1.1*sin(q.x)+cos(q.z),.8*sin(q.y)+1.1*cos(q.x)); }
vec3 eddy(vec3 p,float t){ vec3 q=vec3(.8*p.x+.6*p.z,p.y,-.6*p.x+.8*p.z), w=vec3(p.x,.6*p.y-.8*p.z,.8*p.y+.6*p.z); return 1.35*abc(p*.2+vec3(0.,t*.25,3.1))+.72*abc(q*.55+vec3(1.7,-t*.5,t*.3))+.26*abc(w*1.5+vec3(t*.9,4.2,-t*.7)); }
vec3 carry(vec3 p,float age,float t){ float a=min(age,6.), h=a/3.; vec3 q=p; float k=smoothstep(.15,1.7,age); for(int i=0;i<3;i++) q+=eddy(q,t)*h*k; return q-p-vec3(0.,.9*age*age/(1.+.5*age),0.)+uWind*age*.35; }`;
const VERT = /* glsl */`
attribute vec4 aA; attribute vec3 aJ; attribute vec3 aO; attribute vec3 aC;
uniform float uT,uR,uLife,uG,uPx,uCut,uMorph,uEffect,uSpark,uGain,uSize,uHasC,uScl,uStar; uniform vec4 uMove; uniform vec3 uC1,uC2,uTail,uWind,uO; uniform mat3 uRot;
varying vec3 vC; varying float vA; flat varying float vQ;
const float K=${DRAG.toFixed(2)}; uniform float uWig,uFlat;
${TURB}
vec3 path(float t){
  float e=1.-exp(-K*t); vec3 d=position*uR*e*mix(.74+.34*sqrt(aA.w)+.3*step(.965,aA.w),.97+.05*aA.w,uFlat)+vec3(sin(aA.z*97.),cos(aA.w*83.),sin(aA.w*61.+aA.z*31.))*uR*.022*e*(1.-.75*uFlat);
  if(uMove.x>0.){ float m=smoothstep(uLife*.34,uLife*.86,t); d*=1.-uMove.x*m*m; }
  if(uMove.z>0.) d*=1.+uMove.z*sin(t*8.5)*smoothstep(.25,.8,t);
  vec3 o=aO*uScl*mix(1.,exp(-K*1.6*t),uMorph); d+=o;
  if(uMove.y>0.){ float a=uMove.y*t*t/(1.2+t); float c=cos(a),s=sin(a); d.xy=mat2(c,s,-s,c)*d.xy; }
  if(uMove.w>0.){ float q=smoothstep(.15,.9,t); d+=uR*uMove.w*q*vec3(sin(t*7.+aA.z*41.),cos(t*6.+aA.z*67.),sin(t*5.+aA.z*23.)); }
  d+=vec3(sin(t*37.+aA.z*91.),cos(t*34.+aA.w*77.),sin(t*41.+aA.z*53.))*uWig*smoothstep(0.,.35,t);
  d=uRot*d; float g=uG*(t-e/K)/K; d.y-=g; d+=uWind*.5*(t-e/K); return d; }
void main(){
  float L=uLife*(.78+.38*aA.z); vQ=0.; float a=0.,sz=1.; vec3 col=vec3(0.),p=vec3(0.); float cut=uCut>0.?1.-smoothstep(uCut-.05,uCut+.12,uT):1.;
  vec3 base=mix(uC1,uC2,smoothstep(.3,.62,uT/uLife)); if(uHasC>.5) base=aC; float gst=1.; if(uEffect==4.){ float ph=sin(uT*3.1-position.x*2.4+position.y*.8); base=mix(uC1,uC2,smoothstep(-.25,.25,ph)); gst=.12+1.5*smoothstep(.15,.6,abs(ph)); }
  if(aA.x<.5){ // Stern + kurze Bewegungsspur
    float t=uT-aA.y*(.5+min(uT,1.)); if(t>0.&&uT<L){ p=path(t);
      float f=1.-smoothstep(.62,1.,uT/L); a=f*exp(-aA.y*26.)*cut*gst;
      float w=exp(-uT*7.); col=mix(base,vec3(1.,.95,.85),w*.85)*(1.75+13.*w); sz=1.12+1.3*w;
      if(uEffect==2.&&uT>uLife*.16){ float on=step(.86,fract(uT*(3.6+3.*aA.z)+aA.w*7.)); a*=on*step(aA.y,.001); col=base*14.*(.35+1.5*aA.z*aA.z); sz=5.6+4.2*aA.z; vQ=1.+aA.w; } else if(uEffect==2.) a=0.;
      if(uEffect==1.) a*=.45+.9*step(.5,fract(uT*(9.+7.*aA.z)+aA.w*5.)); } }
  else if(aA.x<1.5){ // Funke, der sich vom Stern löst, treibt und verglüht
    float te=aA.y*L, s=uT-te, sl=uSpark*(.4+1.*aA.w); if(s>0.&&s<sl){ float q=1.-exp(-3.*s);
      p=path(te)+aJ*uR*.028*q; p+=eddy(uO+p,uT)*s*smoothstep(0.,.5,s); p.y-=2.6*s*s/(1.+.45*s); p+=uWind*s*.45; float u=s/sl;
      a=pow(1.-u,1.6)*(1.-.45*aA.y); float hot=exp(-s*2.2); col=mix(uTail*vec3(1.,.42,.14),uTail,hot)*(1.+4.4*hot)*(.35+1.5*aA.w*aA.w); sz=.36;
      if(uEffect==1.) { float on=step(.72,fract(uT*(7.+6.*aA.z)+aA.w*13.)); a*=.25+3.2*on; } } }
  else { // Mikroexplosion am Lebensende
    float tc=L*(.5+.62*aA.w), s=uT-tc; if(s>0.&&s<.3){ p=path(tc)+aJ*uR*.085*(1.-exp(-11.*s)); a=(1.-s/.3)*step(.25,fract(s*31.+aA.z*3.)); col=vec3(1.,.88,.62)*9.; sz=.85; } a*=cut; }
  if(a<=.002){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; vA=0.; vC=vec3(0.); return; }
  vec4 mv=viewMatrix*vec4(uO+p,1.); gl_Position=projectionMatrix*mv; float px=uSize*sz*uPx/max(1.,-mv.z);
  float m=max(px,1.15); vA=a*min(1.,(px*px)/(m*m)*1.5); gl_PointSize=min(m*1.9,90.); vC=col*uGain; }`;
const FRAG = /* glsl */`varying vec3 vC; varying float vA; flat varying float vQ; void main(){ vec2 d=gl_PointCoord-.5; float r=dot(d,d)*4.; if(r>1.) discard; if(vQ>.5){ float R=sqrt(r), an=atan(d.y,d.x)+vQ*3.; float ray=pow(abs(cos(an*3.)),26.)*.8+pow(abs(cos(an*4.+.7)),40.)*.45; float core=exp(-r*420.)*2.6+exp(-r*90.)*.5; float halo=exp(-R*7.5)*.11*(1.-R); vec3 c=mix(vC,vec3(dot(vC,vec3(.4))),clamp(core,0.,.85))*core+vC*(halo+ray*exp(-R*9.)*.22*(1.-R)); gl_FragColor=vec4(c*vA,1.); return; } gl_FragColor=vec4(vC*vA*exp(-r*5.),1.); }`;
// Leuchtspur je Stern: ein Band entlang der wirklich geflogenen Bahn, Breite wenige Zehntel Bildpunkte bis Millimeterstärke
const SEG = 40;
const HEAD = VERT.slice(0, VERT.indexOf('void main(){')).replace('attribute vec4 aA; attribute vec3 aJ;', 'attribute vec4 aA; attribute vec2 aQ;').replace('uniform vec4 uMove;', 'uniform vec4 uMove; uniform vec2 uRes; uniform float uTrailT;')
  + 'vec3 at(float te,float age){ vec3 p=uO+path(te); return p+carry(p,age,uT); }\n';
const RIB_V = HEAD.replace('varying float vA; flat varying float vQ;', 'varying float vA,vX,vT,vAge,vH,vP,vG,vSol,vW; flat varying float vR,vG2; varying vec3 vE; uniform float uIgn;') + `
void main(){ float L=uLife*(.7+.5*aA.z*(.6+.4*aA.w)); vX=aQ.y; vG2=smoothstep(.4,1.2,uTrailT); vR=floor(aA.z*997.)+aA.w*131.; float cut=uCut>0.?1.-smoothstep(uCut-.05,uCut+.12,uT):1.; float ign=uIgn*(.8+.4*aA.w); float bri=.55+.75*aA.z;
  vec3 base=mix(uC1,uC2,smoothstep(.35,.62,uT/uLife)); if(uHasC>.5) base=aC; float gst=1.;
  if(uEffect==4.){ float ph=sin(uT*3.1-position.x*2.4+position.y*.8); base=mix(uC1,uC2,smoothstep(-.25,.25,ph)); gst=.05+1.5*smoothstep(.15,.6,abs(ph)); }
  float u=uT/L, on=smoothstep(ign-.05,ign+.06,uT), after=max(uT-L,0.); float headOn=(1.-smoothstep(.8,1.,u))*step(uT,L);
  float a=cut*gst*step(.002,uT); if(uEffect==1.) headOn*=.4+1.*step(.45,fract(uT*(9.+7.*aA.z)+aA.w*5.)); if(uEffect==2.) headOn*=1.-smoothstep(uLife*.1,uLife*.2,uT);
  float ti=uEffect==5.?1.-smoothstep(.5,.66,u):0.; vec3 hot=mix(base,vec3(1.,.95,.9),max(ti,.12)); vC=mix(vec3(1.,.36,.07)*2.3,hot*(uEffect==5.&&ti<.5?7.:9.5),on)*bri*headOn;
  vE=uEffect==5.?vec3(1.,.8,.55):mix(uTail,vec3(1.,.82,.55),.12);
  float dur=uTrailT*(.55+.45*smoothstep(0.,.4,uT))*(.75+.5*aA.w), now=min(uT,L), te=max(now-aQ.x*dur,0.), tb=max(te-.012,0.); if(te<=0.&&aQ.x>.02) te=0.; float ag=uT-te; vT=te; vAge=ag; vW=smoothstep(ign-.03,ign+.05,te);
  if(a<=.002||(uTrailT<.3&&u>=1.)||after>dur+.6){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 A=projectionMatrix*viewMatrix*vec4(at(te,ag),1.), B=projectionMatrix*viewMatrix*vec4(at(tb,uT-tb),1.); if(A.w<.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec2 d=(A.xy/A.w-B.xy/max(B.w,.5))*uRes*.5; float len=length(d); vP=max(len/max(te-tb,.004),4.); d=len>.0005?d/len:vec2(1.,0.);
  float mp=uSize*uPx/A.w, sol=clamp((now-te)/.27,0.,1.); vSol=sol; float w=mix(.36,mix(1.05,.2,pow(sol,.7))+.62*max(min(ag,1.8)-.15,0.)*step(.3,uTrailT),max(vW,.0)); vG=max(.8,mp*.13); vH=max(mp*w,1.15); vec2 off=vec2(-d.y,d.x)*aQ.y*vH; if(aQ.x<.001) off+=d*vH*.9;
  A.xy+=off/uRes*2.*A.w; gl_Position=A; vA=a*min(1.,.35+mp*w/vH); }`;
// Kopf: massiver, weißglühender Strich. Dahinter einzelne Körner, die dort stehen bleiben, wo sie sich gelöst haben, streuen und über Gold nach Rot verglühen
const RIB_F = `uniform float uT; varying float vA,vX,vT,vAge,vH,vP,vG,vSol,vW; flat varying float vR,vG2; varying vec3 vC,vE; float h(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){ float x=vX*vX; vec2 gT=vec2(dFdx(vT),dFdy(vT)),gX=vec2(dFdx(vX),dFdy(vX)); float iT=1./max(length(gT),1e-5),iX=1./max(length(gX),1e-5); float solid=exp(-x*3.2)*pow(max(1.-vSol,0.),1.4); vec3 c=mix(vC,vec3(max(vC.r,max(vC.g,vC.b)))*vec3(1.,.97,.93),exp(-x*9.)*.55*(1.-vSol))*solid;
  float fila=exp(-x*2.)*(1.-vW); float gr=.45+1.3*step(.42,h(floor(vT*85.)+vR)); c+=mix(vec3(1.,.42,.1),vec3(1.,.2,.018),smoothstep(0.,.25,vAge))*fila*gr*2.7*exp(-vAge*2.9);
  if(vW>.02&&vSol>.05){ for(int i=0;i<3;i++){ float rate=i==0?31.:i==1?53.:88., q=vT*rate+float(i)*19.7, k=floor(q), r1=h(k+vR+float(i)*5.), r2=h(k*1.31+vR+7.), r3=h(k*2.17+vR+3.); float dy=(fract(q)-.5-(r2-.5)*.6)/rate*iT, dx=(vX-(r1-.5)*1.7)*iX; float g=vG*(.7+.9*r3); float e=exp(-(dx*dx+dy*dy)/(g*g));
    float life=(.35+1.5*r3*r2+.25*r1)*(1.+.9*vG2), lf=clamp(max(vAge,0.)/life,0.,1.); float tw=.45+1.1*step(.4,h(k+floor(uT*21.+r2*9.)*3.7+vR)); float b=min(1.,.12+iT/(rate*g*1.5))*(1.-lf)*(1.-lf)*tw*(.35+3.4*r3*r3)*step(r1*.9,1.25-vAge*.6); c+=mix(mix(vE,vec3(1.,.93,.82),.55*(1.-lf)),vE*vec3(1.,.33,.1),smoothstep(.25,.95,lf))*e*b*3.4*vW*smoothstep(.05,.4,vSol); } }
  gl_FragColor=vec4(max(c,0.)*max(vA,0.),1.); }`;
// Rauchknoten entlang jeder Sternbahn: kleine Blender-Ballen, die verwirbeln, wachsen und je nach Lichtrichtung hell oder dunkel sind
export const LIT = `for(int i=0;i<6;i++){ vec3 l=uLP[i]-c; float d2=dot(l,l); vec3 e=uLC[i]*vec3(.8,.94,1.16)*46./(4800.+d2); vec3 d=normalize((viewMatrix*vec4(l,0.)).xyz+1e-4); d.xy=transpose(R)*d.xy; if(q1<=.5) d.x=-d.x; float so=clamp(1.-d2/(r*r*2.5),0.,1.); d*=1.-.55*so; vX+=e*max(d.x,0.); vXm+=e*max(-d.x,0.); vY+=e*max(d.y,0.); vYm+=e*max(-d.y,0.); vZ+=e*(max(d.z,0.)+.28*max(-d.z,0.)+.55*so); }`;
export const PUFF_F = `uniform sampler2D uTex; varying vec2 vU,vQ,vQ2; varying float vA,vHot,vMix; varying vec3 vX,vXm,vY,vYm,vZ; void main(){ vec2 b=clamp(.5+(vU-.5)*.62,.006,.994); vec2 u1=(b+vQ)/vec2(4.,2.),u2=(b+vQ2)/vec2(4.,2.); vec4 t=mix(texture2D(uTex,u1,.8),texture2D(uTex,u2,.8),vMix); float al=mix(texture2D(uTex,u1,3.1).a,texture2D(uTex,u2,3.1).a,vMix); t.rgb/=max(t.a,.3); t.a=al*(.55+.45*t.a); vec2 e2=vU-.5; float a=t.a*vA*smoothstep(.95,.0,dot(e2,e2)*4.4); if(a<.004) discard; vec3 m=vec3(clamp(t.b*1.15-t.r*.75,.05,1.),clamp(t.b*1.15-t.g*.75,.05,1.),0.); vec3 c=vX*t.r+vXm*m.x+vY*t.g+vYm*m.y+vZ*t.b; c+=vHot*vec3(1.,.93,.82)*.8*t.b; gl_FragColor=vec4(min(c,vec3(4.)),a); }`;
const SMK_V = HEAD.replace('varying float vA; flat varying float vQ;', 'varying float vA,vHot,vMix; varying vec2 vU,vQ,vQ2; varying vec3 vX,vXm,vY,vYm,vZ; uniform vec3 uLP[6],uLC[6]; uniform float uDay;') + `
void main(){ float L=uLife*(.7+.5*aA.z*(.6+.4*aA.w)), te=-log(1.-aA.x*(1.-exp(-K*L*.9)))/K, ag=uT-te; vHot=0.; float a=.25*smoothstep(.2,1.4,ag)*exp(-ag*.42)*(.35+.9*aA.y)*(1.-.93*smoothstep(.3,.8,aA.x))*smoothstep(.0,.16,aA.x); if(ag<=0.||a<.006){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; return; }
  float q1=fract(aA.y*71.3),q2=fract(aA.y*37.7+aA.z); vec3 rnd=vec3(q1,q2,fract(aA.y*19.1))-.5; float g=min(ag,4.); vec3 c=at(te,ag)+rnd*(.2+.5*g); float r=(1.3+1.9*q2*q2)*(1.1+2.1*pow(g,.65)); vec4 s0=viewMatrix*vec4(at(te,ag),1.),s1=viewMatrix*vec4(at(te+.03,ag),1.); float an=atan(s1.y-s0.y,s1.x-s0.x)+(q1-.5)*(.8+.8*min(ag,2.)); float st=mix(2.4,1.5,smoothstep(0.,1.6,ag)); mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an));
  vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=R*(aQ*vec2(q1>.5?1.:-1.,1.)*vec2(st,.8))*r*1.35; gl_Position=projectionMatrix*mv; float ph=ag*.8+q1*9.,k=mod(floor(ph)+floor(fract(aA.y*13.7)*8.),8.),k2=mod(k+1.,8.); vU=aQ+.5; vQ=vec2(mod(k,4.),floor(k/4.)); vQ2=vec2(mod(k2,4.),floor(k2/4.)); vMix=smoothstep(.1,.9,fract(ph)); vA=a; vec3 amb=vec3(.003,.0036,.005)+uDay*vec3(.5,.53,.6); vX=vXm=vY=vYm=vZ=amb; ${LIT} }`;
export const uRes = { value: new THREE.Vector2(1440, 860) };
const QUAD = (() => { const q = [], ix = []; for (let i = 0; i <= SEG; i++) { const s = (i / SEG) ** 1.35; q.push(s, -1, s, 1); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } return { q: new THREE.Float32BufferAttribute(q, 2), ix }; })();
const EFF = { keiner: 0, funkeln: 1, strobe: 2, knistern: 3, geist: 4, titan: 5 };
const lin = (h) => new THREE.Color(h);
const move = (m) => (m === 'implosion' ? [0.94, 0, 0, 0] : m === 'wirbel' ? [0, 1.5, 0, 0] : m === 'puls' ? [0, 0, 0.13, 0] : m === 'schwarm' ? [0, 0, 0, 0.085] : [0, 0, 0, 0]);
const grav = (s) => (s.motion === 'schweben' ? 0 : s.gravity * 9);
// Figuren (Herz, Schmetterling, Text …) brauchen saubere Linien, Bomben leben von der Unregelmäßigkeit
const FLAT = (s) => !['kugel', 'doppelkugel', 'weide', 'palme', 'krone', 'kreuz'].includes(s.shape);
// Dieselbe Bahn auf der CPU – nötig, damit Folgestufen exakt an den Sternen ansetzen
function cpuPath(s, d, w, o, morph, t) {
  const e = 1 - Math.exp(-DRAG * t), [im, sw, pu] = move(s.motion); let k = s.size * e * (FLAT(s) ? 0.97 + 0.05 * w : 0.74 + 0.34 * Math.sqrt(w) + (w > 0.965 ? 0.3 : 0));
  if (im) { let m = Math.min(1, Math.max(0, (t / s.life - 0.34) / 0.52)); m = m * m * (3 - 2 * m); k *= 1 - im * m * m; }
  if (pu) k *= 1 + pu * Math.sin(t * 8.5) * Math.min(1, Math.max(0, (t - 0.25) / 0.55));
  const f = morph ? Math.exp(-DRAG * 1.6 * t) : 1; let x = d[0] * k + o[0] * f, y = d[1] * k + o[1] * f; const z = d[2] * k + o[2] * f;
  if (sw) { const a = sw * t * t / (1.2 + t), c = Math.cos(a), q = Math.sin(a); [x, y] = [x * c - y * q, x * q + y * c]; } return [x, y, z];
}
// Möglichst weit verteilte Sterne als Startpunkte der Tochterexplosionen
function spread(stars, n) { const D = stars.map(() => 1e9), out = [0]; while (out.length < n) { const l = stars[out[out.length - 1]].d; let b = 0; stars.forEach((q, i) => { D[i] = Math.min(D[i], (q.d[0] - l[0]) ** 2 + (q.d[1] - l[1]) ** 2 + (q.d[2] - l[2]) ** 2); if (D[i] > D[b]) b = i; }); out.push(b); } return out; }
const sag = (s, t) => grav(s) * (t - (1 - Math.exp(-DRAG * t)) / DRAG) / DRAG;
/** Baut die Geometrien aller Stufen einer Rakete vor (einmalig, danach verzögerungsfrei zündbar). */
export function buildShow(spec, quality = 1) {
  const out = []; let prev = null, at = 0, drop = 0;
  spec.stages.forEach((s, si) => {
    at += s.delay; const each = s.origin === 'sterne' && prev, morph = s.origin === 'verwandeln' && prev; if (prev) drop += sag(prev.s, s.delay);
    const R = rng(si * 77 + 5), prevAt = (i) => { const q = prev.stars[i % prev.stars.length]; return cpuPath(prev.s, q.d, q.w, q.o, prev.morph, s.delay); };
    const subs = each ? Math.min(18, prev.stars.length) : 1, seeds = each ? spread(prev.stars, subs) : null, per = each ? Math.max(16, Math.round(s.count / subs)) : s.count, stars = [];
    for (let k = 0; k < subs; k++) { const sh = shapePoints(s, per, k + 3 + si), o0 = each ? prevAt(seeds[k]) : null;
      const tw = each ? new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6.3, R() * 6.3, R() * 6.3)) : null, mag = each ? 0.7 + 0.55 * R() : 1, late = new THREE.Vector3();
      sh.pos.forEach((d0, i) => { const d = tw ? late.set(...d0).applyQuaternion(tw).multiplyScalar(mag).toArray() : d0; stars.push({ d, w: R(), z: R(), o: each ? o0 : morph ? prevAt(Math.floor(i * prev.stars.length / per)) : [0, 0, 0], c: sh.col?.[i] }); }); }
    const sparks = Math.round((s.trail > 0.02 ? 6 + s.trail * 62 : 0) * quality * Math.min(1, 300 / stars.length + 0.15)), heads = s.effect === 'strobe' ? 1 : 0, cr = s.effect === 'knistern' ? 14 : 0;
    const per1 = heads + sparks + cr, n = stars.length * per1, P = new Float32Array(n * 3), A = new Float32Array(n * 4), J = new Float32Array(n * 3), O = new Float32Array(n * 3), C = new Float32Array(n * 3); let v = 0;
    for (const q of stars) for (let i = 0; i < per1; i++, v++) {
      P.set(q.d, v * 3); O.set(q.o, v * 3); if (q.c) C.set(q.c, v * 3); const type = i < heads ? 0 : i < heads + sparks ? 1 : 2;
      A.set([type, type === 0 ? i * 0.011 : type === 1 ? Math.pow((i - heads + R()) / sparks, 1.25) * 0.97 : 0, q.z, type === 0 ? q.w : type === 1 ? R() : q.w], v * 4);
      if (type) { const a = R() * 6.283, y = R() * 2 - 1, r = Math.sqrt(1 - y * y) * (0.3 + R()); J.set([Math.cos(a) * r, y * (0.3 + R()), Math.sin(a) * r], v * 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.BufferAttribute(A, 4)); g.setAttribute('aJ', new THREE.BufferAttribute(J, 3)); g.setAttribute('aO', new THREE.BufferAttribute(O, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 3));
    const rib = new THREE.InstancedBufferGeometry(); rib.setIndex(QUAD.ix); rib.setAttribute('aQ', QUAD.q); const M = stars.length, rp = new Float32Array(M * 3), ra = new Float32Array(M * 4), ro = new Float32Array(M * 3), rc = new Float32Array(M * 3);
    stars.forEach((q, i) => { rp.set(q.d, i * 3); ra.set([0, 0, q.z, q.w], i * 4); ro.set(q.o, i * 3); if (q.c) rc.set(q.c, i * 3); }); rib.setAttribute('position', new THREE.InstancedBufferAttribute(rp, 3)); rib.setAttribute('aA', new THREE.InstancedBufferAttribute(ra, 4)); rib.setAttribute('aO', new THREE.InstancedBufferAttribute(ro, 3)); rib.setAttribute('aC', new THREE.InstancedBufferAttribute(rc, 3)); rib.instanceCount = M;
    const wisp = new THREE.InstancedBufferGeometry(); { const pl = new THREE.PlaneGeometry(1, 1), W = each || s.life < 0.9 || s.size < 30 ? 0 : Math.min(M, 64), KN = 30, n = W * KN, wp = new Float32Array(n * 3), wa = new Float32Array(n * 4), wo = new Float32Array(n * 3); const q2 = new Float32Array(8); for (let i = 0; i < 4; i++) { q2[i * 2] = pl.attributes.position.getX(i); q2[i * 2 + 1] = pl.attributes.position.getY(i); }
      for (let i = 0; i < W; i++) { const q = stars[Math.floor(i * M / W)]; for (let k = 0; k < KN; k++) { const z = i * KN + k; wp.set(q.d, z * 3); wa.set([(k + 0.25 + 0.5 * R()) / KN, R(), q.z, q.w], z * 4); wo.set(q.o, z * 3); } } wisp.index = pl.index; wisp.setAttribute('aQ', new THREE.BufferAttribute(q2, 2)); wisp.setAttribute('position', new THREE.InstancedBufferAttribute(wp, 3)); wisp.setAttribute('aA', new THREE.InstancedBufferAttribute(wa, 4)); wisp.setAttribute('aO', new THREE.InstancedBufferAttribute(wo, 3)); wisp.instanceCount = n; }
    const next = spec.stages[si + 1], cut = next?.origin === 'verwandeln' || next?.origin === 'sterne' ? next.delay : 0;
    const flat = FLAT(s);
    const c = lin(s.colors[0]), tail = s.trail > 0.45 && !each ? lin('#ffb020').lerp(c, 0.12) : c.clone().lerp(lin('#ffc58a'), 0.3);
    out.push({ s, at, drop, geo: g, rib, wisp, cut, morph: !!morph, flat, hasC: stars.some((q) => q.c), tail, n, c1: c, c2: lin(s.colors[1]), subs: each ? stars.filter((_, i) => i % per === 0).map((q) => q.o) : null });
    prev = { s, stars, morph: !!morph };
  });
  out.anyFlat = out.some((q) => q.flat); return out;
}
export const disposeShow = (show) => show?.forEach((q) => { q.geo.dispose(); q.rib.dispose(); q.wisp.dispose(); });

const SM_N = 1700;
export class FX {
  constructor(scene) {
    this.scene = scene; this.live = []; this.pool = []; this.flash = 1; this.sum = 0;
    this.lights = Array.from({ length: 6 }, () => { const l = new THREE.PointLight(0xffffff, 0, 0, 2); scene.add(l); return l; });
    this.cands = [];
    // Düsenfunken: Ringpuffer
    const N = (this.SN = 44000), g = new THREE.BufferGeometry(); this.sp = { p: new THREE.BufferAttribute(new Float32Array(N * 3), 3), v: new THREE.BufferAttribute(new Float32Array(N * 3), 3), c: new THREE.BufferAttribute(new Float32Array(N * 3), 3), t: new THREE.BufferAttribute(new Float32Array(N * 2).fill(-99), 2), i: 0 };
    g.setAttribute('position', this.sp.p); g.setAttribute('aV', this.sp.v); g.setAttribute('aC', this.sp.c); g.setAttribute('aT', this.sp.t);
    this.spMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNow: { value: 0 }, uPx: uShared.uPx, uWind: uShared.uWind, uGain: uShared.uGain },
      vertexShader: `attribute vec3 aV,aC; attribute vec2 aT; uniform float uNow,uPx,uGain; uniform vec3 uWind; varying vec3 vC; varying float vA; flat varying float vQ; void main(){ vQ=0.; float s=uNow-aT.x,u=s/aT.y; if(s<0.||u>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vC=vec3(0.);vA=0.;return;} vec3 p=position+aV*(1.-exp(-3.*s))/3.; p.y-=3.*s*s/(1.+s); p+=uWind*s*.5; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float px=.42*uPx/max(1.,-mv.z),m=max(px,1.1); gl_PointSize=min(m*1.9,40.); vA=(1.-u)*(1.-u)*min(1.,px*px/(m*m)*1.3)*min(1.,9./m); float h=exp(-s*3.); vC=mix(aC*vec3(1.,.4,.12),aC*vec3(1.2,1.1,1.),h)*(1.2+11.*h)*uGain; }`, fragmentShader: FRAG });
    const pts = new THREE.Points(g, this.spMat); pts.frustumCulled = false; scene.add(pts);
    // Rauch: beleuchtete Billboards
    const q = new THREE.InstancedBufferGeometry(); const pl = new THREE.PlaneGeometry(1, 1); q.index = pl.index; q.setAttribute('position', pl.attributes.position); q.instanceCount = SM_N;
    this.sm = { a: new THREE.InstancedBufferAttribute(new Float32Array(SM_N * 4), 4), b: new THREE.InstancedBufferAttribute(new Float32Array(SM_N * 4).fill(-99), 4), i: 0 }; q.setAttribute('aP', this.sm.a); q.setAttribute('aS', this.sm.b);
    this.lp = this.lights.map(() => new THREE.Vector3()); this.lc = this.lights.map(() => new THREE.Vector3());
    const tx = new THREE.TextureLoader().load(pfad('/textures/rauch.png')); tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.anisotropy = 2;
    this.smMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNow: { value: 0 }, uWind: uShared.uWind, uLP: { value: this.lp }, uLC: { value: this.lc }, uDay: { value: 0 }, uN: { value: noiseTex() }, uTex: { value: tx } },
      // Rauchballen aus Blender: R, G, B = Helligkeit bei Licht von rechts, oben, vorn. So hat jeder Ballen echte Licht- und Schattenseiten.
      vertexShader: `attribute vec4 aP,aS; uniform float uNow,uDay; uniform vec3 uWind,uLP[6],uLC[6]; ${TURB} varying vec2 vU,vQ,vQ2; varying float vA,vHot,vMix; varying vec3 vX,vXm,vY,vYm,vZ;
void main(){ float s=uNow-aS.x,u=s/aS.y; vHot=0.; if(s<0.||u>1.){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; return; } float hot=step(.9,aS.z); float r=aP.w*(.6+.75*(1.-exp(-1.3*s))+.07*s); float q1=fract(aS.w*71.3),q2=fract(aS.w*37.7);
  vec3 c=aP.xyz+carry(aP.xyz,s,uNow)+vec3(0.,.9*s*s/(1.+.5*s)+s*.3,0.)+uWind*s*(.6+.5*q1); float an=q2*6.2832+(q1-.5)*s*.16; mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an)); vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=R*(position.xy*vec2(q1>.5?1.:-1.,1.))*r*1.5; gl_Position=projectionMatrix*mv; float ph=s*.45+q1*9.,k=mod(floor(ph)+floor(aS.w*8.),8.),k2=mod(k+1.,8.); vU=position.xy+.5; vQ=vec2(mod(k,4.),floor(k/4.)); vQ2=vec2(mod(k2,4.),floor(k2/4.)); vMix=smoothstep(.1,.9,fract(ph));
  vA=min(aS.z,.9)*smoothstep(0.,mix(1.5,.12,hot),s)*pow(1.-u,1.4); vHot=hot*exp(-s*1.1); vec3 amb=vec3(.0035,.0042,.006)+uDay*vec3(.55,.58,.64); vX=vXm=vY=vYm=vZ=amb;
  ${LIT} }`,
      fragmentShader: PUFF_F });
    const sm = new THREE.Mesh(q, this.smMat); sm.frustumCulled = false; sm.renderOrder = 1; scene.add(sm);
    // Druckwelle + Blitzkern
    this.glowTex = glowTex(); this.cores = [];
    for (let i = 0; i < 40; i++) this.pool.push(this.mk());
  }
  mk() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uT: { value: 0 }, uR: { value: 1 }, uLife: { value: 1 }, uG: { value: 1 }, uPx: uShared.uPx, uWind: uShared.uWind, uGain: uShared.uGain, uCut: { value: 0 }, uMorph: { value: 0 }, uEffect: { value: 0 }, uSpark: { value: 1 }, uSize: { value: 1 }, uHasC: { value: 0 }, uWig: { value: 0 }, uFlat: { value: 0 }, uScl: { value: 1 }, uStar: { value: 0 }, uMove: { value: new THREE.Vector4() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uTail: { value: new THREE.Color() }, uO: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() } } });
    const p = new THREE.Points(new THREE.BufferGeometry(), m); p.frustumCulled = false; p.visible = false; p.renderOrder = 2; this.scene.add(p);
    const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: RIB_V, fragmentShader: RIB_F, uniforms: { ...m.uniforms, uRes, uTrailT: { value: 0.1 }, uIgn: { value: 0.2 } } }), rb = new THREE.Mesh(new THREE.BufferGeometry(), rm); rb.frustumCulled = false; rb.visible = false; rb.renderOrder = 2; this.scene.add(rb);
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: SMK_V, fragmentShader: PUFF_F, uniforms: { ...m.uniforms, uRes, uTrailT: { value: 0 }, uLP: this.smMat.uniforms.uLP, uLC: this.smMat.uniforms.uLC, uDay: this.smMat.uniforms.uDay, uTex: this.smMat.uniforms.uTex } }), sb = new THREE.Mesh(new THREE.BufferGeometry(), sm); sb.frustumCulled = false; sb.visible = false; sb.renderOrder = 1; sb.layers.set(1); this.scene.add(sb);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); core.visible = false; core.renderOrder = 3; this.scene.add(core); return { p, m, core, rb, rm, sb };
  }
  /** Zündet eine vorbereitete Rakete am Ort o zum Zeitpunkt t0 (Sekunden, Spieluhr) */
  explode(show, o, t0, power = 1, { scale = 1, colors = null, dot = 1 } = {}) {
    const K1 = colors && lin(colors[0]), K2 = colors && lin(colors[1] || colors[0]);
    const rot = new THREE.Matrix4(); if (show.anyFlat) rot.makeRotationY((Math.random() - 0.5) * 0.35); else rot.makeRotationFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.5, Math.random() * 6.28, (Math.random() - 0.5) * 0.5));
    const r3 = new THREE.Matrix3().setFromMatrix4(rot);
    show.forEach((st) => { const it = this.pool.pop() || this.mk(), u = it.m.uniforms, s = st.s; it.p.geometry = st.geo; it.rb.geometry = st.rib; it.sb.geometry = st.wisp; it.rm.uniforms.uTrailT.value = s.effect === 'strobe' ? 0.12 : 0.17 + s.trail * 0.85 + 1.1 * Math.max(0, (s.trail - 0.7) / 0.3) ** 1.5; it.rm.uniforms.uIgn.value = st.morph || st.subs ? 0.04 : s.trail >= 0.15 ? Math.min(0.32, s.life * 0.16) : 0.1;
      u.uR.value = s.size * scale; u.uFlat.value = +FLAT(s); u.uWig.value = s.size * scale * (0.0006 + 0.0012 * s.trail) * (s.motion === 'schwarm' ? 6 : 1); u.uScl.value = scale; u.uLife.value = s.life; u.uG.value = grav(s); u.uCut.value = st.cut; u.uMorph.value = +st.morph; u.uEffect.value = EFF[s.effect]; u.uSpark.value = 0.5 + s.trail * 2.3; u.uHasC.value = +st.hasC; u.uMove.value.set(...move(s.motion)); u.uSize.value = (power > 1 ? 1.5 : 1.05) * dot * (st.subs ? 0.6 : FLAT(s) ? 0.58 : 1);
      const c1 = K1 || st.c1, c2 = K2 || st.c2; u.uC1.value.copy(c1); u.uC2.value.copy(c2); { const dim = st.subs ? (s.trail > 0.6 ? 0.3 : 0.55) : FLAT(s) ? 0.5 : 1; u.uC1.value.multiplyScalar(dim); u.uC2.value.multiplyScalar(dim); } u.uTail.value.copy(st.tail); if (K1 && s.trail <= 0.45) u.uTail.value.copy(K1); u.uO.value.copy(o); u.uO.value.y -= st.drop; u.uRot.value.copy(r3);
      const mid = c1.clone().lerp(c2, 0.4); this.live.push({ it, st, t0: t0 + st.at, o: u.uO.value.clone(), rot: r3, end: s.life * 1.2 + (0.5 + s.trail * 2.3) * 1.4 + 0.4 + (st.wisp.instanceCount ? 4.5 : 0), glowEnd: s.life * 1.2 + (0.5 + s.trail * 2.3) * 1.4 + 0.4, col: mid, col2: c2, power, size: s.size * scale, scale, dot, fired: false }); });
  }
  puff(p, r, life, op) { const k = this.sm.i++ % SM_N; this.sm.a.setXYZW(k, p.x, p.y, p.z, r); this.sm.b.setXYZW(k, this.now, life, op, Math.random()); this.sm.a.addUpdateRange(k * 4, 4); this.sm.b.addUpdateRange(k * 4, 4); this.sm.a.needsUpdate = this.sm.b.needsUpdate = true; }
  spark(x, y, z, vx, vy, vz, c, life) { const k = this.sp.i++ % this.SN; this.sp.p.setXYZ(k, x, y, z); this.sp.v.setXYZ(k, vx, vy, vz); this.sp.c.setXYZ(k, c.r, c.g, c.b); this.sp.t.setXY(k, this.now, life); (this.dirty ??= [k, 0])[1]++; }
  light(p, col, I, S, sat = 0) { this.cands.push({ p, col, I, S, sat }); }
  update(now, day) {
    this.now = now; this.spMat.uniforms.uNow.value = this.smMat.uniforms.uNow.value = now; this.smMat.uniforms.uDay.value = day;
    if (this.dirty) { const [k, n] = this.dirty; for (const [a, w] of [[this.sp.p, 3], [this.sp.v, 3], [this.sp.c, 3], [this.sp.t, 2]]) { a.clearUpdateRanges(); const m = Math.min(n, this.SN - k); a.addUpdateRange(k * w, m * w); if (n > m) a.addUpdateRange(0, (n - m) * w); a.needsUpdate = true; } this.dirty = null; }
    for (let i = this.live.length - 1; i >= 0; i--) { const b = this.live[i], t = now - b.t0, s = b.st.s; if (t < 0) continue;
      if (!b.fired) { b.fired = true; b.it.p.visible = b.it.rb.visible = b.it.core.visible = true; b.it.sb.visible = b.st.wisp.instanceCount > 0; this.onStage?.(b); const n = Math.min(12, 4 + b.size / 10 | 0), v = new THREE.Vector3(); if (!b.st.subs && b.size > 25) { for (let k = 0; k < 4; k++) { v.randomDirection().multiplyScalar(b.size * 0.05 * (0.3 + Math.random())).add(b.o); this.puff(v, b.size * (0.04 + 0.04 * Math.random()), 5 + Math.random() * 3, 0.91); } for (let k = 0; k < 20; k++) { v.randomDirection().multiplyScalar(b.size * (0.06 + 0.5 * Math.random() ** 1.3)).add(b.o); this.puff(v, b.size * (0.08 + 0.13 * Math.random()), 7 + Math.random() * 8, 0.07 + 0.2 * Math.random() ** 2); } }
        if (b.st.subs) b.st.subs.forEach((q) => { v.set(...q).multiplyScalar(b.scale).applyMatrix3(b.rot).add(b.o); this.puff(v, b.size * 0.9, 7, 0.16); }); else for (let k = 0; k < n; k++) { v.randomDirection().multiplyScalar(b.size * 0.42 * Math.random()).add(b.o); this.puff(v, b.size * (0.26 + 0.22 * Math.random()), 10 + Math.random() * 7, 0.07); } }
      if (t > b.end) { b.it.p.visible = b.it.rb.visible = b.it.sb.visible = b.it.core.visible = false; this.pool.push(b.it); this.live.splice(i, 1); continue; }
      b.it.m.uniforms.uT.value = t; if (t > b.glowEnd) b.it.p.visible = b.it.rb.visible = false; if (s.effect === 'titan') b.col = t < s.life * 0.5 ? TITAN : b.col2; const fl = Math.exp(-t / 0.085) * Math.min(1, b.size / 55) * this.flash, glow = Math.exp(-t / (s.life * 0.42)) * (s.effect === 'strobe' ? 0.6 + 0.8 * Math.random() : 1);
      const cs = b.it.core, sc = b.size * (0.5 + 1.1 * fl) * b.power; cs.position.copy(b.o); cs.scale.setScalar(Math.max(1, sc)); cs.material.color.setRGB(1, 0.93, 0.8).lerp(b.col, 0.35).multiplyScalar(fl * (b.st.subs ? 0.12 : 0.42) * b.dot ** 2); cs.visible = fl > 0.003;
      this.cands.push({ p: b.o, col: fl > 0.3 ? b.col.clone().lerp(WHITE, fl * 0.7) : b.col, I: (s.count / 300) ** 0.5 * (b.size / 60) * (fl * 620000 + glow * 95000) * b.power, S: (s.count / 300) ** 0.5 * (b.size / 60) * (fl * 40000 + glow * (s.effect === 'strobe' ? 62000 : s.effect === 'titan' && t < s.life * 0.6 ? 95000 : 30000)) * b.power }); }
    this.cands.sort((a, b) => b.I - a.I); let sum = 0;
    this.lights.forEach((l, i) => { const c = this.cands[i]; if (c) { l.position.copy(c.p); l.color.copy(c.col); l.intensity = c.I; this.lp[i].copy(c.p); this.lc[i].set(...(c.sat ? [c.col.r + 0.05, c.col.g + 0.05, c.col.b + 0.05] : [c.col.r * 0.5 + 0.34, c.col.g * 0.5 + 0.34, c.col.b * 0.5 + 0.34])).multiplyScalar((c.S ?? c.I) * 0.0036); sum += c.I; } else { l.intensity = 0; this.lc[i].set(0, 0, 0); } });
    this.cands.length = 0; this.sum = sum;
  }
  clear() { for (const b of this.live) { b.it.p.visible = b.it.rb.visible = b.it.sb.visible = b.it.core.visible = false; this.pool.push(b.it); } this.live.length = 0; }
  afterRender() { this.sm.a.clearUpdateRanges(); this.sm.b.clearUpdateRanges(); }
}
const WHITE = new THREE.Color(1, 0.96, 0.9), TITAN = new THREE.Color(1, 0.97, 0.95);
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.12, 'rgba(255,255,255,.62)'); g.addColorStop(0.35, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
export function noiseTex(N = 256) {
  const R = rng(4), d = new Uint8Array(N * N * 4), f = new Float32Array(N * N); let amp = 0.5;
  for (let o = 4; o <= 64; o *= 2, amp *= 0.55) { const g = Float32Array.from({ length: o * o }, R); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * o, v = y / N * o, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p, r) => g[(r % o) * o + (p % o)]; f[y * N + x] += amp * ((q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t); } }
  for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(255, f[i] * 235)); d.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
