import * as THREE from 'three';
import type { Beast } from './index';
import type { Hit } from '../body';
import { bump, type Motion, type Rig } from '../rig';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, PI2 = Math.PI * 2;
/** 分段線性內插：[[x, y]…] */
const ramp = (T: readonly (readonly number[])[], x: number) => { let i = 1; while (i < T.length - 1 && x > T[i][0]) i++; const [a, b] = [T[i - 1], T[i]]; return lerp(a[1], b[1], Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))); };
/** 速度（m/s）→ 一個週期前進的距離（m）、腳掌撐地的比例；兩者相乘約 .4–.55 m，即每一步身體越過腳掌的距離 */
const STRIDE = [[0, .50], [.5, .62], [1.3, .84], [3, 1.30], [6.2, 2.35], [8.5, 2.9]], DUTY = [[.5, .66], [1.3, .60], [3, .42], [6.2, .23], [8.5, .19]];
const stride = (v: number) => ramp(STRIDE, v);
/** 四腳踩地的先後（週期 0–1），左前、右前、左後、右後：走為四拍，小跑為對角，奔馳為後腳先、前腳後，中間兩段騰空 */
const WALK = [.25, .75, 0, .5], TROT = [.5, 1, 0, .5], RUN = [.42, .53, 0, .11];
const S4 = ['L', 'R'] as const, SIDE = (s: string) => s === 'L' ? 1 : -1;

/** 腳掌落在 paw（趾根的位置），掌骨往前傾 lean、趾頭 toe */
function leg(r: Rig, front: boolean, s: 'L' | 'R', paw: THREE.Vector3, lean: number, toe: number, out = 0, pole?: THREE.Vector3) {
  const [a, b, c, d] = front ? [`arm${s}`, `fore${s}`, `hand${s}`, `f31${s}`] : [`thigh${s}`, `shin${s}`, `foot${s}`, `toe${s}`], R = r.A.rest, up = R[r.id(c)].clone().sub(R[r.id(d)]).applyEuler(new THREE.Euler(lean, out, 0, 'YXZ'));
  // 身體壓低時腿收不進去：腕、跗離關節太近就往外推，膝與肘朝外張開，才不會頂到背上
  const o = r.at(a).clone(), w = paw.clone().add(up), full = R[r.id(a)].distanceTo(R[r.id(b)]) + R[r.id(b)].distanceTo(R[r.id(c)]), least = full * (front ? .62 : .66), e = w.clone().sub(o), n = e.length(); if (n < least) { const y = w.y; e.y = Math.min(e.y, -.02); e.setLength(least); w.copy(o).add(e); if (w.y < y) { w.y = y; const g = Math.sqrt(Math.max(0, least * least - (w.y - o.y) ** 2)), h = Math.hypot(e.x, e.z) || 1; w.x = o.x + e.x / h * g; w.z = o.z + e.z / h * g; } }
  const tight = 1 - ss(n / full, .55, .80); r.ik(a, b, c, w, pole ?? (front ? V(SIDE(s) * lerp(.25, 1.1, tight), .15 * (1 - tight), -1) : V(SIDE(s) * lerp(.22, .9, tight), 0, 1))); r.rot(c, lean, out); r.rot(d, toe, out);
}
/** 尾巴：lift 為抬起、sway 為左右擺，由根部往末端延遲 */
function tail(r: Rig, base: number, lift: number, sway: (i: number) => number, wave: (i: number) => number = () => 0) { r.g[r.id('hips')] && r.bend('tail1', lift * .55 - base + wave(0), sway(0)); for (let i = 1; i < 5; i++) r.bend(`tail${i + 1}`, lift * .30 + wave(i), sway(i)); }
/** 咬擊的節奏；傷害在 .45 判定，咬合在此時到位 */
const snap = (a: number) => a < 0 ? { wind: 0, lunge: 0, shake: 0, open: 0 } : { wind: ss(a, 0, .22) * (1 - ss(a, .28, .40)), lunge: ss(a, .28, .43) * (1 - ss(a, .74, 1)), shake: ss(a, .46, .52) * (1 - ss(a, .78, .92)), open: ss(a, .05, .26) * (1 - ss(a, .42, .48)) };

