import * as THREE from 'three';
import type { Beast } from './index';
import { bump, type Motion, type Rig, strike } from '../rig';
import type { Hit } from '../body';

/** 蒼白者：泡水潰爛、全身爛孔的光頭人形；網格與貼圖由 tools/sculpt_husk.py 雕塑，底色已含血汙 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, X = V(1), Y = V(0, 1), ARM = .60, SIDES = ['L', 'R'] as const;
const stride = (v: number) => .92 + .26 * v;
const rnd = (i: number, s: number) => { const q = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return q - Math.floor(q); };
/** 不規則抽動：停住一陣子，再突然甩到另一個角度並顫一下；回傳 -1–1 */
function jerk(t: number, s: number) { const i = Math.floor(t), f = t - i, a = rnd(i - 1, s) * 2 - 1, b = rnd(i, s) * 2 - 1; return lerp(a, b, ss(f, 0, .09)) + (rnd(i, s + 3) > .5 ? Math.exp(-f * 7) * Math.sin(f * 46) * .55 : 0); }
/** 繞著身體長軸翻滾、再前傾、再轉向 */
const turn = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromAxisAngle(Y, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(X, pitch)).multiply(new THREE.Quaternion().setFromAxisAngle(Y, roll));

function pose(r: Rig, m: Motion, blend: number): boolean {
  if (m.gait === 'crawl' || m.down) return false; r.reset(); if (m.dead >= 0) return fall(r, m, blend);
  const A = r.A, sd = m.seed, side = sd % 1 > .5 ? 1 : -1, mv = Math.min(1, m.speed / .35), fast = ss(m.speed, 2.9, 5), ph = m.phase * Math.PI * 2, sw = Math.sin(ph) * mv, breath = Math.sin(m.time * 2.1 + sd * 9), nz = Math.sin(m.time * 1.3 + sd * 5) * .6 + Math.sin(m.time * 2.9 + sd) * .4, tw = jerk(m.time * 1.15 + sd * 7, sd), tz = jerk(m.time * .83 + sd * 11, sd + 5);
  const a = m.attack, atk = a >= 0, dash = atk && m.style === 2, { wind, blow } = strike(a, m.style), pull = atk ? ss(a, .48, .62) * (1 - ss(a, .76, 1)) : 0, step = atk ? ss(a, .18, .42) * (1 - ss(a, .72, .98)) : 0, grab = m.style === 1 ? 'L' : 'R', gs = grab === 'L' ? 1 : -1;
  const lunge = dash ? ss(a, .02, .20) * (1 - ss(a, .74, 1)) : 0, open = atk ? ss(a, .02, .20) * (1 - ss(a, .62, .68)) + .5 * ss(a, .80, .9) * (1 - ss(a, .94, 1)) : 0, hx = m.hit * Math.cos(m.hitDir) * -.42, hy = m.hit * Math.sin(m.hitDir) * .6, out = 1 - mv;
  // 軀幹：前傾、一肩高一肩低，走路時上身跟著拖行的那一側晃
  const lean = .13 + .07 * mv + .20 * fast + .16 * lunge - .20 * (dash ? 0 : wind) + .13 * blow + .20 * pull, slump = side * (.15 + .03 * nz) * (1 - .5 * fast), yaw = dash ? 0 : -gs * (wind * .50) + gs * (blow * .42 - pull * .30), drop = .045 + .02 * mv + .06 * fast + .06 * lunge * (1 - blow * .3) + .05 * step + .03 * pull;
  r.hips.set(Math.sin(ph) * .032 * mv - side * .012, A.rest[0].y - drop + (Math.abs(Math.cos(ph)) * lerp(.022, .055, fast) - .02) * mv, A.rest[0].z - .035 + .02 * lean + step * .17 * out - wind * .05 * out);
  r.rot('hips', lean * .45, sw * lerp(.13, .20, fast) + yaw * .25, -slump * .55 + sw * .04); r.rot('spine1', lean * .9 + hx * .4, -sw * .04 + yaw * .5 + hy * .4, -slump * .15 - sw * .05); r.rot('spine2', lean * 1.25 + .07 + hx * .8 + breath * .008, -sw * .10 + yaw * .8 + hy * .8, slump * .45 - sw * .05 + nz * .02);
  r.rot('chest', lean * 1.45 + .13 + hx + breath * .018, -sw * .16 + yaw + hy, slump + nz * .02 - sw * .03);
  for (const s of SIDES) { const q = s === 'L' ? 1 : -1; r.bend(`clav${s}`, 0, -q * .10 * (dash ? lunge : s === grab ? blow : 0), q * (side * q > 0 ? .10 : -.05) + q * breath * .015); }
  // 頭：脖子前伸，不規則地歪頭、抽動；咬下時往前頂
  const calm = 1 - .75 * Math.max(blow, lunge), ck = -side * .20 + tz * .22; r.rot('neck', lean * 1.1 + .24 + .16 * pull - .10 * wind + hx, m.look * .5 + yaw * .4 + tw * .10 * calm + hy, slump * .4 + ck * .4 * calm); r.rot('head', lean * .35 + .02 - .22 * (atk ? open : 0) + .22 * ss(a, .60, .68) * pull + hx * 1.3 + tz * .06 * calm, m.look + tw * .24 * calm + hy, ck * calm + tw * .06 * calm);
  r.bend('jaw', lerp((A.bite ?? 0) + .05 + breath * .035 + Math.max(0, tw) * .05, A.gape ?? .2, open));
  // 腿：撐地期腳掌固定；一腳略拖
  const D = lerp(.64, .44, fast), S = stride(m.speed) * D;
  for (const s of SIDES) {
    const q = s === 'L' ? 1 : -1, f = A.rest[r.id(`foot${s}`)], u = (m.phase + (s === 'L' ? 0 : .5)) % 1, bad = s === (side > 0 ? 'R' : 'L') ? 1 - .55 * (1 - fast) : 1, st = u < D, w = st ? u / D : (u - D) / (1 - D), z = st ? lerp(.5, -.5, w) : lerp(-.5, .5, ss(w, 0, 1)), lift = st ? 0 : bump(w) * lerp(.075, .23, fast) * bad;
    const go = s === (dash || m.style === 1 ? 'R' : 'L') ? 1 : -.25, t = V(f.x * lerp(.66, .5, fast), f.y + lift * mv, f.z - .02 + z * S * mv + out * (q * .07 + go * step * .30)); if (go > 0) t.y += (bump((a - .20) / .20) + bump((a - .74) / .22)) * .07 * out;
    const roll = (st ? ss(w, .60, 1) * .75 : (1 - w) * .7 - bump(w) * .25 * bad) * mv + (go < 0 ? step * .55 * out : 0); t.y += ss(roll, 0, .75) * .085; t.z += roll * .03;
    r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, t, V(q * (bad < 1 ? .24 : .10), 0, 1)); r.rot(`foot${s}`, roll, q * (bad < 1 ? .42 : .10)); r.rot(`toe${s}`, roll * (st ? .2 : .75), q * .12);
  }
  // 手臂：雙手半伸，一高一低，手腕下垂；出手時整條伸直抓住，再往嘴邊拉
  for (const s of SIDES) {
    const q = s === 'L' ? 1 : -1, hi = q === side ? 0 : 1, sh = r.at(`arm${s}`).clone(), sway = Math.sin(ph + (s === 'L' ? Math.PI : 0)) * mv, mine = dash || s === grab, t = V(q * (.12 + .05 * hi), lerp(-.66, -.33, hi) + sway * .05 + breath * .012 + (hi ? tz : tw) * .035, lerp(.37, .64, hi) + sway * lerp(.10, .16, fast) + nz * .03);
    t.lerp(V(q * .26, -.30 + sway * .12, .66 + sway * .22), fast * (1 - lunge));
    if (dash) { t.lerp(V(q * .36, .16 + .04 * sway, .80), lunge); t.lerp(V(q * .10, -.02, .985), blow); t.lerp(V(q * .13, -.16, .52), pull); }
    else if (atk) { if (mine) { t.lerp(V(q * .56, .10, .12), wind); t.lerp(V(-q * .10, .02, .985), blow); t.lerp(V(-q * .02, -.16, .48), pull); } else { t.lerp(V(q * .32, -.40, .55), Math.max(wind, blow) * .8); t.lerp(V(q * .04, -.18, .60), pull); } }
    t.multiplyScalar(ARM).applyAxisAngle(Y, (dash ? 0 : yaw) * .4).add(sh); r.ik(`arm${s}`, `fore${s}`, `hand${s}`, t, V(q * .55, -1, -.35)); const hold = mine ? Math.max(ss(a, .42, .50) * (1 - ss(a, .72, .9)), 0) : 0, reach = mine ? Math.max(lunge, wind, blow) : 0;
    r.bend(`hand${s}`, lerp(.42 + .18 * hi, -.38, reach * (1 - hold)) + nz * .06 + hold * .30, 0, q * -.06); r.claw(s, lerp((A.grip ?? .62) + .10 * nz + .08 * tw, lerp(.12, 1.20, hold), Math.max(reach, hold)), .10 + .10 * reach);
  }
  r.apply(blend); return true;
}
/** 死亡：膝蓋先軟、跪下，再往前撲倒側臥，臉貼地 */
function fall(r: Rig, m: Motion, blend: number): boolean {
  const A = r.A, sd = m.seed, side = sd > .5 ? 1 : -1, t = m.dead, kneel = ss(t, .02, .36), f0 = Math.min(1, Math.max(0, (t - .30) / .52)), f = f0 * f0 * (1.6 - .6 * f0), set = ss(t, .72, .98), jolt = t > .82 ? Math.exp(-(t - .82) * 10) * Math.sin((t - .82) * 28) : 0, roll = side * (.26 * f + .34 * set), yaw = side * -.22 * f;
  const P = (b: string, p: number, k = 1, y = 0) => r.setQ(b, turn(yaw + y, p, roll * k)); r.hips.set(side * .05 * f, lerp(lerp(A.rest[0].y, .53, kneel), .190, f) + Math.abs(jolt) * .012, A.rest[0].z + .06 * kneel + .30 * f);
  P('hips', lerp(.10 * kneel, 1.50, f)); P('spine1', lerp(.28 * kneel, 1.42, f), 1.05); P('spine2', lerp(.45 * kneel, 1.38, f), 1.1); P('chest', lerp(.62 * kneel, 1.46, f) + jolt * .03, 1.12); P('neck', lerp(.85 * kneel, 1.42, f), 1.35); P('head', lerp(.95 * kneel, 1.36, f) - jolt * .06, 1.9, side * -.1 * f); r.bend('jaw', .10 + .08 * set);
  for (const s of SIDES) {
    const q = s === 'L' ? 1 : -1, up = q === side ? 1 : 0, foot = A.rest[r.id(`foot${s}`)], hip = r.at(`thigh${s}`).clone(), kn = V(foot.x * .8, .10, foot.z - .34), stand = V(foot.x * .7, foot.y, foot.z), lay = V(hip.x + q * (.05 + .10 * up) - side * .10, .075 + .02 * up, hip.z - lerp(.84, .60, up)); stand.lerp(kn, kneel).lerp(lay, f);
    const fr = lerp(2.55 * kneel, 2.88, f); stand.y = Math.max(stand.y, .035 + Math.sin(fr) * .165); r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, stand, V(q * (.15 + .85 * f), .12 * f, 1 - .75 * f)); r.rot(`foot${s}`, fr, q * .35 * f + yaw); r.rot(`toe${s}`, lerp(2.3 * kneel, 2.95, f), q * .3 * f + yaw);
    const sh = r.at(`arm${s}`).clone(), hang = V(sh.x + q * .13, sh.y - .46, sh.z + .12), brace = V(sh.x + q * .12, Math.max(.06, sh.y - .40), sh.z + .30), rest = up ? V(sh.x + q * .20, .062, sh.z + .30) : V(sh.x + q * .30, .058, sh.z - .16); hang.lerp(brace, ss(t, .30, .58)).lerp(rest, ss(t, .56, .92));
    r.ik(`arm${s}`, `fore${s}`, `hand${s}`, hang, V(q, .45 * f - .3 * (1 - f), -.4)); const h = A.rest[r.id(`hand${s}`)], tip = A.rest[r.id(`f31${s}`)].clone().sub(h).normalize(), flat = V(q * .35, lerp(-.8, .05, ss(t, .50, .78)), up ? .9 : lerp(.9, -.55, f)).normalize(); r.setQ(`hand${s}`, new THREE.Quaternion().setFromUnitVectors(tip, flat)); r.curl(s, lerp(.40, .10, f) + .10 * sd);
  }
  r.apply(blend); return true;
}
const hits: Hit[] = [
  { a: 'hips', b: 'chest', r: .150, part: 'torso' }, { a: 'armL', b: 'armR', r: .105, part: 'torso' }, { a: 'thighL', b: 'thighR', r: .115, part: 'torso' }, { a: 'chest', b: 'neck', r: .085, part: 'torso' },
  { a: 'neck', b: 'head', r: .066, part: 'head' }, { a: 'head', b: 'head', r: .122, part: 'head', ext: .070, fwd: .012 },
  ...SIDES.flatMap((s, l): Hit[] => [{ a: `arm${s}`, b: `fore${s}`, r: .062, part: 'limb', limb: l }, { a: `fore${s}`, b: `hand${s}`, r: .050, part: 'limb', limb: l, outer: true }, { a: `hand${s}`, b: `f32${s}`, r: .050, part: 'limb', limb: l, outer: true }, { a: `thigh${s}`, b: `shin${s}`, r: .086, part: 'limb', limb: l + 2 }, { a: `shin${s}`, b: `foot${s}`, r: .064, part: 'limb', limb: l + 2, outer: true }, { a: `foot${s}`, b: `toe${s}`, r: .055, part: 'limb', limb: l + 2, outer: true }]),
];
export default {
  husk: { seed: 52.6, model: {
    fine: true, age: { fade: .04, mold: .05, mud: .22, grime: .30, gore: .10, lift: 1.0 }, jaw: [0, 1.712, .064], bite: -.15, gape: .17, mouth: [0, 1.677, .145], eye: [.0300, 1.770, .1365], thick: .95, grip: .62, body: { pose, hits, stride, span: 1.25 },
    chin: p => p.z > .066 ? ss(Math.atan2(1.7004 - p.y, p.z - .063), .16, .40) * ss(p.y, 1.570, 1.605) * ss(p.z, .080, .108) * (1 - ss(Math.abs(p.x), .052, .072)) : 0,
    skin: `col=ph*(.80+.30*n2); rough=clamp(rough,.24,.95);`,
  } },
} satisfies Record<string, Beast>;
