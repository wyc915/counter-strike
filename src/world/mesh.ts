import * as THREE from 'three';
type P = [number, number, number];
/** 依材質累積四邊形；uv 以公尺計，材質負責換算重複次數 */
export class Mesher {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = []; /** 再遠也要畫的索引範圍 */ keep: [number, number][] = [];
  get count() { return this.p.length / 3; }
  quad(a: P, b: P, c: P, d: P, uv: [number, number][] | number = 1, tint: P | P[] = [1, 1, 1]) {
    const k = this.count, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; for (let q = 0; q < 3; q++) n[q] /= l;
    [a, b, c, d].forEach((v, j) => { this.p.push(...v); this.n.push(n[0], n[1], n[2]); if (typeof uv === 'number') { const ax = Math.abs(n[1]) > .7; this.u.push(...(ax ? [v[0] / uv, v[2] / uv] : Math.abs(n[0]) > Math.abs(n[2]) ? [v[2] / uv, v[1] / uv] : [v[0] / uv, v[1] / uv])); } else this.u.push(...uv[j]); const t = Array.isArray(tint[0]) ? (tint as P[])[j] : tint as P; this.c.push(...t); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** 旋轉方塊；bottom=false 省略底面 */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, uv = 1, tint: P = [1, 1, 1], yaw = 0, tilt = 0, bottom = true) {
    const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), k0 = this.count, w = (a: number, b: number, d: number): P => { let X = a * sx / 2, Y = b * sy / 2; const Zq = d * sz / 2; [X, Y] = [X * ct - Y * st, X * st + Y * ct]; return [x + X * c + Zq * s, y + Y, z - X * s + Zq * c]; }, U = (a: number, b: number): [number, number][] => { const o = (x * 1.7 + z * 2.3 + y) % 5; return [[o, o], [o + a / uv, o], [o + a / uv, o + b / uv], [o, o + b / uv]]; };
    this.quad(w(-1, -1, 1), w(1, -1, 1), w(1, 1, 1), w(-1, 1, 1), U(sx, sy), tint); this.quad(w(1, -1, -1), w(-1, -1, -1), w(-1, 1, -1), w(1, 1, -1), U(sx, sy), tint); this.quad(w(1, -1, 1), w(1, -1, -1), w(1, 1, -1), w(1, 1, 1), U(sz, sy), tint); this.quad(w(-1, -1, -1), w(-1, -1, 1), w(-1, 1, 1), w(-1, 1, -1), U(sz, sy), tint); this.quad(w(-1, 1, 1), w(1, 1, 1), w(1, 1, -1), w(-1, 1, -1), U(sx, sz), tint); if (bottom) this.quad(w(-1, -1, -1), w(1, -1, -1), w(1, -1, 1), w(-1, -1, 1), U(sx, sz), tint); void k0;
  }
  /** 沿路徑的圓管 */
  tube(pts: P[], r: number | number[], seg = 6, uv = 1, tint: P = [1, 1, 1]) {
    const N = pts.length, base = this.count; for (let j = 0; j < N; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(N - 1, j + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s), R = typeof r === 'number' ? r : r[j];
      for (let k = 0; k <= seg; k++) { const an = k / seg * Math.PI * 2, c = Math.cos(an), q = Math.sin(an), n = [s.x * c + t.x * q, s.y * c + t.y * q, s.z * c + t.z * q]; this.p.push(pts[j][0] + n[0] * R, pts[j][1] + n[1] * R, pts[j][2] + n[2] * R); this.n.push(...n); this.u.push(k / seg * R * 6.28 / uv, j * .5 / uv); this.c.push(...tint); if (j < N - 1 && k < seg) { const o = base + j * (seg + 1) + k; this.i.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); } } }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/** 把模型依位置與方向併入另一個網格；rx、rz 為順坡傾斜（旋轉順序 YXZ） */
export function stamp(a: Mesher, b: Mesher, x: number, y: number, z: number, yaw = 0, t = 1, s = 1, rx = 0, rz = 0) { if (rx || rz) { const q = new Mesher(), A = Math.cos(rz), B = Math.sin(rz), C = Math.cos(rx), D = Math.sin(rx), turn = (v: number[], o: number[]) => { for (let i = 0; i < v.length; i += 3) { const X = v[i] * A - v[i + 1] * B, Y = v[i] * B + v[i + 1] * A; o.push(X, Y * C - v[i + 2] * D, Y * D + v[i + 2] * C); } }; turn(a.p, q.p); turn(a.n, q.n); q.u = a.u; q.c = a.c; q.i = a.i; a = q; } const c = Math.cos(yaw), n = Math.sin(yaw), k = b.count; for (let i = 0; i < a.p.length; i += 3) { const X = a.p[i] * s, Z = a.p[i + 2] * s, u = a.n[i], w = a.n[i + 2]; b.p.push(x + X * c + Z * n, y + a.p[i + 1] * s, z - X * n + Z * c); b.n.push(u * c + w * n, a.n[i + 1], -u * n + w * c); b.c.push(a.c[i] * t, a.c[i + 1] * t, a.c[i + 2] * t); } for (const u of a.u) b.u.push(u); for (const i of a.i) b.i.push(k + i); }
/** 平滑法線，但保留大於 deg 的折角 */
export function crease(g: THREE.BufferGeometry, deg = 40) {
  const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = p.count, F: THREE.Vector3[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), map = new Map<string, number[]>(), N = new Float32Array(n * 3), lim = Math.cos(deg * Math.PI / 180);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); F.push(b.clone().cross(c)); for (let k = 0; k < 3; k++) { const K = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)].map(v => Math.round(v * 2000)).join(); const l = map.get(K); if (l) l.push(i / 3); else map.set(K, [i / 3]); } }
  for (let i = 0; i < n; i++) { const f = F[Math.floor(i / 3)], fl = f.length() || 1, l = map.get([p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join())!; a.set(0, 0, 0); for (const j of l) if (F[j].dot(f) >= lim * F[j].length() * fl) a.add(F[j]); a.normalize(); N.set([a.x, a.y, a.z], i * 3); }
  q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return q;
}
