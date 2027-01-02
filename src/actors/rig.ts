import type { Drive } from '../batting';
import * as THREE from 'three';
import { boneId, BONES, PARENTS, skeleton, type Anatomy } from './body';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), ss = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const ARM = BONES.map((_, i) => { for (let k = i; k >= 0; k = PARENTS[k]) if (/^arm[LR]$/.test(BONES[k])) return true; return false; });
/** 角色空間的骨架：以「整體旋轉」描述姿勢，再換算成各骨頭的區域旋轉。+z 為正面，+x 為角色左側。 */
export class Rig {
  readonly sk: THREE.Skeleton; readonly root = new THREE.Group();
  readonly g: THREE.Quaternion[] = BONES.map(Q); readonly p: THREE.Vector3[]; readonly hips = V();
  private set = new Uint8Array(BONES.length); private t1 = Q(); private v1 = V(); private v2 = V();
  constructor(readonly A: Anatomy) { this.sk = skeleton(A); this.root.add(this.sk.bones[0]); this.p = A.rest.map(r => r.clone()); this.hips.copy(A.rest[0]); }
  id = boneId;
  private pins = new Map<number, THREE.Vector3>();
  /** 直接指定關節位置（第一人稱手臂的肩膀） */
  pin(b: string, p: THREE.Vector3) { this.pins.set(boneId(b), p.clone()); }
  setQ(b: string, q: THREE.Quaternion) { const i = boneId(b); this.g[i].copy(q); this.set[i] = 1; }
  reset() { this.set.fill(0); this.hips.copy(this.A.rest[0]); }
  /** 由父骨頭推得目前位置（需由上往下設定） */
  at(b: string) { const i = boneId(b); return this.solve(i); }
  private solve(i: number): THREE.Vector3 { const P = PARENTS[i], pin = this.pins.get(i); if (pin) { this.quat(i); return this.p[i].copy(pin); } if (P < 0) return this.p[i].copy(this.hips); this.solve(P); this.quat(i); return this.p[i].copy(this.A.rest[i]).sub(this.A.rest[P]).applyQuaternion(this.g[P]).add(this.p[P]); }
  quat(i: number): THREE.Quaternion { const P = PARENTS[i]; if (!this.set[i]) this.g[i].copy(P < 0 ? this.t1.identity() : this.quat(P)); return this.g[i]; }
  /** 整體旋轉（歐拉角，弧度） */
  rot(b: string, x: number, y = 0, z = 0) { const i = boneId(b); this.g[i].setFromEuler(new THREE.Euler(x, y, z, 'YXZ')); this.set[i] = 1; }
  /** 相對父骨頭的旋轉 */
  bend(b: string, x: number, y = 0, z = 0) { const i = boneId(b), P = PARENTS[i]; this.g[i].copy(this.quat(P)).multiply(this.t1.setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))); this.set[i] = 1; }
  /** 把骨頭（以 from→to 的靜止方向）轉向 dir，保留父骨頭的扭轉 */
  aim(b: string, child: string, dir: THREE.Vector3) { const i = boneId(b), P = PARENTS[i], r = this.v1.copy(this.A.rest[boneId(child)]).sub(this.A.rest[i]).normalize().applyQuaternion(this.quat(P)); this.g[i].copy(this.t1.setFromUnitVectors(r, this.v2.copy(dir).normalize())).multiply(this.g[P]); this.set[i] = 1; }
  /** 兩段式 IK：a→b→c 讓 c 到達 target，pole 為關節朝向 */
  ik(a: string, b: string, c: string, target: THREE.Vector3, pole: THREE.Vector3) {
    const R = this.A.rest, l1 = R[boneId(b)].distanceTo(R[boneId(a)]), l2 = R[boneId(c)].distanceTo(R[boneId(b)]), o = this.at(a).clone(), d = target.clone().sub(o), L = Math.min(Math.max(d.length(), .05), (l1 + l2) * .999); d.normalize();
    const k = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), m = d.clone().multiplyScalar(k).addScaledVector(n, h);
    this.aim(a, b, m); this.aim(b, c, d.multiplyScalar(L).sub(m));
  }
  curl(s: 'L' | 'R', k: number) { for (let f = 2; f <= 5; f++) for (let j = 1; j <= 3; j++) { const n = `f${f}${j}${s}`, i = boneId(n), a = this.A.rest[i], b = this.A.rest[boneId(`f51${s}`)].clone().sub(this.A.rest[boneId(`f21${s}`)]).normalize(), P = PARENTS[i]; void a; this.g[i].copy(this.quat(P)).multiply(this.t1.setFromAxisAngle(b, (s === 'L' ? 1 : -1) * k * (.6 + .15 * j))); this.set[i] = 1; } }
  /** 獸爪：掌指張開、指節內扣 */
  claw(s: 'L' | 'R', k = 1, spread = .12) { for (let f = 2; f <= 5; f++) for (let j = 1; j <= 3; j++) { const i = boneId(`f${f}${j}${s}`), b = this.A.rest[boneId(`f51${s}`)].clone().sub(this.A.rest[boneId(`f21${s}`)]).normalize(), P = PARENTS[i], a = [-.22 + .10 * ((f * 7) % 3), .82 + .12 * ((f * 5) % 3), .62][j - 1] * (s === 'L' ? k : -k); this.g[i].copy(this.quat(P)).multiply(this.t1.setFromAxisAngle(b, a)); if (j === 1) this.g[i].multiply(this.t1.setFromAxisAngle(this.v1.set(0, 0, 1), (3.5 - f) * spread * (s === 'L' ? 1 : -1))); this.set[i] = 1; } }
  /** 手握住長柄時的方向（x 為斧刃、y 為斧頭那一端）與握點；與 tools/sculpt_axeman.py 的 in_hand() 相同 */
  private grip(s: 'L' | 'R') { return gripOf(this.A, s); }
  private grips?: Record<'L' | 'R', ReturnType<Rig['grip']>>;
  /** 手握在 at，斧柄朝 y、斧刃朝 x */
  hold(s: 'L' | 'R', at: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, pole: THREE.Vector3) {
    const G = (this.grips ??= { L: this.grip('L'), R: this.grip('R') })[s], b = y.clone().normalize(), a = x.clone().addScaledVector(b, -x.dot(b)).normalize(), q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b))).multiply(G.q);
    this.ik(`arm${s}`, `fore${s}`, `hand${s}`, at.clone().sub(G.p.clone().applyQuaternion(q)), pole); this.setQ(`hand${s}`, q); this.curl(s, 1.35);
  }
  /** 把一隻手臂由目前姿勢往 f 設定的姿勢帶過去 */
  ease(s: 'L' | 'R', k: number, f: () => void) { const I = BONES.flatMap((n, i) => ARM[i] && n.endsWith(s) ? [i] : []); I.forEach(i => this.quat(i)); const old = I.map(i => this.g[i].clone()); f(); if (k < 1) I.forEach((i, n) => { this.quat(i); old[n].slerp(this.g[i], k); }); if (k < 1) I.forEach((i, n) => { this.g[i].copy(old[n]); this.set[i] = 1; }); }
  /** 套用到骨架；k 為與前一姿勢的混合比例，arm 為手臂以下的混合比例 */
  apply(k = 1, arm = k) {
    const B = this.sk.bones; for (let i = 0; i < B.length; i++) { const P = PARENTS[i]; this.quat(i); const q = this.t1.copy(this.g[i]); if (P >= 0) q.premultiply(this.g[P].clone().invert()); const w = ARM[i] ? arm : k; if (w >= 1) B[i].quaternion.copy(q); else B[i].quaternion.slerp(q, w); }
    for (const [i, p] of this.pins) { const P = PARENTS[i]; B[i].position.copy(p).sub(this.solve(P)).applyQuaternion(this.g[P].clone().invert()); }
    if (k >= 1) B[0].position.copy(this.hips); else B[0].position.lerp(this.hips, k);
  }
}

