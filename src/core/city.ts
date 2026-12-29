/** 廢棄城市的平面圖：建物、障礙、出生點與逃生點。純資料，畫面與判定共用同一份。單位 m，y 向上。 */
export interface Box { x: number; z: number; hx: number; hz: number; yaw: number; y0: number; y1: number; kind: PropKind | 'building' | 'shed' | 'roof' | 'wall' | 'rail' | 'dock'; /** 所在地形高度；y0、y1 由此起算 */ base?: number }
export type PropKind = 'car' | 'van' | 'bus' | 'barrier' | 'container' | 'dumpster' | 'rubble' | 'lamp' | 'tree' | 'kiosk' | 'sandbag' | 'fence' | 'crate' | 'pump' | 'canopy' | 'planter' | 'drum' | 'bin' | 'utility' | 'hydrant' | 'sofa' | 'stove' | 'rack' | 'shelfs' | 'milcrate' | 'tank' | 'boxcar' | 'tower' | 'tent' | 'camp' | 'generator' | 'swing' | 'picnic' | 'picket' | 'silo' | 'hay' | 'tractor' | 'boat' | 'logpile' | 'firepit' | 'log' | 'stump' | 'rock' | 'mast' | 'post';
export interface Building { x0: number; x1: number; z0: number; z1: number; floors: number; style: number; seed: number; ruin: number; /** 一樓不是店面 */ plain?: boolean }
export interface Prop { kind: PropKind; x: number; z: number; yaw: number; seed: number; /** 疊放高度 */ y?: number }
export interface Spot { x: number; z: number; yaw: number; name: string }
export interface City { buildings: Building[]; props: Prop[]; boxes: Box[]; spawns: Spot[]; exits: Spot[]; loot: { x: number; z: number }[]; sheds: Outskirts['sheds']; trees: Outskirts['trees']; arms: Outskirts['arms']; fields: Outskirts['fields'] }

