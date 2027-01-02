import * as THREE from 'three';
import { picture, TIER } from '../render/quality';
/** 週期雜訊：所有貼圖都能無縫重複 */
const LIB = `
float h2(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);} vec2 h22(vec2 p){return vec2(h2(p),h2(p+17.7));}
float pn(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define C(o) h2(mod(i+o,n)+n*.37)
 return mix(mix(C(vec2(0,0)),C(vec2(1,0)),f.x),mix(C(vec2(0,1)),C(vec2(1,1)),f.x),f.y);}
float fb(vec2 u,float n){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*pn(u*n+float(i)*3.7*0.,n);n*=2.;a*=.5;}return s/.97;}
vec3 vor(vec2 u,float n){vec2 p=u*n,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n),o=g+h22(c+n)*.9+.05-f;float d=dot(o,o);if(d<a){b=a;a=d;id=h2(c+3.1);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float sm(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);} float bx(vec2 p,vec2 h){vec2 d=abs(p)-h;return max(d.x,d.y);}
float crack(vec2 u,float n,float w){vec2 q=u+(vec2(fb(u,8.),fb(u+.37,8.))-.5)*.12;vec3 v=vor(q,n);return 1.-sm(0.,w,v.y-v.x);}
`;
export interface Tile { map: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; size: number }
/** body 需寫入 col（線性）、rough、metal、hgt（m）、alpha；u 為 0–1，T 為邊長（m） */
export function bake(r: THREE.WebGLRenderer, body: string, T: number, px: number, T2 = T): Tile {
  if (!TIER && px >= 1024) px /= 2;
  const opt = { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: false } as const, a = new THREE.WebGLRenderTarget(px, px, { ...opt, count: 2 });
  a.textures.forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
  const b = new THREE.WebGLRenderTarget(px, px, { count: 3, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const vs = 'out vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera(), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q);
  const m1 = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: `precision highp float; in vec2 u; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; const float T=${T.toFixed(4)}; ${LIB} void main(){ vec3 col=vec3(.5); float rough=.9,metal=0.,hgt=0.,alpha=1.; ${body} o0=vec4(col,alpha); o1=vec4(rough,metal,hgt,1.); }` });
  const m2 = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, uniforms: { a: { value: a.textures[0] }, b: { value: a.textures[1] } }, fragmentShader: `precision highp float; in vec2 u; uniform sampler2D a,b; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
    float H(vec2 d){return texture(b,u+d).z;} void main(){ float e=1./${px}.; vec2 s=vec2(${T.toFixed(4)},${T2.toFixed(4)})*2.*e; vec4 c=texture(a,u),k=texture(b,u); vec3 n=normalize(vec3((H(vec2(-e,0))-H(vec2(e,0)))/s.x,(H(vec2(0,-e))-H(vec2(0,e)))/s.y,1.));
    float av=0.; for(int i=0;i<8;i++){float t=float(i)*.785;vec2 d=vec2(cos(t),sin(t))*e*6.;av+=max(0.,H(d)-k.z);} float ao=1.-clamp(av/8./s.x*.55,0.,.75);
    o0=vec4(pow(max(c.rgb,0.),vec3(1./2.2)),c.a); o1=vec4(n*.5+.5,1.); o2=vec4(ao,k.x,k.y,1.); }` });
  const old = r.getRenderTarget(); for (const [m, t] of [[m1, a], [m2, b]] as const) { q.material = m; r.setRenderTarget(t); r.render(sc, cam); } r.setRenderTarget(old); a.dispose(); m1.dispose(); m2.dispose();
  return { map: b.textures[0], normal: b.textures[1], orm: b.textures[2], size: T };
}
/** 乾草：一根根交錯的草莖，數層剪切過的長條格疊起來，四邊可以接續 */
export const strawTile = (r: THREE.WebGLRenderer) => bake(r, `float top=-1.; col=vec3(.10,.065,.022); for(int i=0;i<14;i++){ float f=float(i),k=float(i%5-2),n=i%2==0?96.:120.; vec2 q=i%3==0?u.yx:u; float x=(q.x+k*q.y)*n+f*7.,c=mod(floor(x),n),a=fract(x)-.5,m=3.+float(i%3),y=q.y*m+h2(vec2(c+3.,f))*m,j=mod(floor(y),m),b=fract(y)-.5; vec2 s=vec2(c*1.3+f*11.,j+f*5.); if(h2(s)<.42)continue; float w=.30+.2*h2(s+4.),e=1.-abs(a+.1*sin(b*5.+c))/w; if(e<0.||abs(b)>.30+.19*h2(s+8.))continue; float z=h2(s+2.)*.7+f*.05+e*.12; if(z<top)continue; top=z; float t=h2(s+6.); col=mix(vec3(.34,.225,.075),vec3(.66,.50,.23),t)*(.45+.55*sqrt(e))*(.55+.45*z); if(t>.93)col*=vec3(.75,.95,.7); hgt=z*.012; } rough=.93; col=pow(col,vec3(2.2)); /* 直接存線性值 */`, 1.1, 1024);
/** 布料：平織紋理，帶一點皺褶與褪色 */
export const fabricTile = (r: THREE.WebGLRenderer) => bake(r, `vec2 q=u*180.,c=floor(q),f=fract(q)-.5; float o=mod(c.x+c.y,2.),w=o>.5?1.-abs(f.x)*1.7:1.-abs(f.y)*1.7,fold=fb(u,3.),dye=fb(u+.4,6.); col=vec3(.80)*(.62+.38*w)*(.84+.32*dye)*(.94+.12*h2(vec2(o>.5?c.x:c.y,o)+9.)); float st=sm(.60,.72,fb(u+.2,4.)); col*=mix(vec3(1.),vec3(.80,.74,.64),st); hgt=w*.0006+fold*.02; rough=.96; col=pow(col,vec3(2.2));`, 1, 1024);
export const NOISE2 = { value: null as THREE.Texture | null };
/** 帶風化效果的標準材質：以世界座標疊上污漬、雨痕與青苔，避免重複感 */
export function surface(t: Tile, o: THREE.MeshStandardMaterialParameters & { wear?: number; moss?: number; streak?: number; glsl?: string; repeat?: number } = {}) {
  const { wear = 1, moss = .5, streak = 0, glsl = '', repeat = 1, ...rest } = o, m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1, ...rest });
  m.onBeforeCompile = s => {
    s.uniforms.nz = NOISE2; s.uniforms.wx = { value: new THREE.Vector3(wear, moss, streak) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG,vO;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position; { mat4 M=modelMatrix;\n#ifdef USE_INSTANCING\nM=modelMatrix*instanceMatrix;\n#endif\nvW=(M*vec4(position,1.)).xyz; vG=mat3(M)*normal; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG,vO; uniform sampler2D nz; uniform vec3 wx; float wet=0.,gloss=0.; float sm(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}')
      .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv*${repeat.toFixed(3)}); diffuseColor*=tx; vec3 wn=normalize(vG); vec2 pl=abs(wn.y)>.6?vW.xz:vec2(vW.x+vW.z,vW.y);
        float n1=texture2D(nz,pl*.021).r,n2=texture2D(nz,pl*.13+.3).g,n3=texture2D(nz,pl*.6).b; float dirt=sm(.42,.75,n1*.6+n2*.4); diffuseColor.rgb*=1.-dirt*.5*wx.x; diffuseColor.rgb*=.86+.28*n3;
        float str=sm(.5,.8,texture2D(nz,vec2((vW.x+vW.z)*.23,vW.y*.012)).g*.7+texture2D(nz,vec2((vW.x+vW.z)*1.1,vW.y*.03)).b*.3)*wx.z*step(abs(wn.y),.5); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.30,.28,.25),str);
        float gm=wx.y*sm(1.6,0.,vW.y-n2*1.4)*step(abs(wn.y),.6)*sm(.35,.6,n3*.5+n2*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.052,.022)*(.6+n3),gm*.85); ${glsl}`)
      .replace('#include <roughnessmap_fragment>', `vec4 orm=texture2D(roughnessMap,vRoughnessMapUv*${repeat.toFixed(3)}); float roughnessFactor=roughness*orm.g; roughnessFactor=mix(mix(roughnessFactor,.06,wet*sm(.10,.50,wet)),.09,gloss);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,wet)); { vec3 dn=fwidth(normal); roughnessFactor=sqrt(min(1.,roughnessFactor*roughnessFactor+min(dot(dn,dn)*.45,.20))); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=1.-wet*.99;');
    /* 粗糙、金屬與遮蔽存在同一張圖，取一次就好 */ if (repeat === 1 && m.roughnessMap === m.metalnessMap && m.roughnessMap === m.aoMap) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*orm.b;').replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r', 'orm.r'));
    if (repeat !== 1) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '');
  }; m.customProgramCacheKey = () => `s|${repeat}|${glsl}`; return m;
}
/** 樹皮：只有顏色與法線，粗糙度沿用土地的 */
export const barkTile = (soil: Tile, wait: Promise<unknown>[], name = 'bark'): Tile => { const one = (n: string) => { let ok = () => { /* 載入完成 */ }; wait.push(new Promise<void>(q => { ok = q; })); const t = picture(sceneUrl(n), () => ok()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }, map = one(`${name}.d`); map.colorSpace = THREE.SRGBColorSpace; return { map, normal: one(`${name}.n`), orm: soil.orm, size: 1 }; };
/** 表面掃描（Poly Haven，CC0），由 tools/scene_textures.py 打包；r 檔為 AO／粗糙／金屬 */
const URLS = import.meta.glob('../assets/scene/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>; /** 場景貼圖檔 */ export const TILES = Object.values(URLS);
export const sceneUrl = (n: string) => URLS[`../assets/scene/${n}.webp`];
export const SIZES = { brick: 2.6, plaster: 3, concrete: 3.2, panel: 3.4, asphalt: 5, paving: 2.4, soil: 3, metal: 2, corrug: 2.4, shutter: 2, wood: 1.6, rubble: 1.6 };
export type TileName = keyof typeof SIZES;
const cache = new Map<string, [THREE.Texture, Promise<void>]>();
export function makeTiles(r: THREE.WebGLRenderer, ready: Promise<unknown>[], names = Object.keys(SIZES) as TileName[]) {
  NOISE2.value ??= bake(r, `col=vec3(fb(u,4.),fb(u+.3,8.),fb(u+.7,16.)); col=pow(col,vec3(2.2));`, 1, 512).map;
  const one = (f: string, color: boolean) => { const had = cache.get(f); if (had) { ready.push(had[1]); return had[0]; } let ok = () => { /* 載入完成 */ }; const done = new Promise<void>(q => { ok = q; }); ready.push(done); const t = picture(sceneUrl(f), () => ok()); cache.set(f, [t, done]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return Object.fromEntries(names.map(k => [k, { map: one(`${k}.d`, true), normal: one(`${k}.n`, false), orm: one(`${k}.r`, false), size: SIZES[k] }])) as Record<TileName, Tile>;
}
