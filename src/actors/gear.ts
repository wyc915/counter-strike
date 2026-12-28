import * as THREE from 'three';
import { type Anatomy, NOISE } from './body';
import type { Surf } from './skins';
/** 隊員的頭飾：依各自的頭形量出尺寸，全部掛在 head 骨上 */
const { smoothstep: ss, lerp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Fit { /** 橢球中心（head 骨座標）與半徑 */ c: THREE.Vector3; r: THREE.Vector3 }
export function fit(A: Anatomy, surf: Surf): Fit {
  const h = A.at('head'), o = V(0, A.eye.y + .028, h.z + .004), d = (x: number, y: number, z: number) => surf(o, V(x, y, z))?.p.distanceTo(o) ?? .1, f = d(0, .12, 1), b = d(0, .12, -1), s = Math.max(d(1, .1, 0), d(1, .1, -.35), d(1, .3, 0)), t = d(0, 1, -.1);
  return { c: o.clone().add(V(0, 0, (f - b) / 2)).sub(h), r: V(s, t, (f + b) / 2) };
}
type Fabric = 'cloth' | 'knit' | 'plain';
function material(color: number, kind: Fabric, rough = .9) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide }); if (kind === 'plain') return m;
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat q=fbm(vB*70.); ${kind === 'knit' ? 'float rb=abs(sin(atan(vB.x,vB.z)*46.)); diffuseColor.rgb*=(.45+.75*rb);' : 'float seam=smoothstep(.0012,.0004,abs(fract(atan(vB.x,vB.z)*.95493+.5)-.5)*.06); diffuseColor.rgb*=(1.-.45*seam);'} diffuseColor.rgb*=.62+.75*q; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.036,.024),smoothstep(.46,.74,fbm(vB*17.+3.))*.45);`); };
  m.customProgramCacheKey = () => 'gear-' + kind; return m;
}
/** 環繞頭部的曲面：u 為繞頭的角度（0 在正前方），v 由頂到緣 */
function shell(at: (a: number, v: number) => THREE.Vector3, U = 48, W = 16, a0 = 0, a1 = Math.PI * 2) {
  const P: number[] = [], I: number[] = []; for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { P.push(...at(lerp(a0, a1, i / U), j / W).toArray()); if (i < U && j < W) { const o = j * (U + 1) + i; I.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** 橢球面上的點：t 為離頂點的角度，grow 為外擴（m） */
const pw = (x: number, k: number) => Math.sign(x) * Math.pow(Math.abs(x), k);
/** 頭頂比橢球飽滿，帽子才不會變成尖頂 */
const on = (F: Fit, a: number, t: number, grow: number) => V(Math.sin(a) * pw(Math.sin(t), .84) * (F.r.x + grow), pw(Math.cos(t), .84) * (F.r.y + grow), Math.cos(a) * pw(Math.sin(t), .84) * (F.r.z + grow));
const group = (F: Fit, ...m: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...m); g.position.copy(F.c); return g; };
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
/** 帽緣高度：前低後高或前高後低 */
const rim = (front: number, back: number) => (a: number) => lerp(back, front, .5 + .5 * Math.cos(a));

export function ballCap(F: Fit, color: number) {
  const m = material(color, 'cloth'), R = rim(1.36, 1.62), top = shell((a, v) => { const p = on(F, a, v * R(a), .012); p.y -= .010 * (1 - v); return p; });
  const bill = shell((a, v) => { const e = R(a), p = on(F, a, e, .012), k = Math.sqrt(Math.max(0, 1 - (a / 1.02) ** 2)); return p.add(V(0, -.004 * v - .030 * v * k * .4 - .016 * (a / 1.02) ** 2 * v, .078 * v * k)); }, 28, 6, -1.02, 1.02), under = bill.clone().translate(0, -.003, 0);
  return group(F, mesh(top, m), mesh(bill, m), mesh(under, material(color, 'plain')), mesh(new THREE.SphereGeometry(.006, 10, 6).translate(0, F.r.y + .004, 0), m));
}
export function boonie(F: Fit, color: number) {
  const m = material(color, 'cloth'), R = rim(1.42, 1.60), top = shell((a, v) => { const t = v * R(a), p = on(F, a, t, .014); p.y = Math.min(p.y, (F.r.y + .014) * .93 + .004 * Math.cos(a * 3)); return p; });
  const wave = (a: number) => .004 - .014 * Math.cos(a * 2) + .003 * Math.sin(a * 5), brim = shell((a, v) => on(F, a, R(a), .014).add(V(Math.sin(a) * .060 * v, (-.020 + wave(a)) * v, Math.cos(a) * .060 * v)), 60, 5);
  const band = shell((a, v) => { const p = on(F, a, R(a) - .20 * (1 - v) - .02, .0165); return p; }, 48, 2); return group(F, mesh(top, m), mesh(brim, m), mesh(band, material(new THREE.Color(color).multiplyScalar(.45).getHex(), 'plain')));
}
export function beanie(F: Fit, color: number) {
  const m = material(color, 'knit', .96), R = rim(1.40, 1.78), top = shell((a, v) => on(F, a, v * R(a), .013 + .010 * ss(1 - v, .6, 1))), cuff = shell((a, v) => { const b = v * Math.PI, e = R(a); return on(F, a, e - .36 * (.5 + .5 * Math.cos(b)), .014 + .009 * Math.sin(b)); }, 60, 8); return group(F, mesh(top, m), mesh(cuff, m));
}
/** 貝雷帽：帽身往右側垂下，皮革滾邊 */
export function beret(F: Fit, color: number) {
  const m = material(color, 'cloth', .97), R = rim(1.22, 1.52), body = shell((a, v) => { const e = R(a), t = v * e, p = on(F, a, t, .010), side = ss(-Math.sin(a), -.5, 1), puff = Math.sin(Math.min(1, v * 1.08) * Math.PI) * (.012 + .030 * side); p.add(V(Math.sin(a) * puff, -.030 * side * Math.sin(v * Math.PI), Math.cos(a) * puff)); return p; }, 60, 20);
  const band = shell((a, v) => { const b = v * Math.PI * 2, e = R(a); return on(F, a, e + .05 * Math.cos(b), .010 + .004 * Math.sin(b)); }, 60, 8), badge = mesh(new THREE.CylinderGeometry(.013, .013, .004, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f7a42, metalness: .8, roughness: .45 })); const q = on(F, .55, 1.0, .018); badge.position.copy(q); badge.rotation.set(-.25, .55, 0);
  return group(F, mesh(body, m), mesh(band, material(0x15120f, 'plain', .5)), badge);
}
export function headband(F: Fit, color: number) {
  const m = material(color, 'cloth'), band = shell((a, v) => { const e = rim(1.24, 1.62)(a); return on(F, a, e + .30 * (v - .5), .015 + .003 * Math.sin(v * Math.PI)); }, 60, 6); const g = group(F, mesh(band, m));
  for (const s of [-1, 1]) { const t = shell((a, v) => V(s * (.006 + .012 * v) + (a - .5) * .026, -.095 * v, -.012 * Math.sin(v * 2.4) - .010 * v), 4, 8, 0, 1); const o = mesh(t, m); o.position.copy(on(F, Math.PI, 1.62, .008)); g.add(o); } return g;
}
/** 抗噪耳機：頭帶、耳罩與麥克風；over 為要跨過的頭髮厚度 */
export function headset(F: Fit, color: number, over = 0) {
  const shellM = new THREE.MeshStandardMaterial({ color, roughness: .62 }), dark = new THREE.MeshStandardMaterial({ color: 0x141413, roughness: .8 }), arc = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const t = (i / 24 - .5) * Math.PI * 1.12, p = on(F, t < 0 ? -Math.PI / 2 : Math.PI / 2, Math.abs(t), .007 + over); if (Math.abs(t) > 1.2) p.x += Math.sign(t) * .012 * ss(Math.abs(t), 1.2, 1.6); return p.setZ(-.004); }));
  const strap = new THREE.TubeGeometry(arc, 40, .0062, 8).scale(1, 1, 2.1), g = group(F, mesh(strap, dark));
  for (const s of [-1, 1]) { const pad = new THREE.CapsuleGeometry(.030, .020, 6, 18).scale(.42, 1, 1), cup = new THREE.CapsuleGeometry(.026, .018, 6, 18).scale(.62, 1, 1), y = -.040; const a = mesh(pad, dark), b = mesh(cup, shellM); a.position.set(s * (F.r.x + .004 + over * .5), y, -.006); b.position.set(s * (F.r.x + .017 + over * .6), y, -.006); g.add(a, b); }
  const x = F.r.x + .018, mic = new THREE.CatmullRomCurve3([V(x, -.056, .010), V(x - .004, -.085, .050), V(x - .034, -.104, F.r.z - .004), V(.030, -.106, F.r.z + .016)]); g.add(mesh(new THREE.TubeGeometry(mic, 24, .0021, 6), dark)); const tip = mesh(new THREE.CapsuleGeometry(.006, .012, 4, 10).rotateZ(Math.PI / 2), dark); tip.position.set(.026, -.106, F.r.z + .017); g.add(tip); return g;
}
/** 推到頭盔前緣上方的護目鏡 */
export function goggles(at: THREE.Vector3, r: THREE.Vector3) {
  const g = new THREE.Group(), F: Fit = { c: at, r }, eg = (F: Fit, a: number, t: number, w: number) => V(Math.sin(a) * Math.sin(t) * (F.r.x + w), Math.cos(t) * (F.r.y + w), Math.cos(a) * Math.sin(t) * (F.r.z + w)), frame = new THREE.MeshStandardMaterial({ color: 0x1a1a17, roughness: .7, side: THREE.DoubleSide }), lens = new THREE.MeshStandardMaterial({ color: 0x3a2a14, roughness: .12, metalness: .55, side: THREE.DoubleSide });
  g.add(mesh(shell((a, v) => eg(F, a, 1.02 + .13 * (v - .5), .006), 60, 2), frame), mesh(shell((a, v) => { const b = v * Math.PI, k = Math.pow(Math.max(0, 1 - (a / .74) ** 4), .5); return eg(F, a, 1.02 - .20 * Math.cos(b) * k, .004 + .017 * Math.sin(b) * k); }, 30, 10, -.74, .74), frame), mesh(shell((a, v) => eg(F, a, 1.02 + .25 * (v - .5) * Math.pow(Math.max(0, 1 - (a / .62) ** 4), .5), .0225 - .007 * (a / .62) ** 2), 26, 5, -.62, .62), lens));
  g.position.copy(at); return g;
}
