import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { describe, expect, it } from 'vitest';
import { Armory } from '../src/armory';
import { SIGHTS } from '../src/core/sights';
import { ARSENAL } from '../src/weapons';
import type { Pose } from '../src/weapons/kit';

/** 穿模檢查：活動件推到各行程位置，不可插進其他零件的實體（靜止時已相嵌的部分除外）。 */
const ctx = new Proxy({}, { get: (_, k) => k === 'measureText' ? () => ({ width: 1 }) : () => ({}), set: () => true });
(globalThis as any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const POSES: Partial<Pose>[] = [{ bolt: .3 }, { bolt: .65 }, { bolt: 1 }, { charge: .5 }, { charge: 1 }, { bolt: 1, charge: 1 }, { trigger: 1 }, { collapsed: .5 }, { collapsed: 1 }, { bolt: 1, collapsed: 1 }, { mode: 0 }, { mode: 1 }, { mode: 2 }, { mag: .04, lid: 1 }, { mag: .15, lid: 1 }, { mag: .4, lid: 1 }, { lid: .4 }, { lid: 1 }, { turn: .5 }, { turn: 1 }, { turn: 1, bolt: .5 }];
/** 允許的接觸誤差（mm） */
const TOL = .9;
const ray = new THREE.Ray(), DIRS = [[.31, .83, .464], [-.71, .23, .66], [.52, -.61, -.6], [-.37, -.79, .49], [.83, .19, -.52]].map(d => new THREE.Vector3(...d as [number, number, number]).normalize()), hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };

function solid(m: THREE.Mesh) {
  const bvh = new MeshBVH(m.geometry), n = new THREE.Vector3(), t = new THREE.Triangle(), pos = m.geometry.attributes.position, idx = m.geometry.index!;
  return (p: THREE.Vector3) => { // 帶號穿越數 > 0 表示在實體內；回傳離表面的深度
    if (!bvh.getBoundingBox(new THREE.Box3()).containsPoint(p)) return 0;
    let votes = 0; // 五個方向取多數，避免光線擦過邊線誤判
    for (const dir of DIRS) { ray.set(p, dir); let w = 0; for (const h of bvh.raycast(ray, THREE.DoubleSide)) { const i = h.faceIndex! * 3; t.setFromAttributeAndIndices(pos as THREE.BufferAttribute, idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)); t.getNormal(n); w += Math.sign(n.dot(dir)); } if (w > 0) votes++; }
    return votes > 2 ? (bvh.closestPointToPoint(p, hit as never), hit.distance) : 0;
  };
}
describe('穿模檢查', () => {
  for (const { id, build } of ARSENAL.map(a => ({ id: a.spec.id, build: a.build })))
    it(id, () => {
      const gun = build(), base = { ...gun.pose, optic: '' as const }, body = gun.root, meshes: { m: THREE.Mesh; part: string; pts: THREE.Vector3[]; inside: (p: THREE.Vector3) => number }[] = [];
      for (const [part, g] of Object.entries(gun.parts) as [string, THREE.Group][]) g.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh || m.geometry.type !== 'BufferGeometry') return;
        const p = m.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 1500)), pts: THREE.Vector3[] = []; for (let i = 0; i < p.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(p, i));
        meshes.push({ m, part, pts, inside: solid(m) });
      });
      const set = (q: Partial<Pose>) => { Object.assign(gun.pose, base, q, gun.spec.clipReload && q.mag !== undefined ? { bolt: 1, turn: 1 } : {}); // 橋夾只在槍機拉開時裝填
        gun.update(); body.updateMatrixWorld(true); return meshes.map(e => e.m.matrixWorld.clone()); };
      const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
      const rest = set({}), out = new Map<string, { d: number; s: string }>(), inv = new THREE.Matrix4(), v = new THREE.Vector3(), r = new THREE.Vector3(), rel = new THREE.Matrix4(), relR = new THREE.Matrix4(), toBody = new THREE.Matrix4();
      for (const q of POSES) {
        const now = set(q), moved = now.map((x, i) => !x.equals(rest[i])); if (!moved.some(Boolean)) continue;
        for (let i = 0; i < meshes.length; i++) if (moved[i] && shown(meshes[i].m)) for (let j = 0; j < meshes.length; j++) {
          if (meshes[i].part === meshes[j].part || !shown(meshes[j].m)) continue;
          rel.copy(inv.copy(now[j]).invert()).multiply(now[i]); relR.copy(inv.copy(rest[j]).invert()).multiply(rest[i]); if (rel.elements.every((e, k) => Math.abs(e - relR.elements[k]) < 1e-6)) continue;
          const a = meshes[i], b = meshes[j], at = new THREE.Vector3(); let worst = 0, n = 0;
          for (const p of a.pts) { const d = b.inside(v.copy(p).applyMatrix4(rel)); if (d > TOL && b.inside(r.copy(p).applyMatrix4(relR)) < TOL) { n++; if (d > worst) { worst = d; at.copy(v).applyMatrix4(toBody.copy(b.m.matrix).premultiply(b.m.parent!.matrix)); } } }
          const key = `${a.part} → ${b.part}`; if (n > 1 && worst > (out.get(key)?.d ?? 0)) out.set(key, { d: worst, s: `${key}：${JSON.stringify(q)} 深 ${worst.toFixed(1)} mm，${n} 點，約 (${at.toArray().map(x => x.toFixed(0))})` });
        }
      }
      expect([...out.values()].map(x => x.s)).toEqual([]);
    }, 60000);
});
it('掉落物與隊友手上的槍只帶裝上的那種瞄準鏡，光點也在', () => {
  const A = new Armory(); for (const [id, list] of Object.entries(SIGHTS)) for (const s of ['', ...list] as const) { const n: string[] = []; A.model(id, s)!.traverse(o => { if (['dot', 'holo', 'reticle'].includes(o.name)) n.push(o.name); }); expect(n).toEqual(s ? [s, 'reticle'] : []); }
}, 60000);
