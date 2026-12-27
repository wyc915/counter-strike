import * as THREE from 'three';
import { MG3 } from '../data/weapons';
import { alongX, box, cut, lathe, loft, move, pin, plate, poly, rod, rot, slot, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round762n, screws } from './common';
import { assemble, holed, mark, newPose, Part, sym, tracer, type Gun, type PartInfo } from './kit';

/** Rheinmetall MG3：依左側面照描出輪廓。原點為槍管軸線；槍管 565 mm、全長 1225 mm。 */
const INFO: Record<string, PartInfo> = {
  booster: { name: '槍口助退器與消焰器', note: '利用火藥氣體加速槍管後退', explode: [240, 0, 0] },
  barrel: { name: '快換槍管', note: '565 mm，由右側護門抽換', explode: [160, 0, 90] },
  shroud: { name: '散熱套', note: '沖壓鋼板，與機匣一體', explode: [80, 0, 0] },
  frontSight: { name: '準星', note: '可摺倒', explode: [80, 90, 0] },
  rearSight: { name: '切線式照門', note: '200–1200 m，前方為高射瞄具座', explode: [40, 110, 0] },
  bipod: { name: '兩腳架', note: '沖壓鋼板，可向後收折', explode: [80, -110, 0] },
  receiver: { name: '機匣', note: '沖壓鋼板點焊', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '滾柱閉鎖，開膛待擊', explode: [-40, -20, 110] },
  lid: { name: '供彈機蓋', note: '前端鉸接，內含雙向撥彈臂', explode: [0, 120, 0] },
  charge: { name: '拉柄', note: '右側，射擊時不動', explode: [0, 0, 110] },
  magazine: { name: '彈鼓與彈鏈', note: 'DM6 可散式彈鏈，掛在左側', explode: [20, -110, -60] },
  grip: { name: '擊發組與握把', note: '只有全自動', explode: [-20, -110, 0] },
  trigger: { name: '扳機', note: '釋放後方的槍機', explode: [0, -160, 0] },
  stock: { name: '魚尾形槍托', note: '內含緩衝簧', explode: [-160, 0, 0] },
};
const P = Math.PI, TRAVEL = 125, HX = 47, HY = 40, S = -61, T = tracer(75, 228, 710, -.855); // S：供彈口相對子彈座標的位移

