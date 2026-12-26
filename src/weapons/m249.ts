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
  mats.steel.color.set(0x2c2d2d); mats.steel.metalness = .6; mats.polymer.color.set(0x131415); mats.bolt.color.set(0x3a3a3b); mats.steel.roughness = .5;

  // ── 槍管 ──
  const flutes: Geo[] = []; for (let i = 0; i < 6; i++) flutes.push(rot(box(438, 455, 5, 14, -1.6, 1.6, .6), 'x', i * P / 3));
  const hider = cut(cut(lathe([[429, 7.4], [434, 8], [452, 9.6], [461, 10.4], [462, 9.6]], 40), rod(434, 480, 5.6, .1, 28)), ...flutes);
  G.barrel = part().add('steel', cut(lathe([[-28, 13], [18, 13], [20, 10.4], [200, 9.8], [256, 9], [258, 8], [404, 7.6], [405, 8.4], [430, 8.4]], 44), rod(300, 440, 2.85, .1, 16)), hider).add('dark', rod(300, 436, 2.8, .1, 12)).done();

  // ── 提把 ── 桿在右側，不擋瞄準線
  const grip0 = loft([[71, 79, 74, 90, 9, 2], [66, 72, 72, 93, 10.4, 2], [52, 75, 58, 96.4, 10.6, 2], [42, 79.6, 47, 98, 9.6, 2], [30, 81, 36, 102, 10.6, 2], [18, 86, 23, 104, 9.6, 2], [4, 87, 10, 108, 10.6, 2], [-10, 91, -4, 111, 10.4, 2], [-16, 95, -11, 110, 9, 2]], 3, 5, 36);
  G.handle = part().add('steel', box(-21, 10, 12, 37, 9, 17, 2), wire([[2, 31, 14], [44, 32, 14], [60, 37, 13], [68, 52, 9], [68, 82, 2]], 3.6, 60)).add('polymer', grip0.translate(-4, -3, 0)).done();

  // ── 準星座 ──
  const tower = loft([[242, 44, 257, 44, 6, 4], [239, 36, 257, 36, 6.6, 4], [233, 27, 257, 27, 7.4, 4], [230, 10, 256, 10, 9, 4], [231, -16, 254, -16, 8, 4], [231, -30, 254, -30, 8, 4]], 1, 4, 36);
  const hood = cut(alongX(holed(circle(11.4, 0, SY), new THREE.Path(circle(9.4, 0, SY).getPoints(30))), 243, 257, .8, 2, 20), box(230, 270, SY + 8, SY + 20, -3, 3, .4));
  G.frontSight = part().add('steel', cut(tower, rod(200, 300, 8.7, .1, 30)), hood, rod(226, 257, 12, 1, 40), move(rod(222, 257, 13, 1.2, 40), 0, -30, 0), box(249, 251, 40, SY, -1, 1, .15), pin(246, 25, 4.4, -8.6, 8.6, .8), pin(236, 0, 2, -12.6, 12.6, .4)).done();

  // ── 導氣管 ──
  const knob = move(cut(rod(262, 284, 15, 1.4, 40), ...[...Array(8)].map((_, i) => rot(box(268, 290, 12.6, 18, -2.2, 2.2, .6), 'x', i * P / 4))), 0, -30, 0);
  G.gas = part().add('steel', move(rod(0, 224, 9.4, .6, 32), 0, -30, 0), knob, move(rod(250, 264, 9, 1, 24), 0, -30, 0)).done();

  // ── 護木 ── 平滑塑膠，前段弧形上收
  let hg = plate(poly([[-28, -1, 4], [128, -1, 5], [160, -4, 10], [166, -16, 6], [150, -22, 8], [124, -24, 12], [106, -40, 12], [102, -72, 6], [92, -79, 5], [-28, -81, 5]]), 50, 7, 0, 5, 6, 10);
  hg = cut(hg, rod(-60, 200, 14.4, .1, 40)); hg = cut(hg, move(rod(-60, 200, 10.4, .1, 32), 0, -30, 0));
  const hr = [1, -1].flatMap(q => [[-16, 96], [-31, 82], [-46, 82], [-61, 82]].map(([y, x1]) => plate(slot((x1 - 14) / 2, y, x1 + 16, 7), 3, 1.3, q * 25, 3)));
  G.handguard = part().add('polymer', hg, ...hr).add('steel', ...[1, -1].map(q => move(rot(new THREE.TorusGeometry(9, 3.4, 12, 30), 'z', 0), 126, -40, q * 13)), pin(126, -40, 4, -14, 14, .6)).done();

  // ── 兩腳架 ── 收折在護木兩側下方
  const legs = [1, -1].flatMap(q => [move(rot(rod(-222, 0, 4.6, .8, 20), 'z', .03), 208, -64, q * 18), move(rot(box(-120, -10, -5, 3, -4.6, 4.6, 1.6), 'z', .03), 208, -64, q * 18), move(rot(box(-242, -226, -14, 10, -6, 6, 3), 'z', .1), 212, -52, q * 18)]);
  G.bipod = part().add('steel', cut(box(193, 222, -52, -13, -13, 13, 3), move(rod(180, 240, 9.6, .1, 30), 0, -30, 0)), box(194, 216, -74, -46, -23, 23, 3), pin(205, -58, 5, -25.4, 25.4, 1), ...legs).done();

  // ── 機匣 ── 沖壓鋼板，兩側有鉚釘
  let rec = alongX(sym([[18.4, -44, 2], [18.4, 16, 2], [16.4, 19.6, 2]]), -306, -25, .8, 2, 6); rec = cut(rec, box(-296, 0, -40, 40, -16.4, 16.4, 1)); rec = cut(rec, box(-136, -40, -60, -35, -14, 14, 1));
  const rear = cut(plate(poly([[-300, 19.6], [-326, 23, 2], [-303.6, -55, 2], [-296, -55]]), 36.8, 1.4, 0, 2), box(-298, -280, -40, 17, -16.4, 16.4, .4));
  const skirt = [1, -1].map(q => plate(poly([[-304, -42], [-304, -65, 3], [-150, -65, 4], [-130, -52, 6], [-28, -52, 3], [-28, -42]]), 4, .8, q * 17.4, 2));
  const coverR = plate(poly([[-280, 0, 3], [-268, 13, 4], [-200, 17.6, 2], [-150, 17.6, 2], [-138, 8, 3], [-146, 4, 3], [-262, -2, 3]]), 3, .9, 19.4, 2);
  const rivets: Geo[] = []; for (const q of [1, -1]) for (const [x, y] of [[-294, 10], [-294, -30], [-262, 8], [-230, -36], [-200, 8], [-176, -36], [-150, -30], [-34, -34], [-240, -56], [-190, -56]]) rivets.push(pin(x, y, 2.8, q > 0 ? 17 : -19.8, q > 0 ? 19.8 : -17, .7, 18));
  const tray = [box(-137, -44, 13, 18.6, -38, 18, 1), box(-137, -133, 4, 24, -37, -17, 1), box(-48, -44, 4, 24, -37, -17, 1)];
  const port = plate(poly([[-134, -15, 2], [-134, -38, 4], [-40, -38, 4], [-40, -15, 2]]), 2.6, .8, 19.4, 2), slotR = box(-184, -30, -2, 2, 18, 18.8, .1);
  const press = [1, -1].flatMap(q => [plate(slot(-222, -12, 130, 9), 2, .9, q * 18.6, 2)]);
  G.receiver = part().add('steel', rec, rear, ...skirt, ...rivets, ...tray, port, coverR, ...press, pin(-136, -26, 3.4, 18, 22, .8), pin(-38, -58, 5, -20.6, 20.6, 1), box(-28, -12, -43, 13, -15, 15, 2), box(-190, -28, 5, 8, 18, 22, .8), box(-190, -28, -8, -5, 18, 22, .8)).add('dark', slotR).done();
  G.receiver.add(mark(['M249', 'CAL 5.56mm  FN 194327'], 58, 12, -238, 3, -18.8, true, 44));
  G.bolt = part().add('bolt', rod(-92, -28, 9.6, .8, 32), box(-150, -40, -36, -9, -9, 9, 2), box(-130, -60, -12, 8, -7, 7, 2)).done();

  // ── 供彈機蓋 ── 前端鉸接
  const lid = alongX(sym([[23, 20, 2], [23, 27, 4], [15, 34.6, 4]]), -308, -64, 1.6, 3, 8), front = loft([[-64, 21, -64, 34.6, 21, 5], [-46, 21, -46, 33, 18, 5], [-24, 21, -24, 31, 15, 5]], 1.2, 4, 36);
  G.lid = part().add('steel', front, cut(lid, box(-300, -72, 10, 30, -12, 12, 1)), rail(-238, -67).translate(0, 49, 0), box(-238, -67, 33, 42, -7, 7, 1), ...[1, -1].map(q => plate(poly([[-60, 28], [-62, 46, 2], [-56, 51, 2], [-46, 40, 4], [-34, 36, 3], [-30, 28]]), 5, 1, q * 11, 2)), pin(HX, HY, 4, -18, 18, .8), ...[1, -1].map(q => box(-300, -288, 16, 28, q > 0 ? 22 : -27, q > 0 ? 27 : -22, 1.6)), plate(slot(-262, 28, 36, 5), 48, .8)).done(HX, HY, 0);

  // ── 照門 ── 護翼圓弧後緣
  const wing = [1, -1].map(q => plate(holed(poly([[-240, 33], [-240, 42, 3], [-255, 60, 10], [-280, 64, 14], [-301, 50, 16], [-301, 33]]), new THREE.Path(circle(8.4, -271, SY).getPoints(20))), 3, .9, q * 13.4, 2));
  const plateR = cut(box(-273, -269.6, 34, 58, -8.6, 8.6, 1), rod(-290, -260, 1.7, .1, 24).translate(0, SY, 0));
  G.rearSight = part().add('steel', ...wing, box(-300, -241, 33, 38, -14.8, 14.8, 1), plateR, pin(-253, 44, 4.4, 12, 19, .8), pin(-290, 38, 2.4, -17, 17, .5)).done();

  // ── 拉柄 ──
  G.charge = part().add('steel', box(-66, -26, -3, 3, 19.2, 23, 1), move(rod(-54, -26, 6.4, 1, 24), 0, -1, 27), move(rot(lathe([[0, 3.4], [6, 3.6], [9, 6], [16, 7], [21, 5.6], [23, 2]], 24), 'y', -P / 2), -58, -3, 20)).done();

  // ── 彈箱與彈鏈 ── 彈鏈由左側進入供彈盤
  let boxG = plate(poly([[-128, -55, 8], [-124, -210, 12], [-46, -213, 12], [-49, -55, 8]]), 74, 5, -10, 4, 4, 10);
  boxG = cut(boxG, box(-119, -57, -70, -40, -45, -20, 1));
  const ribsB = [1, -1].flatMap(q => [plate(holed(poly([[-118, -76, 5], [-115, -200, 6], [-56, -202, 6], [-58, -76, 5]]), poly([[-114, -80, 4], [-111, -196, 5], [-60, -198, 5], [-62, -80, 4]], true)), 2.4, .9, -10 + q * 37, 2)]);
  G.magazine = part().add('olive', boxG, ...ribsB, box(-100, -70, -57, -52.4, 4, 20, 1.2)).done();
  const belt = new THREE.Group(), pts: [number, number][] = [[-2, 14], [-12.4, 14], [-22.8, 14], [-33, 12.6], [-41, 6.4], [-44, -3.4], [-43.4, -13.8], [-41, -24], [-38, -34], [-34.6, -43.8], [-31.6, -53.8], [-30, -64]];
  const link = part().add('steel', cut(rod(12, 22, 5.4, .4, 20), rod(8, 26, 4.8, .1, 18)), box(13, 21, -1.4, 1.4, 4.6, 6.6, .5)).done();
  for (const [z, y] of pts) { const c = round556(mats); c.position.set(-116, y + 9.6, z); c.add(link.clone()); belt.add(c); }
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
  const hollow = [1, -1].map(q => plate(poly([[-462, -20, 8], [-478, -12, 8], [-534, -8, 6], [-534, -98, 6], [-470, -94, 8], [-452, -76, 10]]), 3, 1.2, q * 19.6, 2));
  G.stock = part().add('polymer', st, ...hollow).add('steel', plate(poly([[-543, 10], [-566, 13, 5], [-573, 2, 6], [-566, -40, 30], [-561, -80, 20], [-557, -116, 4], [-543, -116]]), 44, 3.4, 0, 4), wire([[-553, 6, 0], [-560, 14, 0], [-556, 22, 0], [-546, 22, 0], [-542, 14, 0], [-549, 6, 0]], 1.8, 40)).add('rubber', ...[...Array(17)].map((_, i) => box(-(557.4 + 14 * ((i * 7 + 6) / 116) ** 1.6), -553, -110 + i * 6.6, -106.4 + i * 6.6, -19, 19, .5))).done();

  const pose = newPose(); pose.mode = 2; const a = assemble(INFO, G, 463, [-88, -28, 24]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k;
    G.charge.position.x -= pose.charge * TRAVEL * k; G.lid.rotation.z = -pose.lid * 1.25 * k; G.rearSight.visible = true;
    // 照門裝在機蓋上，跟著掀開
    const q = -pose.lid * 1.25 * k; G.rearSight.rotation.z = q; if (q) { G.rearSight.position.x += HX - (HX * Math.cos(q) - HY * Math.sin(q)); G.rearSight.position.y += HY - (HX * Math.sin(q) + HY * Math.cos(q)); }
    G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.z -= Math.min(1, pose.mag * 4) * 75; G.magazine.position.y -= Math.max(0, pose.mag - .2) * 325; G.magazine.visible = pose.magVisible; belt.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  pose.rounds = 12; update();
  return { spec: M249, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), options: {},
    show: { scale: .82, center: [-55, -55], round: [120, -190] }, view: { eye: () => -.36, hip: [.085, .08, .04], flip: 0, flash: 1.1 } };
}
