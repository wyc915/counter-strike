import { describe, expect, it } from 'vitest';
import { SQUAD } from '../src/actors/squad';
import { makeCity, Nav, Solids } from '../src/core/city';
import { Sim } from '../src/core/sim';
import { shuffled, SQUAD_IDS } from '../src/core/squad';

const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids);
const looks = (s: Sim) => [...s.players.values()].map(p => p.look);
describe('隊員外觀', () => {
  it('四種族裔各一男一女，每個編號都有外觀', () => { expect(Object.keys(SQUAD).sort()).toEqual([...SQUAD_IDS].sort()); expect(SQUAD_IDS.filter(i => i.endsWith('_f')).length).toBe(4); });
  it('滿房 8 人不重複，同一種子每台電腦結果相同', () => {
    for (let seed = 1; seed < 6; seed++) { const a = new Sim('normal', seed, city, solids, nav), b = new Sim('normal', seed, city, solids, nav); for (let i = 0; i < 8; i++) { a.join(`p${i}`, ''); b.join(`p${i}`, ''); } expect(new Set(looks(a)).size).toBe(8); expect(looks(b)).toEqual(looks(a)); }
  });
  it('有人離開再加入，仍然不重複', () => { const s = new Sim('normal', 9, city, solids, nav); for (let i = 0; i < 8; i++) s.join(`p${i}`, ''); s.leave('p3'); s.leave('p0'); s.join('x', ''); s.join('y', ''); expect(new Set(looks(s)).size).toBe(8); });
  it('單人時每場隨機，八種都會出現', () => { const n = new Map<string, number>(); for (let i = 0; i < 4000; i++) { const k = shuffled(Math.floor(i * 104729.7))[0]; n.set(k, (n.get(k) ?? 0) + 1); } expect(n.size).toBe(8); for (const v of n.values()) expect(v).toBeGreaterThan(350); });
});
