/** 沒有隔間的大空間各自的陳設：教堂、穀倉、鋸木廠、獵屋、廣播站。座標為房舍局部座標，v 乘上 f 後正值朝正門 */
import type { PropKind } from './city';
import type { Decor } from './rooms';
import { CIVICS } from './civics';
import { base } from './land';
import { out } from './town';
import type { Outskirts, Shed } from './wild';
const H = Math.PI / 2;
/** rooms.ts 提供的擺放工具 */
export interface Tools {
  R: () => number; /** 正門在 +v 為 1 */ f: number; hw: number; hd: number; F: 0 | 2; B: number; side: (e: number) => number;
  /** 放得下、不擋路才放 */ at: (kind: PropKind, u: number, v: number, yaw: number, skew?: number) => boolean;
  /** 靠牆放 */ wall: (kind: PropKind, side: number, t: number, line?: number, reach?: number) => [number, number] | null;
  /** 牆腳的小東西，沒有碰撞 */ stand: (n: string, side: number, t: number, line?: number, reach?: number) => boolean;
  /** 掛牆 */ mount: (n: string, y: number, side?: number, t?: number) => boolean;
  thing: (n: string, u: number, v: number, yaw: number, y?: number, lean?: number) => void; deco: (k: Decor['k'], u: number, v: number, yaw?: number, w?: number, d?: number) => void;
  hang: (n: number) => void; mess: (n: number) => void; seats: (t: [number, number] | null, yaw: number, n?: number) => void; bare: (u: number, v: number, m?: number) => boolean;
  /** 直接放在某個高度，不檢查通道（只給頭頂以上的東西） */ raise: (kind: PropKind, u: number, v: number, yaw: number, y?: number) => void;
}
const VENUE: Partial<Record<Shed['use'], (s: Shed, t: Tools) => void>> = { chapel, barn, mill, cabin, hut, sheriff, gas, ware, dock };
/** 有專屬陳設就照著擺，回傳 true */
export function dressed(s: Shed, t: Tools) { const v = s.trade && s.trade in CIVICS ? CIVICS[s.trade as keyof typeof CIVICS] : VENUE[s.use]; if (!v) return false; v(s, t); return true; }

