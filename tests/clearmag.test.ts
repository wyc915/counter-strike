import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { newPose } from '../src/weapons/kit';
import { pose } from '../src/action';
import { AUG, DEAGLE } from '../src/data/weapons';

const ctx = new Proxy({}, { get: () => () => ({}), set: () => true }); vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
const { buildAUG } = await import('../src/weapons/aug');
const count = (o: THREE.Object3D) => (o.getObjectsByProperty('name', 'rounds') as THREE.InstancedMesh[]).map(m => m.count);
it('AUG 透明彈匣：每射一發，裡面就少一發子彈', () => {
  const g = buildAUG(); expect(count(g.root)).toEqual([30, 30, 30]); const y: number[] = [];
  for (let mag = 30; mag >= 0; mag--) { pose({ S: AUG, r: null, boltT: 9, mag, reserve: 90, rounds: mag + 1, held: false }, g.pose); g.update(); expect(count(g.root)).toEqual([mag, mag, mag]); y.push(g.root.getObjectByName('follower')!.position.y); }
  for (let i = 1; i < y.length; i++) expect(y[i]).toBeGreaterThan(y[i - 1]); // 托彈板跟著往上推
});
it('AUG 霧面彈匣：外殼不透明，影子跟著子彈一起變少並往上移', () => {
  const g = buildAUG(), m = g.parts.magazine, s = m.getObjectByName('ghosts') as THREE.InstancedMesh, r = m.getObjectByName('rounds') as THREE.InstancedMesh, a = new THREE.Matrix4(), b = new THREE.Matrix4();
  for (const n of [30, 24, 18, 12, 11, 3, 0, 30]) { g.load!(m, n); expect(s.count).toBe(Math.max(0, n - 11)); for (let i = 0; i < s.count; i++) { s.getMatrixAt(i, a); r.getMatrixAt(i + 11, b); expect(a.elements[12]).toBeCloseTo(b.elements[12]); expect(a.elements[13]).toBeCloseTo(b.elements[13]); expect(a.elements[0]).toBeCloseTo(b.elements[0]); expect(Math.sign(a.elements[10])).toBe(Math.sign(b.elements[14])); } } // 靠哪一側，哪一側就較清楚
  m.traverse(o => { const q = (o as THREE.Mesh).material as THREE.Material | undefined; if (o.name === 'rounds') expect(q!.transparent).toBe(false); });
});
it('AUG 複製品的彈匣各自獨立', () => { const g = buildAUG(), c = g.root.clone(); g.load!(c.getObjectByName('magazine')!, 7); expect(count(c)).toEqual([7, 7, 7]); expect(count(g.root)).toEqual([30, 30, 30]); });
it('不透明彈匣只顯示彈匣口的兩發', () => { const p = newPose(); pose({ S: DEAGLE, r: null, boltT: 9, mag: 6, reserve: 0, rounds: 7, held: false }, p); expect(p.rounds).toBe(2); });
