/** 遮擋：用小鎮的牆算出「每個方向被擋到多高」，整塊都在後面的網格就不送進 GPU；看得到的再依距離略過細小零件 */
import * as THREE from 'three';
/** 擋視線的牆：中心、半寬、方向、底部與頂部的世界高度 */
export interface Wall { x: number; z: number; hx: number; hz: number; yaw: number; y0: number; y1: number }
const N = 720, STEP = Math.PI * 2 / N, DEEP = 16;
/** 格子邊長（m）與玩家移動多遠就重算；牆面在計算時縮短同樣的長度，兩次重算之間也不會誤判 */
export const CELL = 4, SLACK = .35; const SIDE = 256;
export class Horizon {
  private n = new Uint8Array(N); private far = new Float32Array(N * DEEP); private tan = new Float32Array(N * DEEP); private x = 1e9; private y = 0; private z = 0; /** 每格的仰角與距離，stamp 記是哪一次算的 */ private low = new Float32Array(SIDE * SIDE); private dist = new Float32Array(SIDE * SIDE); private stamp = new Uint32Array(SIDE * SIDE); /** 每重算一次加一 */ turn = 0;
  constructor(private walls: Wall[], private range = 90) {}
  /** 玩家移動超過餘裕才重算；回傳有沒有重算 */
  move(x: number, y: number, z: number) {
    if (Math.hypot(x - this.x, y - this.y, z - this.z) < SLACK) return false; this.x = x; this.y = y; this.z = z; this.n.fill(0); this.turn++; const S = SLACK + .05;
    for (const w of this.walls) {
      const dx = w.x - x, dz = w.z - z; if (Math.hypot(dx, dz) > this.range + w.hx + w.hz || w.y1 - S <= y || w.y0 > y - S) continue; const c = Math.cos(w.yaw), s = Math.sin(w.yaw), hx = Math.max(0, w.hx - S), hz = Math.max(0, w.hz - S), u = -(dx * c - dz * s), v = -(dx * s + dz * c); if (Math.abs(u) <= w.hx + S && Math.abs(v) <= w.hz + S) continue;
      // 輪廓的兩端：從玩家看過去夾角最大的兩個角，連線必在牆內，視線穿過連線就一定穿過牆
      const mid = Math.atan2(dz, dx), P = [[hx, hz], [hx, -hz], [-hx, -hz], [-hx, hz]].map(([a, b]) => { const X = dx + a * c + b * s, Z = dz - a * s + b * c; return [X, Z, wrap(Math.atan2(Z, X) - mid)]; }); let A = P[0], B = P[0]; for (const p of P) { if (p[2] < A[2]) A = p; if (p[2] > B[2]) B = p; } if (B[2] - A[2] < STEP * 2 || B[2] - A[2] > 3) continue;
      const k0 = Math.ceil((A[2] + mid) / STEP), k1 = Math.floor((B[2] + mid) / STEP), cr = A[0] * B[1] - A[1] * B[0], ex = B[0] - A[0], ez = B[1] - A[1], dist = (k: number) => cr / (Math.cos(k * STEP) * ez - Math.sin(k * STEP) * ex); let last = dist(k0);
      for (let k = k0; k < k1; k++) { const e = dist(k + 1), d = Math.max(last, e); last = e; const b = ((k % N) + N) % N, n = this.n[b]; if (!(d > 0) || n === DEEP) continue; this.far[b * DEEP + n] = d + S; this.tan[b * DEEP + n] = (w.y1 - S - y) / (d + S); this.n[b]++; }
    }
    return true;
  }
  /** 算出一格（邊長 CELL 的正方形）的距離與被擋到的仰角（正切值，沒擋住是 -Infinity） */
  private cell(i: number, j: number, key: number) {
    this.stamp[key] = this.turn; const x0 = i * CELL - this.x, z0 = j * CELL - this.z, x1 = x0 + CELL, z1 = z0 + CELL, ex = Math.max(x0, 0, -x1), ez = Math.max(z0, 0, -z1), near = Math.sqrt(ex * ex + ez * ez); this.dist[key] = near; this.low[key] = -Infinity; if (near <= 1) return;
    /* 從玩家看過去夾角最大的兩個角 */ const X = x0 + x1, Z = z0 + z1, mid = Math.atan2(Z, X), a = corner(x0, z0, x1, z1, X, Z, -1), b = corner(x0, z0, x1, z1, X, Z, 1); let low = Infinity; const k1 = Math.floor((b + mid) / STEP);
    for (let k = Math.floor((a + mid) / STEP); k <= k1; k++) { const q = ((k % N) + N) % N, e = q * DEEP + this.n[q]; let m = -Infinity; for (let n = q * DEEP; n < e; n++) if (this.far[n] < near && this.tan[n] > m) m = this.tan[n]; if (m < low) { low = m; if (m === -Infinity) return; } }
    this.low[key] = low;
  }
  /** 格子裡最高到 top 的東西是否看得到；看得到回傳最近的距離，看不到回傳 Infinity */
  see(i: number, j: number, top: number) { const key = (i + SIDE / 2) * SIDE + j + SIDE / 2; if (this.stamp[key] !== this.turn) this.cell(i, j, key); const d = this.dist[key]; return Math.max(0, top - this.y) < this.low[key] * d ? Infinity : d; }
  /** 單一物件（半徑 r、頂端 top）是否看得到 */
  spot(x: number, z: number, r: number, top: number) { const a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((z - r) / CELL), d = Math.floor((z + r) / CELL); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) if (this.see(i, j, top) < Infinity) return true; return false; }
}
const wrap = (a: number) => a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a;
/** 網格占到的格子與各格的最高點：[i, j, 頂端, …] */
export function cellsOf(o: THREE.Mesh): Float32Array {
  const P = o.geometry.getAttribute('position'), I = o.geometry.index, n = (I ?? P).count, top = new Map<number, number>(), v = new THREE.Vector3(); let x0 = 0, x1 = 0, z0 = 0, z1 = 0, y = 0;
  for (let t = 0; t < n; t++) { v.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(o.matrixWorld); if (t % 3 === 0) { x0 = x1 = v.x; z0 = z1 = v.z; y = v.y; } else { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); y = Math.max(y, v.y); } if (t % 3 < 2) continue;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = (i + 512) * 1024 + j + 512; if (!(top.get(k)! >= y)) top.set(k, y); } }
  const out = new Float32Array(top.size * 3); let q = 0; for (const [k, h] of top) out.set([Math.floor(k / 1024) - 512, k % 1024 - 512, h], q++ * 3); return out;
}
/** 正方形的四個角相對於中心方向的最大或最小夾角 */
const corner = (x0: number, z0: number, x1: number, z1: number, X: number, Z: number, s: 1 | -1) => { let t = -9; for (let k = 0; k < 4; k++) { const x = k & 1 ? x1 : x0, z = k & 2 ? z1 : z0, a = s * (X * z - Z * x) / (X * x + Z * z); if (X * x + Z * z <= 0) return s * 1.6; if (a > t) t = a; } return s * Math.atan(t); };
/** 三角形由粗到細重排：最短高小於 7 cm 的是細零件，再到 15 cm 的次之。回傳畫到哪裡為止：[只畫粗的, 加上次細的, 全部]。keep 是一定要留的範圍（電線） */
export function coarseFirst(p: number[], idx: number[], keep: [number, number][] = []): { i: number[]; lod: [number, number, number] } {
  const B: number[][] = [[], [], []]; let r = 0; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)), thin = area / (long || 1);
    while (r < keep.length && t >= keep[r][1]) r++; B[r < keep.length && t >= keep[r][0] || thin >= .15 ? 0 : thin >= .07 ? 1 : 2].push(idx[t], idx[t + 1], idx[t + 2]); }
  const n = B[0].length, m = n + B[1].length; return { i: B[0].concat(B[1], B[2]), lod: [n, m, m + B[2].length] };
}
