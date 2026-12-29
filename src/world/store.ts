import type { Shed } from '../core/wild';
import { type City, rng } from '../core/city';
import { into } from '../core/town';
import type { Trade } from '../core/shops';
import { decal, type Mat } from './buildings';
import type { Mesher } from './mesh';
import type { Sink } from './local';
import { NEON_COLORS, signUv } from './signs';
type P = [number, number, number];
/** 各行業的招牌（圖集格）、雨棚與門面顏色 */
export const TRADE: Record<Trade, { sign: number; awning?: P; trim: P }> = { diner: { sign: 28, trim: [.46, .47, .46] }, grocery: { sign: 9, awning: [.14, .30, .18], trim: [.22, .30, .24] }, hardware: { sign: 2, trim: [.45, .20, .13] }, pharmacy: { sign: 0, awning: [.12, .26, .34], trim: [.56, .56, .50] }, saloon: { sign: 26, trim: [.24, .15, .10] } };
/** 層板高度與商品顏色 */
const SHELF = [.12, .635, 1.14, 1.645], GOODS: P[] = [[.62, .16, .12], [.70, .58, .22], [.18, .32, .46], [.60, .58, .50], [.20, .40, .24], [.46, .34, .22]];
/** 開放店面的正面：招牌、雨棚、碎玻璃與門口燈。s 與 S 為局部座標，o 為原本的世界座標 */
export function storefront(s: Shed, S: Pick<Sink, 'M' | 'night'>, city: City, o: Shed, fine: Sink['M']) {
  const t = TRADE[s.trade!], M = (m: Mat) => S.M(0, 0, m), R = rng(s.seed + 3), T = M('trim'), f = s.front ? -1 : 1, z0 = f * s.d / 2, y = s.y, at = (u: number, k: number, o: number): P => [u * f, y + k, z0 + f * o], door = s.holes[0], neon = t.sign >= 16, sign = (u: number, w: number, k: number) => { const h = w * .27; T.box(u * f, y + k, z0 + f * .1, w + .1, h + .08, .2, 1, [.14, .13, .13]); M('sign').quad(at(u - w / 2, k - h / 2, .206), at(u + w / 2, k - h / 2, .206), at(u + w / 2, k + h / 2, .206), at(u - w / 2, k + h / 2, .206), signUv(t.sign), [neon ? 4.2 : t.sign === 9 ? 1 : .26, 3, 1]); };
  sign(door.at * f, 2.7, 3.08); S.night.add({ x: door.at, y: y + 2.5, z: z0 + f * 1.9, color: neon ? NEON_COLORS[t.sign - 16] : 0xffe2b4, power: 26, range: 12, flick: neon ? 3 : 0 });
  for (const h of s.holes) { if (h.side !== s.front || !h.y0) continue; const u0 = h.at * f - h.w / 2, u1 = u0 + h.w;
    T.box(h.at, y + h.y0 - .1, z0 + f * .05, h.w + .3, .16, .12, 1, t.trim); for (let k = 1; k < 3; k++) T.box(h.at - h.w / 2 + h.w * k / 3, y + (h.y0 + h.y1) / 2, z0 - f * .11, .06, h.y1 - h.y0, .08, 1, t.trim);
    // 窗框上殘留的碎玻璃
    for (let u = u0 + .05; u < u1 - .2;) { const w = .12 + R() * .3, k = .06 + R() * R() * .55, c: P = [.40, .47, .48], up = R() < .7, a = up ? h.y0 : h.y1, b = a + (up ? k : -k), q: [P, P, P] = [at(u, a, -.11), at(u + w, a, -.11), at(u + w * R(), b, -.11)]; T.quad(q[0], q[1], q[2], q[2], 1, c); T.quad(q[1], q[0], q[2], q[2], 1, c); u += w * (.7 + R() * 1.6); }
    if (t.awning) { const n = 8, y1 = h.y1 + .1; for (let j = 0; j < n; j++) { if (R() < .1) continue; const a = u0 - .1 + (h.w + .2) * j / n, b = a + (h.w + .2) / n, d = .05 + R() * .08, c: P = j % 2 ? t.awning : [.60, .56, .48]; M('cloth').quad(at(a, y1 - .55 - d, 1.15), at(b, y1 - .55 - d, 1.15), at(b, y1, .03), at(a, y1, .03), 1, c); M('cloth').quad(at(a, y1 - .78 - d - R() * .08, 1.16), at(b, y1 - .78 - d - R() * .08, 1.16), at(b, y1 - .55 - d, 1.15), at(a, y1 - .55 - d, 1.15), 1, c); } T.tube([at(u0 - .1, y1 - .6, 1.15), at(u1 + .1, y1 - .6, 1.15)], .018, 5, 1, [.3, .3, .3]); for (const u of [u0 - .1, u1 + .1]) T.tube([at(u, y1 - .6, 1.15), at(u, y1 - .5, .02)], .014, 5, 1, [.3, .3, .3]); } }
  // 貨架上剩下的商品
  for (const p of city.props) { if (p.kind !== 'shelfs') continue; const [u, v] = into(o, p.x, p.z); if (Math.abs(u) > s.w / 2 || Math.abs(v) > s.d / 2) continue; const a = p.yaw - s.yaw, c = Math.cos(a), q = Math.sin(a), G = fine(u, v, 'trim'); for (const h of SHELF) for (let x = -.44; x < .4;) { const w = .06 + R() * .12, k = .08 + R() * .16; if (R() < .52) { const z = (R() - .5) * .14, t = .5 + R() * .5, C = GOODS[Math.floor(R() * GOODS.length)]; G.box(u + (x + w / 2) * c + z * q, y + h + k / 2, v - (x + w / 2) * q + z * c, w, k, .08 + R() * .1, 2, [C[0] * t, C[1] * t, C[2] * t], a + (R() - .5) * .5); } x += w + .015; } }
  // 門檻、門邊的紙與塗鴉
  M('concrete').box(door.at, y - .03, z0 + f * .3, door.w + .5, .1, .7, 3, [.7, .68, .64]); for (let k = 0; k < 5; k++) { const u = (door.at + (R() - .5) * 5) * f, c = Math.floor(R() * 3), p = (i: number, j: number) => at(u + i * .2, .30 + j * .2, .016); if (Math.abs(u - door.at * f) < 1.2) continue; decal(M('decal'), 4, [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], [.7, .68, .62], [c % 2 * .5, c > 1 ? 0 : .5, c % 2 * .5 + .5, c > 1 ? .5 : 1]); }
}
