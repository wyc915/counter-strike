import type { WeaponSpec } from './data/weapons';

/**
 * 第一人稱動作編排。每把槍的換彈寫成一段「分鏡」：槍身姿勢、左右手去哪裡、零件何時移動、哪一刻發出聲音與衝擊，
 * 全部共用同一條時間軸（0–1），所以畫面、聲音與手感一定同步。衝擊交給彈簧處理，動作才有重量與餘震。
 */
export type V6 = [number, number, number, number, number, number]; // x, y, z（m）、俯仰、偏航、側傾（弧度）
export interface HandAt { a: string; b: string; k: number; /** 途中離開槍身的程度 0–1 */ arc: number; /** 手裡拿著東西，途中不張開手指 */ full?: boolean }
export type Sound = 'release' | 'drag' | 'drop' | 'index' | 'seat' | 'slap' | 'bolt' | 'rackBack' | 'rackGo' | 'cloth' | 'lidOpen' | 'lidShut' | 'belt';
interface Hit { t: number; s: Sound; v?: V6 }
type Keys = [number, number][];
export interface Act {
  gun: [number, V6][]; L: [number, string][]; R: [number, string][]; hits: Hit[];
  /** 彈匣離槍程度、往腰間帶走的程度、可見區間外為隱藏 */
  mag: Keys; carry: Keys; hide: [number, number]; /** 空彈匣自由落下的時刻 */ drop?: number; /** 顯示新彈匣的時刻 */ fresh: number;
  bolt?: Keys; charge?: Keys; lid?: Keys; /** 栓動拉柄抬起 */ turn?: Keys; /** 橋夾壓彈 */ feed?: Keys; /** 手動退殼的時刻 */ eject?: number; /** 左輪推退殼桿 */ push?: Keys;
}

const Z6: V6 = [0, 0, 0, 0, 0, 0];
const add = (a: V6, b: V6): V6 => a.map((v, i) => v + b[i]) as V6;
/** 最小急動度曲線：人手伸取物品的速度分布 */
export const reach = (x: number) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * t * (t * (t * 6 - 15) + 10); };
/** 分段內插；相鄰兩點時間很近時就是瞬間動作 */
export function track(K: Keys, t: number) { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, u] = K[i - 1], [b, v] = K[i]; return u + (v - u) * reach((t - a) / (b - a)); } return K[K.length - 1][1]; }
/** 槍身姿勢以單調的 Hermite 曲線通過各關鍵影格：速度連續、不會停頓 */
export function curve(K: [number, V6][], t: number): V6 {
  const n = K.length; if (t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1]; let i = 1; while (t > K[i][0]) i++;
  const at = (j: number) => K[Math.max(0, Math.min(n - 1, j))], [t0, a] = at(i - 1), [t1, b] = at(i), [tp, p] = at(i - 2), [tn, q] = at(i + 1), h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  return a.map((v, c) => { const d = (b[c] - v) / h, dp = i > 1 ? (v - p[c]) / (t0 - tp) : 0, dn = i < n - 1 ? (q[c] - b[c]) / (tn - t1) : 0, m = (x: number, y: number) => x * y <= 0 ? 0 : 2 * x * y / (x + y); return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * m(dp, d) + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * m(d, dn); }) as V6;
}
export function hand(K: [number, string][], t: number): HandAt { let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)]; if (a[1] === b[1]) return { a: a[1], b: a[1], k: 0, arc: 0 }; const u = (t - a[0]) / (b[0] - a[0]), k = reach(u); return { a: a[1], b: b[1], k, arc: Math.sin(Math.PI * k) }; }

/** 動作時產生的衝擊（m/s、rad/s） */
const HIT: Record<Sound, V6> = {
  release: [0, .05, 0, .3, 0, .6], drag: [.05, -.22, 0, -1.1, .2, .9], drop: [.02, .30, 0, 1.4, 0, -1.6], index: [0, .10, .02, .5, 0, .2], seat: [-.02, .50, 0, 2.3, -.3, -.9], slap: [.22, .04, .05, .3, -1.5, 1.2],
  bolt: [0, -.05, -.42, -2.0, 0, .5], rackBack: [0, .04, .34, 1.1, -.4, 0], rackGo: [0, -.04, -.36, -1.6, .2, .3], cloth: Z6, lidOpen: [0, .10, .02, .8, 0, .4], lidShut: [0, -.42, 0, -1.9, 0, .2], belt: [.05, -.08, 0, -.3, 0, .3],
};
export const impulse = (h: Hit): V6 => h.v ?? HIT[h.s];

