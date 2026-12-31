import { describe, expect, it } from 'vitest';
import { makeCity, Nav, SIZE, Solids } from '../src/core/city';
import { porch } from '../src/core/rooms';
import { shelter, toShelter, yards } from '../src/core/shops';
import { gap, into, LOTS, out } from '../src/core/town';
import { tar } from '../src/core/land';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), flow = nav.field(city.spawns[0].x, city.spawns[0].z), shops = city.sheds.filter(s => s.kind === 'shop'), NEW = ['hedge', 'firewood', 'stonewall', 'camper'];
const reach = (x: number, z: number) => { let m = 65535; for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) m = Math.min(m, flow[nav.cell(x + dx, z + dz)]); return m; };
describe('開放的商店、補給與掩體', () => {
  it('10 間可進入的店與公共建築，每道門都走得通', () => { expect(shops.length).toBe(10); expect(new Set(shops.map(s => s.trade)).size).toBe(10);
    for (const s of shops) { expect(reach(s.x, s.z)).toBeLessThan(65535); const doors = s.holes.filter(h => !h.y0); expect(doors.length).toBe(s.trade === 'school' || s.trade === 'garage' ? 3 : 2); for (const h of doors) { const g = h.side < 2 ? 1 : -1; for (const k of [-1.3, 0, 1.3]) { const [x, z] = h.side % 2 ? out(s, g * (s.w / 2 + k), h.at) : out(s, h.at, g * (s.d / 2 + k)); expect(reach(x, z)).toBeLessThan(65535); expect(solids.push({ x, z }, .42), `${s.trade} 門口 ${k}`).toBe(false); } } } });
  it('隔間多的公共建築，每個房間都走得到', () => { for (const s of shops) { if (s.trade !== 'school' && s.trade !== 'hall') continue; let open = 0; for (let x = Math.floor(s.x - 26) + .5; x < s.x + 26; x++) for (let z = Math.floor(s.z - 26) + .5; z < s.z + 26; z++) { if (gap(s, x, z) > -.3) continue; const c = nav.cell(x, z); if (nav.open[c]) { open++; expect(flow[c], `${s.trade} ${x},${z}`).toBeLessThan(65535); } } expect(open).toBeGreaterThan(s.trade === 'school' ? 250 : 70); } });
  it('店面與樓上的外牆沒有重疊，樓上仍是實心', () => { for (const s of shops) { const b = city.buildings.find(q => q.x === s.x && q.z === s.z)!, box = city.boxes.find(q => q.kind === 'building' && q.x === b.x && q.z === b.z)!; expect(b.open).toBe(s.trade); expect(box.y0).toBeCloseTo(s.h); expect(box.y1).toBeGreaterThan(5.5); } });
  it('每棟能進去的房舍都有拿得到的補給', () => { for (const s of city.sheds) { const l = [...city.loot, ...city.arms].filter(q => gap(s, q.x, q.z) < 0); expect(l.length, `${s.kind} ${s.x},${s.z}`).toBeGreaterThan(0); expect(l.some(q => reach(q.x, q.z) < 65535)).toBe(true); } });
  it('住宅區幾乎處處都有掩體', () => { const list = city.boxes.filter(shelter), d = yards().map(([x, z]) => toShelter(list, x, z)); expect(d.filter(v => v > 6).length / d.length).toBeLessThan(.06); });
  it('新增的掩體不壓路、不碰房舍、不擋門口', () => { for (const p of city.props) { if (!NEW.includes(p.kind)) continue; const [a, b] = SIZE[p.kind]; for (const i of [-1, 0, 1]) { const [x, z] = out(p, i * a, 0); expect(tar(x, z), p.kind).toBeGreaterThan(b); expect(LOTS.every(l => gap(l, x, z) > b + .5), p.kind).toBe(true); }
    for (const s of city.sheds) { if (s.kind !== 'house') continue; const [u, v] = into(s, p.x, p.z), g = s.front ? -1 : 1, h = s.holes.find(q => !q.y0 && q.side === s.front), P = porch(s); if (h) expect(Math.abs(u - h.at) < 1 && g * v > 0 && g * v - s.d / 2 < (P ? P.d : 0) + 2, p.kind).toBe(false); } } });
});