import { base, CITY_X, CITY_Z, deep, HALF_X, HALF_Z, river, ROAD, ROADS_X, ROADS_Z, WALK } from './land';
import { GATES, outskirts, type Outskirts, STARTS } from './wild';
export { base, CITY_X, CITY_Z, ground, HALF_X, HALF_Z, KERB, ROAD, ROADS_X, ROADS_Z, stand, WALK } from './land';
export function rng(seed: number) { let a = seed | 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 各障礙的半長、半寬與高度（沿 yaw=0 時 x 為長邊） */
export const SIZE: Record<PropKind, [number, number, number, number?]> = {
  car: [2.25, .9, 1.42], van: [2.6, 1.0, 2.15], bus: [5.8, 1.25, 3.05], barrier: [1.5, .3, .82], container: [3.05, 1.22, 2.6], dumpster: [.95, .62, 1.3], rubble: [2.1, 1.7, 1.1], lamp: [.12, .12, 7], tree: [.22, .22, 6],
  kiosk: [1.5, 1.1, 2.6], sandbag: [1.3, .35, .95], fence: [2, .05, 2.2], crate: [.6, .6, 1.1], pump: [.45, .3, 1.7], canopy: [0, 0, 0], planter: [1.1, 1.1, .6],
  drum: [.32, .32, .9], bin: [.36, .28, .9], utility: [.46, .22, 1.12], hydrant: [.15, .15, .8], sofa: [.9, .41, .7], stove: [.3, .3, .86],
  rack: [2.0, .5, 2.6], shelfs: [.6, .28, 2.1], milcrate: [.62, .27, .47], tank: [4.6, 4.6, 7.5], boxcar: [6.4, 1.45, 3.9], tower: [1.5, 1.5, 6.4], tent: [4.2, 2.6, 2.7], camp: [1.25, 1.0, 1.25], generator: [.5, .36, .7], swing: [2.2, .7, 2.3], picnic: [1.1, .95, .76], picket: [1.5, .06, 1.05], silo: [2.3, 2.3, 9.5], hay: [.85, .75, 1.5], tractor: [1.7, .95, 2.3], boat: [2.3, .85, .8], logpile: [3.1, 1.2, 1.7], firepit: [.7, .7, .35], log: [1.9, .22, .42], stump: [.42, .42, .5], rock: [.95, .8, 1.05], mast: [1.7, 1.7, 30], post: [.13, .13, 4.6],
};
export function makeCity(seed = 7): City {
  const R = rng(seed), buildings: Building[] = [], props: Prop[] = [], loot: { x: number; z: number }[] = [];
  const pick = <T>(a: T[]) => a[Math.floor(R() * a.length)], b = (x0: number, x1: number, z0: number, z1: number, floors: number, style = Math.floor(R() * 4), ruin = R() < .3 ? .4 + R() * .5 : 0) => buildings.push({ x0, x1, z0, z1, floors, style, seed: Math.floor(R() * 1e6), ruin });
  const p = (kind: PropKind, x: number, z: number, yaw = 0) => props.push({ kind, x, z, yaw, seed: Math.floor(R() * 1e6) });
  // 內部九個街區
  const X = [[-73, -35], [-19, 19], [35, 73]], Z = [[-82, -38], [-22, 22], [38, 82]];
  X.forEach(([x0, x1], i) => Z.forEach(([z0, z1], j) => {
    const k = j * 3 + i, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (k === 4) { // 中央廣場：花圃、枯樹、報亭
      b(x0, x0 + 13, z0, z0 + 17, 4); b(x1 - 12, x1, z1 - 18, z1, 5);
      for (const [dx, dz] of [[2, -13], [11, -13], [2, 0], [-10, 6], [-2, 12], [12, -3]]) { p('planter', mx + dx, mz + dz); p('tree', mx + dx, mz + dz, R() * 6); }
      p('kiosk', mx - 9, mz - 1, .2); p('kiosk', mx + 6, mz + 17, 1.7); p('sandbag', mx + 4, mz - 5, .1); p('sandbag', mx + 1.6, mz - 6.2, 1.5); p('barrier', mx - 4, mz + 4, .6); loot.push({ x: mx + 4, z: mz - 7 }, { x: mx - 6.5, z: mz - 1 });
    } else if (k === 2 || k === 6) { // 停車場
      b(x0, x1, z0, z0 + 15, 3 + Math.floor(R() * 4)); for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) if (R() < .6) p(R() < .8 ? 'car' : 'van', x0 + 5 + c * 5.6, z0 + 22.5 + r * 13, Math.PI / 2 + (R() - .5) * .25 + (R() < .5 ? Math.PI : 0));
      for (let c = 0; c < 6; c++) if (c !== 2 && c !== 3) p('fence', x0 + 3.5 + c * 6, z1 - .4); p('container', x1 - 4, z0 + 17.8, 0); loot.push({ x: mx, z: z0 + 29 }, { x: x1 - 3, z: z1 - 4 });
    } else if (k === 5) { // 加油站
      b(x1 - 12, x1, z0, z1 - 20, 2, 1); b(x0, x1 - 16, z0, z0 + 13, 5); p('canopy', mx - 4, mz + 5); for (const q of [-4, 4]) for (const s of [-3, 3]) p('pump', mx - 4 + q, mz + 5 + s, Math.PI / 2);
      p('car', mx - 6.2, mz + 5.4, 1.5); p('van', mx + 8, mz + 14, .4); p('dumpster', x1 - 13.4, z0 + 5, 1.57); loot.push({ x: mx - 4, z: mz + 5 }, { x: x1 - 15, z: z0 + 9 });
    } else { // 樓房與巷弄
      const w = 14 + R() * 5, d = 17 + R() * 5, a = 4.2; b(x0, x0 + w, z0, z0 + d, 4 + Math.floor(R() * 5)); b(x0 + w + a, x1, z0, z0 + d - (R() < .5 ? 3 : 0), 3 + Math.floor(R() * 5)); b(x0, x0 + w + (R() - .3) * 4, z0 + d + a, z1, 3 + Math.floor(R() * 6)); if (R() < .75) b(x0 + w + a + 4, x1, z0 + d + a, z1, 3 + Math.floor(R() * 4));
      p('dumpster', x0 + w + 1, z0 + 5 + R() * 6, Math.PI / 2); p('crate', x0 + w + 3.4, z0 + 12, R()); if (R() < .6) p('rubble', x0 + w + 2, z0 + d + 1.2, R() * 6); loot.push({ x: x0 + w + a / 2, z: z0 + d / 2 }, { x: x0 + w + a / 2, z: z0 + d + a / 2 });
    }
  }));
  const inner = buildings.length;
  // 外圈：連續樓房，四個方向的主幹道往城外打通
  for (const s of [-1, 1]) {
    for (let z = -CITY_Z - 14; z < CITY_Z + 14;) { const d = 13 + R() * 9, z1 = Math.min(z + d, CITY_Z + 14); b(s < 0 ? -CITY_X - 14 : CITY_X, s < 0 ? -CITY_X : CITY_X + 14, z, z1 > CITY_Z + 8 ? CITY_Z + 14 : z1, 3 + Math.floor(R() * 6)); z = z1 > CITY_Z + 8 ? 999 : z1; }
    for (let x = -CITY_X; x < CITY_X;) { const d = 13 + R() * 9, x1 = x + d > CITY_X - 6 ? CITY_X : x + d; b(x, x1, s < 0 ? -CITY_Z - 14 : CITY_Z, s < 0 ? -CITY_Z : CITY_Z + 14, 3 + Math.floor(R() * 6)); x = x1; }
  }
  for (const q of buildings.splice(inner)) { const ew = Math.abs(q.x0 + q.x1) > 2 * CITY_X, lo = ew ? q.z0 : q.x0, hi = ew ? q.z1 : q.x1, cut = (ew ? [-30, 30] : [-27, 27]).find(c => lo < c + ROAD + WALK && hi > c - ROAD - WALK && Math.abs(ew ? q.x0 + q.x1 : q.z0 + q.z1) > (ew ? 2 * CITY_X : 2 * CITY_Z)); if (cut === undefined) { buildings.push(q); continue; }
    for (const [a, c] of [[lo, cut - ROAD - WALK], [cut + ROAD + WALK, hi]]) if (c - a > 6) buildings.push(ew ? { ...q, z0: a, z1: c } : { ...q, x0: a, x1: c }); }
  const spawns: Spot[] = [{ x: -84, z: -93, yaw: Math.PI * 1.25, name: '西北街口' }, { x: 84, z: -93, yaw: Math.PI * .75, name: '東北街口' }, { x: -84, z: 93, yaw: -Math.PI * .25, name: '西南街口' }, { x: 84, z: 93, yaw: Math.PI * .25, name: '東南街口' }];
  /** 城區八個街口：留出通往城外的缺口 */ const gates: Spot[] = [[-27, -92], [27, -92], [-27, 92], [27, 92], [-83, -30], [-83, 30], [83, -30], [83, 30]].map(([x, z]) => ({ x, z, yaw: 0, name: '' }));
  const clear = (x: number, z: number, r: number) => [...spawns, ...gates].every(s => Math.hypot(s.x - x, s.z - z) > r);
  // 街道：棄置車輛、路障、路燈、行道樹
  const lane = (along: 'x' | 'z', c: number, from: number, to: number) => {
    for (let t = from + 6; t < to - 6; t += 7 + R() * 9) { const side = R() < .5 ? -1 : 1, off = side * (R() < .75 ? 3.7 : 1 + R() * 1.5), x = along === 'x' ? t : c + off, z = along === 'x' ? c + off : t; if (!clear(x, z, 9)) continue;
      const near = [...ROADS_X.map(q => Math.abs(q - x)), 99].reduce((m, v) => Math.min(m, v)) < 9 && ROADS_Z.some(q => Math.abs(q - z) < 9), yaw = (along === 'x' ? 0 : Math.PI / 2) + (R() < .5 ? Math.PI : 0) + (R() - .5) * (R() < .3 ? 1.4 : .16), u = R();
      if (u < .52) p('car', x, z, yaw); else if (u < .64) p('van', x, z, yaw); else if (u < .69 && !near) p('bus', x, z, yaw); else if (u < .82) { p('barrier', x, z, yaw + 1.57 + (R() - .5)); p('barrier', x + (R() - .5) * 2, z + (R() - .5) * 2 + 1.5, yaw + 1.2); } else if (u < .9) p('rubble', along === 'x' ? x : c + side * 6, along === 'x' ? c + side * 6 : z, R() * 6); if (R() < .3) loot.push({ x: along === 'x' ? x + 4 : c + off * .4, z: along === 'x' ? c + off * .4 : z + 4 }); }
    for (let t = from + 10; t < to - 8; t += 22) for (const s of [-1, 1]) { const x = along === 'x' ? t + s * 5 : c + s * 5.6, z = along === 'x' ? c + s * 5.6 : t + s * 5; if (clear(x, z, 4)) p(R() < .62 ? 'lamp' : 'tree', x, z, along === 'x' ? (s < 0 ? -Math.PI / 2 : Math.PI / 2) : (s < 0 ? 0 : Math.PI)); }
  };
  for (const x of ROADS_X) for (const [a, c] of [[-82, -38], [-22, 22], [38, 82]]) lane('z', x, a, c); for (const z of ROADS_Z) for (const [a, c] of [[-73, -35], [-19, 19], [35, 73]]) lane('x', z, a, c);
  for (const s of spawns) { const dx = -Math.sign(s.x), dz = -Math.sign(s.z); p('sandbag', s.x + dx * 6.5, s.z + dz * 1.5, 1.57); p('sandbag', s.x + dx * 1.5, s.z + dz * 6.5, 0); loot.push({ x: s.x + dx * 3, z: s.z + dz * 3 }); }
  for (const e of gates) { const vert = Math.abs(e.x) < 40, sx = Math.sign(e.x), sz = Math.sign(e.z); for (const q of [-1, 1]) p('barrier', vert ? e.x + q * 5.2 : e.x - sx * 6, vert ? e.z - sz * 6 : e.z + q * 5.2, vert ? .2 * q : 1.57 + .2 * q); p('crate', vert ? e.x + 3 : e.x + sx * 2.5, vert ? e.z + sz * 2 : e.z + 3, .4); }
  void pick;
  // 移除壓到建物的障礙
  const inB = (x: number, z: number, m: number) => buildings.some(q => x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m), keep = props.filter(q => q.kind === 'canopy' || !inB(q.x, q.z, Math.min(SIZE[q.kind][1] + .15, 1.4)));
  const boxes: Box[] = buildings.map(q => ({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, hx: (q.x1 - q.x0) / 2, hz: (q.z1 - q.z0) / 2, yaw: 0, y0: 0, y1: q.floors * 3.4 + 1, kind: 'building' }));
  for (const q of keep) { if (q.kind === 'canopy') { boxes.push({ x: q.x, z: q.z, hx: 7, hz: 5.5, yaw: 0, y0: 4.6, y1: 5.3, kind: 'canopy' }); for (const a of [-4, 4]) boxes.push({ x: q.x + a, z: q.z, hx: .2, hz: .2, yaw: 0, y0: 0, y1: 4.6, kind: 'lamp' }); continue; } const [hx, hz, h] = SIZE[q.kind]; boxes.push({ x: q.x, z: q.z, hx, hz, yaw: q.yaw, y0: 0, y1: h, kind: q.kind }); }
  const first = keep.length, firstBox = boxes.length; dress(seed, buildings, keep, boxes, [...spawns, ...gates], loot);
  const real = loot.filter(l => !inB(l.x, l.z, .6));
  /** 新增的雜物若圍死補給或逃生點，就由近到遠移除 */
  const free = (pts: { x: number; z: number }[], from: { x: number; z: number }, P: Prop[], first: number, B: Box[], firstBox: number, movable: (b: Box) => boolean, hx?: number, hz?: number) => { for (let n = 0; n < 20; n++) { const nav = new Nav(new Solids(B), hx, hz), f = nav.field(from.x, from.z), bad = pts.find(q => { const c = nav.snap(q.x, q.z); return c < 0 || f[c] === 65535; }); if (!bad) return; let k = -1; for (let i = firstBox; i < B.length; i++) if (movable(B[i]) && (k < 0 || Math.hypot(B[i].x - bad.x, B[i].z - bad.z) < Math.hypot(B[k].x - bad.x, B[k].z - bad.z))) k = i; if (k < 0) return; const g = B[k], q = P.findIndex((o, i) => i >= first && o.x === g.x && o.z === g.z && o.kind === g.kind); B.splice(k, 1); if (q >= 0) P.splice(q, 1); } };
  free([...spawns, ...gates, ...real], spawns[0], keep, first, boxes, firstBox, () => true, CITY_X, CITY_Z);
  // 城外：獨立亂數，不影響城區
  const W = outskirts(rng(seed * 97 + 11), SIZE), np = keep.length, nb = boxes.length; keep.push(...W.props); boxes.push(...W.boxes); for (const q of W.buildings) boxes.push({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, hx: (q.x1 - q.x0) / 2, hz: (q.z1 - q.z0) / 2, yaw: 0, y0: 0, y1: q.floors * 3.4 + 1, kind: 'building' });
  free([...STARTS, ...GATES, ...real, ...W.loot, ...W.arms], STARTS[0], keep, np, boxes, nb, b => !['building', 'shed', 'roof', 'wall', 'rail', 'tree', 'dock'].includes(b.kind)); buildings.push(...W.buildings);
  return { buildings, props: keep, boxes, spawns: STARTS, exits: GATES, loot: [...real, ...W.loot], sheds: W.sheds, trees: W.trees, arms: W.arms, fields: W.fields };
}

