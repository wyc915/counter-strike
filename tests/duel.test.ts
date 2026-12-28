import { describe, expect, it } from 'vitest';
import { makeCity, Nav, Solids } from '../src/core/city';
import { DUEL_GUNS, MAX_HP, Sim } from '../src/core/sim';
import { ARSENAL } from '../src/weapons';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), make = (seed = 1, n = 2) => { const s = new Sim('normal', seed, city, solids, nav, 'duel'); for (let i = 0; i < n; i++) s.join('p' + i, 'P' + i).safe = 0; return s; };
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('互相對戰', () => {
  it('沒有怪物；每種槍剛好一把，涵蓋 Glock 以外的全部槍枝', () => { for (let i = 0; i < 20; i++) { const s = make(i); s.update(60); expect(s.monsters.length).toBe(0); expect(s.pickups.filter(p => p.kind === 'gun').map(p => p.gun).sort()).toEqual([...DUEL_GUNS].sort()); } expect([...DUEL_GUNS, 'glock17'].sort()).toEqual(ARSENAL.map(a => a.spec.id).sort()); });
  it('彼此出生在很遠的地方，而且互相看不見', () => { const min = (n: number) => { let m = 1e9; for (let i = 0; i < 60; i++) { const P = [...make(i, n).players.values()]; for (const a of P) for (const b of P) if (a !== b) m = Math.min(m, dist(a, b)); } return m; }; const r = [2, 4, 8].map(min); console.info('最近出生距離 2/4/8 人', r.map(v => v.toFixed(0)).join(' / ')); expect(r[0]).toBeGreaterThan(110); expect(r[1]).toBeGreaterThan(70); expect(r[2]).toBeGreaterThan(35); });
  it('物品都走得到，位置每場不同，且同一種子結果相同', () => { const a = make(5), b = make(5), c = make(6); expect(a.pickups).toEqual(b.pickups); expect(a.starts).toEqual(b.starts); expect(a.pickups[0].x === c.pickups[0].x && a.pickups[0].z === c.pickups[0].z).toBe(false); const f = nav.field(a.starts[0].x, a.starts[0].z); for (const p of [...a.pickups, ...a.starts]) expect(f[nav.cell(p.x, p.z)]).toBeLessThan(65535); expect(a.pickups.filter(p => p.kind === 'ammo').length).toBe(60); });
  it('打頭比打身體痛；倒下即淘汰，剩一人就結束', () => { const s = make(2, 3), [a, b, c] = [...s.players.values()]; s.shoot('p0', 'p1', 500, 'torso'); expect(b.hp).toBeGreaterThan(60); expect(b.hp).toBeLessThan(MAX_HP); s.shoot('p0', 'p1', 500, 'head'); expect(b.gone).toBe(true); expect(a.kills).toBe(1); s.update(.1); expect(s.phase).toBe('play'); s.shoot('p1', 'p0', 9999, 'head'); expect(a.gone).toBe(false); s.shoot('p0', 'p2', 9999, 'head'); expect(c.gone).toBe(true); s.update(.1); expect(s.phase).toBe('won'); expect(s.events.find(e => e.e === 'over')).toMatchObject({ winner: 'p0' }); });
  it('撿槍、換槍、倒下、離線後，全場每種槍仍只有一把', () => {
    const s = make(3, 3), P = [...s.players.values()], held: string[][] = [[], [], []], all = () => [...s.pickups.filter(p => p.kind === 'gun').map(p => p.gun!), ...held.flat()].sort(), want = [...DUEL_GUNS].sort();
    const grab = (i: number) => { const g = s.pickups.find(p => p.kind === 'gun')!; P[i].x = g.x; P[i].z = g.z; expect(s.take('p' + i, g.id)).toBe(true); held[i].push(g.gun!); }; for (let i = 0; i < 3; i++) { grab(i); grab(i); } expect(all()).toEqual(want);
    const g = held[0].pop()!; s.put('p0', g, 3); expect(all()).toEqual(want); s.put('p0', g, 3); s.put('p0', 'awm', 5); expect(all().length).toBe(want.length); s.shoot('p0', 'p1', 9999, 'head'); held[1] = []; expect(all()).toEqual(want); s.leave('p2'); held[2] = []; expect(all()).toEqual(want); s.update(.1); expect(s.phase).toBe('won'); });
  it('開始後才加入的人只能觀戰，不影響勝負', () => { const s = make(4, 2), p = s.join('x', 'X', true); expect(p.gone).toBe(true); s.shoot('p0', 'p1', 9999, 'head'); s.update(.1); expect(s.phase).toBe('won'); });
  it('撤離模式下隊友打不到隊友', () => { const s = new Sim('normal', 1, city, solids, nav); s.join('a', 'A').safe = 0; s.join('b', 'B').safe = 0; s.shoot('a', 'b', 9999, 'head'); expect(s.players.get('b')!.hp).toBe(MAX_HP); });
});
describe('急救箱', () => {
  for (const rules of ['escape', 'duel'] as const) it(`滿血也能撿，存起來之後再用（${rules}）`, () => {
    const s = new Sim('normal', 1, city, solids, nav, rules), p = s.join('a', 'A'); s.monsters = []; for (let i = 0; i < 2; i++) { const m = s.drop('med', p.x, p.z); expect(s.take('a', m.id)).toBe(true); } expect(p.med).toBe(2); expect(p.hp).toBe(MAX_HP);
    expect(s.heal('a')).toBe(false); expect(p.med).toBe(2); p.hp = 40; expect(s.heal('a')).toBe(true); expect(p.hp).toBe(85); expect(s.heal('a')).toBe(true); expect(p.hp).toBe(MAX_HP); p.hp = 50; expect(s.heal('a')).toBe(false); });
});
describe('連線快照', () => { it('物品沒變動時可以省略，成員端保留原本的', () => { const s = make(1), c = make(1); c.pickups = []; c.apply(s.snapshot(), 'p1'); const n = c.pickups.length; expect(n).toBeGreaterThan(80); c.apply(s.snapshot(false), 'p1'); expect(c.pickups.length).toBe(n); const r = s.rev; s.drop('ammo', 0, 0); expect(s.rev).toBeGreaterThan(r); }); });
