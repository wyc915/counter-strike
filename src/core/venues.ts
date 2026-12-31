/** 沒有隔間的大空間各自的陳設：教堂、穀倉、鋸木廠、獵屋、廣播站。座標為房舍局部座標，v 乘上 f 後正值朝正門 */
import type { PropKind } from './city';
import type { Decor } from './rooms';
import type { Shed } from './wild';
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
const VENUE: Partial<Record<Shed['use'], (s: Shed, t: Tools) => void>> = { chapel, barn, mill, cabin, hut };
/** 有專屬陳設就照著擺，回傳 true */
export function dressed(s: Shed, t: Tools) { const v = VENUE[s.use]; if (!v) return ['warehouse'].includes(s.kind); v(s, t); return true; }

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
