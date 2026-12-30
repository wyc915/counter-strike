import { describe, expect, it } from 'vitest';
// @ts-expect-error 專案未安裝 Node 型別，只有這裡需要讀檔
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { BRIDGES, HALF_X, HALF_Z, river } from '../src/core/land';
import { GATES } from '../src/core/wild';
import { FACADE, MODULE_X } from '../src/world/kit';
import { panels } from '../src/world/outskirts';
import { makeCity, SIZE } from '../src/core/city';
import { ground } from '../src/core/land';
import { Around, built, crown, drops, fronts, houses, lean, level, overlap, PILES, reach, rest, spans, STUMP, twist, wireGap } from '../src/core/place';
import { gap, into, out } from '../src/core/town';
import { fresh } from '../src/world/buildings';
const city = makeCity();
describe('街景', () => {
  it('窗框、門與屋簷模組平移後左右置中，才會對齊窗洞', () => {
    const b = readFileSync('src/assets/scene/props.glb'), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), names: string[] = [];
    const mat = (n: any) => n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().makeScale(...(n.scale ?? [1, 1, 1]) as [number, number, number]).setPosition(...(n.translation ?? [0, 0, 0]) as [number, number, number]);
    for (const root of j.scenes[j.scene ?? 0].nodes.map((i: number) => j.nodes[i])) { if (!FACADE.test(root.name)) continue; names.push(root.name); let lo = 9e9, hi = -9e9;
      const walk = (n: any, m: Matrix4) => { const w = m.clone().multiply(mat(n)); if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) { const a = j.accessors[p.attributes.POSITION], q = a.normalized ? ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 } as Record<number, number>)[a.componentType] : 1; for (const v of [a.min, a.max]) { const x = new Vector3(...v.map((k: number) => k / q) as [number, number, number]).applyMatrix4(w).x; lo = Math.min(lo, x); hi = Math.max(hi, x); } } for (const c of n.children ?? []) walk(j.nodes[c], w); };
      walk(root, new Matrix4()); expect(Math.abs((lo + hi) / 2 + MODULE_X), root.name).toBeLessThan(.03); }
    expect(names).toEqual(expect.arrayContaining(['win_l', 'win_s', 'win_d', 'door_l', 'door_s', 'crown']));
  });
  it('圍牆在八個關口都剛好接到門柱，不伸進門洞也不留縫', () => {
    for (const g of GATES) { const v = Math.abs(g.z) > 200, half = (v ? HALF_X : HALF_Z) - .7, s = (v ? g.x : g.z) + half, P = panels(half * 2, [s]);
      const left = P.filter(p => p.s < s).at(-1)!, right = P.find(p => p.s > s)!; expect(s - (left.s + left.w / 2)).toBeCloseTo(5.6); expect(right.s - right.w / 2 - s).toBeCloseTo(5.6); expect(P.reduce((n, p) => n + p.w, 0)).toBeCloseTo(half * 2 - 11.2); for (const p of P) expect(Math.abs(p.w - 5)).toBeLessThan(1); }
  });
  it('擺設、家具與牆不會互相穿插', () => {
    const B = city.boxes.filter(b => b.kind !== 'wall'), bad: string[] = [];
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.kind === 'shed' && b.kind === 'shed' || Math.abs(a.x - b.x) > 45 || !level(a, b)) continue; if ((overlap(a, b)?.d ?? 0) > .05) bad.push(`${a.kind}/${b.kind} ${a.x.toFixed(1)},${a.z.toFixed(1)}`); }
    expect(bad).toEqual([]);
  });
  it('小物碰到牆會被推到牆外，推不開就不放', () => {
    const air = new Around(city), s = city.sheds.find(s => s.use === 'house')!; let moved = 0;
    for (const b of [...city.buildings, ...city.sheds]) for (let k = 0; k < 40; k++) { const side = k % 2 ? 1 : -1, [x, z] = out(b, (k / 40 - .5) * b.w, side * (b.d / 2 + .1)), q = air.fit(x, z, .33); if (!q) continue; moved++; for (const r of [...city.buildings, ...city.sheds]) if (Math.abs(r.x - q[0]) < 40) expect(gap(r, ...q)).toBeGreaterThan(.31); expect(Math.hypot(q[0] - x, q[1] - z)).toBeLessThanOrEqual(1.1); }
    expect(moved).toBeGreaterThan(1000); expect(air.fit(s.x, s.z, .33)).toBeNull();
  });
  it('坡地上的東西順著地面，四角不懸空', () => {
    const bad: string[] = []; let tilted = 0; for (const p of city.props) { const [hx, hz] = SIZE[p.kind]; if (!hx || p.y || city.sheds.some(s => gap(s, p.x, p.z) < 0)) continue; const r = rest(p, SIZE[p.kind], city.sheds); if (r.rx || r.rz) tilted++; for (const u of [-1, 1]) for (const v of [-1, 1]) { const [x, y, z] = lean(r, p.yaw, u * hx, 0, v * hz), h = r.y + y - ground(p.x + x, p.z + z); if (h > .1) bad.push(`${p.kind} ${p.x.toFixed(1)},${p.z.toFixed(1)} ${h.toFixed(2)}`); } }
    expect(bad).toEqual([]); expect(tilted).toBeGreaterThan(20);
  });
  it('模型多轉一個角度，傾斜的坡面仍然一樣', () => {
    const r = { y: 0, rx: .3, rz: -.2 }, n = lean(r, .7, 0, 1, 0), [rx, rz] = twist(r, 1.9), m = lean({ y: 0, rx, rz }, 2.6, 0, 1, 0); m.forEach((v, i) => expect(v).toBeCloseTo(n[i]));
  });
  it('木堆與板材不擋門窗前 2 m', () => { const D = city.sheds.flatMap(s => fronts(s)), P = city.boxes.filter(b => PILES.has(b.kind)); expect(P.length).toBeGreaterThan(20); expect(P.filter(b => D.some(d => overlap(b, d)))).toEqual([]); });
  it('接戶線停在屋簷外側，電線不穿過樹冠', () => {
    const D = drops(city), L = spans(city); expect(D.length).toBeGreaterThan(15); expect(city.trees.filter(t => wireGap(L, t.x, t.z) < crown(t))).toEqual([]);
    for (const d of D) { const g = gap(d.shed, ...d.head), [u, v] = into(d.shed, ...d.head); expect(g).toBeGreaterThan(0); expect(g).toBeLessThan(.1); expect(d.shed.ridge === 'z' ? Math.abs(u) > d.shed.w / 2 : Math.abs(v) > d.shed.d / 2).toBe(true); expect(d.y).toBeGreaterThan(d.wall); }
  });
  it('樹冠不伸進房舍與車庫，樹幹碰撞跟著樹移動', () => {
    const H = houses(city), T = new Map(city.boxes.filter(b => b.kind === 'tree').map(b => [`${b.x},${b.z}`, b])); expect(city.trees.length).toBeGreaterThan(1400);
    expect(city.trees.filter(t => H.some(h => gap(h, t.x, t.z) < reach(t)))).toEqual([]); for (const t of city.trees) expect(T.get(`${t.x},${t.z}`)?.hx).toBeCloseTo(.24 * t.s, 1);
  });
  it('電桿與路燈不擋住正門', () => {
    const bad: string[] = []; for (const b of city.boxes) { if (b.kind !== 'pole' && b.kind !== 'lamp') continue; for (const s of city.sheds) { const f = s.front ? -1 : 1, [u, v] = into(s, b.x, b.z), d = v * f - s.d / 2; if (d > 0 && d < 9 && s.holes.some(h => h.side === s.front && !h.y0 && Math.abs(u - h.at) < h.w / 2)) bad.push(`${b.kind} ${b.x.toFixed(1)},${b.z.toFixed(1)}`); } }
    expect(bad).toEqual([]); const at = new Set(city.props.filter(p => p.kind === 'pole').map(p => `${p.x},${p.z}`)); for (const l of city.wires) for (const [x, z] of l) expect(at.has(`${x},${z}`)).toBe(true);
  });
  it('住宅的木柵欄至少兩截相連，不伸進車道', () => {
    const P = city.boxes.filter(b => b.kind === 'picket'); for (const s of city.sheds) { if (s.use !== 'house') continue; const f = s.front ? -1 : 1; for (const e of [-1, 1]) { const n = P.filter(b => { const [u, v] = into(s, b.x, b.z); return Math.sign(u) === e && Math.abs(u) < 7.5 && v * f > s.d / 2 && v * f < s.d / 2 + 5.2; }).length; expect(n).not.toBe(1); } }
    for (const b of P) for (const [ax, az, bx, bz] of city.drives) for (const i of [-1, 0, 1]) { const [x, z] = out(b, i * b.hx, 0), dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); expect(Math.hypot(x - ax - dx * t, z - az - dz * t)).toBeGreaterThan(1.35); }
  });
  it('橋面與車道不長植物，斷橋殘段擋得住人', () => {
    for (const z of BRIDGES) for (const u of [-14, 0, 14]) for (const v of [-5.4, 0, 5.4]) expect(built(city, river(z) + u, z + v)).toBe(true); for (const [ax, az, bx, bz] of city.drives) expect(built(city, (ax + bx) / 2, (az + bz) / 2)).toBe(true);
    expect(built(city, 0, 0)).toBe(false); expect(city.boxes.some(b => b.kind === 'rail' && gap({ x: b.x, z: b.z, w: b.hx * 2, d: b.hz * 2, yaw: b.yaw }, STUMP.x, STUMP.z) < 0 && b.y1 === STUMP.top)).toBe(true);
  });
  it('附近店家抽到同一塊招牌時換一塊', () => {
    const c = { buildings: [] } as unknown as typeof city, a = [0, 1, 2, 3].map(k => fresh(c, [k * 5, 0, 0], 6)), n = fresh(c, [0, 0, 0], 22); expect(new Set(a).size).toBe(4); expect(a.every(v => v < 16)).toBe(true); expect(n).toBe(22); expect(fresh(c, [0, 0, 200], 6)).toBe(6);
  });
});
