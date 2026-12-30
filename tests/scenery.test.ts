import { describe, expect, it } from 'vitest';
// @ts-expect-error 專案未安裝 Node 型別，只有這裡需要讀檔
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { HALF_X, HALF_Z } from '../src/core/land';
import { GATES } from '../src/core/wild';
import { FACADE, MODULE_X } from '../src/world/kit';
import { panels } from '../src/world/outskirts';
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
});
