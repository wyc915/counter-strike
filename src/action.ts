import type { Reload } from './core/weapon';
import type { WeaponSpec } from './data/weapons';
import { SWING } from './core/melee';
import { act, boltCycle, curve, hand, reach, track, type Act, type HandAt, type V6 } from './viewmodel';
import { swing } from './batting';
import type { Gun, Pose } from './weapons/kit';

/** 槍此刻的狀態。自己由 Weapon 取得，隊友由連線資料推得，之後的零件與手部動作完全相同。 */
export interface GunState { S: WeaponSpec; r: Reload | null; /** 距離上一發的秒數 */ boltT: number; mag: number; reserve: number; /** 彈匣加膛內 */ rounds: number; held: boolean }
export interface Action { A: Act | null; /** 射擊後的拉栓 */ C: ReturnType<typeof boltCycle> | null; /** 換彈進度 0–1 */ rt: number; /** 槍身位移（m）與轉動，第一人稱鏡頭座標 */ gun: V6; /** 彈匣往腰間帶走的程度 */ carry: number; /** 逐發裝填時槍身傾斜的程度 */ load: number; L: HandAt; R: HandAt }
const NONE: V6 = [0, 0, 0, 0, 0, 0], R0: HandAt = { a: 'R', b: 'R', k: 0, arc: 0 }, smooth = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const go = (a: string, b = a, x = 0): HandAt => { const k = reach(x); return { a, b, k, arc: Math.sin(Math.PI * k) }; };
/** 射擊後正在拉栓 */
export const cycling = (s: GunState) => !!s.S.boltAction && !s.r && s.rounds > 0 && s.boltT < s.S.boltAction;
/** 栓動槍逐發裝填的進度：o 開栓、u 單發（-1 為尚未開始）、c 關栓（-1 為尚未開始） */
export function single(S: WeaponSpec, r: Reload) { const q = S.shellReload!, i = (r.t - q.start) / q.each, end = q.start + r.n * q.each; return { o: r.t / q.start, u: i < 0 ? -1 : i % 1, c: r.t >= end ? (r.t - end) / q.end : -1, last: i > r.n - 1 }; }
/** 泵動護木推拉的時間 */
export const pumpTime = ({ r, boltT }: GunState) => r?.empty && r.t > r.dur - .5 ? r.t - (r.dur - .5) : boltT > .2 ? boltT - .2 : 0;

