import { expect, it } from 'vitest';
import { makeCity, Nav, Solids, theCity } from '../src/core/city';
const city = makeCity();
it('地圖存成檔案再讀回來完全相同：打包時先算好的版本才能直接使用', () => {
  const seen = new Set<object>(); let shared = 0, odd = 0; const go = (v: unknown) => { if (typeof v === 'function' || typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0))) odd++; if (!v || typeof v !== 'object') return; if (seen.has(v)) shared++; seen.add(v); if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) odd++; for (const q of Object.values(v)) go(q); }; go(city); expect([shared, odd]).toEqual([0, 0]);
  const back = JSON.parse(JSON.stringify(city)) as typeof city; expect(back).toEqual(city); const a = new Nav(new Solids(city.boxes)).open, b = new Nav(new Solids(back.boxes)).open; expect(b).toEqual(a); expect(theCity(back)).toBe(back); expect(theCity()).toBe(back);
});
it('blocked 與 push 的判斷一致', () => { const S = new Solids(city.boxes); let hit = 0; const bad: string[] = []; for (let i = 0; i < 40000; i++) { const x = (i * .61803 % 1 - .5) * 400, z = (i * .41421 % 1 - .5) * 420, a = S.blocked(x, z, .42), b = S.push({ x, z }, .42); if (a) hit++; if (a !== b) bad.push(`${x},${z}`); } expect(bad).toEqual([]); expect(hit).toBeGreaterThan(2000); });
