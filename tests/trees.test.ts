import { describe, expect, it } from 'vitest';
import { makeCity } from '../src/core/city';
import { gap, out } from '../src/core/town';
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
  it('常春藤貼著牆外側，不擋門窗，數量適度', () => {
    const H = [...city.buildings, ...city.sheds], V = [...climbers(city).values()], P = V.flatMap(v => v.F.p), cards = P.length / 12; expect(cards).toBeGreaterThan(4000); expect(cards).toBeLessThan(30000);
    const holes = city.sheds.flatMap(s => s.holes.map(h => { const g = h.side < 2 ? 1 : -1, N = g * (h.side % 2 ? s.w : s.d) / 2, [x, z] = h.side % 2 ? out(s, N, h.at) : out(s, h.at, N), [a, b] = h.side % 2 ? out(s, N + g, h.at) : out(s, h.at, N + g); return { x, z, w: h.w, nx: a - x, nz: b - z }; }));
    for (let i = 0; i < P.length; i += 12) { const x = P[i], z = P[i + 2]; expect(Math.min(...H.map(h => Math.abs(gap(h, x, z))))).toBeLessThan(1); }
    for (const { T } of V) for (let i = 0; i < T.p.length; i += 12) { const x = T.p[i], z = T.p[i + 2]; expect(holes.some(h => { const dx = x - h.x, dz = z - h.z, d = dx * h.nx + dz * h.nz; return d > -.03 && d < .1 && Math.abs(dx * h.nz - dz * h.nx) < h.w / 2 - .05; }), `${x},${z}`).toBe(false); }
    const low = [...climbers(city, false).values()].reduce((a, v) => a + v.F.p.length, 0); expect(low).toBeLessThan(P.length * .7);
  });
});
