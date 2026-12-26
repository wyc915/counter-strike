import * as THREE from 'three';
import { M249 } from '../data/weapons';
import { alongX, box, circle, cut, lathe, move, pin, plate, poly, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round556, sym, type Gun, type PartInfo } from './kit';

/** M249：原點在膛室後端的槍管軸線。槍管 465 mm、全長 1035 mm、瞄準基線 490 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '可快換槍管', note: '465 mm，過熱時整支更換', explode: [230, 30, 0] },
  handle: { name: '提把', note: '換槍管與搬運用，倒向右側', explode: [230, 120, 0] },
  frontSight: { name: '準星座', note: '圓形護圈', explode: [230, 90, 0] },
  gas: { name: '導氣管與活塞', note: '長行程導氣，開膛待擊', explode: [230, -50, 0] },
  handguard: { name: '護木', note: '聚合物', explode: [120, -90, 0] },
  bipod: { name: '兩腳架', note: '收折於護木下方', explode: [230, -120, 0] },
  receiver: { name: '機匣', note: '鋼板沖壓鉚接', explode: [0, 0, 0] },
  lid: { name: '供彈機蓋', note: '前端鉸接，換彈鏈時掀開', explode: [-20, 110, 0] },
  rearSight: { name: '覘孔照門', note: '可調距離與風偏', explode: [-20, 170, 0] },
  charge: { name: '拉柄', note: '位於右側，射擊時不動', explode: [0, 0, 80] },
  magazine: { name: '200 發彈箱與彈鏈', note: '可散式金屬彈鏈', explode: [20, -110, 0] },
  lower: { name: '擊發組與握把', note: '只有全自動', explode: [-60, -80, 0] },
  trigger: { name: '扳機', note: '釋放後方的槍機', explode: [-30, -140, 0] },
  stock: { name: '聚合物槍托', note: '內含緩衝器', explode: [-160, 0, 0] },
};
const P = Math.PI, TRAVEL = 118, HX = -2, HY = 33;

export function buildM249(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x262729); mats.steel.roughness = .5;

  // ── 槍管 ──
  const flutes: Geo[] = []; for (let i = 0; i < 6; i++) flutes.push(rot(box(438, 456, 6, 14, -1.7, 1.7, .6), 'x', i * P / 3));
  const hider = cut(cut(lathe([[424, 9.4], [426, 11], [460, 11], [462, 10]], 40), rod(434, 480, 6, .1, 28)), ...flutes);
  G.barrel = part().add('steel', cut(lathe([[-3, 13], [26, 13], [28, 10.6], [200, 10.2], [202, 9.2], [430, 8.4]], 44), rod(300, 440, 2.85, .1, 16)), hider).add('dark', rod(300, 436, 2.8, .1, 12)).done();
  const shield = cut(alongX(poly([[-15, 6, 2], [-15, 13, 6], [-7, 19, 5], [7, 19, 5], [15, 13, 6], [15, 6, 2]]), 34, 196, 1, 2, 8), rod(20, 210, 13.4, .1, 32));
  const holes: Geo[] = []; for (let i = 0; i < 6; i++) holes.push(move(rot(plate(slot(56 + i * 24, 0, 15, 6), 14, 0), 'x', P / 2), 0, 18, 0));
  G.barrel.add(part().add('polymer', cut(shield, ...holes)).done());

  // ── 提把 ──
  const H = (g: Geo) => rot(g, 'x', .95); // 倒向右側，讓開瞄準線
  G.handle = part().add('steel', H(box(12, 24, 8, 58, -3.5, 3.5, 1.4))).add('polymer', H(move(rod(16, 128, 9.6, 3, 32), 0, 62, 0)), ...[0, 1, 2, 3, 4].map(i => H(move(rod(34 + i * 18, 40 + i * 18, 10.4, .8, 32), 0, 62, 0)))).done();

  // ── 準星座 ── x=300，與照門相距 490 mm
  const tower = plate(poly([[286, -34, 3], [286, 10, 3], [294, 26, 5], [295, 54, 3], [306, 54, 3], [308, 24, 5], [316, 10, 3], [316, -34, 3]]), 14, 1.6, 0, 3);
  const hood = cut(alongX(holed(circle(12, 0, 66), new THREE.Path(circle(9.6, 0, 66).getPoints(28))), 292, 308, .8, 2, 18), box(280, 320, 74, 90, -3, 3, .4));
  G.frontSight = part().add('steel', cut(tower, rod(270, 330, 8.4, .1, 30)), hood, rod(284, 318, 13, 1, 40), move(rod(282, 320, 13.4, 1.2, 40), 0, -28, 0), box(299, 301, 52, 68, -1, 1, .15)).done();

  // ── 導氣 ──
  G.gas = part().add('steel', move(rod(4, 296, 10, .6, 36), 0, -28, 0), move(lathe([[316, 10], [332, 10], [336, 7], [342, 7]], 32), 0, -28, 0)).done();

  // ── 護木 ──
  let hg = alongX(sym([[11, -58, 7], [22, -48, 10], [24.5, -26, 9], [23, -5, 5], [15, -1, 2]]), 8, 214, 3, 4, 10);
  hg = cut(hg, move(rod(-10, 230, 13, .1, 32), 0, -28, 0)); hg = cut(hg, rod(-10, 230, 14.6, .1, 32));
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) hg = cut(hg, plate(slot(38 + i * 18, -29, 4.4, 32), 3.2, .5, s * 25, 1));
  G.handguard = part().add('polymer', hg).done();

  // ── 兩腳架 ── 向後收折
  const legs = [1, -1].flatMap(s => [move(rod(20, 262, 5.4, .8, 24), 0, -62, s * 15), move(rod(8, 120, 6.8, .8, 24), 0, -62, s * 15), move(rot(box(-3, 3, -13, 13, -9, 9, 1.4), 'z', 0), 6, -64, s * 15)]);
  G.bipod = part().add('steel', ...legs, box(254, 280, -66, -40, -21, 21, 3), cut(rod(256, 278, 16, 1, 36).translate(0, -28, 0), rod(250, 290, 10.2, .1, 32).translate(0, -28, 0))).done();

  // ── 機匣 ──
  let rec = alongX(sym([[17, -42, 3], [19.6, -36, 3], [19.6, 14, 2], [18, 19, 1.5]]), -296, 0, 1.4, 3, 8);
  rec = cut(rec, box(-288, 8, -38, 14, -16, 16, 1)); rec = cut(rec, box(-104, -8, 10, 24, -13, 13, 1));
  rec = cut(rec, box(-92, -38, -14, 6, 10, 30, 1.6)); rec = cut(rec, box(-210, -30, -26, -21, 12, 30, .8)); // 拋殼口與拉柄滑槽（右側）
  const tray = cut(box(-112, -4, 18, 21, -30, 26, .8), box(-84, -14, 14, 26, -7, 7, 1));
  const rails = [1, -1].map(s => plate(poly([[-290, -30, 2], [-290, -34, 2], [-14, -34, 2], [-14, -30, 2]]), 2.4, .8, s * 20.4, 2));
  const rivets: Geo[] = []; for (const [x, y] of [[-14, 6], [-14, -22], [-126, 8], [-160, 8], [-196, 8], [-240, 8], [-280, 8], [-280, -22], [-240, -22]]) rivets.push(pin(x, y, 2.8, -20.8, 20.8, .7, 18));
  const trunnion = alongX(sym([[18, -46, 4], [20.6, -36, 4], [20.6, 10, 4], [14, 20, 4]]), -30, 8, 1.6, 3), magwell = plate(poly([[-104, -20, 2], [-98, -58, 3], [-66, -62, 3], [-58, -26, 2]]), 5, 1, -22.5, 2);
  G.receiver = part().add('steel', rec, tray, ...rails, ...rivets, cut(trunnion, rod(-40, 20, 13.2, .1, 32)), magwell).add('dark', box(-286, -110, 6, 12, -15, 15, .5)).add('bolt', box(-128, -30, -12, 9, -8, 10, 3)).done();
  G.receiver.add(mark(['M249  CAL 5.56 MM', 'U.S. PROPERTY   117642'], 74, 13, -200, -8, -19.8, true, 42));

  // ── 供彈機蓋 ──
  let lid = plate(poly([[2, 31, 2], [6, 38, 3], [-8, 47, 6], [-150, 48, 6], [-214, 42, 10], [-218, 21, 2], [-116, 21, 2], [-112, 32, 2]]), 42, 4, 0, 5);
  lid = cut(lid, box(-104, -10, 20, 34, -14, 14, 1));
  const lr = [-40, -62, -84].map(x => box(x - 4, x + 4, 46, 49.4, -15, 15, 1.4)), latch = [1, -1].map(s => box(-212, -196, 24, 33, s > 0 ? 20 : -24, s > 0 ? 24 : -20, 1.4));
  G.lid = part().add('steel', lid, ...lr, ...latch, pin(HX, HY, 4.4, -22.5, 22.5, .8)).done(HX, HY, 0);

  // ── 照門 ── x=-190
  const peep = cut(plate(poly([[-7, 50, 1], [-6, 71.5, 4], [6, 71.5, 4], [7, 50, 1]]), 3, .5), pin(0, 66, 2.6, -9, 9, .1, 28));
  G.rearSight = part().add('steel', box(-206, -166, 44, 52, -13, 13, 1.4), move(rot(peep, 'y', P / 2), -190, 0, 0), ...[1, -1].map(s => plate(poly([[-202, 48], [-200, 61, 4], [-182, 61, 4], [-172, 50]]), 2.4, .6, s * 11.8, 2)), pin(-176, 50, 5, 12, 19, .8, 28)).done();

  G.charge = part().add('steel', box(-64, -50, -26.6, -20.4, 14, 26, 1), move(rot(rod(22, 52, 5.6, 1.2, 24), 'y', -P / 2), -56, -23.5, 0)).done();

  // ── 擊發組 ──
  const house = plate(poly([[-168, -36], [-168, -50, 3], [-262, -56, 8], [-290, -46, 6], [-290, -36]]), 32, 2.4, 0, 3);
  const guard = plate(poly([[-164, -46], [-164, -76, 8], [-172, -86, 7], [-216, -86, 8], [-228, -72, 6], [-228, -50], [-223, -50], [-222, -70, 6], [-214, -82, 6], [-174, -82, 6], [-168, -74, 6], [-168, -46]]), 15, 1.2, 0, 3);
  const grip = cut(plate(poly([[-218, -34, 2], [-222, -56, 12], [-230, -80, 16], [-240, -120, 14], [-246, -148, 6], [-284, -142, 8], [-280, -118, 14], [-272, -86, 24], [-266, -66, 16], [-284, -48, 8], [-286, -34, 2]]), 32, 10, 0, 8, 5, 12), box(-300, -200, -50, 0, -30, 30, .1));
  const gr: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 11; i++) gr.push(box(-270 - i * .9, -246 - i * .9, -94 - i * 4, -92.4 - i * 4, s > 0 ? 15.4 : -16.8, s > 0 ? 16.8 : -15.4, .4));
  G.lower = part().add('steel', house, guard, pin(-236, -46, 4, -20, 20, 1)).add('polymer', grip, ...gr).done();
  G.trigger = part().add('steel', plate(poly([[-192, -48], [-193, -60, 6], [-198, -68, 6], [-193, -78, 1.8], [-196.6, -79.4, 1.8], [-204, -68, 6], [-202, -56, 5], [-204, -48]]), 9, 1.8, 0, 4)).done(-198, -46, 0);

  // ── 槍托 ──
  const st = plate(poly([[-290, 17, 4], [-290, -46, 4], [-330, -44, 20], [-400, -52, 40], [-520, -104, 14], [-566, -112, 5], [-566, 16, 6], [-520, 18, 20]]), 42, 9, 0, 8, 7, 12);
  const win = plate(poly([[-352, -14, 8], [-352, -34, 8], [-404, -40, 16], [-500, -80, 12], [-500, -14, 10]]), 7, 1.6, 0, 2), sides = [1, -1].map(s => move(win.clone(), 0, 0, s * 22.6));
  G.stock = part().add('polymer', cut(st, ...sides)).add('rubber', plate(poly([[-564, 17, 4], [-564, -113, 4], [-573, -112, 4], [-573, 16, 4]]), 41, 2.4, 0, 4)).add('steel', box(-298, -284, -44, 17, -20.4, 20.4, 2)).done();

  // ── 彈箱與彈鏈 ──
  let bx = plate(poly([[-134, -46, 6], [-136, -150, 10], [14, -150, 10], [12, -46, 6]]), 84, 5, -16, 6);
  for (const x of [-100, -61, -22]) bx = cut(bx, plate(slot(x, -100, 24, 72), 4, 1, -59.5, 2), plate(slot(x, -100, 24, 72), 4, 1, 27.5, 2));
  G.magazine = part().add('polymer', bx, box(-118, -4, -48, -42, -50, 10, 2), box(-92, -30, -44, -36, -34, -14, 2)).done();
  const belt = new THREE.Group(), pts: [number, number][] = []; // (z, y)：由彈箱沿左側往上進入供彈盤
  for (let i = 0; i < 12; i++) { const s = i * 10.6; if (s < 30) pts.push([-s, 27]); else if (s < 58) { const a = (s - 30) / 18; pts.push([-30 - 18 * Math.sin(Math.min(a, P / 2)), 27 - 18 * (1 - Math.cos(Math.min(a, P / 2)))]); } else pts.push([-48, 9 - (s - 58)]); }
  const link = part().add('steel', cut(rod(12, 22, 5.6, .4, 20), rod(8, 26, 4.8, .1, 18)), box(13, 21, -1.4, 1.4, 4.6, 7.4, .5)).done();
  for (const [z, y] of pts) { const c = round556(mats); c.position.set(-76, y, z); const l = link.clone(); c.add(l); belt.add(c); }
  G.magazine.add(belt);

  const pose = newPose(); pose.mode = 2; const a = assemble(INFO, G, 468, [-64, -4, 24]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.receiver.children.forEach(m => { if ((m as THREE.Mesh).material === mats.bolt) m.position.x = -pose.bolt * TRAVEL * k; });
    G.charge.position.x -= pose.charge * TRAVEL * k; G.lid.rotation.z = -pose.lid * 1.25 * k; G.rearSight.visible = true;
    // 照門裝在機蓋上，跟著掀開
    const q = -pose.lid * 1.25 * k; G.rearSight.rotation.z = q; if (q) { G.rearSight.position.x += HX - (HX * Math.cos(q) - HY * Math.sin(q)); G.rearSight.position.y += HY - (HX * Math.sin(q) + HY * Math.cos(q)); }
    G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.y -= pose.mag * 260; G.magazine.position.z -= pose.mag * 60; G.magazine.visible = pose.magVisible; belt.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  pose.rounds = 12; update();
  return { spec: M249, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), options: {},
    show: { scale: .82, center: [-55, -40], round: [120, -170] }, view: { eye: () => -.3, hip: [.085, .08, .04], flip: 0, flash: 1.1 } };
}
