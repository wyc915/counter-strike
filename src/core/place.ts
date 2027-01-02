/** 擺放規則：東西不插牆、不懸空、不互相卡住，電線接在屋簷上、不穿過樹冠。純函式，場景與碰撞共用 */
import type { Box, Prop, PropKind } from './city';
import { base, BRIDGES, dirt, ground, HALF_X, HALF_Z, HILL, river, ROAD, tar } from './land';
import { AREAS, gap, into, LOTS, out, type Rect, type V2 } from './town';
import { DOCKS, GATES, type Outskirts, type Shed, STARTS, type Tree } from './wild';
type Size = Record<PropKind, [number, number, number, number?]>;
const rect = (b: Box): Rect => ({ x: b.x, z: b.z, w: b.hx * 2, d: b.hz * 2, yaw: b.yaw });

// ── 小物：推離障礙 ──
/** 依格子查附近的障礙。房舍用整塊外框，不會把東西推進屋裡 */
export class Around {
  private cells = new Map<number, Rect[]>();
  constructor(o: { boxes: Box[]; sheds: Shed[] }) { const add = (r: Rect) => { const q = Math.hypot(r.w, r.d) / 2 + 1.5; for (let i = Math.floor((r.x - q) / 8); i <= Math.floor((r.x + q) / 8); i++) for (let j = Math.floor((r.z - q) / 8); j <= Math.floor((r.z + q) / 8); j++) { const k = i * 4096 + j, c = this.cells.get(k); if (c) c.push(r); else this.cells.set(k, [r]); } }; for (const b of o.boxes) if (b.y0 < .6 && b.kind !== 'dock') add(rect(b)); for (const s of o.sheds) add(s); }
  near(x: number, z: number) { return this.cells.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? []; }
  /** 半徑 r 的東西碰到障礙就往外推；推了超過 far 還卡著就回傳 null（不放） */
  fit(x: number, z: number, r: number, far = 1.1): V2 | null {
    let X = x, Z = z; for (let n = 0; n < 6; n++) { let hit: Rect | null = null, m = r - .01; for (const b of this.near(X, Z)) { const g = gap(b, X, Z); if (g < m) { m = g; hit = b; } } if (!hit) return [X, Z];
      const [u, v] = into(hit, X, Z), a = Math.abs(u) - hit.w / 2, b = Math.abs(v) - hit.d / 2, su = Math.sign(u) || 1, sv = Math.sign(v) || 1; if (a > 0 && b > 0) { const k = r / Math.hypot(a, b); [X, Z] = out(hit, su * (hit.w / 2 + a * k), sv * (hit.d / 2 + b * k)); } else [X, Z] = a > b ? out(hit, su * (hit.w / 2 + r), v) : out(hit, u, sv * (hit.d / 2 + r)); if (Math.hypot(X - x, Z - z) > far) return null; } return null; }
}

