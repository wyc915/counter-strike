import { describe, expect, it } from 'vitest';
import { makeCity, SIZE } from '../src/core/city';
import { DIM } from '../src/core/dims';
import { styleOf } from '../src/core/furniture';
import { gap, out } from '../src/core/town';
import { onTop, stocked } from '../src/world/homely';
const city = makeCity(), at = (x: number, z: number) => { const s = city.sheds.find(q => gap(q, x, z) < 0); return s?.trade ?? s?.use ?? ''; };
/** 每種模型出現的地點 */
const where: Record<string, string[]> = {}, add = (n: string, p: string) => (where[n] ??= []).push(p);
for (const s of city.sheds) for (const d of s.decor) if (d.n) add(d.n, s.trade ?? s.use); for (const b of city.bits) add(b.n, ''); for (const p of city.props) { if (p.kind === 'rack') for (const i of stocked(p.seed)) add(i.n, 'rack'); for (const q of styleOf(p)?.parts ?? []) add(q[0], at(p.x, p.z)); for (const i of onTop(p)) add(i.n, at(p.x, p.z)); }
describe('後來補上的擺設', () => {
  it('模型包裡的家具與器物都有擺進場景', () => { /* 鐵捲門畫在建築外牆上、地毯另外鋪，不在這份資料裡 */ for (const n of Object.keys(DIM)) if (!n.startsWith('shutter') && n !== 'rug_a') expect(where[n]?.length ?? 0, n).toBeGreaterThan(0); });
  it('腳踏車、花箱與小矮人貼著住宅外牆，不會因為自己的牆而放不下', () => { for (const [n, k] of [['bike', 15], ['planterbox', 25], ['gnome', 10], ['hose', 10]] as const) expect(where[n].length, n).toBeGreaterThan(k); });
  it('公共場所的主題擺設各就各位', () => { for (const [n, p] of [['chandelier', 'hall'], ['bust', 'hall'], ['horsehead', 'hall'], ['coffeecart', 'hall'], ['coffeecart', 'ware'], ['film', 'school'], ['screen', 'school'], ['bust', 'school'], ['scope', 'school'], ['scope', 'hut'], ['win_p', 'hardware'], ['pad', 'sheriff'], ['lawnchair', 'motel']]) expect(where[n], `${n} → ${p}`).toContain(p); });
  it('人孔蓋不被東西壓住，壁燈貼著牆', () => { const L = city.bits.filter(b => b.n === 'manhole'); expect(L.length).toBeGreaterThan(15); for (const m of L) expect(city.boxes.some(b => b.y0 < 1 && Math.hypot(b.x - m.x, b.z - m.z) < .5 + Math.min(b.hx, b.hz)), `${m.x},${m.z}`).toBe(false); for (const b of city.bits.filter(q => q.n === 'wall_lamp')) expect(city.sheds.some(s => Math.abs(gap(s, b.x, b.z) - .115) < .02)).toBe(true); });
  it('新的大件沒有互相穿插', () => { const K = ['console', 'bust', 'horsehead', 'coffeecart', 'avcart', 'buoy'], big = city.props.filter(p => K.includes(p.kind)); expect(big.length).toBeGreaterThan(20); for (const p of big) { const [a, b] = SIZE[p.kind]; for (const e of [-1, 0, 1]) for (const g of [-1, 0, 1]) { const [x, z] = out(p, e * a * .9, g * b * .9); const bad = city.boxes.find(q => { if (q.x === p.x && q.z === p.z || q.y0 > 1 || q.kind === 'roof') return false; const c = Math.cos(q.yaw), n = Math.sin(q.yaw), dx = x - q.x, dz = z - q.z; return Math.abs(dx * c - dz * n) < q.hx - .02 && Math.abs(dx * n + dz * c) < q.hz - .02; }); expect(bad?.kind, `${p.kind} ${p.x},${p.z}`).toBeUndefined(); } } });
});
