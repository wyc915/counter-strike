import { describe, expect, it } from 'vitest';
import { HALF_X, HALF_Z, makeCity, Nav, Solids } from '../src/core/city';
import { DUEL_GUNS, MAX_HP, Sim } from '../src/core/sim';
import { outside, ZONE_END } from '../src/core/zone';
import { ARSENAL } from '../src/weapons';
import { BAT_SPEC } from '../src/weapons/bat';
import { SWING } from '../src/core/melee';
import { Weapon } from '../src/core/weapon';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), make = (seed = 1, n = 2) => { const s = new Sim('normal', seed, city, solids, nav, 'duel'); for (let i = 0; i < n; i++) s.join('p' + i, 'P' + i).safe = 0; return s; };
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('互相對戰', () => {
  it('沒有怪物；每種槍剛好一把，涵蓋全部槍枝；開場只有球棒', () => { for (let i = 0; i < 20; i++) { const s = make(i); s.update(60); expect(s.monsters.length).toBe(0); expect(s.pickups.filter(p => p.kind === 'gun').map(p => p.gun).sort()).toEqual([...DUEL_GUNS].sort()); } expect(make().players.get('p0')!.gun).toBe('bat'); expect([...DUEL_GUNS].sort()).toEqual(ARSENAL.map(a => a.spec.id).sort()); });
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
describe('縮圈', () => {
  it('開場涵蓋全圖，每一圈都落在前一圈裡，最後縮到 0', () => { expect(ZONE_END).toBe(335); for (let i = 0; i < 80; i++) { const Z = make(i).zone!, L = Z.rings; for (const x of [-HALF_X, HALF_X]) for (const z of [-HALF_Z, HALF_Z]) expect(outside({ x, z }, L[0])).toBeLessThanOrEqual(1e-6); for (let k = 1; k < L.length; k++) expect(Math.hypot(L[k].x - L[k - 1].x, L[k].z - L[k - 1].z) + L[k].r).toBeLessThanOrEqual(L[k - 1].r + 1e-6); let r = 1e9; for (let t = 0; t < 345; t++) { const q = Z.at(t).now.r; expect(q).toBeLessThanOrEqual(r + 1e-9); r = q; } expect(r).toBe(0); } });
  it('最後縮到走得到的路上，房主與成員算出的圈相同', () => { for (let i = 0; i < 30; i++) { const s = make(i), e = s.zone!.rings.at(-1)!; expect(nav.open[nav.cell(e.x, e.z)]).toBe(1); expect(make(i).zone!.at(123)).toEqual(s.zone!.at(123)); } });
  it('圈內不扣血；圈外扣血、不回血，倒下後由圈內的人獲勝', () => { const s = make(1), [a, b] = [...s.players.values()]; s.time = 110; const n = s.zone!.at(110).now; a.x = n.x; a.z = n.z; b.x = n.x + n.r + 5; b.z = n.z; for (let i = 0; i < 30; i++) s.update(1 / 30); expect(a.hp).toBe(MAX_HP); expect(b.hp).toBeCloseTo(98.5, 1); b.hp = 1; for (let i = 0; i < 30; i++) s.update(1 / 30); expect(b.gone).toBe(true); expect(s.events.find(e => e.e === 'frag')).toMatchObject({ id: 'p1', by: '' }); expect(s.events.find(e => e.e === 'over')).toMatchObject({ winner: 'p0' }); });
  it('都躲著不打也一定分出勝負，生命多的人贏', () => { const s = make(2, 4), P = [...s.players.values()]; P[2].hp = 101; for (let i = 0; i < 30 * 360 && s.phase === 'play'; i++) { const c = s.zone!.at(s.time).now; for (const p of P) { p.x = c.x; p.z = c.z + (c.r > 1 ? 0 : 1); } s.update(1 / 30); } expect(s.phase).toBe('won'); expect(s.time).toBeLessThan(350); expect(s.events.find(e => e.e === 'over')).toMatchObject({ winner: 'p2' }); });
  it('撤離模式沒有安全區', () => { expect(new Sim('normal', 1, city, solids, nav).zone).toBeNull(); });
});
describe('球棒', () => {
  const fight = () => { const s = new Sim('normal', 1, city, solids, nav), p = s.join('a', 'A'); p.safe = 0; s.monsters = []; return { s, p }; };
  it('撤離模式開場拿手槍', () => { expect(fight().p.gun).toBe('glock17'); });
  it('感染者三棒倒下、打頭兩棒；會被打退並打斷攻擊', () => { const { s, p } = fight(), m = s.add('walker', p.x, p.z - 1.2); m.max = m.hp = 100; m.state = 'attack'; m.t = .1; const d = dist(m, p); s.hit('a', m.id, 1, 'torso', 0, -1, true); expect(m.state).toBe('chase'); expect(dist(m, p)).toBeGreaterThan(d + .2); s.hit('a', m.id, 1, 'torso', 0, -1, true); expect(m.state).not.toBe('dead'); s.hit('a', m.id, 1, 'torso', 0, -1, true); expect(m.state).toBe('dead'); const h = s.add('walker', p.x, p.z - 1.2); h.max = h.hp = 100; s.hit('a', h.id, 1, 'head', 0, -1, true); expect(h.state).not.toBe('dead'); s.hit('a', h.id, 1, 'head', 0, -1, true); expect(h.state).toBe('dead'); });
  it('太遠打不到怪物也打不到人', () => { const { s, p } = fight(), m = s.add('walker', p.x, p.z - 6); s.hit('a', m.id, 1, 'head', 0, -1, true); expect(m.hp).toBe(m.max); const q = make(1, 2); q.shoot('p0', 'p1', 1, 'head', true); expect(q.players.get('p1')!.hp).toBe(MAX_HP); });
  it('都沒有槍也能分出勝負：打身體三棒、打頭兩棒', () => { for (const [part, n] of [['torso', 3], ['head', 2]] as const) { const s = make(1, 2), [a, b] = [...s.players.values()]; b.x = a.x; b.z = a.z + 1.5; for (let i = 0; i < n; i++) { expect(b.gone).toBe(false); s.shoot('p0', 'p1', 1, part, true); } expect(b.gone).toBe(true); expect(s.events.find(e => e.e === 'frag')).toMatchObject({ gun: 'bat', by: 'p0' }); s.update(.1); expect(s.events.find(e => e.e === 'over')).toMatchObject({ winner: 'p0' }); } });
  it('不會掉落、不會因換槍被放下', () => { const s = make(1, 2); s.put('p0', 'bat', 1); s.shoot('p0', 'p1', 9999, 'head'); expect(s.pickups.some(p => p.gun === 'bat')).toBe(false); });
  it('按住會連續揮，不用子彈也不能換彈', () => { const w = new Weapon(BAT_SPEC); w.trigger(true); let n = 0; for (let i = 0; i < 60 * 4; i++) n += w.update(1 / 60).filter(e => e === 'fire').length; expect(n).toBe(Math.ceil(4 / SWING)); expect(w.rounds).toBe(2); expect(w.startReload()).toEqual([]); });
});