export function buildMG3(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x5c5855); mats.steel.roughness = .4; mats.steel.metalness = .85; mats.polymer.color.set(0x1c1816); mats.magazine.color.set(0x565452); mats.magazine.metalness = .8; mats.magazine.roughness = .36; mats.anodized.color.set(0x3b3e44);

  // ── 助退器 ── 圓柱套筒帶環紋，前接喇叭形消焰器
  const rings = [...Array(5)].flatMap((_, i): [number, number][] => [[T.x(230 - i * 8), 22.4], [T.x(228 - i * 8), 23.6], [T.x(225 - i * 8), 23.6], [T.x(223 - i * 8), 22.4]]);
  G.booster = part().add('steel', cut(lathe([[T.x(240), 22], ...rings, [T.x(189), 22.4], [T.x(188), 24], [T.x(166), 24], [T.x(163), 23], [T.x(150), 20], [T.x(144), 15], [T.x(141), 11.4], [T.x(110), 12.6], [T.x(80), 14.8], [T.x(75), 14.8]], 56), rod(640, 720, 10.6, .4, 36), box(T.x(84), T.x(70), -1.6, 1.6, -20, 20, .1))).add('dark', rod(638, 642, 10.5, .1, 28)).done();
  // ── 槍管 ──
  G.barrel = part().add('bolt', lathe([[45, 13], [98, 13], [102, 12.4], [160, 12.4], [164, 11.6], [560, 10.6], [564, 12.4], [636, 12.4]], 48)).done();

  // ── 散熱套 ── 左側六個長孔與一個圓孔，右側為換槍管的長開口
  const x0 = T.x(832), x1 = T.x(236), sec = (k: number) => sym([[15 - k, -25 + k, 6], [22.6 - k, -18 + k, 7], [22.6 - k, 21 - k, 8], [14 - k, 28 - k, 6]]), us = [340, 405, 471, 536, 602, 667].map(T.x), hy = T.y(226);
  let sh = alongX(holed(sec(0), new THREE.Path(sec(1.8).getPoints(10))), x0, x1, .8, 2, 10);
  sh = cut(sh, ...us.map(x => plate(slot(x, hy, 40, 22), 20, .1, -24, 1)), pin(T.x(289), hy, 9.6, -34, -14, .1), plate(poly([[140, -14, 6], [140, 17, 6], [540, 17, 6], [540, -14, 6]]), 24, .1, 24, 1));
  sh = cut(sh, ...[...Array(8)].map((_, i) => rot(plate(slot(200 + i * 44, 0, 28, 10), 14, .1, 0, 1), 'x', P / 2).translate(0, -25, 0) as Geo), ...[262, 316, 420, 474].map(x => rot(plate(slot(x, 0, 28, 9), 14, .1, 0, 1), 'x', P / 2).translate(0, 28, 0) as Geo));
  const rims = [...us.map(x => plate(holed(slot(x, hy, 44, 26), new THREE.Path(slot(x, hy, 40, 22).getPoints(10))), 1.6, .5, -22.6, 2)), plate(holed(slot(T.x(289), hy, 23.4, 23.2), new THREE.Path(slot(T.x(289), hy, 19.4, 19.2).getPoints(10))), 1.6, .5, -22.6, 2)];
  const door = plate(holed(poly([[74, -20, 4], [74, 20, 4], [150, 20, 4], [150, -20, 4]]), new THREE.Path(slot(112, 0, 40, 14).getPoints(8))), 3, .9, 23.4, 2);
  G.shroud = part().add('steel', sh, ...rims, door, pin(146, 0, 4, 23, 29, .8), alongX(sym([[13, -24, 6], [21, -17, 7], [21, 20, 8], [12, 27, 6]]), x1 - 4, x1 + 5, 2.6, 3, 8), plate(poly(T.p([[184, 193, 1], [184, 200, 1], [285, 200, 1], [285, 191, 1]])), 16, 1, 0, 2), plate(poly(T.p([[716, 211, 1], [716, 236, 1], [726, 236, 1], [726, 211, 1]])), 1.6, .5, -23, 2), plate(poly(T.p([[797, 209, 1], [797, 247, 1], [828, 247, 1], [828, 209, 1]])), 3, 1, -23, 2))
    .add('bolt', pin(T.x(741), T.y(220), 4, -25, -22, 1.2)).done();

  // ── 準星、照門與高射瞄具座 ──
  G.frontSight = part().add('steel', plate(poly(T.p([[272, 198, 1], [274, 188, 2], [274, 160, 2], [277, 157, 2], [279, 148, .6], [282, 148, .6], [283, 160, 2], [283, 188, 2], [288, 198, 1]])), 7, 1.2, 0, 3, 1), pin(T.x(279), T.y(190), 3.6, -8, 8, .8), plate(poly(T.p([[280, 151, 1], [287, 150, 2], [287, 160, 2], [281, 162, 2]])), 3, .8, 0, 2, .6)).done();
  const drum = [T.x(803), T.y(168)] as const;
  G.rearSight = part().add('steel', cut(plate(poly(T.p([[650, 197, 1], [652, 183, 2], [700, 182, 2], [806, 179, 2], [806, 197, 1]])), 20, 1.6, 0, 3, 1.4), box(T.x(790), T.x(706), 40, 60, -6.4, 6.4, .6)),
    move(rot(lathe([[27, 12], [33, 12], [34, 21], [35.4, 24], [40.6, 24], [42, 21], [42.2, 6]], 48), 'z', P / 2), T.x(620), 0, 0), plate(poly(T.p([[565, 181, 3], [565, 190, 3], [600, 192, 2], [600, 182, 1]])), 12, 2, 0, 3, 1.6), pin(T.x(568), T.y(185), 4.4, -9, 9, 1),
    plate(poly(T.p([[692, 174, 3], [694, 180, 2], [712, 176, 2], [800, 171, 2], [800, 164, 2], [790, 165, 2]])), 9, 1.4, 0, 3, 1.2), ...[...Array(7)].map((_, i) => box(T.x(782 - i * 10) - 1, T.x(782 - i * 10) + 1, T.y(166.4 + i * .5) - .6, T.y(166.4 + i * .5) + 1.2, -4.4, 4.4, .3)), pin(drum[0], drum[1], 7.4, -10.4, 10.4, 1.2), pin(T.x(735), T.y(185), 3.6, -11, 11, .8),
    cut(plate(poly(T.p([[790, 172, 1], [792, 158, 2], [793, 148, 1], [796, 148, 1], [798, 158, 2], [803, 168, 1]])), 15, 1, 0, 2, .8), rot(box(-60, 60, -2.7, 2.7, -2.7, 2.7, .1), 'x', P / 4).translate(T.x(795), T.y(147), 0))).done();

  // ── 兩腳架 ── 張開；每支為沖壓槽形鋼，末端帶尖爪
  const leg = (q: number) => { const g = [cut(plate(poly([[-13, -4, 4], [-11, -222, 2], [13, -222, 2], [13, -4, 4]]), 15, 2.4, 0, 4, 2), box(-7, 8, -216, -16, q > 0 ? -12 : -1, q > 0 ? 1 : 12, 1)), plate(poly([[-13.4, -52, 1], [-13, -58, 1], [13.6, -58, 1], [13.6, -52, 1]]), 16.4, .8, 0, 2, .6), plate(poly([[-20, -221, 2], [-20, -229, 2], [18, -227, 2], [18, -219, 2]]), 20, 1.4, 0, 3, 1.2), plate(poly([[-9, -227, 1], [-1, -250, .6], [2, -250, .6], [12, -227, 1]]), 7, 1.4, 0, 2, 1)]; return g.map(x => move(rot(rot(x, 'z', q > 0 ? -.19 : -.137), 'x', q * -.2), T.x(278), T.y(283), q * 12)); };
  G.bipod = part().add('anodized', ...leg(1), ...leg(-1)).add('steel', plate(poly(T.p([[266, 254, 2], [262, 268, 5], [258, 284, 6], [264, 300, 6], [292, 300, 6], [298, 280, 6], [290, 266, 6], [288, 254, 2]])), 17, 3, 0, 4, 2.4), pin(T.x(278), T.y(283), 6, -22, 22, 1.2), move(rot(rod(-34, -22, 8, 1, 28), 'z', P / 2), T.x(278), 0, 0)).done();

  // ── 機匣 ── 左右鋼板、供彈口框架與後段
  let rc = plate(poly(T.p([[972, 212, 1], [1226, 212, 1], [1236, 197, 2], [1312, 197, 1], [1312, 256, 1], [856, 260, 2], [856, 250, 1], [972, 250, 1]])), 46, 3, 0, 4, 2.4); rc = cut(rc, box(-336, 60, -20, 60, -19.6, 19.6, 3)); rc = cut(rc, box(-270, S, 1, 11, 16, 30, .4), box(S - 60, S - 10, -60, -16, -12, 12, 1));
  const cover = box(T.x(1310), T.x(1234), 23, 27.4, -21.6, 21.6, 1);
  const feed = [box(4 + S, 104 + S, -8, -2, -40, 24, 1.4), box(4 + S, 10 + S, -30, 30, -27, 24, 1.4), box(92 + S, 130 + S, -32, 34, -27, 25, 2.4), box(4 + S, 104 + S, -32, -28, -22, 23, 1), box(8 + S, 100 + S, -4, 30, 21, 25, 1.4), plate(poly([[2, -8, 2], [2, 18, 3], [8, 24, 2], [14, 24, 2], [12, -8, 2]].map(([x, y, r]) => [x + S, y, r])), 5, 1, -37, 2), plate(poly([[90, -8, 2], [94, 24, 2], [104, 24, 2], [104, -8, 2]].map(([x, y, r]) => [x + S, y, r])), 5, 1, -37, 2)];
  const cutB = feed.map(g => cut(g, rod(-90, 130, 16.2, .1, 40)));
  const bar = move(rot(rod(-50, 50, 4.6, .8, 24), 'z', .06), S + 54, T.y(219), -45); // 供彈口外側的壓彈桿，隨機蓋掀起
  G.receiver = part().add('steel', rc, cover, ...cutB, ...[1, -1].map(q => box(T.x(1306), T.x(978), T.y(217), T.y(212), q > 0 ? 22.4 : -24.4, q > 0 ? 24.4 : -22.4, .8)),
    box(-270, 4 + S, 12, 16, 22, 26.6, 1), box(-270, 4 + S, -4.6, -.8, 22, 26.6, 1)).add('bolt', ...[1022, 1115, 1212].map(u => pin(T.x(u), T.y(227), 5.4, -25.2, 25.2, 2, 24))).add('dark', box(20 + S, 90 + S, -28, -9, -20, 20, 1)).done();
  G.receiver.add(mark(['MG3   Kal. 7,62 mm x 51', 'RHEINMETALL   Nr. 41 726'], 66, 11, T.x(1160), T.y(240), -23.3, true, 34));

  // ── 槍機組 ──
  G.bolt = part().add('bolt', cut(rod(-206, -87, 15, 1.4, 40), box(-196, -110, 8, 20, -5, 5, .6)), rod(-89, -73, 11, 1, 36), ...[1, -1].map(q => rod(-87, -75, 4.4, .5, 18).translate(0, 0, q * 9)), box(-190, -120, 12, 17, -3.4, 3.4, 1)).done();

  // ── 供彈機蓋 ── 沖壓鋼板，前高後低；上方短導軌
  let lid = plate(poly(T.p([[850, 173, 2], [962, 172, 3], [1015, 175, 20], [1080, 182, 20], [1140, 189, 10], [1230, 190, 2], [1230, 212, 2], [975, 212, 1], [972, 190, 1], [852, 190, 1]])), 52, 5, 0, 6, 3.4); lid = cut(lid, plate(poly(T.p([[835, 230], [835, 177], [962, 176], [1015, 179], [1080, 186], [1140, 193], [1226, 194], [1226, 230]])), 45, 0));
  G.lid = part().add('steel', lid, bar, box(S + 48, S + 60, 23, 26.6, -47, -24, 1), box(S + 48, S + 60, 6, 26, -48.4, -45, 1), box(T.x(1070), T.x(960), T.y(162), T.y(157), -14, 14, 1), ...[970, 1060].map(u => box(T.x(u + 8), T.x(u - 8), T.y(182), T.y(161), -10, 10, 1)), box(T.x(1064), T.x(966), T.y(168), T.y(164), -11.6, 11.6, .8), plate(poly(T.p([[846, 166, 2], [846, 178, 1], [900, 178, 1], [900, 166, 2]])), 34, 1.6, 0, 3), box(S - 20, S + 90, 35, 39, -12, 6, 1), plate(poly(T.p([[1148, 192, 1], [1158, 185, 2], [1172, 187, 2], [1176, 192, 1]])), 12, 1.4, 0, 3, 1.2), plate(poly(T.p([[1214, 194, 1], [1218, 180, 3], [1230, 180, 3], [1230, 194, 1]])), 9, 1.4, 0, 3, 1.2))
    .add('polymer', pin(T.x(1226), T.y(178), 8, -13, 13, 2, 32)).done(HX, HY, 0);
  G.receiver.add(part().add('steel', pin(HX, HY, 5, -30, 30, 1), ...[1, -1].map(q => plate(poly([[HX - 7, 24, 1], [HX - 5, 45, 5], [HX + 6, 45, 5], [HX + 8, 24, 1]]), 3, .9, q * 28.4, 2))).done());

  // ── 拉柄 ──
  G.charge = part().add('steel', box(-34 + S, S, 2, 10.4, 18, 25, 1), plate(poly([[-30 + S, 0, 3], [-30 + S, 13, 3], [-8 + S, 13, 3], [-8 + S, 0, 3]]), 5, 1.2, 27, 3), loft([[-26, 6, -12, 6, 5, 2.2], [-27, 6, -11, 6, 6.4, 2.2], [-28, 6, -10, 6, 7.6, 2.2], [-25, 6, -13, 6, 5, 2.2]].map((s, i) => [s[0] + S, 28 + i * 9, s[2] + S, 28 + i * 9, s[4], s[5]] as never), 2, 5, 30).rotateX(P / 2).translate(0, 6.6, 0) as Geo).done();

  // ── 彈箱與彈鏈 ──
  const DY = T.y(336), DZ = -46, d0 = T.x(974), d1 = T.x(856), dr = 62.6, groove = (u: number): [number, number][] => [[T.x(u + 3), dr], [T.x(u + 2), dr - 2], [T.x(u - 2), dr - 2], [T.x(u - 3), dr]];
  const can = cut(lathe([[d0, 20], [d0, dr - 3], [d0 + 1, dr - .6], [d0 + 3, dr], ...groove(943), ...groove(917), ...groove(891), [d1 - 3, dr], [d1 - 1, dr - .6], [d1, dr - 3], [d1, 20]], 72).translate(0, DY, DZ), box(S + 8, S + 98, DY + 30, DY + 90, -78, -52, 1));
  const cap = [1, -1].flatMap(q => [cut(rod(-1.6, 1.6, 50, 1, 64), rod(-9, 9, 45, .1, 48)), cut(rod(-1.8, 1.8, 24, 1, 48), rod(-9, 9, 19, .1, 40)), rod(-3, 3, 7, 1, 28)].map(g => move(g, q > 0 ? d1 : d0, DY, DZ)));
  G.magazine = part().add('magazine', can, ...cap, ...[d0 + 1.5, d1 - 1.5].map(x => rod(x - 1.2, x + 1.2, dr - 2, .4, 64).translate(0, DY, DZ) as Geo)).add('steel', ...[14 + S, 88 + S].map(x => plate(poly([[x - 6, -50, 2], [x - 6, -10, 3], [x + 6, -10, 3], [x + 6, -50, 2]]), 3, .8, -42, 2)), wire([[S + 30, DY + 58, DZ - 24], [S + 32, DY + 66, DZ - 34], [S + 53, DY + 68, DZ - 37], [S + 74, DY + 66, DZ - 34], [S + 76, DY + 58, DZ - 24]], 2.2, 40)).add('dark', box(S + 9, S + 97, DY + 26, DY + 40, -77, -53, .4)).done();
  const belt = new THREE.Group(), pts: [number, number][] = [[2, 7.4], [-12.6, 7.4], [-27.2, 7.2], [-41, 4], [-52, -5], [-59, -17.6], [-63, -31.6], [-65, -46], [-66, -60.6], [-66.6, -75]];
  const link = part().add('steel', cut(rod(22, 33, 6.9, .4, 20), rod(10, 40, 6.1, .1, 18)), cut(rod(38, 44, 6.9, .4, 20), rod(30, 50, 6, .1, 18)), box(24, 42, -1.6, 1.6, 6, 7.6, .5)).done();
  for (let i = 0; i < pts.length - 1; i++) { const c = round762n(mats); c.add(link.clone()); belt.add(c); }
  const thread = (feed: number, live: boolean) => { const e = feed * feed * (3 - 2 * feed), sway = live ? Math.sin(feed * P) : 0; belt.children.forEach((c, i) => { const s = i + 1 - e, j = Math.min(pts.length - 2, Math.floor(s)), k = s - j, a = pts[j], b = pts[j + 1], hang = Math.max(0, Math.min(1, (i - 2) / 4)); c.position.set(14 + S + sway * hang * Math.sin(i * 1.7) * 2.6, a[1] + (b[1] - a[1]) * k, a[0] + (b[0] - a[0]) * k - sway * hang * 2.4 * Math.sin(i * .9 + .6)); c.rotation.x = sway * hang * .16 * Math.sin(i * 1.3); }); };
  thread(1, false); G.magazine.add(belt);

  // ── 擊發組與握把 ──
  const gr = loft(T.s([[1052, 258, 1110, 258, 13.4, 4], [1058, 284, 1109, 284, 14.4, 3.6], [1061, 308, 1109, 305, 15, 3.2], [1077, 334, 1123, 327, 15.4, 3], [1090, 360, 1135, 349, 15.8, 3], [1088, 378, 1137, 372, 15.6, 3], [1093, 390, 1131, 390, 14, 3]]), 2, 6, 48);
  const ribs: Geo[] = []; for (let i = 0; i < 14; i++) { const v = 285 + i * 7.3, m = v < 306 ? 0 : (v - 306) * .52, f = 1061 + m + (v > 360 ? (360 - v) * .5 : 0), b = Math.min(1131, 1107 + Math.max(0, v - 308) * .56) - (v > 362 ? (v - 362) * .9 : 0); ribs.push(...[1, -1].map(q => rot(box(-(b - f) * .4275, (b - f) * .4275, -1.9, 1.9, q > 0 ? 12 : -17.6, q > 0 ? 17.6 : -12, 1.2), 'z', -.05).translate(T.x((f + b) / 2), T.y(v), 0) as Geo)); }
  const guard = plate(holed(poly(T.p([[984, 254, 1], [985, 306, 10], [1000, 324, 14], [1042, 324, 14], [1064, 308, 5], [1064, 254, 1]])), poly(T.p([[992, 287, 9], [1002, 277, 9], [1040, 277, 6], [1051, 289, 8], [1050, 304, 9], [1036, 318, 9], [1005, 318, 11], [993, 304, 9]]), true)), 15, 2.4, 0, 4, 1.8);
  const cheeks = [1, -1].map(q => plate(poly(T.p([[1030, 258, 2], [1106, 258, 2], [1106, 280, 3], [1062, 284, 6], [1048, 272, 8], [1030, 267, 3]])), 4, 1.2, q * 14.4, 3, 1));
  G.grip = part().add('steel', cut(guard, box(T.x(1052), T.x(1014), -46, -20, -5, 5, .3)), plate(poly(T.p([[1100, 254, 1], [1182, 254, 1], [1182, 270, 6], [1176, 277, 6], [1112, 280, 3], [1100, 290, 2]])), 26, 2.4, 0, 4, 2), pin(T.x(1128), T.y(379), 6.4, -16.6, 16.6, 1.6, 28)).add('polymer', gr).add('magazine', ...ribs, ...cheeks, plate(poly(T.p([[1122, 262, 3], [1122, 275, 3], [1160, 273, 3], [1164, 262, 3]])), 29, 1, 0, 2)).add('steel', ...screws([[T.x(1091), T.y(271), 5], [T.x(1130), T.y(268), 4.4]], 16.8), ...screws([[T.x(1170), T.y(265), 4.6]], 14)).add('dark', pin(T.x(1128), T.y(379), 3, -17, 17, .1), ...screws([[T.x(1170), T.y(265), 2]], 14.6)).done();
  G.trigger = part().add('steel', plate(poly(T.p([[1024, 262], [1024, 282, 8], [1030, 296, 12], [1026, 306, 6], [1017, 310, 1], [1019, 313, 1.4], [1032, 307, 10], [1040, 288, 12], [1043, 278, 4], [1043, 262]])), 9, 2, 0, 4, 1.6)).done(T.x(1034), T.y(262), 0);

  // ── 槍托 ── 魚尾形：上緣後段翹起、下方鉤形缺口
  const st: Pt[] = T.p([[1306, 197, 2], [1370, 191, 40], [1402, 184, 40], [1436, 168, 40], [1466, 153, 14], [1492, 152, 12], [1508, 163, 3], [1500, 174, 8], [1481, 184, 16], [1470, 201, 16], [1469, 240, 60], [1471, 292, 30], [1480, 318, 4], [1470, 327, 5], [1454, 321, 10], [1412, 291, 12], [1396, 287, 8], [1372, 293, 3], [1367, 287, 3], [1375, 272, 10], [1372, 259, 8], [1358, 254, 6], [1306, 255, 2]]);
  G.stock = part().add('polymer', plate(poly(st), 42, 13, 0, 10, 5, 14)).add('steel', box(T.x(1312), T.x(1302), T.y(255), T.y(197), -21.4, 21.4, 2)).done();

  const pose = newPose(); pose.mode = 2; const a = assemble(INFO, G, 710, [30 + S, -34, 4]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k; G.charge.position.x -= pose.charge * TRAVEL * k; G.lid.rotation.z = -pose.lid * 1.15 * k; G.trigger.rotation.z = -pose.trigger * .16;
    G.magazine.position.z -= Math.min(1, pose.mag * 4) * 70; G.magazine.position.y -= Math.max(0, pose.mag - .2) * 325; G.magazine.visible = pose.magVisible; belt.children.forEach((c, i) => c.visible = i < pose.rounds); thread(pose.feed, pose.feed < 1);
  };
  pose.rounds = 9; update();
  return { spec: MG3, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round762n(mats, live), link: () => link.clone(), options: {},
    show: { scale: .68, center: [97, -60], round: [250, -170] }, view: { eye: () => -.325, hip: [.095, .085, .0], flip: 0 } };
}
