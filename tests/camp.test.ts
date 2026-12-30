import { expect, it } from 'vitest';
import { Rack } from '../src/core/rack';
import { strength } from '../src/game/camp';
import { ARSENAL } from '../src/weapons';
import { BAT_SPEC } from '../src/weapons/bat';
import { GUN_KINDS } from '../src/data/weapons';

const all = ARSENAL.map(a => a.spec), pick = (...l: string[]) => [...all, BAT_SPEC].filter(s => l.includes(s.id));
it('選單的武器依種類排列，同種類由弱到強', () => {
  const g = new Rack(pick('bat', 'awm', 'deagle', 'kar98k', 'glock17', 'vector')).groups, order = g.map(q => GUN_KINDS.indexOf(q.kind));
  expect(order).toEqual([...order].sort((a, b) => a - b)); expect(g.map(q => q.guns.map(s => s.id))).toEqual([['glock17', 'deagle'], ['vector'], ['kar98k', 'awm'], ['bat']]);
  for (const q of g) for (let i = 1; i < q.guns.length; i++) expect(strength(q.guns[i], all)).toBeGreaterThan(strength(q.guns[i - 1], all));
});
it('強度條都在 0–1 之間，最弱的槍也看得到一段', () => { const v = all.map(s => strength(s, all)); expect(Math.max(...v)).toBeCloseTo(1); expect(Math.min(...v)).toBeGreaterThan(.1); });