/** 第二輪布置：路邊棄車與靠牆雜物。用獨立亂數，不影響主平面圖；一律讓出車道中央與補給點 */
function dress(seed: number, buildings: Building[], props: Prop[], boxes: Box[], open: Spot[], loot: { x: number; z: number }[]) {
  const R = rng(seed * 31 + 5), add = (kind: PropKind, x: number, z: number, yaw: number) => { const [hx, hz, h] = SIZE[kind]; props.push({ kind, x, z, yaw, seed: Math.floor(R() * 1e6) }); boxes.push({ x, z, hx, hz, yaw, y0: 0, y1: h, kind }); };
  const free = (x: number, z: number, r: number, keepOut: number) => Math.abs(x) < CITY_X - 1 && Math.abs(z) < CITY_Z - 1 && open.every(s => Math.hypot(s.x - x, s.z - z) > keepOut) && loot.every(s => Math.hypot(s.x - x, s.z - z) > r + 1.1) && props.every(q => { const s = SIZE[q.kind], c = Math.cos(q.yaw), n = Math.sin(q.yaw), dx = x - q.x, dz = z - q.z; if (q.kind === 'canopy') return Math.abs(dx) > 7.5 || Math.abs(dz) > 6; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * n) - s[0]), Math.max(0, Math.abs(dx * n + dz * c) - s[1])) > r; });
  const wallGap = (x: number, z: number) => Math.min(...buildings.map(b => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1))));
  for (const x of [-12, 0, 12]) for (const z of [-15, 15]) for (const [dx, dz] of [[0, 0], [1.6, 0], [0, 1.6], [-1.6, 0], [0, -1.6]]) if (wallGap(x + dx, z + dz) > .6 && free(x + dx, z + dz, .7, 4)) { add('lamp', x + dx, z + dz, 0); break; }
  for (const [axis, lines, cross, half] of [['z', ROADS_X, ROADS_Z, CITY_Z], ['x', ROADS_Z, ROADS_X, CITY_X]] as const) for (const c of lines) for (const side of [-1, 1]) for (let t = -half + 8; t < half - 8; t += 6.4 + R() * 3) {
    if (cross.some(q => Math.abs(q - t) < 11) || R() > .5) continue; const off = c + side * (3.75 + (R() - .5) * .5), x = axis === 'z' ? off : t, z = axis === 'z' ? t : off; if (!free(x, z, 2.6, 12)) continue; add(R() < .78 ? 'car' : 'van', x, z, (axis === 'z' ? Math.PI / 2 : 0) + (R() < .5 ? Math.PI : 0) + (R() - .5) * .22);
  }
  for (const b of buildings) for (let s = 0; s < 4; s++) { const L = s % 2 ? b.z1 - b.z0 : b.x1 - b.x0, kindOf = () => { const u = R(); return u < .34 ? 'bin' : u < .56 ? 'drum' : u < .76 ? 'utility' : u < .84 ? 'sofa' : u < .92 ? 'crate' : 'stove'; };
    for (let t = 1.2 + R() * 4; t < L - 1.2; t += 3.4 + R() * 7) { const k = kindOf() as PropKind, d = SIZE[k][1] + .12 + (k === 'stove' ? .5 : 0), x = s === 0 ? b.x0 + t : s === 1 ? b.x1 + d : s === 2 ? b.x0 + t : b.x0 - d, z = s === 0 ? b.z1 + d : s === 2 ? b.z0 - d : b.z0 + t; if (wallGap(x, z) < d - .06 || !free(x, z, .55, 5)) continue; add(k, x, z, [0, Math.PI / 2, Math.PI, -Math.PI / 2][s] + (R() - .5) * (k === 'utility' ? .02 : .35)); } }
  for (const x of ROADS_X) for (let z = -72; z < 80; z += 34 + R() * 20) { const q = x + (R() < .5 ? -5.7 : 5.7); if (free(q, z, .8, 5)) add('hydrant', q, z, R() * 6); }
}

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
    if (feet < .6 && p.x < -CITY_X && deep(p.x, p.z)) { hit = true; const k = Math.sign(p.x - river(p.z)) || 1; for (let i = 0; i < 80 && deep(p.x, p.z); i++) p.x += k * .1; } // 河水太深，推回岸邊
    return hit;
  }
  /** 腳下支撐面高度 */
  floor(x: number, z: number, feet: number, r = .2) { let y = 0, g: number | undefined; for (const b of this.near(x, z)) { const t = b.base === undefined ? b.y1 : b.y1 + b.base - (g ??= base(x, z)); if (t > feet + .36 || t <= y) continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c - dz * s) < b.hx + r && Math.abs(dx * s + dz * c) < b.hz + r) y = t; } return y; }
  /** 線段與方塊最近交點，t 為 0–1；y 為世界高度 */
  ray(a: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, minH = 0): { t: number; box: Box; n: [number, number, number] } | null {
    let best: { t: number; box: Box; n: [number, number, number] } | null = null; this.seen.clear(); const L = Math.hypot(d.x, d.z), n = Math.max(1, Math.ceil(L / 4));
    for (let i = 0; i <= n; i++) { const X = a.x + d.x * i / n, Z = a.z + d.z * i / n; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { if ((u || v) && L < .5) continue; for (const b of this.near(X + u * 2.1, Z + v * 2.1)) { if (this.seen.has(b)) continue; this.seen.add(b); if (b.y1 < minH) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = a.x - b.x, dz = a.z - b.z, o = [dx * c - dz * s, a.y - (b.base ?? 0) - (b.y0 + b.y1) / 2, dx * s + dz * c], e = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], h = [b.hx, (b.y1 - b.y0) / 2, b.hz]; let t0 = 0, t1 = best?.t ?? 1, ax = -1, ok = true;
      for (let k = 0; k < 3 && ok; k++) { if (Math.abs(e[k]) < 1e-9) { if (Math.abs(o[k]) > h[k]) ok = false; continue; } const inv = 1 / e[k]; let p = (-h[k] - o[k]) * inv, q = (h[k] - o[k]) * inv; if (p > q) [p, q] = [q, p]; if (p > t0) { t0 = p; ax = k; } if (q < t1) t1 = q; if (t0 > t1) ok = false; }
      if (ok && ax >= 0) { const m = -Math.sign(e[ax]); best = { t: t0, box: b, n: ax === 1 ? [0, m, 0] : ax === 0 ? [m * c, 0, -m * s] : [m * s, 0, m * c] }; } } } }
    return best;
  }
  /** 視線是否暢通（只看高於 1.3 m 的遮蔽） */
  sees(ax: number, az: number, bx: number, bz: number, y = 1.4) { const ha = base(ax, az) + y, hb = base(bx, bz) + y; if (ha !== y || hb !== y) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 5); for (let i = 1; i < n; i++) { const t = i / n; if (base(ax + (bx - ax) * t, az + (bz - az) * t) > ha + (hb - ha) * t) return false; } } return !this.ray({ x: ax, y: ha, z: az }, { x: bx - ax, y: hb - ha, z: bz - az }); }
}