const cache = new Map<string, Act>();
export function act(S: WeaponSpec, empty: boolean): Act { const id = S.id + (empty ? '+' : ''); let a = cache.get(id); if (!a) cache.set(id, a = write(S, empty)); return a; }

function write(S: WeaponSpec, empty: boolean): Act {
  if (S.openBolt) return belt(empty);
  if (S.clipReload) return clip();
  if (S.wheel) return wheel();
  if (S.id === 'p90') return top(empty);
  if (!S.stocked) return pistol(S, empty);
  const heavy = S.weight > 9, bull = ['aug', 'groza', 'f2000'].includes(S.id), w = heavy ? .6 : 1, m = (v: V6): V6 => v.map((x, i) => i > 2 ? x * w : x) as V6;
  // 基準姿勢：槍口上抬、槍身左傾，彈匣井朝向左手
  const up = m(heavy ? [-.05, .115, -.10, .22, .30, -.62] : bull ? [-.070, .160, -.184, .20, .34, -.62] : S.id === 'vector' ? [-.07, .145, -.16, .20, .28, -.50] : S.boltAction ? [-.07, .125, -.13, .20, .28, -.62] : [-.055, .085, -.10, .22, .26, -.50]), p = (...v: V6) => add(up, m(v));
  if (S.id === 'm4a1' && empty) return { // 空彈匣甩落、左手同時取新彈匣，拍下釋放鈕
    gun: [[0, Z6], [.045, m([-.015, .02, -.02, .10, .06, .10])], [.12, p(.01, .02, .01, .06, .02, .20)], [.24, p(0, -.004, .004, -.02, 0, .04)], [.42, p(0, -.012, 0, -.05, .01, -.06)], [.50, p(0, .012, 0, .05, 0, -.03)], [.60, p(.012, -.012, .012, -.06, -.08, .26)], [.68, p(.014, -.012, .012, -.06, -.08, .24)], [.86, [-.004, .004, 0, .012, .01, -.03]], [1, Z6]],
    L: [[0, 'support'], [.04, 'support'], [.17, 'pouch'], [.215, 'pouch'], [.30, 'bring'], [.41, 'bring'], [.45, 'seat'], [.49, 'seat'], [.595, 'release'], [.655, 'release'], [.80, 'support']], R: [[0, 'R']],
    hits: [{ t: .095, s: 'release' }, { t: .10, s: 'drop' }, { t: .15, s: 'cloth' }, { t: .415, s: 'index' }, { t: .475, s: 'seat' }, { t: .635, s: 'bolt' }],
    mag: [[.10, 0], [.1001, 1], [.29, 1], [.42, .11], [.445, .10], [.475, 0]], carry: [[.10, 0], [.1001, 1], [.21, 1], [.37, 0]], hide: [.10, .215], drop: .10, fresh: .15, bolt: [[0, .94], [.632, .94], [.65, 0]],
  };
  // 其餘步槍：左手抓下舊彈匣收走，再插上新彈匣
  const s = !empty ? 1 : S.boltFirst ? .60 : .68, o = empty && S.boltFirst ? .17 : 0, T = (t: number) => o + t * s;
  const A: Act = {
    gun: [[0, Z6], [T(.05), m([-.012, .018, -.016, .06, .05, .06])], [T(.14), p(0, 0, 0, 0, 0, 0)], [T(.19), p(0, -.006, .004, -.05, .01, -.07)], [T(.30), p(.004, .010, 0, .04, 0, .05)], [T(.46), p(0, -.002, .002, 0, .01, .02)], [T(.60), p(0, -.012, 0, -.05, .01, -.06)], [T(.67), p(0, .012, 0, .05, 0, -.02)], [T(.76), p(0, .004, 0, .01, 0, .02)]],
    L: [[0, 'support'], [T(.02), 'support'], [T(.145), 'mag'], [T(.31), 'mag'], [T(.38), 'pouch'], [T(.41), 'pouch'], [T(.48), 'bring'], [T(.575), 'bring'], [T(.625), 'seat'], [T(.69), 'seat'], [T(.88), 'support']], R: [[0, 'R']],
    hits: [{ t: T(.165), s: 'release' }, { t: T(.185), s: 'drag' }, { t: T(.36), s: 'cloth' }, { t: T(.585), s: 'index' }, { t: T(.655), s: 'seat' }],
    mag: [[T(.17), 0], [T(.29), 1], [T(.47), 1], [T(.585), .11], [T(.615), .10], [T(.655), 0]], carry: [[T(.23), 0], [T(.375), 1], [T(.415), 1], [T(.545), 0]], hide: [T(.375), T(.415)], fresh: T(.395),
  };
  if (!empty) { A.gun.push([.90, [-.004, .006, 0, .012, .01, -.025]], [1, Z6]); return A; }
  if (S.boltFirst) { // MP5：先把拉柄拉到後方卡住，裝上彈匣，最後一掌拍下
    A.gun.splice(1, 1, [.055, m([-.02, .035, -.04, .12, .10, .12])], [.105, m([-.022, .036, -.03, .14, .11, .10])], [.15, m([-.03, .05, -.05, .14, .15, -.10])]);
    A.gun.push([.735, m([-.03, .05, -.06, .10, .13, .16])], [.80, m([-.03, .055, -.055, .13, .13, .14])], [.85, m([-.028, .036, -.055, .05, .12, .18])], [.95, m([-.004, .004, 0, .01, .01, .02])], [1, Z6]);
    A.L = [[0, 'support'], [.01, 'support'], [.075, 'charge'], [.145, 'charge'], [T(.145), 'mag'], [T(.31), 'mag'], [T(.38), 'pouch'], [T(.41), 'pouch'], [T(.48), 'bring'], [T(.575), 'bring'], [T(.625), 'seat'], [T(.69), 'seat'], [.735, 'slapUp'], [.785, 'slapUp'], [.82, 'slap'], [.845, 'slap'], [.95, 'support']];
    A.hits.push({ t: .085, s: 'rackBack' }, { t: .13, s: 'index' }, { t: .815, s: 'slap', v: [.05, -.40, -.18, -1.8, .3, .8] }, { t: .822, s: 'bolt' }); A.bolt = A.charge = [[.08, 0], [.125, 1], [.812, 1], [.828, 0]]; return A;
  }
  if (S.boltAction) { // 旋轉後拉式：裝上彈匣後，右手抬起拉柄、後拉、前推、壓下
    const c = m([-.080, .070, -.13, .10, .08, .26]); A.gun.push([.72, c], [.78, add(c, m([0, .004, .014, .05, 0, .04]))], [.85, add(c, m([0, 0, -.008, -.03, 0, -.02]))], [.95, [-.002, .003, 0, .01, .01, .02]], [1, Z6]);
    A.L.splice(-2, 2, [T(.69), 'seat'], [.64, 'support']); A.R = [[0, 'R'], [.60, 'R'], [.69, 'rack'], [.875, 'rack'], [.965, 'R']]; A.eject = .775;
    A.hits.push({ t: .70, s: 'index' }, { t: .752, s: 'rackBack' }, { t: .832, s: 'rackGo' }); A.turn = [[.69, 0], [.735, 1], [.835, 1], [.872, 0]]; A.bolt = [[.735, 0], [.780, 1], [.795, 1], [.838, 0]]; return A;
  }
  if (['scarl', 'vector', 'f2000'].includes(S.id)) { // 左側拉柄：左手勾住往後拉到底，放開讓槍機自行復進
    const c = m([-.030, .040, -.05, .13, .14, -.12]); A.gun.push([.61, c], [.70, add(c, [0, -.002, .016, .05, .01, .02])], [.76, add(c, [0, .002, -.010, -.03, 0, 0])], [.94, [-.003, .004, 0, .01, .01, -.02]], [1, Z6]);
    A.L.splice(-1, 1, [.60, 'charge'], [.712, 'charge'], [.86, 'support']); A.hits.push({ t: .64, s: 'rackBack' }, { t: .714, s: 'bolt' }); const k: Keys = [[.62, 0], [.695, 1], [.712, 1], [.728, 0]]; A.bolt = S.holdOpen ? [[0, .94], [.62, .94], [.695, 1], [.712, 1], [.728, 0]] : k; if (S.id !== 'scarl') A.charge = k; return A;
  }
  // AKM、Groza、M82A1：拉柄在右側，左手托住護木，右手離開握把去拉
  const c = m(heavy ? [-.035, .045, -.07, .12, .13, .34] : [-.018, .045, -.045, .12, .10, .30]), b = S.holdOpen ? .94 : 0;
  A.gun.push([.735, c], [.80, add(c, m([0, .002, .018, .05, 0, .03]))], [.845, add(c, m([0, 0, -.012, -.04, 0, 0]))], [.95, [-.002, .003, 0, .01, .01, .02]], [1, Z6]);
  A.L[A.L.length - 1] = [.68, 'support']; A.L[A.L.length - 2] = [.50, 'seat']; A.R = [[0, 'R'], [.62, 'R'], [.735, 'rack'], [.825, 'rack'], [.94, 'R']];
  A.hits.push({ t: .755, s: 'rackBack' }, { t: .826, s: 'rackGo' }); A.bolt = [[0, b], [.745, b], [.80, 1], [.82, 1], [.834, 0]]; A.charge = [[0, 0], [.745, b && 1], [.80, 1], [.82, 1], [.834, 0]]; return A;
}

