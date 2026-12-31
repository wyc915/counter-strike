import { describe, expect, it } from 'vitest';
import { makeCity, Nav, Solids } from '../src/core/city';
import { able } from '../src/core/limbs';
import { Sim } from '../src/core/sim';
import { AXE, MONSTERS, type MonsterId, lookOf } from '../src/data/monsters';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), DT = 1 / 30;
/** 把怪物放在玩家北邊 d 公尺，只留這一隻 */
const duel = (type: MonsterId, d: number) => { const s = new Sim('normal', 1, city, solids, nav), p = s.join('a', 'A'); s.monsters = []; p.x = -27; p.z = -30; p.safe = 0; const m = s.add(type, -27, -30 + d); m.state = 'chase'; m.yaw = Math.PI; const run = (t: number, f: () => boolean | void = () => { /* 只推進時間 */ }) => { for (let i = 0; i < t / DT; i++) { s.update(DT); s.monsters = [m]; if (f()) return true; } return false; }; return { s, p, m, run }; };
describe('伐木巨漢', () => {
  it('與裝甲巨漢輪流出場，每次出兩個', () => { for (const seed of [1, 2, 7, 8]) for (const [d, n] of [['normal', 3], ['hell', 8]] as const) { const l = new Sim(d, seed, city, solids, nav).monsters.filter(m => MONSTERS[m.type].tier === '菁英'), a = l.filter(m => m.type === 'axeman').length; const b = l.length - a; expect(a % 2).toBe(0); expect(a / 2 + b).toBe(n); expect(Math.abs(a / 2 - b)).toBeLessThan(2); } });
  it('長斧、電鋸、鋸木刀輪流出現，出手時回報是哪一隻', () => { expect(new Set([1, 2, 3].map(i => lookOf('axeman', i)))).toEqual(new Set(['axeman', 'axeman2', 'axeman3'])); const { s, m, run } = duel('axeman', 1.5); expect(run(6, () => s.events.some(e => (e.e === 'swing' || e.e === 'slam') && e.id === m.id))).toBe(true); });
  it('平時緩步，靠近後突然加速，之後慢下來', () => { const { p, m, run } = duel('axeman', 8); p.hp = 1e9; m.dash = .6; let slow = 0; run(.5, () => { slow = Math.max(slow, m.speed); }); expect(slow).toBeLessThan(1.6); expect(run(3, () => m.speed > 3.8)).toBe(true); expect(run(6, () => m.speed < 1.5 && m.dash > 0)).toBe(true); });
  it('發現玩家時不出聲，加速時才有聲音', () => { const { s, m, run } = duel('axeman', 8); m.state = 'idle'; m.dash = 1; m.yaw = Math.PI; expect(run(6, () => m.state === 'chase')).toBe(true); expect(s.events.some(e => e.e === 'growl')).toBe(false); expect(run(8, () => s.events.some(e => e.e === 'growl'))).toBe(true); });
  /** 出手後把玩家移到指定方位（0 為正面），回傳受到的傷害 */
  const struck = (style: number, a: number, when: number, gone = 0) => { const { p, m, run } = duel('axeman', 1.8); m.gone = gone; m.state = 'attack'; m.t = 0; m.style = style; m.done = false; m.dash = 5; run(1.5, () => { if (m.t / 1.5 >= when && !m.done) { p.x = m.x + Math.sin(m.yaw + a) * 1.8; p.z = m.z + Math.cos(m.yaw + a) * 1.8; } return m.done; }); return 100 - p.hp; };
  it('下劈傷害高但往旁邊一步就能閃開，橫掃範圍大', () => { expect(struck(2, 0, .35)).toBeCloseTo(45, 0); expect(struck(2, .8, .35)).toBeLessThan(1); expect(struck(0, 0, .35)).toBeCloseTo(45 * AXE.sweep, 0); expect(struck(0, 1.4, .43)).toBeGreaterThan(25); expect(struck(0, 2.8, .43)).toBeLessThan(1); });
  it('斷一隻手後變慢變弱，斷右手會失去斧頭', () => { const S = MONSTERS.axeman, a = able(S, 0), L = able(S, 1), R = able(S, 2); expect(L.damage).toBeLessThan(a.damage); expect(R.damage).toBeLessThan(L.damage); expect(R.reach).toBeLessThan(L.reach); const { p, m, run } = duel('axeman', 1.5), seen = new Set<number>(); p.hp = 1e9; m.gone = 1; run(20, () => { if (m.state === 'attack') seen.add(m.style); }); expect([...seen]).toEqual([0]); });
});
describe('暴君', () => {
  it('菁英與暴君的血量', () => { expect([MONSTERS.axeman.hp, MONSTERS.brute.hp, MONSTERS.tyrant.hp]).toEqual([1080, 2080, 8400]); });
  it('遠處吐出三團酸液，中間那團打中站著不動的玩家', () => { const { s, p, m, run } = duel('tyrant', 14); m.dash = 99; expect(run(12, () => s.acids.length > 0)).toBe(true); expect(m.style).toBe(5); expect(s.acids.length).toBe(3); expect(s.events.filter(e => e.e === 'spit').length).toBe(1); const hp = p.hp; expect(run(3, () => p.hp < hp - 10)).toBe(true); });
  it('靠近時用拳頭，不吐酸', () => { const { m, run } = duel('tyrant', 3); m.dash = 99; m.spew = 0; const styles = new Set<number>(); run(8, () => { if (m.state === 'attack') styles.add(m.style); }); expect(styles.has(5)).toBe(false); expect(styles.size).toBeGreaterThan(0); });
});
