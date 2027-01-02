import * as THREE from 'three';
import type { Beast } from '.';
import type { Anatomy, Hit } from '../body';
import { FAR } from '../far';
import type { Surf } from '../skins';
import { bump, strike, type Motion, type Rig } from '../rig';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { smoothstep: ss, lerp, clamp } = THREE.MathUtils, X = V(1), TAU = Math.PI * 2, SIDES = ['L', 'R'] as const;
type Side = 'L' | 'R';
/** 走 → 小跑 → 奔馳：一個週期前進的距離（m） */
const stride = (v: number) => v < 2.3 ? .95 + .24 * v : v < 3.5 ? lerp(1.502, 2.0, (v - 2.3) / 1.2) : lerp(2.0, 3.3, Math.min(1, (v - 3.5) / 5.5));
const trot = (v: number) => ss(v, 2.2, 3.2), gallop = (v: number) => ss(v, 3.9, 5.6);
/** 撐地的時間比例 */
const duty = (v: number) => lerp(lerp(.64, .46, trot(v)), .28, gallop(v));
/** 四隻腳的落地時刻：左後、右後、左前、右前 */
const beats = (v: number) => { const t = trot(v), g = gallop(v); return { hL: 0, hR: lerp(.5, .13, g), aL: lerp(lerp(.25, .5, t), .42, g), aR: lerp(lerp(.75, 1, t), .56, g) }; };