function pistol(S: WeaponSpec, empty: boolean): Act {
  const big = S.id === 'deagle', up: V6 = [-.045, .062, -.05, .34, .22, -.46], p = (...v: V6) => add(up, v), k = empty ? .82 : 1, T = (t: number) => t * k;
  const A: Act = {
    gun: [[0, Z6], [T(.045), [-.01, .016, -.01, .10, .04, .12]], [T(.13), p(.008, .014, .004, .08, 0, .16)], [T(.26), p(0, 0, 0, 0, 0, .02)], [T(.50), p(0, -.010, .004, -.05, .01, -.05)], [T(.585), p(0, .014, 0, .07, 0, 0)], [T(.68), p(.004, 0, 0, 0, -.01, .04)]],
    L: [[0, 'support'], [.03, 'support'], [T(.19), 'pouch'], [T(.265), 'pouch'], [T(.36), 'bring'], [T(.48), 'bring'], [T(.535), 'seat'], [T(.61), 'seat'], [T(.80), 'support']], R: [[0, 'R']],
    hits: [{ t: T(.095), s: 'release' }, { t: T(.10), s: 'drop' }, { t: T(.16), s: 'cloth' }, { t: T(.50), s: 'index' }, { t: T(.57), s: 'seat' }],
    mag: [[T(.10), 0], [T(.1001), 1], [T(.34), 1], [T(.50), .12], [T(.53), .11], [T(.57), 0]], carry: [[T(.10), 0], [T(.1001), 1], [T(.25), 1], [T(.44), 0]], hide: [T(.10), T(.255)], drop: T(.10), fresh: .15,
  };
  if (empty) { const c: V6 = [-.022, .030, -.03, .16, .10, -.10]; A.gun.push([.69, c], [.735, add(c, [0, -.002, -.004, -.03, 0, .02])]); A.hits.push({ t: .715, s: 'bolt', v: [0, -.10, big ? -.5 : -.36, big ? -3.4 : -2.6, 0, .5] }); A.bolt = [[0, .94], [.712, .94], [.725, 0]]; }
  A.gun.push([.90, [-.002, .003, 0, .012, .004, -.01]], [1, Z6]); return A;
}

