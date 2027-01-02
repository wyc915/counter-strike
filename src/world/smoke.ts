import * as THREE from 'three';
import { picture } from '../render/quality';
import flameUrl from '../assets/scene/flame.webp';
import puffUrl from '../assets/scene/puff.webp';

/** 煙、火、火星放在獨立圖層：後製先畫好場景，再用半解析度畫這一層，拿場景深度柔化與地面、牆面的交界，最後疊回去 */
export const FX_LAYER = 1;
export const fx = { dep: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector2(1, 1) }, nf: { value: new THREE.Vector2(.05, 400) }, /** 天光的倍數：清晨的煙要亮得多 */ day: { value: 1 } };
const tex = (u: string) => { const t = picture(u); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
let flameT: THREE.Texture, puffT: THREE.Texture;

const VERT = `attribute vec4 at; attribute vec2 id; uniform float t; uniform vec2 px; varying vec2 u; varying vec3 s; varying float vz;
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
void put(vec3 c,vec2 q){ vec4 v=viewMatrix*vec4(c,1.); v.xy+=q; vz=-v.z; gl_Position=projectionMatrix*v; }`;
const FRAG = `uniform sampler2D dep,map; uniform vec2 px,nf; uniform float day; varying vec2 u; varying vec3 s; varying float vz;
float soft(float r){ float z=texture2D(dep,gl_FragCoord.xy/px).r,l=2.*nf.x*nf.y/(nf.y+nf.x-(2.*z-1.)*(nf.y-nf.x)); return smoothstep(0.,r,l-vz); }`;

/** n 片面向鏡頭的方片；位置全由時間算出，不佔 CPU */
function cards(list: number[][], n: number, map: THREE.Texture, time: { value: number }, vs: string, fs: string, order: number, more: Record<string, THREE.IUniform> = {}) {
  const g = new THREE.InstancedBufferGeometry(), at: number[] = [], id: number[] = []; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  list.forEach((q, k) => { for (let i = 0; i < n; i++) { at.push(...q); id.push(i, (k * 7.31 + q[0] * 3.1 + q[2]) % 97); } });
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('id', new THREE.InstancedBufferAttribute(new Float32Array(id), 2)); g.instanceCount = list.length * n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, uniforms: { t: time, map: { value: map }, dep: fx.dep, px: fx.px, nf: fx.nf, day: fx.day, ...more }, vertexShader: VERT + vs, fragmentShader: FRAG + fs })); m.frustumCulled = false; m.renderOrder = order; m.layers.set(FX_LAYER); return m;
}

