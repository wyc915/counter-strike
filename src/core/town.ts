import { type City, rng } from './city';
import { deep, river, WAYS } from './land';
/** 小鎮新布局草案：彎路、廣場與沿街朝路的房舍 */
export type V2 = [number, number]; export interface Street { pts: V2[]; w: number; dirt: boolean; name?: string }
export interface Lot { x: number; z: number; w: number; d: number; yaw: number; kind: 'shop' | 'house' | 'shed' | 'civic'; mark?: string }
const smooth = (p: V2[]): V2[] => { const o: V2[] = [], g = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 8; k++) { const t = k / 8, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)], f = (j: 0 | 1) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); o.push([f(0), f(1)]); } o.push(p[p.length - 1]); return o; };
const S = (name: string, w: number, ...pts: V2[]): Street => ({ name, w, dirt: false, pts: smooth(pts) });
export const STREETS: Street[] = [
  S('main', 5, [-34, 224], [-30, 174], [-15, 122], [-9, 72], [-1, 22], [9, -30], [6, -76], [-8, -122], [-24, -166], [-30, -224]),
  S('river', 5, [-204, -34], [-154, -30], [-110, -25], [-62, -35], [9, -30], [58, -21], [108, -35], [150, -41], [204, -36]),
  S('church', 5, [-204, 34], [-142, 30], [-100, 37], [-52, 54], [-6, 49], [50, 39], [104, 28], [150, 37], [204, 31]),
  S('oak', 4, [6, -76], [46, -84], [76, -62], [87, -26], [80, 8], [66, 38], [68, 84], [44, 122], [-15, 122]),
  S('mill', 3.5, [-66, -92], [-70, -60], [-62, -35], [-74, 4], [-60, 32], [-52, 54], [-62, 92], [-84, 128]),
  S('rail', 4, [150, -41], [146, -2], [150, 37], [144, 88], [150, 146], [130, 178], [72, 186], [14, 180], [-30, 174]),
  S('maple', 3.5, [44, 122], [60, 152], [72, 186], [76, 224]),
  S('north', 4.5, [46, -84], [60, -128], [44, -176], [36, -224]),
  S('elm', 3, [-74, 4], [-36, 11], [-1, 22]), S('mill2', 3, [-66, -92], [-34, -84], [6, -76]), S('ridge', 3.5, [108, -35], [104, -76], [122, -100], [150, -99]), S('birch', 3, [-62, 92], [-36, 97], [-10, 84]), S('cedar', 3, [68, 84], [104, 92], [144, 88]), S('court', 3, [-30, 174], [-62, 180], [-82, 170]) ];