/** 手握住長柄或握把時，手掌的方向與握點（綁定姿勢、相對於手腕） */
export function gripOf(A: Anatomy, s: 'L' | 'R') { const R = A.rest, h = R[boneId(`hand${s}`)], f = (n: string) => R[boneId(n + s)], d = f('f31').clone().add(f('f41')).multiplyScalar(.5).sub(h).normalize(), a = f('f21').clone().sub(f('f51')); a.addScaledVector(d, -a.dot(d)).normalize(); const c = d.clone().cross(a); return { q: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, a, c)).invert(), p: d.clone().multiplyScalar(f('f31').distanceTo(h) * .92).addScaledVector(c, s === 'R' ? -.031 : .031) }; }
export type Gait = 'walk' | 'run' | 'crawl' | 'waddle' | 'stomp' | 'prowl' | 'quad';
export interface Motion { /** 凌空撲擊的程度 0–1 */ air?: number; /** 攀在牆上的程度 0–1，抬頭看向牆外 */ hang?: number; /** 摔倒經過秒數，0 為站著 */ down?: number;  gait: Gait; speed: number; phase: number; time: number; /** 0–1 攻擊進度，<0 為未攻擊 */ attack: number; style: number; /** 受擊晃動 */ hit: number; hitDir: number; /** 死亡經過秒數，<0 為存活 */ dead: number; seed: number; look: number; /** 已斷的手腳 */ gone?: number }
export const newMotion = (gait: Gait, seed: number): Motion => ({ gait, speed: 0, phase: seed % 1, time: seed * 10, attack: -1, style: 0, hit: 0, hitDir: 0, dead: -1, seed, look: 0 });
/** 每跨一個週期前進的距離（以身高計） */
export const STRIDE: Record<Gait, number> = { walk: .62, run: 1.65, crawl: .55, waddle: .6, stomp: .95, prowl: 1.15, quad: 1.1 };
/** 目前步態與速度下，一個週期前進的距離（m） */
export const cycle = (A: Anatomy, m: Motion) => m.gait !== 'crawl' && A.body?.stride?.(m.speed) || STRIDE[m.gait] * A.height;
const DUTY: Record<Gait, number> = { walk: .66, run: .40, crawl: .6, waddle: .68, stomp: .64, prowl: .5, quad: .6 };
export const bump = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x)));