// ── 大物：貼著地面 ──
/** 一定要直立的東西：只往下沉到最低的一角 */
const UPRIGHT = new Set<PropKind>(['container', 'lamp', 'tree', 'kiosk', 'canopy', 'planter', 'tank', 'boxcar', 'tower', 'tent', 'swing', 'silo', 'mast', 'post', 'pole', 'watertower', 'mailbox', 'pylon', 'burner', 'conveyor', 'flag', 'dish', 'windpump', 'scarecrow', 'slide', 'climber', 'seesaw', 'bleacher', 'hydrant', 'pump', 'grave', 'firepit', 'stove', 'burnbarrel', 'rubble', 'sawdust', 'rocker', 'patio', 'bike', 'settle', 'flowerbox']);
export interface Rest { /** 中心點的世界高度 */ y: number; /** 順坡的傾斜，配合 'YXZ' 旋轉順序 */ rx: number; rz: number }
/** 依底面四角的地形決定高度與傾斜；屋內、疊放與水裡的東西照舊 */
export function rest(p: Prop, [hx, hz]: readonly [number, number, ...unknown[]], sheds: readonly Rect[]): Rest {
  const g = ground(p.x, p.z), flat = { y: g + (p.y ?? 0), rx: 0, rz: 0 }; if (p.y || !hx || p.kind === 'boat' && g < -.2 || DOCKS.some(([a, b, c, d]) => p.x > a && p.x < b && p.z > c && p.z < d)) return flat;
  const h = (u: number, v: number) => ground(...out(p, u * hx, v * hz)), c = [h(-1, -1), h(1, -1), h(1, 1), h(-1, 1)], lo = Math.min(...c); if (Math.max(...c, g) - Math.min(lo, g) < .03 || sheds.some(s => Math.abs(s.x - p.x) < 40 && gap(s, p.x, p.z) < 0)) return flat;
  if (UPRIGHT.has(p.kind)) return { ...flat, y: Math.min(g, lo) };
  const gx = (c[1] + c[2] - c[0] - c[3]) / (4 * hx), gz = (c[2] + c[3] - c[0] - c[1]) / (4 * hz), m = (c[0] + c[1] + c[2] + c[3]) / 4, n = Math.hypot(gx, 1, gz), over = Math.max(...c.map((q, i) => m + gx * hx * (i === 1 || i === 2 ? 1 : -1) + gz * hz * (i > 1 ? 1 : -1) - q));
  return { y: Math.min(g, m) - Math.max(0, over - .04), rx: -Math.atan(gz), rz: Math.asin(gx / n) };
}
/** 跟著 rest 一起傾斜的局部座標換成世界座標的位移 */
export function lean(r: Rest, yaw: number, x: number, y: number, z: number): [number, number, number] { const a = Math.cos(r.rz), b = Math.sin(r.rz), X = x * a - y * b, Y0 = x * b + y * a, c = Math.cos(r.rx), d = Math.sin(r.rx), Y = Y0 * c - z * d, Z = Y0 * d + z * c, e = Math.cos(yaw), f = Math.sin(yaw); return [X * e + Z * f, Y, -X * f + Z * e]; }
/** 物件本身又多轉了 turn 時，同一個坡面換算成它自己的傾斜角 */
export function twist(r: Rest, turn: number): V2 { if (!r.rx && !r.rz) return [0, 0]; const n = lean(r, 0, 0, 1, 0), c = Math.cos(turn), s = Math.sin(turn), x = n[0] * c - n[2] * s, z = n[0] * s + n[2] * c; return [Math.atan2(z, n[1]), -Math.asin(x)]; }

// ── 電線 ──
/** 接戶線：電桿桿頂到最近屋簷上的進屋線架。foot 為牆面上的立管底端 */
export interface Drop { pole: V2; shed: Shed; head: V2; y: number; /** 屋簷下緣（牆頂）高度 */ wall: number }
/** 進屋線架的位置：屋簷側牆面外、離電桿最近的一點，頂端比屋簷高 .9 m */
export function hook(s: Shed, x: number, z: number): V2 {
  const [u, v] = into(s, x, z), zr = s.ridge === 'z', L = (zr ? s.d : s.w) / 2 - .5, S = (zr ? s.w : s.d) / 2 + .07, a = Math.max(-L, Math.min(L, zr ? v : u)), e = Math.sign(zr ? u : v) || 1; return zr ? out(s, e * S, a) : out(s, a, e * S);
}
export function drops(o: { sheds: Shed[]; wires: V2[][] }): Drop[] {
  const houses = o.sheds.filter(s => s.use === 'house'), all: Drop[] = []; for (const l of o.wires) for (const pole of l) { const s = houses.map(s => ({ s, d: gap(s, ...pole) })).filter(q => q.d < 22).sort((a, b) => a.d - b.d)[0]?.s; if (s) { const wall = s.y + s.h + s.up; all.push({ pole, shed: s, head: hook(s, ...pole), y: wall + .9, wall }); } } return all;
}
/** 電線在地面上的投影：電桿之間（太遠的不拉）與接戶線 */
export const spans = (o: { sheds: Shed[]; wires: V2[][] }): [V2, V2][] => [...o.wires.flatMap(l => l.slice(1).map((b, i): [V2, V2] => [l[i], b])).filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 48), ...drops(o).map((d): [V2, V2] => [d.pole, d.head])];
/** 樹冠在電線高度的半徑 */
export const crown = (t: Tree) => t.s * (t.kind === 'oak' ? 4.5 : 1.9) + .5;
/** 樹冠的水平半徑：房舍要離這麼遠，枝葉才不會穿進屋裡 */
export const reach = (t: Tree) => t.s * (t.kind === 'oak' ? 5.4 : t.kind === 'pine' ? 3 : 3.4);
/** 樹要避開的房舍，含車庫 */
export const houses = (o: { buildings: Rect[]; sheds: Shed[] }): Rect[] => [...o.buildings, ...o.sheds, ...o.sheds.flatMap(s => s.garage ? [s.garage] : [])];
export const foot = ([a, b]: [V2, V2], x: number, z: number): V2 => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return [a[0] + dx * t, a[1] + dz * t]; };
export const wireGap = (l: [V2, V2][], x: number, z: number) => Math.min(...l.map(s => { const f = foot(s, x, z); return Math.hypot(x - f[0], z - f[1]); }));

