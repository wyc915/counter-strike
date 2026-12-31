/** 後來開放的五處：學校、鎮公所、洗衣店、理髮店、修車廠的室內陳設。座標同 venues.ts */
import type { PropKind } from './city';
import { DIM } from './dims';
import { SHOW } from './fixtures';
import { FACE } from './rooms';
import type { Shed } from './wild';
import type { Tools } from './venues';
const H = Math.PI / 2;
/** 依序試幾個位置，回傳放得下的那一個 */
const spot = (t: Tools, kind: PropKind, yaw: number, l: readonly (readonly [number, number])[], skew = 0) => l.find(([u, v]) => t.at(kind, u, v, yaw, skew));
/** 掛在隔間牆上：side 為牆面方向，line 為牆面座標（帶正負號） */
const pin = (t: Tools, n: string, side: number, line: number, a: number, y: number) => { const d = (DIM[n] ?? SHOW[n])[2] / 2 + .014, c = line - (side < 2 ? d : -d); t.thing(n, side % 2 ? c : a, side % 2 ? a : c, FACE[side], y); };
/** 靠著隔間牆放：同上，line 帶正負號 */
const lean = (t: Tools, kind: PropKind, side: number, line: number, a: number, reach = .8) => t.wall(kind, side, a, side < 2 ? line : -line, reach);

