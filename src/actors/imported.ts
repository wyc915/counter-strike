import * as THREE from 'three';
import { type Anatomy, bakedMaterial, boneId, extData, maps, photo } from './body';
import type { Built, Look } from './skins';

/** 由 tools/import_monster.mjs 轉入的外部模型（來源與授權見 README） */
export interface PartInfo { lo: number[]; hi: number[]; pos: number[]; nrm: number[]; uv: number[]; bone: number[]; weight: number[]; index: number[] }
export interface ModelInfo { height: number; rest: number[][]; tip: number[][]; parts: Record<string, PartInfo> }
const INFO = import.meta.glob('../assets/ext/*.json', { eager: true, import: 'default' }) as Record<string, ModelInfo>;
export interface Model { /** 頭部綁定座標：下顎轉軸、嘴、左眼 */ jaw: [number, number, number]; mouth: [number, number, number]; eye: [number, number, number]; /** 頭部網格中隨下顎活動的比例 0–1 */ chin?: (p: THREE.Vector3) => number; /** 平時下顎的角度（負為闔上） */ bite?: number; /** 命中範圍的軀幹粗細 */ thick?: number; /** 烘焙用著色 */ skin: string; suit: string }
const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

function geometry(name: string, p: PartInfo, chin?: Model['chin']) {
  const d = extData(name), g = new THREE.BufferGeometry(), q = new Uint16Array(d, ...p.pos as [number, number]), n = q.length / 3, P = new Float32Array(q.length), S = new Uint8Array(d, ...p.bone as [number, number]).slice(), W = new Uint8Array(d, ...p.weight as [number, number]).slice(), uv = new THREE.BufferAttribute(new Uint16Array(d, ...p.uv as [number, number]), 2, true);
  for (let i = 0; i < P.length; i++) P[i] = p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3]);
  if (chin) { const v = new THREE.Vector3(), jaw = boneId('jaw'); for (let i = 0; i < n; i++) { const k = Math.round(chin(v.fromArray(P, i * 3)) * 255); if (!k) continue; let b = 0; for (let c = 1; c < 4; c++) if (W[i * 4 + c] > W[i * 4 + b]) b = c; const top = S[i * 4 + b]; S.set([jaw, top, 0, 0], i * 4); W.set([k, 255 - k, 0, 0], i * 4); } }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('bind', g.attributes.position); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d, ...p.nrm as [number, number]), 4, true)); g.setAttribute('uv', uv); g.setAttribute('uv0', uv); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(d, ...p.index as [number, number]), 1)); g.computeBoundingSphere(); return g;
}
/** 建立外部模型的外觀，輸出格式與 buildLook 相同 */
export function buildModel(r: THREE.WebGLRenderer, L: Look, M: Model, size: number, name: string): Built {
  const I = INFO[`../assets/ext/${name}.json`], rest = I.rest.map(V), tip = I.tip.map(V); rest[boneId('jaw')].fromArray(M.jaw); rest[boneId('eyeL')].fromArray(M.eye); rest[boneId('eyeR')].fromArray(M.eye).x *= -1;
  const A: Anatomy = { height: I.height, bite: M.bite, thick: M.thick, eye: V(M.eye), rest, tip, at: n => rest[boneId(n)].clone(), end: n => tip[boneId(n)].clone() }, mouth = V(M.mouth);
  const u = (tex: string): Record<string, THREE.IUniform> => ({ photoT: { value: photo(`${name}_${tex}`) }, seed: { value: L.seed }, mouth: { value: mouth }, eyeL: { value: V(M.eye) }, eyeR: { value: V(M.eye).setX(-M.eye[0]) } });
  const head = geometry(name, I.parts.head, M.chin), suit = geometry(name, I.parts.suit);
  return { A, armor: null, hair: null, mouth, attach: [], skin: { geo: head, mat: bakedMaterial(maps(`${name}-skin`, r, head, M.skin, u('head'), size), { side: THREE.DoubleSide }) }, cloth: { geo: suit, mat: bakedMaterial(maps(`${name}-cloth`, r, suit, M.suit, u('suit'), size * 2, true), { alphaTest: .5, side: THREE.DoubleSide }) } };
}
