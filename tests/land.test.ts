import { describe, expect, it } from 'vitest';
import { ground, KERB, makeCity, Nav, Solids } from '../src/core/city';
import { base, BRIDGES, deep, FORDS, HILL, river, tar } from '../src/core/land';
import { Sim } from '../src/core/sim';
import { MONSTERS } from '../src/data/monsters';
import { corners, gap, LOTS, STREETS } from '../src/core/town';
import { wallsOf } from '../src/core/wild';
const city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), make = (seed = 1) => new Sim('normal', seed, city, solids, nav);
describe('地形', () => {
  it('鎮上是平地，車道比人行道低一個路緣', () => { for (const [x, z] of [[0, 0], [-54, 60], [80, 97], [-100, 0]]) expect(base(x, z)).toBe(0); expect(ground(9, -30)).toBe(0); expect(ground(45, 14)).toBeCloseTo(KERB, 3); expect(base(HILL.x, HILL.z)).toBeGreaterThan(12); });
  it('地形沒有斷層：相鄰 1 m 的高低差走得上去', () => { let m = 0; for (let z = -218; z < 218; z++) for (let x = -198; x < 198; x++) { if (Math.abs(x - river(z)) < 17) continue; m = Math.max(m, Math.abs(ground(x + 1, z) - ground(x, z)), Math.abs(ground(x, z + 1) - ground(x, z))); } expect(m).toBeLessThan(.75); });
  it('河中央過不去，橋與淺灘可以', () => { const mid = (z: number) => ({ x: river(z), z }); expect(deep(river(60), 60)).toBe(true); const p = mid(60); solids.push(p, .3); expect(deep(p.x, p.z)).toBe(false); for (const z of [...BRIDGES, ...FORDS]) { const q = mid(z), c = { ...q }; solids.push(c, .3); expect(deep(q.x, q.z)).toBe(false); expect(Math.hypot(c.x - q.x, c.z - q.z)).toBeLessThan(.01); } });
  it('山丘會擋住視線，山頂的障礙高度跟著地形', () => { expect(solids.sees(HILL.x - 40, HILL.z - 30, HILL.x + 40, HILL.z + 30)).toBe(false); const y = base(HILL.x, HILL.z), h = solids.ray({ x: HILL.x - 4, y: y + 1, z: HILL.z }, { x: 6, y: 0, z: 0 }); expect(h?.box.kind).toBe('mast'); expect(solids.ray({ x: HILL.x - 4, y: 1, z: HILL.z }, { x: 6, y: 0, z: 0 })).toBeNull(); });
  it('倉庫、穀倉與房屋走得進去', () => { const f = nav.field(city.spawns[0].x, city.spawns[0].z); for (const s of city.sheds) { let n = 0; for (let x = Math.floor(s.x - 25); x < s.x + 25; x++) for (let z = Math.floor(s.z - 25); z < s.z + 25; z++) if (gap(s, x + .5, z + .5) < -.7 && f[nav.cell(x + .5, z + .5)] < 65535) n++; expect(n, `${s.kind} ${s.x},${s.z}`).toBeGreaterThan(3); expect(wallsOf(s).every(w => w.y1 > w.y0)).toBe(true); } });
  it('房舍不會壓到馬路，也不會彼此重疊', () => { for (const l of LOTS) { for (const [x, z] of corners(l)) expect(tar(x, z), `${l.kind} ${l.x},${l.z}`).toBeGreaterThan(.8); for (const q of LOTS) if (q !== l) for (const [x, z] of corners(l)) expect(gap(q, x, z), `${l.kind} ${l.x},${l.z}`).toBeGreaterThan(0); } expect(LOTS.filter(l => l.kind === 'house').length).toBeGreaterThan(60); });
  it('街道中線都走得通', () => { const f = nav.field(city.spawns[0].x, city.spawns[0].z); for (const s of STREETS) for (const [x, z] of s.pts) if (Math.abs(x) < 190 && Math.abs(z) < 210) expect(f[nav.snap(x, z)], `${s.name} ${x},${z}`).toBeLessThan(65535); });
  it('怪物只在玩家附近，走遠的會收回並補上新的', () => { const s = make(4); s.join('a', 'A'); const p = s.players.get('a')!; p.hp = 1e9; for (const [x, z] of [[p.x, p.z], [27, 150], [152, 60]]) { p.x = x; p.z = z; for (let i = 0; i < 30 * 40; i++) { p.hp = 1e9; p.down = 0; s.update(1 / 30); } const L = s.monsters.filter(m => m.state !== 'dead' && MONSTERS[m.type].tier === '一般'), d = L.map(m => Math.hypot(m.x - p.x, m.z - p.z)); expect(L.length).toBeGreaterThan(8); expect(Math.max(...d)).toBeLessThan(135); } });
  it('逃生點離出生點夠遠', () => { for (let i = 0; i < 60; i++) { const s = make(i); expect(Math.hypot(s.exit.x - s.spawn.x, s.exit.z - s.spawn.z)).toBeGreaterThan(230); } });
});
