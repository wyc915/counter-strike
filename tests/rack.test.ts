import { describe, expect, it } from 'vitest';
import { Rack } from '../src/core/rack';
import { ARSENAL } from '../src/weapons';
describe('試射場槍架', () => {
  const ids = ARSENAL.map(a => a.spec.id), rack = () => new Rack(ARSENAL.map(a => a.spec));
  it('滾輪一圈走過全部槍枝再回到原點，反向亦同', () => { for (const d of [1, -1]) { const r = rack(), seen = new Set<string>(); let id = ids[0]; for (let i = 0; i < ids.length; i++) { seen.add(id); id = r.step(id, d); } expect(id).toBe(ids[0]); expect([...seen].sort()).toEqual([...ids].sort()); } });
  it('數字鍵也能選到全部槍枝', () => { const r = rack(), seen = new Set<string>(); r.groups.forEach((g, i) => { let id = r.key(r.groups[(i + 1) % 6].guns[0].id, i); for (const _ of g.guns) { seen.add(id); id = r.key(id, i); } }); expect(seen.size).toBe(ids.length); });
  it('換回某種類時拿上次用的那把', () => { const r = rack(), a = r.groups[3].guns[2].id; r.use(a); expect(r.key(r.groups[0].guns[0].id, 3)).toBe(a); expect(r.key(a, 9)).toBe(a); });
});
