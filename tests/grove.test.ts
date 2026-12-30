import { describe, expect, it } from 'vitest';
import { makeCity, Nav, Solids } from '../src/core/city';
import { saplings } from '../src/core/grove';
import { dirt, HALF_X, HALF_Z, river, tar } from '../src/core/land';
import { gap } from '../src/core/town';
import { canopy } from '../src/world/terrain';
const city = makeCity(), small = saplings(city), trunk = city.boxes.filter(b => b.kind === 'tree');
describe('補植的樹', () => {
  it('大樹增加一到三成，碰撞盒與樹一一對應', () => { expect(city.trees.length).toBeGreaterThan(1453 * 1.12); expect(city.trees.length).toBeLessThan(1453 * 1.3); expect(trunk.length).toBe(city.trees.length); });
  it('不長在路上、水裡或物資旁', () => {
    for (const t of city.trees) expect(Math.min(tar(t.x, t.z), dirt(t.x, t.z))).toBeGreaterThan(.9);
    for (const q of small) { expect(Math.min(tar(q.x, q.z), dirt(q.x, q.z))).toBeGreaterThan(1); expect(Math.abs(q.x)).toBeLessThan(HALF_X); expect(Math.abs(q.z)).toBeLessThan(HALF_Z); expect(Math.abs(q.x - river(q.z))).toBeGreaterThan(6); expect(Math.min(...city.loot.map(l => Math.hypot(l.x - q.x, l.z - q.z)))).toBeGreaterThan(2); expect(city.sheds.every(s => gap(s, q.x, q.z) > 1)).toBe(true); }
  });
  it('樹苗數量足夠且沒有碰撞', () => { expect(small.length).toBeGreaterThan(700); expect(small.length).toBeLessThan(2500); expect(new Set(small.map(q => q.kind)).size).toBe(3); });
  it('補植後所有出生點仍到得了所有出口與物資', () => { const nav = new Nav(new Solids(city.boxes)); for (const s of city.spawns) { const f = nav.field(s.x, s.z); for (const q of [...city.exits, ...city.loot]) { const c = nav.snap(q.x, q.z); expect(c).toBeGreaterThanOrEqual(0); expect(f[c]).not.toBe(65535); } } });
  it('樹下地面：針葉樹落針、闊葉樹落葉、樹根旁有苔蘚', () => { const { px, W } = canopy(city), at = (x: number, z: number) => [...px.subarray((Math.floor((z + HALF_Z) * 2) * W + Math.floor((x + HALF_X) * 2)) * 4).subarray(0, 3)]; for (const t of city.trees) { const [r, g, b] = at(t.x, t.z); expect(b).toBeGreaterThan(100); if (t.kind !== 'snag') expect(t.kind === 'pine' ? r : g).toBeGreaterThan(200); } });
});
