import * as THREE from 'three';
import meta from '../assets/humans.json';
import url from '../assets/humans.bin?url';
import { bytes } from '../core/bytes';
import { type Packed, unpack } from './unpack';
import type { Motion, Rig } from './rig';
import mapInfo from '../assets/maps.json';

export type Kind = keyof typeof meta.kinds;
/** 身體部位或穿戴件的名稱 */
export type PartName = string;
interface PartMeta { n: number; index: number[]; uv: number[]; bone: number[]; weight: number[]; weld: number[] }
interface KindMeta { lo: number[]; hi: number[]; pos: Record<string, number[]>; wear: Record<string, string[]>; hide: number[] }
const PARTS = meta.parts as unknown as Record<string, PartMeta>, KINDS = meta.kinds as unknown as Record<Kind, KindMeta>;
export const worn = (k: Kind, slot: string) => KINDS[k].wear[slot] ?? [];
/** 被衣物遮住的身體頂點 */
export const hidden = (k: Kind) => u8(KINDS[k].hide);
const TEX_URLS = import.meta.glob('../assets/tex/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>, TEX = new Map<string, THREE.Texture>();
export const photo = (n: string) => TEX.get(n)!;
/** 尾巴：接在髖部後方，只有四足怪物使用，其他角色縮在髖部 */
export const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'];
export const BONES = [...meta.bones as string[], ...TAIL];
export const PARENTS = [...meta.parents as number[], ...TAIL.map((_, i) => i ? meta.bones.length + i - 1 : 0)];
/** 沒有尾巴的模型：補上縮在髖部的尾骨 */
export const tailed = (rest: THREE.Vector3[]) => { while (rest.length < BONES.length) rest.push(rest[0].clone()); return rest; };
export const boneId = (n: string) => BONES.indexOf(n);
let data: ArrayBuffer | null = null;
const EXT_URLS = import.meta.glob('../assets/ext/*.bin', { eager: true, query: '?url', import: 'default' }) as Record<string, string>, EXT = new Map<string, ArrayBuffer>();
const EXT_INFO = import.meta.glob('../assets/ext/*.json', { eager: true, import: 'default' }) as Record<string, Packed>;
/** 外部模型的網格資料 */
export const extData = (n: string) => EXT.get(n)!;
/** loadBodies 會用到的網格檔 */ export const BODIES = [url, ...Object.values(EXT_URLS)];
let loading: Promise<void> | null = null;
/** 載入網格、頭髮照片與手臂貼圖；重複呼叫只會載一次 */
export const loadBodies = () => loading ??= Promise.all([bytes(url).then(b => { data = b; }), loadMaps('arms'), ...Object.entries(EXT_URLS).map(async ([k, u]) => { EXT.set(k.split('/').pop()!.replace('.bin', ''), await unpack(EXT_INFO[k.replace('.bin', '.json')], await bytes(u))); }), ...Object.entries(TEX_URLS).map(async ([k, u]) => { const t = await new THREE.TextureLoader().loadAsync(u); t.anisotropy = 4; TEX.set(k.split('/').pop()!.replace('.webp', ''), t); })]).then(() => { /* 完成 */ });
/** 烘焙工具（dev/bake.ts）提供原始照片 */
export const setPhoto = (n: string, t: THREE.Texture) => TEX.set(n, t);

// ── 預先烘焙的人物貼圖 ──
// Windows 瀏覽器把著色器交給 Direct3D 編譯，傷口與血跡的著色器一支要數十秒，因此事先烘焙成圖檔。
const MAP_URLS = import.meta.glob('../assets/maps/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>, MAPS = new Map<string, THREE.Texture>(), mapJobs = new Map<string, Promise<void>>();
interface MapInfo { /** 著色器與參數的指紋，用來發現忘了重新烘焙 */ hash: string; /** 高度範圍（m） */ span: number }
const INFO = mapInfo as Record<string, MapInfo>;
/** 下載並解碼某個角色的貼圖；`half` 為中、低畫質 */
export function loadMaps(who: string, half = false): Promise<void> {
  let j = mapJobs.get(who); if (j) return j;
  j = Promise.all(Object.entries(MAP_URLS).map(async ([p, u]) => {
    const f = p.split('/').pop()!.replace('.webp', ''); if (!f.startsWith(who + '-')) return; const gray = f.endsWith('.r') || f.endsWith('.h');
    const o: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, blob = new Blob([await bytes(u)], { type: 'image/webp' }); let b = await createImageBitmap(blob, o);
    if (half) { const s = b.width / 2; b.close(); b = await createImageBitmap(blob, { ...o, resizeWidth: s, resizeHeight: s, resizeQuality: 'medium' }); }
    const t = new THREE.Texture(b as unknown as HTMLImageElement); t.flipY = false; t.anisotropy = 4; if (gray) t.format = THREE.RedFormat; t.needsUpdate = true; MAPS.set(f, t);
  })).then(() => { /* 完成 */ }); j.catch(() => mapJobs.delete(who)); mapJobs.set(who, j); return j;
}
/** 烘焙工具用：設定後一律重新計算並交出結果 */
export const baker: { on: ((name: string, hash: string, t: THREE.WebGLRenderTarget) => void) | null } = { on: null };
const fingerprint = (main: string, uniforms: Record<string, THREE.IUniform>, size: number) => { const s = NOISE + main + size + JSON.stringify(Object.entries(uniforms).map(([k, u]) => [k, u.value === undefined || u.value instanceof THREE.Texture ? 0 : u.value]), (_k, v) => typeof v === 'number' ? +v.toFixed(5) : v); let h = 5381; for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36); };
/** 取用烘焙好的貼圖；沒有圖檔時才即時計算（只會發生在開發中） */
export function maps(name: string, r: THREE.WebGLRenderer, geo: THREE.BufferGeometry, main: string, uniforms: Record<string, THREE.IUniform>, size: number, nrm = false, /** 借用別人烘焙好的貼圖 */ shared = false): Baked {
  const hash = import.meta.env.DEV || baker.on ? fingerprint(main, uniforms, size) : '';
  if (baker.on && !shared) { const t = bakeMaps(r, geo, main, uniforms, size, nrm); baker.on(name, hash, t); const [map, rough, bump, normal] = t.textures; return { map, rough, bump, normal }; }
  if (baker.on) { const t = new THREE.Texture(); return { map: t, rough: t, bump: t }; }
  const map = MAPS.get(name + '.c'), rough = MAPS.get(name + '.r'), bump = MAPS.get(name + '.h'); if (!map || !rough || !bump) throw new Error(`缺少貼圖 ${name}，請執行 node tools/bake_maps.mjs`);
  if (hash && !shared && hash !== INFO[name].hash) console.warn(`貼圖 ${name} 已過期，請執行 node tools/bake_maps.mjs`);
  return { map, rough, bump, normal: MAPS.get(name + '.n'), span: INFO[name].span };
}

const u16 = ([o, n]: number[]) => new Uint16Array(data!, o, n), u8 = ([o, n]: number[]) => new Uint8Array(data!, o, n);
type V3 = [number, number, number];
/** 命中範圍的一段：骨頭 a 到 b 的膠囊（m）；a 與 b 相同時為球，往上 ext、往前 fwd 偏移。limb 為 0 左前（手）、1 右前、2 左後（腿）、3 右後；outer 為斷肢後會消失的那一段 */
export interface Hit { a: string; b: string; r: number; part: 'head' | 'torso' | 'limb'; ext?: number; fwd?: number; limb?: number; outer?: boolean }
/** 體型或動作與一般人形不同的怪物，由 src/actors/beasts 各檔提供 */
export interface Body {
  /** 擺出整個姿勢並套用到骨架；回傳 false 時改用原本的步態 */ pose?(r: Rig, m: Motion, blend: number): boolean;
  /** 取代預設的命中範圍 */ hits?: Hit[]; /** 整個身體（含尾巴）到腳下原點的最遠距離（m），用於視野與命中的初步判斷 */ span?: number; /** 某個速度下一個步態週期前進的距離（m） */ stride?(speed: number): number;
}
export interface Anatomy { height: number; /** 平時下顎的角度 */ bite?: number; /** 攻擊時張開的角度 */ gape?: number; /** 軀幹粗細倍率 */ thick?: number; /** 駝背程度倍率 */ hunch?: number; /** 平時手指彎曲程度，預設 .85 */ grip?: number; /** 手持的工具：長斧、電鋸、鋸木刀 */ axe?: 'axe' | 'chainsaw' | 'saw'; /** 自訂的身體 */ body?: Body; eye: THREE.Vector3; rest: THREE.Vector3[]; tip: THREE.Vector3[]; at(n: string): THREE.Vector3; end(n: string): THREE.Vector3 }
export function anatomy(kind: Kind): Anatomy {
  const k = meta.kinds[kind], rest = tailed(k.rest.map(a => new THREE.Vector3(...a as V3))), tip = tailed(k.tip.map(a => new THREE.Vector3(...a as V3)));
  return { height: k.height, eye: new THREE.Vector3(...k.eyeC as V3), rest, tip, at: n => rest[boneId(n)].clone(), end: n => tip[boneId(n)].clone() };
}
/** 位移函式：回傳沿法線的位移（m），或直接改寫頂點 */
export type Sculpt = (p: THREE.Vector3, n: THREE.Vector3, part: PartName, i: number) => number | void;

/** 合併數個部位成一個蒙皮網格。`bind` 保留雕塑前的位置，供貼圖烘焙使用。 */
export function bodyGeometry(kind: Kind, parts: PartName[], sculpt?: Sculpt, keep?: (p: THREE.Vector3, part: PartName) => boolean, place?: (part: PartName, u: number, v: number, /** 靜止姿勢下的高度（m） */ y: number) => [number, number]) {
  const K = KINDS[kind], U0: number[] = [], P: number[] = [], Q: number[] = [], N: number[] = [], U: number[] = [], S: number[] = [], W: number[] = [], I: number[] = [], T: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  parts.forEach((name, pi) => {
    const m = PARTS[name], q = u16(K.pos[name]), uv = u16(m.uv), idx = u16(m.index), weld = u16(m.weld), sk = u8(m.bone), sw = u8(m.weight), base = P.length / 3;
    const pos = new Float32Array(m.n * 3); for (let i = 0; i < pos.length; i++) pos[i] = K.lo[i % 3] + q[i] / 65535 * (K.hi[i % 3] - K.lo[i % 3]);
    const normals = () => { const acc = new Float32Array(m.n * 3);
      for (let i = 0; i < idx.length; i += 3) { a.fromArray(pos, idx[i] * 3); b.fromArray(pos, idx[i + 1] * 3); c.fromArray(pos, idx[i + 2] * 3); b.sub(a); c.sub(a); b.cross(c); for (let j = 0; j < 3; j++) { const w = weld[idx[i + j]] * 3; acc[w] += b.x; acc[w + 1] += b.y; acc[w + 2] += b.z; } }
      return acc; };
    const bind = pos.slice();
    if (sculpt) { const acc = normals(); for (let i = 0; i < m.n; i++) { n.fromArray(acc, weld[i] * 3).normalize(); v.fromArray(pos, i * 3); const d = sculpt(v, n, name, i); if (d) v.addScaledVector(n, d); v.toArray(pos, i * 3); } }
    const acc = normals(); for (let i = 0; i < m.n; i++) { n.fromArray(acc, weld[i] * 3).normalize(); N.push(n.x, n.y, n.z); { let x = uv[i * 2] / 65535, y = uv[i * 2 + 1] / 65535; if (name === 'eyes') { x = .735 + (x - .752) * 3.9; y = .855 + (y - .925) * 3.4; } U0.push(x, y); if (place) [x, y] = place(name, x, y, bind[i * 3 + 1]); U.push(x, y); } T.push(pi); }
    P.push(...pos); Q.push(...bind); S.push(...sk); W.push(...sw);
    for (let i = 0; i < idx.length; i += 3) { if (keep && ![0, 1, 2].some(j => keep(v.fromArray(bind, idx[i + j] * 3), name))) continue; I.push(idx[i] + base, idx[i + 1] + base, idx[i + 2] + base); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('uv0', new THREE.Float32BufferAttribute(U0, 2)); g.setAttribute('bind', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(T, 1));
  g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(W, 4, true)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
/** 靜止姿勢下所有骨頭的朝向都與世界軸一致，動作只需設定旋轉。 */
export function skeleton(A: Anatomy) {
  const bones = BONES.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(A.rest[i]); if (PARENTS[i] >= 0) b.position.sub(A.rest[PARENTS[i]]); return b; });
  bones.forEach((b, i) => { if (PARENTS[i] >= 0) bones[PARENTS[i]].add(b); });
  const inv = A.rest.map(r => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z));
  return new THREE.Skeleton(bones, inv);
}

// ── 貼圖烘焙：在 UV 空間執行材質著色器，產生底色、粗糙度與高度 ──
export const NOISE = `
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
float ridge(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(2.*vn(p)-1.));p=p*2.1+3.7;a*=.5;}return s;}
float sm(float a,float b,float x){return smoothstep(a,b,x);}
vec3 camo(vec3 p,vec3 a,vec3 b){ float u=fbm(p*vec3(11.,14.,11.)),v=fbm(p*vec3(15.,19.,15.)+7.); vec3 c=mix(a,b,sm(.50,.53,u)); c=mix(c,vec3(.075,.05,.028),sm(.57,.60,v)); return mix(c,vec3(.016,.015,.012),sm(.63,.66,fbm(p*vec3(18.,12.,18.)+19.))); }`;
export interface Baked { map: THREE.Texture; rough: THREE.Texture; bump: THREE.Texture; normal?: THREE.Texture; /** 凹凸貼圖黑到白代表的高度（m） */ span?: number }
/** `main` 需設定 vec3 col、float alpha、float rough、float height（m）。可用 P（綁定位置）、N（法線）、T（素材原始 UV）、part；`nrm` 為真時另輸出切線空間法線 vec3 nm。 */
function bakeMaps(r: THREE.WebGLRenderer, geo: THREE.BufferGeometry, main: string, uniforms: Record<string, THREE.IUniform>, size: number, nrm: boolean) {
  const rt = (mip: boolean) => { const t = new THREE.WebGLRenderTarget(size, size, { count: nrm ? 4 : 3, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter, magFilter: mip ? THREE.LinearFilter : THREE.NearestFilter, anisotropy: mip ? 4 : 1, depthBuffer: false }); t.textures[2].type = THREE.HalfFloatType; return t; };
  const raw = rt(false), out = rt(true);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms,
    vertexShader: `in vec3 bind; in vec2 uv0; out vec2 T; in float part; out vec3 P; out vec3 N; out float vPart; void main(){P=bind;N=normal;T=uv0;vPart=part;gl_Position=vec4(uv*2.-1.,0.,1.);}`,
    fragmentShader: `precision highp float; in vec3 P; in vec3 N; in vec2 T; in float vPart; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; ${nrm ? 'layout(location=3) out vec4 o3;' : ''} ${NOISE} ${Object.entries(uniforms).map(([k, u]) => `uniform ${u.value instanceof THREE.Texture ? 'sampler2D' : u.value instanceof THREE.Vector4 ? 'vec4' : u.value instanceof THREE.Vector3 || u.value instanceof THREE.Color ? 'vec3' : Array.isArray(u.value) ? (u.value[0] instanceof THREE.Vector4 ? 'vec4' : 'vec3') : 'float'} ${k}${Array.isArray(u.value) ? `[${u.value.length}]` : ''};`).join('')}
      void main(){vec3 col=vec3(.5);float alpha=1.,rough=.6,height=0.;vec3 nm=vec3(0.,0.,1.);vec3 n=normalize(N);float part=vPart; ${main}
      o0=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),alpha);o1=vec4(clamp(rough,.04,1.),0.,0.,1.);o2=vec4(vec3(clamp(height/.012+.5,0.,1.)),1.);${nrm ? 'o3=vec4(nm*.5+.5,1.);' : ''}}` });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geo, mat), cam = new THREE.Camera(), old = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); mesh.frustumCulled = false; scene.add(mesh);
  r.setClearColor(0x000000, 0); r.setRenderTarget(raw); r.clear(); r.autoClear = false; r.render(scene, cam);
  // UV 島外緣向外填色，避免 mipmap 混入背景（o1.a 為覆蓋旗標）
  const dil = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { a: { value: raw.textures[0] }, b: { value: raw.textures[1] }, c: { value: raw.textures[2] }, ...(nrm ? { e: { value: raw.textures[3] } } : {}) }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `precision highp float; uniform sampler2D a,b,c${nrm ? ',e' : ''}; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; ${nrm ? 'layout(location=3) out vec4 o3;' : ''}
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy),q=p,m=textureSize(b,0)-1; if(texelFetch(b,p,0).a<.5){ for(int k=1;k<9;k++){ bool hit=false; for(int i=0;i<8;i++){ ivec2 d=ivec2(i<3?-1:i<5?0:1, i==0||i==3||i==5?-1:i==1||i==6?0:1), t=clamp(p+d*k,ivec2(0),m); if(texelFetch(b,t,0).a>.5){q=t;hit=true;break;} } if(hit)break; } }
      o0=texelFetch(a,q,0); o1=vec4(texelFetch(b,q,0).rgb,1.); o2=texelFetch(c,q,0); ${nrm ? 'o3=texelFetch(e,q,0);' : ''} }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dil), s2 = new THREE.Scene(); quad.frustumCulled = false; s2.add(quad); r.setRenderTarget(out); r.render(s2, cam);
  r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(cc, ca); mat.dispose(); dil.dispose(); raw.dispose();
  return out;
}
/** 底色以伽瑪 2.2 寫入 8 位元貼圖，取樣後還原；凹凸強度以公尺計。 */
export function bakedMaterial(b: Baked, o: THREE.MeshStandardMaterialParameters & { bump?: number; /** 皮膚：明暗交界透出血色 */ skin?: boolean } = {}) {
  const { bump = 1, skin = false, ...rest } = o, m = new THREE.MeshStandardMaterial({ map: b.map, roughnessMap: b.rough, roughness: 1, metalness: 0, bumpMap: b.bump, normalMap: b.normal ?? null, ...rest });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 mt=texture2D(map,vMapUv); mt.rgb=pow(mt.rgb,vec3(2.2)); diffuseColor*=mt;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*texture2D(roughnessMap,vRoughnessMapUv).r;')
    // three 內建的 bump 會隨視角縮放，改用以公尺計的原始公式
    .replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment.replace('normalize( dFdx( surf_pos.xyz ) )', 'dFdx( surf_pos.xyz )').replace('normalize( dFdy( surf_pos.xyz ) )', 'dFdy( surf_pos.xyz )').replace('return vec2( dBx, dBy );', 'return vec2( dBx, dBy )*step(max(length(dSTdx),length(dSTdy)),.05);'))
    // 法線貼圖與凹凸貼圖同時作用
    .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('#elif defined( USE_BUMPMAP )', '#endif\n#if defined( USE_BUMPMAP )')); };
  if (skin) { const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vec3(.022,.003,.003);').replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float wr=dot(geometryNormal,directLight.direction); vec3 irradiance=(vec3(dotNL)+vec3(.16,.035,.018)*smoothstep(-.35,.2,wr)*(1.-smoothstep(.1,.7,wr)))*directLight.color;').replace('reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += dotNL * directLight.color *')); }; m.customProgramCacheKey = () => 'skin'; }
  m.bumpScale = bump * (b.span ?? .012); return m;
}