/** 林肯小學：兩間教室、圖書室、校長室、餐廳、廁所、音樂教室、實驗室與保健室，中間一條走廊 */
function school(_: Shed, t: Tools) {
  const { R, hw, at, wall, mount, thing, deco, mess, bare, stand, seats } = t, L = -hw + .22;
  /** 教室：黑板在 -u 側，課桌椅面向黑板，有幾組被推歪或搬走了 */
  const room = (u0: number, u1: number) => { pin(t, 'blackboard', 3, u0, 4.35, .95); { const q = spot(t, 'desk', H, [[u0 + 1.35, 5.6], [u0 + 1.35, 5.2], [u0 + 1.45, 5.9], [u0 + 1.35, 4.8], [u0 + 1.5, 4.4]], .06); if (q) { thing('schoolchair', q[0] - .72, q[1], H + (R() - .5), 0); if (u0 < -20) thing('globe', q[0], q[1] - .5, .6, .78); } } spot(t, 'flagstand', 0, [[u0 + .4, 6.4], [u0 + .4, 2.1]]);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const u = u0 + 3.0 + i * 1.5, v = 2.55 + k * 1.25; if (u > u1 - .6 || R() < .16) continue; const a = (R() - .5) * (R() < .25 ? .5 : .08); if (at('schooldesk', u, v, -H, a) && R() < .85) { const x = u + .62 + R() * .06; if (bare(x, v, .28)) thing('schoolchair', x, v + (R() - .5) * .1, -H + (R() - .5) * (R() < .2 ? 2 : .4)); } }
    for (let k = 0; k < 9; k++) deco('paper', u0 + 1 + R() * (u1 - u0 - 2), 2 + R() * 5, R() * 6.28, .5 + R() * .5); };
  room(L, -13.61); room(-13.39, -4.11);
  pin(t, 'kidart', 1, -13.61, 3, 1.15); pin(t, 'kidart', 1, -13.61, 5.6, 1.15); lean(t, 'cubby', 1, -13.61, 6.2, .6); lean(t, 'bookcase', 1, -4.11, 6.2, .6); pin(t, 'wallmap', 1, -4.11, 3.4, 1.2);
  // 門廳與走廊
  lean(t, 'trophies', 3, -3.89, 4.2); lean(t, 'settle', 1, 3.89, 4.6); pin(t, 'townseal', 1, 3.89, 2.6, 1.4); pin(t, 'wallflag', 3, -3.89, 6, 1.7); stand('plant_a', 0, 2.2); stand('plant_a', 0, -2.2); thing('wetfloor', 1.4, 2.6, .5); stand('trashcan', 0, -3.2);
  for (const u of [-21.6, -19.7, -12.4, -10.5, -8.6]) lean(t, 'lockers', 0, 1.29, u, .4); for (const u of [8, 9.9, 14.8, 16.7, 18.6]) lean(t, 'lockers', 0, 1.29, u, .4); for (const u of [-15.6, 7.6, 19.6]) lean(t, 'lockers', 2, -1.09, u, .5); pin(t, 'wallclock', 0, 1.29, -17, 2.1); pin(t, 'corkboard', 2, -1.09, -3.2, 1.25); pin(t, 'kidart', 2, -1.09, 3.6, 1.2); pin(t, 'alarmbox', 2, -1.09, 2, 1.4); pin(t, 'corkboard', 0, 1.29, 20.6, 1.25);
  for (let k = 0; k < 26; k++) deco(k % 5 ? 'paper' : 'carton', -21 + R() * 42, -1 + R() * 2.1, R() * 6.28, .5 + R() * .5);
  // 校長室
  at('desk', 7.4, 5.3, 0); thing('chair_c', 7.4, 6.2, Math.PI + .3); seats([7.4, 5.3], 0, 1); lean(t, 'filecab', 1, 10.39, 3); lean(t, 'filecab', 1, 10.39, 4.1); lean(t, 'bookcase', 1, 10.39, 5.8); at('flagstand', 4.5, 6.8, 0); pin(t, 'art_b', 3, 4.11, 4.6, 1.4); pin(t, 'art_a', 3, 4.11, 3.4, 1.5); lean(t, 'armchair', 3, 4.11, 3.4); stand('case_a', 0, 9.6);
  // 圖書室
  for (const u of [15.4, 17.4, 19.4]) for (const v of [3.2, 4.3]) { at('bookcase', u, v, H); at('bookcase', u + .37, v, -H); } for (const v of [2.6, 3.9, 5.2, 6.5]) wall('bookcase', 1, v, undefined, .4); for (const v of [3.6, 4.8]) lean(t, 'bookcase', 3, 10.61, v, .4); { const q = spot(t, 'roundtable', 0, [[13, 5.6], [12.9, 5.2], [13.2, 4.9], [12.7, 5.9], [13.4, 5.4], [13.1, 4.5]]); if (q) { for (const a of [0, 1.7, 3.3, 4.8]) thing('schoolchair', q[0] + Math.sin(a) * .85, q[1] + Math.cos(a) * .85, a + Math.PI + (R() - .5) * .5); thing('globe', q[0], q[1], .4, .79); } } for (let k = 0; k < 22; k++) { const u = 11.4 + k * .46, v = 2.2 + R() * 4.4; if (bare(u, v, .3)) thing(k % 3 ? 'notebook' : 'books', u, v, R() * 6.28); }
  // 餐廳：撤離前改成臨時收容所，靠裡面還有兩張行軍床
  for (const u of [-20.3, -17.2, -14.1]) for (const v of [-3.1, -5.2]) if (u > -20 || v < -4) spot(t, 'lunch', 0, [[u, v], [u, v + .2], [u + .3, v], [u - .3, v - .1]], (R() - .5) * .08); spot(t, 'serving', -H, [[-11.1, -4.9], [-11.3, -4.7], [-11.6, -4.9]]); wall('racks', 2, -9.8, undefined, .5); wall('fridge', 2, -10.7, undefined, .6); pin(t, 'pricelist', 1, -9.11, -2.4, 1.1); lean(t, 'cot', 3, L, -2.6, .6); stand('case_b', 3, -4.4); stand('trashcan', 2, -21.6); thing('pillow', L + .5, -2.5, .4, .46);
  // 廁所
  for (const u of [-8.3, -7.2, -6.1]) wall('stallwc', 2, u, undefined, .2); for (const v of [-2.2, -3.1, -4.0]) if (lean(t, 'sink', 1, -4.61, v, .2)) pin(t, 'mirror', 1, -4.61, v, 1.2); stand('bucket', 3, -2.2, 8.89, .6); thing('broom', -8.6, -2.6, .5);
  // 音樂教室
  lean(t, 'piano', 3, -4.39, -5.2); for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) { const u = .2 + i * 1.3 + (R() - .5) * .3, v = -6.4 + k * 1.15 + (R() - .5) * .2; if (!bare(u, v, .3) || R() < .15) continue; thing('schoolchair', u, v, -H + (R() - .5) * .5); if (R() < .75) thing('musicstand', u - .62, v, H + (R() - .5) * .4); } pin(t, 'blackboard', 1, 4.89, -4.4, .95); lean(t, 'drawers', 3, -4.39, -2.6); thing('ukulele', -4.1, -3.9, H, 0, .12); stand('case_a', 2, 3.8);
  // 實驗室
  for (const u of [7.3, 10.4]) for (const v of [-3.2, -5.4]) { const q = spot(t, 'labbench', 0, [[u, v], [u, v + .2], [u + .3, v], [u + .3, v + .25]]); if (q) { thing('microscope', q[0] - .1, q[1] + .2, R() * 6, .9); for (const e of [-.6, .5]) thing('stool', q[0] + e, q[1] + .72, R() * 6); } } pin(t, 'elements', 3, 5.11, -3.2, 1.2); pin(t, 'blackboard', 3, 5.11, -5.4, .95); lean(t, 'cabinet', 1, 14.39, -5.6); lean(t, 'shelfs', 1, 14.39, -4, .6); 
  // 保健室
  for (const v of [-2.4, -4.6, -6.6]) wall('cot', 1, v, undefined, .5); at('screen', 20.9, -3.5, 0); at('screen', 20.9, -5.6, 0); at('drip', 20.8, -4.3, 0); lean(t, 'desk', 3, 14.61, -5.2); lean(t, 'cabinet', 3, 14.61, -3); wall('sink', 2, 17.4, undefined, .8); stand('crutches', 2, 18.8); thing('firstaid', 15.1, -5, .3, .78); spot(t, 'chairlift', 0, [[18.6, -5.8], [18.4, -4.6], [18.2, -3.6]]); wall('waterstack', 2, 19.8, undefined, .6);
  mount('alarmbox', 1.4, 1); mess(34);
}

