import { describe, expect, it } from 'vitest';
import { makeCity } from '../src/core/city';
import { ground, tar } from '../src/core/land';
import { into, out } from '../src/core/town';
import { NEON } from '../src/world/signs';
const city = makeCity(), garages = city.sheds.filter(s => s.garage);
describe('住宅外型與地標設施', () => {
  it('住宅有平房、兩層樓與車庫的變化', () => {
    const homes = city.sheds.filter(s => s.kind === 'house'), tall = homes.filter(s => s.up).length;
    expect(tall).toBeGreaterThan(homes.length * .25); expect(tall).toBeLessThan(homes.length * .7); expect(garages.length).toBeGreaterThan(15);
  });
  it('車庫不壓路、不擋門窗，也不和其他房舍重疊', () => {
    for (const s of garages) { const g = s.garage!; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const [x, z] = out(g, i * g.w / 2, j * g.d / 2); expect(tar(x, z)).toBeGreaterThan(1); for (const o of city.sheds) { if (o === s) continue; const [u, v] = into(o, x, z); expect(Math.abs(u) < o.w / 2 && Math.abs(v) < o.d / 2).toBe(false); } }
      const [gu, gv] = into(s, g.x, g.z), side = gu > 0 ? 1 : 3; for (const h of s.holes) if (h.side === side) expect(Math.abs(h.at - gv)).toBeGreaterThan(g.d / 2); }
  });
  it('每條車道都接到街邊，路上沒有樹', () => {
    expect(city.drives.length).toBeGreaterThan(25);
    for (const [ax, az, bx, bz] of city.drives) { expect(tar(bx, bz)).toBeLessThan(.2); const L = Math.hypot(bx - ax, bz - az); for (let k = 0; k <= L; k += .5) { const x = ax + (bx - ax) * k / L, z = az + (bz - az) * k / L; expect(city.boxes.some(b => b.kind === 'tree' && Math.hypot(b.x - x, b.z - z) < 1)).toBe(false); expect(Math.abs(ground(x, z) - ground(ax, az))).toBeLessThan(1.2); } }
  });
  it('各地標的設施都放進去了', () => {
    const kinds = new Set(city.props.map(p => p.kind));
    for (const k of ['burner', 'conveyor', 'lumber', 'sawdust', 'sawbench', 'burnbarrel', 'hesco', 'flag', 'dish', 'fueltank', 'radio', 'windpump', 'trough', 'wagon', 'scarecrow', 'slide', 'climber', 'seesaw', 'bleacher'] as const) expect(kinds.has(k), k).toBe(true);
  });
  it('補給都拿得到，商店招牌沒有旅館', () => {
    for (const l of [...city.loot, ...city.arms]) expect(city.boxes.some(b => b.y0 < 1 && b.kind !== 'shed' && Math.abs(b.x - l.x) < b.hx * .5 && Math.abs(b.z - l.z) < b.hz * .5 && b.y1 > 1.2)).toBe(false);
    for (const [name] of NEON) expect(name).not.toMatch(/HOTEL|MOTEL|VACANCY/);
  });
});
