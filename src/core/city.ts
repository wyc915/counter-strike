/** 廢棄小鎮的場景資料：建物、障礙、出生點與逃生點。純資料，畫面與判定共用同一份。單位 m，y 向上。 */
export interface Box { x: number; z: number; hx: number; hz: number; yaw: number; y0: number; y1: number; kind: PropKind | 'building' | 'shed' | 'roof' | 'wall' | 'rail' | 'dock'; /** 所在地形高度；y0、y1 由此起算 */ base?: number }
export type PropKind = 'car' | 'van' | 'bus' | 'barrier' | 'container' | 'dumpster' | 'rubble' | 'lamp' | 'tree' | 'kiosk' | 'sandbag' | 'fence' | 'crate' | 'pump' | 'canopy' | 'planter' | 'drum' | 'bin' | 'utility' | 'hydrant' | 'sofa' | 'stove' | 'rack' | 'shelfs' | 'milcrate' | 'tank' | 'boxcar' | 'tower' | 'tent' | 'camp' | 'generator' | 'swing' | 'picnic' | 'picket' | 'silo' | 'hay' | 'tractor' | 'boat' | 'logpile' | 'firepit' | 'log' | 'stump' | 'rock' | 'mast' | 'post' | 'pole' | 'watertower' | 'grave' | 'bench' | 'mailbox' | 'pew' | 'bed' | 'counter' | 'schoolbus' | 'pylon' | 'table' | 'wardrobe' | 'dresser' | 'tv' | 'fridge' | 'cabinet' | 'armchair' | 'nightstand' | 'bookcase' | 'coffee' | 'burner' | 'conveyor' | 'lumber' | 'sawdust' | 'sawbench' | 'burnbarrel' | 'hesco' | 'flag' | 'dish' | 'fueltank' | 'radio' | 'windpump' | 'trough' | 'wagon' | 'scarecrow' | 'slide' | 'climber' | 'seesaw' | 'bleacher' | 'hedge' | 'firewood' | 'stonewall' | 'camper' | 'range' | 'hutch' | 'rocker' | 'desk' | 'sink' | 'bath' | 'toilet' | 'clock' | 'cooler' | 'chairlift' | 'toolcart' | 'drill' | 'barrel' | 'patio' | 'bike' | 'settle' | 'flowerbox' | 'avcart' | 'bust' | 'horsehead' | Fixture;
/** 進不去的樓房：位置與方向同 town.ts 的矩形 */
export interface Building extends Rect { floors: number; style: number; seed: number; ruin: number; /** 沒有店面 */ plain: boolean; /** 店面朝 +v（1）或 -v（-1） */ front: 1 | -1; use: 'shop' | 'hall' | 'school'; /** 一樓開放進入（牆面改由 Shed 畫） */ open?: Trade }
export interface Prop { kind: PropKind; x: number; z: number; yaw: number; seed: number; /** 疊放高度 */ y?: number }
export interface Spot { x: number; z: number; yaw: number; name: string }
export interface City { buildings: Building[]; props: Prop[]; boxes: Box[]; spawns: Spot[]; exits: Spot[]; loot: { x: number; z: number }[]; sheds: Outskirts['sheds']; trees: Outskirts['trees']; arms: Outskirts['arms']; fields: Outskirts['fields']; wires: Outskirts['wires']; bits: Outskirts['bits']; drives: Outskirts['drives'] }