/** 教堂：後端祭壇，前端是鎮民撤離前打地鋪的地方 */
function chapel(_: Shed, { R, f, F, B, side, at, wall, stand, mount, thing, deco, mess }: Tools) {
  const front = f > 0 ? 0 : Math.PI, back = Math.PI - front, on = (n: string, u: number, v: number, y: number, a = 0) => thing(n, u, v, front + a, y);
  thing('runner', 0, -f * .4, 0);
  void ([[-3.95, 8.35], [-3.85, 7.9], [-3.6, 8.3], [3.9, 8.2], [-3.8, 7.0], [1.9, 8.3]] as const).some(([u, v]) => at('statue', u, -f * v, front));
  if (at('altar', 0, -f * 7.5, front)) { for (const e of [-1, 1]) on('candelabra', e * .82, -f * 7.5, .985, e * .3); on('goblet', -.3, -f * 7.42, .985); on('notebook', .12, -f * 7.4, .985, .2); on('goblet', .42, -f * 7.55, .985); }
  mount('cross', 2.15, B, 0); for (const e of [-1, 1]) mount('banner', 2.0, B, e * 1.75);
  void ([[-2.5, 5.4], [-2.1, 5.2], [-1.9, 5.9], [-2.4, 4.6], [-1.8, 4.9], [1.9, 5.2]] as const).some(([u, v]) => at('pulpit', u, -f * v, front)); at('font', 2.35, -f * 5.5, 0); wall('organ', side(1), -f * 4.25, undefined, .6); mount('hymns', 1.9, side(-1), -f * 4.0); wall('votive', side(-1), -f * 4.5, undefined, 1);
  // 長椅：左右各兩區，靠走道對齊；少數歪掉、缺席或翻倒
  for (const e of [-1, 1]) for (const v of [-2.75, -1.75, -.75, .25, 2.55, 3.55, 4.55]) { if (R() < .08) continue; at('pew', e * 2.86, f * v, back, R() < .2 ? (R() - .5) * .12 : (R() - .5) * .02); if (R() < .5) thing(R() < .6 ? 'notebook' : 'hat', e * (1.6 + R() * 2.4), f * v, back + R() - .5, .48); }
  at('pewflip', 2.9, f * 6.0, back, .12);
  // 避難角落
  for (const [u, v] of [[3.65, 7.35], [3.65, 8.75], [-3.7, 5.9], [1.5, 7.35]] as const) if (at('cot', u, f * v, 0, (R() - .5) * .08)) { if (R() < .8) thing('pillow', u - .7, f * v, R(), .45); }
  at('milcrate', -4.1, f * 8.95, 0); wall('ammocase', side(-1), f * 6.9, undefined, 1); mount('corkboard', 1.35, F, -2.9); mount('coat', 1.55, F, 2.9); stand('case_a', side(1), f * 6.5); stand('case_b', side(-1), f * 8.2); stand('tote', F, -1.9); thing('lantern', 2.35, f * 8.1, .4); for (const [u, v] of [[2.2, 7.3], [-2.2, 8.7]]) deco('jug', u, f * v); stand('crutches', side(1), f * 5.3); stand('basket', side(-1), f * 5.0);
  mess(20);
}
/** 穀倉：一側馬廄，一側乾草閣樓與工具區，中間留通道 */
function barn(_: Shed, { R, hw, side, at, wall, stand, mount, thing, deco, mess, raise }: Tools) {
  const L = -hw + .24; // 馬廄：三間，隔欄垂直牆面
  for (const v of [-10.6, -7.3, -4, -.7]) at('stall', L + 1.57, v, 0); [-8.95, -5.65, -2.35].forEach((v, k) => { thing('straw', L + 1.6, v, .1 * k); if (k !== 1) at('stallgate', L + 3.15, v + (k ? .85 : -.85), H, k ? 0 : .5); wall('trough', 3, v, undefined, .4); if (k !== 1) thing('tub', L + 2.2, v - .9, k); });
  // 閣樓：四根柱子撐著木板，上面堆滿草捆
  const U = hw - .24 - 1.37; for (const v of [-8.6, -3.8]) raise('loft', U, v, H, 2.75); for (const v of [-10.9, -6.2, -1.5]) at('strut', U - 1.27, v, 0); for (const [u, v] of [[.35, -10], [.35, -7.9], [.3, -5.8], [.4, -3.2]]) raise('bales', U + u, v, H + (R() - .5) * .1, 2.97);
  thing('ladderwall', U - 1.78, -5.1, -H, 0, .14); for (const [u, v, a] of [[.4, -11, .3], [-.6, -5.5, 1.2], [.5, 0, 2], [-.3, 6.4, .7], [2.4, 8.2, 2.6]]) thing('straw', u, v, a); for (const v of [-9.9, -7.8]) at('bales', U + .75, v, H, (R() - .5) * .06); wall('sacks', 1, -3.1); at('sacks', U + .2, -1.9, 0);
  // 工具區
  wall('workbench', 1, 9.6, undefined, .8); mount('toolwall', 1.3, 1, 9.6); at('anvil', 3.4, 9.7, 0); wall('saddle', 1, 3.6, undefined, 1.2); mount('tack', 1.35, 1, 3.4); wall('chest_b', 1, 1.9, undefined, 1.5); at('tractor', -4.4, 9.4, 0, .06); wall('barrel', 3, 7.2, undefined, 1); wall('sacks', 3, 1.5, undefined, 1); at('stepladder', -3.4, 6.2, 0, .3); wall('spinwheel', 1, .4, undefined, 1.5);
  for (const [n, e, t] of [['pick', 1, 7.9], ['axe', 1, 8.3], ['spade', 1, 7.5], ['broom', side(-1), 3], ['bucket', 1, 5], ['spade', 3, 3.4], ['watercan', 3, 2.6], ['bucket', 3, 8]] as const) stand(n, e, t, undefined, 1); thing('lantern', U - 1.5, -6.2, 0, 1.55); mess(8);
}
/** 鋸木廠：原木從側門滑進來，沿軌道送過大鋸 */
function mill(_: Shed, { R, at, wall, stand, mount, thing, mess }: Tools) {
  at('headrig', -.6, -2.3, 0); at('bandsaw', 3.6, -2.35, 0) || at('bandsaw', 3.9, -2.6, 0); thing('hoist', -1.2, -2.3, 0, 2.45); at('logs', -5.2, 4.3, 0, .05); at('logs', -5.1, 2.9, 0, -.03); at('lumber', 6.6, 3.6, H, .03); at('lumber', 6.6, -4.2, H); at('sawdust', 4.6, -4.3, 0); wall('workbench', 2, 1.4, undefined, 1.4); mount('toolwall', 1.35, 2, 1.4); wall('racks', 0, 6.4, undefined, .5); wall('drum', 3, -4.6, undefined, 1); at('handtruck', -6.9, -3.6, H, .2); wall('chest_a', 2, -6.4, undefined, 1); at('compressor', 6.7, .9, H);
  for (const [n, e, t] of [['axe', 2, -1.6], ['axe', 2, -1.2], ['pick', 0, -1.2], ['broom', 0, .1], ['bucket', 2, -2.2], ['hatchet', 2, 3], ['ladder', 0, -.4]] as const) stand(n, e, t, undefined, 1.4); mount('handsaw', 1.6, 2, -2.2); mount('wallclock', 2.3, 0, -1); mount('alarmbox', 1.4, 1, -2); for (let k = 0; k < 5; k++) thing('chips', -1 + R() * 6, -4.2 + R() * 3, R() * 6); mess(8);
}
/** 獵屋：四間住著不同的人 */
function cabin(s: Shed, { R, f, hw, hd, F, B, at, wall, stand, mount, thing, deco, mess }: Tools) {
  const who = s.x > -100 ? 'logger' : s.z < -100 ? 'ranger' : s.z < 50 ? 'fisher' : 'hunter';
  const cot = who === 'hunter' || who === 'ranger' ? 'bunk' : 'bedframe', bed = wall(cot, 1, f * (hd - 1.4), undefined, 1.2) ?? wall(cot, F, hw - 1.4, undefined, 1) ?? wall(cot, 1, -f * (hd - 1.4), undefined, 1) ?? wall(cot, B, hw - 1.4, undefined, 1.4) ?? wall(cot, 3, f * (hd - 1.4), undefined, 1.4); if (bed && who !== 'hunter' && who !== 'ranger') { const F2 = bed[0] > hw - .9 ? -H : bed[0] < .9 - hw ? H : bed[1] > 0 ? Math.PI : 0; thing('mattress', bed[0], bed[1], F2, .4); thing('pillow', bed[0] + .66 * Math.cos(F2), bed[1] - .66 * Math.sin(F2), F2 + H, .54); }
  const [tu, tv] = [-.2, -f * .5], table = at('roundtable', tu, tv, 0) || at('roundtable', tu + .5, tv, 0) || at('roundtable', tu, tv - f * .5, 0) ; if (table) { for (const [a, d] of [[.6, .85], [2.6, .8], [4.4, .9]]) { const u = tu + Math.cos(a) * d, v = tv + Math.sin(a) * d; thing(R() < .5 ? 'stool_b' : 'stool_c', u, v, R() * 6); } }
  wall('cabinet', B, hw - 1.1, undefined, 1.2); wall(R() < .5 ? 'chest_b' : 'chest_a', 3, f * 1.2, undefined, 1.4); if (who !== 'hunter') deco('rug', .3, f * .9, .1, 1.9, 1.3); wall('bookcase', 3, f * (hd - 1), undefined, .8); mount('coat', 1.55, F, 1.7 * f); stand('boots', F, 1.4, undefined, 1); stand('bucket', B, 0, undefined, 2);
  if (who === 'hunter') { mount('antlers', 1.75, B, .9); mount('antlers', 1.7, 1, -f * 1.7); mount('rifle', 1.62, F, hw - 1.3); mount('hide', .95, 3, f * .95); thing('bearskin', .5, f * 1.1, .4); mount('smallcross', 1.6, 3); stand('axe', B, -.9); stand('case_a', 1, 0); }
  else if (who === 'fisher') { mount('net', 1.1, B, 1.2); thing('rods', hw - .42, f * .4, -H, 0, .1); mount('vest', .95, 3, f * 1.2); mount('ring', 1.35, 1, -f * 1.6); mount('hat', 1.7, F, 1.9); stand('tub', B, 1.2); stand('bottlecrate', 1, 0); stand('basket', 1, f * .2); }
  else if (who === 'logger') { mount('handsaw', 1.6, B, 1.4); mount('handsaw', 1.35, B, 1.4); mount('antlers', 1.8, 1, f * 1.6); for (const n of ['axe', 'axe', 'sledge', 'pick']) stand(n, B, 1 + R(), undefined, 2); stand('toolbox', 1, 0); stand('gas', 3, 0); mount('wallclock', 1.8, 3); }
  else { mount('wallmap', 1.15, B, 1.5); mount('corkboard', 1.15, 3, f * 1.2); wall('desk', 1, -f * 1, undefined, 1) ; mount('hat', 1.75, F, 1.9); stand('case_b', 1, 0); stand('lantern', B, .4); stand('crowbar', B, -.6); mount('wallclock', 1.8, 1); stand('gasmask', 3, 0); }
  mess(10);
}
/** 廣播站：控制臺對著窗，背後是一櫃櫃機器 */
function hut(_: Shed, { R, hw, wall, stand, mount, thing, deco, mess }: Tools) {
  const m = wall('mixer', 1, 0, undefined, .8); if (m) { const [u, v] = m; thing('transceiver', u + .12, v - .62, -H, .8); thing('meter', u + .1, v + .66, -H + .2, .8); thing('notebook', u - .22, v + .5, .3, .8); thing('cup', u - .25, v - .55, 0, .8); }
  for (const t of [-1.5, -.8, -.1]) wall('racks', 2, t, undefined, .5); wall('racks', 0, -1.6, undefined, .3); deco('chair', hw - 1.35, .1, 2, 1, 1); mount('wallmap', 1.25, 2, 1.3); mount('wallclock', 1.95, 1, 0); mount('corkboard', 1.2, 3, 1.4); stand('megaphone', 0, .2); stand('case_b', 2, 1.6); stand('powerbox', 3, -1.4); stand('toolbox', 0, 1.6); stand('bucket', 3, 1.5); for (let k = 0; k < 8; k++) deco('paper', (R() - .5) * 3, (R() - .5) * 2.6, R() * 6, .5); mess(6);
}

