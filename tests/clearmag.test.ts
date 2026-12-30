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
it('AUG 複製品的彈匣各自獨立', () => { const g = buildAUG(), c = g.root.clone(); g.load!(c.getObjectByName('magazine')!, 7); expect(count(c)).toEqual([7, 7, 7]); expect(count(g.root)).toEqual([30, 30, 30]); });
it('不透明彈匣只顯示彈匣口的兩發', () => { const p = newPose(); pose({ S: DEAGLE, r: null, boltT: 9, mag: 6, reserve: 0, rounds: 7, held: false }, p); expect(p.rounds).toBe(2); });