import { carOf, CARS } from './cars';
import { type Fixture, fixtureSizes } from './fixtures';
import { settleIn, STYLES } from './furniture';
import { base, depth, HALF_X, HALF_Z } from './land';
import { gap, type Rect } from './town';
import type { Trade } from './shops';
import { GATES, type Outskirts, settle, STARTS } from './wild';
export { base, depth, drag, ground, HALF_X, HALF_Z, KERB, ROAD, stand, WALK } from './land';
export function rng(seed: number) { let a = seed | 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 各障礙的半長、半寬與高度（沿 yaw=0 時 x 為長邊） */
export const SIZE: Record<PropKind, [number, number, number, number?]> = { ...fixtureSizes(),
  car: [2.25, .9, 1.42], van: [2.6, 1.0, 2.15], bus: [5.8, 1.25, 3.05], barrier: [1.5, .3, .82], container: [3.05, 1.22, 2.6], dumpster: [.95, .62, 1.3], rubble: [2.1, 1.7, 1.1], lamp: [.12, .12, 7], tree: [.22, .22, 6],
  kiosk: [1.5, 1.1, 2.6], sandbag: [1.3, .35, .95], fence: [2, .05, 2.2], crate: [.6, .6, 1.1], pump: [.45, .3, 1.7], canopy: [0, 0, 0], planter: [1.1, 1.1, .6],
  drum: [.32, .32, .9], bin: [.36, .28, .9], utility: [.46, .22, 1.12], hydrant: [.15, .15, .8], sofa: [.9, .435, .88], stove: [.3, .3, .86],
  rack: [2.0, .5, 2.6], shelfs: [.6, .28, 2.1], milcrate: [.62, .27, .47], tank: [4.6, 4.6, 7.5], boxcar: [6.4, 1.45, 3.9], tower: [1.5, 1.5, 6.4], tent: [4.2, 2.6, 2.7], camp: [1.25, 1.0, 1.25], generator: [.5, .36, .7], swing: [2.2, .7, 2.3], picnic: [1.1, .95, .76], picket: [1.5, .06, 1.05], silo: [2.3, 2.3, 9.5], hay: [.85, .75, 1.5], tractor: [1.7, .95, 2.3], boat: [2.3, .85, .8], logpile: [3.1, 1.2, 1.7], firepit: [.7, .7, .35], log: [1.9, .22, .42], stump: [.42, .42, .5], rock: [.95, .8, 1.05], mast: [1.7, 1.7, 30], post: [.13, .13, 4.6],
  pole: [.17, .17, 9], watertower: [2.7, 2.7, 17], grave: [.42, .1, .95], bench: [.85, .3, .8], mailbox: [.13, .24, 1.2], pew: [1.7, .3, .95], bed: [1.02, .72, .6], counter: [1.5, .35, 1.02], schoolbus: [5.8, 1.25, 3.05], pylon: [.22, .22, 7],
  table: [.81, .46, .76], wardrobe: [.6, .31, 2], dresser: [.6, .28, 1], tv: [.6, .26, 1.35], fridge: [.36, .34, 1.72], cabinet: [.6, .31, .92], armchair: [.43, .42, 1], nightstand: [.24, .23, .6], bookcase: [.51, .18, 2], coffee: [.58, .31, .46],
  range: [.28, .32, 1.5], hutch: [.59, .3, 2.1], rocker: [.35, .41, .98], desk: [.8, .39, .77], sink: [.26, .25, 1], bath: [.84, .395, .64], toilet: [.23, .33, .82], clock: [.29, .2, 2.05], cooler: [.41, .44, 2.03], chairlift: [.35, .48, .95], toolcart: [.55, .32, .9], drill: [.2, .31, 1], barrel: [.33, .33, .86], patio: [.4, .9, .86], bike: [.86, .21, .95], settle: [.58, .23, .86], flowerbox: [.62, .23, .45], avcart: [.55, .32, .87], bust: [.36, .26, 1.34], horsehead: [.36, .26, 1.25],
  burner: [2.5, 2.5, 8.5], conveyor: [4.2, .45, 1.6], lumber: [1.9, .75, 1.35], sawdust: [1.7, 1.5, .9], sawbench: [1.5, .6, 1], burnbarrel: [.32, .32, .9], hesco: [1.65, .55, 1.35], flag: [.12, .12, 9], dish: [.8, .8, 2.6], fueltank: [1.8, .75, 1.9], radio: [.95, .42, 1.1], windpump: [1.2, 1.2, 11], trough: [1.2, .36, .6], wagon: [2.1, .95, 1.35], scarecrow: [.12, .12, 1.9], slide: [1.9, .45, 2.2], climber: [1.6, .7, 2.1], seesaw: [1.7, .2, .75], bleacher: [2.4, .9, 1.25], hedge: [1.7, .42, 1.3], firewood: [1.25, .36, 1.2], stonewall: [1.8, .24, .95], camper: [2.6, 1.05, 2.5],
};
/** 牆、屋頂、樹這類不能為了讓路而移走的東西 */
const FIXED = new Set<Box['kind']>(['building', 'shed', 'roof', 'wall', 'rail', 'tree', 'dock']);
export function makeCity(seed = 7): City {
  const W = settle(rng(seed * 97 + 11), SIZE), { props, boxes } = W, heart = W.sheds.map(s => ({ x: s.x, z: s.z }));
  /** 房舍內部的格子中心 */ const rooms = W.sheds.flatMap(s => { const o: { x: number; z: number }[] = [], r = Math.ceil(Math.hypot(s.w, s.d) / 2); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const x = Math.floor(s.x) + i + .5, z = Math.floor(s.z) + j + .5; if (gap(s, x, z) < 0) o.push({ x, z }); } return o; });
  // 車輛的碰撞範圍依車款而定
  { const own = new Map<string, readonly number[]>(props.flatMap(p => { const c = carOf(p.kind, p.seed); return c ? [[`${p.kind},${p.x},${p.z}`, CARS[c]] as [string, readonly number[]]] : []; })); for (const b of boxes) { const c = own.get(`${b.kind},${b.x},${b.z}`); if (c) { b.hx = c[0]; b.hz = c[1]; b.y1 = b.y0 + c[2]; } } }
  // 家具：依款式縮到實際大小，並往牆邊靠
  { const own = new Map<string, Box>(); for (const b of boxes) if (b.kind in STYLES) own.set(`${b.kind},${b.x},${b.z}`, b); for (const p of props) { const b = own.get(`${p.kind},${p.x},${p.z}`), t = b && settleIn(p, SIZE[p.kind]); if (!b || !t) continue; [b.hx, b.hz] = t.size; b.y1 = b.y0 + t.size[2]; b.x = p.x = t.x; b.z = p.z = t.z; } }
  // 雜物若圍死補給、逃生點或房舍，就由近到遠移走
  let real = W.loot; for (let n = 0; n < 24; n++) { const nav = new Nav(new Solids(boxes)), f = nav.field(STARTS[0].x, STARTS[0].z), bad = [...STARTS, ...GATES, ...W.loot, ...W.arms, ...heart].filter(q => { const c = nav.snap(q.x, q.z); return c < 0 || f[c] === 65535; }); if (n < 6) bad.push(...rooms.filter(q => { const c = nav.cell(q.x, q.z); return nav.open[c] && f[c] === 65535; })); if (!bad.length) break; if (n === 23) { real = W.loot.filter(l => !bad.includes(l)); break; }
    for (const q of bad) { let k = -1; const far = (b: Box) => Math.hypot(b.x - q.x, b.z - q.z); for (let i = 0; i < boxes.length; i++) if (!FIXED.has(boxes[i].kind) && far(boxes[i]) < 9 && (k < 0 || far(boxes[i]) < far(boxes[k]))) k = i; if (k < 0) continue; const g = boxes[k], j = props.findIndex(o => o.x === g.x && o.z === g.z && o.kind === g.kind); boxes.splice(k, 1); if (j >= 0) props.splice(j, 1); } }
  return { ...W, spawns: STARTS, exits: GATES, loot: real };
}

