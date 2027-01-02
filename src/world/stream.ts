import * as THREE from 'three';
import type { Horizon } from './cull';
import type { Kit } from './kit';
/** 大量重複模型：只把玩家附近、且面向玩家的實例送進 GPU，每種零件一次繪製 */
export class Stream {
  private sets = new Map<string, { m: number[]; at: number[]; radius: number; /** 比這更近就不畫（交給近景模型） */ min: number; cap: number; cast: boolean; meshes: THREE.InstancedMesh[]; tint: (number | THREE.Color)[] }>(); private last = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private o = new THREE.Object3D();
  /** 遮擋：有了就不畫牆後的室內家具 */ veil?: Horizon; private turn = -1;
  constructor(readonly root: THREE.Group, private scale = 1) {}
  /** 先登記名稱與上限，模型載入後再 attach；cap 為同時顯示上限 */
  kinds(names: string[], radius: number, cap: number, cast = false, min = 0) { for (const n of names) this.sets.set(n, { m: [], at: [], radius: radius * this.scale, min, cap, cast, meshes: [], tint: [] }); }
  attach(kit: Kit) { for (const [n, k] of this.sets) { if (!kit[n]) { console.warn('缺少場景模型', n); continue; } const cap = Math.max(1, Math.min(k.cap, k.tint.length)); k.meshes = kit[n].map(p => { const im = new THREE.InstancedMesh(p.g, p.m, cap); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.frustumCulled = false; im.castShadow = k.cast; im.receiveShadow = true; this.root.add(im); return im; }); } this.last.set(1e9, 0, 0); }
  /** tint 給數字是整體明暗，給顏色則由材質決定染在哪裡（車輛只染車漆）。nx、nz 為牆面法線；給了就只在玩家位於牆外側時顯示 */
  add(name: string, x: number, y: number, z: number, yaw = 0, s: number | [number, number, number] = 1, nx = 0, nz = 0, rx = 0, rz = 0, tint: number | THREE.Color = 1) { const k = this.sets.get(name); if (!k) return; const o = this.o; o.position.set(x, y, z); o.rotation.set(rx, yaw, rz, 'YXZ'); if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(...s); o.updateMatrix(); k.m.push(...o.matrix.elements); k.at.push(x, z, nx, nz); k.tint.push(tint); }
  update(p: THREE.Vector3, f: THREE.Vector3) {
    if (Math.hypot(p.x - this.last.x, p.z - this.last.z) < 3 && f.dot(this.dir) > .966 && this.turn === (this.veil?.turn ?? -1)) return; const V = this.veil; this.turn = V?.turn ?? -1; this.last.copy(p); this.dir.copy(f); const c = new THREE.Color();
    for (const k of this.sets.values()) { if (!k.meshes.length) continue; const pick: [number, number][] = [], r2 = k.radius ** 2, m2 = k.min ** 2, a = k.at; for (let i = 0; i < k.tint.length; i++) { const dx = p.x - a[i * 4], dz = p.z - a[i * 4 + 1], d = dx * dx + dz * dz; if (d < r2 && d >= m2 && (d < 180 || -(dx * f.x + dz * f.z) > Math.sqrt(d) * .30 - 3) && (!(a[i * 4 + 2] || a[i * 4 + 3]) || dx * a[i * 4 + 2] + dz * a[i * 4 + 3] > -3.2) && (!V || k.cast || d < 16 || V.spot(a[i * 4], a[i * 4 + 1], 1.2, k.m[i * 16 + 13] + 2.6))) pick.push([d, i]); }
      const cap = k.meshes[0]?.instanceMatrix.count ?? 0; /* 由近到遠畫，被擋住的像素不必算光照 */ pick.sort((x, y) => x[0] - y[0]); if (pick.length > cap) pick.length = cap; for (const im of k.meshes) { im.userData.near = pick.length ? Math.sqrt(pick[0][0]) : 0; const v = im.instanceMatrix.array as Float32Array; pick.forEach(([, i], n) => { for (let q = 0; q < 16; q++) v[n * 16 + q] = k.m[i * 16 + q]; const t = k.tint[i]; im.setColorAt(n, typeof t === 'number' ? c.setScalar(t) : t); }); im.visible = pick.length > 0; im.count = pick.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
  }
}