/** 鎮公所：大廳、議事廳與檔案室 */
function hall(_: Shed, t: Tools) {
  const { R, hw, hd, at, wall, mount, thing, deco, mess, stand, seats, bare } = t;
  // 大廳：全鎮沙盤、服務櫃檯與投票亭
  void ([[-4.6, 3.3], [-4.8, 3.1], [-4.4, 3.5]] as const).some(([u, v]) => at('townmodel', u, v, 0)); for (const u of [4.2, 6.1]) void [2.7, 2.9].some(v => at('counter', u, v, 0)); for (const u of [4.6, 6.6]) thing('stool', u, 1.9, 1); for (const u of [-7.7, -6.7, -5.7]) lean(t, 'booth', 2, .71, u, .3);
  pin(t, 'townseal', 2, .71, .6, 1.35); pin(t, 'wallflag', 2, .71, -6.7, 2.0); for (const u of [-1.2, 2.2]) void [1.05, 1.2].some(v => at('flagstand', u, v, 0)); pin(t, 'corkboard', 2, .71, 3.45, 1.2); pin(t, 'art_b', 2, .71, 7.2, 1.45); stand('plant_a', 0, 2); stand('plant_a', 0, -2); stand('trashcan', 0, 7.4); wall('settle', 0, 5, undefined, 1.6); mount('wallclock', 2.2, 1);
  for (const [n, u, v] of [['case_a', 1.8, 3.6], ['case_b', 2.3, 3.1], ['tote', -1.8, 4.6], ['megaphone', 4.2, 2.75]] as const) thing(n, u, v, R() * 6, n === 'megaphone' ? 1.03 : 0);
  // 議事廳
  void [0, .1, .25].some(d => at('dais', -3.1, -hd + 1.52 + d, 0)); for (const u of [-5, -4, -3.1, -2.2, -1.2]) thing('chair_c', u, -hd + .55, (R() - .5) * .1); at('pulpit', -3.1, -2.7, Math.PI); for (const u of [-6.8, -5.3, .3, 1.5]) for (const v of [-1.9, -.7]) if (bare(u, v, .2)) thing(R() < .8 ? 'chair_a' : 'chair_b', u + (R() - .5) * .2, v, Math.PI + (R() - .5) * (R() < .3 ? 2 : .4)); for (const u of [-5.4, -.8]) at('settle', u, -1.3, Math.PI); at('flagstand', -7.6, -hd + .7, 0); at('flagstand', 1.9, -hd + .7, 0); mount('banner', 1.2, 3, -2.6); pin(t, 'wallmap', 1, 2.49, -2.4, 1.2); pin(t, 'corkboard', 1, 2.49, -4, 1.2); lean(t, 'bookcase', 1, 2.49, -.6, .5);
  // 檔案室
  for (const v of [-1, -2.1, -3.2]) lean(t, 'filecab', 3, 2.71, v, .4); for (const v of [-1.2, -2.3]) wall('filecab', 1, v, undefined, .5); at('filecab', 5.5, -2.4, 0); { const q = spot(t, 'desk', Math.PI, [[6.2, -3.9], [6, -3.6], [6.4, -4.2], [5.2, -3.9], [5, -4.3]]); if (q) seats([q[0], q[1]], 0, 1); } lean(t, 'copier', 0, .49, 7.4, .5) ?? lean(t, 'copier', 0, .49, 3.6, .5); wall('racks', 2, 3.4, undefined, .5); wall('bookcase', 2, 7.4, undefined, .6);
  for (let k = 0; k < 30; k++) deco(k % 7 ? 'paper' : 'carton', 3.2 + R() * (hw - 4), -hd + .8 + R() * 5, R() * 6.28, .5 + R() * .5); mount('alarmbox', 1.4, 0); mount('phone', 1.3, 1, -3.5); mess(18);
}

