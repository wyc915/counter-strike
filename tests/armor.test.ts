import { describe, expect, it } from 'vitest';
import { makeCity, Nav, Solids } from '../src/core/city';
import { ARMOR, MAX_HP, Sim, type Tier } from '../src/core/sim';
import { DIFFICULTY } from '../src/data/monsters';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids);
const solo = (seed = 1) => { const s = new Sim('normal', seed, city, solids, nav), p = s.join('a', 'A'); p.safe = 0; s.monsters = []; s.pickups = []; const lay = (tier: Tier) => { const u = s.drop('vest', p.x, p.z); u.tier = tier; return u.id; }; return { s, p, lay }; };
describe('護甲', () => {
  it('初級 50、高級 100，分別是生命的一半與全部', () => { expect(ARMOR).toEqual({ 1: MAX_HP / 2, 2: MAX_HP }); });
  it('被怪物打先扣護甲，扣完才扣生命，扣完就沒了', () => { const { s, p, lay } = solo(), k = DIFFICULTY.normal.dmg; expect(s.take('a', lay(1))).toBe(true); s.hurt(p, 30 / k, 0, 0); expect([p.armor, p.hp, p.vest]).toEqual([20, 100, 1]); s.hurt(p, 30 / k, 0, 0); expect([p.armor, p.hp, p.vest]).toEqual([0, 90, 0]); });
  it('被玩家打也先扣護甲', () => { const s = new Sim('normal', 1, city, solids, nav, 'duel'), a = s.join('a', 'A'), b = s.join('b', 'B'); a.safe = b.safe = 0; Object.assign(b, { vest: 2, armor: 100 }); s.shoot('a', 'b', 500, 'torso'); expect(b.hp).toBe(MAX_HP); expect(b.armor).toBeLessThan(100); s.shoot('a', 'b', 20000, 'head'); expect(b.gone).toBe(true); expect([b.vest, b.armor]).toEqual([0, 0]); });
  it('安全區外的失血不經過護甲', () => { const s = new Sim('normal', 1, city, solids, nav, 'duel'), a = s.join('a', 'A'), b = s.join('b', 'B'); s.time = 110; const n = s.zone!.at(110).now; a.x = n.x; a.z = n.z; b.x = n.x + n.r + 5; b.z = n.z; Object.assign(b, { vest: 1, armor: 50 }); for (let i = 0; i < 30; i++) s.update(1 / 30); expect(b.armor).toBe(50); expect(b.hp).toBeLessThan(100); });
  it('換裝：高級一定換掉初級；高級低於 50 才換成初級；同級較新的才換；一次只有一套', () => {
    for (const [vest, armor, tier, ok] of [[0, 0, 1, true], [1, 50, 2, true], [1, 10, 2, true], [2, 80, 1, false], [2, 50, 1, false], [2, 49, 1, true], [1, 50, 1, false], [1, 30, 1, true], [2, 100, 2, false], [2, 70, 2, true]] as [0 | Tier, number, Tier, boolean][]) {
      const { s, p, lay } = solo(); Object.assign(p, { vest, armor }); const id = lay(tier); expect(s.take('a', id), `${vest}/${armor}→${tier}`).toBe(ok); expect(s.pickups.length).toBe(ok ? 0 : 1); expect([p.vest, p.armor]).toEqual(ok ? [tier, ARMOR[tier]] : [vest, armor]); } });
  it('比子彈和急救箱少見，兩級都會出現', () => { for (const rules of ['escape', 'duel'] as const) { const n = { ammo: 0, med: 0, gun: 0, vest: 0 }, t = [0, 0]; for (let i = 0; i < 40; i++) for (const p of new Sim('normal', i, city, solids, nav, rules).pickups) { n[p.kind]++; if (p.kind === 'vest') t[p.tier! - 1]++; } expect(n.vest / n.med, rules).toBeGreaterThan(.4); expect(n.vest / n.med, rules).toBeLessThan(.6); expect(n.med).toBeLessThan(n.ammo); expect(t[1] / n.vest).toBeGreaterThan(.2); expect(t[1] / n.vest).toBeLessThan(.4); } });
  it('成員端會收到護甲值', () => { const { s, p, lay } = solo(), c = new Sim('normal', 1, city, solids, nav); c.join('a', 'A'); s.take('a', lay(2)); s.hurt(p, 10, 0, 0); c.apply(JSON.parse(JSON.stringify(s.snapshot())), 'a'); expect([c.players.get('a')!.vest, c.players.get('a')!.armor]).toEqual([p.vest, p.armor]); });
});