/** 警長辦公室：櫃檯後是辦公區，角落兩面鐵欄圍成拘留室 */
function sheriff(_: Shed, { f, hw, F, B, at, wall, stand, mount, seats, hang, mess, thing }: Tools) {
  // 拘留室：借用原本的隔間牆，正面補上鐵欄，門開著
  const V = -f * 1.3; void [0, .3, -.3, .6].some(d => at('bars', -hw + 1.17, V + d, 0)); at('cellgate', -hw + 2.15, V + f * .75, H, .22); wall('jailbunk', B, -hw + 1.4, undefined, .8); wall('toilet', 3, -f * 2.1, undefined, .8); thing('bucket', -2.75, -f * 4.6, .4);
  at('desk', -3.4, f * 2.7, 0); at('desk', 3.4, f * 1.5, H); seats([-3.4, f * 2.7], 0, 2); seats([3.4, f * 1.5], H, 2); wall('gunrack', 1, -f * 1.1, undefined, 1.4); wall('racks', B, 1.6, undefined, 1.2); wall('fieldradio', B, .4, undefined, 1.4); wall('drawers', B, -.9, undefined, 1.2); wall('drawers', 3, f * 1.6, undefined, 1.4);
  mount('wanted', 1.2, 3, f * 2.6); mount('wanted', 1.15, F, 1.9); mount('corkboard', 1.2, B, 1.2); mount('wallmap', 1.2, 1, f * 2.4); mount('wallclock', 1.95); mount('coat', 1.55, 3, f * 3.6); mount('alarmbox', 1.4); mount('camera', 2.6, B, hw - 1); mount('phone', 1.3, 1); stand('plant_a', F, hw - .8); for (const [n, e] of [['case_a', 1], ['megaphone', B], ['gasmask', B], ['trashcan', 3], ['crowbar', B], ['cutters', B]] as const) stand(n, e, 1.2, undefined, 4); wall('chest_a', 1, f * 3.6, undefined, 1.4); hang(2); mess(20);
}
/** 加油站商店：貨架、雜誌架、咖啡檯，櫃檯後是菸櫃 */
function gas(_: Shed, { R, f, hw, hd, F, B, at, wall, stand, mount, mess, thing }: Tools) {
  void ([[2.05, .5], [2.3, .5], [2.55, .5], [2.3, 0], [2.3, -.5], [2.55, 0], [2.8, 0]] as const).some(([u, v]) => at('counter', hw - u, f * v, H)); mount('cigs', 1.25, 1, f * .5); for (let k = 0; k < 4; k++) wall('cooler', B, -.6 + k * .86, undefined, .2); wall('coffeebar', 3, f * .8, undefined, 1.6); wall('magrack', F, 2.4, undefined, 1.4);  for (const u of [-3, .2]) for (const v of [.9, 2.3]) at('snacks', u, f * v, H); wall('snacks', 3, -f * 1.6, undefined, 1); wall('icebox', F, -hw + 1.2, undefined, 1); for (const o of [.1, 1.4]) at('snacks', 2.6, f * o, H); wall('shelfs', B, 5.6, undefined, 1); mount('wanted', 1.2, F, hw - 1.4); stand('wetfloor', 3, f * 2); stand('trashcan', F, 1.6);
  for (const n of ['gas', 'bucket', 'broom', 'bottlecrate', 'oil', 'binblue']) stand(n, n === 'gas' ? 3 : 1, (R() * 2 - 1) * hd * .8, undefined, 3); mount('wallclock', 2.1, 3); mount('camera', 2.7, B, hw - .8); mount('phone', 1.35, B, -hw + 1); mount('alarmbox', 1.4); mess(24);
}
/** 五間大倉庫的用途 */
export type Depot = 'freight' | 'cold' | 'yard' | 'garage' | 'shelter' | 'boats';
export const depot = (s: Shed): Depot => s.use === 'dock' ? 'boats' : s.x > 150 && s.z < -50 ? 'garage' : s.x > 150 && s.z < 40 ? 'cold' : s.x > 150 ? 'shelter' : s.z > 30 ? 'yard' : 'freight';
/** 原本散放的貨架與雜物哪些留著；沒列的全留 */
export const STOCK: Partial<Record<Depot, (kind: string) => boolean>> = { cold: () => false, garage: () => false, shelter: k => k === 'milcrate', yard: k => k === 'drum' };
function ware(s: Shed, t: Tools) { const { R, f, hw, hd, F, B, at, wall, stand, mount, thing, mess, raise } = t, u = depot(s);
  /** 在一塊範圍裡隨意擺 n 件，方向對齊 */ const fill = (kinds: PropKind[], n: number, u0: number, u1: number, v0: number, v1: number) => { for (let k = 0, i = 0; k < n * 9 && i < n; k++) if (at(kinds[Math.floor(R() * kinds.length)], u0 + R() * (u1 - u0), v0 + R() * (v1 - v0), R() < .5 ? 0 : H, (R() - .5) * .16)) i++; };
  /** 角落的小辦公室：隔板圍兩面 */ const office = (e: number, V: number, d: number) => { const g = Math.sign(V), W = hw - .24, z = V - g * d; for (const o of [1.27, 3.8]) at('partition', e * (W - o), z, 0); at('partition', e * (W - 5.05), V - g * 1.28, H); wall('desk', e > 0 ? 1 : 3, V - g * 1.4, undefined, .8); wall('drawers', V > 0 ? 0 : 2, e * (W - 3.6), undefined, .8); wall('bookcase', V > 0 ? 0 : 2, e * (W - 1), undefined, .8); mount('wallmap', 1.3, V > 0 ? 0 : 2, e * (W - 2.3)); mount('wallclock', 2.2, e > 0 ? 1 : 3, V - g * 2.8); thing('chair_a', e * (W - 1.35), V - g * 1.4, e * H, 0); };
  if (u === 'freight') { office(1, f * (hd - .24), 3.7); at('forklift', -2.4, f * 6, .5); at('forklift', 3, -f * 14.5, H, .1); fill(['pallet', 'pallet', 'pallets', 'waterstack', 'cements'], 14, -hw + 1, hw - 1, -hd + 2, hd - 2); fill(['pallet', 'pallets', 'drums'], 6, -3.4, 3.4, -9, 9); at('handtruck', 3.4, f * 11, 0, .5); at('handtruck', -8.6, -f * 15.6, H); for (const e of [-1, 1]) for (const v of [-6, 0, 6]) thing('floormark', e * 3.9, v, H); fill(['pallet', 'pallet', 'cements', 'waterstack', 'drums'], 9, -hw + 1, -hw + 2.4, -hd + 2, hd - 2); fill(['pallet', 'pallet', 'waterstack', 'pallets', 'drums'], 9, hw - 2.4, hw - 1, -hd + 2, hd - 5); mount('corkboard', 1.3, F, -hw * .5); mount('wallclock', 2.6, B, 5); }
  else if (u === 'cold') { // 兩排冷藏隔間，中間是走道
    const L = hw - .24; for (const e of [-1, 1]) { const x = e * (L - 2.66), far = e > 0 ? 7.6 : 10.2; for (const v of [-6.4, -3.87, 1.2, 3.73]) at('coldwall', x, v, H); if (far > 9) at('coldwall', x, 8.9, H); for (const v of [-7.75, -1.3, 5.1, far]) at('coldwall', e * (L - 1.29), v, 0); for (const v of [-.05, 6.4]) thing('strip', x, v, H); for (const v of [-4.6, -3, 2.2, 3.4, 8.4]) ([1, 1.25] as const).some(k => at('carcass', e * (L - k), v, H)); for (const v of [-6.9, .1]) at('pallet', e * (L - 1.1), v + .5, 0); }
    for (const v of [-6, 3]) for (const e of [1, 3]) mount('chiller', 3.2, e, v); fill(['icebox', 'pallet', 'pallets'], 9, -hw + 1, hw - 1, -hd + 2, hd - 2); at('handtruck', .8, 8, 0, .4); for (const v of [-12, -3, 7]) wall('icebox', 1, v, undefined, 3); stand('bucket', 3, 2); stand('broom', 1, 9); }
  else if (u === 'yard') { for (const v of [-7, 0, 7]) thing('floormark', 0, v, H); at('forklift', .8, f * 9, H, .25); office(-1, -f * (hd - .24), 3.7); // 一區一種建材，堆成整齊的列，中央留車道
    const rows: PropKind[][] = [['pipes', 'pipes'], ['bricks', 'bricks', 'bricks'], ['lumber', 'lumber'], ['cements', 'cements', 'cements'], ['drywall', 'drywall'], ['bricks', 'pallets', 'bricks'], ['pipes', 'lumber'], ['cements', 'drums', 'cements']]; rows.forEach((row, i) => { const v = -12.2 + i * 3.4; for (const e of [-1, 1]) { const line = e > 0 ? row : rows[(i + 3) % 8]; let x = 4.4; for (const k of line) { const wide = k === 'pipes' ? 4.3 : k === 'lumber' ? 4.1 : k === 'drywall' ? 2.9 : 1.75; if (R() < .86) at(k, e * (x + wide / 2), v + (R() - .5) * .3, 0, (R() - .5) * .06); x += wide; } } });
    wall('workbench', B, 9, undefined, 3); at('stepladder', 5, 1, 0, .4); at('handtruck', -4.4, f * 13, 0, .3); for (const n of ['spade', 'spade', 'sledge', 'pick', 'cement', 'cement', 'broom', 'ladder']) stand(n, R() < .5 ? 1 : 3, (R() - .5) * 20, undefined, 3); }
  else if (u === 'garage') { // 修車廠：頂車機、引擎與工具
    for (const e of [-1, 1]) at('carlift', -5.4 + e * 1.45, 1.2, H); at('car', 6.6, -f * 3.6, H, .06); raise('car', -5.4, 1.2, H, 1.72); at('car', 7.2, 3.6, H, -.05); wall('workbench', B, -hw + 2.2, undefined, 2); wall('workbench', B, hw - 2, undefined, 2); mount('toolwall', 1.35, B, -hw + 2.2); mount('toolwall', 1.35, B, hw - 2); at('engine', -2.2, 1.6, 0, .3); at('engine', 3.4, 3.2, H, .2); wall('compressor', 3, 5.4, undefined, 2); wall('welder', 1, 5.6, undefined, 2); wall('toolcart', 3, -5.8, undefined, 2); at('shopcart', 2.4, -1.4, H); wall('drill', B, 3.6, undefined, 2); wall('drums', 1, -6.4, undefined, 2); for (const [e, v] of [[B, -1.8], [B, -1], [B, -2.6], [1, 8.4], [3, 8.2], [F, -8], [F, -7.2]] as const) wall('tyrestack', e, v, undefined, 2.4); fill(['tyrestack', 'drums', 'pallets', 'tyrestack'], 4, -hw + 1, hw - 1, -hd + 1, hd - 1); thing('floormark', -5.4, 1.2, H); thing('cable', 0, 2.4, .5); stand('toolchest', 1, 4, undefined, 4); stand('gas', 3, 3.6, undefined, 4); stand('crowbar', 3, 7, undefined, 3); stand('pump', 1, 7, undefined, 3); stand('sledge', B, 4, undefined, 3); mount('wallclock', 2.6, 1); mount('phone', 1.4, F, -4); wall('drawers', F, hw - 2, undefined, 3); }
  else { // 避難所：一排排行軍床、隔簾、登記桌與發放物資
    for (const e of [-1, 1]) for (let k = 0; k < 11; k++) { const v = -15 + k * 2.9, x = e * (hw - 1.4); if (at('cot', x, v, 0, (R() - .5) * .06)) { if (R() < .7) thing('pillow', x - .7, v, 0, .45); } if (k % 3 === 1) at('screen', x, v + 1.45, 0); if (R() < .6) at('cot', e * (hw - 3.9), v, 0, (R() - .5) * .1); } at('foldtable', -1.2, f * 14.4, 0); at('foldtable', -.6, f * 14.4, 0); at('foldtable', 0, f * 14.4, 0); at('screen', 2.6, f * 13, H); for (const v of [-9.4, -4.8, -.2, 4.4, 9]) { at('picnic', (R() - .5) * .5, v, R() < .5 ? 0 : H, .06); } wall('waterstack', F, 4.6, undefined, 2); wall('waterstack', F, -4.6, undefined, 2); fill(['waterstack', 'ammocase', 'pallet'], 5, -hw + 1, hw - 1, -hd + 2, hd - 2); wall('daybed', B, -4.6, undefined, 1.5); at('litter', 1.2, -f * 13.6, H, .1); at('drip', 2.2, -f * 13, 0); mount('corkboard', 1.2, F, -4.4); mount('corkboard', 1.2, F, 4.2); mount('wallmap', 1.2, B, 4.6);
    for (const n of ['case_a', 'case_b', 'tote', 'case_a', 'basket', 'case_b', 'crutches', 'lantern', 'binblue', 'megaphone', 'trashcan', 'case_a']) stand(n, R() < .5 ? 1 : 3, (R() - .5) * 34, undefined, 5); }
  mess(u === 'shelter' ? 40 : 22);
}
/** 船庫：架高維修的小船、船外機與漁具 */
function dock(_: Shed, { at, wall, stand, mount, thing, mess }: Tools) {
  at('boatstand', .4, -1.6, H, .02); void ([[3.2, 7], [3.1, 6.6], [2.7, 7.4], [-3.4, -4.6]] as const).some(([u, v]) => at('boatstand', u, v, H, -.04)); wall('outboard', 1, 8.8, undefined, 1); wall('outboard', 1, 6.4, undefined, 1); wall('outboard', 1, 5.6, undefined, 1); wall('workbench', 1, -1, undefined, 2); mount('toolwall', 1.35, 1, -1); mount('oars', 1.3, 1, 1.9); mount('oars', 1.3, 2, 2.6); mount('net', 1.2, 3, -6.4); mount('net', 1.2, 2, -2.6); mount('vest', 1.2, 1, -3.2); mount('vest', 1.2, 1, -4.1); mount('rods', .1, 1, 3.4); wall('crabpot', 2, -3.6, undefined, 1.5); wall('crabpot', 2, -2.6, undefined, 1.5); wall('crabpot', 3, 4.6, undefined, 1.5); at('drums', 4.4, -8.6, 0); wall('barrel', 3, 8.8, undefined, 1); wall('crabpot', 3, 6.4, undefined, 1.5); wall('crabpot', 3, 7.4, undefined, 1.5); at('crabpot', -2.2, -8.4, .4); at('barrel', 1.6, -8.8, 0); at('boat', -2.9, 4.6, H, .12); at('pallets', 3.4, -5.6, H, .1); thing('cable', -1, 3, .4); wall('chest_b', 3, -8, undefined, 1.4); at('stepladder', 2.4, -3.6, 0, .4); thing('hoist', .4, -1.6, 0, 2.9);
  for (const [n, e, t] of [['gas', 1, 5.8], ['bucket', 1, 5.2], ['bucket', 3, 5.6], ['tub', 1, -8], ['toolbox', 1, .8], ['broom', 2, 4], ['crowbar', 2, 3.6], ['tub', 3, -5], ['basket', 3, -4]] as const) stand(n, e, t, undefined, 1.4); mess(8);
}
/** 軍營帳篷：把實心的碰撞換成布牆，裡面依用途擺設 */
export function encamp(o: Outskirts, size: Record<PropKind, [number, number, number, number?]>) {
  const tents = o.props.filter(p => p.kind === 'tent'), Q = (seed: number) => { let s = seed; return () => { s = s * 16807 % 2147483647; return s / 2147483647; }; };
  tents.forEach((p, i) => { const b0 = base(p.x, p.z), L = { x: p.x, z: p.z, yaw: p.yaw }, R = Q(p.seed + 77), box = (kind: PropKind, u: number, v: number, hx: number, hz: number, h: number, yaw = 0) => { const [x, z] = out(L, u, v); o.boxes.push({ x, z, hx, hz, yaw: p.yaw + yaw, y0: 0, y1: h, kind, base: b0 }); return [x, z] as const; };
    o.boxes = o.boxes.filter(q => !(q.kind === 'tent' && q.x === p.x && q.z === p.z)); for (const e of [-1, 1]) { box('tent', 0, e * 2.45, 4.2, .1, 1.7); for (const g of [-1, 1]) box('tent', g * 4.1, e * 1.54, .07, .8, 2.1); }
    const free = (x: number, z: number, r: number) => ![...o.loot, ...o.arms].some(q => Math.hypot(q.x - x, q.z - z) < r + .5), at = (kind: PropKind, u: number, v: number, yaw = 0, skew = (R() - .5) * .05) => { const [hx, hz, h] = size[kind], [x, z] = out(L, u, v); if (!free(x, z, Math.max(hx, hz))) return false; box(kind, u, v, hx, hz, h, yaw + skew); o.props.push({ kind, x, z, yaw: p.yaw + yaw + skew, seed: Math.floor(R() * 1e6) }); return true; }, bit = (n: string, u: number, v: number, y = 0, yaw = R() * 6.28, lean = 0) => { const [x, z] = out(L, u, v); o.bits.push({ n, x, z, y, yaw: p.yaw + yaw, lean }); };
    bit('tarpfloor', 0, 0, 0, 0); const use = ['medical', 'command', 'bunks', 'supply', 'mess', 'bunks'][i % 6];
    if (use === 'medical') { for (const u of [-2.9, .2]) { at('litter', u, 1.72, 0); at('drip', u + 1.32, 1.8); at('litter', u, -1.72, 0); if (u < 0) at('drip', u + 1.32, -1.8); } at('ammocase', 2.7, 1.85, 0); at('foldtable', 2.6, -1.85, 0); at('foldtable', 3.2, -1.85, 0); at('screen', 1.7, -1.22, H); bit('firstaid', 2.7, 1.85, .29); bit('firstaid', 3.3, 1.7, .0); bit('trashcan', 3.5, 1.9); bit('crutches', -3.9, -2, 0, 0, .1); }
    else if (use === 'command') { at('maptable', .2, .95, 0); at('fieldradio', -2.6, -1.95, 0); at('fieldradio', -1.4, -1.95, 0); at('chest_b', 3.3, -1.95, 0); at('foldtable', 1.9, -1.9, 0); at('foldtable', 1.3, -1.9, 0); at('ammocase', -3.3, 1.9, 0); at('chest_a', 3.3, 1.9, Math.PI); bit('megaphone', -3.3, 1.9, .28); bit('lantern', 1.3, -1.9, .44); bit('laptop', 1.9, -1.9, .44, 0); bit('stool_b', -.9, 1.7); bit('stool_b', 1.4, 1.5); bit('stool_c', -2, -1.2); bit('binoc', 1.45, -1.75, .44); }
    else if (use === 'bunks') { for (const u of [-3.1, -.5, 2.1]) for (const e of [-1, 1]) if (at('cot', u + .2, e * 1.8, e > 0 ? 0 : Math.PI)) { bit('pillow', u + .2 - e * .7, e * 1.8, .45, 0); if (R() < .7) at('ammocase', u + 1.5, e * 1.85, H, 0); } bit('boots', -1.6, 1.3); bit('boots', 1, -1.3); bit('case_b', 3.5, 1.2); bit('gasmask', -3.6, -1.25, 0, 1); bit('hat', 1.8, 1.8, .46); }
    else if (use === 'supply') { for (const [u, e] of [[-3.1, 1], [-1.3, 1], [.6, -1], [2.5, -1]]) at('ammostack', u, e * 1.75, 0); at('waterstack', .6, 1.8, 0); at('waterstack', 2, 1.8, 0); at('milcrate', -3.2, -1.95, 0); at('milcrate', -1.6, -1.95, 0); bit('cutters', 3.6, 2, 0, 0, .1); for (const u of [-3.3, -3.1, -1.6]) bit('ammobox', u, -1.95, .47); bit('gas', 3.4, 1.7); bit('gas', 3.4, 1.3); bit('vest', -.4, -2, 0, 0, .15); }
    else { at('fieldstove', -3.2, -1.9, 0); at('fieldstove', -2.1, -1.9, 0); for (const u of [-2.4, .1, 2.6]) at('picnic', u, 1.38, 0, 0); at('waterstack', 3.2, -1.78, 0); at('foldtable', -.8, -1.9, 0); at('foldtable', -.2, -1.9, 0); at('foldtable', .4, -1.9, 0); bit('trashcan', 1.7, -1.9); bit('pot_a', -.8, -1.9, .44); bit('pitcher', .3, -1.9, .44); } });
}
