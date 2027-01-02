import * as THREE from 'three';
import { boneId, NOISE, type Anatomy, type Body, type Hit } from '../body';
import type { Model } from '../imported';
import type { Motion, Rig } from '../rig';
import type { Beast } from './index';

const ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, bell = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x)));
/** 四腳：手腕或腳踝的骨頭、上兩節、斷肢位元、落地的週期（走；衝刺） */
const FEET = [
  { s: 1, front: true, a: 'armL', b: 'foreL', c: 'handL', bit: 1, land: .30, rush: .52 }, { s: -1, front: true, a: 'armR', b: 'foreR', c: 'handR', bit: 2, land: .80, rush: .62 },
  { s: 1, front: false, a: 'thighL', b: 'shinL', c: 'footL', bit: 4, land: 0, rush: 0 }, { s: -1, front: false, a: 'thighR', b: 'shinR', c: 'footR', bit: 8, land: .50, rush: .10 },
] as const;
/** 軀幹各段的剖面：骨頭、剖面中心離骨頭的高度、半寬、半高（m），用來讓身體貼著地面 */
const GIRTH = [['hips', -.05, .25, .28], ['spine1', -.075, .30, .335], ['spine2', -.09, .31, .36], ['chest', -.075, .285, .325]] as const;
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'], TAIL_R = [.20, .165, .135, .105, .078, .05];
const stride = (v: number) => lerp(.74, 2.1, ss(v, 2.2, 6));

