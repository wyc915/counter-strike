import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { newPose } from '../src/weapons/kit';
import { pose } from '../src/action';
import { AUG, DEAGLE, M10, P90 } from '../src/data/weapons';

const ctx = new Proxy({}, { get: () => () => ({}), set: () => true }); vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
const { buildAUG } = await import('../src/weapons/aug'), { buildP90 } = await import('../src/weapons/p90'), { buildM10 } = await import('../src/weapons/m10');
const count = (o: THREE.Object3D) => (o.getObjectsByProperty('name', 'rounds') as THREE.InstancedMesh[]).map(m => m.count);
it('AUG 透明彈匣：每射一發，裡面就少一發子彈', () => {
  const g = buildAUG(); expect(count(g.root)).toEqual([30, 30, 30]); const y: number[] = [];
  for (let mag = 30; mag >= 0; mag--) { pose({ S: AUG, r: null, boltT: 9, mag, reserve: 90, rounds: mag + 1, held: false }, g.pose); g.update(); expect(count(g.root)).toEqual([mag, mag, mag]); y.push(g.root.getObjectByName('follower')!.position.y); }
  for (let i = 1; i < y.length; i++) expect(y[i]).toBeGreaterThan(y[i - 1]); // 托彈板跟著往上推
});
it('霧面彈匣：彈簧是一條連續的立體線圈，從托彈板一路接到匣底，不超出內腔', () => {
  for (const [g, half, axis] of [[buildAUG(), [42, 59, 11.4], 1], [buildP90(), [122, 10, 22], 0]] as const) for (const n of [2, 15, 28]) {
    const m = g.parts.magazine; g.load!(m, n); const c = m.getObjectByName('coil') as THREE.InstancedMesh, M = new THREE.Matrix4(), end = (k: number, s: number) => { c.getMatrixAt(k, M); const e = M.elements, l = Math.hypot(e[4], e[5], e[6]), u = (l - .3) / l; return new THREE.Vector3(e[12] + e[4] * s * u / 2, e[13] + e[5] * s * u / 2, e[14] + e[6] * s * u / 2); };
    for (let k = 1; k < c.count; k++) expect(end(k, -1).distanceTo(end(k - 1, 1))).toBeLessThan(.01); // 每一小段首尾相接
    const all = [...Array(c.count)].flatMap((_, k) => [end(k, -1), end(k, 1)]), span = (i: number) => { const v = all.map(p => p.getComponent(i)); return Math.max(...v) - Math.min(...v); }; for (const i of [0, 1, 2]) if (i !== axis) expect(span(i)).toBeLessThan(half[i] * 2); expect(span(2)).toBeGreaterThan(12);
    const f = m.getObjectByName('follower')!.position.getComponent(axis), near = Math.min(...all.map(p => Math.abs(p.getComponent(axis) - f))); expect(near).toBeLessThan(10);
  }
}, 30000);
it('AUG 複製品的彈匣各自獨立', () => { const g = buildAUG(), c = g.root.clone(); g.load!(c.getObjectByName('magazine')!, 7); expect(count(c)).toEqual([7, 7, 7]); expect(count(g.root)).toEqual([30, 30, 30]); });
it('不透明彈匣只顯示彈匣口的兩發', () => { const p = newPose(); pose({ S: DEAGLE, r: null, boltT: 9, mag: 6, reserve: 0, rounds: 7, held: false }, p); expect(p.rounds).toBe(2); });
it('P90 霧面彈匣：每射一發少一發，托彈板往槍口反方向推，彈簧不會超出彈匣', () => {
  const g = buildP90(), x: number[] = []; for (let mag = 50; mag >= 0; mag--) { pose({ S: P90, r: null, boltT: 9, mag, reserve: 90, rounds: mag + 1, held: false }, g.pose); g.update(); expect(new Set(count(g.root))).toEqual(new Set([mag])); x.push(g.root.getObjectByName('follower')!.position.x); }
  for (let i = 1; i < x.length; i++) expect(x[i]).toBeLessThan(x[i - 1]);
  const c = g.root.clone(); g.load!(c.getObjectByName('magazine')!, 7); expect(new Set(count(c))).toEqual(new Set([7])); expect(new Set(count(g.root))).toEqual(new Set([0]));
}, 30000);
it('M10 彈巢：每射一發轉 60 度、留一個空彈殼；退殼後膛室清空，裝彈後六發全滿', () => {
  const g = buildM10(), c = g.parts.cylinder, n = (k: string) => c.getObjectsByProperty('name', k).filter(o => o.visible).length, st = (mag: number, t = -1) => { pose({ S: M10, r: t < 0 ? null : { t: t * M10.reloadEmpty, dur: M10.reloadEmpty, empty: true, n: 6, loaded: 0 }, boltT: 9, mag, reserve: 60, rounds: mag, held: false }, g.pose); g.update(); };
  for (let mag = 6; mag >= 0; mag--) { st(mag); expect([n('live'), n('spent')]).toEqual([mag, 6 - mag]); expect(c.rotation.x).toBeCloseTo((6 - mag) * Math.PI / 3); }
  st(0, .2); expect(g.pose.lid).toBe(1); expect(n('spent')).toBe(6); st(0, .40); expect([n('live'), n('spent')]).toEqual([0, 0]); st(0, .74); expect([n('live'), n('spent')]).toEqual([6, 0]); st(0, 1); expect(g.pose.lid).toBe(0);
}, 30000);
it('霧面彈匣：射擊後子彈、托彈板被彈簧推一格，連發時在下一發前到位，彈簧越推越長', () => {
  for (const [S, g, axis] of [[AUG, buildAUG(), 'y'], [P90, buildP90(), 'x']] as const) {
    const n = 12, at = (mag: number, boltT: number, mode = 1, rounds = mag + 1) => { g.pose.mode = mode; pose({ S, r: null, boltT, mag, reserve: 90, rounds, held: false }, g.pose); g.update(); return g.root.getObjectByName('follower')!.position[axis]; };
    const before = at(n + 1, 9), t = [0, .03, .06, .09, .12, .2].map(b => at(n, b)), after = at(n, 9); expect(t[0]).toBeCloseTo(before); expect(t[5]).toBeCloseTo(after);
    for (let i = 1; i < t.length; i++) expect(Math.abs(t[i] - after)).toBeLessThanOrEqual(Math.abs(t[i - 1] - after)); expect(Math.abs(t[2] - after)).toBeGreaterThan(.1);
    expect(at(n, 60 / S.rpm, 2)).toBeCloseTo(after); expect(at(0, 0, 1, 0)).toBeCloseTo(at(0, 9)); // 連發趕得上；最後一發打完沒有東西可推
    const i = axis === 'x' ? 0 : 1, coil = g.parts.magazine.getObjectByName('coil') as THREE.InstancedMesh, m = new THREE.Matrix4(), long = (mag: number) => { at(mag, 9); const v = [...Array(coil.count)].map((_, k) => { coil.getMatrixAt(k, m); return m.elements[12 + i]; }); return Math.max(...v) - Math.min(...v); };
    expect(long(2)).toBeGreaterThan(long(S.magSize / 2) + 20); expect(long(S.magSize / 2)).toBeGreaterThan(long(S.magSize - 2) + 20);
  }
}, 30000);
