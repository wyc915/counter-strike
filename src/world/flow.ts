import * as THREE from 'three';
import { BRIDGES, FORDS, ROAD } from '../core/land';
import { NOISE2 } from './tiles';
/** 河的流動：河面、倒影與漂流物共用同一套公式，倒影才會跟著水波扭動 */
export const RINGS = 14;
const clock = { value: 0 }, rings = { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)) }; let next = 0;
export const FLOW_UNIFORMS = { fT: clock, fR: rings, fN: NOISE2 };
/** 每幀推進；time 與場景共用 */
export const setClock = (t: number) => { clock.value = t; };
/** 在水面加一圈漣漪；p 為強弱 */
export function ripple(x: number, z: number, p = 1) { rings.value[next++ % RINGS].set(x, z, clock.value, p); }
export function calm() { for (const r of rings.value) r.set(0, 0, -99, 0); }
const f = (v: number) => v.toFixed(3);
/** 河道中心、斜率與流速；與 land.ts 的 river()、channel() 一致 */
export const FLOW_GEO = `float rvx(float z){ float t=clamp((z-60.)/70.,0.,1.); return -148.+8.*sin(z/34.)-30.*t*t*(3.-2.*t); }
float ford(float z){ return ${FORDS.map(z => `exp(-pow((z-(${f(z)}))/8.,2.))`).join('+')}; }
float pace(float u,float z){ return mix(.30,1.15,1.-smoothstep(0.,10.5,abs(u)))*(1.+.7*ford(z)); }`;
/** wave()：xy 為水面斜率，z 為陣風強弱。兩組紋理輪流前進並交替淡入，河心與岸邊流速不同也不會越拉越長 */
export const FLOW = `uniform float fT; uniform vec4 fR[${RINGS}]; uniform sampler2D fN; ${FLOW_GEO}
vec2 wv(vec2 q){ vec2 a=texture2D(fN,q*vec2(.055,.030)).rg-.5,b=texture2D(fN,q*vec2(.21,.13)+.37).gr-.5,c=texture2D(fN,q*vec2(.83,.61)+.71).rg-.5; return a*.55+b*.62+c*.42; }
vec3 wave(vec2 p,float far){ float u=p.x-rvx(p.y),v=pace(u,p.y),a=fract(fT/7.),b=fract(fT/7.+.5); vec2 q=vec2(u,p.y); vec2 s=mix(wv(q-vec2(0.,v*(a-.5)*7.)),wv(q+vec2(3.7,9.1)-vec2(0.,v*(b-.5)*7.)),abs(a*2.-1.));
  float gust=smoothstep(.36,.64,texture2D(fN,p*.011+vec2(fT*.004,-fT*.007)).r),bank=smoothstep(10.5,6.,abs(u)),fd=min(1.,ford(p.y)); s*=(.10+.13*gust)*(.35+.65*bank)*(1.+1.3*fd)/(1.+far*.022);
  ${BRIDGES.map(z => `{ float d=p.y-(${f(z + ROAD + .7)}); if(d>-.5&&d<11.){ float w=abs(abs(u)-5.4); s.x+=sign(abs(u)-5.4)*sign(u)*.11*sin((w-d*.32)*7.+fT*2.)*exp(-pow((w-d*.32)*1.6,2.))*(1.-d/11.); } }`).join(' ')}
  if(far<45.)for(int i=0;i<${RINGS};i++){ vec4 r=fR[i]; float g=fT-r.z; if(g<0.||g>3.2)continue; vec2 e=p-r.xy; float d=length(e),k=d-.12-g*.95,w=.10+g*.13; if(abs(k)>w*2.6)continue; s+=e/max(d,.05)*r.w*.42*exp(-g*1.25)*sin(k*(15.-g*2.6))*exp(-k*k/(w*w)); }
  return vec3(s,gust); }`;
