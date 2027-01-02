import * as THREE from 'three';
import { type Anatomy, type Body, tailed, bakedMaterial, boneId, extData, maps, photo } from './body';
import type { Built, Look } from './skins';
import type { Packed } from './unpack';

/** 由 tools/import_monster.mjs 轉入的外部模型（來源與授權見 README） */
export interface PartInfo { lo: number[]; hi: number[]; pos: number[]; nrm: number[]; uv: number[]; bone: number[]; weight: number[]; index: number[] }
export interface ModelInfo extends Packed { height: number; rest: number[][]; tip: number[][]; parts: Record<string, PartInfo> }
const INFO = import.meta.glob('../assets/ext/*.json', { eager: true, import: 'default' }) as Record<string, ModelInfo>;
export interface Model {
  /** 頭部綁定座標：下顎轉軸、嘴、左眼 */ jaw: [number, number, number]; mouth: [number, number, number]; eye: [number, number, number];
  /** 頭部網格中隨下顎活動的比例 0–1 */ chin?: (p: THREE.Vector3) => number; /** 修整臉型：直接移動綁定座標，k 為隨下顎活動的比例 */ mold?: (p: THREE.Vector3, k: number) => void; /** 平時下顎的角度（負為闔上） */ bite?: number; /** 攻擊時張開的角度 */ gape?: number;
  /** 命中範圍的軀幹粗細 */ thick?: number; /** 駝背程度倍率：模型本身已駝背時調低 */ hunch?: number; /** 平時手指彎曲程度 */ grip?: number;
  /** 烘焙用著色：身體；`suit` 為防護衣，臉由 face 借來；`head` 為另外雕塑的頭（網格 head、原稿 h*），接在身體上 */ skin: string; suit?: string; head?: string; /** 手持武器的著色（網格 axe、原稿 x*），跟著右手 */ axe?: string; /** 以外掛零件做成的工具 */ tool?: 'chainsaw' | 'saw'; /** 長髮髮片的貼圖（網格 hair） */ mane?: string; /** 有鏤空貼圖（頭髮、破衣） */ cut?: boolean; /** 頭部貼圖用兩倍解析度 */ fine?: boolean; /** 穿防護衣的模型：臉改借另一款的頭（只取 lo–hi 的範圍，頭套蓋住的部分不要），以 at 為中心縮放後平移 */ face?: { from: string; lo: [number, number, number]; hi: [number, number, number]; at: [number, number, number]; scale: [number, number, number]; move: [number, number, number] }; /** 有硬殼護具網格 */ plates?: boolean; /** 吐酸前會鼓起的部位：肚皮、喉囊（綁定座標的中心、半徑、鼓起距離 m） */ bulge?: [Sac, Sac]; /** 陳舊與髒汙的份量 */ age?: Age; /** 體型、動作與命中範圍 */ body?: Body;
}
type Sac = { c: [number, number, number]; r: [number, number, number]; push: number };
const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
/** 會鼓起、透光的材質；每隻怪物各持一份，才能各自鼓起。pump 的 x 為肚皮、y 為喉囊，0–1 */
export function bulging(base: THREE.Material, sacs: [Sac, Sac]) {
  const m = base.clone() as THREE.MeshStandardMaterial, pump = { value: new THREE.Vector2() }, f = base.onBeforeCompile, g = (v: number[]) => `vec3(${v.map(x => x.toFixed(4)).join()})`, near = (i: number) => `(1.-smoothstep(.25,1.,length((position-${g(sacs[i].c)})/${g(sacs[i].r)})))`;
  m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.uniforms.pump = pump; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 pump; varying vec2 vSac;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvSac=vec2(${near(0)},${near(1)}); ${sacs.map((q, i) => `transformed+=normalize(position-${g([q.c[0], q.c[1], q.c[2] - q.r[2] * .5])})*vSac[${i}]*pump[${i}]*${q.push.toFixed(4)};`).join(' ')}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 pump; varying vec2 vSac;').replace('#include <emissivemap_fragment>', 'float sac=clamp(dot(smoothstep(.10,.75,vSac),max(pump,0.)),0.,1.); diffuseColor.rgb*=mix(vec3(1.),vec3(1.22,.78,.68),sac);'); };
  m.customProgramCacheKey = () => `bulge${sacs.map(q => q.push).join()}${base.customProgramCacheKey()}`; return { mat: m, pump: pump.value };
}

