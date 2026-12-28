import { describe, expect, it } from 'vitest';
import { makeCity, Nav, Solids } from '../src/core/city';
import { able, ARMS, canLose, LEGS, low, swing } from '../src/core/limbs';
import { Sim } from '../src/core/sim';
import { MONSTERS, type MonsterId } from '../src/data/monsters';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), E = .5 * .008 * 375 ** 2;
const one = (type: MonsterId) => { const s = new Sim('normal', 1, city, solids, nav), p = s.join('a', 'A'); s.monsters = []; p.x = -27; p.z = -30; p.safe = 0; const m = s.add(type, -27, -20); m.state = 'chase'; return { s, p, m }; };
const cut = (type: MonsterId, limb: number) => { const w = one(type); let n = 0; while (!(w.m.gone >> limb & 1) && n < 400 && w.m.state !== 'dead') { w.s.hit('a', w.m.id, E, 'limb', 0, 1, false, limb); n++; } return { ...w, n }; };
describe('斷肢', () => {
  it('打斷手腳需要數槍，且一般怪物不會因為斷一肢就死', () => { for (const t of ['walker', 'runner', 'crawler', 'spitter'] as const) for (let l = 0; l < 4; l++) { const { m, n } = cut(t, l); expect(m.gone, t).toBe(1 << l); expect(m.state, t).not.toBe('dead'); expect(n, t).toBeGreaterThan(1); expect(n, t).toBeLessThan(6); } });
  it('暴君的腿打不斷，手最多斷一隻', () => { expect(cut('tyrant', 2).m.gone).toBe(0); const { s, m } = cut('tyrant', 0); expect(m.gone).toBe(1); for (let i = 0; i < 60; i++) s.hit('a', m.id, E, 'limb', 0, 1, false, 1); expect(m.gone).toBe(1); });
  it('打軀幹或沒有指明哪一肢都不會斷', () => { const { s, m } = one('brute'); for (let i = 0; i < 8; i++) { s.hit('a', m.id, 3000, 'torso', 0, 1, false, 2); s.hit('a', m.id, 500, 'limb', 0, 1); s.hit('a', m.id, 500, 'limb', 0, 1, false, 1.5); } expect(m.gone).toBe(0); });
  it('斷腿後改用爬的並大幅變慢，斷手後傷害與距離變小', () => { for (const S of Object.values(MONSTERS)) { const a = able(S, 0), arm = able(S, 1), both = able(S, ARMS); expect([a.speed, a.damage, a.reach]).toEqual([S.speed, S.damage, S.reach]); expect(arm.damage).toBeLessThan(a.damage); expect(arm.reach).toBeLessThan(a.reach); if (S.tier === 'Boss') continue; expect(both.damage).toBeLessThan(arm.damage); expect(low(S.id, 4)).toBe(true); expect(able(S, 4).speed).toBeLessThan(a.speed); } expect(able(MONSTERS.runner, 8).speed).toBeLessThan(2); });
  it('在地上又沒有手就會死', () => { const { s, m } = cut('walker', 2); m.hp = m.max = 1e4; m.wear = [1e4, 1e4, 0, 0]; s.hit('a', m.id, E, 'limb', 0, 1, false, 0); expect(m.state).not.toBe('dead'); s.hit('a', m.id, E, 'limb', 0, 1, false, 1); expect(m.state).toBe('dead'); expect(s.events.some(e => e.e === 'kill')).toBe(true); });
  it('斷腿、斷雙手的怪物仍會追上並咬到玩家', () => { for (const g of [4, 12, 3, 5]) { const { s, p, m } = one('walker'); m.gone = g; m.z = -26; for (let i = 0; i < 30 * 25; i++) { s.update(1 / 30); s.monsters = [m]; } expect(p.hp, String(g)).toBeLessThan(100); } });
  it('噴吐者斷手斷腿仍會吐酸', () => { const { s, m } = one('spitter'); m.gone = 5; let spit = false; for (let i = 0; i < 300; i++) { s.update(1 / 30); spit ||= s.events.some(e => e.e === 'spit'); s.monsters = [m]; } expect(spit).toBe(true); });
  it('只用還在的手攻擊，狀態會同步給成員', () => { expect([swing(0, 2), swing(2, 2), swing(1, 1), swing(2, 1), swing(2, 0)]).toEqual([1, 1, 0, 0, 2]); expect(canLose(MONSTERS.walker, 1, 0)).toBe(false); expect(LEGS & ARMS).toBe(0); const { s, m } = cut('walker', 3), c = new Sim('normal', 1, city, solids, nav); c.apply(JSON.parse(JSON.stringify(s.snapshot())), 'b'); expect(c.monsters.find(q => q.id === m.id)!.gone).toBe(8); });
});
