/** 生活感：家具上、貨架上與屋裡屋外的日用品。只負責畫面，不影響碰撞；擺放由亂數種子決定，每次都一樣 */
import { type City, ground, type Prop, rng } from '../core/city';
import { DIM, STYLES, styleOf, type Top } from '../core/furniture';
import { gap, out } from '../core/town';
import type { Shed } from '../core/wild';
import type { Stream } from './stream';
/** 相對於家具中心的位置；x 沿寬、z 朝正面 */
export interface Item { n: string; x: number; y: number; z: number; yaw: number; s?: number }
type RNG = () => number;
/** 每種家具上會出現什麼、大約幾件 */
const MENU: Record<string, [number, string[]]> = {
  dresser: [4, ['photo', 'vase', 'mantel', 'alarm', 'notebook', 'plant_b', 'oillamp', 'desklamp', 'boombox', 'photo', 'baseball', 'smokes']], nightstand: [2, ['alarm', 'notebook', 'smokes', 'cup', 'oillamp', 'photo']], coffee: [4, ['cup', 'notebook', 'smokes', 'bottle_a', 'chess', 'plant_b', 'teapot', 'cup']],
  table: [7, ['plate', 'cup', 'plate', 'cup', 'plate', 'pitcher', 'teapot', 'beans', 'bottle_b', 'board', 'sardine', 'milk', 'thermos', 'tomato']], cabinet: [6, ['microwave', 'pot_b', 'board', 'cleaner_b', 'pitcher', 'thermos', 'cup', 'plate', 'kettle', 'beans', 'tomato', 'milk', 'plant_b']], range: [2, ['pan', 'pot_a', 'pot_b', 'kettle']],
  hutch: [3, ['plate', 'cup', 'teapot', 'pitcher', 'cup', 'sardine', 'tomato', 'beans']], desk: [5, ['laptop', 'desklamp', 'notebook', 'cup', 'transceiver', 'photo', 'smokes', 'notebook']], wardrobe: [1, ['basket', 'pillow', 'tote', 'toolbox']], fridge: [1, ['basket', 'boombox', 'pot_b', 'notebook']], tv: [1, ['notebook', 'smokes', 'sardine']],
  toolcart: [4, ['toolbox', 'cleaner_d', 'spray', 'oil', 'gloves', 'hatchet']], barrel: [1, ['bottle_a', 'bottle_b', 'oillamp', 'cup']], patio: [3, ['cup', 'bottle_a', 'plate', 'watercan']], settle: [1, ['pillow', 'basket', 'gloves', 'pot']], cooler: [5, ['milk', 'bottle_a', 'bottle_b', 'milk', 'bottle_a']], counter: [6, ['smokes', 'notebook', 'cup', 'sardine']],
  roundtable: [6, ['plate', 'cup', 'bottle_a', 'lantern', 'sardine', 'beans', 'thermos', 'cup', 'binoc']], bedframe: [0, []], chest_a: [1, ['lantern', 'basket', 'notebook', 'firstaid']], chest_b: [2, ['lantern', 'toolbox', 'notebook', 'pillow']], ammocase: [2, ['firstaid', 'notebook', 'ammobox', 'tape', 'thermos']], altar: [0, []], console: [3, ['vase', 'photo', 'mantel', 'oillamp', 'notebook', 'plant_b']], drawers: [5, ['oil', 'spray', 'toolbox', 'gloves', 'meter', 'cleaner_d']], foldtable: [2, ['cup', 'clipboard', 'thermos', 'notebook']], cubby: [3, ['basket', 'notebook', 'photo']],
  workbench: [7, ['toolbox', 'vice', 'oil', 'gloves', 'spray', 'meter', 'hatchet', 'cup', 'cleaner_d', 'notebook', 'clipboard']],
  /* 各行業的貨架與櫃臺 */ grocery: [8, ['beans', 'tomato', 'beans', 'tomato', 'milk', 'sardine', 'cleaner_a', 'cleaner_c']], pharmacy: [7, ['cleaner_a', 'cleaner_b', 'firstaid', 'cleaner_c', 'cleaner_b', 'gloves']], hardware: [6, ['cleaner_d', 'spray', 'oil', 'cleaner_d', 'gloves', 'toolbox', 'hatchet', 'vice', 'pot']], saloon: [8, ['bottle_a', 'bottle_b', 'bottle_a', 'cup', 'pitcher']], diner: [6, ['plate', 'cup', 'pot_a', 'pitcher', 'beans', 'plate']], gas: [7, ['oil', 'beans', 'tomato', 'cleaner_c', 'oil', 'sardine']], stock: [3, ['tote', 'cleaner_c', 'toolbox', 'basket', 'cleaner_d', 'bottlecrate']],
};
/** 後來才加的小東西：另外抽，不動原本的擺法 */
const MORE: Record<string, [number, string]> = { table: [.35, 'candle'], nightstand: [.2, 'candle'], dresser: [.15, 'candle'], roundtable: [.6, 'candle'], desk: [.9, 'pad'], foldtable: [.3, 'pad'], workbench: [.8, 'wrench'], toolcart: [.6, 'wrench'], console: [1, 'candle'] };
/** 平放時高度不同的東西 */
const FLAT = new Set(['hatchet', 'wrench', 'crowbar', 'cutters']);
const dim = (n: string): [number, number, number] => { const [w, h, d] = DIM[n]; return FLAT.has(n) ? [h, w, d] : [w, h, d]; };
/** 在一個平面上隨意放 count 件：不超出邊緣、不互相重疊、不頂到上一層 */
function scatter(T: Top, count: number, menu: string[], R: RNG, used: [number, number, number, number][] = []): Item[] {
  const [y, w, z0, z1, room] = T, o: Item[] = []; for (let k = 0; k < count * 5 && o.length < count; k++) { const n = menu[Math.floor(R() * menu.length)], [a, h, b] = dim(n); if (h > room - .01) continue; const yaw = (R() - .5) * (a > .4 ? .12 : .7), c = Math.abs(Math.cos(yaw)), q = Math.abs(Math.sin(yaw)), hx = (a * c + b * q) / 2, hz = (a * q + b * c) / 2, sx = w - hx, sz = (z1 - z0) / 2 - hz; if (sx < 0 || sz < 0) continue; const x = (R() * 2 - 1) * sx, z = (z0 + z1) / 2 + (R() * 2 - 1) * sz; if (used.some(u => Math.abs(x - u[0]) < hx + u[2] + .012 && Math.abs(z - u[1]) < hz + u[3] + .012)) continue; used.push([x, z, hx, hz]); o.push({ n, x, y, z, yaw }); } return o;
}
/** 書架一層：一排排的書，空檔塞別的 */
function books([y, w, z0, z1, room]: Top, R: RNG): Item[] { const [bw, bh, bd] = DIM.books, s = Math.min((room - .012) / bh, 1), o: Item[] = []; if (s < .6) return o; let x = -w; const L = bw * s; while (x + L <= w + .001) { if (R() < .74) o.push({ n: 'books', x: x + L / 2, y, z: (z0 + z1) / 2 - Math.max(0, (z1 - z0 - bd * s) / 2) * .6, yaw: 0, s }); else o.push(...scatter([y, L / 2 - .01, z0, z1, room], 1, ['photo', 'cup', 'baseball', 'smokes', 'alarm', 'duck'], R).map(i => ({ ...i, x: i.x + x + L / 2 }))); x += L + .012 + R() * .03; } return o; }
/** 這件家具上的東西。place 為所在店面的行業，沒有就是住家 */
export function onTop(p: Pick<Prop, 'kind' | 'seed'>, place = '', back = false): Item[] {
  const s = styleOf(p); if (!s?.tops.length) return []; const R = rng(p.seed + 41), shop = p.kind === 'shelfs' || p.kind === 'counter' && place === 'saloon'; if (p.kind === 'bookcase') return s.tops.flatMap(t => t[4] > .15 ? t[4] > 1 || t === s.tops[s.tops.length - 1] ? scatter(t, 1, ['basket', 'mantel', 'vase', 'oillamp'], R) : books(t, R) : []);
  const [n, menu] = MENU[p.kind === 'shelfs' ? back || !MENU[place] ? 'stock' : place : shop ? place : p.kind] ?? [0, []], used: [number, number, number, number][] = [], o: Item[] = []; if (!n) return [];
  /* 收銀機 */ if (p.kind === 'counter' && p.seed % 2) { const [w, , d] = DIM.till, x = p.seed % 4 > 1 ? .9 : -.9; used.push([x, 0, w / 2, d / 2]); o.push({ n: 'till', x, y: s.tops[0][0], z: -.02, yaw: 0 }); }
  s.tops.forEach((t, i) => { const few = p.kind === 'shelfs' || p.kind === 'cooler' ? .35 + R() * .8 : p.kind === 'hutch' ? 1 : i ? .7 : .55 + R() * .6; o.push(...scatter(t, Math.max(p.kind === 'fridge' || p.kind === 'wardrobe' || p.kind === 'tv' || p.kind === 'settle' ? Math.round(R()) : 1, Math.round(n * few)), menu, R, i ? [] : used)); });
  const E = rng(p.seed + 977), [chance, extra] = MORE[p.kind] ?? [0, '']; if (E() < chance) for (let k = 0; k < 6; k++) { const q = scatter(s.tops[0], 1, [extra], E, used); if (q.length) { o.push(...q); break; } } return o;
}
/** 家具本體 */
export function furnishings(p: Prop, y: number, far: Pick<Stream, 'add'>, tilt: [number, number] = [0, 0]) { const c = Math.cos(p.yaw), n = Math.sin(p.yaw), t = .82 + rng(p.seed + 3)() * .3; for (const [m, x = 0, h = 0, z = 0, turn = 0] of styleOf(p)!.parts) far.add(m, p.x + x * c + z * n, y + h, p.z - x * n + z * c, p.yaw + turn, 1, 0, 0, tilt[0], tilt[1], t); }
/** 貨架（四公尺長的角鋼架）三層棚板上的貨 */
export const RACK: Top[] = [[.442, 1.82, -.40, .40, .72], [1.342, 1.82, -.40, .40, .66], [2.192, 1.82, -.40, .40, .8]];
const GOODS = ['tote', 'cement', 'cement', 'compost', 'toolbox', 'bottlecrate', 'case_a', 'case_b', 'toolchest', 'tote', 'gas', 'bucket', 'basket', 'powerbox'];
export const stocked = (seed: number): Item[] => { const R = rng(seed + 57); return RACK.flatMap(t => scatter(t, 3 + Math.floor(R() * 4), GOODS, R)); };
/** 全鎮的日用品 */
export function homely(city: City, near: Pick<Stream, 'add'>) {
  const put = (i: Item, p: { x: number; z: number; yaw: number }, y: number) => { const c = Math.cos(p.yaw), n = Math.sin(p.yaw), flat = FLAT.has(i.n); near.add(i.n, p.x + i.x * c + i.z * n, y + i.y + (flat ? DIM[i.n][0] / 2 : 0), p.z - i.x * n + i.z * c, p.yaw + i.yaw, i.s ?? 1, 0, 0, 0, flat ? Math.PI / 2 : 0, .92); };
  const at = new Map<number, Shed[]>(); for (const s of city.sheds) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = (Math.floor(s.x / 16) + i) * 4096 + Math.floor(s.z / 16) + j; at.set(k, [...at.get(k) ?? [], s]); }
  for (const p of city.props) { if (p.kind === 'rack') { for (const i of stocked(p.seed)) put(i, p, ground(p.x, p.z)); continue; } if (!(p.kind in STYLES)) continue; const s = at.get(Math.floor(p.x / 16) * 4096 + Math.floor(p.z / 16))?.find(q => gap(q, p.x, p.z) < 0), y = ground(p.x, p.z); let back = false; if (s?.trade) { const r = s.rooms.find(q => q.use === 'kitchen'), c = Math.cos(s.yaw), n = Math.sin(s.yaw), v = (p.x - s.x) * n + (p.z - s.z) * c; back = !!r && v > r.v0 && v < r.v1; } /* 花箱裡早就沒人照顧的雜草 */ if (p.kind === 'flowerbox') { const E = rng(p.seed + 5); for (const x of [-.42, -.14, .15, .41]) if (E() < .8) { const c = Math.cos(p.yaw), n = Math.sin(p.yaw); near.add('weed', p.x + x * c, y + .34, p.z - x * n, E() * 6.28, .45 + E() * .35, 0, 0, 0, 0, .8 + E() * .3); } } for (const i of onTop(p, s?.trade ?? (s?.use === 'gas' ? 'gas' : ''), back)) put(i, p, y); }
  for (const s of city.sheds) for (const d of s.decor) if (d.k === 'thing') { const [x, z] = out(s, d.u, d.v), R = rng(s.seed + Math.round(d.u * 77 + d.v * 31)); near.add(d.n!, x, ground(x, z) + (d.y ?? 0), z, s.yaw + d.yaw, d.w, 0, 0, -(d.lean ?? 0), 0, .85 + R() * .2); }
}
