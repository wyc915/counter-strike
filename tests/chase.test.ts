import { expect, it } from 'vitest';
import { makeCity, Nav, Solids } from '../src/core/city';
import { Sim } from '../src/core/sim';
import { STREETS, walk } from '../src/core/town';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids);
/** 沿街隔 20 m 以上放怪物，90 秒內應該追到玩家附近 */
it('怪物能沿著新街道追到玩家', () => {
  const free = STREETS.flatMap(s => walk(s.pts, 12, 6)).filter(p => Math.abs(p.x) < 95 && Math.abs(p.z) < 190 && !solids.push({ x: p.x, z: p.z }, .6)); let total = 0; const stuck: string[] = [];
  for (let k = 0; k < 8; k++) { const s = new Sim('normal', 1, city, solids, nav), me = s.join('a', 'A'), at = free[Math.floor(k * free.length / 8)]; s.monsters = []; me.x = at.x; me.z = at.z; me.safe = 0;
    const m = free.filter(p => { const d = Math.hypot(p.x - at.x, p.z - at.z); return d > 20 && d < 45; }).slice(0, 6).map(p => { const q = s.add('walker', p.x, p.z); q.state = 'chase'; q.mind = 99; return { q, x: p.x, z: p.z }; }), done = new Set<number>();
    for (let t = 0; t < 90 && done.size < m.length; t += 1 / 15) { me.hp = 100; me.x = at.x; me.z = at.z; s.update(1 / 15); s.monsters = s.monsters.filter(q => m.some(o => o.q === q)); m.forEach((o, i) => { if (Math.hypot(o.q.x - at.x, o.q.z - at.z) < 3) done.add(i); }); }
    total += m.length; m.forEach((o, i) => { if (!done.has(i)) stuck.push(`${o.x | 0},${o.z | 0} → ${at.x | 0},${at.z | 0} 停在 ${o.q.x | 0},${o.q.z | 0} ${o.q.state}`); }); }
  expect(total).toBeGreaterThan(30); expect(stuck).toEqual([]);
}, 60000);
