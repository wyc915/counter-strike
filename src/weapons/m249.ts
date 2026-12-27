import * as THREE from 'three';
import { M249 } from '../data/weapons';
import { alongX, band, box, circle, cut, lathe, loft, wire, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round556, sym, type Gun, type PartInfo } from './kit';

/** M249：依左右側面照描出輪廓。原點為槍管軸線；槍管 465 mm、全長 1035 mm、固定式塑膠槍托。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '可快換槍管', note: '465 mm，過熱時整支更換', explode: [230, 30, 0] },
  handle: { name: '提把', note: '換槍管與搬運用', explode: [230, 120, 0] },
  frontSight: { name: '準星座', note: '圓形護圈', explode: [230, 90, 0] },
  shield: { name: '隔熱罩', note: '打孔鋼板，擋住槍管熱氣流', explode: [230, 60, 0] },
  gas: { name: '導氣管與活塞', note: '長行程導氣，開膛待擊', explode: [230, -50, 0] },
  handguard: { name: '護木', note: '聚合物', explode: [120, -90, 0] },
  bipod: { name: '兩腳架', note: '收折於護木下方', explode: [230, -120, 0] },
  receiver: { name: '機匣', note: '鋼板沖壓鉚接', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '開膛待擊，扣扳機才往前', explode: [-20, 60, 0] },
  lid: { name: '供彈機蓋', note: '前端鉸接，換彈鏈時掀開', explode: [-20, 110, 0] },
  rearSight: { name: '覘孔照門', note: '可調距離與風偏', explode: [-20, 170, 0] },
  charge: { name: '拉柄', note: '位於右側，射擊時不動', explode: [0, 0, 80] },
  magazine: { name: '200 發彈箱與彈鏈', note: '可散式金屬彈鏈', explode: [20, -110, 0] },
  lower: { name: '擊發組與握把', note: '只有全自動', explode: [-60, -80, 0] },
  trigger: { name: '扳機', note: '釋放後方的槍機', explode: [-30, -140, 0] },
  stock: { name: '聚合物槍托', note: '內含緩衝器', explode: [-160, 0, 0] },
};
const P = Math.PI, TRAVEL = 118, HX = -30, HY = 27, SY = 50;

export function buildM249(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x343535); mats.steel.metalness = .55; mats.dark.color.set(0x0c0c0d); mats.olive.color.set(0x24372a); mats.polymer.color.set(0x131415); mats.bolt.color.set(0x3a3a3b); mats.steel.roughness = .5;

  // ── 槍管 ──
  const flutes: Geo[] = []; for (let i = 0; i < 6; i++) flutes.push(rot(box(438, 455, 5, 14, -1.6, 1.6, .6), 'x', i * P / 3));
  const hider = cut(cut(lathe([[429, 7.4], [434, 8], [452, 9.6], [461, 10.4], [462, 9.6]], 40), rod(434, 480, 5.6, .1, 28)), ...flutes);
  G.barrel = part().add('steel', cut(lathe([[-28, 13], [18, 13], [20, 11], [200, 10.4], [256, 9.6], [258, 8.9], [404, 8], [405, 9], [430, 9]], 44), rod(300, 440, 2.85, .1, 16)), hider).add('dark', rod(300, 436, 2.8, .1, 12)).done();

  // ── 提把 ── 桿在右側，不擋瞄準線
  const grip0 = loft([[71, 79, 74, 90, 9, 2], [66, 72, 72, 93, 10.4, 2], [52, 75, 58, 96.4, 10.6, 2], [42, 79.6, 47, 98, 9.6, 2], [30, 81, 36, 102, 10.6, 2], [18, 86, 23, 104, 9.6, 2], [4, 87, 10, 108, 10.6, 2], [-10, 91, -4, 111, 10.4, 2], [-16, 95, -11, 110, 9, 2]], 3, 5, 36);
 // 樞軸在右側，可向側面放倒
  G.handle = part().add('steel', rod(-21, 11, 6.6, 1, 28).translate(0, 32, 14), rod(-16, -13, 7.4, .5, 28).translate(0, 32, 14), wire([[8, 32, 14], [46, 32, 14], [60, 36, 13.4], [67, 50, 10], [70, 74, 3]], 4, 70)).add('polymer', grip0.translate(-4, -3, 0)).done(0, 32, 14);
  const collar = [cut(rod(-14, 12, 17, 1.4, 40), rod(-40, 40, 12, .1, 36), box(-40, 40, -30, -3, -30, 30, .1)), plate(poly([[-13, 11, 1], [-13, 31, 4], [-1, 31, 4], [4, 15, 5], [11, 12, 1]]), 9, 1.4, 13, 3)];

  G.barrel.add(part().add('steel', ...collar).done());

  // ── 隔熱罩 ── 罩在槍管上方，兩排長圓孔
  let sh = alongX(holed(sym([[20.5, -3], [20.5, 8, 9], [13, 21.5, 9]]), new THREE.Path(sym([[18.6, -4.5], [18.6, 7.6, 8], [12, 19.6, 8]]).getPoints(12))), 24, 206, .5, 2, 10); sh = cut(sh, box(0, 230, -20, -1, -30, 30, .1), ...[...Array(8)].flatMap((_, i) => [1, -1].map(q => move(rot(plate(slot(0, 0, 13, 6.4), 14, .1, 0, 1), 'x', -q * .72), 40 + i * 21.5, 15.4, q * 16.4))), ...[...Array(7)].map((_, i) => rot(plate(slot(0, 0, 12, 6), 16, .1, 0, 1), 'x', P / 2).translate(50.7 + i * 21.5, 21, 0)));
  G.shield = part().add('steel', sh, box(205, 224, 10.6, 12.4, -6, 6, .5), rot(box(-14, 14, -.9, .9, -6, 6, .4), 'z', -.36).translate(211, 16, 0)).done();

  // ── 準星座 ──
  const tower = loft([[242, 44, 257, 44, 6, 4], [239, 36, 257, 36, 6.6, 4], [233, 27, 257, 27, 7.4, 4], [230, 10, 256, 10, 9, 4], [231, -16, 254, -16, 8, 4], [231, -30, 254, -30, 8, 4]], 1, 4, 36);
  const hood = cut(alongX(holed(circle(11.4, 0, SY), new THREE.Path(circle(9.4, 0, SY).getPoints(30))), 243, 257, .8, 2, 20), box(230, 270, SY + 8, SY + 20, -3, 3, .4));
  G.frontSight = part().add('steel', cut(tower, rod(200, 300, 8.7, .1, 30)), hood, rod(226, 257, 12, 1, 40), move(rod(222, 257, 13, 1.2, 40), 0, -30, 0), box(249, 251, 40, SY, -1, 1, .15), pin(246, 25, 4.4, -8.6, 8.6, .8), pin(236, 0, 2, -12.6, 12.6, .4)).done();

  // ── 導氣管 ──
  const knob = move(cut(rod(262, 284, 15, 1.4, 40), ...[...Array(8)].map((_, i) => rot(box(268, 290, 12.6, 18, -2.2, 2.2, .6), 'x', i * P / 4))), 0, -30, 0);
  G.gas = part().add('steel', move(rod(0, 224, 9.4, .6, 32), 0, -30, 0), knob, move(rod(250, 264, 9, 1, 24), 0, -30, 0)).done();

  // ── 護木 ── 平滑塑膠，前段弧形上收
  let hg = plate(poly([[-28, -1, 4], [128, -1, 5], [160, -4, 10], [166, -16, 6], [150, -22, 8], [124, -24, 12], [106, -40, 12], [102, -72, 6], [92, -79, 5], [-28, -81, 5]]), 50, 7, 0, 5, 6, 10);
  hg = cut(hg, box(-60, 116, -90, -62, -18, 18, 1)); hg = cut(hg, rod(-60, 200, 14.4, .1, 40)); hg = cut(hg, move(rod(-60, 200, 10.4, .1, 32), 0, -30, 0));
  const hr = [1, -1].flatMap(q => [[-15, 122], [-29, 100], [-43, 92], [-57, 90]].map(([y, x1]) => plate(slot((x1 - 14) / 2, y, x1 + 16, 6.6), 3.6, 1.6, q * 25, 3)));
  G.handguard = part().add('polymer', hg, ...hr).add('steel', ...[1, -1].map(q => move(rot(new THREE.TorusGeometry(9, 3.4, 12, 30), 'z', 0), 126, -40, q * 13)), pin(126, -40, 4, -14, 14, .6)).done();

  // ── 兩腳架 ── 收折在護木兩側下方
  const leg = (q: number) => { const c = cut(box(-20, 214, -8, 8, -6.4, 6.4, 1.6), box(-12, 196, -9, 6, -4.4, 4.4, .6), ...[20, 78, 136].map(x => plate(slot(x, 1, 22, 6), 20, .1, 0, 1))); return [c, box(-8, 190, -4, 4.6, -3.4, 3.4, 1), box(-6, 10, -11, -5, -3.4, 3.4, 1), plate(poly([[-20, 10, 3], [-33, 6, 5], [-35, -13, 5], [-26, -18, 5], [-16, -10, 4]]), 15, 2, 0, 3)].map(g => move(rot(g, 'z', .012), 0, -72, q * 9.4)); };
  const yoke = cut(plate(poly([[196, -13, 3], [226, -13, 3], [226, -46, 3], [232, -60, 5], [226, -80, 6], [204, -80, 6], [198, -60, 4]]), 34, 2.4, 0, 3), move(rod(180, 240, 9.7, .1, 30), 0, -30, 0), box(190, 236, -90, -56, -3, 3, .2), plate(slot(212, -30, 9, 20), 60, .2, 0, 1));
  G.bipod = part().add('steel', yoke, move(rod(224, 233, 13.4, 1.4, 36), 0, -30, 0), pin(212, -69, 5.6, -20.6, 20.6, 1), ...leg(1), ...leg(-1)).done();

  // ── 機匣 ── 沖壓鋼板，兩側有鉚釘
  let rec = alongX(sym([[18.4, -44, 2], [18.4, 16, 2], [16.4, 19.6, 2]]), -306, -25, .8, 2, 6); rec = cut(rec, box(-296, 0, -40, 40, -16.4, 16.4, 1)); rec = cut(rec, box(-136, -40, -60, -35, -14, 14, 1));
  const rear = cut(plate(poly([[-300, 19.6], [-326, 23, 2], [-303.6, -55, 2], [-296, -55]]), 36.8, 1.4, 0, 2), box(-298, -280, -40, 17, -16.4, 16.4, .4));
  const skirt = [1, -1].map(q => plate(poly([[-304, -42], [-304, -65, 3], [-150, -65, 4], [-130, -52, 6], [-28, -52, 3], [-28, -42]]), 4, .8, q * 17.4, 2));
  // 機匣前段：延伸到腳架，托住槍管與導氣管
  let fore = alongX(sym([[15.6, -47, 4], [15.6, 0, 2]]), -28, 199, 1, 2, 6); fore = cut(fore, rod(-60, 230, 13.6, .1, 40), move(rod(-60, 230, 10, .1, 32), 0, -30, 0), box(-60, 230, 2, 20, -8, 8, .1), plate(poly([[142, -50], [146, -38, 5], [172, -38, 5], [178, -50]]), 60, .1, 0, 1), ...[176, 152].map(x => pin(x, -6, x > 160 ? 4 : 2.6, -30, 30, .1)));
  const foreD = [1, -1].flatMap(q => [plate(poly([[166, 4, 2], [166, -46, 5], [198, -46, 5], [198, 4, 4], [186, 7, 3]]), 3, 1, q * 16.6, 2), pin(176, -6, 6.4, q > 0 ? 17 : -20, q > 0 ? 20 : -17, .8), pin(176, -36, 5, q > 0 ? 17 : -19.6, q > 0 ? 19.6 : -17, .8), pin(186, -36, 2.4, q > 0 ? 17 : -19.6, q > 0 ? 19.6 : -17, .5)]);
  // 右側：拉柄滑軌與機蓋側板；左側：沖壓補強
  const side = (q: number, x0: number, x1: number, y0: number, y1: number, d: number, r0 = .8) => box(x0, x1, y0, y1, q > 0 ? 17 : -17 - d, q > 0 ? 17 + d : -17, r0);
  const railsR = [side(1, -282, -30, 3, 10.4, 5.4, 1.2), side(1, -282, -30, -17, -12, 4.6, 1), side(1, -282, -272, -12, 3, 4.4)];
  const coverR = [1, -1].map(q => plate(poly([[-284, 10.6, 1], [-284, 18, 2], [-229, 29, 4], [-211, 30, 4], [-196, 21, 4], [-180, 20.4, 4], [-168, 30, 4], [-153, 30, 4], [-138, 15, 3], [-138, 10.6, 1]]), 2.4, .8, q * 23, 3));
  const studs = [1, -1].flatMap(q => [-222, -161].flatMap(x => [plate(slot(x, 22, 13, 6), 2, .7, q * 24.6, 3), pin(x, 22, 2.2, q > 0 ? 25 : -26.8, q > 0 ? 26.8 : -25, .5)]));
  const trun = [1, -1].flatMap(q => [plate(poly([[-309, 9, 2], [-283, 9, 2], [-283, -18, 2], [-280, -22, 2], [-280, -62, 4], [-298, -62, 4], [-302, -50, 2]]), 3.4, 1, q * 20, 3), ...[[-299, -1, 4], [-288, -1, 4.6], [-288, -34, 4], [-290, -53, 5]].map(([x, y, r0]) => pin(x, y, r0, q > 0 ? 21 : -23.6, q > 0 ? 23.6 : -21, .9)), wire([[-284, -22, q * 22.6], [-268, -21, q * 23.4], [-262, -30, q * 23.4], [-268, -40, q * 23.4], [-280, -36, q * 22.6]], 1.5, 40)]);
  const rivets: Geo[] = []; for (const q of [1, -1]) for (const [x, y] of [[-256, -31], [-228, -31], [-200, -31], [-172, -31], [-146, -31], [-226, -54], [-186, -48], [-186, -59]]) rivets.push(pin(x, y, x === -226 ? 5 : 2.6, q > 0 ? 17 : -20.6, q > 0 ? 20.6 : -17, .8, 20));
  const tray = [box(-137, -44, 13, 18.6, -38, 18, 1), box(-137, -133, 4, 24, -37, -17, 1), box(-48, -44, 4, 24, -37, -17, 1)];
  const port = [plate(poly([[-131, -18, 2], [-131, -30, 6], [-124, -38, 5], [-46, -38, 5], [-35, -31, 5], [-35, -18, 2]]), 3, 1, 20, 3), ...[[-24, .13], [-26, -.2]].map(([y, a]) => rot(plate(slot(0, 0, 62, 3.4), 2, .8, 21.4, 2), 'z', a).translate(-88, y, 0)), rod(-128, -40, 2.4, .5, 14).translate(0, -40, 20)], slotR = box(-271, -31, -12, 3, 17.6, 18.9, .1), slotL = box(-282, -140, -14, -11, -19, -17.6, .1);
  const railL = [side(-1, -282, -140, -11, 9, 2.4, 1.6), side(-1, -282, -140, -40, -16, 1.6, 1.4)], front = [1, -1].flatMap(q => [plate(poly([[-42, 14, 3], [-24, 14, 3], [-22, -44, 3], [-30, -54, 6], [-42, -46, 4]]), 3.6, 1, q * 19.6, 3), pin(-31, -24, 4, q > 0 ? 20 : -23, q > 0 ? 23 : -20, .8)]);
  G.receiver = part().add('steel', rec, rear, ...skirt, ...rivets, ...tray, ...port, ...railsR, ...railL, ...trun, ...front, fore, ...foreD, pin(-136, -57, 5.4, -20.4, 20.4, 1)).add('dark', slotR, slotL).done();
  G.receiver.add(mark(['M249', 'CAL 5.56mm  FN 194327'], 58, 12, -232, -1, -19.7, true, 44));
  G.bolt = part().add('bolt', rod(-92, -28, 9.6, .8, 32), box(-150, -40, -36, -9, -9, 9, 2), box(-130, -60, -12, 8, -7, 7, 2)).done();

  // ── 供彈機蓋 ── 前端鉸接
  const lid = alongX(sym([[23, 20, 2], [23, 27, 4], [15, 34.6, 4]]), -308, -64, 1.6, 3, 8), lidF = loft([[-64, 21, -64, 34.6, 21, 5], [-46, 21, -46, 33, 18, 5], [-24, 21, -24, 31, 15, 5]], 1.2, 4, 36);
  G.lid = part().add('steel', lidF, ...coverR, ...studs, plate(poly([[-48, 26], [-46, 40, 3], [-34, 35, 4], [-26, 26]]), 30, 1.2, 0, 2), cut(lid, box(-300, -72, 10, 30, -12, 12, 1)), rail(-238, -67).translate(0, 49, 0), box(-238, -67, 33, 42, -7, 7, 1), ...[1, -1].map(q => plate(poly([[-60, 28], [-62, 46, 2], [-56, 51, 2], [-46, 40, 4], [-34, 36, 3], [-30, 28]]), 5, 1, q * 11, 2)), pin(HX, HY, 4, -18, 18, .8), ...[1, -1].map(q => box(-300, -288, 16, 28, q > 0 ? 22 : -27, q > 0 ? 27 : -22, 1.6)), plate(slot(-262, 28, 36, 5), 48, .8)).done(HX, HY, 0);

  // ── 照門 ── 護翼圓弧後緣
  const wing = [1, -1].map(q => plate(holed(poly([[-240, 33], [-240, 42, 3], [-255, 60, 10], [-280, 64, 14], [-301, 50, 16], [-301, 33]]), new THREE.Path(circle(8.4, -271, SY).getPoints(20))), 3, .9, q * 13.4, 2));
  const plateR = cut(rod(-273, -269.6, 7.2, .8, 32).translate(0, SY, 0), rod(-290, -260, 4.1, .1, 28).translate(0, SY, 0)), sightStem = box(-273.4, -269.4, 34, 44.6, -4.6, 4.6, .8);
  G.rearSight = part().add('steel', ...wing, box(-300, -241, 33, 38, -14.8, 14.8, 1), plateR, sightStem, pin(-253, 44, 4.4, 12, 19, .8), pin(-290, 38, 2.4, -17, 17, .5)).done();

  // ── 拉柄 ──
  G.charge = part().add('steel', box(-128, -60, -5, 1, 20, 24, 1.6), box(-138, -124, -11, 2, 18, 24.4, 2), loft([[-68, -7, -68, 3, 24, 2.6], [-60, -13, -60, 2.4, 25, 2.6], [-46, -12.6, -46, 2, 25, 2.6], [-32, -11, -32, 0, 24, 2.6]].map(q => q as never), 1.5, 5, 32).scale(1, 1, .32).translate(0, 0, 27), box(-54, -40, -10, 0, 30, 41, 3)).done();

  // ── 彈箱與彈鏈 ── 彈鏈由左側進入供彈盤
  let boxG = plate(poly([[-130, -57, 9], [-126, -206, 16], [-120, -214, 14], [-50, -216, 16], [-44, -206, 14], [-47, -57, 9]]), 76, 7, -10, 4, 4, 10);
  boxG = cut(boxG, box(-119, -57, -70, -40, -45, -20, 1));
  const ribsB = [1, -1].flatMap(q => [plate(holed(poly([[-121, -70, 7], [-117, -205, 9], [-54, -207, 9], [-56, -70, 7]]), poly([[-118, -73, 5], [-114, -202, 7], [-57, -204, 7], [-59, -73, 5]], true)), 2.4, .9, -10 + q * 37, 2)]);
  G.magazine = part().add('olive', boxG, ...ribsB, ...[1, -1].flatMap(q => [[-88, -82], [-88, -196]].map(([x, y]) => pin(x, y, 4, -10 + q * 38 - 1, -10 + q * 38 + 1.4, .6))), box(-100, -70, -57, -52.4, 4, 20, 1.2)).done();
  const belt = new THREE.Group(), pts: [number, number][] = [[-2, 14], [-12.4, 14], [-22.8, 14], [-33, 12.6], [-41, 6.4], [-44, -3.4], [-43.4, -13.8], [-41, -24], [-38, -34], [-34.6, -43.8], [-31.6, -53.8], [-30, -64], [-29.4, -74.6]];
  const link = part().add('steel', cut(rod(12, 22, 5.4, .4, 20), rod(8, 26, 4.8, .1, 18)), box(13, 21, -1.4, 1.4, 4.6, 6.6, .5)).done();
  // 彈鏈沿路徑排列；每打一發整條往供彈盤前進一節，末端由彈箱補上
  for (let i = 0; i < pts.length - 1; i++) { const c = round556(mats); c.add(link.clone()); belt.add(c); }
  const thread = (feed: number, live: boolean) => { const e = feed * feed * (3 - 2 * feed), sway = live ? Math.sin(feed * Math.PI) : 0; belt.children.forEach((c, i) => { const s = i + 1 - e, j = Math.min(pts.length - 2, Math.floor(s)), k = s - j, a = pts[j], b = pts[j + 1], hang = Math.max(0, Math.min(1, (i - 2) / 4)); c.position.set(-116 + sway * hang * Math.sin(i * 1.7) * 2.4, a[1] + (b[1] - a[1]) * k + 9.6, a[0] + (b[0] - a[0]) * k - sway * hang * 2.2 * Math.sin(i * .9 + .6)); c.rotation.x = sway * hang * .16 * Math.sin(i * 1.3); }); };
  thread(1, false);
  G.magazine.add(belt); G.magazine.add(mark(['200 CARTRIDGES', '5.56 MM  LINKED'], 44, 12, -87, -120, -48.4, true, 60, '#c9c08a'));

  // ── 擊發組與握把 ──
  const house = plate(poly([[-298, -46], [-298, -69, 3], [-196, -71, 3], [-140, -69, 4], [-132, -46]]), 30, 2, 0, 3);
  const guard = band([[-191, -66], [-191.5, -95, 7], [-173, -104, 8], [-150, -103, 8], [-138, -94, 8], [-134, -78, 6], [-138, -66]], 9, 3.4);
  const gr = loft([[-192, -66, -252, -66, 14, 4], [-192, -78, -245, -76, 14.6, 3.2], [-196, -90, -241.6, -88, 15, 2.8], [-202, -106, -251, -103, 15.6, 2.7], [-211, -128, -265.6, -126, 16, 2.7], [-217.6, -148, -278, -146, 16.2, 2.7], [-218.6, -166, -282, -154, 16, 2.8]], 2, 6, 44);
  const gg: Geo[] = []; for (let i = 0; i < 7; i++) { const y = -103 - i * 6.8, c = -226.6 - i * 3.5; gg.push(...[1, -1].map(q => move(rot(box(-19, 17, -1.7, 1.7, q > 0 ? 11 : -17.2, q > 0 ? 17.2 : -11, 1.2), 'z', .1), c, y, 0))); }
  G.lower = part().add('steel', cut(house, box(-190, -156, -80, -40, -4.8, 4.8, .3)), guard, pin(-206, -58, 4, -17.4, 17.4, .8), pin(-286, -58, 4, -20.8, 20.8, .8)).add('polymer', gr, ...gg).done();
  G.trigger = part().add('steel', plate(poly([[-160, -62], [-168, -78, 6], [-172, -86, 6], [-165, -98, 1], [-168, -99, 1], [-178, -88, 6], [-182, -76, 6], [-182, -62]]), 8, 1.6, 0, 4)).done(-171, -64, 0);

  // ── 槍托 ──
  const st = loft([[-326, 17.4, -303.6, -55, 17.6, 4], [-352, 3, -343, -57, 16.6, 3.4], [-385, -10.6, -380, -60, 16, 3], [-420, -18, -416, -66.6, 16.4, 3], [-440, -21, -432, -77, 17, 3], [-450, -18, -434, -92, 17.6, 3], [-460, -9.6, -439, -107, 18.4, 3], [-474, 2.4, -462, -109.4, 19, 3], [-505, 5.6, -503, -112, 20, 3.2], [-546, 9, -546, -115, 21, 3.4]], .8, 6, 52);
  G.stock = part().add('polymer', st).add('steel', plate(poly([[-543, 10], [-566, 13, 5], [-573, 2, 6], [-566, -40, 30], [-561, -80, 20], [-557, -116, 4], [-543, -116]]), 44, 3.4, 0, 4), wire([[-553, 6, 0], [-560, 14, 0], [-556, 22, 0], [-546, 22, 0], [-542, 14, 0], [-549, 6, 0]], 1.8, 40)).add('rubber', ...[...Array(17)].map((_, i) => box(-(557.4 + 14 * ((i * 7 + 6) / 116) ** 1.6), -553, -110 + i * 6.6, -106.4 + i * 6.6, -19, 19, .5))).done();

  const pose = newPose(); pose.mode = 2; const a = assemble(INFO, G, 463, [-88, -28, 24]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k;
    G.charge.position.x -= pose.charge * TRAVEL * k; G.lid.rotation.z = -pose.lid * 1.08 * k; G.rearSight.visible = true;
    // 照門裝在機蓋上，跟著掀開
    const q = -pose.lid * 1.08 * k; G.rearSight.rotation.z = q; if (q) { G.rearSight.position.x += HX - (HX * Math.cos(q) - HY * Math.sin(q)); G.rearSight.position.y += HY - (HX * Math.sin(q) + HY * Math.cos(q)); }
    G.handle.rotation.x = pose.fold * 1.85; G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.z -= Math.min(1, pose.mag * 4) * 75; G.magazine.position.y -= Math.max(0, pose.mag - .2) * 325; G.magazine.visible = pose.magVisible; belt.children.forEach((c, i) => c.visible = i < pose.rounds); thread(pose.feed, pose.feed < 1);
  };
  pose.rounds = 12; update();
  return { spec: M249, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), link: () => link.clone(), options: {},
    show: { scale: .82, center: [-55, -55], round: [120, -190] }, view: { eye: () => -.45, hip: [.085, .08, .04], flip: 0 } };
}
