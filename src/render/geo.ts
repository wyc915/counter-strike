import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
/** 建模單位為 mm；+x 槍口、+y 上、+z 槍身右側，原點在機匣前緣的槍管軸線上。 */
export type Geo = THREE.BufferGeometry;
export type Pt = [number, number, number?]; // x, y, 圓角半徑
const PI = Math.PI;

export function clean(g: Geo): Geo {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k);
  o.clearGroups(); return o;
}
export function poly(pts: Pt[], hole = false): THREE.Shape {
  const s = (hole ? new THREE.Path() : new THREE.Shape()) as THREE.Shape, n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(p[2] ?? 0, la * .49, lb * .49);
    const from = [p[0] + (a[0] - p[0]) * r / la, p[1] + (a[1] - p[1]) * r / la] as const;
    if (i) s.lineTo(...from); else s.moveTo(...from);
    if (r) s.quadraticCurveTo(p[0], p[1], p[0] + (b[0] - p[0]) * r / lb, p[1] + (b[1] - p[1]) * r / lb);
  });
  s.closePath(); return s;
}
export function circle(r: number, x = 0, y = 0) { const s = new THREE.Shape(); s.absarc(x, y, r, 0, PI * 2, false); return s; }
export function slot(cx: number, cy: number, w: number, h: number) {
  const r = Math.min(w, h) / 2, x = w / 2, y = h / 2;
  return poly([[cx - x, cy - y, r], [cx + x, cy - y, r], [cx + x, cy + y, r], [cx - x, cy + y, r]]);
}
/** 側面輪廓沿 z 擠出，置中於 z。 */
export function plate(s: THREE.Shape, width: number, bevel = .6, z = 0, seg = 3, bevelSize = bevel, curve = 8): Geo {
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize, bevelOffset: -bevelSize, bevelSegments: seg, curveSegments: curve });
  g.translate(0, 0, z - width / 2 + bevel); return clean(g);
}
/** 截面座標為 (z, y)，沿 x 從 x0 擠出到 x1。 */
export function alongX(s: THREE.Shape, x0: number, x1: number, bevel = .5, seg = 2, curve = 8): Geo {
  const g = plate(s, x1 - x0, bevel, 0, seg, bevel, curve); g.rotateY(PI / 2); g.translate((x0 + x1) / 2, 0, 0); return g;
}
/** 繞 x 軸的車削件，profile = [x, r]，頭尾自動封閉。 */
export function lathe(profile: [number, number][], seg = 40): Geo {
  const p = [...profile];
  if (p[0][1] > 0) p.unshift([p[0][0], 0]);
  if (p[p.length - 1][1] > 0) p.push([p[p.length - 1][0], 0]);
  const g = new THREE.LatheGeometry(p.map(([x, r]) => new THREE.Vector2(r, x)), seg);
  g.rotateZ(-PI / 2); return clean(g);
}
/** 兩端倒角的圓柱。 */
export function rod(x0: number, x1: number, r: number, c = .5, seg = 32) { return lathe([[x0, r - c], [x0 + c, r], [x1 - c, r], [x1, r - c]], seg); }
export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = .5): Geo {
  const g = new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 3, r); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return clean(g);
}
export function move(g: Geo, x: number, y: number, z: number) { g.translate(x, y, z); return g; }
export function rot(g: Geo, axis: 'x' | 'y' | 'z', a: number) { axis === 'x' ? g.rotateX(a) : axis === 'y' ? g.rotateY(a) : g.rotateZ(a); return g; }
/** 沿 z 軸的插銷 */
export function pin(x: number, y: number, r: number, z0: number, z1: number, c = .5, seg = 24) { return move(rot(rod(z0, z1, r, c, seg), 'y', -PI / 2), x, y, 0); }
export const merge = (gs: Geo[]) => mergeGeometries(gs.map(clean))!;

const ev = new Evaluator(); ev.useGroups = false; ev.attributes = ['position', 'normal'];
/** a 減去 cuts；cuts 之間不可重疊，重疊時請分次呼叫。 */
export function cut(a: Geo, ...cuts: Geo[]): Geo {
  const A = new Brush(a), B = new Brush(cuts.length > 1 ? merge(cuts) : cuts[0]);
  A.updateMatrixWorld(); B.updateMatrixWorld();
  return clean((ev.evaluate(A, B, SUBTRACTION) as THREE.Mesh).geometry);
}
/** 面積加權法線：大平面保持平整，倒角產生連續反光。 */
export function shade(g: Geo, crease = 42): Geo {
  g = clean(g); if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position.array, n = p.length / 9, cos = Math.cos(crease * PI / 180);
  const fn = new Float32Array(n * 3), area = new Float32Array(n), map = new Map<number, number[]>(), keys = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * 9, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1e-9;
    fn.set([x / l, y / l, z / l], i * 3); area[i] = l;
    for (let k = 0; k < 3; k++) {
      const key = ((Math.round(p[o + k * 3] * 100) + 100000) * 100000 + Math.round(p[o + k * 3 + 1] * 100) + 50000) * 40000 + Math.round(p[o + k * 3 + 2] * 100) + 20000;
      keys[i * 3 + k] = key; const l = map.get(key); l ? l.push(i) : map.set(key, [i]);
    }
  }
  const out = new Float32Array(p.length);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    let x = 0, y = 0, z = 0; const a = i * 3;
    for (const j of map.get(keys[a + k])!) {
      const b = j * 3;
      if (fn[a] * fn[b] + fn[a + 1] * fn[b + 1] + fn[a + 2] * fn[b + 2] >= cos) { x += fn[b] * area[j]; y += fn[b + 1] * area[j]; z += fn[b + 2] * area[j]; }
    }
    const l = Math.hypot(x, y, z); l > 1e-9 ? out.set([x / l, y / l, z / l], i * 9 + k * 3) : out.set(fn.subarray(a, a + 3), i * 9 + k * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
/** MIL-STD-1913 皮卡汀尼導軌：頂面 y=0，槽距 10.01 mm、槽寬 5.23 mm、槽深 3 mm。 */
export function rail(x0: number, x1: number): Geo {
  const low = poly([[-10.4, -3], [-7.8, -5.6], [-7.8, -9], [7.8, -9], [7.8, -5.6], [10.4, -3]]);
  const top = poly([[-7.9, 0, .3], [-10.6, -2.7, .3], [-10.6, -3.1], [10.6, -3.1], [10.6, -2.7, .3], [7.9, 0, .3]]);
  const gs = [alongX(low, x0, x1, .3, 1)], n = Math.floor((x1 - x0 + 5.23) / 10.01), s = x0 + (x1 - x0 - (n * 10.01 - 5.23)) / 2;
  for (let i = 0; i < n; i++) gs.push(alongX(top, s + i * 10.01, s + i * 10.01 + 4.78, .3, 1));
  return merge(gs);
}