export function geometry(name: string, part: string, chin?: Model['chin'], mold?: Model['mold']) {
  const p = INFO[`../assets/ext/${name}.json`].parts[part];
  const d = extData(name), g = new THREE.BufferGeometry(), q = new Uint16Array(d, ...p.pos as [number, number]), n = q.length / 3, P = new Float32Array(q.length), S = new Uint8Array(d, ...p.bone as [number, number]).slice(), W = new Uint8Array(d, ...p.weight as [number, number]).slice(), uv = new THREE.BufferAttribute(new Uint16Array(d, ...p.uv as [number, number]), 2, true);
  for (let i = 0; i < P.length; i++) P[i] = p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3]);
  const B = mold ? P.slice() : P; if (chin) { const v = new THREE.Vector3(), jaw = boneId('jaw'); for (let i = 0; i < n; i++) { const w = chin(v.fromArray(P, i * 3)), k = Math.round(w * 255); if (mold) { mold(v, w); v.toArray(P, i * 3); } if (!k) continue; let b = 0; for (let c = 1; c < 4; c++) if (W[i * 4 + c] > W[i * 4 + b]) b = c; const top = S[i * 4 + b]; S.set([jaw, top, 0, 0], i * 4); W.set([k, 255 - k, 0, 0], i * 4); } }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('bind', mold ? new THREE.BufferAttribute(B, 3) : g.attributes.position); /* 貼圖依原本的形狀計算 */ g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d, ...p.nrm as [number, number]), 4, true)); g.setAttribute('uv', uv); g.setAttribute('uv0', uv); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(d, ...p.index as [number, number]), 1)); g.computeBoundingSphere(); return g;
}
/** 從另一款的身體切出頭部，放到自己的頭套裡 */
function borrowed(f: NonNullable<Model['face']>, chin?: Model['chin']) {
  const g = geometry(f.from, 'skin', chin), p = g.attributes.position as THREE.BufferAttribute, x = g.index!.array, I: number[] = [], keep = (i: number) => [0, 1, 2].every(c => p.getComponent(i, c) > f.lo[c] && p.getComponent(i, c) < f.hi[c]); for (let i = 0; i < x.length; i += 3) if (keep(x[i]) && keep(x[i + 1]) && keep(x[i + 2])) I.push(x[i], x[i + 1], x[i + 2]);
  const used = [...new Set(I)], to = new Map(used.map((v, i) => [v, i])), o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) { const n = a.itemSize, A = new (a.array.constructor as Float32ArrayConstructor)(used.length * n); used.forEach((v, i) => { for (let c = 0; c < n; c++) A[i * n + c] = a.array[v * n + c]; }); o.setAttribute(k, new THREE.BufferAttribute(A, n, a.normalized)); }
  const q = o.attributes.position; for (let i = 0; i < q.count; i++) for (let c = 0; c < 3; c++) q.setComponent(i, c, f.at[c] + (q.getComponent(i, c) - f.at[c]) * f.scale[c] + f.move[c]);
  o.setAttribute('bind', q); o.setIndex(I.map(v => to.get(v)!)); o.computeBoundingSphere(); return o;
}
/** 穿戴件：貼圖只用左下角 k 的範圍，`uv0` 保留原始 UV 供取樣照片 */
export function garment(name: string, part: string, k: number) {
  const o = geometry(name, part), uv = o.attributes.uv; o.setAttribute('uv0', uv.clone()); const a = new Float32Array(uv.count * 2); for (let i = 0; i < uv.count; i++) a.set([uv.getX(i) * k, uv.getY(i) * k], i * 2); o.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return o;
}
/** 取樣原稿的底色、法線與粗糙度，供各怪物的著色接續 */
const BASE = `vec4 q=texture(photoT,T); alpha=q.a; vec3 ph=pow(q.rgb,vec3(2.2)), lo=pow(textureLod(photoT,T,4.).rgb,vec3(2.2)); nm=texture(nrmT,T).xyz*2.-1.; rough=texture(roughT,T).r; float L=dot(ph,vec3(.33)), D=clamp((L-dot(lo,vec3(.33)))*5.,-1.,1.), n1=fbm(P*7.+seed), n2=fbm(P*26.+seed), n3=fbm(P*95.); vec3 m=P-mouth; col=ph; height=D*.0008+(vn(P*800.)-.5)*.00016;`;
/** 長髮底下的頭皮保持深色，不被灰塵刷亮 */
const SCALP = `col=mix(col,vec3(.010,.008,.006),sm(.055,.020,L)*sm(.050,.066,P.y-eyeL.y));`;
/** 陳年髒汙的份量；mud 為泥水濺到的高度（m），front 為貼地的一面也沾泥（爬行者），wet 為嘴邊保留的濕潤 */
export interface Age { fade?: number; mold?: number; mud?: number; grime?: number; gore?: number; front?: number; wet?: number; /** 補回被髒汙壓暗的亮度，夜裡才看得清 */ lift?: number }
const f = (x: number) => x.toFixed(3);
/** 陳舊與髒汙：褪色、縫隙積垢、霉斑、流下的汙痕、乾掉龜裂的血、手腳與下半身的泥、肩頭的灰。接在各怪物的著色之後，`cav` 為凹陷程度的算式 */
export function aged(A: Anatomy, o: Age = {}, cav = 'D') {
  const { fade = .45, mold = .5, mud = .5, grime = .7, gore = .6, front = 0, wet = 1, lift = 1.12 } = o, at = (n: string) => { const p = A.at(n); return `vec3(${f(p.x)},${f(p.y)},${f(p.z)})`; }, reach = A.at('handL').distanceTo(A.at('foreL'));
  return `{ vec3 aM=P-mouth; float aD=clamp(${cav},-1.,1.), a1=fbm(P*5.+seed*1.7+11.), a2=fbm(P*19.+seed+5.), a3=fbm(P*74.+2.), aW=${f(wet)}*sm(.075,.025,length(aM*vec3(1.,.9,.8)));
   vec3 aC=vec3(dot(col,vec3(.30,.50,.20)))*vec3(1.08,.96,.74); col=mix(col,aC,${f(fade)}*(.55+.45*a1)); col*=.80+.5*a2*a2+.22*(a3-.5);
   col=mix(col,vec3(.018,.014,.009),sm(.02,-.55,aD)*${f(grime * .8)}); rough=mix(rough,.93,.55*(1.-aW)*(1.-sm(.55,.75,a2)*.35));
   float aMo=sm(.50,.60,a1*.55+a2*.50+.10*sm(.2,-.4,aD)); vec3 aMc=mix(vec3(.030,.034,.017),vec3(.090,.092,.058),sm(.5,.72,a3)); col=mix(col,aMc,aMo*${f(mold * .8)}*(1.-aW)); rough=mix(rough,.96,aMo*${f(mold)}); height+=aMo*(a3-.45)*.0016*${f(mold)};
   float aR=vn(vec3(P.x*62.,P.y*4.,P.z*62.)+seed)*.62+vn(vec3(P.x*150.,P.y*8.,P.z*150.))*.38; aR=sm(.54,.76,aR)*sm(.36,.56,a1+.12); col=mix(col,vec3(.022,.017,.011),aR*${f(grime * .72)}*(1.-aW));
   float aB=fbm(P*vec3(9.,4.5,9.)+seed*2.3+3.), aE=sm(.55,.585,aB+(a3-.5)*.10), aK=ridge(P*62.); vec3 aG=mix(vec3(.074,.011,.007),vec3(.013,.0055,.004),sm(.56,.64,aB)); aG=mix(aG,col*vec3(.55,.34,.28),sm(.80,.92,aK)*.7); col=mix(col,aG,aE*${f(gore)}); height+=aE*(.0006-.0012*sm(.80,.92,aK))*${f(gore)}; rough=mix(rough,.74,aE*${f(gore * .8)}*(1.-aW));
   float aH=min(distance(P,${at('handL')}),distance(P,${at('handR')})), aT=max(sm(${f(mud)},${f(mud * .12)},P.y+(a2-.5)*${f(mud * .9)}),sm(${f(reach * .85)},${f(reach * .15)},aH+(a2-.5)*.16)*.85); aT=max(aT,${f(front)}*sm(-.1,.6,N.z)*sm(.38,.56,a2+a1*.25)*sm(.26,.40,length(P-mouth)+a2*.12));
   float aS=sm(.70,.76,vn(P*46.+seed)*.7+a3*.4)*sm(${f(mud * 2.1)},${f(mud * .4)},P.y); aT=clamp(max(aT*(.62+.55*sm(.35,.6,a3)),aS*.8),0.,1.); vec3 aZ=mix(vec3(.030,.021,.013),vec3(.105,.080,.052),sm(.40,.66,a2*.6+a3*.45)); col=mix(col,aZ,aT*.88); rough=mix(rough,.97,aT); height+=aT*(a3-.35)*.0030; 
   float aU=sm(.35,.9,N.y)*(1.-aT)*sm(.35,.6,a2+.08); col=mix(col,vec3(.115,.102,.080),aU*.30); rough=mix(rough,.98,aU*.6); col*=${f(lift)}; }`;
}
/** 建立外部模型的外觀，輸出格式與 buildLook 相同 */
export function buildModel(r: THREE.WebGLRenderer, L: Look, M: Model, size: number, name: string): Built {
  const I = INFO[`../assets/ext/${name}.json`], rest = tailed(I.rest.map(V)), tip = tailed(I.tip.map(V)); rest[boneId('jaw')].fromArray(M.jaw); rest[boneId('eyeL')].fromArray(M.eye); rest[boneId('eyeR')].fromArray(M.eye).x *= -1;
  const A: Anatomy = { height: I.height, bite: M.bite, gape: M.gape, thick: M.thick, hunch: M.hunch, grip: M.grip, body: M.body, eye: V(M.eye), axe: M.tool ?? (M.axe ? 'axe' : undefined), rest, tip, at: n => rest[boneId(n)].clone(), end: n => tip[boneId(n)].clone() }, mouth = V(M.mouth);
  const u = (o: Record<string, string>): Record<string, THREE.IUniform> => ({ ...Object.fromEntries(Object.entries(o).map(([k, t]) => [k, { value: photo(`${name}_${t}`) }])), seed: { value: L.seed }, mouth: { value: mouth }, eyeL: { value: V(M.eye) }, eyeR: { value: V(M.eye).setX(-M.eye[0]) } });
  const out: Built = { A, bulge: M.bulge, armor: null, hair: null, cloth: null, mouth, attach: [], skin: null as unknown as Built['skin'] };
  if (M.suit && M.face) { const head = borrowed(M.face, M.chin), suit = geometry(name, 'suit'); out.skin = { geo: head, mat: bakedMaterial(maps(`${M.face.from}-skin`, r, head, '', {}, size, true, true), { side: THREE.DoubleSide, skin: true }) }; out.cloth = { geo: suit, mat: bakedMaterial(maps(`${name}-cloth`, r, suit, M.suit + aged(A, M.age), u({ photoT: 'suit' }), size * 2, true), { alphaTest: .5, side: THREE.DoubleSide }) }; }
  else if (M.head) {
    const head = geometry(name, 'head', M.chin), body = geometry(name, 'skin'); out.skin = { geo: head, mat: bakedMaterial(maps(`${name}-head`, r, head, BASE + M.head + aged(A, { ...M.age, gore: .25, mold: .3, front: 0 }) + (M.mane ? SCALP : ''), u({ photoT: 'ha', nrmT: 'hn', roughT: 'hr' }), size * (M.fine ? 2 : 1), true), { side: THREE.DoubleSide, skin: M.fine }) };
    out.cloth = { geo: body, mat: bakedMaterial(maps(`${name}-skin`, r, body, BASE + M.skin + aged(A, M.age), u({ photoT: 'a', nrmT: 'n', roughT: 'r' }), size * 2, true), { alphaTest: .5, side: THREE.DoubleSide, skin: M.fine }) };
    if (M.axe) { const axe = geometry(name, 'axe'); out.armor = { geo: axe, mat: bakedMaterial(maps(`${name}-axe`, r, axe, BASE + M.axe, u({ photoT: 'xa', nrmT: 'xn', roughT: 'xr' }), size / 2, true)) }; }
    if (M.mane) { const map = photo(M.mane).clone(); map.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.MeshStandardMaterial({ map, alphaTest: .38, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .5 }); mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; out.hair = { geo: geometry(name, 'hair'), mat }; }
  } else { const geo = geometry(name, 'skin', M.chin, M.mold); out.skin = { geo, mat: bakedMaterial(maps(`${name}-skin`, r, geo, BASE + M.skin + aged(A, M.age), u({ photoT: 'a', nrmT: 'n', roughT: 'r' }), size * 2, true), M.cut ? { alphaTest: .5, side: THREE.DoubleSide } : { side: THREE.DoubleSide, skin: M.fine }) }; }
  return out;
}
