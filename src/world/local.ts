import type { Mat, Panes } from './buildings';
import { Mesher, stamp } from './mesh';
import type { Lamp, Night } from './night';
import type { Stream } from './stream';
type P = [number, number, number];
/** 建模時需要的出口：網格、重複模型、燈與窗 */
export interface Sink { M: (x: number, z: number, m: Mat) => Mesher; near: Pick<Stream, 'add'>; far: Pick<Stream, 'add'>; night: Pick<Night, 'add'>; pane: (x: number, z: number) => Pick<Panes, 'quad'> }
/** 以某棟房舍為原點的出口：先在局部座標建模，done() 時轉到世界座標 */
export function local(Y: Omit<Sink, 'pane'> & Partial<Sink>, x: number, y: number, z: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (p: P): P => [x + p[0] * c + p[2] * s, y + p[1], z - p[0] * s + p[2] * c], G = new Map<Mat, Mesher>();
  const via = (t: Pick<Stream, 'add'>): Pick<Stream, 'add'> => ({ add: (n, X, Yy, Z, a = 0, sc = 1, nx = 0, nz = 0, rx = 0, rz = 0, tint = 1) => { const q = at([X, Yy, Z]); t.add(n, q[0], q[1], q[2], a + yaw, sc, nx * c + nz * s, -nx * s + nz * c, rx, rz, tint); } });
  const out: Sink = { M: (_x, _z, m) => { let g = G.get(m); if (!g) G.set(m, g = new Mesher()); return g; }, near: via(Y.near), far: via(Y.far), night: { add: (l: Lamp) => { const q = at([l.x, l.y, l.z]); return Y.night.add({ ...l, x: q[0], y: q[1], z: q[2] }); } }, pane: () => { const t = Y.pane!(x, z); return { quad: (q, n, ...r) => t.quad(q.map(at), [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c], ...r) }; } };
  return { ...out, at, done: () => { for (const [m, g] of G) stamp(g, Y.M(x, z, m), x, y, z, yaw); } };
}