/** 軀幹最低點的高度；roll 為側傾 */
function lowest(r: Rig, roll: number) {
  let y = 9; const s = Math.sin(roll), c = Math.cos(roll); for (const [b, dy, w, h] of GIRTH) y = Math.min(y, r.at(b).y + dy * c - Math.hypot(w * s, h * c)); return y;
}
/** 尾巴：每節先給定朝向，碰到地面就往上抬 */
function tail(r: Rig, m: Motion, yaw: (i: number) => number, pitch: number, roll = 0) {
  void m; for (let i = 0; i < 5; i++) {
    const at = r.at(TAIL[i]).y, a = r.A.rest[boneId(TAIL[i])], e = i < 4 ? r.A.rest[boneId(TAIL[i + 1])] : r.A.tip[boneId('tail5')], dy = (e.y - a.y) * Math.cos(roll), dz = a.z - e.z, L = Math.hypot(dy, dz), was = Math.atan2(dy, dz), up = Math.asin(THREE.MathUtils.clamp((TAIL_R[i + 1] - at) / L, -1, 1));
    r.rot(TAIL[i], Math.max(pitch, up - was), yaw(i), roll);
  }
}
/** 腳掌放在 p、以腳尖為軸抬起腳跟 lift 弧度 */
function plant(r: Rig, f: typeof FEET[number], p: THREE.Vector3, lift: number, out: number, curl = 0) {
  p.y += Math.sin(Math.max(0, lift)) * .13; p.z += (1 - Math.cos(lift)) * .10; r.ik(f.a, f.b, f.c, p, f.front ? V(f.s * .75, .15, -1) : V(f.s * .65, .2, 1)); r.rot(f.c, lift, out * f.s); const S = f.s > 0 ? 'L' : 'R';
  if (f.front) for (let n = 1; n <= 5; n++) { r.bend(`f${n}1${S}`, -Math.max(0, lift) * .8 + curl); r.bend(`f${n}2${S}`, curl * .8); } else r.bend(`toe${S}`, -Math.max(0, lift) * .75 + curl);
}
function pose(r: Rig, m: Motion, blend: number): boolean {
  const A = r.A, rest = (n: string) => A.rest[boneId(n)]; r.reset(); if (m.dead >= 0) return die(r, m, blend);
  const gone = m.gone ?? 0, a = m.attack, t = m.time, ph = m.phase, mv = ss(m.speed, 0, .55), fast = ss(m.speed, 2.2, 5), rush = a >= 0 && m.style === 2, q = m.style === 1 ? 1 : -1, sd = m.seed * 9, br = Math.sin(t * 1.15 + sd), nz = Math.sin(t * .63 + sd) * .6 + Math.sin(t * 1.9 + sd * 2) * .4, twitch = Math.max(0, Math.sin(t * .47 + sd) * Math.sin(t * 1.31 + sd * 3) - .72) * 3.5 * Math.sin(t * 31);
  // 攻擊節奏：.30 前張到最大，.45 闔上咬住，接著甩頭
  const on = a >= 0, wind = on ? ss(a, 0, .26) * (1 - ss(a, .31, .44)) : 0, blow = on ? ss(a, .31, .44) * (1 - ss(a, .72, 1)) : 0, open = on ? ss(a, .03, .27) * (1 - ss(a, .385, .45)) : 0, worry = on ? ss(a, .46, .52) * (1 - ss(a, .76, .94)) : 0, shake = Math.sin((a - .46) * (rush ? 30 : 36)) * worry, rise = rush ? ss(a, .12, .30) * (1 - ss(a, .37, .50)) : 0;
  // 斷腿：往缺的那側傾倒，肚皮貼地拖行
  const nFL = gone & 1, nFR = gone >> 1 & 1, nHL = gone >> 2 & 1, nHR = gone >> 3 & 1, lost = nFL + nFR + nHL + nHR, lean = lost ? THREE.MathUtils.clamp((nFR + nHR - nFL - nHL) * .15, -.27, .27) : 0, sag = lost ? (nFL + nFR - nHL - nHR) * .07 : 0, heave = lost ? .045 * Math.max(0, Math.sin(ph * TAU)) * mv : 0;
  const hy = m.hit * Math.sin(m.hitDir), hx = m.hit * Math.cos(m.hitDir), C = (o: number) => Math.cos((ph - o) * TAU);
  // 走路時胸與臀各隨自己的前後腳扭動，身體成 S 形
  const amp = mv * (1 - fast * .75), chestY = -.17 * amp * C(.30), hipY = -.15 * amp * C(0), roll = lean + .045 * amp * Math.sin(ph * TAU) + hy * .08, arch = fast * mv * Math.sin(ph * TAU) * .13, up = -.24 * rise + .05 * wind + sag - hx * .05 + (rush ? .05 * blow : 0);
  const drop = lerp(.082, .025, mv) + wind * .035 - rise * .05 + blow * .03 - br * .007 * (1 - mv);
  r.hips.set(-Math.sin(ph * TAU) * .018 * amp, rest('hips').y - drop + Math.abs(Math.sin(ph * TAU)) * .012 * mv + fast * mv * Math.cos(ph * TAU) * .03, rest('hips').z - wind * .10 + blow * (rush ? .10 : .20));
  const side = -q * (rush ? .35 : 1), coil = side * wind; r.rot('hips', up + arch, hipY - coil * .10, roll); r.rot('spine1', up * 1.05 + arch * .5 - br * .006, lerp(hipY, chestY, .3) - coil * .04, roll); r.rot('spine2', up * 1.1 - arch * .2, lerp(hipY, chestY, .65) + coil * .06, roll * .9); r.rot('chest', up * 1.15 - arch * .7 + br * .008 * (1 - mv), chestY + coil * .16 + hy * .06, roll * .75);
  if (lost) { const y = lowest(r, roll); r.hips.y += Math.max(-.30, .014 + Math.abs(sag) * .16 + heave - y); }
  const look = THREE.MathUtils.clamp(m.look, -.8, .8), aim = 1 - .5 * worry; r.rot('neck', up * .8 - .04 * (1 - mv) - wind * .10 + blow * .08 + hx * .10, look * .42 * aim + chestY * .4 + coil * .36 - side * blow * .10 + shake * .22 + hy * .18, roll * .5 + shake * .10); r.rot('head', up * .35 + .02 - open * .20 + blow * .10 * (1 - worry) + nz * .025 + hx * .18 + twitch * .012, look * aim + coil * .66 - side * blow * .16 + shake * .38 + nz * .05 * (1 - mv) + chestY * -.15 + hy * .30, roll * .2 + coil * .16 + shake * .34 + nz * .03 + twitch * .02);
  const calm = (A.bite ?? 0) + .055 + .075 * (.5 + .5 * Math.sin(t * .55 + sd)) ** 2 + br * .008; r.bend('jaw', lerp(calm, (A.gape ?? .3) * (rush ? 1.12 : 1), open) - (on ? ss(a, .40, .45) * (1 - ss(a, .80, 1)) * .07 : 0) + m.hit * .20 + worry * .015 * Math.sin(a * 90));
  tail(r, m, i => hipY * -.4 + (.05 + .062 * i) * (Math.sin((ph - .10 * i + .12) * TAU) * 1.25 * amp + Math.sin(t * .8 + sd - i * .75) * .75 * (1 - mv)) - coil * -.10 * (i + 1) + side * blow * -.075 * (i + 1) - shake * .05 * i + twitch * .012 * i, -.02 + .06 * fast - up * .5 + wind * .05, 0);
  // 四腳：撐地期腳掌釘在地上往後推，擺動期抬起前跨
  const D = lerp(.68, .42, fast), S = stride(m.speed), low = ss(drop + (lost ? .10 : 0), .03, .10); for (const f of FEET) {
    const u = ((ph - lerp(f.land, f.rush, fast)) % 1 + 1) % 1, st = u < D, w = st ? u / D : (u - D) / (1 - D), z = (st ? .5 - w : ss(w, 0, 1) - .5) * S * D * mv, lift = (st ? 0 : bell(w) * lerp(.085, .15, fast)) * mv, h = rest(f.c), p = V(h.x + f.s * low * .035, h.y + lift, h.z + z + (1 - mv) * (f.front ? .035 * f.s : -.045 * f.s)); let ro = (st ? ss(w, .66, 1) * .55 : (1 - ss(w, 0, .55)) * .55 - bell(w) * .12) * mv, cu = st ? 0 : bell(w) * .35 * mv;
    if (gone & f.bit) { const at = r.at(f.a), sw = Math.sin(ph * TAU + f.s) * mv; r.ik(f.a, f.b, f.c, V(at.x + f.s * .30, Math.max(.14, at.y - .16), at.z + (f.front ? .12 : -.10) + sw * .10), f.front ? V(f.s, .2, -1) : V(f.s, .2, 1)); continue; }
    if (on) { const go = f.s === q ? 0 : .07; if (!rush && f.front) { const k = ss(a, .24 + go, .36 + go) * (1 - ss(a, .74 + go, .92 + go)); p.z += .17 * k; p.y += (bell((a - .24 - go) / .12) + bell((a - .74 - go) / .18)) * .05 * (1 - mv); }
      if (rush) { if (f.front) { const at = r.at(f.a); p.lerp(V(at.x + f.s * .14, .30, at.z + .34), rise); ro = lerp(ro, .35, rise); cu += rise * .2; } else { p.z -= rise * .10; ro = Math.max(ro, rise * .45); } } }
    plant(r, f, p, ro, f.front ? .10 : .06, cu);
  }
  r.apply(blend); return true;
}
/** 死亡：腿一軟，翻成側躺、肚子半朝上，尾巴抽動幾下，嘴慢慢張開 */
function die(r: Rig, m: Motion, blend: number): boolean {
  const A = r.A, rest = (n: string) => A.rest[boneId(n)], t = m.dead, sd = m.seed, q = Math.abs(Math.sin(m.hitDir)) > .5 ? Math.sign(Math.sin(m.hitDir)) : sd > .5 ? 1 : -1, buckle = ss(t, 0, .30), f = ss(t, .16, .86) ** 1.25, full = q * lerp(1.72, 2.28, (sd * 7.3) % 1), jolt = t > .86 ? Math.exp(-(t - .86) * 7) * Math.sin((t - .86) * 24) * .06 : 0, spasm = Math.exp(-t * 2.2) * Math.sin(t * 21) * ss(t, 0, .1), roll = full * (f + jolt), k = (d: number) => full * ss(t, .16 + d, .90 + d) ** 1.25;
  r.hips.set(-q * .20 * f, rest('hips').y - .16 * buckle, rest('hips').z); const bend = (sd - .5) * .5 * f; r.rot('hips', -.03 * f, bend * .6, k(.05)); r.rot('spine1', -.03 * f, bend * .3, k(.03)); r.rot('spine2', -.03 * f, 0, roll); r.rot('chest', -.02 * f, -bend * .4, k(-.02));
  const y = lowest(r, roll); r.hips.y += Math.max(lerp(-1, 0, 1 - ss(t, .1, .5)) * Math.max(0, y - .005 - .03 * f), .005 + .03 * f + .04 * bell(f) - y); // 任何角度都貼著地面
  r.rot('neck', lerp(.05, .10, f), -bend * .7 + spasm * .1, k(.02) * .97); { const at = r.at('head').y, h = lerp(.23, .20, f), dip = Math.max(-.25, Math.min(.35, (at - h - .02) / .5)); r.rot('head', dip * f + spasm * .06, -bend * .9 + spasm * .14, k(.04) * lerp(1, .93, sd)); }
  r.bend('jaw', (A.bite ?? 0) + .08 + buckle * .10 * (1 - f) + ss(t, .75, 2.6) * .26 + spasm * .03);
  tail(r, m, i => bend * (.5 + i * .22) + (sd - .5) * .16 * i * f + spasm * (.10 + .10 * i), lerp(.02, -.40, f), k(.08) * .8);
  for (const e of FEET) { const at = r.at(e.a).clone(), h = rest(e.c), under = e.s === -q, x = ((m.seed * (e.front ? 5.3 : 8.9) + (under ? .3 : 0)) % 1) - .5, stand = V(h.x + e.s * .05 * buckle, h.y, h.z), lie = V(at.x + q * (under ? .34 : .36), under ? .085 : .20, at.z + (e.front ? .10 : -.12) + x * .22), up = Math.sin(Math.min(1, f) * Math.PI) * .10; stand.lerp(lie, ss(t, .22, .84)); stand.y += up * (under ? 0 : 1) + spasm * .02; r.ik(e.a, e.b, e.c, stand, e.front ? V(q * .3, .5, -1) : V(q * .3, .5, 1)); r.rot(e.c, .12 * f, e.s * .15 * (1 - f), q * (under ? 2.95 : 1.75) * f); const S = e.s > 0 ? 'L' : 'R'; if (e.front) for (let n = 1; n <= 5; n++) r.bend(`f${n}1${S}`, .10 * f); else r.bend(`toe${S}`, .10 * f); }
  r.apply(blend); return true;
}

