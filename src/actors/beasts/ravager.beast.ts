import * as THREE from 'three';
import { boneId, type Hit } from '../body';
import { bump, strike, type Motion, type Rig } from '../rig';
import type { Beast } from './index';
import type { Model } from '../imported';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, REACH = .80;
/** 每週期前進的距離與撐地比例：越快步伐越大 */
const stride = (v: number) => lerp(1.55, 3.0, ss(v, .8, 4.6)), duty = (v: number) => lerp(.63, .46, ss(v, 1.6, 4.6));
/** 右手靜止時的方向：手指、食指側、掌心（與 tools/sculpt_ravager.py 的 CU、CS、CN 相同） */
const CU = V(-.10, -.96, .22).normalize(), CS = V(.55, .06, .83), CN = V(); CS.addScaledVector(CU, -CS.dot(CU)).normalize(); CN.crossVectors(CS, CU).normalize();
const basis = (u: THREE.Vector3, c: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, c, u.clone().cross(c))), PALM = basis(CU, CN).invert();
/** 手指朝 d、掌心朝 n */
const facing = (d: THREE.Vector3, n: THREE.Vector3) => { const u = d.clone().normalize(), c = n.clone().addScaledVector(u, -n.dot(u)).normalize(); return basis(u, c).multiply(PALM); };
/** 巨爪：k 為往掌心收的程度，負為張開；每根手指略有先後 */
function claws(r: Rig, k: number, spread: number, t: number) {
  const q = new THREE.Quaternion(), set = (b: string, axis: THREE.Vector3, a: number) => { const p = r.quat(boneId(b.endsWith('1R') ? 'handR' : b.replace(/\dR$/, d => `${+d[0] - 1}R`))); r.setQ(b, p.clone().multiply(q.setFromAxisAngle(axis, a))); };
  for (let f = 2; f <= 5; f++) { const c = k + Math.sin(t * 1.3 + f * .9) * .07; set(`f${f}1R`, CS, c * .75); const i = r.g[boneId(`f${f}1R`)]; i.multiply(q.setFromAxisAngle(CN, (3.5 - f) * -spread)); set(`f${f}2R`, CS, c * .9 + .05); set(`f${f}3R`, CS, c * .7); }
  set('f11R', CS, k * .35); r.g[boneId('f11R')].multiply(q.setFromAxisAngle(CU, k * .55 - spread * .6)); set('f12R', CS, k * .5); set('f13R', CS, k * .45);
}
/** 左手握拳，拇指壓在指節外側 */
function fist(r: Rig, k = 1) { r.curl('L', 1.52 * k); r.bend('f11L', .10 * k, -.25 * k, -.35 * k); r.bend('f12L', .15 * k, -.75 * k, -.25 * k); r.bend('f13L', .1 * k, -.8 * k, -.2 * k); }
function pose(r: Rig, m: Motion, blend: number) {
  if (m.gait === 'crawl' || m.down) return false; r.reset(); if (m.dead >= 0) return fall(r, m, blend);
  const A = r.A, v = m.speed, mv = Math.min(1, v / .35), fast = ss(v, 2.2, 4.4), ph = m.phase * Math.PI * 2, sn = Math.sin(ph), idle = Math.sin(m.time * 1.45 + m.seed * 9), nz = Math.sin(m.time * .9 + m.seed * 5) * .6 + Math.sin(m.time * 2.1 + m.seed) * .4, still = 1 - mv;
  const a = m.attack, atk = a >= 0, noR = ((m.gone ?? 0) & 2) > 0, noL = ((m.gone ?? 0) & 1) > 0, dash = atk && m.style === 2, right = atk && m.style !== 1, { wind, blow, thru, step, open } = strike(a, 0);
  // 突進的節奏：壓低後拉 → .42 直刺到底 → 往外橫掃
  const coil = dash ? ss(a, 0, .16) * (1 - ss(a, .32, .42)) : 0, stab = dash ? ss(a, .33, .43) * (1 - ss(a, .52, .62)) : 0, rake = dash ? ss(a, .50, .64) * (1 - ss(a, .78, 1)) : 0, low = dash ? ss(a, 0, .2) * (1 - ss(a, .70, 1)) : 0, plant = dash ? ss(a, .34, .46) * (1 - ss(a, .76, 1)) : 0;
  const w = dash ? 0 : wind, b = dash ? 0 : blow, th = dash ? 0 : thru, st = dash ? 0 : step, turn = m.style === 1 ? 1 : -1, hx = m.hit * Math.cos(m.hitDir) * -.30, hy = m.hit * Math.sin(m.hitDir) * .40;
  r.hips.set(sn * .045 * mv * (1 - fast * .5), A.rest[0].y - .045 - .055 * mv - .09 * fast - (b * .10 + st * .05) - low * .20 - plant * .06 + (Math.abs(Math.cos(ph)) * lerp(.035, .065, fast) - .02) * mv + idle * .004 * still, A.rest[0].z - .02 - w * .09 + b * .10 + st * .10 - coil * .06 + plant * .18);
  const lean = .035 * mv + .30 * fast + low * .40 + plant * .10, back = w * -.14 + b * .26 + th * .16, yaw = turn * (w * .68 - b * .50 - th * .50) - coil * .75 + stab * .62 + rake * -.30, sway = .035 * mv * (1 - fast * .4);
  r.rot('hips', lean * .45 + b * .10, sn * .13 * mv + yaw * .22, sn * sway); r.rot('spine1', lean * .75 + back * .4 + hx * .4, -sn * .04 * mv + yaw * .45 + hy * .4, -sn * sway * .8 + nz * .012);
  r.rot('spine2', lean * .92 - .02 + back * .7 + hx * .8, -sn * .10 * mv + yaw * .75 + hy * .8, -sn * sway * 1.1 + nz * .02 + (th + b * .5) * turn * .06); r.rot('chest', lean - .05 + back + hx - idle * .014, -sn * .15 * mv + yaw + hy, -sn * sway + nz * .025 - .02 + (th + b * .5) * turn * .10);
  const lift = open * -.12; r.rot('neck', lean * .55 + .02 + back * .45 + hx * 1.1, m.look * .5 + yaw * .45 + hy, nz * .02); r.rot('head', lean * .12 + .05 + back * .15 + lift + hx * 1.3 + idle * .01, m.look + yaw * .12 + nz * .05 + hy, nz * .05 + coil * .10);
  // 肩膀隨出手前送
  r.bend('clavR', 0, right ? (b + stab) * .28 - (w + coil) * .22 : 0, right ? -(w * .22) : 0); r.bend('clavL', 0, m.style === 1 && atk ? -b * .30 + w * .20 : 0, 0);
  // 腿：撐地期腳掌固定，擺動期離地前移
  const D = duty(v), S = stride(v) * D;
  for (const [s, off] of [['L', 0], ['R', .5]] as const) {
    const q = s === 'L' ? 1 : -1, f = A.rest[boneId(`foot${s}`)], u = (m.phase + off) % 1, on = u < D, k = on ? u / D : (u - D) / (1 - D), z = on ? lerp(.5, -.5, k) : lerp(-.5, .5, ss(k, 0, 1)), up = on ? 0 : bump(k) * lerp(.13, .26, fast), lead = m.style === 1 ? 'R' : 'L';
    const t = V(f.x * lerp(1, .55, mv * lerp(.7, 1, fast)) + q * still * .02, f.y + up * mv, f.z + .02 + z * S * mv + still * (s === 'L' ? .10 : -.09));
    if (atk && !dash) { const g = s === lead ? 1 : -.35; t.z += g * st * .34 * (1 - mv); if (g > 0) t.y += (bump((a - .20) / .22) + bump((a - .70) / .26)) * .11 * (1 - mv); }
    if (plant) t.lerp(V(q * .30, f.y, f.z + (s === 'L' ? .62 : -.62)), plant);
    const roll = ((on ? ss(k, .60, 1) * .75 : (1 - k) * .7 - bump(k) * .28) * mv) * (1 - plant) + plant * (s === 'R' ? .70 : 0); t.y += ss(roll, 0, .8) * .115; t.z += roll * .05;
    r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, t, V(q * .22, 0, 1)); r.rot(`foot${s}`, roll, q * .10); r.rot(`toe${s}`, roll * (on ? .2 : .75), q * .10);
  }
  // 手臂：目標以肩膀為原點、臂長為單位
  const aim = (s: 'L' | 'R', t: THREE.Vector3, pole: THREE.Vector3) => r.ik(`arm${s}`, `fore${s}`, `hand${s}`, t.multiplyScalar(REACH).applyAxisAngle(V(0, 1), yaw * .55).add(r.at(`arm${s}`)), pole);
  { const sw = -sn * mv, t = V(-.43 - .03 * idle * still, -.84 + .05 * Math.abs(sw), .20 + sw * lerp(.13, .10, fast)).lerp(V(-.52, -.62, -.42 + sw * .10), fast * (1 - low)); let hand = 0, grip = .10 + .16 * idle * still, wide = .05;
    if (right && !noR) { t.lerp(V(-.58, .56, -.30), w); t.lerp(V(.12, -.20, .93), b); t.lerp(V(.58, -.66, .38), th * (1 - b * .4)); t.lerp(V(-.50, -.16, -.62), coil); t.lerp(V(.16, -.10, 1.0), stab); t.lerp(V(-.72, -.30, .52), rake * (1 - stab)); hand = -w * .5 + b * .35 + th * .25 - stab * .55 - coil * .3; grip = lerp(grip, lerp(-.22, .22, Math.max(b, th, stab)), Math.max(w, b, th, coil, stab, rake)); wide = .05 + .13 * Math.max(w, coil, b * .6, stab * .5, rake); }
    else if (atk && !noR) { t.lerp(V(-.52, -.72, -.36), Math.max(w * .4, b)); t.lerp(V(-.46, -.42, .58), th); hand = -th * .4; grip = lerp(grip, -.12, Math.max(b, th)); wide += th * .10; }
    aim('R', t, V(-.75, -.25 - .3 * b, -.65)); r.bend('handR', hand + nz * .04, 0, -.05); claws(r, grip, wide, m.time); }
  { const sw = sn * mv, t = V(.40, -.86, .16 + sw * .30).lerp(V(.34, -.46 + sw * .16, .32 + sw * .46), fast);
    if (atk && m.style === 1 && !noL) { t.lerp(V(.44, -.34, -.46), w); t.lerp(V(-.20, .06, 1.0), b); t.lerp(V(.12, -.42, .58), th); } else if (atk) { t.lerp(V(.52, -.62, -.30), Math.max(b * .8, stab, w * .2)); t.lerp(V(.40, -.30, .55), coil); }
    aim('L', t, V(.8, -.35, -.6)); r.bend('handL', .06 + nz * .03, 0, 0); fist(r); }
  r.apply(blend); return true;
}
/** 死亡：先單膝跪地，再往前倒下；依 seed 決定往哪一側翻 */
function fall(r: Rig, m: Motion, blend: number) {
  const A = r.A, t = m.dead, k = ss(t, 0, .40), f0 = Math.min(1, Math.max(0, (t - .42) / .56)), f = f0 * f0, q = m.seed % 1 > .5 ? 1 : -1, jolt = t > .98 ? Math.exp(-(t - .98) * 8) * Math.sin((t - .98) * 26) * .025 : 0, set = ss(t, .86, 1.25), h = m.hit * .3;
  r.hips.set(q * .05 * f, lerp(lerp(A.rest[0].y, .66, k), .205, f) + Math.abs(jolt), lerp(-.10 * k, .30, f)); const p = lerp(.30 * k, 1.50, f), roll = q * .16 * f;
  r.rot('hips', lerp(.10 * k, 1.47, f), q * .10 * f, roll); r.rot('spine1', lerp(.18 * k, 1.50, f), q * .12 * f, roll * .9); r.rot('spine2', lerp(.26 * k - h, 1.52, f), q * .14 * f, roll * .7); r.rot('chest', lerp(.32 * k - h, 1.52, f) + jolt, q * .16 * f, roll * .5); r.rot('neck', p * .96 + .15 * k * (1 - f), q * .35 * f); r.rot('head', p * .92 + .25 * k * (1 - f) + jolt, q * 1.0 * set, q * .25 * f);
  for (const s of ['L', 'R'] as const) { const e = s === 'L' ? 1 : -1, foot = A.rest[boneId(`foot${s}`)], knee = s === 'R', kneel = knee ? V(-.25, .13, -.62) : V(.30, foot.y, .40), end = V(e * (.26 + (e === q ? .12 : 0)) + r.hips.x, .115, r.hips.z - (e === q ? 1.02 : 1.16));
    const g = foot.clone().lerp(kneel, k).lerp(end, f); if (knee) g.y += bump(k) * .06; else g.y += bump(f0) * .10; r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, g, V(e * (.25 + (e === q ? .8 : .1) * f), lerp(0, -.35, f), lerp(1, .25, f))); r.rot(`foot${s}`, lerp((knee ? 1.15 : 0) * k, 2.72, f), e * lerp(.1, .45, f)); r.rot(`toe${s}`, lerp((knee ? .25 : 0) * k, 2.78, f), e * lerp(.1, .45, f));
    const sh = r.at(`arm${s}`).clone(), hang = V(sh.x + e * .30, Math.max(.20, sh.y - .70), sh.z + .14), out = s === 'R' ? V(sh.x - .46, .17, sh.z + lerp(.30, .52, m.seed % 1)) : V(sh.x + .50, .13, sh.z + (q > 0 ? .34 : -.36)); if (s === 'R') hang.y = Math.max(.46, hang.y);
    const g2 = hang.lerp(out, f); g2.y += bump(f0) * .14; r.ik(`arm${s}`, `fore${s}`, `hand${s}`, g2, V(e, .5 * f + .1, -.6));
    if (s === 'R') { const d = V(-.35, lerp(-1, -.06, f), lerp(.25, 1, f)), n = V(.6, lerp(0, -1, f), -.6 * (1 - f)); r.setQ('handR', facing(d, n)); claws(r, lerp(.10, -.36, f), .10, 0); } else fist(r, lerp(1, .72, set)); }
  r.apply(blend); return true;
}
const HITS: Hit[] = [
  { a: 'head', b: 'head', r: .125, part: 'head', ext: .10, fwd: .035 }, { a: 'neck', b: 'head', r: .09, part: 'torso' }, { a: 'armL', b: 'armR', r: .165, part: 'torso' }, { a: 'chest', b: 'spine2', r: .235, part: 'torso' }, { a: 'spine2', b: 'hips', r: .205, part: 'torso' },
  { a: 'armL', b: 'foreL', r: .115, part: 'limb', limb: 0 }, { a: 'foreL', b: 'handL', r: .105, part: 'limb', limb: 0, outer: true }, { a: 'handL', b: 'f31L', r: .115, part: 'limb', limb: 0, outer: true },
  { a: 'armR', b: 'foreR', r: .155, part: 'limb', limb: 1 }, { a: 'foreR', b: 'handR', r: .165, part: 'limb', limb: 1, outer: true }, { a: 'handR', b: 'f33R', r: .13, part: 'limb', limb: 1, outer: true }, { a: 'f33R', b: 'f33R', r: .13, part: 'limb', ext: -.13, fwd: .02, limb: 1, outer: true },
  ...(['L', 'R'] as const).flatMap((s, i): Hit[] => [{ a: `thigh${s}`, b: `shin${s}`, r: .155, part: 'limb', limb: i + 2 }, { a: `shin${s}`, b: `foot${s}`, r: .115, part: 'limb', limb: i + 2, outer: true }, { a: `foot${s}`, b: `toe${s}`, r: .085, part: 'limb', limb: i + 2, outer: true }]),
];
/** 裂爪：身體由 tools/sculpt_ravager.py 雕塑，右臂是長滿骨甲的巨爪 */
const RAVAGER: Model = { fine: true, age: { fade: .05, mold: 0, mud: .14, grime: .42, gore: .16, lift: 1.2 }, jaw: [0, 2.28, .06], bite: 0, gape: 0, mouth: [0, 2.275, .175], eye: [.0295, 2.355, .121], thick: 1.4,
  skin: `col=ph*(.86+.28*n2); rough=clamp(rough,.22,.95);`, body: { pose, hits: HITS, span: 1.9, stride } };
export default { ravager: { seed: 52.3, model: RAVAGER } } satisfies Record<string, Beast>;