function pose(r: Rig, m: Motion, blend: number): boolean {
  if (m.dead >= 0) { die(r, m, blend); return true; }
  r.reset(); const A = r.A, R = A.rest, gone = m.gone ?? 0, cut = (i: number) => gone >> i & 1, nCut = cut(0) + cut(1) + cut(2) + cut(3), v = m.speed, t = m.time + m.seed * 31, ph = m.phase, on = ss(v, .04, .45) * (m.attack >= 0 && m.style === 2 ? 1 - ss(m.attack, 0, .09) : 1), gallop = nCut ? 0 : ss(v, 3.2, 5.0), trot = ss(v, 1.3, 2.2), a = m.attack, leap = a >= 0 && m.style === 2 && nCut < 2;
  const q = snap(a), nz = Math.sin(t * 1.3) * .5 + Math.sin(t * 2.9 + 1) * .3 + Math.sin(t * 5.3) * .2, breath = Math.sin(t * (v > 2 ? 9 : 4.2)), tic = Math.pow(Math.max(0, Math.sin(t * .83 + 2)), 40) * Math.sin(t * 43); // 抽動只偶爾發生
  // 嗅聞：站著或慢走時低頭，鼻子一頓一頓
  const calm = (1 - ss(v, .9, 1.9)) * (a < 0 ? 1 : 0) * (1 - Math.min(1, m.hit * 3)), sniff = calm * ss(Math.sin(t * .37) + Math.sin(t * .23 + 2) * .6, -.25, .45), nose = sniff * (Math.sin(t * 15) * .5 + .5) * .05;
  // 騰空撲擊：蹬地 → 前腳離地伸出 → 咬下 → 前腳先著地
  const push = leap ? ss(a, 0, .08) * (1 - ss(a, .10, .20)) : 0, air = leap ? ss(a, .09, .19) * (1 - ss(a, .52, .64)) : 0, arc = leap ? bump((a - .09) / .55) : 0, land = leap ? ss(a, .54, .66) * (1 - ss(a, .70, 1)) : 0, tilt = leap ? -.34 * bump((a - .06) / .34) + .24 * bump((a - .36) / .34) : 0, clamp = leap ? ss(a, .36, .45) : 0;
  const F = Math.cos((ph - .88) * PI2) * gallop * on * (1 - air), P = Math.sin((ph - .10) * PI2) * gallop * on * (1 - air), beat = Math.cos(ph * PI2 * 2);
  // 少了腳：該側的肩或臀下沉，斷兩腳時貼地拖行
  const f2 = cut(0) + cut(1), h2 = cut(2) + cut(3), low = nCut > 1 ? 1 : 0, heave = Math.sin(ph * PI2) * on;
  const dropF = .012 + .030 * trot + .028 * gallop + sniff * .055 + q.wind * .05 + q.lunge * .035 + push * .10 + land * .09 + (nCut === 1 ? f2 * (.035 + .040 * on * ss(heave, -.2, 1)) + .015 : 0) + low * (f2 === 2 ? .335 : f2 ? .20 : .16) - low * Math.max(0, heave) * .025;
  const dropH = .010 + .026 * trot + .030 * gallop + sniff * .015 + q.wind * .07 + push * .13 + land * .02 + (nCut === 1 ? h2 * (.030 + .035 * on * ss(heave, -.2, 1)) + .010 : 0) + low * (h2 === 2 ? .425 : h2 ? .22 : .09) - low * Math.max(0, -heave) * .02;
  const lx = R[r.id('chest')].z - R[0].z, pit = Math.asin(THREE.MathUtils.clamp((dropF - dropH) / lx, -.95, .95)) + P * .10 + tilt, roll = (nCut === 1 ? (cut(0) + cut(2) - cut(1) - cut(3)) * -.10 : low && f2 === 1 ? (cut(0) + cut(2) - cut(1) - cut(3)) * -.12 : 0) + Math.sin(ph * PI2) * .045 * on * (1 - gallop) * (1 - low) + low * heave * .10;
  const bob = on * (1 - low) * (gallop > .01 ? Math.cos((ph - .875) * PI2 * 2) * .030 * gallop : 0) + on * (1 - gallop) * (1 - low) * beat * lerp(.006, .016, trot) * (nCut ? 2 : 1);
  const hx = m.hit * Math.cos(m.hitDir), hy = m.hit * Math.sin(m.hitDir), shove = q.lunge * .13 - q.wind * .09 - push * .08 + land * .04, wag = Math.sin(q.shake > 0 ? a * 62 : 0) * q.shake * (m.style === 1 ? -1 : 1);
  r.hips.set(Math.sin(ph * PI2) * .012 * on * (1 - gallop) + hy * -.05, Math.max(R[0].y - dropH + bob + arc * .23 - m.hit * .03, .115), R[0].z + shove - hx * .05); const bend = F * .24, side = nz * .02 + Math.sin(ph * PI2) * .05 * on * (1 - gallop) + hy * .14;
  r.rot('hips', pit * .9 - bend - hx * .08, -side * 1.2 - wag * .05, roll); r.rot('spine1', pit - bend * .55 - hx * .05, -side * .4, roll); r.rot('spine2', pit + bend * .25 + breath * .004, side * .5, roll); r.rot('chest', pit + bend * .85 + hx * .10 + breath * .010 - q.lunge * .05, side * 1.2 + m.look * .10 + wag * .10, roll + tic * .02);
  // 頸與頭：奔跑時伸平、頭維持水平；撲咬時往前咬出再左右甩
  const jut = lerp(.20, .62, Math.max(trot * .55, gallop)) + sniff * .98 + low * .10 + Math.sin(t * .5) * .05 * calm, aim = m.look;
  const neck = jut * (1 - q.lunge) + q.lunge * .56 - q.wind * .20 + q.shake * .10 - air * .02 + clamp * .28 * air - push * .1 + bob * -1.5 - F * .10 + hx * -.25;
  r.rot('neck', neck + pit * .35, aim * .45 + wag * .22 + hy * .4 + nz * .04 * calm, roll * .3 + tic * .10); r.rot('head', lerp(.06, .02, gallop) + sniff * .62 + nose * 2 - q.wind * .22 + q.lunge * .10 + q.shake * .16 - air * .34 + clamp * .62 * air + F * .05 + pit * .1 - hx * .35 + (nCut ? .06 : 0), aim * .9 + wag * .55 + hy * .5 + nz * .09 * calm + tic * .22, wag * .45 + tic * .35 + (m.seed - .5) * .16 + nz * .04);
  const open = Math.max(q.open, leap ? ss(a, .04, .20) * (1 - ss(a, .40, .47)) : 0), shut = Math.max(q.lunge * (1 - q.open), leap ? ss(a, .40, .47) * (1 - ss(a, .7, .9)) : 0); r.bend('jaw', lerp(lerp((A.bite ?? 0) + breath * .035 + (v > 2 ? .10 : 0) - sniff * .06 + m.hit * .2, A.gape ?? .1, open), -.40, shut * .9));
  // 腿
  const D = ramp(DUTY, v), E = Math.min(.56, stride(v) * D) * on, mixOff = (i: number) => { let o = lerp(WALK[i], TROT[i], trot); o = lerp(o, RUN[i] + (i === 1 ? 0 : 0), gallop); return o; };
  for (let i = 0; i < 4; i++) {
    const front = i < 2, s = S4[i % 2], k = SIDE(s), b = R[r.id(front ? `f31${s}` : `toe${s}`)], reachF = gallop * F;
    if (front) r.rot(`clav${s}`, pit + bend * .5, 0, roll); const root = front ? `arm${s}` : `thigh${s}`;
    if (cut(i)) { // 殘肢：半縮著，隨身體晃動
      const j = r.at(root).clone(), w = Math.sin(ph * PI2 + i) * .10 * on + nz * .03; leg(r, front, s, j.add(front ? V(k * (.02 + low * .10), -.30 + low * .14, .03 + w) : V(k * (.02 + low * .12), -.30 + low * .16, -.16 + w - low * .10)), .5, .8); continue; }
    const u = ((ph - mixOff(i)) % 1 + 1) % 1, st = u < D, w = st ? u / D : (u - D) / (1 - D), mv = st ? .5 - w : -.5 + ss(w, .04, .94), hi = st ? 0 : Math.sin(Math.PI * Math.pow(w, .85)), mid = front ? lerp(b.z, .115, gallop) : lerp(b.z, -.235, gallop);
    const p = V(b.x * lerp(1, .72, gallop) + k * low * .035, b.y + hi * lerp(lerp(.055, .105, trot), .17, gallop) * on, mid + mv * E + (1 - on) * (front ? k * .035 : -k * .045));
    if (low) { p.x = b.x * 1.25; p.z = front ? .30 + mv * E : (f2 === 2 ? -.12 : -.20) + mv * E; } if (nCut === 1) p.x *= front && f2 || !front && h2 ? .55 : 1;
    let lean = (st ? ss(w, .55, 1) * .75 - (1 - w) * .10 : lerp(.75, front ? -.10 : -.05, ss(w, .35, 1)) + bump(w * 1.15) * (front ? .95 : .35)) * on, toe = (st ? ss(w, .7, 1) * .35 : bump(w * 1.1) * .85 + (1 - w) * .3) * on; void reachF;
    if (q.wind + q.lunge > 0 && !low) { p.z += front ? q.lunge * (s === (m.style === 1 ? 'L' : 'R') ? .10 : 0) : 0; }
    if (leap) { const j = r.at(root); // 前腳往前伸、後腳往後蹬直，落地前收回
      const reach = ss(a, .10, .30), tuck = ss(a, .40, .60), f = front ? V(b.x * 1.05, j.y - lerp(.17, .24, tuck), j.z + lerp(.12, .32, reach)) : V(b.x, j.y - lerp(.40, .30, tuck), j.z - lerp(.16, .24, reach) + tuck * .30); p.lerp(f, air); lean = lerp(lean, front ? lerp(.5, -.45, reach) : lerp(1.05, .5, tuck), air); toe = lerp(toe, front ? .15 : 1.1, air); p.y = Math.max(p.y, b.y * .95 + .075 * Math.sin(Math.max(0, toe))); if (land) { p.z += (front ? .07 : .09) * land; } }
    leg(r, front, s, p, lean, toe, k * (front ? .05 : .08), low ? (front ? V(k, .35, -.6) : V(k, .15, .55)) : undefined);
  }
  const lag = (i: number) => Math.sin(t * lerp(1.7, 1, on) + ph * PI2 * on * (gallop > .5 ? 1 : 1) - i * .75);
  tail(r, 0, lerp(.02 + sniff * .10, .20, Math.max(trot * .5, gallop)) + q.lunge * .35 + air * .25 - m.hit * .25 + low * ((h2 ? .45 : .1) - Math.min(0, pit) * 1.6), i => lag(i) * lerp(.10 + .05 * Math.max(0, nz), .07, gallop) + wag * -.12, i => gallop * on * Math.sin(ph * PI2 - i * .8 + 1.2) * .13 + (1 - gallop) * Math.sin(t * 1.1 - i * .6) * .025);
  r.apply(blend); return true;
}
/** 倒地：腿先軟，身體往一側倒下；四腳划動一下後不再動 */
function die(r: Rig, m: Motion, blend: number) {
  r.reset(); const R = r.A.rest, t = m.dead, sd = m.seed, d = (Math.sin(m.hitDir) > .3 ? 1 : Math.sin(m.hitDir) < -.3 ? -1 : (sd * 7.3) % 1 > .5 ? 1 : -1), gone = m.gone ?? 0, buckle = ss(t, 0, .26), f0 = Math.min(1, Math.max(0, (t - .10) / .50)), f = f0 * f0 * (1.6 - .6 * f0), jolt = t > .60 ? Math.exp(-(t - .60) * 11) * Math.sin((t - .60) * 30) * .02 : 0, set = ss(t, .55, .9);
  const kick = bump((t - 1.0) / .75) * Math.sin((t - 1.0) * 17), side = d * f * 1.46, over = d * set * .06, H = R[0].y;
  // d 為 1 時背轉向 -x、左側朝上
  r.hips.set(lerp(0, -d * .24, f), lerp(H - buckle * .16, .108, f) + Math.abs(jolt), R[0].z + .02 * f); const arch = f * (.10 + sd * .16), yaw = (sd - .5) * .35 * f;
  r.rot('hips', 0, yaw - d * arch, side + over); r.rot('spine1', .10 * buckle * (1 - f), yaw - d * arch * .4, side); r.rot('spine2', .12 * buckle * (1 - f), yaw + d * arch * .2, side); r.rot('chest', .10 * buckle * (1 - f), yaw + d * arch * .7, side - over);
  const late = Math.min(1, Math.max(0, (t - .20) / .55)), g = late * late, tw = bump((t - 1.05) / .5) * .10; r.rot('neck', lerp(.35, .10, g), yaw + d * lerp(0, -.10 + sd * .3, g), d * g * 1.62 + jolt * 3); r.rot('head', lerp(.3, .06, g) - tw, yaw + d * lerp(.3, .10 + sd * .25, g), d * g * 1.50 - jolt * 4); r.bend('jaw', lerp(-.05, -.12 + sd * .08, g) - tw);
  for (let i = 0; i < 4; i++) {
    const front = i < 2, s = S4[i % 2], k = SIDE(s), root = front ? `arm${s}` : `thigh${s}`, b = R[r.id(front ? `f31${s}` : `toe${s}`)], upper = k === d; if (front) r.rot(`clav${s}`, 0, yaw, side); const j = r.at(root).clone(), z = (front ? .04 + (upper ? .13 : -.03) + (sd - .5) * .14 : -.10 + (upper ? -.10 : .06) - (sd - .5) * .14) + kick * (upper ? .10 : -.07) * (front ? 1 : -1);
    const lie = V(j.x + d * (front ? .36 : .355), upper ? .085 : .034, j.z + z), p = V(b.x, b.y, b.z).lerp(lie, f); p.y = Math.max(p.y, .034); if (gone >> i & 1) p.set(j.x + d * .30 * f, Math.max(.04, j.y - .30 * (1 - f)), j.z + z);
    const [a, bb, c, e] = front ? [`arm${s}`, `fore${s}`, `hand${s}`, `f31${s}`] : [`thigh${s}`, `shin${s}`, `foot${s}`, `toe${s}`], bz = (front ? .25 + sd * .4 : .30) * f + buckle * (1 - f) * .3, qh = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side, 'YXZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(bz, 0, 0))), up = R[r.id(c)].clone().sub(R[r.id(e)]).applyQuaternion(qh);
    const wr = p.clone().add(up); wr.y = Math.max(wr.y, upper ? .075 : .026); r.ik(a, bb, c, wr, front ? V(0, .05 * f, -1) : V(0, .05 * f, 1)); r.setQ(c, qh); r.setQ(e, qh.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.35 * f, 0, 0))));
  }
  // 尾巴攤在地上
  const at = r.at('tail1').y; void at; r.rot('tail1', -.18 * f, yaw * 1 + d * .15 * f, side * .6); for (let i = 2; i <= 5; i++) r.rot(`tail${i}`, lerp(0, [-.72, -.86, -1.0, -1.04][i - 2] * -1, f), yaw + d * (.10 + (sd - .4) * .3) * (i - 1) * f, 0);
  r.apply(blend);
}
const HITS: Hit[] = [
  { a: 'head', b: 'head', r: .072, part: 'head', ext: .030, fwd: .045 }, { a: 'head', b: 'head', r: .058, part: 'head', ext: .010, fwd: .105 }, { a: 'head', b: 'head', r: .046, part: 'head', ext: .005, fwd: .165 }, { a: 'jaw', b: 'jaw', r: .058, part: 'head', ext: -.010, fwd: .075 }, { a: 'jaw', b: 'jaw', r: .046, part: 'head', ext: -.012, fwd: .14 },
  { a: 'neck', b: 'head', r: .076, part: 'torso' }, { a: 'chest', b: 'neck', r: .105, part: 'torso', ext: -.02 }, { a: 'spine2', b: 'chest', r: .132, part: 'torso', ext: -.065 }, { a: 'spine1', b: 'spine2', r: .108, part: 'torso', ext: -.035 }, { a: 'hips', b: 'spine1', r: .102, part: 'torso' }, { a: 'hips', b: 'hips', r: .10, part: 'torso', fwd: -.045, ext: -.01 },
  ...(['L', 'R'] as const).flatMap((s, i): Hit[] => [
    { a: `clav${s}`, b: `arm${s}`, r: .062, part: 'torso' }, { a: `arm${s}`, b: `fore${s}`, r: .058, part: 'limb', limb: i }, { a: `fore${s}`, b: `hand${s}`, r: .034, part: 'limb', limb: i, outer: true }, { a: `hand${s}`, b: `f31${s}`, r: .040, part: 'limb', limb: i, outer: true }, { a: `f31${s}`, b: `f31${s}`, r: .050, part: 'limb', limb: i, outer: true, fwd: .030 },
    { a: `thigh${s}`, b: `shin${s}`, r: .080, part: 'limb', limb: i + 2 }, { a: `shin${s}`, b: `foot${s}`, r: .040, part: 'limb', limb: i + 2, outer: true }, { a: `foot${s}`, b: `toe${s}`, r: .036, part: 'limb', limb: i + 2, outer: true }, { a: `toe${s}`, b: `toe${s}`, r: .050, part: 'limb', limb: i + 2, outer: true, fwd: .030 }]),
];
/** 殭屍犬：由 tools/sculpt_hound.py 雕塑 */
export default {
  hound: { seed: 33.1, model: {
    fine: true, age: { fade: .04, mold: .04, mud: .10, grime: .34, gore: .16, lift: 1.5, wet: 1 }, jaw: [0, .736, .4086], bite: -.27, gape: .10, mouth: [0, .6911, .5538], eye: [.0326, .7637, .4737],
    skin: `col=ph*(.88+.24*n2); rough=clamp(rough,.08,.96);`,
    body: { pose, hits: HITS, span: .95, stride },
  } },
} satisfies Record<string, Beast>;