export interface Plume { n: number; life: number; rise: number; /** 起始與結束半徑 */ r: [number, number]; /** 隨高度漂移 */ lean: number; alpha: number; /** 煙本身的顏色 */ tint: number[]; /** 底部火光的顏色與影響高度 */ glow: number[]; reach: number; /** 四周光線 */ sky: number[] }
/** 煙柱：煙團上升、變大、變淡；六個方向的受光已預先算在貼圖裡，因此會被底下的火光照亮，也有明暗面 */
export function plume(list: number[][], time: { value: number }, o: Plume) {
  puffT ??= tex(puffUrl); const v3 = (a: number[]) => `vec3(${a.map(x => x.toFixed(4)).join()})`, f = (x: number) => x.toFixed(4);
  return cards(list, o.n, puffT, time, `varying vec3 up,side; void main(){ float k=id.x+id.y,rn=h1(k),a=fract(t/${f(o.life)}*(.92+.16*h1(id.y))+(id.x+.5*rn)/${f(o.n)}),h=${f(o.rise)}*at.w*pow(a,.82);
    float w=id.y+floor(t/${f(o.life)}+id.x/${f(o.n)}); vec3 c=(modelMatrix*vec4(at.xyz,1.)).xyz+vec3(sin(h*.21+t*.5+id.y)*h*.045+h*${f(o.lean)}+(rn-.5)*h*.10,h,cos(h*.17+t*.4+id.y)*h*.04+(h1(k+3.)-.5)*h*.10);
    float r=mix(${f(o.r[0])},${f(o.r[1])},pow(a,.8))*at.w*(.8+.4*h1(k+7.)),g=(h1(k+w)-.5)*6.28+(rn-.5)*a*2.6; vec2 q=position.xy; put(c,mat2(cos(g),sin(g),-sin(g),cos(g))*q*r);
    float cell=floor(h1(k+w*3.)*3.999); u=(q*.5+.5+vec2(mod(cell,2.),floor(cell*.5)))*.5;
    float fall=${f(o.reach)}/(${f(o.reach)}+h*h/at.w/at.w); s=vec3(smoothstep(0.,.5*at.w,h)*pow(1.-a,1.25)*smoothstep(.35,2.2,vz),r,fall);
    // 上方天光與下方火光，轉到煙團自己的方向
    vec3 U=mat3(viewMatrix)*vec3(0.,1.,0.); mat2 R=mat2(cos(g),-sin(g),sin(g),cos(g)); up=vec3(R*U.xy,U.z); vec3 S=mat3(viewMatrix)*normalize(vec3(.8,.35,.5)); side=vec3(R*S.xy,S.z); }`,
    `varying vec3 up,side; float L(vec4 p,vec3 d){ float D=clamp(1.05-p.g*1.3,0.,1.)*.75; return max(d.x,0.)*p.r+max(-d.x,0.)*p.b+max(d.y,0.)*p.g+max(-d.y,0.)*D+abs(d.z)*(p.r+p.b)*.5; }
    void main(){ vec4 p=texture2D(map,u); float a=p.a*s.x*${f(o.alpha)}; if(a<.004)discard; a*=soft(max(.25,s.y*.9)); vec3 c=${v3(o.tint)}*(${v3(o.sky)}*day*(L(p,up)*1.1+L(p,side)*.9+.12)+${v3(o.glow)}*s.z*(L(p,-up)*1.2+.16)); gl_FragColor=vec4(c*a,a); }`, 10);
}
/** 火焰：流體模擬的連續圖，前後三片錯開時間與方向；再加上往上飄的火星 */
export function blaze(list: number[][], time: { value: number }): THREE.Object3D[] {
  if (!list.length) return []; flameT ??= tex(flameUrl);
  const smoke = plume(list.map(q => [q[0], q[1] + .7 * q[3], q[2], q[3]]), time, { n: 11, life: 4.6, rise: 4.6, r: [.16, 1.0], lean: .10, alpha: .60, tint: [.17, .155, .15], glow: [4.4, 1.5, .4], reach: .5, sky: [.15, .135, .13] });
  const fire = cards(list, 3, flameT, time, `varying vec2 a,b; varying float m; void main(){ float k=id.x,w=mod(k,2.)<.5?1.:-1.,y=position.y*.5+.5; vec3 c=(modelMatrix*vec4(at.xyz,1.)).xyz+vec3(0.,.04*at.w,0.); float big=(k<.5?1.:k<1.5?.80:.66)*at.w*(.94+.08*sin(t*2.3+id.y));
      vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])),F=normalize(cross(r,vec3(0.,1.,0.))); vec3 p=c+r*position.x*.60*big*w+vec3(0.,y*1.85*big,0.)+F*(k-1.)*.10+r*(k<.5?0.:k<1.5?.13:-.13)*at.w; vec4 v=viewMatrix*vec4(p,1.); vz=-v.z; gl_Position=projectionMatrix*v;
      float n=t*30.+id.y*13.+k*29.,i=mod(floor(n),64.),j=mod(i+1.,64.); m=fract(n); vec2 q=vec2(position.x*.5+.5,y)*vec2(.98,.99)+vec2(.01,.005); a=(q+vec2(mod(i,8.),7.-floor(i/8.)))/8.; b=(q+vec2(mod(j,8.),7.-floor(j/8.)))/8.; u=q; s=vec3(.88+.12*sin(t*11.+id.y)*sin(t*7.3)); }`,
    `varying vec2 a,b; varying float m; void main(){ float h=mix(texture2D(map,a).r,texture2D(map,b).r,m)*smoothstep(0.,.07,u.y)*s.x; if(h<.02)discard; h*=soft(.12); vec3 c=(vec3(1.,.13,.006)*h*h*1.9+vec3(1.,.36,.035)*pow(h,4.)*2.4); gl_FragColor=vec4(c,h*h*.45); }`, 11);
  const sparks = cards(list, 16, flameT, time, `void main(){ float k=id.x+id.y*3.,L=1.1+h1(k)*1.3,n=t/L+h1(k+5.),a=fract(n),w=k+floor(n)*17.,h=(.35+a*(1.0+h1(w)*1.5))*at.w; vec3 c=(modelMatrix*vec4(at.xyz,1.)).xyz+vec3((h1(w+1.)-.5)*.34+sin(a*9.+w)*.10*a+a*a*.35*h1(w+2.),h,(h1(w+3.)-.5)*.34+cos(a*8.+w)*.10*a)*vec3(at.w,1.,at.w);
      float d=length(cameraPosition-c); put(c,position.xy*max(.008,d*1.3/px.y)); u=position.xy; s=vec3((1.-a)*step(.35,h1(w+4.))*(.5+.5*sin(a*40.+w))*min(1.,9./d)); }`,
    `void main(){ float d=max(0.,1.-dot(u,u))*s.x; if(d<.01)discard; gl_FragColor=vec4(vec3(14.,4.6,.7)*d*soft(.05),0.); }`, 12);
  return [smoke, fire, sparks];
}