const [PINE] = [WAYS.filter(w => w.dirt)]; export const TRACKS: Street[] = [...PINE.map(w => ({ pts: w.pts.map(p => [p[0], p[1]] as V2), w: w.w, dirt: true })), { pts: smooth([[-84, 128], [-104, 140], [-108, 158]]), w: 1.8, dirt: true }];
export const RAIL: V2[] = smooth([[204, -104], [184, -66], [175, -12], [172, 48], [170, 108]]); /** 鎮中心廣場 */ export const GREEN: V2[] = [[24, -13], [62, -8], [60, 22], [20, 26]]; export const GRAVES = { x: -36, z: 112, w: 26, d: 17, yaw: -.25 };
export const LOTS: Lot[] = [];
const near = (p: V2[], x: number, z: number) => { let m = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
export const corners = (l: { x: number; z: number; w: number; d: number; yaw: number }, pad = 0): V2[] => { const c = Math.cos(l.yaw), s = Math.sin(l.yaw), a = l.w / 2 + pad, b = l.d / 2 + pad; return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [l.x + u * c + v * s, l.z - u * s + v * c]); };
const hit = (a: V2[], b: V2[]) => { for (const P of [a, b]) for (let i = 0; i < 4; i++) { const n = [P[(i + 1) % 4][1] - P[i][1], P[i][0] - P[(i + 1) % 4][0]], r = (Q: V2[]) => { const v = Q.map(q => q[0] * n[0] + q[1] * n[1]); return [Math.min(...v), Math.max(...v)]; }, [p, q] = [r(a), r(b)]; if (p[1] < q[0] || q[1] < p[0]) return false; } return true; };
export const clear = (x: number, z: number, pad: number) => ![...STREETS, ...TRACKS].some(s => near(s.pts, x, z) < s.w + pad) && near(RAIL, x, z) > 2.5 + pad;
export function plan(city: City) {
  if (LOTS.length) return; const R = rng(1887), fix = (mark: string, kind: Lot['kind'], x: number, z: number, w: number, d: number, yaw = 0) => LOTS.push({ x, z, w, d, yaw, kind, mark });
  fix('hall', 'civic', 45, 6, 17, 12, -.08); fix('chapel', 'civic', -31, 73, 10, 19, -.18); fix('school', 'civic', 100, 118, 46, 15, -.16); fix('sheriff', 'civic', 20, -44, 15, 11, -.1); fix('gas', 'civic', -16, -104, 15, 9, 1.25); fix('motel', 'civic', 82, -112, 34, 9, 1.2);
  fix('', 'shed', 118, -4, 26, 38, .1); fix('', 'shed', 184, 2, 13, 34, -.06); fix('', 'shed', 122, 60, 28, 34, -.13); fix('', 'shed', 166, -78, 22, 18, -.3); fix('', 'shed', 188, 66, 16, 40, .03);
  for (const s of city.sheds) if (s.x < -96 || s.z < -120) LOTS.push({ x: s.x, z: s.z, w: s.w, d: s.d, yaw: s.x < -96 ? (R() - .5) * .3 : 0, kind: 'shed' });
  const G = corners({ x: 41, z: 7, w: 41, d: 36, yaw: 0 }), bad = (l: Lot) => { const c = corners(l, .4), pts = [...c, ...c.map((p, i) => [(p[0] + c[(i + 1) % 4][0]) / 2, (p[1] + c[(i + 1) % 4][1]) / 2] as V2), [l.x, l.z] as V2]; return pts.some(([x, z]) => Math.abs(x) > 194 || Math.abs(z) > 212 || !clear(x, z, 1.2) || Math.abs(x - river(z)) < 15 || deep(x, z) || Math.hypot(x - 152, z + 168) < 46 || x > 154 && z > 112 || Math.hypot(x - 96, z + 63) < 7 || x > 152 && x < 176 && z > -34 && z < 16 || city.fields.some(f => x > f[0] - 2 && x < f[1] + 2 && z > f[2] - 2 && z < f[3] + 2)) || hit(c, G) || hit(c, corners(GRAVES, 1)) || LOTS.some(q => hit(corners(q, .2), c)); };
  for (const s of STREETS) for (const side of [-1, 1]) { let run = 4 + R() * 5, at = 0; for (let i = 1; i < s.pts.length; i++) { const [ax, az] = s.pts[i - 1], [bx, bz] = s.pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; while (run < at + l) { const t = run - at, X = ax + ux * t, Z = az + uz * t, core = Math.hypot(X - 14, (Z - 2) * .8), town = core < 74, w = town ? 8 + R() * 9 : 9 + R() * 4, d = town ? 10 + R() * 9 : 8 + R() * 3.5, back = town ? 3.2 + (R() < .2 ? R() * 4 : R() * .8) : 6 + R() * 8, o = (s.w + back + d / 2) * side;
        if (core > 74 && (Math.abs(Z) > 206 || Z < -128) || !town && R() < .22) { run += 9; continue; } const q: Lot = { x: X + ux * w / 2 - uz * o, z: Z + uz * w / 2 + ux * o, w, d, yaw: Math.atan2(-uz, ux) + (R() - .5) * (town ? .05 : .34), kind: town ? 'shop' : 'house' }; if (bad(q)) { run += 2.5; continue; } LOTS.push(q); run += w + (town ? (R() < .25 ? 3 + R() * 6 : .8) : 5 + R() * 13); } at += l; } }
}
