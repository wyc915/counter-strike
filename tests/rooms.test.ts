import { describe, expect, it } from 'vitest';
import { makeCity, Nav, SIZE, Solids } from '../src/core/city';
import { styleOf } from '../src/core/furniture';
import { indoors } from '../src/core/rooms';
import { into } from '../src/core/town';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), flow = nav.field(city.spawns[0].x, city.spawns[0].z), homes = city.sheds.filter(s => s.kind === 'house'), within = (s: typeof homes[0], x: number, z: number) => { const [u, v] = into(s, x, z); return Math.abs(u) < s.w / 2 && Math.abs(v) < s.d / 2; };
describe('室內隔間與家具', () => {
  it('每棟住宅都有足夠的家具，幾乎都有獨立臥室', () => { for (const s of homes) expect(city.props.filter(p => within(s, p.x, p.z)).length, `${s.x},${s.z}`).toBeGreaterThanOrEqual(8); expect(homes.filter(s => s.inner.length).length).toBeGreaterThan(homes.length * .9); });
  it('屋內沒有怪物走不到的死角', () => { for (const s of city.sheds) for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) { const x = Math.floor(s.x) + i + .5, z = Math.floor(s.z) + j + .5; if (!within(s, x, z)) continue; const c = nav.cell(x, z); if (nav.open[c]) expect(flow[c], `${s.kind} ${x},${z}`).toBeLessThan(65535); } });
  it('家具不穿牆，也不擋住門口', () => { for (const s of homes) for (const p of city.props) { if (!within(s, p.x, p.z)) continue; const [u, v] = into(s, p.x, p.z), [a, b] = styleOf(p)?.size ?? SIZE[p.kind], q = Math.abs(Math.sin(p.yaw - s.yaw)) > .5, x = q ? b : a, z = q ? a : b; expect(Math.abs(u) + x, p.kind).toBeLessThan(s.w / 2 - .2); expect(Math.abs(v) + z, p.kind).toBeLessThan(s.d / 2 - .2);
    for (const [wx, wz, hx, hz] of s.inner) expect(Math.abs(u - wx) < x + hx - .02 && Math.abs(v - wz) < z + hz - .02, `${p.kind} 卡在隔間牆`).toBe(false); for (const h of s.holes) { if (h.y0) continue; const ns = h.side % 2 === 0, g = h.side < 2 ? 1 : -1, n = (ns ? s.d : s.w) / 2 - (ns ? v : u) * g - (ns ? z : x), t = Math.abs((ns ? u : v) - h.at) - (ns ? x : z); expect(n < 1.2 && t < h.w / 2, `${p.kind} 擋住門口`).toBe(false); } } });
  it('屋內與門廊算室內，院子不算', () => { const s = homes[0]; expect(indoors(s, s.x, s.z)).toBe(true); expect(indoors(s, s.x + 12, s.z + 12)).toBe(false); });
  it('重新產生的城鎮完全一樣', () => { const b = makeCity(); expect(b.props).toEqual(city.props); expect(b.sheds).toEqual(city.sheds); }, 20000);
});
