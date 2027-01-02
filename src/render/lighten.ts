/** 簡化槍枝模型：掉在地上與隊友手上的槍、低畫質時自己手上的槍，用不到近看才有的細節 */
import * as THREE from 'three';
type Simplifier = typeof import('three/addons/libs/meshopt_simplifier.module.js')['MeshoptSimplifier'];
let S: Simplifier | undefined;
/** 載入簡化工具；失敗就沿用原模型 */
export const tool = async () => { if (!S) try { const { MeshoptSimplifier: m } = await import('three/addons/libs/meshopt_simplifier.module.js'); await m.ready; S = m; } catch { /* 沿用原模型 */ } };
/** 把位置、法線、顏色、貼圖座標都相同的頂點併成一個，回傳每個頂點的代表 */
function weld(list: THREE.BufferAttribute[], n: number) {
  /* 先取整成一條整數列，比對與雜湊都快 */ const W = list.reduce((w, a) => w + a.itemSize, 0), Q = new Int32Array(n * W); let o = 0; for (const [q, a] of list.entries()) { const A = a.array, z = a.itemSize, step = q ? 60 : 500; for (let c = 0; c < z; c++) for (let i = 0, r = c, w = o + c; i < n; i++, r += z, w += W) Q[w] = Math.floor(A[r] * step + .5); o += z; }
  let cap = 1; while (cap < n * 2) cap <<= 1; const slot = new Int32Array(cap).fill(-1), to = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const a = i * W; let h = -2128831035; for (let k = 0; k < W; k++) h = Math.imul(h ^ Q[a + k], 16777619); h ^= h >>> 15; for (let p = h & cap - 1; ; p = p + 1 & cap - 1) { const j = slot[p]; if (j < 0) { slot[p] = i; to[i] = i; break; } const b = j * W; let k = 0; while (k < W && Q[a + k] === Q[b + k]) k++; if (k === W) { to[i] = j; break; } } }
  return to;
}
const done = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
/** error 為容許的形狀誤差（模型單位，槍是公釐）。省不到三成就用原本的 */
export function lighten(g: THREE.BufferGeometry, error: number): THREE.BufferGeometry {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), n = P?.count ?? 0; if (!S || !N || (g.index?.count ?? n) < 900 || g.groups.length > 1 || Object.keys(g.morphAttributes).length || (P as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return g;
  let kept = done.get(g); if (!kept) done.set(g, kept = new Map()); const hit = kept.get(error); if (hit) return hit;
  const to = weld([P, N, ...Object.entries(g.attributes).filter(([k]) => k !== 'position' && k !== 'normal').map(q => q[1])] as THREE.BufferAttribute[], n), from = g.index?.array, idx = new Uint32Array(from?.length ?? n); for (let i = 0; i < idx.length; i++) idx[i] = to[from ? from[i] : i];
  const [out] = S.simplifyWithAttributes(idx, P.array as Float32Array, 3, N.array as Float32Array, 3, [.5, .5, .5], null, 0, error, ['ErrorAbsolute', 'Prune', 'Permissive']); let r = g;
  if (out.length < idx.length * .7) { /* 只留用得到的頂點 */ const at = new Int32Array(n).fill(-1), order: number[] = []; const I = out.length ? new Uint32Array(out.length) : new Uint32Array(0); for (let i = 0; i < out.length; i++) { const v = out[i]; if (at[v] < 0) { at[v] = order.length; order.push(v); } I[i] = at[v]; } r = new THREE.BufferGeometry(); for (const [k, q] of Object.entries(g.attributes)) { const A = new (q.array.constructor as Float32ArrayConstructor)(order.length * q.itemSize); order.forEach((v, i) => { for (let c = 0; c < q.itemSize; c++) A[i * q.itemSize + c] = q.array[v * q.itemSize + c]; }); r.setAttribute(k, new THREE.BufferAttribute(A, q.itemSize, q.normalized)); } r.setIndex(new THREE.BufferAttribute(I, 1)); r.computeBoundingSphere(); }
  kept.set(error, r); return r;
}
/** 整個模型換成簡化版；透明件（鏡片、透明彈匣）與重複件不動 */
export function lightenAll(root: THREE.Object3D, error: number) { root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material) || m.material.transparent) return; m.geometry = lighten(m.geometry, error); }); return root; }
