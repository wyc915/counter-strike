import * as THREE from 'three';
/** 命中表面的種類，決定彈孔樣式、碎屑與聲音；trim 是上漆的飾條，屬木或鐵依所在物件而定 */
export type Surf = 'stone' | 'wood' | 'metal' | 'glass' | 'soft' | 'soil'; export type Skinned = Surf | 'trim';
export interface Touch { /** 由起點算起的距離 */ t: number; n: THREE.Vector3; surf: Skinned }
const CELL = 2; interface Grid { x0: number; z0: number; nx: number; nz: number; at: Uint32Array; tri: Uint32Array }
/** 子彈打到的「看得見的表面」。碰撞盒只是簡化的方塊，與圓桶、桌腳、外牆板有落差，彈孔貼在盒面上會懸空或被牆板蓋住；這裡改對實際網格求交點 */
export class Skin {
  private still: THREE.Mesh[] = []; private many: THREE.InstancedMesh[] = []; private size = -1; private grids = new WeakMap<THREE.BufferGeometry, Grid>(); private m = new THREE.Matrix4(); private inv = new THREE.Matrix4(); private ray = new THREE.Ray(); private s = new THREE.Sphere(); private best = { t: 0, n: new THREE.Vector3(), surf: 'stone' as Skinned, hit: false };
  /** kind 回傳材質的種類；undefined 代表子彈會穿過（枝葉、貼花、煙） */
  constructor(private root: THREE.Object3D, private kind: (m: THREE.Material) => Skinned | undefined) {}
  /** 重新收集網格；場景模型載入後會自動重做 */
  private gather() { if (this.size === this.root.children.length) return; this.size = this.root.children.length; this.still = []; this.many = []; this.root.traverse(q => { const o = q as THREE.Mesh; if (!o.isMesh || o.name === 'terrain' || Array.isArray(o.material) || !this.kind(o.material) || !o.geometry.getAttribute('position')) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if ((o as THREE.InstancedMesh).isInstancedMesh) this.many.push(o as THREE.InstancedMesh); else this.still.push(o); }); }
  /** 預先建好大網格的索引，免得第一槍卡頓；回傳還有沒有剩 */
  warm() { this.gather(); const q = this.still.find(o => faces(o.geometry) >= 400 && !this.grids.has(o.geometry)); if (q) this.index(q.geometry); return !!q; }
  private index(g: THREE.BufferGeometry) { const G = grid(g.getAttribute('position').array, g.index?.array, faces(g)); this.grids.set(g, G); return G; }
  /** o 起點、d 單位方向、max 最遠距離 */
  touch(o: THREE.Vector3, d: THREE.Vector3, max: number): Touch | null {
    this.gather(); const B = this.best, mid = o.clone().addScaledVector(d, max / 2); B.t = max; B.hit = false;
    for (const q of this.still) { if (!shown(q)) continue; this.s.copy(q.geometry.boundingSphere!).applyMatrix4(q.matrixWorld); if (this.s.center.distanceTo(mid) > this.s.radius + max / 2) continue; this.inv.copy(q.matrixWorld).invert(); this.near(q, q.matrixWorld, o, d, max); }
    for (const q of this.many) { if (!q.count || !shown(q)) continue; const a = q.instanceMatrix.array, c = q.geometry.boundingSphere!, r = c.radius + c.center.length(); for (let i = 0; i < q.count; i++) { const k = i * 16, x = a[k + 12] - mid.x, y = a[k + 13] - mid.y, z = a[k + 14] - mid.z, S = Math.max(Math.hypot(a[k], a[k + 1], a[k + 2]), Math.hypot(a[k + 4], a[k + 5], a[k + 6]), Math.hypot(a[k + 8], a[k + 9], a[k + 10])); if (S < 1e-6 || Math.hypot(x, y, z) > r * S + max / 2) continue; this.m.fromArray(a, k).premultiply(q.matrixWorld); this.inv.copy(this.m).invert(); this.near(q, this.m, o, d, max); } }
    return B.hit ? { t: B.t, n: B.n.clone().normalize(), surf: B.surf } : null;
  }
  /** 在一個網格裡找最近的三角形；大網格先用平面格子篩過 */
  private near(q: THREE.Mesh, M: THREE.Matrix4, o: THREE.Vector3, d: THREE.Vector3, max: number) {
    const g = q.geometry, P = g.getAttribute('position'), I = g.index, B = this.best, mat = q.material as THREE.Material, two = mat.side === THREE.DoubleSide, R = this.ray; R.origin.copy(o).applyMatrix4(this.inv); /* 不正規化，參數 t 就是世界距離 */ const e = this.inv.elements; R.direction.set(e[0] * d.x + e[4] * d.y + e[8] * d.z, e[1] * d.x + e[5] * d.y + e[9] * d.z, e[2] * d.x + e[6] * d.y + e[10] * d.z);
    const { x: ox, y: oy, z: oz } = R.origin, { x: dx, y: dy, z: dz } = R.direction, n = (I ? I.count : P.count) / 3, pa = P.array as Float32Array, ia = I?.array, st = (P as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? 0 : 3; if (!st) return;
    const test = (f: number) => { const a = (ia ? ia[f * 3] : f * 3) * 3, b = (ia ? ia[f * 3 + 1] : f * 3 + 1) * 3, c = (ia ? ia[f * 3 + 2] : f * 3 + 2) * 3, ax = pa[a], ay = pa[a + 1], az = pa[a + 2], ux = pa[b] - ax, uy = pa[b + 1] - ay, uz = pa[b + 2] - az, vx = pa[c] - ax, vy = pa[c + 1] - ay, vz = pa[c + 2] - az, hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (two ? Math.abs(det) < 1e-12 : det < 1e-12) return;
      const k = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * hx + sy * hy + sz * hz) * k; if (u < -1e-5 || u > 1.00001) return; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) * k; if (v < -1e-5 || u + v > 1.00001) return; const t = (vx * qx + vy * qy + vz * qz) * k; if (t < 0 || t >= B.t) return;
      B.t = t; B.hit = true; B.surf = this.kind(mat)!; const s = det < 0 ? -1 : 1, L = B.n.set((uy * vz - uz * vy) * s, (uz * vx - ux * vz) * s, (ux * vy - uy * vx) * s); L.applyMatrix3(NM.getNormalMatrix(M)); if (L.dot(d) > 0) L.negate(); const w = mat.userData.glass as [number, number] | undefined, U = w && g.getAttribute('uv'); if (U && Math.hypot(U.getX(a / 3) - w[0], U.getY(a / 3) - w[1]) < .012) B.surf = 'glass'; };
    if (n < 400) { for (let f = 0; f < n; f++) test(f); return; }
    const G = this.grids.get(g) ?? this.index(g); const ex = ox + dx * max, ez = oz + dz * max, c = (v: number, a: number, m: number) => Math.min(m - 1, Math.max(0, Math.floor((v - a) / CELL))), i0 = c(Math.min(ox, ex), G.x0, G.nx), i1 = c(Math.max(ox, ex), G.x0, G.nx), j0 = c(Math.min(oz, ez), G.z0, G.nz), j1 = c(Math.max(oz, ez), G.z0, G.nz); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = G.at[j * G.nx + i]; k < G.at[j * G.nx + i + 1]; k++) test(G.tri[k]);
  }
}
const faces = (g: THREE.BufferGeometry) => (g.index ?? g.getAttribute('position')).count / 3;
const NM = new THREE.Matrix3(), shown = (o: THREE.Object3D | null) => { for (; o; o = o.parent) if (!o.visible && !o.userData.hid) return false; return true; };
/** 俯視的格子索引：每格記下碰到它的三角形 */
function grid(P: ArrayLike<number>, I: ArrayLike<number> | undefined, n: number): Grid {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const box = new Float32Array(n * 4); for (let f = 0; f < n; f++) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let k = 0; k < 3; k++) { const v = (I ? I[f * 3 + k] : f * 3 + k) * 3; a = Math.min(a, P[v]); c = Math.max(c, P[v]); b = Math.min(b, P[v + 2]); d = Math.max(d, P[v + 2]); } box.set([a, b, c, d], f * 4); x0 = Math.min(x0, a); z0 = Math.min(z0, b); x1 = Math.max(x1, c); z1 = Math.max(z1, d); }
  const nx = Math.max(1, Math.ceil((x1 - x0) / CELL + .01)), nz = Math.max(1, Math.ceil((z1 - z0) / CELL + .01)), at = new Uint32Array(nx * nz + 1), each = (f: number, fn: (c: number) => void) => { const q = (v: number, o: number, m: number) => Math.min(m - 1, Math.max(0, Math.floor((v - o) / CELL))), i0 = q(box[f * 4] - .01, x0, nx), i1 = q(box[f * 4 + 2] + .01, x0, nx), j0 = q(box[f * 4 + 1] - .01, z0, nz), j1 = q(box[f * 4 + 3] + .01, z0, nz); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i); };
  for (let f = 0; f < n; f++) each(f, c => { at[c + 1]++; }); for (let c = 0; c < nx * nz; c++) at[c + 1] += at[c]; const put = at.slice(), tri = new Uint32Array(at[nx * nz]); for (let f = 0; f < n; f++) each(f, c => { tri[put[c]++] = f; }); return { x0, z0, nx, nz, at, tri };
}