/** 遊戲使用的地圖；ready 為打包時先算好的同一份地圖，沒有就當場產生 */ let made: City | undefined; export const theCity = (ready?: City) => made ??= ready ?? makeCity();

/** 碰撞查詢：以 8 m 桶分區的旋轉方塊 */
export class Solids {
  private cells = new Map<number, Box[]>(); private seen = new Set<Box>();
  constructor(readonly boxes: Box[]) { for (const b of boxes) { const r = Math.hypot(b.hx, b.hz); for (let i = Math.floor((b.x - r) / 8); i <= Math.floor((b.x + r) / 8); i++) for (let j = Math.floor((b.z - r) / 8); j <= Math.floor((b.z + r) / 8); j++) { const k = i * 4096 + j, c = this.cells.get(k); if (c) c.push(b); else this.cells.set(k, [b]); } } }
  near(x: number, z: number) { return this.cells.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? []; }
  /** 把圓柱推出障礙；回傳是否碰到。feet 之上 step 內的矮物不算阻擋。 */
  push(p: { x: number; z: number }, r: number, feet = 0, head = 1.8, step = .35) {
    let hit = false, gx = 1e9, gz = 0, g = 0; const rise = (b: Box) => { if (b.base === undefined) return 0; if (gx !== p.x || gz !== p.z) { gx = p.x; gz = p.z; g = base(gx, gz); } return b.base - g; }; // 障礙底部比腳下地形高多少
    for (let n = 0; n < 2; n++) for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) for (const b of this.near(p.x + i * r, p.z + j * r)) {
      const u = rise(b); if (b.y1 + u <= feet + step || b.y0 + u >= feet + head) continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = p.x - b.x, dz = p.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c, qx = Math.max(-b.hx, Math.min(b.hx, lx)), qz = Math.max(-b.hz, Math.min(b.hz, lz)); let ox = lx - qx, oz = lz - qz; const d = Math.hypot(ox, oz);
      if (d >= r) continue; hit = true; if (d > 1e-6) { ox *= (r - d) / d; oz *= (r - d) / d; } else { const ex = b.hx - Math.abs(lx) + r, ez = b.hz - Math.abs(lz) + r; if (ex < ez) { ox = Math.sign(lx || 1) * ex; oz = 0; } else { ox = 0; oz = Math.sign(lz || 1) * ez; } }
      p.x += ox * c + oz * s; p.z += -ox * s + oz * c; }
    return hit;
  }
  /** 半徑 r 的圓柱站在這裡會不會碰到東西：結果與 push 相同，但不推開，找到就停，建導航格時用 */
  blocked(x: number, z: number, r: number, head = 1.8, step = .35) {
    const i0 = Math.floor((x - r) / 8), i1 = Math.floor((x + r) / 8), j0 = Math.floor((z - r) / 8), j1 = Math.floor((z + r) / 8); let g = NaN;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const L = this.cells.get(i * 4096 + j); if (L) for (const b of L) {
      const dx = x - b.x, dz = z - b.z, R = b.hx + b.hz + r; if (dx > R || dx < -R || dz > R || dz < -R) continue; const u = b.base === undefined ? 0 : b.base - (g === g ? g : g = base(x, z)); if (b.y1 + u <= step || b.y0 + u >= head) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), lx = Math.abs(dx * c - dz * s) - b.hx, lz = Math.abs(dx * s + dz * c) - b.hz; if (lx < r && lz < r && Math.hypot(Math.max(0, lx), Math.max(0, lz)) < r) return true; } }
    return false;
  }
  /** 腳下支撐面高度 */
  floor(x: number, z: number, feet: number, r = .2) { let y = 0, g: number | undefined; for (const b of this.near(x, z)) { const t = b.base === undefined ? b.y1 : b.y1 + b.base - (g ??= base(x, z)); if (t > feet + .36 || t <= y) continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c - dz * s) < b.hx + r && Math.abs(dx * s + dz * c) < b.hz + r) y = t; } return y; }
  /** 線段與方塊最近交點，t 為 0–1；y 為世界高度 */
  ray(a: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, minH = 0, skip?: ReadonlySet<Box>): { t: number; box: Box; n: [number, number, number] } | null {
    let best: { t: number; box: Box; n: [number, number, number] } | null = null; this.seen.clear(); const L = Math.hypot(d.x, d.z), n = Math.max(1, Math.ceil(L / 4));
    for (let i = 0; i <= n; i++) { const X = a.x + d.x * i / n, Z = a.z + d.z * i / n; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { if ((u || v) && L < .5) continue; for (const b of this.near(X + u * 2.1, Z + v * 2.1)) { if (this.seen.has(b)) continue; this.seen.add(b); if (b.y1 < minH || skip?.has(b)) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = a.x - b.x, dz = a.z - b.z, o = [dx * c - dz * s, a.y - (b.base ?? 0) - (b.y0 + b.y1) / 2, dx * s + dz * c], e = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], h = [b.hx, (b.y1 - b.y0) / 2, b.hz]; let t0 = 0, t1 = best?.t ?? 1, ax = -1, ok = true;
      for (let k = 0; k < 3 && ok; k++) { if (Math.abs(e[k]) < 1e-9) { if (Math.abs(o[k]) > h[k]) ok = false; continue; } const inv = 1 / e[k]; let p = (-h[k] - o[k]) * inv, q = (h[k] - o[k]) * inv; if (p > q) [p, q] = [q, p]; if (p > t0) { t0 = p; ax = k; } if (q < t1) t1 = q; if (t0 > t1) ok = false; }
      if (ok && ax >= 0) { const m = -Math.sign(e[ax]); best = { t: t0, box: b, n: ax === 1 ? [0, m, 0] : ax === 0 ? [m * c, 0, -m * s] : [m * s, 0, m * c] }; } } } }
    return best;
  }
  /** 視線是否暢通（只看高於 1.3 m 的遮蔽） */
  sees(ax: number, az: number, bx: number, bz: number, y = 1.4) { const ha = base(ax, az) + y, hb = base(bx, bz) + y; if (ha !== y || hb !== y) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 5); for (let i = 1; i < n; i++) { const t = i / n; if (base(ax + (bx - ax) * t, az + (bz - az) * t) > ha + (hb - ha) * t) return false; } } return !this.ray({ x: ax, y: ha, z: az }, { x: bx - ax, y: hb - ha, z: bz - az }); }
}

