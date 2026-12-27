import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Anatomy, bakedMaterial, boneId, extData, maps, photo } from './body';
import type { Built, Look } from './skins';

/** 由 tools/import_monster.mjs 轉入的外部模型（來源與授權見 README） */
export interface PartInfo { lo: number[]; hi: number[]; pos: number[]; nrm: number[]; uv: number[]; bone: number[]; weight: number[]; index: number[] }
export interface ModelInfo { height: number; rest: number[][]; tip: number[][]; parts: Record<string, PartInfo> }
const INFO = import.meta.glob('../assets/ext/*.json', { eager: true, import: 'default' }) as Record<string, ModelInfo>;
export interface Model {
  /** 頭部綁定座標：下顎轉軸、嘴、左眼 */ jaw: [number, number, number]; mouth: [number, number, number]; eye: [number, number, number];
  /** 頭部網格中隨下顎活動的比例 0–1 */ chin?: (p: THREE.Vector3) => number; /** 平時下顎的角度（負為闔上） */ bite?: number;
  /** 命中範圍的軀幹粗細 */ thick?: number; /** 駝背程度倍率：模型本身已駝背時調低 */ hunch?: number;
  /** 烘焙用著色：身體；`suit` 只用於頭、防護衣分開的模型 */ skin: string; suit?: string; /** 有鏤空貼圖（頭髮、破衣） */ cut?: boolean;
}
const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

export function geometry(name: string, part: string, chin?: Model['chin']) {
  const p = INFO[`../assets/ext/${name}.json`].parts[part];
  const d = extData(name), g = new THREE.BufferGeometry(), q = new Uint16Array(d, ...p.pos as [number, number]), n = q.length / 3, P = new Float32Array(q.length), S = new Uint8Array(d, ...p.bone as [number, number]).slice(), W = new Uint8Array(d, ...p.weight as [number, number]).slice(), uv = new THREE.BufferAttribute(new Uint16Array(d, ...p.uv as [number, number]), 2, true);
  for (let i = 0; i < P.length; i++) P[i] = p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3]);
  if (chin) { const v = new THREE.Vector3(), jaw = boneId('jaw'); for (let i = 0; i < n; i++) { const k = Math.round(chin(v.fromArray(P, i * 3)) * 255); if (!k) continue; let b = 0; for (let c = 1; c < 4; c++) if (W[i * 4 + c] > W[i * 4 + b]) b = c; const top = S[i * 4 + b]; S.set([jaw, top, 0, 0], i * 4); W.set([k, 255 - k, 0, 0], i * 4); } }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('bind', g.attributes.position); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d, ...p.nrm as [number, number]), 4, true)); g.setAttribute('uv', uv); g.setAttribute('uv0', uv); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(d, ...p.index as [number, number]), 1)); g.computeBoundingSphere(); return g;
}
/** 合併數個穿戴件；`place` 重排 UV，`uv0` 保留原始 UV 供取樣照片 */
export function garment(name: string, parts: string[], place: (part: string, u: number, v: number) => [number, number]) {
  const g = mergeGeometries(parts.map((n, k) => { const o = geometry(name, n), uv = o.attributes.uv, a = new Float32Array(uv.count * 2), z = new Float32Array(uv.count * 2); for (let i = 0; i < uv.count; i++) { const x = uv.getX(i), y = uv.getY(i); z.set([x, y], i * 2); a.set(place(n, x, y), i * 2); } o.setAttribute('uv', new THREE.BufferAttribute(a, 2)); o.setAttribute('uv0', new THREE.BufferAttribute(z, 2)); (o.attributes.part.array as Float32Array).fill(k); return o; }))!; g.computeBoundingSphere(); return g;
}
/** 取樣原稿的底色、法線與粗糙度，供各怪物的著色接續 */
const BASE = `vec4 q=texture(photoT,T); alpha=q.a; vec3 ph=pow(q.rgb,vec3(2.2)), lo=pow(textureLod(photoT,T,4.).rgb,vec3(2.2)); nm=texture(nrmT,T).xyz*2.-1.; rough=texture(roughT,T).r; float L=dot(ph,vec3(.33)), D=clamp((L-dot(lo,vec3(.33)))*5.,-1.,1.), n1=fbm(P*7.+seed), n2=fbm(P*26.+seed), n3=fbm(P*95.); vec3 m=P-mouth; col=ph; height=D*.0008+(vn(P*800.)-.5)*.00016;`;
/** 建立外部模型的外觀，輸出格式與 buildLook 相同 */
export function buildModel(r: THREE.WebGLRenderer, L: Look, M: Model, size: number, name: string): Built {
  const I = INFO[`../assets/ext/${name}.json`], rest = I.rest.map(V), tip = I.tip.map(V); rest[boneId('jaw')].fromArray(M.jaw); rest[boneId('eyeL')].fromArray(M.eye); rest[boneId('eyeR')].fromArray(M.eye).x *= -1;
  const A: Anatomy = { height: I.height, bite: M.bite, thick: M.thick, hunch: M.hunch, eye: V(M.eye), rest, tip, at: n => rest[boneId(n)].clone(), end: n => tip[boneId(n)].clone() }, mouth = V(M.mouth);
  const u = (o: Record<string, string>): Record<string, THREE.IUniform> => ({ ...Object.fromEntries(Object.entries(o).map(([k, t]) => [k, { value: photo(`${name}_${t}`) }])), seed: { value: L.seed }, mouth: { value: mouth }, eyeL: { value: V(M.eye) }, eyeR: { value: V(M.eye).setX(-M.eye[0]) } });
  const out: Built = { A, armor: null, hair: null, cloth: null, mouth, attach: [], skin: null as unknown as Built['skin'] };
  if (M.suit) { const head = geometry(name, 'head', M.chin), suit = geometry(name, 'suit'); out.skin = { geo: head, mat: bakedMaterial(maps(`${name}-skin`, r, head, M.skin, u({ photoT: 'head' }), size), { side: THREE.DoubleSide }) }; out.cloth = { geo: suit, mat: bakedMaterial(maps(`${name}-cloth`, r, suit, M.suit, u({ photoT: 'suit' }), size * 2, true), { alphaTest: .5, side: THREE.DoubleSide }) }; }
  else { const geo = geometry(name, 'skin', M.chin); out.skin = { geo, mat: bakedMaterial(maps(`${name}-skin`, r, geo, BASE + M.skin, u({ photoT: 'a', nrmT: 'n', roughT: 'r' }), size * 2, true), M.cut ? { alphaTest: .5, side: THREE.DoubleSide } : { side: THREE.DoubleSide }) }; }
  return out;
}