/** 攻擊的四段節奏（0–1）；傷害在進度 .45 判定，擊出須在此之前到位 */
export function strike(a: number, style = 0) {
  if (style === 4 && a >= 0) return { wind: ss(a, 0, .3), blow: 0, thru: 0, step: 0, open: ss(a, .05, .25) }; // 跳躍者：伏低蓄力並嘶吼
  if (style === 3 && a >= 0) return { wind: ss(a, 0, .55), blow: 0, thru: 0, step: ss(a, 0, .4) * .5, open: ss(a, 0, .3) }; // 自爆者：高舉膿囊，全身鼓脹
  if (a < 0) return { wind: 0, blow: 0, thru: 0, step: 0, open: 0 };
  return { /** 蓄力並停頓 */ wind: ss(a, 0, .26) * (1 - ss(a, .33, .42)), /** 擊出 */ blow: ss(a, .33, .43) * (1 - ss(a, .68, 1)), /** 順勢帶過 */ thru: ss(a, .44, .58) * (1 - ss(a, .70, 1)), /** 跨步 */ step: ss(a, .22, .42) * (1 - ss(a, .70, .96)), /** 張嘴：蓄力時張到最大，擊中後咬合 */ open: ss(a, .04, .28) * (1 - ss(a, .45, .53)) };
}
/** 斧頭：握點、朝斧頭那一端的方向、斧刃方向。揮砍以外沿著地面拖行 */
type Haft = readonly [o: THREE.Vector3, y: THREE.Vector3, x: THREE.Vector3];
/** 揮砍的關鍵姿勢（胸口座標）：時間、握點、斧頭方向、斧刃方向 */
type Beat = readonly [t: number, o: number[], y: number[], x: number[]];
const LIFT = [[-.22, -.44, .36], [-.42, .02, .90], [.25, -.95, 0]] as const, READY = [[-.24, -.46, .30], [.80, .42, .42], [.35, -.85, .40]] as const;
const CHOP: Beat[] = [[.10, ...LIFT], [.27, [-.16, .34, .18], [.10, .75, -.65], [.05, .65, .75]], [.35, [-.16, .36, .16], [.10, .72, -.70], [.05, .70, .72]], [.44, [-.05, -.30, .62], [.02, -.25, .97], [0, -.97, -.25]], [.55, [-.05, -.50, .54], [.02, -.10, 1], [0, -1, -.10]], [.72, [-.05, -.50, .54], [.02, -.10, 1], [0, -1, -.10]], [.88, ...LIFT]].map(q => q as unknown as Beat);
const SWEEP: Beat[] = [[.10, ...LIFT], [.27, [-.30, -.14, .16], [-.82, .22, -.50], [-.50, -.05, .85]], [.34, [-.31, -.12, .14], [-.80, .24, -.55], [-.55, -.05, .82]], [.39, [-.24, -.20, .38], [-.88, .10, .42], [.40, 0, .90]], [.45, [-.04, -.22, .56], [.05, .26, .97], [1, 0, 0]], [.54, [.14, -.24, .42], [.88, .14, .42], [.40, 0, -.90]], [.70, [.14, -.30, .38], [.90, -.04, .28], [.25, 0, -.90]], [.88, ...LIFT]].map(q => q as unknown as Beat);
/** 斧頭最低只到地面；k 為強制貼地的程度 */
function settle(o: THREE.Vector3, y: THREE.Vector3, k = 0, r = .13) { y.normalize(); const low = Math.max(-.98, Math.min(.98, r - o.y)); if (y.y >= low && !k) return; const h = y.y < low ? low : lerp(y.y, low, k), q = Math.sqrt(1 - h * h) / (Math.hypot(y.x, y.z) || 1); y.set(y.x * q, h, y.z * q); }
/** 持斧：平時右手拖著走，逼近時雙手端起，再橫掃或下劈 */
function haul(r: Rig, m: Motion, sw: number, idle: number) {
  const c = r.at('chest').clone(), g = r.g[boneId('chest')], v = (a: readonly number[]) => V(a[0], a[1], a[2]), body = (q: readonly (readonly number[])[]): Haft => [v(q[0]).applyQuaternion(g).add(c), v(q[1]).applyQuaternion(g), v(q[2]).applyQuaternion(g)];
  const mix = (a: Haft, b: Haft, k: number): Haft => [a[0].clone().lerp(b[0], k), a[1].clone().normalize().lerp(b[1].clone().normalize(), k), a[2].clone().normalize().lerp(b[2].clone().normalize(), k)];
  const sh = r.at('armR'), drag: Haft = [V(sh.x - .13, sh.y - .70 + idle * .004, sh.z - .06 + sw * .07), V(-.42, -.80, -.42), V(.62, -.55, .30)]; settle(drag[0], drag[1], 1);
  const up = ss(m.speed, 1.9, 3.2), base = up <= 0 ? drag : up < .5 ? mix(drag, body(LIFT), up * 2) : mix(body(LIFT), body(READY), up * 2 - 1); let q = base, two = ss(up, .4, 1); const a = m.attack;
  if (a >= 0) { const L = m.style === 2 ? CHOP : SWEEP, n = L.findIndex(b => b[0] > a), A = n === 0 ? base : body(L[n < 0 ? L.length - 1 : n - 1].slice(1) as number[][]), B = n < 0 ? base : body(L[n].slice(1) as number[][]), t0 = n === 0 ? 0 : L[n < 0 ? L.length - 1 : n - 1][0], t1 = n < 0 ? 1 : L[n][0], u = (a - t0) / (t1 - t0); q = mix(A, B, n === 0 || n < 0 ? ss(u, 0, 1) : u); two = Math.max(two * (1 - bump(a)), ss(a, .06, .16) * (1 - ss(a, .84, .96))); }
  const [o, y, x] = q; settle(o, y); r.hold('R', o, x, y, V(-.8, -.6, -.45)); if (two > 0) r.ease('L', two, () => r.hold('L', o.clone().addScaledVector(y, .40), x, y, V(.9, -.5, -.35)));
}
/** 持槍的隊友；blade 為側身角度，cheek 為臉往槍托側貼的角度，pose 在軀幹就位後擺放手臂 */
export interface Hands { pitch: number; crouch: number; blade: number; cheek: number; /** 揮棒時髖部與重心的帶動 */ drive?: Drive; /** 低頭看槍的程度 0–1 */ nod?: number; /** 手臂的混合比例；省略時與身體相同 */ arm?: number; pose(r: Rig): void }
/** 電鋸與鋸木刀的關鍵姿勢（以胸口為原點、只跟著身體左右轉，彎腰時鋸片才不會插進地面）：時間、右手握點、鋸片方向、握把上端方向 */
const SAW = { // 電鋸：平時垂在身前，逼近時端平；壓鋸時把整台機器往下推進去
  low: [[-.19, -.47, .25], [.34, -.50, .80], [.18, .86, .46]], high: [[-.20, -.32, .34], [.14, .08, .98], [-.06, .99, -.08]],
  cut: [[.27, [-.15, .26, .24], [.10, .90, .42], [.02, .43, -.90]], [.35, [-.15, .29, .22], [.10, .93, .36], [.02, .37, -.93]], [.44, [-.12, -.10, .50], [.12, -.02, .99], [0, 1, .02]], [.58, [-.12, -.22, .52], [.12, -.14, .98], [0, .99, .14]], [.76, [-.12, -.30, .48], [.12, -.24, .96], [0, .97, .24]], [.90, [-.19, -.47, .25], [.34, -.50, .80], [.18, .86, .46]]],
  sweep: [[.27, [-.20, -.28, .38], [-.58, .14, .80], [-.36, .80, -.48]], [.34, [-.21, -.27, .37], [-.64, .16, .75], [-.36, .80, -.48]], [.45, [-.12, -.24, .46], [.20, .02, .98], [-.62, .78, .08]], [.55, [.0, -.27, .42], [.86, -.04, .50], [-.24, .84, .48]], [.70, [.0, -.32, .38], [.90, -.10, .40], [-.16, .86, .46]], [.90, [-.19, -.47, .25], [.34, -.50, .80], [.18, .86, .46]]],
}, BLADE = { // 鋸木刀：平時垂手拖在地上，逼近時高舉過肩；劈中後按住對方來回鋸
  high: [[-.36, .10, .06], [-.16, .82, -.55], [0, -.55, -.83]],
  cut: [[.27, [-.24, .30, .04], [.08, .66, -.74], [0, -.74, -.66]], [.35, [-.24, .33, .02], [.08, .58, -.80], [0, -.80, -.58]], [.44, [-.10, -.14, .52], [.06, -.10, .99], [0, .99, .10]], [.52, [-.10, -.24, .20], [.08, -.12, .99], [0, .99, .12]], [.60, [-.10, -.27, .52], [.06, -.14, .99], [0, .99, .14]], [.68, [-.10, -.31, .20], [.08, -.16, .98], [0, .98, .16]], [.76, [-.10, -.33, .50], [.06, -.18, .98], [0, .98, .18]], [.92, [-.32, -.40, .14], [-.10, -.55, .82], [0, .82, .55]]],
  sweep: [[.27, [-.42, .02, -.04], [-.84, .24, -.48], [.40, .30, -.86]], [.34, [-.43, .03, -.06], [-.80, .26, -.54], [.46, .30, -.83]], [.39, [-.34, -.10, .30], [-.86, .08, .50], [-.44, .34, -.83]], [.45, [-.08, -.16, .54], [.06, 0, 1], [-.93, .36, 0]], [.54, [.10, -.22, .40], [.88, -.10, .46], [-.40, .34, .85]], [.70, [.12, -.30, .32], [.90, -.24, .34], [-.24, .42, .87]], [.92, [-.32, -.40, .14], [-.10, -.55, .82], [0, .82, .55]]],
};
/** 電鋸雙手端著、機身隨引擎抖動；鋸木刀單手拖行、揮砍 */
function saw(r: Rig, m: Motion, sw: number, idle: number) {
  const motor = r.A.axe === 'chainsaw', T = motor ? SAW : BLADE, c = r.at('chest').clone(), f = V(0, 0, 1).applyQuaternion(r.g[boneId('chest')]), g = Q().setFromAxisAngle(Y, Math.atan2(f.x, f.z)), v = (a: readonly number[]) => V(a[0], a[1], a[2]), body = (q: readonly (readonly number[])[]): Haft => [v(q[0]).applyQuaternion(g).add(c), v(q[1]).applyQuaternion(g).normalize(), v(q[2]).applyQuaternion(g).normalize()];
  const mix = (a: Haft, b: Haft, k: number): Haft => [a[0].clone().lerp(b[0], k), a[1].clone().lerp(b[1], k), a[2].clone().lerp(b[2], k)], up = ss(m.speed, 1.9, 3.2), a = m.attack, sh = r.at('armR');
  let q: Haft; if (motor) { q = mix(body(SAW.low), body(SAW.high), up); q[0].y += sw * .012; q[1].x += sw * .06; } else { q = [V(sh.x - .12, sh.y - .71 + idle * .004, sh.z - .05 + sw * .08), V(-.24 + sw * .03, -.90, -.36 + sw * .10), V(.16, -.36, .92)]; settle(q[0], q[1], 1, .06); if (up > 0) q = mix(q, body(BLADE.high), up); }
  if (a >= 0) { const L = (m.style === 2 ? T.cut : T.sweep) as unknown as Beat[], n = L.findIndex(b => b[0] > a), A = n === 0 ? q : body(L[n < 0 ? L.length - 1 : n - 1].slice(1) as number[][]), B = n < 0 ? q : body(L[n].slice(1) as number[][]), t0 = n === 0 ? 0 : L[n < 0 ? L.length - 1 : n - 1][0], t1 = n < 0 ? 1 : L[n][0], u = (a - t0) / (t1 - t0); q = mix(A, B, n === 0 || n < 0 || !motor && t0 > .43 ? ss(u, 0, 1) : u); }
  const [o, x, y] = q; if (motor) { const k = .0022 + .0022 * up + (a > .1 && a < .85 ? .0035 : 0) + (m.style === 2 && a > .44 && a < .78 ? .005 : 0), t = m.time; o.add(V(Math.sin(t * 131) * k, Math.sin(t * 163 + 1) * k * 1.4, Math.sin(t * 117 + 2) * k)); y.x += Math.sin(t * 149) * k * 3; x.y += Math.sin(t * 109) * k * 2.2 + .012 * Math.sin(t * 2.1); } settle(o, x, 0, .06);
  x.normalize(); y.addScaledVector(x, -y.dot(x)).normalize(); r.hold('R', o, x, y, V(-.8, -.6, -.45));
  if (motor) { // 左手握前把手；機身甩到右側時手肘往前，手臂才不會穿過身體
    const z = x.clone().cross(y), h = o.clone().addScaledVector(x, .172).addScaledVector(y, .152).addScaledVector(z, -.022), k = ss(h.clone().sub(c).applyQuaternion(g.clone().invert()).x, -.12, -.34); r.ease('L', 1, () => r.hold('L', h, x.clone().addScaledVector(y, -.35), z, V(lerp(.9, .5, k), -.5, lerp(-.35, .9, k)).applyQuaternion(g)));
  }
  else if (a >= 0 && m.style === 2) { const k = ss(a, .20, .40) * (1 - ss(a, .76, .92)); if (k > 0) r.ease('L', k, () => { r.ik('armL', 'foreL', 'handL', V(.10, -.13, .60).applyQuaternion(g).add(c), V(.9, -.5, -.3)); r.claw('L', 1.1, .14); }); }
}
/** 趴著或倒下時右手拿武器：out 為斧柄或鋸片伸出去的方向，edge 為刃口方向。鋸子的鋸片順著手掌，斧柄則與手掌垂直 */
const wield = (r: Rig, o: THREE.Vector3, out: THREE.Vector3, edge: THREE.Vector3, pole: THREE.Vector3) => { if (r.A.axe === 'axe') r.hold('R', o, edge, out, pole); else { const d = out.clone().normalize(), up = edge.clone().negate(); r.hold('R', o, d, up.addScaledVector(d, -up.dot(d)), pole); } };
/** 右手還在才拿得到斧頭或鋸子 */
const armedAxe = (r: Rig, m: Motion) => !!r.A.axe && !((m.gone ?? 0) & 2);
export function animate(r: Rig, m: Motion, blend = 1, hands?: Hands) {
  if (!hands && r.A.body?.pose?.(r, m, blend)) return;
  const A = r.A, H = A.height, k = H / 1.75, G = m.gait, moving = Math.min(1, m.speed / .35), ph = m.phase * Math.PI * 2, idle = Math.sin(m.time * 1.7 + m.seed * 9), nz = Math.sin(m.time * 1.1 + m.seed * 5) * .5 + Math.sin(m.time * 2.3 + m.seed) * .5 + (m.style === 3 && m.attack > 0 ? Math.sin(m.time * 62) * 2.2 * m.attack : 0);
  const lame = m.seed % 1 > .5 ? 'L' : 'R', a = m.attack, atk = a >= 0; r.reset();
  if (m.dead >= 0) return die(r, m, blend);
  if (m.down) return die(r, { ...m, dead: Math.min(m.down * 1.7, .86), hitDir: 0 }, blend);
  if (G === 'crawl') return crawl(r, m, blend); if (G === 'prowl' || G === 'quad') return prowl(r, m, blend);
  const hu = hands ? .3 : (A.hunch ?? 1) + (A.axe ? ss(m.speed, 2, 3.4) * .9 : 0), lean = hu * { walk: .16, run: .5, waddle: .17, stomp: .22, crawl: 0 }[G], stoop = hu * { walk: .2, run: .1, waddle: .26, stomp: .30, crawl: 0 }[G], drop = { walk: .035, run: .11, waddle: .055, stomp: .06, crawl: 0 }[G] * k + (hands ? hands.crouch * .42 * k : 0);
  // style：0、1 為右手、左手；2 為雙手（感染者撲抓、巨漢與暴君重砸）
  const { wind, blow, thru, step, open } = strike(a, m.style), spew = atk && m.style === 5, both = m.style > 1 && !spew || G === 'walk' && m.style === 0, slam = G === 'stomp' && both, lead = m.style === 1 ? 'R' : 'L', push = { walk: .20, run: .34, waddle: .05, stomp: .26, crawl: 0 }[G] * k * (1 - moving), sway = { walk: .07, run: .05, waddle: .09, stomp: .06, crawl: 0 }[G];
  const bob = G === 'run' ? Math.abs(Math.sin(ph)) * .06 : Math.abs(Math.cos(ph)) * .022;
  r.hips.set(Math.sin(ph) * .035 * moving * (G === 'waddle' ? 1.8 : 1) * k, A.rest[0].y - drop + (bob - .02) * moving * k - (blow * (slam ? .15 : .07) + step * .03 - (slam ? wind * .03 : 0)) * k, A.rest[0].z + wind * -.07 * k + (blow * .08 * k + step * push * .62) * (G === 'waddle' ? .6 : 1));
  const slump = { walk: .17, run: .08, waddle: .13, stomp: .07, crawl: 0 }[G] * (m.seed % 1 > .5 ? 1 : -1) * (.6 + .4 * Math.abs(Math.sin(m.seed * 37)));
  const hx = m.hit * Math.cos(m.hitDir) * -.35, hy = m.hit * Math.sin(m.hitDir) * .5;
  const bat = hands?.drive; if (bat) r.hips.z += bat.shift * k * (1 - moving * .5); r.rot('hips', lean * .35 + blow * .12 + (bat?.lean ?? 0) * .3, Math.sin(ph) * .14 * moving - (bat?.hip ?? 0), (hands ? 0 : -slump * .5) + Math.sin(ph) * sway * .5 * moving);
  const twist = hands ? -hands.blade : G === 'waddle' || both || spew ? 0 : (m.style ? 1 : -1) * (wind * .62 - blow * .45 - thru * .40), back = G === 'waddle' ? wind * -.45 + blow * .5 : slam ? wind * -.34 + blow * .40 + thru * .16 : G === 'walk' && both ? wind * -.24 + blow * .34 : spew ? wind * -.42 + blow * .52 : wind * -.12 + blow * .20 + thru * .10;
  r.rot('spine1', lean * .7 + back * .5 + hx * .4, -Math.sin(ph) * .06 * moving + twist * .4 + hy * .4, nz * .03 - Math.sin(ph) * sway * moving);
  r.rot('spine2', lean + stoop * .5 + back * .8 + hx * .8, -Math.sin(ph) * .12 * moving + twist * .75 + hy * .8, nz * .05 - Math.sin(ph) * sway * moving);
  r.rot('chest', lean + stoop + back + hx + idle * .012, -Math.sin(ph) * .17 * moving + twist + hy, nz * .05 + (hands ? 0 : slump) - Math.sin(ph) * sway * .6 * moving);
  if (hands) { r.rot('chest', lean + hands.pitch * .5 + (bat?.lean ?? 0), -hands.blade); r.bend('clavL', 0, -hands.blade * .5); } const tilt = hands ? hands.cheek : -slump * 1.4 + (m.seed - .5) * (G === 'stomp' ? .1 : .5), jut = hands ? 0 : hu * { walk: .24, run: .30, waddle: .16, stomp: .26, crawl: 0 }[G]; const nod = hands?.nod ?? 0; r.rot('neck', (hands ? hands.pitch * .5 + nod * .16 : 0) + lean * .7 + stoop * .8 + jut + back * .3 + hx * 1.2, m.look * .5 + hy, tilt * .5 + nz * .05); r.rot('head', (hands ? hands.pitch * (1 - nod * .6) + nod * .38 : 0) + lean * .1 + stoop * .25 - .06 + back * (G === 'waddle' ? .2 : -.35) - (G === 'waddle' ? blow * .12 : wind * .16) + (G === 'walk' && both ? thru * .22 : 0) + hx * 1.5, m.look + nz * .06 + hy, tilt + nz * .08);
  r.bend('jaw', hands ? 0 : lerp((A.bite ?? 0) + (G === 'walk' ? .06 : .04) + idle * .03, A.gape ?? .28, G === 'waddle' || spew ? Math.max(blow, thru) : open));
  // 腿：支撐期腳掌固定於地面，擺動期離地前移
  const S = STRIDE[G] * H * DUTY[G], D = DUTY[G];
  for (const [s, off] of [['L', 0], ['R', .5]] as const) {
    const f = A.rest[boneId(`foot${s}`)], u = (m.phase + off) % 1, bad = G === 'walk' && !hands && s === lame ? .35 : 1, st = u < D, w = st ? u / D : (u - D) / (1 - D);
    const z = st ? lerp(.5, -.5, w) : lerp(-.5, .5, ss(w, 0, 1)), lift = st ? 0 : bump(w) * { walk: .075, run: .24, waddle: .06, stomp: .15, crawl: 0 }[G] * bad * k;
    const base = V((G === 'waddle' ? Math.sign(f.x) * Math.min(Math.abs(f.x), .125 * k) : f.x * .72) + (s === 'L' ? 1 : -1) * (1 - moving) * .02, f.y + lift * moving, f.z + (G === 'run' ? .02 : 0) + z * S * moving + (1 - moving) * (s === 'L' ? bat ? .15 : .07 : bat ? -.15 : -.05) * k);
    if (atk && slam) { // 重砸：左右腳輪流踏出、收回，隨時有一腳踩在地上
      const o = s === 'L' ? 0 : .11, w = ss(a, .20 + o, .31 + o) * (1 - ss(a, .70 + o, .83 + o)) * (m.style < 3 ? 1 : step); base.z += .55 * w * push; base.x += (s === 'L' ? 1 : -1) * w * .07 * k; if (m.style < 3) base.y += (bump((a - .20 - o) / .11) + bump((a - .70 - o) / .13)) * .06 * k * (1 - moving);
    } else if (atk && G !== 'waddle') { const go = s === lead ? 1 : -.12; base.z += go * step * push; if (go > 0) base.y += (bump((a - .20) / .22) + bump((a - .70) / .26)) * .09 * k * (1 - moving); }
    const roll = (st ? ss(w, .62, 1) * .65 : (1 - w) * .6 - bump(w) * .25 * bad) * moving; base.y += ss(roll, 0, .7) * .075 * k; base.z += roll * .03 * k;
    r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, base, V((s === 'L' ? 1 : -1) * (G === 'waddle' ? .35 : .12) * (bad < 1 ? 2 : 1), 0, 1)); r.rot(`foot${s}`, roll, (s === 'L' ? 1 : -1) * (bad < 1 ? .5 : G === 'waddle' ? -.1 : .12)); r.rot(`toe${s}`, roll * (st ? .25 : .8), (s === 'L' ? 1 : -1) * .1);
  }
  // 手臂
  const axe = armedAxe(r, m); if (hands) hands.pose(r); else for (const s of ['L', 'R'] as const) { if (axe && s === 'R') { (A.axe === 'axe' ? haul : saw)(r, m, Math.sin(ph) * moving, idle); break; }
    const q = s === 'L' ? 1 : -1, sh = r.at(`arm${s}`).clone(), len = A.rest[boneId(`hand${s}`)].distanceTo(A.rest[boneId(`arm${s}`)]), sw = Math.sin(ph + (s === 'L' ? Math.PI : 0)) * moving, one = !spew && !m.style === (s === 'R'), t = V(); let reach = 1;
    if (G === 'run') t.set(q * (.16 + .1 * Math.abs(sw)), -.42 + sw * .22, .28 + sw * .5); else if (G === 'waddle') t.set(q * .5, -.72, .16 + sw * .16); else if (G === 'stomp') t.set(q * .42, -.74, .2 + sw * .3);
    else { reach = s === lame ? .10 + .12 * Math.sin(m.seed * 40) : .62 + .3 * Math.sin(m.seed * 40 + 1); t.set(q * (.16 - .08 * reach) + nz * .05, lerp(-.93, -.20, reach) + sw * .05 + idle * .02, lerp(.10, .78, reach) + sw * .14); }
    if (axe) t.set(.13 + .03 * Math.abs(sw), -.97, .05 + sw * .26); else if (atk && G !== 'waddle') { // 蓄力 → 擊中 → 帶過
      const grab = G === 'walk' && both, w = grab ? V(q * .44, .20, .50) : slam ? V(q * .26, .86, -.06) : V(q * .66, .42, -.38), b = grab ? V(q * .10, -.02, .95) : slam ? V(q * .08, -.05, .92) : V(-q * .10, -.12, .92), f = grab ? V(q * .10, -.24, .56) : slam ? V(q * .12, -.70, .60) : V(-q * .52, -.52, .52);
      if (both || one) { t.lerp(w, wind); t.lerp(b, blow); t.lerp(f, thru); } else t.lerp(V(q * .50, -.62, -.34), Math.max(blow * .8, wind * .2)); }
    if (atk && G === 'waddle') { t.lerp(V(q * .62, -.35, -.35), wind); t.lerp(V(q * .5, -.45, .45), blow); }
    t.multiplyScalar(len).applyAxisAngle(Y, G === 'walk' ? 0 : twist * .5).add(sh); r.ik(`arm${s}`, `fore${s}`, `hand${s}`, t, V(q * (G === 'walk' ? .35 : .8), G === 'walk' ? -1 : -.6, G === 'run' ? -.6 : -.45)); r.bend(`hand${s}`, G === 'walk' ? lerp(.15, .75, reach) + nz * .1 - blow * .6 + thru * .5 : .25 + nz * .1 - wind * .3 + thru * .35); if (axe || G === 'walk' && reach < .4 && !atk) r.curl(s, .42 + .1 * nz); else r.claw(s, (A.grip ?? .85) + .12 * nz + blow * (1.1 - (A.grip ?? .85)), .12 + wind * .1);
  }
  r.apply(blend, hands?.arm);
}
function crawl(r: Rig, m: Motion, blend: number) {
  const A = r.A, H = A.height, ph = m.phase * Math.PI * 2, mv = Math.min(1, m.speed / .2), { wind, blow, thru, open } = strike(m.attack, m.style), nz = Math.sin(m.time * 1.9 + m.seed * 7), /** 粗壯的身體趴著時抬高、上身撐得更起 */ big = Math.max(0, H / 1.75 * (A.thick ?? 1) - 1.13);
  r.hips.set(Math.sin(ph) * .05 * mv, .15 + big * .30, -.42 - wind * .07 + blow * .24); r.rot('hips', 1.5, Math.sin(ph) * .16 * mv); r.rot('spine1', 1.42 - wind * .2, Math.sin(ph) * .08 * mv); r.rot('spine2', 1.22 - big * .35 - wind * .3 + m.hit * .2, 0, 0); r.rot('chest', 1.0 - big * .55 - wind * .45 - blow * .18 + thru * .30 + m.hit * .3, -Math.sin(ph) * .22 * mv);
  r.rot('neck', .35 - big * .8 - wind * .2, m.look * .5); r.rot('head', -.12 - wind * .22 + thru * .28 + nz * .05 - m.hit * .4, m.look, nz * .1 + .15); r.bend('jaw', lerp((A.bite ?? 0) + .05 + nz * .04, A.gape ?? .28, open));
  for (const s of ['L', 'R'] as const) { const q = s === 'L' ? 1 : -1; r.rot(`thigh${s}`, 1.42 + Math.sin(ph + q) * .06, 0, q * .12); r.rot(`shin${s}`, 1.5);
    const u = (m.phase + (s === 'L' ? 0 : .5)) % 1, st = u < .6, w = st ? u / .6 : (u - .6) / .4, S = STRIDE.crawl * A.height * .6, sh = r.at(`arm${s}`).clone(); const t = V(q * .24, .045 + (st ? 0 : bump(w) * .16 * mv), sh.z + .34 + (st ? lerp(.5, -.5, w) : lerp(-.5, .5, ss(w, 0, 1))) * S * mv);
    if (m.style === 3 ? m.attack >= 0 && s === 'L' : !m.style === (s === 'R')) { t.lerp(V(q * .34, .74, sh.z + .22), wind); t.lerp(V(-q * .02, .34, sh.z + .62), blow); t.lerp(V(-q * .10, .07, sh.z + .42), thru); } if (s === 'R' && armedAxe(r, m)) { const on = +!m.style, w = wind * on, h = Math.max(blow, thru) * on, y = V(-.45, .06, .85).lerp(V(-.15, .95, -.25), w).lerp(V(.05, -.1, 1), h); t.y = Math.max(t.y, r.A.axe === 'chainsaw' ? .14 : .07); settle(t, y, (1 - w) * (1 - h), .07); wield(r, t, y, V(.8, -.2, .5).lerp(V(0, -1, 0), Math.max(w, h)), V(-1, .55, -.2)); continue; }
    r.ik(`arm${s}`, `fore${s}`, `hand${s}`, t, V(q, .55, -.2)); r.rot(`hand${s}`, st ? -.35 : .3, 0, q * .5); r.curl(s, st ? .55 : .2); }
  r.apply(blend);
}
/** 四肢著地奔行，前後腳交替撐地；凌空時四肢張開 */
function prowl(r: Rig, m: Motion, blend: number) {
  const A = r.A, H = A.height, k = H / 1.75, ph = m.phase * Math.PI * 2, mv = Math.min(1, m.speed / .6), fast = ss(m.speed, 1.2, 4), air = m.air ?? 0, hang = m.hang ?? 0, { wind, blow, thru, open } = strike(m.attack, m.style), nz = Math.sin(m.time * 1.5 + m.seed * 7) * .6 + Math.sin(m.time * 3.7 + m.seed) * .4, spring = m.style === 4 ? wind * (1 - air) : 0, slash = m.style === 4 ? 0 : wind, flex = Math.sin(ph) * fast * mv, low = 1 - spring;
  const len = A.rest[boneId('thighL')].distanceTo(A.rest[boneId('shinL')]) + A.rest[boneId('shinL')].distanceTo(A.rest[boneId('footL')]);
  r.hips.set(Math.sin(ph) * .03 * mv, lerp(len * (.70 - spring * .24) + Math.abs(Math.cos(ph)) * .06 * mv * k + nz * .006, len * .8, air), (-.34 - spring * .16 + blow * .16) * k);
  r.rot('hips', lerp(1.02 + flex * .22 + spring * .10, 1.32, air), 0, Math.sin(ph) * .05 * mv); r.rot('spine1', lerp(1.12 + flex * .10 + spring * .1, 1.30, air)); r.rot('spine2', lerp(1.26 - flex * .10 + spring * .12 - slash * .25 + m.hit * .2, 1.22, air), 0, nz * .03); r.rot('chest', lerp(1.30 - flex * .18 + spring * .12 - slash * .40 - blow * .1 + thru * .2 + m.hit * .3, 1.10, air), (m.style === 1 ? 1 : -1) * (slash * .4 - blow * .3), nz * .04);
  const up = spring * .25 + slash * .2; r.rot('neck', .62 - up - air * .2 - hang * .75 + nz * .04, m.look * .5); r.rot('head', .02 - up - air * .25 - hang * .95 + thru * .25 - m.hit * .4, m.look + nz * .08, nz * .16 + (m.seed - .5) * .3); r.bend('jaw', lerp((A.bite ?? 0) + .05 + nz * .04, A.gape ?? .28, Math.max(open, air)));
  const S = STRIDE.prowl * H * .5, stride = (off: number) => { const u = (m.phase + off) % 1, st = u < .5, w = st ? u / .5 : (u - .5) / .5; return { z: (st ? lerp(.5, -.5, w) : lerp(-.5, .5, ss(w, 0, 1))) * S * mv, y: st ? 0 : bump(w) * (.10 + .16 * fast) * k * mv, st, w }; };
  for (const s of ['L', 'R'] as const) { const q = s === 'L' ? 1 : -1, f = A.rest[boneId(`foot${s}`)], g = stride(s === 'L' ? 0 : lerp(.5, .16, fast)), hip = r.at(`thigh${s}`).clone(), t = V(q * (.17 + spring * .05) * k, f.y + g.y + .04 * k, r.hips.z + (.13 + (1 - mv) * q * .05) * k + g.z), roll = (g.st ? ss(g.w, .5, 1) * .8 : (1 - g.w) * .7) * mv + .22;
    t.lerp(V(hip.x + q * .10 * k, hip.y - len * .42, hip.z - len * (s === 'L' ? .80 : .66)), air); r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, t, V(q * .55, .1, 1)); r.rot(`foot${s}`, lerp(roll, 1.5, air), q * .25); r.rot(`toe${s}`, lerp(roll * .4, 1.6, air), q * .2);
    const h = stride((s === 'L' ? .5 : lerp(0, .68, fast)) % 1), sh = r.at(`arm${s}`).clone(), L = A.rest[boneId(`hand${s}`)].distanceTo(A.rest[boneId(`arm${s}`)]), a = V(q * (.27 + spring * .06) * k, .07 * k + h.y, sh.z + (.17 + spring * .10 - (1 - mv) * q * .06) * k + h.z);
    if (m.style < 2 && m.attack >= 0 && !m.style === (s === 'R')) { a.lerp(V(q * .42 * k, sh.y + .42 * k, sh.z + .18 * k), slash); a.lerp(V(-q * .05, sh.y - .02, sh.z + L * .95), blow); a.lerp(V(-q * .25 * k, .18 * k, sh.z + L * .5), thru); }
    a.lerp(V(sh.x + q * .22 * k, sh.y + .10 * k, sh.z + L * .92), air); r.ik(`arm${s}`, `fore${s}`, `hand${s}`, a, V(q * 1, .75 * low + .2, -.35)); const lift = Math.max(air, m.style < 2 && !m.style === (s === 'R') ? slash : 0); r.rot(`hand${s}`, 0, q * -1.15, -q * lerp(h.st ? .05 : .7 * mv, -.7, lift)); r.claw(s, lerp(.16, .6, lift), .2); }
  r.apply(blend);
}
/** 倒地：膝蓋先軟，再向後或向前倒；四肢攤開。 */
function die(r: Rig, m: Motion, blend: number) {
  const A = r.A, back = Math.cos(m.hitDir) >= 0, heavy = m.gait === 'stomp' ? 1.7 : m.gait === 'crawl' ? .6 : 1, t = m.dead / heavy, buckle = ss(t, 0, .35), f = Math.min(1, Math.max(0, (t - .12) / .62)), fall = f * f, set = ss(t, .74, .95), jolt = t > .74 ? Math.exp(-(t - .74) * 9) * Math.sin((t - .74) * 26) * .05 : 0, d = back ? -1 : 1, sd = m.seed;
  const pit = d * fall * 1.52, thick = A.height * (m.gait === 'waddle' ? .085 : .075), hy = lerp(A.rest[0].y * (1 - buckle * .28), thick + .03, fall) + Math.abs(jolt);
  if (m.gait === 'crawl') { r.hips.set(0, .13 + Math.max(0, A.height / 1.75 * (A.thick ?? 1) - 1.13) * .26, -.42); r.rot('hips', 1.5); r.rot('spine1', 1.5); r.rot('spine2', lerp(1.22, 1.52, fall)); r.rot('chest', lerp(1, 1.5, fall)); r.rot('neck', lerp(.35, 1.4, fall)); r.rot('head', lerp(-.1, 1.35, fall), 0, .7 * fall); r.bend('jaw', .3); for (const s of ['L', 'R'] as const) { const q = s === 'L' ? 1 : -1; r.rot(`thigh${s}`, 1.5, 0, q * .15); r.rot(`shin${s}`, 1.5); const sh = r.at(`arm${s}`).clone(); r.ik(`arm${s}`, `fore${s}`, `hand${s}`, V(q * .4, .05, sh.z + (q * (sd - .5) > 0 ? .4 : -.2)), V(q, .2, 0)); } return r.apply(blend); }
  r.hips.set((sd - .5) * .2 * fall, hy, d * fall * A.height * .28 + (back ? -.05 : .05) * buckle); const roll = (sd - .5) * .5 * set;
  r.rot('hips', pit + (back ? .1 : .25) * buckle * (1 - fall), (sd - .5) * .4 * fall, roll); r.rot('spine1', pit + (1 - fall) * buckle * .2, (sd - .5) * .4 * fall, roll * .8); r.rot('spine2', pit + (1 - fall) * buckle * .4 + jolt, (sd - .5) * .5 * fall, roll * .6); r.rot('chest', pit * 1.02 + (1 - fall) * buckle * .5, (sd - .5) * .6 * fall, roll * .5);
  r.rot('neck', pit * (back ? .93 : 1) + (1 - fall) * .4, (sd - .5) * fall); r.rot('head', pit * (back ? .95 : 1.0) + (1 - fall) * .5 * (back ? 1 : .4), (sd - .5) * 2.0 * fall, (sd - .5) * fall); r.bend('jaw', .3);
  for (const s of ['L', 'R'] as const) { const q = s === 'L' ? 1 : -1, kn = (s === 'L' ? sd : 1 - sd), hip = r.at(`thigh${s}`).clone(), rest = A.rest[boneId(`foot${s}`)], leg = A.rest[boneId(`thigh${s}`)].y - rest.y;
    const st = V(rest.x, rest.y, rest.z), dn = V(hip.x + q * (.12 + kn * .2), thick * .8, hip.z - d * leg * lerp(.93, .68, kn)); st.lerp(dn, fall); r.ik(`thigh${s}`, `shin${s}`, `foot${s}`, st, V(q * .5, back ? 1 : -.1, back ? .4 : 1 - fall)); r.rot(`foot${s}`, back ? -.9 * fall : 1.2 * fall, q * .5 * fall);
    const sh = r.at(`arm${s}`).clone(), L = A.rest[boneId(`hand${s}`)].distanceTo(A.rest[boneId(`arm${s}`)]), h0 = V(sh.x + q * L * .3, sh.y - L * .8, sh.z + L * .3), h1 = V(sh.x + q * L * lerp(.55, .9, kn), .05 * A.height / 1.75, sh.z + d * L * lerp(-.55, .5, kn)); h0.y += bump(t / .7) * L * .5; h0.lerp(h1, fall); h0.y = Math.max(h0.y, .05); r.ik(`arm${s}`, `fore${s}`, `hand${s}`, h0, V(q, .3, -d * .3)); if (m.gait === 'stomp') r.rot(`hand${s}`, pit * .98, 0, q * .3 * fall); r.curl(s, .5);
    if (s === 'R' && armedAxe(r, m)) { const y = V(-.42, -.80, -.42).lerp(V(-.75, 0, d * -.65), fall); h0.y = Math.max(h0.y, .07); settle(h0, y, 1, lerp(.13, .06, fall)); wield(r, h0, y, V(.62, -.55, .30).lerp(V(d * .65, 0, -.75), fall), V(-1, .3, -d * .3)); } }
  r.apply(blend);
}
void X; void Z;
