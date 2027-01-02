import * as THREE from 'three';
import type { Beast } from './index';
import type { Model } from '../imported';
import { boneId, type Hit } from '../body';
import { animate, bump, STRIDE, type Motion, type Rig } from '../rig';

/** 殭屍居民的兩種外觀，由 tools/sculpt_resident.py 雕塑；底色已含血跡與髒汙，這裡只加上統一的陳舊感 */
const ss = THREE.MathUtils.smoothstep, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UPPER = ['spine1', 'spine2', 'chest', 'neck', 'head'], q0 = new THREE.Quaternion(), e0 = new THREE.Euler();
const SKIN = `col=ph*(.88+.24*n2); rough=clamp(rough,.18,.96);`;
/** 在目前姿勢上再轉（世界軸） */
function turn(r: Rig, b: string, x: number, y = 0, z = 0) { r.setQ(b, q0.setFromEuler(e0.set(x, y, z, 'YXZ')).multiply(r.g[boneId(b)]).clone()); }
/** 腳掌在週期中的位置：前後（支撐期隨地面後退）、是否撐地、該段進度；與 rig.ts 的走路一致 */
function foot(phase: number) { const u = phase % 1, st = u < .66, w = st ? u / .66 : (u - .66) / .34; return { z: st ? .5 - w : ss(w, 0, 1) - .5, st, w }; }
/** 以原本的蹣跚步態為底，再加上各自的習慣動作；爬行、摔倒與死亡沿用原本的 */
function shamble(extra: (r: Rig, m: Motion, o: { a: number; free: number; moving: number; ph: number; bite: number; hands: boolean }) => void) {
  let busy = false;
  return (r: Rig, m: Motion, blend: number) => {
    if (busy || m.gait !== 'walk' || m.dead >= 0 || m.down) return false;
    const hands = !((m.gone ?? 0) & 3), a = m.attack; busy = true; r.apply = () => { /* 先只擺姿勢，補完動作再套用 */ };
    try { animate(r, a >= 0 && hands && m.style < 3 ? { ...m, style: 0 } : m, 1); } finally { busy = false; delete (r as { apply?: unknown }).apply; }
    const bite = a < 0 ? 0 : ss(a, .34, .45) * (1 - ss(a, .66, .92)), rip = a < 0 ? 0 : ss(a, .47, .53) * (1 - ss(a, .66, .80));
    extra(r, m, { a, free: a < 0 ? 1 : 1 - ss(a, 0, .16) + ss(a, .84, 1), moving: Math.min(1, m.speed / .35), ph: m.phase * Math.PI * 2, bite, hands });
    // 抓住之後把臉湊上去咬，再左右甩頭撕扯
    if (bite) { turn(r, 'chest', bite * .14); turn(r, 'neck', bite * .34); turn(r, 'head', bite * .10, Math.sin(m.time * 19) * .30 * rip, Math.sin(m.time * 13 + 1) * .16 * rip); }
    r.apply(blend); return true;
  };
}
/** 手臂往指定方向伸（以臂長計），k 為套用的份量 */
function reach(r: Rig, s: 'L' | 'R', d: THREE.Vector3, wrist: number, curl: number, k: number) {
  if (k <= .001) return; const q = s === 'L' ? 1 : -1, R = r.A.rest, len = R[boneId(`arm${s}`)].distanceTo(R[boneId(`fore${s}`)]) + R[boneId(`fore${s}`)].distanceTo(R[boneId(`hand${s}`)]);
  r.ease(s, k, () => { r.ik(`arm${s}`, `fore${s}`, `hand${s}`, d.multiplyScalar(len).add(r.at(`arm${s}`)), V(q * .55, -1, -.35)); r.bend(`hand${s}`, wrist); r.claw(s, curl, .10); });
}
/** 男：雙臂前伸、手腕垂軟，頭歪向一側，邊走邊咀嚼 */
const clutch = shamble((r, m, { free, moving, ph, bite }) => {
  const side = m.seed % 1 > .5 ? 1 : -1, nz = Math.sin(m.time * 1.3 + m.seed * 7) * .6 + Math.sin(m.time * 2.9 + m.seed) * .4, jerk = Math.max(0, Math.sin(m.time * .83 + m.seed * 11) - .93) * 9; // 偶爾抽搐一下
  for (const [i, b] of UPPER.entries()) turn(r, b, .035 * i * free, 0, side * (.02 + .016 * i) * free + jerk * .05 * (i - 2)); turn(r, 'head', (.05 + nz * .03) * free, jerk * .20, side * .13 * free);
  const up = .45 + .55 * moving; for (const s of ['L', 'R'] as const) { const q = s === 'L' ? 1 : -1, w = q === side ? 1 : .80; reach(r, s, V(q * (.11 + .05 * (1 - up)) + nz * .03, -.98 + up * w * .78 + nz * .035 + Math.sin(ph * 2 + q) * .030 * moving, .20 + up * w * .66 + Math.sin(ph + q) * .035 * moving), .55 + nz * .10 - jerk * .2, .70 + .12 * nz, free); }
  if (!bite && free > .5) r.bend('jaw', (r.A.bite ?? 0) + .07 + .06 * Math.max(0, Math.sin(m.time * 5.2 + m.seed * 9)) * ss(Math.sin(m.time * .9 + m.seed * 3), -.1, .4));
});
/** 女：右腿外翻拖在後面，身體往左塌、一頓一頓地前進，只有左手伸向玩家 */
const drag = shamble((r, m, { free, moving, ph, bite }) => {
  const k = free * moving, nz = Math.sin(m.time * 1.6 + m.seed * 5) * .6 + Math.sin(m.time * 3.3 + m.seed) * .4, jerk = Math.max(0, Math.sin(m.time * 1.07 + m.seed * 13) - .94) * 10, A = r.A, H = A.height, S = STRIDE.walk * H * .66, good = foot(m.phase), bad = foot(m.phase + .5), sag = bad.st ? bump(bad.w) : 0;
  const L = r.at('footL').clone(), R = r.at('footR').clone(), F = A.rest[boneId('footR')], fl = A.rest[boneId('footL')]; r.hips.x += (.035 - .055 * sag) * k; r.hips.y -= (.018 + .030 * sag) * k; turn(r, 'hips', 0, -.16 * k, .06 * k);
  L.lerp(V(fl.x * .62, fl.y + (good.st ? 0 : bump(good.w) * .085), fl.z + good.z * S + .04), k); R.lerp(V(F.x * 1.05, F.y + .012, F.z + bad.z * S - .10), k); const push = good.st ? ss(good.w, .66, 1) * .6 : (1 - good.w) * .5; L.y += ss(push, 0, .7) * .07 * k;
  if (k > .01) { r.ik('thighL', 'shinL', 'footL', L, V(.14, 0, 1)); r.ik('thighR', 'shinR', 'footR', R, V(-.55, 0, 1)); r.rot('footL', push * k, .10); r.rot('toeL', push * .3 * k, .10); r.rot('footR', .10 * k, lerp(-.12, -.85, k), -.10 * k); r.rot('toeR', .06 * k, lerp(-.12, -.85, k)); }
  const roll = -(.075 + .055 * sag) * k - .06 * free; for (const [i, b] of UPPER.entries()) turn(r, b, (.02 + .02 * sag * i) * free, (.05 * Math.sin(ph) * moving + jerk * .04 * i) * free, roll * (1 + .22 * i) * (i > 2 ? .55 : 1)); turn(r, 'head', nz * .04, jerk * .25, (.24 + nz * .05) * free);
  reach(r, 'L', V(.13 + nz * .04, -.42 + nz * .05 + sag * .06 + jerk * .1, .72 + .05 * Math.sin(ph)), .28 + nz * .12, .80 + .15 * nz, free * (.55 + .45 * moving)); reach(r, 'R', V(-.13 - .03 * sag, -.955, -.02 + .16 * Math.sin(ph) * moving), .16, .42, free);
  if (!bite && free > .5) r.bend('jaw', (r.A.bite ?? 0) + .08 + .05 * nz);
});
const lerp = THREE.MathUtils.lerp;
/** 命中範圍：比一般人形多了腳掌，並配合寬鬆的衣褲稍微加粗；loose 為男款厚外套的袖子 */
const hits = (loose: number): Hit[] => [
  { a: 'hips', b: 'chest', r: .165, part: 'torso' }, { a: 'armL', b: 'armR', r: .11, part: 'torso' }, { a: 'neck', b: 'head', r: .065, part: 'head' }, { a: 'head', b: 'head', r: .122, part: 'head', ext: .085 },
  ...(['L', 'R'] as const).flatMap((s, l): Hit[] => [{ a: `arm${s}`, b: `fore${s}`, r: .062 + loose, part: 'limb', limb: l }, { a: `fore${s}`, b: `hand${s}`, r: .052 + loose, part: 'limb', limb: l, outer: true }, { a: `hand${s}`, b: `f22${s}`, r: .045, part: 'limb', limb: l, outer: true },
    { a: `thigh${s}`, b: `shin${s}`, r: .094, part: 'limb', limb: l + 2 }, { a: `shin${s}`, b: `foot${s}`, r: .070, part: 'limb', limb: l + 2, outer: true }, { a: `foot${s}`, b: `toe${s}`, r: .062, part: 'limb', limb: l + 2, outer: true }])];
const MAN: Model = { fine: true, age: { fade: .05, mold: .03, mud: .32, grime: .34, gore: .12, lift: 1.08 }, jaw: [0, 1.5875, .046], bite: -.09, gape: .20, mouth: [0, 1.548, .145], eye: [.0293, 1.632, .128], hunch: .9, grip: .7, mane: 'resident_hair', skin: SKIN, head: SKIN, body: { pose: clutch, hits: hits(.012) } };
const WOMAN: Model = { ...MAN, jaw: [0, 1.5848, .046], bite: -.12, gape: .18, mouth: [0, 1.545, .138], eye: [.0312, 1.626, .1206], hunch: .8, mane: 'resident2_hair', body: { pose: drag, hits: hits(0) } };
export default { resident: { seed: 36.4, model: MAN }, resident2: { seed: 51.9, model: WOMAN } } satisfies Record<string, Beast>;
