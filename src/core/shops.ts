// 中央商店街開放進入的店面，以及住宅院子的掩體。都在布局完成後才加上，不影響既有擺設
import { type Box, type PropKind, rng } from './city';
import { corners, gap, LOTS, out } from './town';
import { base, core, dirt, ground, tar } from './land';
import { porch } from './rooms';
import { GATES, type Hole, type Outskirts, type Shed, STARTS } from './wild';
export type Trade = 'diner' | 'grocery' | 'hardware' | 'pharmacy' | 'saloon';
/** 開放的店：店面中心座標與行業 */
const OPEN: [number, number, Trade][] = [[57.27, -35, 'diner'], [-4.47, -47.03, 'grocery'], [81.67, 48.02, 'hardware'], [10.66, 62.54, 'pharmacy'], [-10.5, -6.93, 'saloon']];
/** 一樓高度；樓上仍是原來的樓房，進不去 */
const FLOOR1 = 3.38;
/** 從 boxes 與對應的清單一起拿掉 */
const remove = (o: Outskirts, b: Box) => { o.boxes.splice(o.boxes.indexOf(b), 1); const k = o.props.findIndex(p => p.kind === b.kind && p.x === b.x && p.z === b.z); if (k >= 0) o.props.splice(k, 1); };
export function openShops(o: Outskirts, own: Map<Shed, Box[]>, fit: (s: Shed) => void, walls: (s: Shed) => Box[]) {
  const CLUTTER = new Set<Box['kind']>(['bench', 'bin', 'utility', 'drum', 'crate', 'dumpster', 'sofa', 'stove', 'rubble', 'barrier', 'hydrant']);
  for (const [x, z, trade] of OPEN) { const b = o.buildings.find(q => Math.hypot(q.x - x, q.z - z) < .5)!, w = b.w, F = b.front > 0 ? 0 : 2 as const, B = 2 - F, d0 = (b.seed % 2 ? 1 : -1) * w * .06, f = b.front, HARD = o.boxes.filter(q => !CLUTTER.has(q.kind) && q.y0 < 2 && Math.hypot(q.x - b.x, q.z - b.z) < 60 && !(q.x === b.x && q.z === b.z)),
      /** 後門：背面或側面的後段，挑門外最空曠的位置 */ exit = ([[B, -.28], [B, .28], [B, 0], [1, 0], [3, 0]] as [0 | 1 | 2 | 3, number][]).map(([side, k]): [0 | 1 | 2 | 3, number, number] => { const at = side % 2 ? -f * b.d * .34 : k * w, g = side < 2 ? 1 : -1, room = Math.min(...[.8, 1.8, 2.8].map(n => { const [px, pz] = side % 2 ? out(b, g * (w / 2 + n), at) : out(b, at, g * (b.d / 2 + n)); return Math.min(...HARD.map(q => gap({ x: q.x, z: q.z, w: q.hx * 2, d: q.hz * 2, yaw: q.yaw }, px, pz))); })); return [side, at, Math.min(room, 1.2)]; }).reduce((a, q) => q[2] > a[2] + .01 ? q : a), holes: Hole[] = [{ side: F, at: d0, w: 1.7, y0: 0, y1: 2.5 }, { side: exit[0], at: exit[1], w: 1.5, y0: 0, y1: 2.2 }];
    if (exit[0] === B) holes.push({ side: B, at: exit[1] > 0 ? exit[1] - w * .5 : exit[1] + w * .5, w: 1.1, y0: 1.5, y1: 2.2 });
    for (const e of [-1, 1]) { const a = d0 + e * 1.75, c = e * (w / 2 - .55), W = Math.min(4.7, Math.abs(c - a)); holes.push({ side: F, at: a + e * Math.abs(c - a) / 2, w: W, y0: .55, y1: 2.68 }); }
    const s: Shed = { kind: 'shop', x: b.x, z: b.z, w, d: b.d, yaw: b.yaw, h: FLOOR1, rise: 0, ridge: 'x', holes, inner: [], rooms: [], decor: [], seed: b.seed + 13, y: Math.max(ground(b.x, b.z), ...corners(b).map(c => ground(...c))), front: F as 0 | 2, use: 'shop', up: 0, trade }; b.open = trade; fit(s); o.sheds.push(s);
    const box = o.boxes.find(q => q.kind === 'building' && q.x === b.x && q.z === b.z)!; box.y0 = FLOOR1; const list = walls(s); own.set(s, list); o.boxes.push(...list);
    for (const h of holes) { if (h.y0) continue; const g = h.side < 2 ? 1 : -1; for (const n of [.7, 1.6]) { const [px, pz] = h.side % 2 ? out(b, g * (w / 2 + n), h.at) : out(b, h.at, g * (b.d / 2 + n)); for (const q of o.boxes.filter(q => CLUTTER.has(q.kind) && gap({ x: q.x, z: q.z, w: q.hx * 2, d: q.hz * 2, yaw: q.yaw }, px, pz) < 1.15)) remove(o, q); } } }
}
/** 屋內沒有補給的房舍補上：挑離門口最遠、放得下的角落 */
export function supply(o: Outskirts, busy: (x: number, z: number, r: number) => boolean) {
  for (const s of o.sheds) { const want = s.kind === 'shop' ? 3 : [...o.loot, ...o.arms].some(l => gap(s, l.x, l.z) < 0) ? 0 : 1, R = rng(s.seed + 29), got: [number, number][] = [], doors = s.holes.filter(h => !h.y0).map(h => { const g = h.side < 2 ? 1 : -1; return h.side % 2 ? out(s, g * s.w / 2, h.at) : out(s, h.at, g * s.d / 2); });
    for (let n = 0; n < want; n++) { let best: [number, number] | null = null, far = 0; for (let k = 0; k < 60; k++) { const [x, z] = out(s, (R() - .5) * (s.w - 1.6), (R() - .5) * (s.d - 1.6)), v = Math.min(...doors.map(q => Math.hypot(q[0] - x, q[1] - z)), ...got.map(q => Math.hypot(q[0] - x, q[1] - z) * .9)); if (v > far && !busy(x, z, .5)) { far = v; best = [x, z]; } } if (best) { got.push(best); o.loot.push({ x: best[0], z: best[1] }); } } }
}
/** 能擋子彈的東西：半身高以上、夠寬 */
export const shelter = (b: Box) => b.y0 < .5 && b.y1 >= .85 && Math.max(b.hx, b.hz) >= .55 && b.kind !== 'fence' && b.kind !== 'picket' && b.kind !== 'swing' && b.kind !== 'wall';
/** 住宅院子裡可以站人的格點（2 m 一格） */
export function yards(): [number, number][] { const o: [number, number][] = [], H = LOTS.filter(l => l.kind === 'house'); for (let x = -196; x < 197; x += 2) for (let z = -216; z < 217; z += 2) { if (tar(x, z) < 1 || dirt(x, z) < 1 || core(x, z) > .3 || !H.some(l => Math.abs(l.x - x) < 24 && Math.abs(l.z - z) < 24 && gap(l, x, z) < 11) || LOTS.some(l => Math.abs(l.x - x) < 30 && Math.abs(l.z - z) < 30 && gap(l, x, z) < 1.5)) continue; o.push([x, z]); } return o; }
/** 最近掩體的距離 */
export const toShelter = (list: Box[], x: number, z: number) => { let m = 99; for (const b of list) if (Math.abs(b.x - x) < 22 && Math.abs(b.z - z) < 22) m = Math.min(m, gap({ x: b.x, z: b.z, w: b.hx * 2, d: b.hz * 2, yaw: b.yaw }, x, z)); return m; };
export function cover(o: Outskirts, size: Record<PropKind, [number, number, number, number?]>, put: (kind: PropKind, x: number, z: number, yaw?: number) => void) {
  const R = rng(8123), pts = yards(), solid = o.boxes.filter(shelter), H = o.sheds.filter(s => s.kind === 'house'); for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
  /** 門前要留空的線段 */ const paths = H.flatMap(s => s.holes.filter(h => !h.y0).map(h => { const ns = h.side % 2 === 0, g = h.side < 2 ? 1 : -1, n = (ns ? s.d : s.w) / 2, at = (k: number) => ns ? out(s, h.at, g * (n + k)) : out(s, g * (n + k), h.at), len = h.side === s.front ? 9 : 4; return [...at(0), ...at(len)] as [number, number, number, number]; })), lines = [...paths.map(p => [...p, 1.5]), ...o.drives.map(p => [...p, 2])];
  const free = (kind: PropKind, x: number, z: number, yaw: number) => { const [hx, hz] = size[kind]; if (o.boxes.some(b => { if (b.y0 > 2 || Math.abs(b.x - x) > 24 + b.hx || Math.abs(b.z - z) > 24 + b.hz) return false; const n = Math.ceil(hx / .6); for (let i = -n; i <= n; i++) { const [px, pz] = out({ x, z, yaw }, i / n * hx, 0); if (gap({ x: b.x, z: b.z, w: b.hx * 2, d: b.hz * 2, yaw: b.yaw }, px, pz) < hz + 1.15) return true; } return false; })) return false;
    for (const i of [-1, 0, 1]) { const [px, pz] = out({ x, z, yaw }, i * hx, 0); if (tar(px, pz) < 1 + hz || dirt(px, pz) < 1 + hz || Math.abs(base(px, pz) - base(x, z)) > .3 || LOTS.some(l => gap(l, px, pz) < hz + 1.2) || H.some(s => { const p = porch(s); return p && gap(s, px, pz) < p.d + .6 + hz; }) || lines.some(([ax, az, bx, bz, r]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t) < r + hz; }) || [...o.loot, ...o.arms].some(l => Math.hypot(l.x - px, l.z - pz) < 1.3 + hz)) return false; } return true; };
  for (const [x, z] of pts) { if (toShelter(solid, x, z) < 6.5 || [...STARTS, ...GATES].some(s => Math.hypot(s.x - x, s.z - z) < 9)) continue; const near = H.reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b), u = R(), kind: PropKind = u < .30 ? 'hedge' : u < .50 ? 'firewood' : u < .70 ? 'stonewall' : u < .80 ? 'camper' : u < .88 ? 'car' : u < .94 ? 'lumber' : 'boat', turn = near.yaw + (R() < .5 ? 0 : Math.PI / 2) + (R() - .5) * .12;
    for (const k of [kind, 'hedge', 'firewood'] as PropKind[]) { const yaw = [turn, turn + Math.PI / 2].find(a => free(k, x, z, a)); if (yaw === undefined) continue; put(k, x, z, yaw); solid.push(o.boxes[o.boxes.length - 1]); break; } }
}