const rest = (r: Rig, n: string) => r.A.rest[r.id(n)], span = (r: Rig, a: string, b: string) => rest(r, a).distanceTo(rest(r, b));
/** 前腿：肩胛貼著胸廓滑動、肘往後、腕往前；t 為球節位置，flex 為腕部彎曲 0–1，F 為這條腿所在的座標 */
function fore(r: Rig, s: Side, t: THREE.Vector3, flex: number, F: THREE.Quaternion) {
  const clav = `clav${s}`, up = span(r, clav, `arm${s}`), low = span(r, `arm${s}`, `fore${s}`) + span(r, `fore${s}`, `hand${s}`), c = rest(r, clav).clone().sub(rest(r, 'chest')).applyQuaternion(r.quat(r.id('chest'))).add(r.at('chest'));
  const d = t.clone().sub(c); let L = d.length(); d.normalize(); const over = clamp(L - up - low * .985, 0, .10); c.addScaledVector(d, over); L -= over; r.pin(clav, c);
  const l = clamp(low * lerp(.985, .80, flex), Math.abs(L - up) + .002, low * .995), k = clamp((up * up + L * L - l * l) / (2 * L), -up, up), h = Math.sqrt(Math.max(0, up * up - k * k)), back = V(0, 0, -1).applyQuaternion(F); back.addScaledVector(d, -back.dot(d)).normalize();
  r.aim(clav, `arm${s}`, d.multiplyScalar(k).addScaledVector(back, h)); r.ik(`arm${s}`, `fore${s}`, `hand${s}`, t, V(0, 0, 1).applyQuaternion(F));
}
/** 後腿：先由蹄的前後位置決定蹠骨傾角得到飛節，再解股骨與脛骨 */
function hind(r: Rig, s: Side, t: THREE.Vector3, flex: number, F: THREE.Quaternion) {
  const hip = r.at(`thigh${s}`).clone(), max = (span(r, `thigh${s}`, `shin${s}`) + span(r, `shin${s}`, `foot${s}`)) * .985, bone = rest(r, `foot${s}`).clone().sub(rest(r, `toe${s}`)), off = t.clone().sub(hip).applyQuaternion(F.clone().invert()).z + .095, a0 = -off * 1.15 + flex * .18, q = new THREE.Quaternion();
  let hock = t.clone(), best = 9; for (let i = 0; i < 41; i++) { const e = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * .05, p = bone.clone().applyQuaternion(q.setFromAxisAngle(X, clamp(a0 + e, -1.5, 1.1))).applyQuaternion(F).add(t), D = p.distanceTo(hip), miss = Math.max(0, D - max) + Math.max(0, .42 - D); if (miss < best - 1e-5) { best = miss; hock = p; } if (miss <= 0) break; }
  r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, hock, V(s === 'L' ? .18 : -.18, 0, 1).applyQuaternion(F)); r.aim(`foot${s}`, `toe${s}`, t.clone().sub(r.at(`foot${s}`)));
}
/** 尾巴：一節比一節慢半拍 */
function tail(r: Rig, m: Motion, lift: number, side = 0) {
  const flick = Math.pow(Math.max(0, Math.sin(m.time * .55 + m.seed * 9)), 6), w = Math.sin(m.time * 2.1 + m.seed * 5);
  for (let i = 0; i < 5; i++) r.bend(`tail${i + 1}`, (lift + .03 * w) * [.45, .30, .16, .05, 0][i], 0, side * [.4, .25, .15, 0, 0][i] + (.07 * Math.sin(m.time * 1.5 + m.seed * 7 - i * .5) + flick * .24 * Math.sin(m.time * 5.2 - i * .7)) * (1 + i * .25));
}
function pose(r: Rig, m: Motion, blend: number): boolean {
  r.reset(); for (const o of r.sk.bones[0].children) if (o.name.startsWith('torn')) o.children[0].visible = ((m.gone ?? 0) & (o.name === 'tornL' ? 4 : 8)) > 0; if (m.dead >= 0) return fall(r, m, blend);
  const v = m.speed, mv = Math.min(1, v / .35), T = trot(v) * mv, G = gallop(v) * mv, walk = mv * (1 - T), ph = m.phase * TAU, gone = m.gone ?? 0, lost = [1, 2, 4, 8].map(b => (gone & b) > 0), nf = +lost[0] + +lost[1], nh = +lost[2] + +lost[3];
  const a = m.attack, S = m.style, rush = a >= 0 && S === 2, gore = a >= 0 && !rush, { wind, blow, thru, step, open } = strike(gore ? a : -1, S), dir = S === 1 ? -1 : 1;
  /** 衝撞：低頭 → 往上頂 → 收回 */
  const low = rush ? ss(a, 0, .12) * (1 - ss(a, .35, .44)) : 0, toss = rush ? ss(a, .36, .45) * (1 - ss(a, .58, .95)) : 0, paw = rush ? (1 - ss(a, .10, .20) * (1 - mv * 0)) * ss(a, 0, .03) : 0;
  const still = (1 - mv) * (a < 0 ? 1 : 0), breath = Math.sin(m.time * 1.9 + m.seed * 9), nz = Math.sin(m.time * .9 + m.seed * 5) * .6 + Math.sin(m.time * 2.3 + m.seed) * .4, jerk = Math.pow(Math.max(0, Math.sin(m.time * .83 + m.seed * 23)), 60) * Math.sin(m.time * 47);
  const both = nf > 1 || nh > 1, flank = nf === 1 && nh === 1 && lost[0] === lost[2] ? lost[0] ? 1 : -1 : 0, one = (nf ? lost[0] ? 1 : -1 : 0) + (nh ? lost[2] ? 1 : -1 : 0), limp = gone && !both && !flank ? 1 : 0;
  // 軀幹
  const hop = limp * mv * Math.max(0, Math.sin(ph + (nf ? lost[0] ? .4 : 3.5 : lost[2] ? -.6 : 2.5))), hitF = m.hit * Math.cos(m.hitDir), hitS = m.hit * Math.sin(m.hitDir);
  let drop = .025 + .012 * walk + .02 * T + .03 * G + low * .07 + gore_(wind, .05) + (limp ? .03 + .05 * hop : 0), pitch = .085 * Math.sin(ph - .36 * TAU) * G + .012 * Math.sin(ph * 2) * walk + wind * .07 - blow * .12 + low * .05 - toss * .16 - hitF * .07 + (limp ? (nf ? .05 + .06 * hop : 0) - (nh ? .04 + .05 * hop : 0) : 0), roll = Math.sin(ph) * .035 * walk + (limp ? -one * (.05 + .03 * hop) : 0) + hitS * .08;
  if (nf > 1) { drop = .10 + .03 * Math.abs(Math.sin(ph)) * mv; pitch = .315 + .04 * Math.sin(ph) * mv - blow * .10; roll = .06 * Math.sin(ph) * mv; } else if (nh > 1) { drop = .43; pitch = -.31 + .03 * Math.sin(ph) * mv; roll = .05 * Math.sin(ph) * mv; } else if (flank) { drop = .475 + .02 * Math.sin(ph) * mv; pitch = .02 * Math.sin(ph) * mv; roll = -flank * .24; }
  const bob = -.014 * Math.cos(ph * 2) * walk + .022 * Math.cos(ph * 2 + .6) * T * (1 - G) + .045 * Math.cos(ph - .93 * TAU) * G, push = wind * -.10 + blow * .30 + thru * .04 + toss * .10, bend = Math.sin(ph + .4) * .05 * walk;
  r.hips.set(Math.sin(ph) * .022 * walk + still * nz * .012 - flank * .05 - hitS * .05, rest(r, 'hips').y - drop + bob + (both || flank ? 0 : pitch * .60) + breath * .003, rest(r, 'hips').z + push * (both || flank ? .5 : 1) - hitF * .06);
  const flex = .10 * Math.sin(ph - .05 * TAU) * G, yaw = gore ? dir * (-wind * .10 + blow * .13) : 0;
  r.rot('hips', pitch + flex, -bend, roll); r.rot('spine1', pitch + flex * .45, -bend * .4 + yaw * .3, roll); r.rot('spine2', pitch - flex * .35, bend * .3 + yaw * .7 + still * nz * .01, roll * .9 + breath * .004); r.rot('chest', pitch - flex * .8 + breath * .008 * still, bend + yaw + hitS * .06, roll * .8);
  // 頸與頭：隨步伐點動，奔馳時前伸，衝撞時壓低額頭
  const nod = (.055 * Math.sin(ph * 2 - 1.0) * walk + .10 * Math.sin(ph - .30 * TAU) * G) * (1 - low * .6), calm = a < 0 ? 1 : 0, sag = .16 * calm * (1 - G) + .10 * G + limp * nf * (.10 - .28 * hop) + still * (.05 * nz + .05), neck = pitch * .5 + sag + nod + wind * .60 - blow * .20 - thru * .02 + low * .74 - toss * .44 - hitF * .22 + jerk * .05 * still;
  const side = gore ? dir * (-wind * .30 + blow * .34 + thru * .14) : 0;
  r.rot('neck', neck - (nf > 1 ? .30 : 0) + (nh > 1 ? .10 : 0), bend + m.look * .45 * calm + side + hitS * .4 + nz * .03 * still, roll * .5 - side * .25 + nz * .02);
  r.rot('head', pitch * .3 + sag * .55 + nod * .8 - .10 * G * (1 - low) + wind * .62 - blow * .46 - thru * .04 + low * .66 - toss * .58 - hitF * .30 + breath * .012, bend + m.look * .95 * calm + side * 1.5 + hitS * .6 + jerk * .16 + nz * .05 * still, -side * .85 + nz * .06 + (m.seed - .5) * .16 + jerk * .12);
  // 反芻般左右研磨
  const chew = still * ss(Math.sin(m.time * .37 + m.seed * 11), -.35, .1), c = m.time * 5.4; r.bend('jaw', lerp((r.A.bite ?? 0) + chew * .05 * (1 + Math.sin(c)) + .05 * G + .03 * breath * still, r.A.gape ?? .3, Math.max(open, toss * .9, low * .35, m.hit * .7)), chew * .085 * Math.cos(c), 0);
  // 四肢
  const D = duty(v), B = beats(v), reach = D * stride(v), flat = new THREE.Quaternion(), hoist = lerp(lerp(.085, .15, T), .26, G);
  for (const s of SIDES) {
    const q = s === 'L' ? 1 : -1, i = s === 'L' ? 0 : 1;
    for (const front of [true, false]) {
      const id = front ? i : i + 2, foot = front ? `hand${s}` : `toe${s}`, f = rest(r, foot);
      if (lost[id]) { const w = .18 * Math.sin(ph + q) * mv;
        if (front) { const c0 = rest(r, `clav${s}`).clone().sub(rest(r, 'chest')).applyQuaternion(r.quat(r.id('chest'))).add(r.at('chest')); r.pin(`clav${s}`, c0); const down = nf > 1 || flank === q; r.bend(`clav${s}`, down ? .35 : w * .6); r.bend(`arm${s}`, down ? -1.55 + w : -.25 + w); } else r.bend(`thigh${s}`, nh > 1 || flank === q ? .30 + w * .3 : -.12 + w, 0, nh > 1 ? q * .12 : 0); continue; }
      const u = (((m.phase - (front ? B[`a${s}`] : B[`h${s}`])) % 1) + 1) % 1, st = u < D, w = st ? u / D : (u - D) / (1 - D), z = st ? lerp(.5, -.5, w) : lerp(-.5, .5, ss(w, 0, 1)), air = st ? 0 : bump(Math.pow(w, .85));
      // 蹄尖離地前先抬起蹄跟；懸空時蹄向後收
      const roll_ = (st ? ss(w, .72, 1) * .75 : lerp(.75, 0, ss(w, .25, .85)) + air * (front ? 1.0 : .7)) * mv, t = V(f.x * (flank ? 1.35 : 1 - .12 * mv), f.y + air * hoist * (front ? 1 : 1 - .35 * G) * mv + (st ? Math.sin(roll_) * .060 : (1 - w) * .041) * mv, f.z + z * reach * mv + (front ? .015 : .03) * mv); let fl = air * mv * lerp(.75, 1, G);
      if (gore) { const go = front && (s === 'R') === (dir > 0) ? 1 : front ? .35 : .45; t.z += step * .30 * go; if (go > .4) t.y += (bump((a - .20) / .22) + bump((a - .72) / .24)) * .07 * (1 - mv); }
      if (paw > 0 && front && (s === 'R') === (m.seed > .5)) { const k = a / .12, p = bump(k * .9) * paw * (1 - G * .7); t.z += (Math.cos(k * 5.2) * .20) * p; t.y += Math.max(0, Math.sin(k * 5.2)) * .16 * p; fl = Math.max(fl, p * .6); }
      if (toss > 0 && front) t.y += toss * .045 * (s === 'L' ? 1 : .4);
      if (flank) { t.z += front ? .10 : .60; t.x += q * (front ? .05 : .12); } if (nf > 1 && !front || nh > 1 && front) t.z += front ? .05 : -.04;
      if (front) fore(r, s, t, fl, flat); else hind(r, s, t, fl, flat);
      const hoof = roll_ + (paw && front ? fl * .5 : 0); r.rot(foot, hoof, q * .06); if (front) r.rot(`f31${s}`, hoof, q * .06);
    }
  }
  tail(r, m, .10 * walk + .30 * T + .85 * G + blow * .3); drool(r, m); r.apply(blend); return true;
}
/** 口水不隨頭轉動，始終往下垂 */
function drool(r: Rig, m: Motion) { r.pin('eyeR', LIP.clone().sub(rest(r, 'head')).applyQuaternion(r.quat(r.id('head'))).add(r.at('head'))); r.rot('eyeR', .06 * Math.sin(m.time * 2.3 + m.seed * 9) + Math.min(.5, m.speed * .055), 0, .08 * Math.sin(m.time * 1.7 + m.seed * 4)); }
const gore_ = (w: number, k: number) => w * k;
/** 倒地：前膝先跪、臀部跟著垮下並側倒，頭最後才落地 */
function fall(r: Rig, m: Motion, blend: number): boolean {
  const t = m.dead / 1.06, side = m.hitDir && Math.abs(Math.sin(m.hitDir)) > .5 ? -Math.sign(Math.sin(m.hitDir)) : m.seed % 1 > .5 ? 1 : -1, sd = m.seed, kneel = ss(t, 0, .30), sag = ss(t, .12, .42), f0 = clamp((t - .26) / .44, 0, 1), f = f0 * f0, jolt = t > .70 ? Math.exp(-(t - .70) * 11) * Math.sin((t - .70) * 30) : 0, drop = ss(t, .62, .90), knock = t > .9 ? Math.exp(-(t - .9) * 14) * Math.sin((t - .9) * 36) : 0;
  const pitch = kneel * .27 * (1 - f), roll = -side * 1.50 * f, F = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * .4, 0, roll, 'YXZ'));
  r.hips.set(side * .40 * f, lerp(rest(r, 'hips').y + pitch * .45 - sag * .22, .305 + Math.abs(jolt) * .025, f), rest(r, 'hips').z + kneel * .06);
  r.rot('hips', pitch * .8, 0, roll); r.rot('spine1', pitch, 0, roll * .985); r.rot('spine2', pitch, side * .02 * f, roll * .97 - side * jolt * .02); r.rot('chest', pitch, side * .03 * f, roll * .96);
  // 頸部撐到最後才垮下去
  const hold = f * (1 - drop); r.bend('neck', lerp(-.12 * kneel, .16 + (sd - .5) * .3, f), side * (-.34 * hold + (.29 + knock * .05) * drop), 0); r.bend('head', lerp(.15 * kneel, .10 + (sd - .5) * .2, f), side * (-.16 * hold - (.17 + knock * .10) * drop), side * .06 * drop); r.bend('jaw', lerp(.10, .20, drop));
  const body = r.quat(r.id('hips')).clone(), at = r.at('hips').clone(), h0 = rest(r, 'hips');
  for (const s of SIDES) { const q = s === 'L' ? 1 : -1, i = s === 'L' ? 0 : 1, under = q === side, kick = Math.sin(m.dead * 21 + q) * .05 * f * (1 - ss(m.dead, .9, 1.7));
    for (const front of [true, false]) {
      const cut = ((m.gone ?? 0) >> (front ? i : i + 2) & 1) > 0, foot = front ? `hand${s}` : `toe${s}`, g = rest(r, foot), n = under ? sd : 1 - sd; if (cut) { if (front) r.pin(`clav${s}`, rest(r, `clav${s}`).clone().sub(rest(r, 'chest')).applyQuaternion(r.quat(r.id('chest'))).add(r.at('chest'))); r.bend(front ? `arm${s}` : `thigh${s}`, front ? -.3 : .1); continue; }
      const stand = front ? V(g.x, lerp(g.y, .085, kneel), g.z - .34 * kneel) : V(g.x, g.y, g.z + .10 * sag), lie = g.clone().sub(h0).add(V(0, front ? .10 + .22 * n : .06 + .12 * n, front ? .10 - .34 * n : -.10 + .30 * n)).applyQuaternion(body).add(at); lie.y = under ? .062 : .085 + .07 * n + .05 * (front ? 0 : 1); lie.y += Math.max(0, kick) * (under ? 0 : 1); lie.x += side * (under ? 0 : -.02);
      const p = stand.lerp(lie, f), D = F.clone(); if (front) fore(r, s, p, lerp(kneel * .9, .25 + .5 * n, f), D); else hind(r, s, p, .15 * f, D); const e = new THREE.Quaternion().setFromAxisAngle(X, front ? lerp(1.35 * kneel, .55, f) : .5 * f); const w = D.multiply(e); r.setQ(foot, w); if (front) r.setQ(`f31${s}`, w); } }
  tail(r, { ...m, time: Math.min(m.dead, 1.1) + sd * 7 }, .1 * (1 - f), side * .42 * f); drool(r, { ...m, time: 0 }); r.apply(blend); return true;
}

