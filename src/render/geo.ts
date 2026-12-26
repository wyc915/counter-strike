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
/** 截面放樣：每個截面為 [x1, y1, x2, y2, 半寬, 方正度]，兩點是側面照上量到的前後（或上下）緣；方正度 2 為橢圓，越大越方。 */
export type Sec = [number, number, number, number, number, number?];
export function loft(secs: Sec[], end = 2, sub = 6, seg = 40): Geo {
  const S = secs.map(s => [s[0], s[1], s[2], s[3], s[4], s[5] ?? 2.6]), n = S.length, rows: number[][] = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sub; j++) {
    const t = j / sub, a = S[Math.max(i - 1, 0)], b = S[i], c = S[i + 1], d = S[Math.min(i + 2, n - 1)];
    rows.push(b.map((v, k) => { const m0 = i ? (c[k] - a[k]) / 2 : c[k] - v, m1 = i + 2 < n ? (d[k] - v) / 2 : c[k] - v; const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1; }));
  }
  rows.push(S[n - 1]);
  const ring = (s: number[], inset: number, dx = 0, dy = 0) => {
    const cx = (s[0] + s[2]) / 2 + dx, cy = (s[1] + s[3]) / 2 + dy, ux = (s[0] - s[2]) / 2, uy = (s[1] - s[3]) / 2, a = Math.hypot(ux, uy), f = Math.max(.05, (a - inset) / a), w = Math.max(.05, s[4] - inset), e = 2 / s[5];
    return Array.from({ length: seg }, (_, i) => { const t = i / seg * PI * 2, c = Math.cos(t), q = Math.sin(t), k = Math.sign(c) * Math.abs(c) ** e * f; return [cx + ux * k, cy + uy * k, Math.sign(q) * Math.abs(q) ** e * w]; });
  };
  const mid = (s: number[]) => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], R: number[][][] = [];
  const capAt = (s: number[], p: number[]) => { const a = mid(s), b = mid(p), l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l * end, y = (b[1] - a[1]) / l * end; return [1, .55, .2].map((k, i) => ring(s, end * [0, .12, .45][i], x * k, y * k)).concat([ring(s, end)]); };
  const first = capAt(rows[0], rows[1]).reverse(), last = capAt(rows[rows.length - 1], rows[rows.length - 2]);
  const len = (a: number[], b: number[]) => Math.hypot(mid(a)[0] - mid(b)[0], mid(a)[1] - mid(b)[1]);
  R.push(...first, ...rows.filter(r => len(r, rows[0]) > end * 1.05 && len(r, rows[rows.length - 1]) > end * 1.05).map(r => ring(r, 0)), ...last);
  const v: number[] = [], tri = (a: number[], b: number[], c: number[]) => v.push(...a, ...b, ...c);
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; tri(R[i][j], R[i + 1][j], R[i][k]); tri(R[i][k], R[i + 1][j], R[i + 1][k]); }
  const fan = (r: number[][], flip: boolean) => { const c = [0, 1, 2].map(k => r.reduce((s, p) => s + p[k], 0) / seg); for (let j = 0; j < seg; j++) { const a = r[j], b = r[(j + 1) % seg]; flip ? tri(c, b, a) : tri(c, a, b); } };
  fan(R[0], false); fan(R[R.length - 1], true);
  let vol = 0; for (let i = 0; i < v.length; i += 9) vol += v[i] * (v[i + 4] * v[i + 8] - v[i + 5] * v[i + 7]) - v[i + 1] * (v[i + 3] * v[i + 8] - v[i + 5] * v[i + 6]) + v[i + 2] * (v[i + 3] * v[i + 7] - v[i + 4] * v[i + 6]);
  if (vol < 0) for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k], v[i + 3 + k]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
/** 圓條沿路徑彎折，兩端以半球收尾 */
export function wire(pts: [number, number, number][], r: number, seg = 48, tension = .5): Geo {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', tension), ball = (p: [number, number, number]) => clean(new THREE.SphereGeometry(r, 14, 10)).translate(...p);
  return merge([clean(new THREE.TubeGeometry(c, seg, r, 14)), ball(pts[0]), ball(pts[pts.length - 1])]);
}
/** 等厚扁條（護弓）：pts 為中心線，角落依圓角半徑彎折 */
export function band(pts: Pt[], width: number, thick: number, z = 0): Geo {
  const p = new THREE.Path(), n = pts.length; p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n - 1; i++) { const q = pts[i], a = pts[i - 1], b = pts[i + 1], la = Math.hypot(a[0] - q[0], a[1] - q[1]), lb = Math.hypot(b[0] - q[0], b[1] - q[1]), r = Math.min(q[2] ?? 1, la * .49, lb * .49); p.lineTo(q[0] + (a[0] - q[0]) * r / la, q[1] + (a[1] - q[1]) * r / la); p.quadraticCurveTo(q[0], q[1], q[0] + (b[0] - q[0]) * r / lb, q[1] + (b[1] - q[1]) * r / lb); }
  p.lineTo(pts[n - 1][0], pts[n - 1][1]);
  const L = p.getPoints(8).filter((q, i, a) => !i || q.distanceTo(a[i - 1]) > .05), off = (s: number) => L.map((q, i) => { const d = L[Math.min(i + 1, L.length - 1)].clone().sub(L[Math.max(i - 1, 0)]).normalize(); return new THREE.Vector2(q.x - d.y * s, q.y + d.x * s); });
  return plate(new THREE.Shape([...off(thick / 2), ...off(-thick / 2).reverse()]), width, Math.min(.8, thick * .3), z, 2);
}
/** 通過各點的平滑曲線取樣 */
export function smooth2(pts: [number, number][], n = 24): Pt[] { return new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(n).map(p => [p.x, p.y]); }