/** 涉水的格子只看地形，算一次共用 */ const WADE = new Map<string, Uint8Array>();
/** 1 m 導航格與流場：每個玩家一張到達距離表，怪物往數字小的方向走 */
export class Nav {
  readonly w: number; readonly h: number; readonly open: Uint8Array; private q: Int32Array; /** 涉水較慢，走一格算兩格 */ private slow: Uint8Array; private q2: Int32Array;
  constructor(s: Solids, private hx = HALF_X, private hz = HALF_Z) { this.w = hx * 2; this.h = hz * 2; this.open = new Uint8Array(this.w * this.h); this.q = new Int32Array(this.w * this.h * 2); this.q2 = new Int32Array(this.w * this.h * 2); const wade = `${hx},${hz}`, old = WADE.get(wade); this.slow = old ?? new Uint8Array(this.w * this.h); WADE.set(wade, this.slow); for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const p = { x: i + .5 - hx, z: j + .5 - hz }; if (!old) this.slow[j * this.w + i] = depth(p.x, p.z) > .25 ? 1 : 0; this.open[j * this.w + i] = s.blocked(p.x, p.z, .42) || Math.abs(p.x) > hx - .4 || Math.abs(p.z) > hz - .4 ? 0 : 1; }
    /* 鐵絲網很薄，剛好落在兩格交界時兩邊都還站得下，路線會直接穿過去；把緊貼著它的格子關掉 */ for (const b of s.boxes) { if (b.kind !== 'fence' || Math.min(b.hx, b.hz) > .08) continue; const c = Math.cos(b.yaw), n = Math.sin(b.yaw), r = Math.hypot(b.hx, b.hz) + 1; for (let x = Math.floor(b.x - r) + .5; x < b.x + r; x++) for (let z = Math.floor(b.z - r) + .5; z < b.z + r; z++) { const u = (x - b.x) * c - (z - b.z) * n, v = (x - b.x) * n + (z - b.z) * c, k = this.cell(x, z); if (k >= 0 && Math.abs(u) < b.hx + (b.hx < b.hz ? .46 : 0) && Math.abs(v) < b.hz + (b.hz <= b.hx ? .46 : 0)) this.open[k] = 0; } } }
  cell(x: number, z: number) { const i = Math.floor(x + this.hx), j = Math.floor(z + this.hz); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  /** 最近可走的格 */
  snap(x: number, z: number) { for (let r = 0; r < 5; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const c = this.cell(x + i, z + j); if (c >= 0 && this.open[c]) return c; } return -1; }
  field(x: number, z: number, out = new Uint16Array(this.w * this.h)) {
    out.fill(65535); const s = this.snap(x, z); if (s < 0) return out; const q = this.q, r = this.q2, S = this.slow, W = this.w; let a = 0, b = 0, e = 0, g = 0; q[b++] = s; out[s] = 0;
    /* 兩條佇列各自由近到遠，每次取較近的一格 */ while (a < b || e < g) { const c = e >= g || a < b && out[q[a]] <= out[r[e]] ? q[a++] : r[e++], d = out[c] + 1, i = c % W; for (const n of [i > 0 ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < out.length && this.open[n]) { if (S[n]) { if (out[n] > d + 1) { out[n] = d + 1; r[g++] = n; } } else if (out[n] > d) { out[n] = d; q[b++] = n; } } }
    return out;
  }
  /** 流場下降方向（八方向，避免斜切牆角） */
  dir(f: Uint16Array, x: number, z: number): [number, number] {
    const c = this.snap(x, z); if (c < 0) return [0, 0]; const W = this.w, i = c % W, j = (c - i) / W; let best = f[c], bx = 0, bz = 0; const o = (u: number, v: number) => i + u >= 0 && i + u < W && j + v >= 0 && j + v < this.h && !!this.open[(j + v) * W + i + u];
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { if (!u && !v || !o(u, v) || u && v && (!o(u, 0) || !o(0, v))) continue; const d = f[(j + v) * W + i + u] + (u && v ? .4 : 0); if (d < best) { best = d; bx = u; bz = v; } }
    if (!bx && !bz) return [0, 0]; const tx = i + bx + .5 - this.hx - x, tz = j + bz + .5 - this.hz - z, l = Math.hypot(tx, tz) || 1; return [tx / l, tz / l];
  }
}
/** 主選單背景的鏡頭：從主街望向教堂與月亮，緩緩左右擺動；右側三分之一會被登記表蓋住 */
export function homeView(t: number) { const yaw = -.74, d = Math.sin(t * .02) * 1.5, x = -1 + Math.sin(yaw) * d, z = 20 + Math.cos(yaw) * d; return { x, y: base(x, z) + 2.1, z, yaw: yaw + Math.sin(t * .035) * .08, pitch: -.005 }; }
