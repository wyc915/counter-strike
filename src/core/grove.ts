/** 林木補植：版面全部定案後才加，用獨立亂數，不影響原本的擺設。大樹有碰撞，樹苗只是畫面 */
import { rng } from './city';
import { base, core, deep, dirt, EDGE_X, EDGE_Z, ground, HALF_X, HALF_Z, HILL, lot, noise, river, tar } from './land';
import { built, crown, foot, houses, reach, spans, wireGap } from './place';
import { AREAS, gap, GRAVES, GREEN, within } from './town';
import { GATES, type Outskirts, STARTS, type Tree } from './wild';
/** 林子裡（北側與西側）或地圖邊緣才補；回傳補植的密度 */
export function fill(x: number, z: number) { const edge = Math.max(Math.abs(x) - (HALF_X - 22), Math.abs(z) - (HALF_Z - 22)), wood = z < -EDGE_Z - 16 && x < 110 || x < -EDGE_X - 16 && z < 60 || Math.hypot(x - HILL.x, z - HILL.z) < 60; return (wood ? .55 : edge > 0 ? .75 : 0) * (.3 + 1.3 * noise(x / 24 + 40, z / 24 + 3)); }
/** 依 5 m 格子查附近的東西 */
class Grid { private c = new Map<number, { x: number; z: number; r: number }[]>(); constructor(l: { x: number; z: number; hx?: number; hz?: number }[] = []) { for (const b of l) this.add(b.x, b.z, Math.hypot(b.hx ?? 0, b.hz ?? 0)); }
  add(x: number, z: number, r: number) { for (let i = Math.floor((x - r) / 5); i <= Math.floor((x + r) / 5); i++) for (let j = Math.floor((z - r) / 5); j <= Math.floor((z + r) / 5); j++) { const k = i * 4096 + j, l = this.c.get(k), v = { x, z, r }; if (l) l.push(v); else this.c.set(k, [v]); } }
  gap(x: number, z: number) { let m = 5; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of this.c.get((Math.floor(x / 5) + i) * 4096 + Math.floor(z / 5) + j) ?? []) m = Math.min(m, Math.hypot(b.x - x, b.z - z) - b.r); return m; } }
const inField = (o: Pick<Outskirts, 'fields'>, x: number, z: number) => o.fields.some(f => x > f[0] - 1 && x < f[1] + 1 && z > f[2] - 1 && z < f[3] + 1);
/** 大樹：彼此與其他障礙至少留 2 m 通道，離道路、物資、出生點與出口都有距離 */
export function thicken(o: Outskirts) {
  const R = rng(5150), solid = new Grid(o.boxes.filter(b => b.kind !== 'wall')), key = new Grid([...o.loot, ...o.arms]), lines = spans(o), H = houses(o), home = [...STARTS, ...GATES];
  for (let z = -HALF_Z + 4; z < HALF_Z - 4; z += 5.3) for (let x = -HALF_X + 4; x < HALF_X - 4; x += 5.3) { const X = x + (R() - .5) * 4, Z = z + (R() - .5) * 4, u = R(), k = R(), v = R(), yaw = R() * 6.28; if (Math.abs(X) > HALF_X - 3 || Math.abs(Z) > HALF_Z - 3 || u > fill(X, Z) || tar(X, Z) < 4.5 || dirt(X, Z) < 2.6 || Math.abs(X - river(Z)) < 12.5 || core(X, Z) > .3 || lot(X, Z) < 3 || inField(o, X, Z) || gap(GRAVES, X, Z) < 3 || AREAS.some(a => gap(a, X, Z) < 3) || Math.hypot(X - HILL.x, Z - HILL.z) < 14 || built(o, X, Z)) continue;
    // 樹齡：四成是還沒長高的小樹，少數是老樹
    const s = v < .4 ? .62 + v * .35 : v < .85 ? .75 + (v - .4) : 1.2 + (v - .85) * 1.6, pine = Z < -EDGE_Z || X < -EDGE_X && Z < -40 || Math.hypot(X - HILL.x, Z - HILL.z) < 70 ? .8 : .4, t: Tree = { x: X, z: Z, kind: k > .95 ? 'snag' : k < pine ? 'pine' : 'oak', s, yaw };
    if (solid.gap(X, Z) < 2.2 + .34 * s || key.gap(X, Z) < 4 || home.some(l => Math.hypot(l.x - X, l.z - Z) < 13) || H.some(h => Math.abs(h.x - X) < 40 && Math.abs(h.z - Z) < 40 && gap(h, X, Z) < Math.max(3, reach(t))) || wireGap(lines, X, Z) < crown(t) || o.drives.some(([ax, az, bx, bz]) => { const f = foot([[ax, az], [bx, bz]], X, Z); return Math.hypot(X - f[0], Z - f[1]) < 4; })) continue;
    o.trees.push(t); o.boxes.push({ x: X, z: Z, hx: .24 * s, hz: .24 * s, yaw: 0, y0: 0, y1: 7 * s, kind: 'tree', base: base(X, Z) }); solid.add(X, Z, .34 * s); }
}
/** 樹苗：長在母樹旁，沒有碰撞 */
export interface Sapling { x: number; z: number; kind: 'fir' | 'leaf' | 'bush'; s: number; yaw: number }
export function saplings(o: Pick<Outskirts, 'trees' | 'boxes' | 'loot' | 'arms' | 'fields' | 'drives' | 'buildings' | 'sheds'>): Sapling[] {
  const R = rng(8086), solid = new Grid(o.boxes.filter(b => b.kind !== 'wall')), key = new Grid([...o.loot, ...o.arms]), list: Sapling[] = [], own = new Grid(), home = [...STARTS, ...GATES];
  for (const t of o.trees) { const n = fill(t.x, t.z) > 0 ? 2 : 1; for (let k = 0; k < n; k++) { const a = R() * 6.28, d = 1.3 + R() * 3.2, u = R(), v = R(), yaw = R() * 6.28, X = t.x + Math.cos(a) * d, Z = t.z + Math.sin(a) * d; if (u > (n > 1 ? .62 : .4) || Math.abs(X) > HALF_X - 2 || Math.abs(Z) > HALF_Z - 2 || tar(X, Z) < 1.6 || dirt(X, Z) < 1.1 || deep(X, Z) || ground(X, Z) < -.3 || core(X, Z) > .3 || lot(X, Z) < 1.5 || within(GREEN, X, Z) || inField(o, X, Z) || gap(GRAVES, X, Z) < .5 || AREAS.some(q => gap(q, X, Z) < 1) || built(o, X, Z) || solid.gap(X, Z) < .7 || key.gap(X, Z) < 2.2 || own.gap(X, Z) < .8 || home.some(l => Math.hypot(l.x - X, l.z - Z) < 6) || o.sheds.some(h => Math.abs(h.x - X) < 30 && Math.abs(h.z - Z) < 30 && gap(h, X, Z) < 1.6)) continue;
      list.push({ x: X, z: Z, kind: t.kind === 'pine' ? v < .72 ? 'fir' : 'bush' : v < .5 ? 'leaf' : v < .85 ? 'bush' : 'fir', s: .65 + R() * .7, yaw }); own.add(X, Z, 0); } } return list; }