// ── 立體的毛束與口水 ──
/** 一束束彎曲的毛：每根為三角截面，末端收成一點 */
function strands(list: { p: THREE.Vector3; d: THREE.Vector3; g: THREE.Vector3; l: number; w: number; c: THREE.Color }[], seg = 2) {
  const P: number[] = [], C: number[] = [], I: number[] = [], u = V(), a = V(), b = V(), at = V();
  for (const { p, d, g, l, w, c } of list) { const o = P.length / 3; at.copy(p); u.copy(d).normalize();
    for (let j = 0; j <= seg; j++) { const t = j / seg; if (j === seg) { const e = o + j * 3; P.push(at.x, at.y, at.z); C.push(c.r, c.g, c.b); I.push(e - 3, e - 2, e, e - 2, e - 1, e, e - 1, e - 3, e); break; } a.set(.3, .5, .8).cross(u).normalize(); b.copy(u).cross(a); for (let k = 0; k < 3; k++) { const e = k / 3 * TAU + p.x * 300, h = w * (1 - t * .85) * (k ? 1 : 1.7); P.push(at.x + (a.x * Math.cos(e) + b.x * Math.sin(e)) * h, at.y + (a.y * Math.cos(e) + b.y * Math.sin(e)) * h, at.z + (a.z * Math.cos(e) + b.z * Math.sin(e)) * h); const m = .7 + .3 * t; C.push(c.r * m, c.g * m, c.b * m); if (j < seg - 1) { const x = o + j * 3 + k, y = o + j * 3 + (k + 1) % 3; I.push(x, y, x + 3, y, y + 3, x + 3); } } at.addScaledVector(u, l / seg); u.addScaledVector(g, 1 / seg).normalize(); } }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); q.setIndex(I); q.computeVertexNormals(); return q;
}
/** 上唇的位置（綁定座標），口水由此垂下；eyeR 這根骨頭沒有用到，拿來固定在嘴邊 */
const LIP = V(0, 1.122, 1.30);
function tufts(A: Anatomy, surf: Surf): [string, THREE.Object3D][] {
  let n = 7919; const R = () => (n = (n * 48271) % 2147483647) / 2147483647, S = (k: number) => (R() - .5) * 2 * k, hair = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide }), pale = new THREE.Color(.30, .245, .165), dirt = new THREE.Color(.10, .068, .040), soot = new THREE.Color(.026, .022, .020), out: [string, THREE.Object3D][] = [];
  const add = (bone: string, L: Parameters<typeof strands>[0], seg?: number) => { const o = A.at(bone); for (const q of L) q.p.sub(o); const g = strands(L, seg); /* 遠處只留三分之一，每根加粗 */ FAR.set(g, strands(L.filter((_, i) => i % 3 === 0).map(q => ({ ...q, w: q.w * 2.2 })), 2)); out.push([bone, new THREE.Mesh(g, hair)]); }, tone = (k: number) => pale.clone().lerp(dirt, k * R());
  // 頭頂的額毛：往前、往兩側垂，結成一綹一綹
  const top: Parameters<typeof strands>[0] = [], from = A.at('head').add(V(0, -.02, .03)); for (let i = 0; i < 120; i++) { const e = V(S(.62), .75 + R() * .35, S(.55) + .22).normalize(), q = surf(from, e); if (!q) continue; const lean = V(q.p.x * 5 + S(.35), .10 + R() * .25, .75 + S(.35)); for (let k = 0; k < 7; k++) top.push({ p: q.p.clone().add(V(S(.007), -.003, S(.007))), d: lean.clone().add(V(S(.25), S(.2), S(.25))), g: V(S(.4), -1.0, .25 + S(.3)), l: .022 + R() * .030, w: .0012 + R() * .0009, c: Math.abs(q.p.x) + S(.012) > .052 ? soot.clone().lerp(dirt, R() * .5) : tone(.8) }); } add('head', top);
  // 尾端的長毛
  const end: Parameters<typeof strands>[0] = [], t0 = A.at('tail5'); for (let i = 0; i < 300; i++) { const e = R() * TAU, h = R(), r = .012 + .016 * Math.sin(h * 2.6 + .3); end.push({ p: V(t0.x + Math.cos(e) * r, t0.y - .02 - h * .25, t0.z + .004 + Math.sin(e) * r), d: V(Math.cos(e) * .28 + S(.1), -1, Math.sin(e) * .28 + S(.1)), g: V(S(.25), -.2, S(.25)), l: .08 + R() * .13, w: .0016 + R() * .0016, c: tone(1.2) }); } add('tail5', end, 3);
  // 腹下與胸垂打結的長毛
  const low: Record<string, Parameters<typeof strands>[0]> = { chest: [], spine2: [] }; for (let i = 0; i < 90; i++) { const z = -.02 + R() * .78, b = z > .3 ? 'chest' : 'spine2', q = surf(V(S(.10), .90, z), V(S(.12), -1, 0)); if (!q || q.p.y < .4) continue; const d = V(S(.35), -.8, -.75 + S(.3)); for (let k = 0; k < 4; k++) low[b].push({ p: q.p.clone().add(V(S(.006), .004, S(.006))), d: d.clone().add(V(S(.2), 0, S(.2))), g: V(S(.3), -.3, S(.3)), l: .012 + R() * .026, w: .0013 + R() * .0009, c: tone(1.6) }); } for (const [b, L] of Object.entries(low)) add(b, L);
  // 口水與血絲
  const wet = new THREE.MeshPhysicalMaterial({ color: 0xb9a89a, roughness: .08, transparent: true, opacity: .42, depthWrite: false }), red = new THREE.MeshPhysicalMaterial({ color: 0x4a0806, roughness: .12, transparent: true, opacity: .82 }), g = new THREE.Group();
  for (const [x, z, l, w, blood] of [[-.045, -.012, .17, .0016, 0], [.030, .006, .10, .0013, 0], [.052, -.022, .24, .0018, 1], [-.020, .010, .055, .0014, 0], [.058, -.045, .08, .0012, 1], [-.057, -.050, .13, .0013, 0]]) { const pts = Array.from({ length: 9 }, (_, i) => V(x + Math.sin(i * 1.3 + x * 90) * .0022 * i / 4, .020 - i / 8 * l, z + Math.cos(i * 1.7) * .0018 * i / 4)), t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, w, 5), p = t.attributes.position; for (let i = 0; i < p.count; i++) { const h = Math.floor(i / 6) / 12, k = .45 + .9 * Math.pow(Math.abs(h - .45) * 1.8, 2) + (h > .9 ? 1.1 : 0), c = pts[0].clone().lerp(pts[8], h); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, p.getY(i), c.z + (p.getZ(i) - c.z) * k); } t.computeVertexNormals(); FAR.set(t, null); g.add(new THREE.Mesh(t, blood ? red : wet)); }
  out.push(['eyeR', g]);
  // 後腿整條扯掉時，體側與乳房缺皮處露出的筋肉；平時藏起來
  const meat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, side: THREE.DoubleSide }), h = A.at('hips');
  for (const [s, q] of [['L', 1], ['R', -1]] as const) { const box = new THREE.Group(), all = new THREE.Group(); box.name = `torn${s}`; all.visible = false;
    for (const [c, k] of [[V(.075, .665, -.44), V(.108, .195, .225)], [V(.105, .875, -.52), V(.135, .135, .20)]]) { const e = new THREE.SphereGeometry(1, 26, 18), p = e.attributes.position, C: number[] = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = Math.sin(y * 9 + z * 21 + Math.sin(x * 7 + y * 5) * 1.6), n = Math.sin(x * 13 + y * 11) * Math.sin(z * 17 - y * 6), m = 1 + .035 * f + .05 * n; p.setXYZ(i, (x * m * k.x + c.x) * q - h.x, y * m * k.y + c.y - h.y, z * m * k.z + c.z - h.z); const g = .5 + .5 * f; C.push(.045 + .10 * g + .05 * Math.max(0, n), .008 + .018 * g + .04 * Math.max(0, n), .009 + .014 * g + .02 * Math.max(0, n)); } e.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); e.computeVertexNormals(); all.add(new THREE.Mesh(e, meat)); }
    box.add(all); out.push(['hips', box]); }
  return out;
}

