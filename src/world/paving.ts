import { core, EDGE_X, EDGE_Z, HALF_X, HALF_Z, KERB, relief, tar } from '../core/land';
import { GREEN, LOTS, out, type Street, STREETS, type V2, walk, within } from '../core/town';
import type { Mat } from './buildings';
import type { Mesher } from './mesh';
type P = [number, number, number]; type Put = (x: number, z: number, m: Mat) => Mesher;
/** 路緣石與人行道的寬度 */
const STONE = .2, WIDE = 3, MIN = .15;
/** 多邊形頂點：位置、離路面的距離、鎮中心程度 */
interface Vert { x: number; z: number; t: number; k: number }
const cut = (p: Vert[], f: (v: Vert) => number): Vert[] => { const o: Vert[] = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], u = f(a), v = f(b); if (u >= 0) o.push(a); if (u >= 0 !== v >= 0) { const s = u / (u - v), l = (m: number, n: number) => m + (n - m) * s; o.push({ x: l(a.x, b.x), z: l(a.z, b.z), t: l(a.t, b.t), k: l(a.k, b.k) }); } }); return o; };
/** 鎮中心的人行道：沿著路面邊界切出路緣石與鋪面，往住宅區漸漸降到地面 */
export function sidewalks(M: Put) {
  const G: P = [1, 1, 1], y = (v: Vert): P => [v.x, KERB * v.k + .006, v.z], uv = (p: Vert[], s: number) => p.map(v => [v.x / s, v.z / s] as [number, number]);
  for (let z = -EDGE_Z; z < EDGE_Z; z++) for (let x = -EDGE_X - 14; x < EDGE_X + 14; x++) { const m = tar(x + .5, z + .5); if (m < -1 || m > WIDE + 1 || core(x + .5, z + .5) < .02) continue; const at = (a: number, b: number): Vert => ({ x: a, z: b, t: tar(a, b), k: core(a, b) }), q = [at(x, z), at(x, z + 1), at(x + 1, z + 1), at(x + 1, z)];
    for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) { const town = cut(tri, v => v.k - MIN); if (town.length < 3) continue; const fan = (p: Vert[], mat: Mat, s: number) => { for (let i = 1; i < p.length - 1; i += 2) { const f = [p[0], p[i], p[i + 1], p[i + 2] ?? p[i + 1]], u = uv(f, s); M(x, z, mat).quad(y(f[0]), y(f[1]), y(f[2]), y(f[3]), u, G); } }, up = cut(town, v => v.t); if (up.length < 3) continue;
      fan(cut(up, v => STONE - v.t), 'concrete', 3); fan(cut(cut(up, v => v.t - STONE), v => WIDE - v.t), 'paving', 3);
      const e = up.filter(v => Math.abs(v.t) < 1e-6); if (e.length === 2) { let [a, b] = e; const c = up.find(v => v.t > 1e-6)!; if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) > 0) [a, b] = [b, a]; const lo = (v: Vert): P => [v.x, -.02, v.z]; M(x, z, 'concrete').quad(lo(a), lo(b), y(b), y(a), 3, [.9, .9, .88]); } } }
  // 鎮公所前的步道
  const h = LOTS.find(l => l.kind === 'hall')!; for (const [u0, u1, v0, v1] of [[-1.6, 1.6, h.d / 2 + 2.4, h.d / 2 + 13], [-h.w / 2 - 12, -1.6, h.d / 2 + 5, h.d / 2 + 7.4]]) for (let u = u0; u < u1 - .1; u += 1.6) for (let v = v0; v < v1 - .1; v += 1.2) { const c = [[u, v + 1.2], [u + 1.6, v + 1.2], [u + 1.6, v], [u, v]].map(([a, b]) => out(h, a, b)); if (c.every(([x, z]) => within(GREEN, x, z) && tar(x, z) > WIDE - .3)) M(c[0][0], c[0][1], 'paving').quad(...c.map(([x, z]) => [x, KERB + .012, z] as P) as [P, P, P, P], 3, G); }
}
/** 路面標線：雙黃中線、鎮外的白色邊線、鎮中心路口的斑馬線與停止線。路口留空 */
export function markings(M: Put) {
  const line = STREETS.map(s => walk(s.pts, 1, 0)), near = (s: Street, x: number, z: number) => { let m = 1e9; STREETS.forEach((q, i) => { if (q === s) return; for (const p of line[i]) m = Math.min(m, Math.hypot(p.x - x, p.z - z) - q.w); }); return m; }, Y: P = [.42, .29, .07], W: P = [.40, .39, .35];
  STREETS.forEach((s, i) => { if (s.w < 3) return; const p = line[i], J = p.map(g => near(s, g.x, g.z)), at = (k: number, o: number): V2 => [p[k].x - p[k].uz * o, p[k].z + p[k].ux * o], put = (a: V2, b: V2, c: V2, d: V2, t: P) => { const f = (v: V2): P => [v[0], relief(v[0], v[1]) + .014, v[1]]; if ([a, b, c, d].some(v => Math.abs(v[0]) > HALF_X || Math.abs(v[1]) > HALF_Z)) return; M(a[0], a[1], 'paint').quad(f(a), f(b), f(c), f(d), 1, t); }, strip = (k: number, o: number, w: number, t: P) => put(at(k, o - w / 2), at(k, o + w / 2), at(k + 1, o + w / 2), at(k + 1, o - w / 2), t);
    // 中線只畫在連續 14 m 以上的路段，每段重新起算虛線，短街就不會剩下零星幾截
    const mid = new Int16Array(p.length).fill(-1); for (let k = 0, from = 0; k < p.length; k++) { const ok = k < p.length - 1 && s.w >= 4 && Math.min(J[k], J[k + 1]) > (core(p[k].x, p[k].z) > .6 ? 4 : .8); if (ok) continue; if (k - from >= 14) for (let i = from; i < k; i++) mid[i] = i - from; from = k + 1; }
    for (let k = 0; k < p.length - 1; k++) { const town = core(p[k].x, p[k].z), clear = Math.min(J[k], J[k + 1]); if (mid[k] >= 0) { if (s.w >= 5) for (const o of [-.13, .13]) strip(k, o, .1, Y); else if (mid[k] % 9 < 3) strip(k, 0, .11, Y); } if (s.w >= 4.5 && town < .3 && clear > .4) for (const e of [-1, 1]) strip(k, e * (s.w - .45), .1, W);
      // 斑馬線：距橫向道路路緣 1–3.4 m
      if (town > .6 && s.w >= 3.5 && k && k < p.length - 2 && (J[k - 1] - 1) * (J[k] - 1) <= 0 && J[k - 1] !== J[k]) { const dir = J[k] > J[k - 1] ? 1 : -1, g = p[k], pt = (a: number, o: number): V2 => [g.x + g.ux * a * dir - g.uz * o, g.z + g.uz * a * dir + g.ux * o], bar = (a0: number, a1: number, o0: number, o1: number) => { const q = [pt(a0, o0), pt(a0, o1), pt(a1, o1), pt(a1, o0)] as [V2, V2, V2, V2]; if (q.some(v => tar(v[0], v[1]) > -.12)) return; if (dir > 0) put(...q, W); else put(q[1], q[0], q[3], q[2], W); }; for (let o = -s.w + .5; o < s.w - .5; o += 1.05) bar(0, 2.4, o, o + .5); bar(3.6, 3.95, dir > 0 ? .3 : -s.w + .4, dir > 0 ? s.w - .4 : -.3); } } });
}
