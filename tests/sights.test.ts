import { expect, it } from 'vitest';
import { rollSight, sightOf, SIGHTS, nextSight } from '../src/core/sights';
import { Sim } from '../src/core/sim';
import { makeCity, Nav, Solids } from '../src/core/city';
import { BOSS_DROPS } from '../src/data/monsters';

const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids);
const count = (gun: string) => { const c: Record<string, number> = { '': 0, dot: 0, holo: 0 }; for (let s = 0; s < 60; s++) for (let i = 1; i < 60; i++) c[rollSight(gun, s * 7919 + 13, i)] += 1 / 3540; return c; };
it('M4A1、AKM：紅點、全像、沒有瞄準鏡都會出現', () => { for (const g of ['m4a1', 'akm']) { const c = count(g); expect(c['']).toBeCloseTo(.3, 1); expect(c.dot).toBeCloseTo(.35, 1); expect(c.holo).toBeCloseTo(.35, 1); } });
it('SCAR-H 一定有瞄準鏡，其他槍不會多出瞄準鏡', () => { const c = count('scarl'); expect(c['']).toBe(0); expect(c.dot).toBeGreaterThan(.4); expect(c.holo).toBeGreaterThan(.4); expect(count('vector').dot).toBe(0); expect(count('awm')['']).toBeCloseTo(1); });
it('連線傳來的值只收該槍能裝的', () => { expect(sightOf('akm', 'holo')).toBe('holo'); expect(sightOf('vector', 'dot')).toBe(''); expect(sightOf('awm', 'dot')).toBe(''); expect(sightOf('akm', { a: 1 })).toBe(''); });
it('T 依序輪替後回到原本那種', () => { for (const [g, l] of Object.entries(SIGHTS)) { let s = l[0]; for (let i = 0; i <= l.length; i++) s = nextSight(g, s); expect(s).toBe(l[0]); } });
it('放下再撿起，瞄準鏡不變', () => {
  const s = new Sim('normal', 3, city, solids, nav, 'escape'), p = s.join('a', 'A'); s.put('a', 'akm', 5, 'holo'); expect(s.pickups.at(-1)).toMatchObject({ gun: 'akm', sight: 'holo' }); s.put('a', 'akm', 5, ''); expect(s.pickups.at(-1)!.sight).toBe('');
  const d = new Sim('normal', 3, city, solids, nav, 'duel'); d.join('a', 'A'); d.join('b', 'B'); const q = d.pickups.find(x => x.gun === 'scarl')!, me = d.players.get('a')!; expect(q.sight).not.toBe(''); me.x = q.x; me.z = q.z; expect(d.take('a', q.id)).toBe(true); d.put('a', 'scarl', 5, ''); expect(d.pickups.at(-1)!.sight).toBe(q.sight); expect(p.sight).toBe('');
});
it('Boss 只掉一把槍，狙擊槍與機槍都會出現', () => {
  const got = new Set<string>(); for (let k = 0; k < 24; k++) { const s = new Sim('normal', 100 + k * 31, city, solids, nav); s.join('a', 'A'); s.pickups = []; const m = s.add('tyrant', 0, 0); for (let i = 0; i < 400 && m.state !== 'dead'; i++) s.hit('a', m.id, 20000, 'head', 0, 1); expect(m.state).toBe('dead'); const g = s.pickups.filter(q => q.kind === 'gun'); expect(g.length).toBe(1); got.add(g[0].gun!); }
  expect([...got].sort()).toEqual([...BOSS_DROPS].sort());
});
