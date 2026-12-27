import * as THREE from 'three';
import { MG3 } from '../data/weapons';
import { alongX, box, cut, lathe, loft, move, pin, plate, poly, rod, rot, slot, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round762n, screws } from './common';
import { assemble, holed, mark, newPose, Part, sym, tracer, type Gun, type PartInfo } from './kit';

/** Rheinmetall MG3：依德軍實槍照（先做透視校正）與剖面圖描出輪廓。原點為槍管軸線；全長 1225 mm。 */
const INFO: Record<string, PartInfo> = {
  booster: { name: '槍口助退器與消焰器', note: '利用火藥氣體加速槍管後退', explode: [240, 0, 0] },
  barrel: { name: '快換槍管', note: '565 mm，由右側護門抽換', explode: [160, 0, 90] },
  shroud: { name: '散熱套', note: '沖壓鋼板，與機匣一體', explode: [80, 0, 0] },
  frontSight: { name: '準星', note: '可摺倒', explode: [80, 90, 0] },
  rearSight: { name: '切線式照門', note: '200–1200 m，前方為摺疊的高射瞄具', explode: [40, 110, 0] },
  bipod: { name: '兩腳架', note: '鋼管製，腳板前彎，可向後收折', explode: [80, -110, 0] },
  receiver: { name: '機匣', note: '沖壓鋼板點焊', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '滾柱閉鎖，開膛待擊', explode: [-40, -20, 110] },
  lid: { name: '供彈機蓋', note: '前端鉸接，內含雙向撥彈臂', explode: [0, 120, 0] },
  charge: { name: '拉柄', note: '右側，射擊時不動', explode: [0, 0, 110] },
  magazine: { name: '彈鼓與彈鏈', note: 'DM6 可散式彈鏈，掛在左側', explode: [20, -110, -60] },
  grip: { name: '擊發組與握把', note: '只有全自動', explode: [-20, -110, 0] },
  trigger: { name: '扳機', note: '釋放後方的槍機', explode: [0, -160, 0] },
  stock: { name: '魚尾形槍托', note: '內含緩衝簧', explode: [-160, 0, 0] },
};
const P = Math.PI, TRAVEL = 125, HX = 103, HY = 40, S = 0, T = tracer(75, 228, 710, -.855), F = tracer(75, 228, 771, -.855), V = tracer(75, 228, 737, -.855), K = tracer(75, 228, 723, -.855); // S：供彈口相對子彈座標的位移；F、V、K：供彈、照門、扳機護圈的描圖座標
/** 校正後實槍照座標：x 為距槍口 mm、y 為軸線上方 mm */
const M = (l: number[][]): Pt[] => l.map(([x, y, r]) => (r === undefined ? [710 - x, y] : [710 - x, y, r]) as Pt);