/** 1 m 導航格與流場：每個玩家一張到達距離表，怪物往數字小的方向走 */
export class Nav {
  readonly w: number; readonly h: number; readonly open: Uint8Array; private q: Int32Array;
  constructor(s: Solids, private hx = HALF_X, private hz = HALF_Z) { this.w = hx * 2; this.h = hz * 2; this.open = new Uint8Array(this.w * this.h); this.q = new Int32Array(this.w * this.h); for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const p = { x: i + .5 - hx, z: j + .5 - hz }; this.open[j * this.w + i] = s.push(p, .42) || Math.abs(p.x) > hx - .4 || Math.abs(p.z) > hz - .4 ? 0 : 1; } }
  cell(x: number, z: number) { const i = Math.floor(x + this.hx), j = Math.floor(z + this.hz); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  /** 最近可走的格 */
  snap(x: number, z: number) { for (let r = 0; r < 5; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const c = this.cell(x + i, z + j); if (c >= 0 && this.open[c]) return c; } return -1; }
  field(x: number, z: number, out = new Uint16Array(this.w * this.h)) {
    out.fill(65535); const s = this.snap(x, z); if (s < 0) return out; const q = this.q, W = this.w; let a = 0, b = 0; q[b++] = s; out[s] = 0;
    while (a < b) { const c = q[a++], d = out[c] + 1, i = c % W; for (const n of [i > 0 ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < out.length && this.open[n] && out[n] > d) { out[n] = d; q[b++] = n; } }
    return out;
  }
  /** 流場下降方向（八方向，避免斜切牆角） */
  dir(f: Uint16Array, x: number, z: number): [number, number] {
    const c = this.snap(x, z); if (c < 0) return [0, 0]; const W = this.w, i = c % W, j = (c - i) / W; let best = f[c], bx = 0, bz = 0; const o = (u: number, v: number) => i + u >= 0 && i + u < W && j + v >= 0 && j + v < this.h && !!this.open[(j + v) * W + i + u];
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { if (!u && !v || !o(u, v) || u && v && (!o(u, 0) || !o(0, v))) continue; const d = f[(j + v) * W + i + u] + (u && v ? .4 : 0); if (d < best) { best = d; bx = u; bz = v; } }
    if (!bx && !bz) return [0, 0]; const tx = i + bx + .5 - this.hx - x, tz = j + bz + .5 - this.hz - z, l = Math.hypot(tx, tz) || 1; return [tx / l, tz / l];
  }
}
