import * as THREE from 'three';
import { SWING } from '../core/melee';
import type { WeaponSpec } from '../data/weapons';
import { box, clean, lathe, move, rot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, newPose, Part, type Gun, type PartInfo } from './kit';

/** 舊木球棒。沿用槍枝的規格格式，彈道相關數值都用不到 */
export const BAT_SPEC: WeaponSpec = {
  id: 'bat', kind: '近戰', name: '球棒', caliber: '—', intro: '開場就帶在身上，沒子彈時靠它', cyclic: '揮擊', melee: true,
  magSize: 1, rpm: 60 / SWING, modes: ['auto'], reserve: 0,
  muzzleVelocity: 0, bulletMass: 0, powderMass: 0, bcG7: .1, gasFactor: 0, brake: 0, stocked: false, lift: 0, holdOpen: false,
  effectiveRange: 2, weight: .95, casing: 0, length: [838, 838], barrel: 0, sightHeight: 0, zero: 10, moa: 0, reloadTactical: 1, reloadEmpty: 1,
};
const INFO: Record<string, PartInfo> = { body: { name: '棒身', note: '33 吋白蠟木，漆已磨掉，裂縫用布膠帶纏住', explode: [0, 0, 0] } };
/** 棒身半徑（mm），原點在右手與左手之間 */
const SHAPE: [number, number][] = [[-134, 0], [-133.5, 15], [-131, 22], [-126, 24.6], [-121, 24], [-116, 19], [-108, 14.4], [-96, 12.6], [-60, 12.2], [0, 12.4], [60, 13], [130, 14.6], [200, 17.2], [270, 20.8], [340, 25], [410, 29], [480, 31.8], [550, 33], [640, 33.2], [680, 32.6], [694, 30], [701, 24], [704, 14], [704.5, 0]];
const radius = (x: number) => { for (let i = 1; i < SHAPE.length; i++) if (x <= SHAPE[i][0]) { const [a, r] = SHAPE[i - 1], [b, s] = SHAPE[i]; return r + (s - r) * (x - a) / (b - a); } return 0; };
export function buildBat(): Gun {
  const mats = gunMaterials(), part = new Part(mats);
  mats.walnut.color.set(0x5f4a33); mats.walnut.roughness = .74; mats.tan.color.set(0x57544a); mats.tan.roughness = .92; mats.rubber.color.set(0x1d1a17);
  part.add('walnut', lathe(SHAPE.flatMap(([x, r], i): [number, number][] => { const n = SHAPE[i + 1]; return n && n[0] - x > 30 ? [[x, r], [(x + n[0]) / 2, (r + n[1]) / 2]] : [[x, r]]; }), 48));
  // 握把：螺旋纏繞的舊膠布，邊緣一圈圈疊起
  const wrap: [number, number][] = []; for (let x = -112; x < 118; x += 15) wrap.push([x, radius(x) + .7], [x + 13.6, radius(x + 13.6) + 1.7], [x + 14.2, radius(x + 14.2) + .8]); part.add('rubber', lathe(wrap, 40));
  // 裂縫外纏的布膠帶：幾圈錯開、略微歪斜
  const band = (x: number, w: number, tilt: number, t: number): Geo => move(rot(lathe([[-w / 2, radius(x - w / 2) + t * .6], [-w / 2 + .5, radius(x - w / 2) + t], [w / 2 - .5, radius(x + w / 2) + t], [w / 2, radius(x + w / 2) + t * .6]], 40), 'z', tilt), x, 0, 0);
  part.add('tan', band(318, 46, .03, 1.5), band(346, 44, -.05, 2.1), band(372, 42, .04, 1.6));
  // 釘進棒頭的舊釘子，長短不一
  const nails: Geo[] = []; for (let i = 0; i < 9; i++) { const h = Math.sin(i * 12.9898) * 43758.5, j = h - Math.floor(h), x = 520 + i * 18 + j * 9, a = i * 2.4 + j, l = 12 + j * 12, r = radius(x); const g = clean(new THREE.CylinderGeometry(1.15, 1.35, l + 6, 8)); g.translate(0, r + l / 2 - 3, 0); const head = clean(new THREE.CylinderGeometry(3.4, 3.1, 1.2, 10)); head.translate(0, r + l, 0); const lean = (j - .5) * .5; for (const q of [g, head]) { q.translate(0, -r, 0); q.rotateZ(lean); q.translate(0, r, 0); q.rotateX(a); q.translate(x, 0, 0); nails.push(q); } }
  part.add('parker', ...nails); part.add('dark', box(236, 300, 20.4, 22.2, -.5, .3, .2));
  // 棒頭乾掉的血漬
  const body = part.done(), stain = new THREE.Mesh(lathe([[560, 33.35], [600, 33.4], [660, 33.4], [684, 32.6], [696, 29.6]], 48), new THREE.MeshStandardMaterial({ color: 0x1e0705, roughness: .55, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  stain.geometry.rotateX(.6); const m = stain.material; m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; float hh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);} float vv(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat n=vv(vO*vec3(.03,.07,.07))*.6+vv(vO*vec3(.11,.24,.24))*.4; diffuseColor.a=smoothstep(.44,.74,n+vv(vO*.6)*.12+(vO.x-650.)*.0016)*.8;'); };
  m.customProgramCacheKey = () => 'bat-stain'; body.add(stain);
  const G = { body }, a = assemble(INFO, G, 704, [0, 0, 0]), pose = newPose();
  return { spec: BAT_SPEC, parts: G, info: INFO, mats, pose, update: () => a.place(pose.explode), root: a.root, muzzle: a.muzzle, port: a.port, round: () => new THREE.Group(), options: {},
    show: { scale: .9, center: [285, 0], round: [0, 0] }, view: { eye: () => -.40, hip: [.13, .20, 0], flip: 0 } };
}