/** 投幣洗衣店：背靠背的洗衣機、沿牆烘衣機、摺衣桌與等候椅 */
function laundry(_: Shed, { R, f, hw, hd, F, B, side, at, wall, stand, mount, mess, thing, deco }: Tools) {
  for (const u of [-1.6, .6]) { at('washers', u, f * .38, 0); at('washers', u, -f * .38, Math.PI); } for (const u of [-3, -1.3, .4, 2.1, 3.8]) wall('dryers', B, u, undefined, .5); for (const v of [-.45, -.1, .25]) wall('washers', side(-1), f * hd * v * 1.3, undefined, .4);
  wall('soapvend', side(1), f * .6, undefined, 1); wall('sink', side(1), -f * 1.6, undefined, 1); at('table', 3.7, f * .6, H) || at('table', 3.6, f * 1.2, H); wall('chairlift', F, -hw + 1.4, undefined, 2); for (const v of [.5, .66]) wall('armchair', side(1), f * hd * v, undefined, 1);
  for (const [u, v] of [[-3.6, 2.2], [2.6, -2.2], [-.4, 2.7], [4.4, -3]] as const) at('laundrycart', u, f * v, (R() < .5 ? 0 : H), .2); mount('wallclock', 2.1); mount('corkboard', 1.25, side(1), f * 2.6); mount('pricelist', 1.2, side(-1), f * 3.4); mount('towels', 1.5, side(1), -f * 3); mount('alarmbox', 1.4);
  for (const n of ['basket', 'basket', 'tote', 'bucket', 'broom', 'wetfloor', 'cleaner_a', 'cleaner_c', 'trashcan'] as const) stand(n, n === 'trashcan' ? F : side(R() < .5 ? 1 : -1), (R() * 2 - 1) * hd * .8, undefined, 3); for (let k = 0; k < 7; k++) thing(k % 2 ? 'pillow' : 'gloves', -3 + R() * 6, f * (1.6 + R() * 1.6), R() * 6.28); for (const e of [-.9, .3]) thing('basket', e, f * .1, R(), 1.1); deco('rug', 0, f * (hd - 1.3), .05, 1.8, 1); mess(18);
}

