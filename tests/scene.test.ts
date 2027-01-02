/** 場景細節：河床只算河道範圍、枝葉不埋住路燈、浮標浮在水上 */
import { describe, expect, it } from 'vitest';
import { makeCity } from '../src/core/city';
import { deep, depth, ground, river } from '../src/core/land';
import { heads } from '../src/world/dressing';
import { banks } from '../src/world/forest';
import { SPECIES, species, spin } from '../src/world/trees';
const city = makeCity();
describe('場景細節', () => {
  it('離河很遠的低窪林地不算河床', () => { let low = 0; for (let x = -120; x <= -60; x += 2) for (let z = -220; z <= -140; z += 2) if (ground(x, z) < -.45 && Math.abs(x - river(z)) > 14) { low++; expect(banks(x, z)).toBe(false); } expect(low).toBeGreaterThan(100); });
  it('有水的地方都在河道範圍內', () => { for (let z = -220; z <= 220; z += 4) for (let d = -40; d <= 40; d++) if (deep(river(z) + d, z)) expect(banks(river(z) + d, z)).toBe(true); });
  it('枝葉避開亮著的路燈', () => {
    const L = heads(city), leaves = Object.fromEntries(SPECIES.map(s => [s.name, s.make().F.p])); expect(L.length).toBeGreaterThan(30);
    /** 離燈頭 1 m 內的葉片頂點數 */ const buried = (turn: boolean) => { let n = 0; for (const t of city.trees) { const near = L.filter(l => Math.hypot(l.x - t.x, l.z - t.z) < 9); if (!near.length) continue; const F = leaves[species(t.kind, t.x, t.z, t.yaw)], a = turn ? spin(F, t, L) : t.yaw, c = Math.cos(a), q = Math.sin(a); for (let i = 0; i < F.length; i += 3) for (const l of near) if (Math.hypot(t.x + t.s * (F[i] * c + F[i + 2] * q) - l.x, F[i + 1] * t.s - l.y, t.z + t.s * (F[i + 2] * c - F[i] * q) - l.z) < 1) n++; } return n; };
    expect(buried(true)).toBeLessThan(buried(false) * .6); });
  it('附近沒有路燈的樹維持原來的朝向', () => { expect(spin([1, 2, 3], { x: 0, z: 0, s: 1, yaw: 1.2 }, [{ x: 50, y: 7, z: 0 }])).toBe(1.2); });
  it('下游的浮標浮在深水處，船庫旁那座放在平地', () => { const b = city.props.filter(p => p.kind === 'buoy'); expect(b.some(p => depth(p.x, p.z) > .5)).toBe(true); for (const p of b) expect(depth(p.x, p.z) > .5 || ground(p.x, p.z) === 0).toBe(true); });
});
