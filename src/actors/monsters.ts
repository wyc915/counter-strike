import type { Look } from './skins';
import { noise3 } from './skins';
import { type Anatomy, anatomy, NOISE } from './body';
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;
/** 細胞狀瘤包：每格一顆，回傳 0–1 的圓丘 */
function cells(p: THREE.Vector3, f: number, seed: number) {
  const x = p.x * f, y = p.y * f, z = p.z * f, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let best = 9;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const X = i + a, Y = j + b, Z = k + c, r = (q: number) => { const s = Math.sin(X * 12.9 + Y * 78.2 + Z * 37.7 + q * 9.1 + seed) * 43758.5; return s - Math.floor(s); }; if (r(4) < .35) continue; const d = Math.hypot(X + r(1) - x, Y + r(2) - y, Z + r(3) - z) / (.35 + .5 * r(5)); best = Math.min(best, d); }
  return best < 1 ? Math.sqrt(1 - best * best) : 0;
}
const spit = anatomy('spitter'), tyr = anatomy('tyrant'), crawl = anatomy('crawler');
const belly = spit.at('spine2'), throat = spit.at('neck'), gland = spit.at('neck').add(new THREE.Vector3(0, -.13, .10)), armR = tyr.at('armR'), handR = tyr.at('handR'), axis = handR.clone().sub(armR), axisL = axis.length(); axis.normalize();
export const STUMP = crawl.at('shinL').y + .02;

/** 鎮暴頭盔：盔體、護頸與破裂的面罩 */
function riotHelmet(A: Anatomy, color = 0x14171b, visor = true) {
  const g = new THREE.Group(), c = new THREE.Vector3(0, A.eye.y + .035, A.at('head').z - .002).sub(A.at('head')), paint = new THREE.MeshStandardMaterial({ color, roughness: visor ? .42 : .85, metalness: .3, side: THREE.DoubleSide });
  paint.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nfloat q=fbm(vB*60.),z=sm(.78,.86,ridge(vec3(vB.x*30.+vB.y*70.,vB.yz*30.)))*sm(.4,.6,fbm(vB*18.)); diffuseColor.rgb=mix(diffuseColor.rgb*(.7+q),vec3(.22),z*.7); ' + (visor ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.005,.004),sm(.55,.65,fbm(vB*vec3(24.,9.,24.)+4.)));' : '')); };
  const rx = .1, ry = .125, rz = .125, P: number[] = [], I: number[] = [], U = 56, W = 30;
  for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { const a = i / U * Math.PI * 2, face = ss(Math.cos(a), .15, .55), end = THREE.MathUtils.lerp(2.12, 1.16, face), t = j / W * end, k = 1 + .05 * ss(j, W - 3, W) + .03 * (1 - face) * ss(t, 1.5, 2.1); P.push(Math.sin(a) * Math.sin(t) * rx * k, Math.cos(t) * ry, Math.cos(a) * Math.sin(t) * rz * k); if (i < U && j < W) { const o = j * (U + 1) + i; I.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); } }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shell.setIndex(I); shell.computeVertexNormals(); g.add(new THREE.Mesh(shell, paint));
  const vis = new THREE.CylinderGeometry(.112, .104, .13, 40, 1, true, -1.15, 2.3); vis.scale(1, 1, 1.22); const vm = new THREE.MeshPhysicalMaterial({ color: 0x9aa29a, roughness: .22, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }); vm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nif(fbm(vB*vec3(26.))+vB.y*1.6+vB.x*1.4>.66)discard; float z=sm(.8,.88,ridge(vB*45.)),bl=sm(.52,.6,fbm(vB*vec3(40.,14.,40.)+2.)); diffuseColor=mix(diffuseColor,vec4(.6,.62,.6,.75),z*.8); diffuseColor=mix(diffuseColor,vec4(.05,.004,.003,.93),bl);'); };
  const v = new THREE.Mesh(vis, vm); v.position.set(0, -.032, .002); if (visor) g.add(v); const hinge = new THREE.CylinderGeometry(.016, .016, .012, 20).rotateZ(Math.PI / 2); for (const s of [-1, 1]) { const h = new THREE.Mesh(hinge, paint); h.position.set(s * .106, .012, .03); g.add(h); }
  g.position.copy(c); return g;
}
/** 暴君：骨刺、利爪與外露的心臟（弱點） */
function mutations(A: Anatomy): [string, THREE.Object3D][] {
  const bone = new THREE.MeshStandardMaterial({ color: 0x8d8061, roughness: .5 }); bone.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.35+.8*fbm(vB*vec3(60.,14.,60.)); diffuseColor.rgb=mix(vec3(.05,.006,.005),diffuseColor.rgb,sm(.0,.06,vB.y+(fbm(vB*50.)-.5)*.06));'); };
  const spike = (len: number, r: number, bend: number) => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -.03, 0), new THREE.Vector3(0, len * .4, bend * .25), new THREE.Vector3(0, len, bend)]), g = new THREE.TubeGeometry(c, 14, r, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.floor(i / 10) / 14, o = c.getPoint(q), k = Math.pow(1 - q, .75) * (1 + .12 * Math.sin(i * 7)); p.setXYZ(i, o.x + (p.getX(i) - o.x) * k, o.y + (p.getY(i) - o.y) * k, o.z + (p.getZ(i) - o.z) * k); } g.computeVertexNormals(); return new THREE.Mesh(g, bone); };
  const out: [string, THREE.Object3D][] = [], up = new THREE.Vector3(0, 1, 0), put = (b: string, o: THREE.Object3D, x: number, y: number, z: number, d: THREE.Vector3) => { o.position.set(x, y, z); o.quaternion.setFromUnitVectors(up, d.clone().normalize()); out.push([b, o]); };
  for (let f = 2; f <= 5; f++) { const tip = A.end(`f${f}3R`).sub(A.at(`f${f}3R`)); put(`f${f}3R`, spike(.2, .022, .03), 0, 0, 0, tip); }
  put('f13R', spike(.13, .02, .02), 0, 0, 0, A.end('f13R').sub(A.at('f13R')));
  const sp: [string, V3, V3, number, number][] = [['armR', [-.03, .10, -.03], [-.5, 1, -.35], .24, .03], ['armR', [-.09, .06, -.05], [-.9, .8, -.4], .19, .026], ['clavR', [-.10, .06, -.05], [-.2, 1, -.4], .2, .028], ['foreR', [-.02, .07, -.03], [-.2, 1, -.7], .17, .022], ['chest', [-.06, .06, -.15], [-.15, .7, -1], .2, .028], ['chest', [-.02, -.05, -.15], [0, .5, -1], .16, .024], ['spine2', [0, .04, -.13], [0, .45, -1], .13, .022]];
  for (const [b, o, d, l, r] of sp) put(b, spike(l, r, -.03), ...o, new THREE.Vector3(...d));
  const hm = new THREE.MeshStandardMaterial({ color: 0x3a0806, roughness: .2, emissive: 0xff3a10, emissiveIntensity: .5 }), hg = new THREE.IcosahedronGeometry(.062, 12), hp = hg.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < hp.count; i++) { v.fromBufferAttribute(hp, i); v.multiplyScalar(1 + (noise3(v.x * 45, v.y * 45, v.z * 45) - .5) * .5); v.y *= 1.15; v.toArray(hp.array, i * 3); } hg.computeVertexNormals();
  const heart = new THREE.Mesh(hg, hm); heart.name = 'heart'; put('chest', heart, .075, -.03, .125, up); return out;
}
type V3 = [number, number, number];