/** 理髮店：三張理髮椅對著鏡臺，另一側等候，角落有罩式烘髮椅 */
function barber(_: Shed, t: Tools) {
  const { R, f, hw, hd, F, B, side, at, wall, stand, mount, mess, thing } = t;
  for (const v of [2.4, .5, -1.4]) { wall('vanity', side(1), f * v, undefined, .3); if (at('barber', hw - 1.75, f * v, H, (R() - .5) * .7)) thing('haircuts', hw - 1.75, f * v + .1, R() * 6, .02); }
  for (const v of [2.8, 1.9, 1.0]) wall('armchair', side(-1), f * v, undefined, .4); wall('magrack', side(-1), -f * .3, undefined, .8); wall('hooddryer', side(-1), -f * 1.7, undefined, .6); wall('hooddryer', side(-1), -f * 2.6, undefined, .6); wall('sink', B, .8, undefined, 1.4); wall('cabinet', B, -.6, undefined, 1.4); spot(t, 'counter', 0, [[-hw + 1.8, f * (hd - 1.6)], [hw - 1.8, f * (hd - 1.4)], [hw - 1.8, f * (hd - 1.1)]]);
  mount('towels', 1.5) || mount('towels', 1.5); mount('pricelist', 1.2, side(-1), -f * 1); mount('menuposter', 1.3, side(-1), f * 2.4); mount('art_b', 1.5, side(-1), f * 1.2); mount('wallclock', 2.2, side(-1)); mount('coat', 1.6, side(-1), f * 3.2); mount('mirror', 1.4, B); stand('broom', B, 1.8); stand('trashcan', side(1), -f * 2.6); stand('plant_a', F, hw - .7); mess(12);
}

/** 修車廠：舉升機上還吊著一輛車，旁邊拆到一半的引擎 */
function garage(_: Shed, { f, hw, hd, F, B, side, at, wall, stand, mount, mess, thing, raise }: Tools) {
  const u = -hw * .4, v = -f * .4; for (const e of [-1, 1]) at('carlift', u + e * 1.45, v, H); raise('car', u, v, H, 1.72); thing('floormark', u, v, H); at('enginehoist', hw * .16, -f * 1.6, .4) || at('enginehoist', hw * .2, -f * 1, 0); at('engine', hw * .3, f * 1.4, .3, .2); wall('workbench', B, -hw + 1.8, undefined, 2); wall('workbench', B, -hw + 4.2, undefined, 2); mount('toolwall', 1.35, B, -hw + 1.8); mount('partsboard', 1.4, side(-1), 0);
  wall('tyrerack', side(-1), -f * 3, undefined, 2); wall('tyrerack', side(-1), f * 2.6, undefined, 2); wall('tyrestack', side(1), -f * 3.6, undefined, 2); wall('tyrestack', side(1), -f * 2.7, undefined, 2); wall('toolcart', side(1), -f * 1, undefined, 1.5); wall('welder', side(1), f * .6, undefined, 1.5); wall('compressor', B, hw * .1, undefined, 2); wall('drums', B, hw - 1.4, undefined, 2.4); wall('drill', B, hw * .3, undefined, 2);
  at('counter', hw - 2.6, f * (hd - 2.4), 0) || at('counter', hw - 2.6, f * (hd - 3), 0); wall('filecab', side(1), f * 3.8, undefined, 1.6); wall('magrack', F, hw - 1, undefined, 2); at('shopcart', hw * .42, -f * .4, H) || at('shopcart', hw * .5, f * .2, H); thing('cable', .6, f * 1.2, .5);
  for (const [n, e] of [['toolchest', B], ['gas', side(1)], ['gas', side(-1)], ['oil', B], ['bucket', side(-1)], ['broom', side(1)], ['pump', B], ['crowbar', B], ['toolbox', side(1)], ['trashcan', F]] as const) stand(n, e, 0, undefined, 6); mount('wallclock', 2.2, side(1)); mount('pricelist', 1.2, side(1), f * 2.6); mount('phone', 1.35, side(1)); mount('alarmbox', 1.4, F); mess(16);
}
export const CIVICS = { school, hall, laundry, barber, garage } as const;