const limbs: Hit[] = SIDES.flatMap((s, i) => [
  { a: `arm${s}`, b: `fore${s}`, r: .10, part: 'limb', limb: i }, { a: `fore${s}`, b: `hand${s}`, r: .062, part: 'limb', limb: i, outer: true }, { a: `f31${s}`, b: `f31${s}`, r: .08, part: 'limb', limb: i, outer: true, ext: -.01, fwd: .02 },
  { a: `thigh${s}`, b: `shin${s}`, r: .135, part: 'limb', limb: i + 2 }, { a: `shin${s}`, b: `foot${s}`, r: .11, part: 'limb', limb: i + 2, outer: true }, { a: `foot${s}`, b: `toe${s}`, r: .072, part: 'limb', limb: i + 2, outer: true }, { a: `toe${s}`, b: `toe${s}`, r: .085, part: 'limb', limb: i + 2, outer: true, ext: -.08, fwd: .05 }] as Hit[]);
const hits: Hit[] = [
  { a: 'head', b: 'head', r: .14, part: 'head', ext: -.06, fwd: .07 }, { a: 'head', b: 'head', r: .12, part: 'head', ext: .05 }, { a: 'head', b: 'head', r: .13, part: 'head', ext: -.16, fwd: .13 }, { a: 'head', b: 'eyeR', r: .10, part: 'head' }, { a: 'eyeR', b: 'eyeR', r: .10, part: 'head', ext: .03, fwd: .035 },
{ a: 'neck', b: 'head', r: .20, part: 'torso' }, { a: 'chest', b: 'neck', r: .30, part: 'torso' }, { a: 'spine2', b: 'chest', r: .38, part: 'torso' }, { a: 'spine1', b: 'spine2', r: .355, part: 'torso' }, { a: 'hips', b: 'spine1', r: .345, part: 'torso' },
  { a: 'chest', b: 'chest', r: .24, part: 'torso', ext: .18, fwd: .22 }, { a: 'neck', b: 'neck', r: .22, part: 'torso', ext: -.22, fwd: .02 }, { a: 'hips', b: 'hips', r: .22, part: 'torso', ext: -.36, fwd: .14 }, { a: 'hips', b: 'hips', r: .17, part: 'torso', ext: -.50, fwd: .20 }, { a: 'hips', b: 'hips', r: .17, part: 'torso', ext: -.20, fwd: -.13 }, { a: 'chest', b: 'chest', r: .17, part: 'torso', ext: .31, fwd: .32 }, { a: 'tail1', b: 'tail3', r: .055, part: 'torso' }, { a: 'tail3', b: 'tail5', r: .045, part: 'torso' }, ...limbs,
];
export default {
  cow: { seed: 63.8, model: { fine: true, age: { fade: 0, mold: .03, mud: .34, grime: .24, gore: .16, lift: 1.05 }, jaw: [0, 1.417, 1.014], mouth: [0, 1.13, 1.31], eye: [.121, 1.419, 1.163], bite: -.09, gape: .34, thick: 1.6, body: { pose, hits, span: 1.6, stride },
    skin: 'col=ph*(.88+.24*n2); rough=clamp(rough,.12,.96);' }, extra: { attach: tufts } },
} satisfies Record<string, Beast>;