/** M249：右手拉柄、左手掀蓋、換彈箱、鋪上彈鏈、壓下機蓋 */
function belt(empty: boolean): Act {
  const lo: V6 = [-.03, .035, -.05, .10, .13, -.10], sd: V6 = [-.035, .06, -.07, .13, .17, -.30], q = (a: V6, ...v: V6) => add(a, v);
  const A: Act = {
    gun: [[0, Z6], [.10, lo], [.155, q(lo, 0, .004, 0, .02, 0, 0)], [.21, q(lo, 0, -.004, 0, -.02, 0, -.02)], [.27, sd], [.315, q(sd, .004, -.008, 0, -.05, 0, -.05)], [.40, q(sd, 0, .008, 0, .03, 0, .02)], [.53, q(sd, 0, -.006, 0, -.03, 0, -.03)], [.575, q(sd, 0, .008, 0, .03, 0, 0)], [.64, q(lo, 0, .004, 0, .02, 0, -.02)], [.74, q(lo, 0, 0, 0, 0, .01, 0)], [.80, q(lo, 0, .002, 0, .02, 0, 0)], [.845, q(lo, 0, -.012, 0, -.06, 0, 0)], [.94, [-.003, .004, 0, .01, .01, -.01]], [1, Z6]],
    L: [[0, 'support'], [.03, 'support'], [.13, 'lid'], [.215, 'lid'], [.29, 'mag'], [.345, 'mag'], [.41, 'pouch'], [.435, 'pouch'], [.485, 'bring'], [.525, 'bring'], [.55, 'seat'], [.585, 'seat'], [.65, 'belt'], [.72, 'belt'], [.775, 'lid'], [.845, 'lid'], [.93, 'support']], R: [[0, 'R']],
    hits: [{ t: .14, s: 'release' }, { t: .155, s: 'lidOpen' }, { t: .30, s: 'release' }, { t: .312, s: 'drag' }, { t: .38, s: 'cloth' }, { t: .53, s: 'index' }, { t: .57, s: 'seat' }, { t: .66, s: 'belt' }, { t: .69, s: 'belt' }, { t: .826, s: 'lidShut' }],
    mag: [[.305, 0], [.375, 1], [.455, 1], [.535, .16], [.57, 0]], carry: [[.345, 0], [.405, 1], [.425, 1], [.495, 0]], hide: [.405, .425], fresh: .415, lid: [[.145, 0], [.205, 1], [.79, 1], [.826, 0]],
  };
  if (!empty) return A;
  // 空鏈：開膛待擊，先把槍機拉到後方
  const T = (t: number) => .13 + t * .87, sh = <X>(K: [number, X][]): [number, X][] => K.map(([t, v]) => [t ? T(t) : 0, v]);
  A.gun = [[0, Z6], [.055, [-.02, .025, -.03, .07, .08, .16]], [.095, [-.02, .025, -.012, .09, .08, .18]], [.135, [-.02, .025, -.034, .06, .08, .10]], ...sh(A.gun.slice(1))]; A.L = sh(A.L); A.L[1][0] = T(.03); A.R = [[0, 'R'], [.005, 'R'], [.055, 'rack'], [.125, 'rack'], [.18, 'R']];
  A.hits = [{ t: .062, s: 'rackBack' }, { t: .09, s: 'index' }, { t: .118, s: 'rackGo', v: [0, 0, -.1, -.4, 0, 0] }, ...A.hits.map(h => ({ ...h, t: T(h.t) }))];
  for (const k of ['mag', 'carry', 'lid'] as const) A[k] = sh(A[k]!); A.hide = [T(A.hide[0]), T(A.hide[1])]; A.fresh = T(A.fresh); A.charge = [[.06, 0], [.092, 1], [.10, 1], [.122, 0]]; A.bolt = [[.06, 0], [.092, 1]]; return A;
}