/** 依狀態擺好零件姿態，並算出槍身位移與雙手位置 */
export function pose(s: GunState, p: Pose): Action {
  if (s.S.melee) return { A: null, C: null, rt: 0, gun: swing(s.boltT / SWING), carry: 0, load: 0, L: go('support'), R: R0 };
  const { S, r, boltT } = s, rt = r ? r.t / r.dur : 0, A = r && (!S.shellReload || r.clip) ? act(S, r.empty) : null, C = cycling(s) ? boltCycle(boltT / S.boltAction!, S.id === 'awm') : null, load = r && S.shellReload && !r.clip ? reach(r.t / .34) * (1 - reach((r.t - r.dur + .34) / .3)) : 0;
  const gun: V6 = A ? curve(A.gun, rt) : C ? C.gun : load && S.boltAction ? [-.026 * load, .042 * load, -.07 * load, .15 * load, .12 * load, .17 * load] : load ? [-.035 * load, .075 * load, -.07 * load, .20 * load, .20 * load, -.46 * load] : NONE;
  const cyc = boltT / .062; p.bolt = s.rounds === 0 && S.holdOpen && cyc > .45 ? .94 : cyc < 1 ? Math.sin(Math.PI * Math.min(cyc, 1)) : 0; // 換彈後手動上膛的槍，由下面處理
  p.trigger = s.held && !r ? 1 : 0; p.charge = p.mag = 0; p.magVisible = true; p.rounds = S.clearMag ? s.mag : Math.min(s.mag, 2); p.turn = 0; let carry = 0;
  { const D = p.mode === 1 ? .15 : 57 / S.rpm, u = (boltT - .01) / (D - .01); p.push = S.clearMag && !r && s.rounds > 0 && u < 1 ? 1 - reach(u) : 0; } // 彈簧把子彈往前推一格；連發時要趕在下一發之前到位
 
  if (A) {
    if (A.bolt) p.bolt = track(A.bolt, rt); if (A.charge) p.charge = track(A.charge, rt); p.mag = track(A.mag, rt); carry = track(A.carry, rt); p.magVisible = rt < A.hide[0] || rt > A.hide[1]; if (A.turn) p.turn = track(A.turn, rt); if (A.feed) p.feed = track(A.feed, rt); if (rt > A.fresh) p.rounds = S.clearMag || S.clipReload ? Math.min(S.magSize, s.mag + s.reserve) : 2;
    if (S.clipReload) { p.lid = 1; if (rt > A.drop!) p.magVisible = false; }
  }
  if (S.openBolt) { // 開膛待擊
    const ready = s.mag > 0 ? 1 : 0;
    p.bolt = cyc < 1 ? 1 - Math.sin(Math.PI * cyc) * (ready || cyc < .5 ? 1 : 0) : ready; if (!ready && cyc >= .5) p.bolt = 0; p.charge = 0;
    if (A) { p.lid = track(A.lid!, rt); p.rounds = r!.empty && rt < A.fresh ? 0 : rt < A.fresh ? s.mag : 200; if (r!.empty) { p.charge = track(A.charge!, rt); p.bolt = track(A.bolt!, rt); } else p.bolt = 1; } else { p.lid = 0; p.rounds = s.mag; } p.feed = r ? 1 : Math.min(1, boltT / .058);
  }
  if (S.wheel) { // 左輪：扣一次扳機彈巢轉一格，擊錘同時起落；打過的彈殼留在膛內，換彈時才一起退掉
    const shots = S.magSize - s.mag; p.spin = r ? shots : shots && shots - 1 + reach(boltT / .11); p.bolt = r ? 0 : Math.sin(Math.PI * Math.min(1, boltT / .10)); p.lid = A ? track(A.lid!, rt) : 0; p.eject = A ? track(A.push!, rt) : 0;
    p.cases = !A || rt < A.eject! || rt > A.fresh; if (A && rt > A.fresh) p.spin = 0;
  }
  if (S.boltAction) {
    if (!A) { p.bolt = C?.bolt ?? 0; p.turn = C?.turn ?? 0; p.lid = 0; p.feed = 1; }
    if (r && !A) { const T = single(S, r), k = (x: number, a: number, b: number) => reach((x - a) / (b - a)), o = T.c >= 0 ? T.c : -1;
      p.turn = o >= 0 ? 1 - k(o, .50, .66) : k(T.o, .26, .40); p.bolt = o >= 0 ? 1 - k(o, .26, .50) : k(T.o, .38, .56); p.lid = 1; p.rounds = 1; p.magVisible = T.u > .10 && T.u < .76 && o < 0; p.mag = T.u < .46 ? 1 - reach((T.u - .06) / .40) : 0; p.feed = k(T.u, .50, .70); }
  }
  if (S.pump) {
    const t = pumpTime(s); p.bolt = smooth(t, 0, .15) * (1 - smooth(t, .2, .38)); p.charge = 0;
    const q = S.shellReload!, i = r ? (r.t - q.start) / q.each : -1, f = i % 1; p.magVisible = i > 0 && i < (r?.n ?? 0) && f > .02; p.mag = p.magVisible ? f < .5 ? Math.max(.12, .55 * reach((f - .1) / .38)) : .55 + .45 * reach((f - .5) / .24) : 0;
  }
  const [L, R] = hands(s, A, C, rt); return { A, C, rt, gun, carry, load, L, R };
}
/** 左右手此刻的位置 */
function hands({ S, r }: GunState, A: Act | null, C: Action['C'], rt: number): [HandAt, HandAt] {
  if (A) return [hand(A.L, rt), hand(A.R, rt)];
  if (!r) return [go('support'), C ? C.R : R0];
  if (S.boltAction) { const T = single(S, r); // 逐發壓入：右手開栓、取彈、拇指壓下，最後關栓
    return [go('support'), T.u < 0 ? T.o < .55 ? go('R', 'rack', T.o / .26) : go('rack', 'pouchR', (T.o - .62) / .38) : T.c >= 0 ? T.c < .62 ? go('round', 'rack', T.c / .24) : go('rack', 'R', (T.c - .70) / .30) : T.u < .46 ? { ...go('pouchR', 'round', T.u / .46), full: true } : T.u < .74 || T.last ? go('round', 'round', 0) : go('round', 'pouchR', (T.u - .74) / .26)]; }
  const q = S.shellReload!, i = (r.t - q.start) / q.each, end = q.start + r.n * q.each; if (i < 0) return [go('support', 'dip', r.t / q.start), R0]; if (r.t >= end) return [go('push', 'support', (r.t - end) / .26), R0]; const f = i % 1;
  return [f < .48 ? { ...go('dip', 'load', f / .48), full: true } : f < .72 ? go('load', 'push', (f - .48) / .24) : i > r.n - 1 ? go('push') : go('push', 'dip', (f - .72) / .28), R0];
}
/** 更新零件，再把彈匣往腰間帶走 */
export function apply(g: Pick<Gun, 'parts' | 'update'>, carry: number) { const o = g.parts.magazine; if (o) o.rotation.z = 0; g.update(); if (o && carry > 0) { o.position.x -= carry * 130; o.position.y -= carry * 170; o.position.z -= carry * 70; o.rotation.z += carry * .5; } }
/** 霰彈跟著手掌的比例 */
export const shellInHand = (S: WeaponSpec, r: Reload) => { const f = (r.t - S.shellReload!.start) / S.shellReload!.each % 1; return 1 - reach((f - .36) / .12); };
