import { describe, expect, it } from 'vitest';
import { makeCity } from '../src/core/city';
import { gap } from '../src/core/town';
import { climbers, SPECIES, species } from '../src/world/trees';
const city = makeCity();
describe('樹種', () => {
  it('十四款以上的造型，面數與尺寸合理，圖集座標不越界', () => {
    expect(SPECIES.length).toBeGreaterThanOrEqual(14); expect(new Set(SPECIES.map(s => s.bark)).size).toBe(4);
    for (const q of SPECIES) { const t = q.make(); expect((t.T.i.length + t.F.i.length) / 3).toBeLessThan(5000); expect(t.H).toBeGreaterThan(5); expect(t.H).toBeLessThan(20); expect(t.W / 2).toBeLessThan(7.5); expect(t.F.u.every(v => v >= 0 && v <= 1)).toBe(true); expect([...t.T.p, ...t.F.p].every(Number.isFinite)).toBe(true); }
  });
  it('每一款都種得到，同一棵樹每次都是同一款', () => {
    const n = new Map<string, number>(); for (const t of city.trees) { const s = species(t.kind, t.x, t.z, t.yaw); expect(species(t.kind, t.x, t.z, t.yaw)).toBe(s); n.set(s, (n.get(s) ?? 0) + 1); }
    for (const q of SPECIES) expect(n.get(q.name) ?? 0, q.name).toBeGreaterThan(10); expect(n.size).toBe(SPECIES.length);
  });
  it('常春藤貼著牆外側，不擋門', () => {
    const H = [...city.buildings, ...city.sheds]; let k = 0;
    for (const F of climbers(city).values()) for (let i = 0; i < F.p.length; i += 9) { const x = F.p[i], z = F.p[i + 2]; k++; expect(Math.min(...H.map(h => Math.abs(gap(h, x, z))))).toBeLessThan(.6); }
    expect(k).toBeGreaterThan(300);
  });
});