export function buildMG3(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x3a3c41); mats.steel.roughness = .44; mats.steel.metalness = .85; mats.polymer.color.set(0x1c1816); mats.magazine.color.set(0x565452); mats.magazine.metalness = .8; mats.magazine.roughness = .36; mats.anodized.color.set(0x3b3e44);

  // ── 助退器 ── 圓柱套筒帶環紋，前接喇叭形消焰器
  const teeth = [...Array(30)].map((_, i) => rot(box(613, 646, 22, 25.4, -1.5, 1.5, .7), 'x', i / 30 * P * 2));
  G.booster = part().add('steel', cut(lathe([[574, 21], [586, 21], [590, 23], [604, 23], [607, 21.4], [611, 23.4], [647, 23.4], [650, 20], [655, 14], [658, 11.4], [676, 12.6], [706, 15], [710, 15]], 56), rod(640, 720, 10.6, .4, 36), box(702, 715, -1.6, 1.6, -20, 20, .1)), ...teeth).add('dark', rod(638, 642, 10.5, .1, 28)).done();
  // ── 槍管 ──
  G.barrel = part().add('steel', lathe([[106, 13], [158, 13], [162, 12.4], [214, 12.4], [218, 11.6], [560, 10.6], [564, 12.4], [636, 12.4]], 48)).done();

  // ── 散熱套 ── 左側六個長孔與一個圓孔，右側為換槍管的長開口
  const x0 = 124, x1 = 583, sec = (k: number) => sym([[15 - k, -25 + k, 6], [22.6 - k, -18 + k, 7], [22.6 - k, 21 - k, 8], [14 - k, 28 - k, 6]]), us = [507, 454.5, 402, 349, 296, 243], hy = 1, hx = 549;
  let sh = alongX(holed(sec(0), new THREE.Path(sec(1.8).getPoints(10))), x0, x1, .8, 2, 10);
  sh = cut(sh, ...us.map(x => plate(slot(x, hy, 41, 19), 20, .1, -24, 1)), pin(hx, hy, 9, -34, -14, .1), plate(poly([[201, -14, 6], [201, 17, 6], [540, 17, 6], [540, -14, 6]]), 24, .1, 24, 1));
  sh = cut(sh, ...[...Array(8)].map((_, i) => rot(plate(slot(200 + i * 44, 0, 28, 10), 14, .1, 0, 1), 'x', P / 2).translate(0, -25, 0) as Geo), ...[366, 420, 474].map(x => rot(plate(slot(x, 0, 28, 9), 14, .1, 0, 1), 'x', P / 2).translate(0, 28, 0) as Geo));
  const rims = [...us.map(x => plate(holed(slot(x, hy, 45, 23), new THREE.Path(slot(x, hy, 41, 19).getPoints(10))), 1.6, .5, -22.6, 2)), plate(holed(slot(hx, hy, 22.4, 22.2), new THREE.Path(slot(hx, hy, 18.4, 18.2).getPoints(10))), 1.6, .5, -22.6, 2)];
  const door = plate(holed(poly([[135, -20, 4], [135, 20, 4], [211, 20, 4], [211, -20, 4]]), new THREE.Path(slot(173, 0, 40, 14).getPoints(8))), 3, .9, 23.4, 2);
  G.shroud = part().add('steel', sh, ...rims, door, pin(207, 0, 4, 23, 29, .8), alongX(sym([[13, -24, 6], [21, -17, 7], [21, 20, 8], [12, 27, 6]]), x1 - 4, x1 + 5, 2.6, 3, 8), plate(poly(T.p([[184, 193, 1], [184, 200, 1], [285, 200, 1], [285, 191, 1]])), 16, 1, 0, 2), plate(poly([[198, -12, 1], [198, 14, 1], [206, 14, 1], [206, -12, 1]]), 1.6, .5, -23, 2), plate(poly(F.p([[797, 209, 1], [797, 247, 1], [828, 247, 1], [828, 209, 1]])), 3, 1, -23, 2))
    .add('bolt', pin(187, 1, 4, -25, -22, 1.2)).done();

  // ── 準星、照門與高射瞄具座 ──
  G.frontSight = part().add('steel', plate(poly(T.p([[272, 198, 1], [274, 188, 2], [274, 160, 2], [277, 157, 2], [279, 148, .6], [282, 148, .6], [283, 160, 2], [283, 188, 2], [288, 198, 1]])), 7, 1.2, 0, 3, 1), pin(T.x(279), T.y(190), 3.6, -8, 8, .8), plate(poly(T.p([[280, 151, 1], [287, 150, 2], [287, 160, 2], [281, 162, 2]])), 3, .8, 0, 2, .6)).done();
  for (const m of G.frontSight.children) m.position.x += 6;
  const drum = [V.x(803), V.y(168)] as const;
  G.rearSight = part().add('steel', cut(plate(poly(V.p([[650, 197, 1], [652, 183, 2], [700, 182, 2], [806, 179, 2], [806, 197, 1]])), 20, 1.6, 0, 3, 1.4), box(V.x(790), V.x(706), 40, 60, -6.4, 6.4, .6)),
    plate(poly(M([[374, 33, 3], [376, 45, 4], [392, 48, 8], [438, 50, 8], [452, 57, 6], [464, 50, 5], [494, 48, 2], [494, 33, 1], [470, 33, 3], [440, 37, 10], [398, 31, 4]])), 15, 2.4, 0, 4, 2), pin(710 - 380, 39, 6.4, -11, 11, 1.4), pin(710 - 474, 41, 5, -10.6, 10.6, 1),
    plate(poly(V.p([[692, 174, 3], [694, 180, 2], [712, 176, 2], [800, 171, 2], [800, 164, 2], [790, 165, 2]])), 9, 1.4, 0, 3, 1.2), ...[...Array(7)].map((_, i) => box(V.x(782 - i * 10) - 1, V.x(782 - i * 10) + 1, V.y(166.4 + i * .5) - .6, V.y(166.4 + i * .5) + 1.2, -4.4, 4.4, .3)), pin(drum[0], drum[1], 7.4, -10.4, 10.4, 1.2), pin(V.x(735), V.y(185), 3.6, -11, 11, .8),
    cut(plate(poly(V.p([[790, 172, 1], [792, 158, 2], [793, 148, 1], [796, 148, 1], [798, 158, 2], [803, 168, 1]])), 15, 1, 0, 2, .8), rot(box(-60, 60, -2.7, 2.7, -2.7, 2.7, .1), 'x', P / 4).translate(V.x(795), V.y(147), 0))).done();

  // ── 兩腳架 ── 張開；每支為沖壓槽形鋼，末端帶尖爪
  const leg = (q: number) => {
    const foot = plate(poly([[-9, -272, 6], [-8, -292, 16], [2, -312, 14], [22, -330, 5], [27, -324, 5], [17, -304, 16], [10, -286, 14], [9, -272, 4]]), 24, 3, 0, 5, 2.4), spike = plate(poly([[-2, -300, 1], [-15, -328, 1], [-9, -330, 1], [8, -314, 1]]), 5, 1, 0, 2, .8);
    return [lathe([[14, 14], [18, 16], [78, 14.6], [81, 13.4], [84, 11.6], [280, 10.6], [284, 8]], 32).rotateZ(-P / 2) as Geo, foot, spike, box(-24, -8, -196, -176, -6, 6, 1.6)].map(x => move(rot(rot(x, 'z', -.09), 'x', q * -.2), 505, -42, q * 12)); };
  G.bipod = part().add('anodized', ...leg(1), ...leg(-1)).add('steel', plate(poly([[522, -24, 2], [534, -46, 5], [520, -64, 8], [494, -64, 10], [478, -48, 8], [480, -30, 4], [488, -24, 2]]), 26, 4, 0, 5, 3), pin(505, -44, 9, -24, 24, 1.6), box(480, 526, -27, -22, -15, 15, 1.4)).done();

  // ── 機匣 ── 左右鋼板、供彈口框架與後段
  let rc = plate(poly([[4, 13.7, 1], [-238, 13.7, 1], [-242, 27, 2], [-316, 27, 1], [-316, -25, 1], [103, -27.4, 2], [103, -18.8, 1], [4, -18.8, 1]]), 46, 3, 0, 4, 2.4); rc = cut(rc, box(-305, 121, -20, 60, -19.6, 19.6, 3)); rc = cut(rc, box(-270, S, 1, 11, 16, 30, .4), box(S - 60, S - 10, -60, -16, -12, 12, 1));
  const cover = box(-315, -243, 23, 27.4, -21.6, 21.6, 1);
  const feed = [box(4 + S, 104 + S, -8, -2, -40, 24, 1.4), box(4 + S, 10 + S, -30, 30, -27, 24, 1.4), box(92 + S, 130 + S, -32, 34, -27, 25, 2.4), box(4 + S, 104 + S, -32, -28, -22, 23, 1), box(8 + S, 100 + S, -4, 30, 21, 25, 1.4), plate(poly([[2, -8, 2], [2, 18, 3], [8, 24, 2], [14, 24, 2], [12, -8, 2]].map(([x, y, r]) => [x + S, y, r])), 5, 1, -37, 2), plate(poly([[90, -8, 2], [94, 24, 2], [104, 24, 2], [104, -8, 2]].map(([x, y, r]) => [x + S, y, r])), 5, 1, -37, 2)];
  const cutB = feed.map(g => cut(g, rod(-90, 140, 16.2, .1, 40)));
  const bar = move(rot(rod(-50, 50, 4.6, .8, 24), 'z', .06), S + 54, T.y(219), -45); // 供彈口外側的壓彈桿，隨機蓋掀起
  G.receiver = part().add('steel', rc, cover, ...cutB, ...[1, -1].map(q => box(-312, -2, T.y(217), T.y(212), q > 0 ? 22.4 : -24.4, q > 0 ? 24.4 : -22.4, .8)),
    box(-270, 4 + S, 12, 16, 22, 26.6, 1), box(-270, 4 + S, -4.6, -.8, 22, 26.6, 1)).add('bolt', ...[-58, -140, -223].flatMap(x => [pin(x, 1, 5.4, -25.2, -20.4, 2, 24), pin(x, 1, 5.4, 20.4, 25.2, 2, 24)])).add('dark', box(20 + S, 90 + S, -28, -9, -20, 20, 1)).done();
  G.receiver.add(mark(['MG3   Kal. 7,62 mm x 51', 'RHEINMETALL   Nr. 41 726'], 66, 11, -236, -11, -23.3, true, 34));

  // ── 槍機組 ──
  G.bolt = part().add('bolt', cut(rod(-145, -26, 15, 1.4, 40), box(-135, -49, 8, 20, -5, 5, .6)), rod(-28, -12, 11, 1, 36), ...[1, -1].map(q => rod(-26, -14, 4.4, .5, 18).translate(0, 0, q * 9)), box(-129, -59, 12, 17, -3.4, 3.4, 1)).done();

  // ── 供彈機蓋 ── 沖壓鋼板，前高後低；上方短導軌
  let lid = plate(poly(T.p([[785, 180, 3], [800, 170, 8], [930, 166, 20], [995, 168, 24], [1090, 182, 30], [1150, 190, 10], [1184, 191, 2], [1184, 212, 2], [904, 212, 1], [901, 190, 1], [785, 190, 1]])), 52, 5, 0, 6, 3.4); lid = cut(lid, plate(poly(T.p([[770, 230], [770, 184], [802, 174.5], [930, 170.5], [994, 172.5], [1089, 186.5], [1150, 194.5], [1180, 195], [1180, 230]])), 45, 0));
  G.lid = part().add('steel', lid, bar, box(S + 48, S + 60, 23, 26.6, -47, -24, 1), box(S + 48, S + 60, 6, 26, -48.4, -45, 1), plate(poly(T.p([[816, 163, 2], [816, 172, 1], [880, 172, 1], [880, 162, 2]])), 30, 1.6, 0, 3), ...[868, 960].map(u => rod(-2, 2.4, 5.4, 1.4, 24).rotateZ(P / 2).translate(T.x(u), T.y(u < 900 ? 168 : 166.6), 12) as Geo), plate(poly(T.p([[1112, 188, 1], [1122, 181, 2], [1136, 183, 2], [1142, 191, 1]])), 12, 1.4, 0, 3, 1.2), plate(poly(T.p([[1172, 194, 1], [1176, 180, 3], [1190, 180, 3], [1190, 194, 1]])), 9, 1.4, 0, 3, 1.2))
    .add('polymer', pin(T.x(1184), T.y(178), 8, -17, 17, 2, 32), ...[...Array(14)].map((_, i) => rot(box(-.9, .9, 7.4, 8.7, -13, 13, .3), 'z', i / 14 * P * 2).translate(T.x(1184), T.y(178), 0) as Geo)).done(HX, HY, 0);
  G.receiver.add(part().add('steel', pin(HX, HY, 5, -30, 30, 1), ...[1, -1].map(q => plate(poly([[HX - 7, 24, 1], [HX - 5, 45, 5], [HX + 6, 45, 5], [HX + 8, 24, 1]]), 3, .9, q * 28.4, 2))).done());

  // ── 拉柄 ──
  G.charge = part().add('steel', box(-34 + S, S, 2, 10.4, 18, 25, 1), plate(poly([[-30 + S, 0, 3], [-30 + S, 13, 3], [-8 + S, 13, 3], [-8 + S, 0, 3]]), 5, 1.2, 27, 3), loft([[-26, 6, -12, 6, 5, 2.2], [-27, 6, -11, 6, 6.4, 2.2], [-28, 6, -10, 6, 7.6, 2.2], [-25, 6, -13, 6, 5, 2.2]].map((s, i) => [s[0] + S, 28 + i * 9, s[2] + S, 28 + i * 9, s[4], s[5]] as never), 2, 5, 30).rotateX(P / 2).translate(0, 6.6, 0) as Geo).done();

  // ── 彈箱與彈鏈 ──
  const DY = T.y(336), DZ = -46, d0 = F.x(974), d1 = F.x(856), dr = 62.6, groove = (u: number): [number, number][] => [[F.x(u + 3), dr], [F.x(u + 2), dr - 2], [F.x(u - 2), dr - 2], [F.x(u - 3), dr]];
  const can = cut(lathe([[d0, 20], [d0, dr - 3], [d0 + 1, dr - .6], [d0 + 3, dr], ...groove(943), ...groove(917), ...groove(891), [d1 - 3, dr], [d1 - 1, dr - .6], [d1, dr - 3], [d1, 20]], 72).translate(0, DY, DZ), box(S + 8, S + 98, DY + 30, DY + 90, -78, -52, 1));
  const cap = [1, -1].flatMap(q => [cut(rod(-1.6, 1.6, 50, 1, 64), rod(-9, 9, 45, .1, 48)), cut(rod(-1.8, 1.8, 24, 1, 48), rod(-9, 9, 19, .1, 40)), rod(-3, 3, 7, 1, 28)].map(g => move(g, q > 0 ? d1 : d0, DY, DZ)));
  G.magazine = part().add('magazine', can, ...cap, ...[d0 + 1.5, d1 - 1.5].map(x => rod(x - 1.2, x + 1.2, dr - 2, .4, 64).translate(0, DY, DZ) as Geo)).add('steel', ...[14 + S, 88 + S].map(x => plate(poly([[x - 6, -50, 2], [x - 6, -10, 3], [x + 6, -10, 3], [x + 6, -50, 2]]), 3, .8, -42, 2)), wire([[S + 30, DY + 58, DZ - 24], [S + 32, DY + 66, DZ - 34], [S + 53, DY + 68, DZ - 37], [S + 74, DY + 66, DZ - 34], [S + 76, DY + 58, DZ - 24]], 2.2, 40)).add('dark', box(S + 9, S + 97, DY + 26, DY + 40, -77, -53, .4)).done();
  const belt = new THREE.Group(), pts: [number, number][] = [[2, 7.4], [-12.6, 7.4], [-27.2, 7.2], [-41, 4], [-52, -5], [-59, -17.6], [-63, -31.6], [-65, -46], [-66, -60.6], [-66.6, -75]];
  const link = part().add('steel', cut(rod(22, 33, 6.9, .4, 20), rod(10, 40, 6.1, .1, 18)), cut(rod(38, 44, 6.9, .4, 20), rod(30, 50, 6, .1, 18)), box(24, 42, -1.6, 1.6, 6, 7.6, .5)).done();
  for (let i = 0; i < pts.length - 1; i++) { const c = round762n(mats); c.add(link.clone()); belt.add(c); }
  const thread = (feed: number, live: boolean) => { const e = feed * feed * (3 - 2 * feed), sway = live ? Math.sin(feed * P) : 0; belt.children.forEach((c, i) => { const s = i + 1 - e, j = Math.min(pts.length - 2, Math.floor(s)), k = s - j, a = pts[j], b = pts[j + 1], hang = Math.max(0, Math.min(1, (i - 2) / 4)); c.position.set(14 + S + sway * hang * Math.sin(i * 1.7) * 2.6, a[1] + (b[1] - a[1]) * k, a[0] + (b[0] - a[0]) * k - sway * hang * 2.4 * Math.sin(i * .9 + .6)); c.rotation.x = sway * hang * .16 * Math.sin(i * 1.3); }); };
  thread(1, false); G.magazine.add(belt);

  // ── 擊發組與握把 ──
  const gf = (y: number) => 710 - (833 + Math.max(0, -y - 52) * .37), gb = (y: number) => 710 - (874 + Math.max(0, -y - 58) * .37);
  const gr = loft([[-26, 13.4, 4], [-52, 13.8, 3.6], [-70, 14.4, 3.2], [-90, 14.8, 3], [-110, 15, 3], [-130, 15.2, 3], [-141, 14.4, 3]].map(([y, w, e]) => [gf(y), y, gb(y) + (y < -135 ? 5 : 0), y, w, e]), 2, 6, 48);
  const ribs: Geo[] = []; for (let i = 0; i < 19; i++) { const y = -58 - i * 4.2; ribs.push(...[1, -1].map(q => box(gb(y) + 11, gf(y) - 3, y - 1.25, y + 1.25, q > 0 ? 12 : -16.6, q > 0 ? 16.6 : -12, .9))); }
  const panel = [1, -1].map(q => plate(poly([[gb(-54) + 9, -54, 2], [gb(-138) + 9, -138, 3], [gf(-138) - 2, -138, 3], [gf(-54) - 2, -54, 2]]), 3, 1, q * 14.2, 3, .9));
  const guard = plate(holed(poly(K.p([[984, 254, 1], [985, 306, 10], [1000, 324, 14], [1042, 324, 14], [1064, 308, 5], [1064, 254, 1]])), poly(K.p([[992, 287, 9], [1002, 277, 9], [1040, 277, 6], [1051, 289, 8], [1050, 304, 9], [1036, 318, 9], [1005, 318, 11], [993, 304, 9]]), true)), 15, 2.4, 0, 4, 1.8);
  const cheeks = [1, -1].map(q => plate(poly(M([[805, -27, 2], [868, -27, 2], [868, -50, 3], [836, -52, 4], [828, -42, 6], [805, -36, 3]])), 4, 1.2, q * 14.4, 3, 1));
  G.grip = part().add('steel', cut(guard, box(K.x(1052), K.x(1014), -46, -20, -5, 5, .3)), plate(poly(M([[866, -22, 1], [936, -22, 1], [936, -36, 6], [930, -43, 6], [884, -45, 4], [872, -54, 3]])), 26, 2.4, 0, 4, 2), pin(710 - 893, -133, 6, -16.6, 16.6, 1.6, 28)).add('polymer', gr, ...ribs).add('polymer', ...panel).add('steel', ...cheeks, plate(poly(M([[884, -28, 3], [884, -39, 3], [914, -38, 3], [918, -28, 3]])), 29, 1, 0, 2)).add('steel', ...screws([[710 - 856, -70, 4.6], [710 - 877, -127, 4.6]], 16.4), ...screws([[710 - 925, -32, 4.6]], 14)).add('dark', pin(710 - 893, -133, 2.8, -17, 17, .1), ...screws([[710 - 925, -32, 2]], 14.6)).done();
  G.trigger = part().add('steel', plate(poly(K.p([[1024, 262], [1024, 282, 8], [1030, 296, 12], [1026, 306, 6], [1017, 310, 1], [1019, 313, 1.4], [1032, 307, 10], [1040, 288, 12], [1043, 278, 4], [1043, 262]])), 9, 2, 0, 4, 1.6)).done(K.x(1034), K.y(262), 0);

  // ── 槍托 ── 魚尾形：上緣後段翹起、下方鉤形缺口
  const st: Pt[] = M([[1022, 28, 2], [1078, 30, 40], [1112, 38, 40], [1150, 56, 40], [1178, 68, 16], [1204, 71, 10], [1217, 62, 7], [1207, 49, 14], [1193, 28, 30], [1188, 0, 60], [1190, -46, 40], [1196, -86, 5], [1188, -94, 6], [1168, -86, 14], [1138, -66, 20], [1116, -60, 8], [1101, -66, 4], [1095, -60, 4], [1102, -46, 10], [1095, -33, 12], [1074, -27, 12], [1022, -26, 2]]);
  const pad = (y: number) => 710 - (y > 20 ? 1190 + (y - 20) * .55 : y > -10 ? 1188.6 : 1188.6 + (-10 - y) * .085), grooves: Geo[] = []; for (let i = 0; i < 24; i++) { const y = 46 - i * 5.2; grooves.push(box(pad(y) - 1.6, pad(y) + 5, y - 1.3, y + 1.3, -14, 14, .8)); }
  G.stock = part().add('polymer', plate(poly(st), 42, 13, 0, 10, 5, 14)).add('rubber', ...grooves).add('steel', box(-316, -308, -25, 27, -21.4, 21.4, 2), box(-352, -314, -31, -26, -9, 9, 2)).done();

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
