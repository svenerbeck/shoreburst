import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
// Schärfentiefe wie bei einer lichtstarken Kamera, die auf das Feuerwerk (unendlich) scharfstellt: Zerstreuungskreis ∝ 1/Abstand.
// Belichtet ist auf die Lichter, nahe Menschen fallen deshalb fast ins Schwarze.
export class Fokus extends Pass {
  constructor(cam) {
    super(); this.cam = cam; this.needsSwap = true;
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uN: { value: 0.15 }, uF: { value: 3000 }, uK: { value: 13 }, uDay: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tC,tD; uniform vec2 uPx; uniform float uN,uF,uK,uDay,uT; varying vec2 v;
float dist(vec2 p){ float z=texture2D(tD,p).x; return uN*uF/(uF-z*(uF-uN)); }
float coc(float d){ return d>16.?0.:min(uK/d,uK*1.15)*(1.-smoothstep(9.,16.,d)); }
vec3 shade(vec3 c,float d){ return c*mix(mix(.6,1.,smoothstep(2.,26.,d)),1.,uDay*.8); }
void main(){ float d0=dist(v); vec3 own=shade(texture2D(tC,v).rgb,d0); vec3 s=vec3(0.); float a=0.; float R=uK*1.15; float ro=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+uT)*43758.5)*6.2832;
  for(int i=0;i<36;i++){ float f=(float(i)+.5)/36., r=sqrt(f)*R, an=float(i)*2.39996+ro; vec2 q=v+vec2(cos(an),sin(an))*r*uPx; float d=dist(q), k=coc(d); if(k<=.6) continue; float w=smoothstep(r-1.2,r+.4,k)/(k*k); s+=min(shade(texture2D(tC,q).rgb,d),vec3(3.))*w; a+=w; }
  float cov=clamp(a*R*R/36.,0.,1.); gl_FragColor=vec4(a>0.?mix(own,s/a,cov):own,1.); }` });
    this.q = new FullScreenQuad(this.m);
  }
  setSize(w, h) { this.m.uniforms.uPx.value.set(1 / w, 1 / h); this.m.uniforms.uK.value = 13 * w / 1440; }
  render(r, write, read) { const u = this.m.uniforms; u.tC.value = read.texture; u.tD.value = read.depthTexture; u.uN.value = this.cam.near; u.uF.value = this.cam.far; u.uT.value = (u.uT.value + 0.618) % 1; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
  dispose() { this.m.dispose(); this.q.dispose(); }
}