/** 斷橋東側殘存的橋面 */
export const STUMP = { x: river(150) + 14, z: 150, w: 9, d: 7.4, top: .525 };
/** 橋面與水泥車道：不長植物 */
export function built(o: { drives: [number, number, number, number][]; bits?: { n: string; x: number; z: number }[] }, x: number, z: number) {
  /* 帳篷裡鋪了帆布 */ if (o.bits?.some(b => b.n === 'tarpfloor' && Math.abs(b.x - x) < 2.6 && Math.abs(b.z - z) < 4.3 || b.n === 'court' && Math.abs(b.x - x) < 5.3 && Math.abs(b.z - z) < 4.6 || b.n === 'pit' && Math.hypot(b.x - x, b.z - z) < 1.5 || b.n === 'gazebo' && Math.hypot(b.x - x, b.z - z) < 2.8)) return true;
  const r = Math.abs(x - river(z)); if (r < 16.6 && BRIDGES.some(b => Math.abs(z - b) < ROAD + 1.2) || Math.abs(x - STUMP.x - .9) < 5.8 && Math.abs(z - STUMP.z) < 4.4) return true;
  for (const [ax, az, bx, bz] of o.drives) { if (Math.abs(x - ax) > 24 || Math.abs(z - az) > 24) continue; const f = foot([[ax, az], [bx, bz]], x, z); if (Math.hypot(x - f[0], z - f[1]) < 1.6) return true; } return false;
}
// ── 整理 ──
/** 兩個方塊在平面上重疊多深與推開的方向；沒碰到回傳 null */
export function overlap(a: Box, b: Box): { d: number; x: number; z: number } | null {
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.hx, a.hz) + Math.hypot(b.hx, b.hz)) return null; let best = { d: 1e9, x: 0, z: 0 }; const ax = (q: Box): V2[] => [[Math.cos(q.yaw), -Math.sin(q.yaw)], [Math.sin(q.yaw), Math.cos(q.yaw)]], span = (q: Box, x: number, z: number) => { const [u, v] = ax(q); return q.hx * Math.abs(u[0] * x + u[1] * z) + q.hz * Math.abs(v[0] * x + v[1] * z); };
  for (const [x, z] of [...ax(a), ...ax(b)]) { const c = (a.x - b.x) * x + (a.z - b.z) * z, d = span(a, x, z) + span(b, x, z) - Math.abs(c); if (d <= 0) return null; if (d < best.d) best = { d, x: x * (Math.sign(c) || 1), z: z * (Math.sign(c) || 1) }; } return best;
}
/** 上下也有交疊 */
export const level = (a: Box, b: Box) => Math.min(a.y1 + (a.base ?? 0), b.y1 + (b.base ?? 0)) - Math.max(a.y0 + (a.base ?? 0), b.y0 + (b.base ?? 0)) > .06;
/** 門窗外 2 m 內要留空的範圍 */
export const fronts = (s: Shed, deep = 2): Box[] => s.holes.map(h => { const ns = h.side % 2 === 0, g = h.side < 2 ? 1 : -1, n = (ns ? s.d : s.w) / 2 + deep / 2, [x, z] = ns ? out(s, h.at, g * n) : out(s, g * n, h.at); return { x, z, hx: ns ? h.w / 2 : deep / 2, hz: ns ? deep / 2 : h.w / 2, yaw: s.yaw, y0: 0, y1: 2, kind: 'shed' as const }; });
/** 高到會擋住門窗的成堆材料 */
export const PILES = new Set<Box['kind']>(['logpile', 'lumber']);
/** 移得動的東西；柱狀物與固定設施讓別人閃開 */
const FIRM = new Set<Box['kind']>(['building', 'shed', 'roof', 'wall', 'rail', 'tree', 'dock', 'pole', 'post', 'lamp', 'canopy', 'pump', 'mast', 'tower', 'watertower', 'silo', 'tank', 'burner', 'pylon', 'boxcar', 'container', 'tent']);
/** 布局完成後的最後一步：把卡在一起的分開、把擋門窗的木堆挪走、把電線下的樹移開。不動用布局的亂數 */
export function tidy(o: Outskirts, size: Size) {
  const lost = new Set<Box>(), pick = (b: Box) => o.props.find(p => p.x === b.x && p.z === b.z && p.kind === b.kind), near = (b: Box, r = 0) => o.boxes.filter(q => q !== b && !lost.has(q) && Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(q.hx, q.hz) + Math.hypot(b.hx, b.hz) + r);
  const move = (b: Box, x: number, z: number, yaw = b.yaw) => { const p = pick(b); if (p) { p.x = x; p.z = z; p.yaw = yaw; } b.x = x; b.z = z; b.yaw = yaw; b.base = base(x, z); };
  // 斷橋落進河裡的橋板
  { const z = STUMP.z, x = STUMP.x - 14; for (const [u, v, w, d, yaw] of [[8.75, .5, .7, 5, .1], [3.4, .3, 9, 7, .12], [-5.6, -.6, 7.5, 7, -.1]]) o.boxes.push({ x: x + u, z: z + v, hx: w / 2, hz: d / 2, yaw, y0: -3, y1: .1, kind: 'rail', base: 0 }); }
  o.boxes.push({ x: STUMP.x + .3, z: STUMP.z, hx: STUMP.w / 2 + .4, hz: STUMP.d / 2, yaw: 0, y0: -1, y1: STUMP.top, kind: 'rail', base: 0 });
  // 電桿與路燈：不立在正門口的正前方，沿街往旁邊移
  const clash = (b: Box, x: number, z: number, r: number) => near({ ...b, x, z, hx: r, hz: r }, 0).some(q => q !== b && q.y0 < 2 && gap(rect(q), x, z) < r), lane = (x: number, z: number, r: number) => o.drives.some(([ax, az, bx, bz]) => { const f = foot([[ax, az], [bx, bz]], x, z); return Math.hypot(x - f[0], z - f[1]) < r; });
  const facing = (x: number, z: number) => { for (const s of o.sheds) { if (Math.abs(s.x - x) > 30 || Math.abs(s.z - z) > 30) continue; const f = s.front ? -1 : 1, [u, v] = into(s, x, z), d = v * f - s.d / 2; if (d < 0 || d > 9) continue; for (const h of s.holes) if (h.side === s.front && !h.y0 && Math.abs(u - h.at) < h.w / 2 + .35) return { s, h, v }; } return null; };
  for (const b of o.boxes) { if (b.kind !== 'pole' && b.kind !== 'lamp') continue; const q = facing(b.x, b.z); if (!q) continue; const t0 = tar(b.x, b.z); let spot: V2 | null = null; for (let k = 1.4; k < 8 && !spot; k += .4) for (const e of [1, -1]) { const [x, z] = out(q.s, q.h.at + e * (q.h.w / 2 + k), q.v); if (Math.abs(tar(x, z) - t0) < .9 && tar(x, z) > .35 && !facing(x, z) && !clash(b, x, z, .35) && !lane(x, z, 1.9)) { spot = [x, z]; break; } }
    if (!spot) continue; for (const l of o.wires) for (const w of l) if (w[0] === b.x && w[1] === b.z) [w[0], w[1]] = spot; move(b, ...spot); }
  // 木堆
  const doors = o.sheds.flatMap(s => fronts(s)), spots = [...o.loot, ...o.arms], home = [...STARTS, ...GATES];
  for (const b of o.boxes) { if (!PILES.has(b.kind)) continue; const [hx, hz] = size[b.kind as PropKind], blocks = (q: Box) => doors.some(d => overlap(q, d)); if (!blocks(b)) continue; const x0 = b.x, z0 = b.z, a0 = b.yaw, all = near(b, 16).filter(q => q.y0 < 2);
    const free = (x: number, z: number, yaw: number) => { const wide: Box = { ...b, x, z, yaw, hx: hx + .9, hz: hz + .9 }; if (Math.abs(x) > HALF_X - 5 || Math.abs(z) > HALF_Z - 5 || Math.abs(x - river(z)) < 13 || blocks({ ...wide, hx, hz }) || all.some(q => overlap(wide, q)) || spots.some(l => gap(rect(wide), l.x, l.z) < .6) || home.some(l => gap(rect(wide), l.x, l.z) < 6)) return false; for (const i of [-1, 0, 1]) { const [X, Z] = out({ x, z, yaw }, i * hx, 0); if (tar(X, Z) < 1 + hz || dirt(X, Z) < 1 + hz || Math.abs(base(X, Z) - base(x, z)) > .35 || LOTS.some(l => gap(l, X, Z) < hz + .5) || o.drives.some(([ax, az, bx, bz]) => { const f = foot([[ax, az], [bx, bz]], X, Z); return Math.hypot(X - f[0], Z - f[1]) < 2 + hz; })) return false; } return true; };
    let ok = false; for (let r = 1; r < 15 && !ok; r += .5) for (let k = 0; k < 24 && !ok; k++) for (const yaw of [a0, a0 + Math.PI / 2]) { const t = k / 24 * Math.PI * 2, x = x0 + Math.cos(t) * r, z = z0 + Math.sin(t) * r; if (free(x, z, yaw)) { move(b, x, z, yaw); ok = true; break; } }
    if (!ok) lost.add(b); }
  // 互相卡住的：體積小的讓開，讓不開就拿掉
  /* 依格子查，免得兩兩比對整張圖；外框多留 2.5 m，推開後仍查得到 */ const cells = new Map<number, Box[]>(), each = (b: Box, pad: number, f: (k: number) => void) => { const r = Math.hypot(b.hx, b.hz) + pad; for (let i = Math.floor((b.x - r) / 8); i <= Math.floor((b.x + r) / 8); i++) for (let j = Math.floor((b.z - r) / 8); j <= Math.floor((b.z + r) / 8); j++) f(i * 4096 + j); };
  for (const b of o.boxes) each(b, 2.5, k => { const c = cells.get(k); if (c) c.push(b); else cells.set(k, [b]); }); const by = (b: Box) => { const s = new Set<Box>(); each(b, 0, k => { for (const q of cells.get(k) ?? []) if (q !== b && !lost.has(q)) s.add(q); }); return [...s]; };
  const stuck = (b: Box) => { let best: { d: number; x: number; z: number; b: Box } | null = null; for (const q of by(b)) { if (!level(b, q)) continue; const v = overlap(b, q); if (v && v.d > .05 && (!best || v.d > best.d)) best = { ...v, b: q }; } return best; };
  for (const b of o.boxes) { if (FIRM.has(b.kind) || lost.has(b)) continue; const x0 = b.x, z0 = b.z; for (let n = 0; ; n++) { const v = stuck(b); if (!v || !n && !FIRM.has(v.b.kind) && v.b.hx * v.b.hz < b.hx * b.hz && !by(b).some(q => FIRM.has(q.kind) && level(b, q) && (overlap(b, q)?.d ?? 0) > .05)) break; if (n > 8 || Math.hypot(b.x - x0, b.z - z0) > 2) { lost.add(b); break; } move(b, b.x + v.x * (v.d + .02), b.z + v.z * (v.d + .02)); } }
  // 前院的木柵欄：有一截就把那一側補成轉角，補不成的零星一截拿掉
  for (const s of o.sheds) { if (s.use !== 'house') continue; const f = s.front ? -1 : 1, V = s.d / 2 + 5, mine = (e: number) => o.boxes.filter(b => { if (b.kind !== 'picket' || lost.has(b) || Math.abs(b.x - s.x) > 20 || Math.abs(b.z - s.z) > 20) return false; const [u, v] = into(s, b.x, b.z); return Math.sign(u) === e && Math.abs(u) < 9 && Math.abs(v * f - V) < 1.4; });
    for (const e of [-1, 1]) { const have = mine(e); if (!have.length) continue; const want: [number, number, number][] = [[2.7, V, 0], [5.7, V, 0], [7.2, V - 1.58, Math.PI / 2], [7.2, V - 4.58, Math.PI / 2]], put: Box[] = []; o.props = o.props.filter(p => p.kind !== 'picket' || !have.some(b => b.x === p.x && b.z === p.z)); o.boxes = o.boxes.filter(b => !have.includes(b));
      for (const [u, v, a] of want) { const [x, z] = out(s, e * u, f * v), [hx, hz, h] = size.picket, b: Box = { x, z, hx, hz, yaw: s.yaw + a, y0: 0, y1: h, kind: 'picket', base: base(x, z) }; const ends = [-1, 0, 1].map(i => out(b, i * hx, 0)); if (ends.some(([X, Z]) => tar(X, Z) < .7 || dirt(X, Z) < .6 || lane(X, Z, 1.75) || Math.abs(base(X, Z) - b.base!) > .3 || LOTS.some(l => gap(l, X, Z) < .25)) || doors.some(d => overlap(d, b)) || spots.some(l => gap(rect(b), l.x, l.z) < .6) || home.some(l => gap(rect(b), l.x, l.z) < 6)) continue; const wide = { ...b, hx: hx - .12, hz: hz + .1 }; if (near(b).some(q => !put.includes(q) && level(b, q) && overlap(wide, q)) || put.some(q => q.yaw === b.yaw && overlap(wide, q))) continue; put.push(b); }
      if (put.length < 2) continue; for (const b of put) { o.boxes.push(b); o.props.push({ kind: 'picket', x: b.x, z: b.z, yaw: b.yaw, seed: Math.abs(Math.round(b.x * 977 + b.z * 331)) }); } } }
  if (lost.size) { o.props = o.props.filter(p => ![...lost].some(b => b.x === p.x && b.z === p.z && b.kind === p.kind)); o.boxes = o.boxes.filter(b => !lost.has(b)); }
  // 樹：樹冠碰到電線或房舍、松枝伸到小路燈前，就往旁邊移，沒位置就換小一點的樹，再不行才砍掉
  const glow = o.props.filter(p => p.kind === 'post').map((p): V2 => [p.x + .9 * Math.cos(p.yaw), p.z - .9 * Math.sin(p.yaw)]), lines = spans(o), H = houses(o), cut = new Set<Tree>(), clear = (t: Tree, x: number, z: number, s = t.s) => { const q = { ...t, s }, r = reach(q); return H.every(h => Math.abs(h.x - x) > 40 || Math.abs(h.z - z) > 40 || gap(h, x, z) >= r) && wireGap(lines, x, z) >= crown(q) && (t.kind !== 'pine' || glow.every(l => Math.hypot(l[0] - x, l[1] - z) >= 2.9 + s * .8)); };
  for (const t of o.trees) { if (clear(t, t.x, t.z)) continue; const b = o.boxes.find(q => q.kind === 'tree' && q.x === t.x && q.z === t.z), all = o.boxes.filter(c => c !== b && c.y0 < 2 && Math.abs(c.x - t.x) < 20 + c.hx && Math.abs(c.z - t.z) < 20 + c.hz);
    const free = (x: number, z: number) => Math.abs(x) < HALF_X - 3 && Math.abs(z) < HALF_Z - 3 && clear(t, x, z) && tar(x, z) >= 1.8 && dirt(x, z) >= 1.1 && Math.abs(x - river(z)) >= 11 && Math.hypot(x - HILL.x, z - HILL.z) > 11 && !AREAS.some(l => gap(l, x, z) < 2.4) && ![...home, ...spots].some(l => Math.hypot(l.x - x, l.z - z) < 1.6) && !o.drives.some(([ax, az, bx, bz]) => { const f = foot([[ax, az], [bx, bz]], x, z); return Math.hypot(x - f[0], z - f[1]) < 2; }) && !all.some(c => gap(rect(c), x, z) < 1.2);
    let spot: V2 | null = null; for (let q = .5; q < 9 && !spot; q += .5) for (let k = 0; k < 16 && !spot; k++) { const a = k / 16 * Math.PI * 2, x = t.x + Math.cos(a) * q, z = t.z + Math.sin(a) * q; if (free(x, z)) spot = [x, z]; }
    if (spot) { [t.x, t.z] = spot; if (b) { b.x = t.x; b.z = t.z; b.base = base(t.x, t.z); } continue; }
    let s = t.s; while (s > .5 && !clear(t, t.x, t.z, s)) s -= .05; if (s > .5) { t.s = s; if (b) { b.hx = b.hz = .24 * s; b.y1 = 7 * s; } } else { cut.add(t); if (b) o.boxes.splice(o.boxes.indexOf(b), 1); } }
  o.trees = o.trees.filter(t => !cut.has(t));
}