export const LOOKS: Record<string, Look> = {
  walker: { kind: 'walker', seed: 1.3, pale: 0x8d8a78, sallow: 0x6b6a4c, livor: 0x4c3a44, vein: 0x23273a, veins: .8, hair: .8, hairColor: 0x2a2018, blood: .7, iris: 0x7d8a86,
    wounds: [['head', [.055, .03, .055], .026], ['foreL', [.03, -.02, .06], .035], ['chest', [-.07, -.02, .12], .05]],
    shirt: { color: 0x3a434c, color2: 0x571d18, pattern: 1, sleeve: .82, tear: .36 }, pants: { color: 0x232a34, end: .11, tear: .3 }, shoes: 0x2a1f17 },
  walker2: { kind: 'walkerf', seed: 4.7, pale: 0x918a80, sallow: 0x74694f, livor: 0x543844, vein: 0x2a2438, veins: .9, hair: .95, hairColor: 0x1a1310, blood: .9, iris: 0x8a9a9a,
    wounds: [['neck', [.05, .0, .02], .04], ['foreR', [-.02, 0, .03], .04], ['spine2', [.08, .0, .09], .05], ['shinL', [.0, -.1, .04], .04]],
    shirt: { color: 0x7d776a, color2: 0x4a4a4a, pattern: 0, sleeve: .34, tear: .34 }, pants: { color: 0x2c2b2e, end: .13, tear: .34 }, shoes: 0x35302c },
  runner: { kind: 'runner', seed: 8.2, pale: 0x857a6c, sallow: 0x64533f, livor: 0x4d2c30, vein: 0x331a28, veins: 1, hair: .3, hairColor: 0x17120f, blood: 1, iris: 0xb08a3a,
    wounds: [['chest', [.07, -.1, .11], .06], ['armR', [-.03, -.04, .03], .045], ['head', [-.045, .09, .07], .035], ['spine1', [-.09, .06, .07], .05], ['foreL', [.06, -.05, .05], .035]],
    pants: { color: 0x3a3b34, end: .34, tear: .38 }, sculpt: (p, n, part) => part === 'body' ? -.004 * ss(noise3(p.x * 30, p.y * 60, p.z * 30), .5, .8) : 0 },
  crawler: { kind: 'crawler', seed: 12.4, pale: 0x87857b, sallow: 0x5f6052, livor: 0x3d3038, vein: 0x1f2230, veins: 1.2, hair: .28, hairColor: 0x3a352e, blood: 1, iris: 0xa8a59a,
    wounds: [['shinL', [0, .05, 0], .10], ['shinR', [0, .05, 0], .10], ['spine2', [-.06, .02, -.1], .06], ['chest', [.05, .04, -.13], .05], ['head', [0, .13, .02], .04]],
    shirt: { color: 0x5c5548, color2: 0x33302a, pattern: 0, sleeve: .22, tear: .47 }, pants: { color: 0x2a2a26, end: STUMP + .1, tear: .36 },
    sculpt: (p, _n, part) => { const c = p.x > 0 ? crawl.at('shinL') : crawl.at('shinR'); if (p.y < STUMP && part === 'body') { const k = Math.min(1, (STUMP - p.y) / .06); p.x += (c.x - p.x) * k; p.z += (c.z - p.z) * k; p.y = STUMP - .03 * Math.sin(k * 1.57) - .02 * noise3(p.x * 60, 1, p.z * 60); } } },
  spitter: { kind: 'spitter', seed: 21.9, pale: 0x8a8768, sallow: 0x666843, livor: 0x5a4a3a, vein: 0x2c3a1c, veins: 1.2, hair: .12, hairColor: 0x2b261c, blood: .35, iris: 0xc0b040, eyeGlow: 0xb8c820,
    wounds: [['foreR', [-.02, 0, .03], .04], ['spine2', [.12, -.04, .12], .05]], pants: { color: 0x30352b, end: .2, tear: .32 }, shoes: 0x231d18,
    sculpt: (p, _n, part) => { if (part !== 'body') return p.y > spit.at('thighL').y - .05 ? .02 : 0; const low = 1 - ss(p.y, throat.y - .09, throat.y - .03), w = Math.max(1 - ss(p.distanceTo(belly), .2, .42), 1 - ss(p.distanceTo(throat), .07, .2)) * (p.z > -.02 ? 1 : .55) * low; const g = (1 - ss(p.distanceTo(gland), .03, .13)) * low; p.z += g * .06; p.y -= g * .02; return w * (cells(p, 15, 3) * .028 + cells(p, 34, 7) * .010); },
    extra: `float cb=max(1.-sm(.2,.42,distance(P,spitB)),1.-sm(.07,.18,distance(P,spitT))); float pus=sm(.35,.6,fbm(P*28.)); col=mix(col,vec3(.17,.16,.035),cb*pus*.7); col=mix(col,vec3(.16,.05,.03),cb*sm(.72,.86,ridge(P*21.))*.6); rough=mix(rough,.22,cb*pus); vec3 b2=P-mouth; float bile=sm(.45,.6,vn(vec3(P.x*60.,P.y*5.,2.)))*sm(.03,-.02,b2.y)*sm(-.5,-.05,b2.y)*(1.-sm(.03,.1,abs(b2.x)))*step(0.,P.z); col=mix(col,vec3(.11,.13,.02),bile*.85); rough=mix(rough,.12,bile);` },
  brute: { kind: 'brute', seed: 33.1, pale: 0x86796c, sallow: 0x685a48, livor: 0x4a3238, vein: 0x2b1c2a, veins: 1, hair: 0, hairColor: 0x1a1512, blood: .8, iris: 0xa03018,
    wounds: [['foreL', [.04, -.04, .05], .05], ['armR', [-.05, -.03, .05], .05]],
    shirt: { color: 0x1f242b, color2: 0x15181c, pattern: 0, sleeve: .5, tear: .3 }, pants: { color: 0x1d2126, end: .12, tear: .24 }, shoes: 0x121110,
    armor: (p, t, A) => { const w = A.at('spine1').y, n = A.at('neck').y, knee = A.at('shinL').y, x = Math.abs(p.x) - A.at('thighL').x * 1.15;
      if (p.y > w && t < .16) return Math.min(p.y - w - .03, n - .055 - p.y - Math.max(0, .1 - Math.abs(p.x)) * .5, (.02 - t) * .7) > 0 ? Math.min(p.y - w - .03, n - .055 - p.y - Math.max(0, .1 - Math.abs(p.x)) * .5, (.02 - t) * .7) : Math.min(t - .035, .3 - t) * .8;
      if (p.y > w) return t < .5 ? Math.min(t - .035, .30 - t) * .8 : Math.min(t - .56, .93 - t) * .5; // 肩甲、前臂護板
      return p.z > A.at('shinL').z - .02 ? Math.min(knee + .09 - p.y, p.y - .17, .11 - Math.abs(x), (p.z - A.at('shinL').z + .02) * 2) * 1.2 : 0; }, // 護脛
    attach: A => [['head', riotHelmet(A)]] },
  tyrant: { kind: 'tyrant', seed: 45.7, pale: 0x7f7871, sallow: 0x5f5650, livor: 0x452a30, vein: 0x3a1218, veins: 1.6, hair: 0, hairColor: 0, blood: .8, iris: 0xd8c8a0, eyeGlow: 0xff5020,
    wounds: [['chest', [.075, -.03, .19], .085], ['armR', [-.06, -.06, .06], .08], ['foreR', [-.04, -.02, .07], .07], ['chest', [-.13, .05, -.13], .08], ['head', [.05, .1, .07], .045], ['spine1', [.1, .05, .1], .06]],
    pants: { color: 0x26231f, end: .55, tear: .36 },
    sculpt: (p, _n, part) => { if (part !== 'body') return 0; const t = p.x < 0 ? p.clone().sub(armR).dot(axis) / axisL : -1; // 右臂異變：越往末端越粗大
      const rad = p.x < 0 ? p.distanceTo(armR.clone().addScaledVector(axis, t * axisL)) : 9; if (t > -.12 && rad < (t < .5 ? .2 : .3)) { const c = armR.clone().addScaledVector(axis, t * axisL), w = ss(t, -.12, .3) * (t < .5 ? 1 - ss(rad, .12, .19) : 1), k = 1 + w * (.75 + .25 * ss(t, .5, 1)); p.sub(c).multiplyScalar(k).add(c); return w * (cells(p, 9, 5) * .035 + noise3(p.x * 14, p.y * 14, p.z * 14) * .02); }
      return cells(p, 13, 9) * .014 * ss(p.y, 1.5, 1.9) * (p.x < .02 ? 1 : .2) * (p.y > tyr.at('neck').y ? ss(tyr.at('head').z + .01 - p.z, 0, .05) : 1); },
    attach: A => mutations(A),
    extra: `float wm=sm(.02,-.25,P.x)*sm(1.1,1.7,P.y); col=mix(col,vec3(.13,.03,.028),wm*sm(.4,.65,fbm(P*9.))*.8); height+=wm*ridge(P*vec3(26.,60.,26.))*.004; rough=mix(rough,.38,wm);` },
};
/** 隊友：迷彩服、防彈背心與頭盔 */
export const SOLDIER: Look = { kind: 'soldier', seed: 3.3, pale: 0xd0a98c, sallow: 0xc09678, livor: 0xb08068, vein: 0xb08a78, veins: 0, hair: .9, hairColor: 0x1c1510, blood: 0, iris: 0x4a3626, wounds: [],
  shirt: { color: 0x5c5a40, color2: 0x33381f, pattern: 3, sleeve: .93, tear: .1 }, pants: { color: 0x5c5a40, end: .1, tear: .1 }, shoes: 0x2a2118,
plate: 0x35372a, armor: (p, _t, A) => Math.min(p.y - A.at('spine1').y - .0, A.at('neck').y - .06 - p.y + (Math.abs(p.x) - .07) * .5, (A.at('armL').x * .93 - Math.abs(p.x)) * .8),
  extra: 'float gd=min(distance(P,handL),distance(P,handR)); float gl=1.-sm(.165,.17,gd); col=mix(col,vec3(.022,.021,.018)*(.7+.6*fbm(P*90.)),gl); rough=mix(rough,.75,gl); height+=gl*ridge(P*60.)*.0006;', attach: A => [['head', riotHelmet(A, 0x4a4b38, false)]] };
export const EXTRA_UNIFORMS = { spitB: belly, spitT: throat };