const ball = (b: string, rad: number, part: Hit['part'], ext: number, fwd: number): Hit => ({ a: b, b, r: rad, part, ext, fwd });
const hits: Hit[] = [
  ball('head', .165, 'head', .022, .06), ball('head', .125, 'head', .055, .20), ball('head', .100, 'head', .020, .34), ball('head', .100, 'head', -.018, .46), ball('head', .102, 'head', -.018, .60), ball('jaw', .130, 'head', -.075, .08), ball('jaw', .095, 'head', -.095, .24), ball('jaw', .088, 'head', -.125, .38), ball('jaw', .082, 'head', -.165, .52),
  { a: 'neck', b: 'head', r: .200, part: 'head' }, { a: 'chest', b: 'neck', r: .262, part: 'torso' }, { a: 'spine2', b: 'chest', r: .295, part: 'torso' }, { a: 'spine1', b: 'spine2', r: .295, part: 'torso' }, { a: 'hips', b: 'spine1', r: .255, part: 'torso' }, { a: 'hips', b: 'tail1', r: .20, part: 'torso' }, { a: 'tail1', b: 'tail2', r: .170, part: 'torso' }, { a: 'tail2', b: 'tail3', r: .140, part: 'torso' }, { a: 'tail3', b: 'tail4', r: .118, part: 'torso' }, { a: 'tail4', b: 'tail5', r: .080, part: 'torso' }, ball('tail5', .062, 'torso', -.015, -.08),
  ball('spine2', .27, 'torso', -.19, .10), ball('spine1', .27, 'torso', -.17, 0),
  ...(['L', 'R'] as const).flatMap((s, i): Hit[] => [{ a: 'arm' + s, b: 'fore' + s, r: .130, part: 'limb', limb: i }, { a: 'fore' + s, b: 'hand' + s, r: .100, part: 'limb', limb: i, outer: true }, { a: 'hand' + s, b: 'f32' + s, r: .092, part: 'limb', limb: i, outer: true }, { a: 'f12' + s, b: 'f52' + s, r: .060, part: 'limb', limb: i, outer: true }, { a: 'thigh' + s, b: 'shin' + s, r: .145, part: 'limb', limb: i + 2 }, { a: 'shin' + s, b: 'foot' + s, r: .105, part: 'limb', limb: i + 2, outer: true }, { a: 'foot' + s, b: 'toe' + s, r: .098, part: 'limb', limb: i + 2, outer: true }, { ...ball('toe' + s, .088, 'limb', -.02, .10), limb: i + 2, outer: true }]),
];
const body: Body = { pose, hits, span: 1.95, stride };
/** 橘色豎瞳眼，手電筒照到時微微反光 */
function eyes(A: Anatomy): [string, THREE.Object3D][] {
  const m = new THREE.MeshStandardMaterial({ roughness: .10, emissive: 0xffffff }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE} float lit; vec3 amb;`).replace('#include <map_fragment>', 'vec3 e=normalize(vB); float d=length(e.xy)+2.*step(e.z,0.),a=atan(e.y,e.x),f=vn(vec3(a*9.,d*4.,2.))*.6+vn(vec3(a*22.,d*9.,5.))*.4,p=.115*sqrt(max(0.,1.-pow(e.y/.62,2.)))+.012*(f-.5),slit=sm(p-.02,p+.03,abs(e.x)); lit=slit*sm(.74,.62,d); amb=mix(vec3(.60,.26,.035),vec3(.22,.055,.008),sm(.16,.60,d+(f-.5)*.35)); diffuseColor.rgb=mix(vec3(.05,.018,.012),amb,sm(.76,.64,d))*mix(.03,1.,slit);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=amb*lit*.16;'); };
  const c = A.at('head'); return [1, -1].map(s => { const o = new THREE.Mesh(new THREE.SphereGeometry(.0250, 28, 18), m); o.position.set(s * A.eye.x, A.eye.y, A.eye.z).sub(c); o.rotation.set(0, s * .90, 0); return ['head', o]; });
}
/** 殭屍鱷：由 tools/sculpt_croc.py 雕塑 */
const MODEL: Model = { fine: true, age: { fade: .05, mold: .10, mud: .14, grime: .30, gore: .14, lift: 1.15 }, jaw: [0, .57, .87], bite: -.255, gape: .16, mouth: [0, .55, 1.15], eye: [.109, .772, 1.12], body,
  skin: `rough=clamp(rough,.20,.96); col*=.82+.36*n2;` };
export default { croc: { seed: 33.1, model: MODEL, extra: { attach: eyes } } } satisfies Record<string, Beast>;
