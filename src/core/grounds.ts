/** 屋外公共空間的陳設：鎮公所廣場、墓園、水塔、貨運場與學校。自成一組亂數，只加在空地上 */
import { type PropKind, rng } from './city';
import { base, tar } from './land';
import { overlap } from './place';
import { GRAVES, out, type Rect, WATERTOWER } from './town';
import type { Outskirts } from './wild';
const H = Math.PI / 2;
export function grounds(o: Outskirts, size: Record<PropKind, [number, number, number, number?]>, rails: (x: number, z: number) => number) {
  const R = rng(90417), miss = (globalThis as { FAIL?: unknown[] }).FAIL;
  /** 與別的東西隔開 gap 以上、不壓到物資才放 */
  const put = (kind: PropKind, x: number, z: number, yaw = 0, gap = .3, y = 0) => { const [hx, hz, h] = size[kind], b = { x, z, hx, hz, yaw, y0: y, y1: y + h, kind, base: base(x, z) }, r = Math.hypot(hx, hz), wide = { ...b, hx: hx + gap, hz: hz + gap };
    if (o.boxes.some(q => q.kind !== 'roof' && Math.abs(q.x - x) < r + 26 && Math.abs(q.z - z) < r + 26 && q.y0 < b.y1 && q.y1 > b.y0 && Math.hypot(q.x - x, q.z - z) < r + gap + Math.hypot(q.hx, q.hz) && overlap(wide, q)) || !y && [...o.loot, ...o.arms].some(q => { const c = Math.cos(yaw), s = Math.sin(yaw), dx = q.x - x, dz = q.z - z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - hx), Math.max(0, Math.abs(dx * s + dz * c) - hz)) < .75; })) { miss?.push(['grounds', 0, kind, +x.toFixed(1), +z.toFixed(1), 'occ']); return false; }
    o.boxes.push(b); o.props.push({ kind, x, z, yaw, seed: Math.floor(R() * 1e6), ...(y ? { y } : {}) }); return true; };
  const bit = (n: string, x: number, z: number, yaw = R() * 6.28, y = 0, lean = 0) => { o.bits.push({ n, x, z, y, yaw, lean }); };
  /** 以某塊地的局部座標擺放 */ const on = (l: Rect | { x: number; z: number; yaw: number }) => ({ put: (k: PropKind, u: number, v: number, yaw = 0, gap?: number, y?: number) => put(k, ...out(l, u, v), l.yaw + yaw, gap, y), bit: (n: string, u: number, v: number, yaw = R() * 6.28, y = 0, lean = 0) => bit(n, ...out(l, u, v), l.yaw + yaw, y, lean) });
  const BAGS = ['case_a', 'case_b', 'tote', 'basket'], luggage = (x: number, z: number, n: number, r: number) => { for (let k = 0; k < n; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (o.boxes.some(q => { if (q.y0 > 1) return false; const c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = X - q.x, dz = Z - q.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - q.hx), Math.max(0, Math.abs(dx * s + dz * c) - q.hz)) < .45; }) || [...o.loot, ...o.arms].some(q => Math.hypot(q.x - X, q.z - Z) < .9)) continue; bit(BAGS[Math.floor(R() * BAGS.length)], X, Z); } };
  // ── 鎮公所廣場 ──
  { const hall = { x: 45, z: 6, yaw: -.08 }, h = on(hall);
    // 南側中軸：創鎮紀念騎馬像，四周花圃
    if (h.put('plinth', .4, 15.4)) { h.bit('horse', .4, 15.4, 0, 1.5); for (const [u, v] of [[-2.7, 14.4], [3.5, 14.4], [-2.7, 17], [3.5, 17]]) h.put('flowerbed', u, v); h.bit('wreath', 1.2, 16.4); h.bit('wreath', .1, 16.5); }
    // 西南角的涼亭
    { const x = 35.6, z = 22.4; let ok = true; const P = Array.from({ length: 8 }, (_, k) => { const a = (k + .5) / 8 * Math.PI * 2; return [x + Math.cos(a) * 2.35, z - Math.sin(a) * 2.35, a] as const; }); if (o.boxes.some(q => q.y0 < 2 && Math.hypot(q.x - x, q.z - z) < 2.7 + Math.min(q.hx, q.hz))) ok = false; if (ok) { P.forEach(([X, Z]) => put('gazebopost', X, Z, 0, 0)); bit('gazebo', x, z, 0); bit('stool_b', x + .8, z - .5); bit('lantern', x - .9, z + .6, 1, .12); bit('case_a', x - 1.2, z - .7, .6, .12); } else miss?.push(['grounds', 0, 'gazebo', x, z, 'occ']); }
    // 北側：撤離登記站，排隊護欄通往帳棚，沿路是丟下的行李
    const desk = { x: 51.2, z: -4.2, yaw: -.08 }, d = on(desk); if ([[-1.9, -1.4], [1.9, -1.4], [-1.9, 1.4], [1.9, 1.4]].map(([u, v]) => d.put('awningpole', u, v, 0, .02)).every(Boolean)) d.bit('awning', 0, 0, 0); for (const u of [-.62, 0, .62]) d.put('foldtable', u, .1, 0, .01); d.bit('megaphone', -.6, .1, .4, .46); d.bit('clipboard', .1, .15, .3, .45); d.bit('laptop', .62, .05, Math.PI, .45); d.bit('stool_b', -.4, .95); d.bit('stool_b', .7, 1.0); d.put('noticeboard', 3.4, 1.2, 0, .1);
    for (const v of [-1.05, 1.0]) for (let k = 0; k < 3; k++) d.put('queue', -3.3 - k * 2.12, v, (R() - .5) * .05, .01); d.put('queue', 3.2, -1.6, 1.1, .05); luggage(48, -8.2, 13, 3.6); luggage(56, -5, 8, 2.6); luggage(41, -6.4, 9, 2.6); luggage(57, 11.4, 14, 2.4);
    for (const [x, z] of [[57.4, 2.2], [57.6, 15.6], [28.2, 16.4], [35.4, -8.6], [45, -10.6]]) put('flowerbed', x, z, R() * 6, .4); put('noticeboard', 31.4, 9.4, H + .1, .1); for (const [x, z] of [[55.6, 6.4], [37.6, -11.4]]) put('queue', x, z, R() * 6, .2); }
  // ── 墓園 ──
  { put('tomb', -45.1, 104.5, GRAVES.yaw, .1) || put('tomb', -44.7, 104.9, GRAVES.yaw, .05);
    // 南、東兩個缺口是石柱大門，西邊的鐵門還鎖著
    for (const [x, z, a] of [[-43.2, 119.15, 0], [-23.4, 115.2, H]] as const) { const l = on({ x, z, yaw: GRAVES.yaw + a }); for (const e of [-1, 1]) l.put('gatepost', e * 1.2, 0, 0, 0); } put('irongate', -48.75, 108.75, GRAVES.yaw + H, .0);
    if (put('plinth_s', -25.7, 110.4, GRAVES.yaw + Math.PI, .2)) put('statue', -25.7, 110.4, GRAVES.yaw + Math.PI, 0, .71);
    // 剛挖開的墳：土堆、棺木與鏟子
    const dug = { x: -31.9, z: 111.4, yaw: GRAVES.yaw }, q = on(dug); q.bit('pit', 0, .2, 0); if (q.put('mound', 1.25, .2, 0, .05)) { q.bit('spade', 1.2, .9, .6, .3, .25); q.bit('lantern', -.9, 1.3); } q.put('coffin', -1.45, .3, .18, .05);
    for (const p of o.props) if (p.kind === 'grave' && R() < .55) { const [x, z] = out(p, (R() - .5) * .3, .34); bit(R() < .7 ? 'graveflowers' : 'wreath', x, z, p.yaw); } }
  // ── 水塔 ──
  { const W = WATERTOWER, t = on({ ...W, yaw: .4 }); for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { t.put('fence', k * 4, s * 6.1, 0, 0); if (!(s > 0 && !k)) t.put('fence', s * 6.1, k * 4, H, 0); } t.put('ctrlbox', -2.2, -4.2, 0, .1); t.put('valves', .6, -4.2, 0, .1); t.put('pipes', -4.3, .4, H, .2); t.put('pallets', 3.9, -4.3, .1, .2); t.put('drums', -4, 4.2, .2, .2); t.bit('toolbox', -1.1, -4.3); t.bit('crowbar', 1.9, -3.9); t.bit('ladder', -3.1, -4.6, .3); t.bit('trashcan', 4.8, 4.6); }
  // ── 貨運場 ──
  { const x = 160.8, z = -7.4; if (put('craneleg', x - 8.4, z, 0, .1) && put('craneleg', x + 8.7, z, 0, .1)) { bit('crane', x + .15, z, 0); put('container', x - 1.9, z, H + .1, 0, 5.75); }
    for (const [k, X, Z, a] of [['reel', 153.4, 3.4, .4], ['reel', 154.6, 4.6, 1.2], ['tyrestack', 157.8, 8.6, 0], ['tyrestack', 158.6, 9, 0], ['tyrestack', 158.1, 9.5, 0], ['forklift', 163.4, 8.6, .6], ['pallet', 166.6, 11.6, .2], ['pallets', 165, 13.4, 1], ['pallet', 168.8, 4.2, .1], ['pipes', 157.6, 15.8, .2], ['pipes', 158, 17, .16], ['drums', 163, 17.2, .3], ['drums', 164.7, 17.9, 1.1], ['bricks', 153.6, 10.4, .2], ['cements', 153.8, 12.2, .1], ['lumber', 160.6, 21, .1], ['tyrestack', 169.6, 21.6, 0], ['tyrestack', 170.4, 22, 0], ['waterstack', 170.2, -2.4, .3], ['pallet', 176, 46.6, .2], ['pallets', 178, 47.6, .7], ['drums', 166.4, 56, .2], ['reel', 176.4, 53.4, .9], ['tyrestack', 176.6, 62, 0], ['tyrestack', 177.4, 62.6, 0], ['forklift', 166, 62.4, 1.3], ['pallet', 178, 57, 0], ['pipes', 158.6, 57.4, .1], ['pallet', 143.8, 20.6, .3], ['pallets', 136.6, -10.4, .2], ['drums', 137, 4, .4], ['tyrestack', 137.6, -2.6, 0], ['reel', 137.4, 12, .3], ['bricks', 141.6, 46.4, .1], ['cements', 141.8, 48.4, .2], ['forklift', 141, 66, 2]] as [PropKind, number, number, number][]) if (rails(X, Z) > 2.6 && tar(X, Z) > 1.6) put(k, X, Z, a, .15); else miss?.push(['grounds', 0, k, X, Z, 'road']);
    for (const [n, X, Z] of [['gas', 162.2, 10], ['toolbox', 159.6, 8.2], ['crowbar', 156.4, 4.6], ['cutters', 164.8, 3.8], ['cement', 154.9, 12.6], ['trashcan', 167.8, 9.4], ['binblue', 171.6, 58]] as const) bit(n, X, Z); }
  // ── 學校 ──
  { const s = on({ x: 100, z: 118, yaw: -.16 }); for (const u of [-14.5, 11.5]) s.put('bikerack', u, 9.6, 0, .1); s.put('noticeboard', 6.6, 9.8, 0, .1); s.put('schoolsign', -6.6, 10.6, 0, .1); s.bit('bike', 12, 9.4, H + .1);
    const c = on({ x: 113.2, z: 106.4, yaw: -.16 }); c.bit('court', 0, 0, 0); c.put('hoop', 5.1, 0, -H, .05); c.bit('ball', 1.4, 1.6); c.bit('ball', 3.6, -2.4); c.put('settle', -5.7, .6, H, .05); s.put('picnic', -6.2, -11.4, .1, .3); s.put('picnic', -10.6, -12.2, -.3, .3); s.put('picnic', -2.6, -14.2, .4, .3); s.bit('trashcan', -8.3, -10.2); s.bit('case_b', -5, -10); s.bit('basket', -6.2, -11.4, .4, .77); s.put('bikerack', -14, -9.6, 0, .1); }
}