/** Kar98k：拉開槍機、右手取橋夾插入導槽，拇指一口氣壓下五發，推上槍機時橋夾彈開 */
function clip(): Act {
  const lo: V6 = [-.030, .045, -.075, .16, .13, .16], q = (...v: V6) => add(lo, v);
  return {
    gun: [[0, Z6], [.07, [-.016, .030, -.04, .10, .08, .24]], [.17, q(0, .002, .012, .04, 0, .06)], [.27, q(0, 0, 0, 0, 0, 0)], [.43, q(0, -.004, 0, -.02, 0, -.02)], [.53, q(0, -.018, .004, -.09, 0, 0)], [.62, q(0, .004, 0, .02, 0, 0)], [.74, q(.004, -.004, .010, -.02, 0, .06)], [.84, [-.014, .024, -.035, .06, .06, .20]], [.95, [-.002, .003, 0, .01, .01, .02]], [1, Z6]], L: [[0, 'support'], [1, 'support']],
    R: [[0, 'R'], [.015, 'R'], [.075, 'rack'], [.175, 'rack'], [.275, 'pouchR'], [.305, 'pouchR'], [.415, 'clip'], [.60, 'clip'], [.685, 'rack'], [.845, 'rack'], [.95, 'R']],
    hits: [{ t: .085, s: 'index' }, { t: .125, s: 'rackBack' }, { t: .28, s: 'cloth' }, { t: .425, s: 'index' }, { t: .475, s: 'belt' }, { t: .53, s: 'seat', v: [0, -.34, 0, -1.6, 0, .2] }, { t: .775, s: 'rackGo' }],
    turn: [[.075, 0], [.115, 1], [.785, 1], [.835, 0]], bolt: [[.115, 0], [.165, 1], [.715, 1], [.785, 0]], eject: .160, mag: [[.30, 1], [.425, 0]], carry: [[0, 0], [1, 0]], feed: [[.455, 0], [.545, 1]], hide: [0, .305], drop: .73, fresh: .30, lid: [[0, 1], [1, 1]],
  };
}
/** 左輪：拇指推開釋放鈕、左手把彈巢甩出，槍口朝上拍退殼桿倒出六個彈殼，槍口朝下以快速裝彈器一次裝入，再合上彈巢 */
function wheel(): Act {
  const open: V6 = [-.044, .046, -.040, .10, .30, -.30], up: V6 = [-.060, .046, .010, .56, .30, -.40], down: V6 = [-.050, .040, -.085, -.16, .30, -.30], q = (a: V6, ...v: V6) => add(a, v);
  return {
    gun: [[0, Z6], [.07, [-.020, .030, -.030, .08, .14, -.10]], [.15, open], [.245, up], [.275, q(up, 0, -.010, .004, -.05, 0, 0)], [.32, q(up, 0, .004, 0, .04, 0, .03)], [.44, down], [.57, q(down, 0, -.004, .002, -.03, 0, 0)], [.625, q(down, 0, -.012, .002, -.06, 0, 0)], [.70, q(down, .002, .002, 0, .02, 0, .02)], [.80, [-.028, .032, -.040, .02, .18, -.20]], [.845, [-.020, .032, -.034, .06, .10, .06]], [.95, [-.002, .003, 0, .01, .005, .01]], [1, Z6]],
    L: [[0, 'support'], [.015, 'support'], [.075, 'wheel'], [.165, 'wheel'], [.225, 'rod'], [.30, 'rod'], [.395, 'pouch'], [.43, 'pouch'], [.545, 'bring'], [.665, 'bring'], [.745, 'wheel'], [.835, 'wheel'], [.94, 'support']], R: [[0, 'R']],
    hits: [{ t: .085, s: 'release' }, { t: .135, s: 'rackBack', v: [-.05, -.05, 0, -.2, .3, -.8] }, { t: .262, s: 'slap', v: [0, -.35, .05, -1.4, 0, .3] }, { t: .40, s: 'cloth' }, { t: .575, s: 'index' }, { t: .625, s: 'seat', v: [0, -.16, .02, -.8, 0, 0] }, { t: .825, s: 'rackGo', v: [.10, 0, 0, .4, -.8, 1.6] }],
    mag: [[.414, 0], [.415, 1], [.43, 1], [.575, .30], [.625, .01], [.672, .01], [.712, .55], [.713, 0]], carry: [[.414, 0], [.415, 2.2], [.435, 2.2], [.555, 0]], hide: [0, .415], drop: .712, fresh: .625, lid: [[.085, 0], [.150, 1], [.755, 1], [.825, 0]], push: [[.235, 0], [.265, 1], [.30, 1], [.335, 0]], eject: .262,
  };
}
/** P90：彈匣平放在槍頂。左手由上方抓住尾端抬起往後抽，新彈匣前端先插入、再把尾端壓下去卡住；空槍時最後拉左側拉柄 */
function top(empty: boolean): Act {
  const lo: V6 = [-.050, -.026, -.200, -.06, .16, .16], q = (...v: V6) => add(lo, v), s = empty ? .80 : 1, T = (t: number) => t * s;
  const A: Act = {
    gun: [[0, Z6], [T(.07), [-.018, -.008, -.075, .00, .06, .05]], [T(.16), lo], [T(.21), q(0, .006, 0, .04, 0, .03)], [T(.32), q(0, 0, 0, 0, 0, 0)], [T(.55), q(0, .004, -.004, .02, 0, 0)], [T(.65), q(0, -.012, 0, -.05, 0, .02)], [T(.72), q(0, .004, 0, .02, 0, 0)]],
    L: [[0, 'support'], [T(.02), 'support'], [T(.145), 'mag'], [T(.33), 'mag'], [T(.40), 'pouch'], [T(.43), 'pouch'], [T(.515), 'bring'], [T(.615), 'bring'], [T(.645), 'seat'], [T(.70), 'seat'], [T(.88), 'support']], R: [[0, 'R']],
    hits: [{ t: T(.165), s: 'release' }, { t: T(.19), s: 'drag', v: [0, .16, .02, .6, 0, .2] }, { t: T(.375), s: 'cloth' }, { t: T(.56), s: 'index' }, { t: T(.665), s: 'seat', v: [0, -.42, 0, -1.8, 0, .3] }],
    mag: [[T(.165), 0], [T(.205), .16], [T(.33), .55], [T(.47), .55], [T(.60), .16], [T(.635), .15], [T(.665), 0]], carry: [[T(.225), 0], [T(.395), 2], [T(.43), 2], [T(.545), 0]], hide: [T(.395), T(.43)], fresh: T(.41),
  };
  if (!empty) { A.gun.push([.90, [-.003, .002, 0, .012, .01, .02]], [1, Z6]); return A; }
  const c: V6 = [-.030, .012, -.085, .10, .16, -.12]; A.gun.push([.66, c], [.735, add(c, [0, -.002, .016, .05, .01, .02])], [.785, add(c, [0, .002, -.010, -.03, 0, 0])], [.94, [-.003, .003, 0, .01, .01, -.01]], [1, Z6]);
  A.L.splice(-1, 1, [.655, 'charge'], [.745, 'charge'], [.88, 'support']); A.hits.push({ t: .68, s: 'rackBack' }, { t: .748, s: 'bolt' }); A.charge = [[.665, 0], [.73, 1], [.745, 1], [.762, 0]]; A.bolt = A.charge; return A;
}
/** 射擊後手動拉栓；x 為整個動作的進度 0–1 */
export function boltCycle(x: number, big = false) {
  const k = (a: number, b: number) => reach((x - a) / (b - a)), on = k(.10, .28) * (1 - k(.84, 1)), turn = k(.27, .38) * (1 - k(.70, .82)), bolt = k(.37, .50) * (1 - k(.56, .71));
  return { turn, bolt, R: { a: 'R', b: 'rack', k: on, arc: Math.sin(Math.PI * on) } as HandAt, gun: [(big ? -.075 : -.010) * on, (big ? .055 : .012) * on, (big ? -.115 : -.020) * on + .012 * bolt, .04 * on + .04 * bolt, .035 * on, .13 * on + .05 * turn] as V6 };
}

/** 六軸阻尼彈簧：接收衝擊並帶回原位，也負責跟隨視角的慣性 */
export class Spring6 {
  x: V6 = [...Z6]; v: V6 = [...Z6]; private rest = 0;
  constructor(readonly w: number, readonly z: number) { /* 自然頻率（rad/s）與阻尼比 */ }
  kick(i: V6, k = 1) { for (let n = 0; n < 6; n++) this.v[n] += i[n] * k; }
  /** to：目標值，省略為零 */
  update(dt: number, to: readonly number[] = Z6) { const h = 1 / 240; for (this.rest += Math.min(dt, .1); this.rest >= h; this.rest -= h) for (let n = 0; n < 6; n++) { this.v[n] += (-this.w * this.w * (this.x[n] - to[n]) - 2 * this.z * this.w * this.v[n]) * h; this.x[n] += this.v[n] * h; } }
  clear() { this.x = [...Z6]; this.v = [...Z6]; }
}
