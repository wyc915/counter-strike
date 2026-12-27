import * as THREE from 'three';
import { MG3 } from '../data/weapons';
import { alongX, band, box, cut, lathe, loft, move, pin, plate, poly, rod, rot, slot, smooth2, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round762n, screws } from './common';
import { assemble, holed, mark, newPose, Part, sym, type Gun, type PartInfo } from './kit';

/** Rheinmetall MG3：依左側照描出輪廓。原點為槍管軸線；槍管 565 mm、全長 1225 mm。 */
const INFO: Record<string, PartInfo> = {
  booster: { name: '槍口助退器與消焰器', note: '利用火藥氣體加速槍管後退', explode: [240, 0, 0] },
  barrel: { name: '快換槍管', note: '565 mm，由右側護門抽換', explode: [160, 0, 90] },
  shroud: { name: '散熱套', note: '沖壓鋼板，與機匣一體', explode: [80, 0, 0] },
  frontSight: { name: '準星', note: '可摺倒', explode: [80, 90, 0] },
  rearSight: { name: '切線式照門', note: '200–1200 m', explode: [40, 110, 0] },
  bipod: { name: '兩腳架', note: '向後收折', explode: [80, -110, 0] },
  receiver: { name: '機匣', note: '沖壓鋼板點焊', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '滾柱閉鎖，開膛待擊', explode: [-40, -20, 110] },
  lid: { name: '供彈機蓋', note: '前端鉸接，內含雙向撥彈臂', explode: [0, 120, 0] },
  charge: { name: '拉柄', note: '右側，射擊時不動', explode: [0, 0, 110] },
  magazine: { name: '120 發彈箱與彈鏈', note: 'DM6 可散式彈鏈，由左側進入', explode: [20, -110, -60] },
  grip: { name: '擊發組與握把', note: '只有全自動', explode: [-20, -110, 0] },
  trigger: { name: '扳機', note: '釋放後方的槍機', explode: [0, -160, 0] },
  stock: { name: '聚合物槍托', note: '內含緩衝簧', explode: [-160, 0, 0] },
};
const P = Math.PI, TRAVEL = 150, HX = 84, HY = 40;

export function buildMG3(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x2b2c2d); mats.steel.roughness = .5; mats.polymer.color.set(0x141516); mats.olive.color.set(0x2f3b28);

  // ── 助退器 ──
  const kn = [...Array(24)].map((_, i) => rot(box(531, 553, 25.4, 27.6, -1.6, 1.6, .5), 'x', i * P / 12));
  G.booster = part().add('steel', cut(lathe([[512, 26], [516, 28.6], [526, 28.6], [529, 26], [555, 26], [560, 22], [566, 17], [580, 16.4], [596, 19.6], [600, 19.6]], 52), rod(566, 620, 13, .4, 36)), ...kn, ...[0, 1, 2, 3].map(i => rot(box(574, 600, 15.6, 20.4, -1.3, 1.3, .4), 'x', i * P / 2 + P / 4))).add('dark', rod(565, 567, 12.9, .1, 28), rod(567, 568, 4, .1, 16)).done();
  // ── 槍管 ──
  G.barrel = part().add('steel', lathe([[6, 16], [60, 16], [64, 14.4], [110, 14.4], [114, 12.8], [470, 11], [474, 13.4], [520, 13.4]], 48)).done();

  // ── 散熱套 ── 左側六個長孔，右側為換槍管的長開口
  const sec = (k: number) => sym([[16 - k, -34 + k, 6], [25 - k, -24 + k, 8], [25.6 - k, 16 - k, 9], [15 - k, 29 - k, 8]]);
  let sh = alongX(holed(sec(0), new THREE.Path(sec(1.8).getPoints(10))), 98, 516, .8, 2, 10);
  sh = cut(sh, ...[228, 276, 322, 367, 411, 453].map(x => plate(slot(x, -3, 34, 21), 20, .1, -25, 1)), plate(slot(486, -3, 14, 18), 20, .1, -25, 1), plate(poly([[176, -17, 6], [176, 16, 6], [478, 16, 6], [478, -17, 6]]), 24, .1, 26, 1));
  sh = cut(sh, ...[212, 250, 288, 326, 364, 402, 440].map(x => rot(plate(slot(x, 0, 24, 10), 14, .1, 0, 1), 'x', P / 2).translate(0, -34, 0) as Geo), ...[330, 372, 414].map(x => rot(plate(slot(x, 0, 24, 10), 14, .1, 0, 1), 'x', P / 2).translate(0, 29, 0) as Geo));
  const rims = [228, 276, 322, 367, 411, 453].map(x => plate(holed(slot(x, -3, 38, 25), new THREE.Path(slot(x, -3, 34, 21).getPoints(10))), 1.6, .5, -25.6, 2));
  const door = plate(holed(poly([[112, -22, 4], [112, 20, 4], [186, 20, 4], [186, -22, 4]]), new THREE.Path(slot(148, -1, 40, 14).getPoints(8))), 3, .9, 26.6, 2);
  G.shroud = part().add('steel', sh, ...rims, door, pin(182, -1, 4, 26, 32, .8), ...screws([[176, -5, 4.6]], 25), box(462, 512, 26, 33, -11, 11, 2), box(150, 196, -39, -32, -9, 9, 2), plate(poly([[190, -33, 2], [196, -39, 3], [212, -39, 3], [218, -33, 2]]), 22, 1.4, 0, 2)).done();

  // ── 照門與準星 ──
  G.frontSight = part().add('steel', plate(poly([[463, 31, 2], [465, 44, 3], [471, 50, 4], [471, 74, 2], [475, 83.4, .6], [478, 83.4, .6], [480, 70, 3], [480, 42, 3], [484, 31, 2]]), 7, 1.4, 0, 3), pin(473, 38, 4, -9, 9, .8)).done();
  const leaf = cut(plate(poly([[106, 48, 2], [106, 74, 3], [104, 84, 2], [120, 84, 2], [120, 78, 2], [115, 72, 3], [118, 48, 2]]), 17, 1.2, 0, 3), rot(box(90, 130, -4, 4, -4, 4, .1), 'x', P / 4).translate(0, 83.6, 0));
  G.rearSight = part().add('steel', cut(plate(poly([[104, 28, 1], [104, 52, 3], [298, 48, 4], [310, 40, 3], [312, 34, 3], [300, 28, 1]]), 20, 2, 0, 3), box(122, 290, 40, 60, -6.6, 6.6, 1)), leaf, rot(box(112, 196, 49, 53, -6, 6, 1), 'z', -.05).translate(0, 8, 0), box(158, 172, 46, 58, -11, 11, 2), pin(192, 46, 6, -12.6, 12.6, 1), pin(217, 42, 4.6, -11.8, 11.8, .8), plate(poly([[224, 48, 2], [232, 57, 3], [240, 52, 3], [246, 47, 2]]), 12, 1, 0, 2), pin(306, 41, 4.6, -11, 11, .8)).done();

  // ── 兩腳架 ── 向後收在散熱套下
  const leg = (q: number) => [move(rot(alongX(poly([[-6, -7, 3], [-6, 7, 3], [6, 7, 3], [6, -7, 3]]), 190, 440, 1.6, 3), 'z', .03), 0, -66, q * 15), move(rot(plate(poly([[150, -12, 4], [168, 6, 5], [198, 6, 4], [198, -7, 4], [172, -8, 6], [160, -16, 4]]), 24, 2, 0, 3), 'z', .03), 0, -66, q * 15)];
  G.bipod = part().add('steel', ...leg(1), ...leg(-1), plate(poly([[414, -36, 6], [420, -30, 4], [462, -30, 5], [476, -44, 8], [470, -66, 8], [446, -76, 10], [420, -66, 8], [410, -52, 6]]), 30, 4, 0, 5), pin(438, -56, 8, -24, 24, 1.4)).done();

  // ── 機匣 ──
  const body = (k: number) => poly([[-362 + k * 6, 36 - k, 2], [-362 + k * 6, -46 + k, 3], [-150, -42 + k, 6], [-60, -42 + k, 4], [8, -39 + k, 3], [14, -36 + k, 2], [14, 30 - k, 2], [-250, 33 - k, 2]]);
  let rc = plate(body(0), 46, 3, 0, 4); rc = cut(rc, box(-352, 40, -34, 60, -19.6, 19.6, 3)); rc = cut(rc, box(-206, 0, 1, 11, 16, 30, .4), box(-60, -10, -60, -30, -12, 12, 1));
  const feed = [box(4, 104, -8, -2, -40, 24, 1.4), box(4, 10, -36, 30, -27, 24, 1.4), box(92, 110, -38, 30, -27, 25, 2.4), box(4, 104, -38, -34, -22, 23, 1), box(8, 100, -4, 30, 21, 25, 1.4), plate(poly([[2, -8, 2], [2, 18, 3], [8, 24, 2], [14, 24, 2], [12, -8, 2]]), 5, 1, -37, 2), plate(poly([[90, -8, 2], [94, 24, 2], [104, 24, 2], [104, -8, 2]]), 5, 1, -37, 2)];
  const cutB = feed.map(g => cut(g, rod(-20, 130, 16.2, .1, 40)));
  G.receiver = part().add('steel', box(-354, -262, 29, 33.4, -21.6, 21.6, 1.2), rc, ...cutB, ...screws([[-265, -3, 5], [-168, -3, 5], [-78, -3, 5]], 22.8), ...[1, -1].flatMap(q => [box(-352, -30, -40, -36, q > 0 ? 22.4 : -24.4, q > 0 ? 24.4 : -22.4, .8), box(-330, -20, 25, 28.6, q > 0 ? 22 : -24, q > 0 ? 24 : -22, .8)]),
    box(-210, 4, 12.6, 16.6, 22, 27, 1), box(-210, 4, -5.6, -1.6, 22, 27, 1), plate(poly([[-376, -44, 2], [-370, -52, 3], [-330, -52, 3], [-318, -46, 2]]), 26, 1.4, 0, 3), plate(poly([[-268, -46, 2], [-262, -58, 5], [-226, -58, 5], [-218, -46, 2]]), 30, 2, 0, 3)).add('dark', box(20, 90, -33, -9, -20, 20, 1)).done();
  G.receiver.add(mark(['MG3   Kal. 7,62 mm x 51', 'RHEINMETALL   Nr. 41 726'], 80, 14, -300, -18, -23.2, true, 34));

  // ── 槍機組 ──
  G.bolt = part().add('bolt', cut(rod(-190, -26, 15, 1.4, 40), box(-160, -60, 8, 20, -5, 5, .6)), rod(-28, -12, 11, 1, 36), ...[1, -1].map(q => rod(-26, -14, 4.4, .5, 18).translate(0, 0, q * 9)), box(-150, -70, 12, 17, -3.4, 3.4, 1)).done();

  // ── 供彈機蓋 ── 沖壓曲面，前端鉸接
  const top: [number, number][] = [[-272, 46], [-245, 47], [-200, 50], [-150, 55], [-100, 62], [-60, 64.6], [0, 64], [50, 57], [88, 50]];
  let lid = plate(poly([[-276, 34, 3], [-274, 44, 4], ...smooth2(top, 30), [92, 46, 3], [92, 34, 2], [0, 33, 1], [-2, 9, 2], [-250, 9, 4], [-262, 12, 5], [-268, 33, 5]]), 54, 6, 0, 6, 5); lid = cut(lid, box(-300, 0, -20, 34.6, -23.6, 23.6, .4)); lid = cut(lid, box(-250, 70, 20, 44, -20, 20, 2));
  G.lid = part().add('steel', lid, ...[[-245, 48], [-74, 62], [-6, 62]].map(([x, y]) => move(rot(lathe([[-1, 13], [2, 11], [5, 6], [6, 1]], 30), 'z', P / 2), x, y, 0)), box(20, 70, 53, 61, -13, 13, 2), box(-40, 40, 36, 41, -12, 6, 1), box(0, 14, 30, 38, -16, -4, 1),
    rod(-314, -274, 9.4, 1.8, 32).translate(0, 50, 0), ...[...Array(14)].map((_, i) => rot(box(-310, -280, 8.8, 10.4, -1, 1, .4), 'x', i * P / 7).translate(0, 50, 0) as Geo), box(-286, -268, 36, 46, -9, 9, 2)).done(HX, HY, 0);
  G.receiver.add(part().add('steel', pin(HX, HY, 5, -31, 31, 1), ...[1, -1].map(q => plate(poly([[76, 26, 1], [78, 44, 5], [90, 44, 5], [92, 26, 1]]), 3, .9, q * 29, 2))).done());

  // ── 拉柄 ──
  G.charge = part().add('steel', box(-34, 0, 2, 10.4, 18, 25, 1), plate(poly([[-30, 0, 3], [-30, 13, 3], [-8, 13, 3], [-8, 0, 3]]), 5, 1.2, 27, 3), loft([[-26, 6, -12, 6, 5, 2.2], [-27, 6, -11, 6, 6.4, 2.2], [-28, 6, -10, 6, 7.6, 2.2], [-25, 6, -13, 6, 5, 2.2]].map((s, i) => [s[0], 28 + i * 9, s[2], 28 + i * 9, s[4], s[5]] as never), 2, 5, 30).rotateX(P / 2).translate(0, 6.6, 0) as Geo).done();

  // ── 彈箱與彈鏈 ──
  let bx = plate(poly([[6, -58, 5], [4, -182, 9], [100, -182, 9], [98, -58, 5]]), 74, 4, -72, 4); bx = cut(bx, box(14, 92, -90, -40, -102, -48, 2));
  const rib = [1, -1].flatMap(q => [plate(holed(poly([[14, -72, 6], [12, -172, 8], [92, -172, 8], [90, -72, 6]]), poly([[18, -76, 5], [16, -168, 6], [88, -168, 6], [86, -76, 5]], true)), 2.4, .9, -72 + q * 36.8, 2)]);
  G.magazine = part().add('olive', bx, ...rib).add('steel', ...[14, 88].map(x => plate(poly([[x - 6, -62, 2], [x - 6, -12, 3], [x + 6, -12, 3], [x + 6, -62, 2]]), 3, .8, -38, 2)), box(6, 98, -61, -57, -110, -34, 1)).done();
  G.magazine.add(mark(['120 PATRONEN', '7,62 mm x 51   DM 41'], 60, 14, 52, -118, -110, true, 50, '#c9c08a'));
  const belt = new THREE.Group(), pts: [number, number][] = [[2, 7.4], [-12.6, 7.4], [-27.2, 7.2], [-41, 4], [-52, -5], [-59, -17.6], [-63, -31.6], [-65, -46], [-66, -60.6], [-66.6, -75]];
  const link = part().add('steel', cut(rod(22, 33, 6.9, .4, 20), rod(10, 40, 6.1, .1, 18)), cut(rod(38, 44, 6.9, .4, 20), rod(30, 50, 6, .1, 18)), box(24, 42, -1.6, 1.6, 6, 7.6, .5)).done();
  for (let i = 0; i < pts.length - 1; i++) { const c = round762n(mats); c.add(link.clone()); belt.add(c); }
  const thread = (feed: number, live: boolean) => { const e = feed * feed * (3 - 2 * feed), sway = live ? Math.sin(feed * P) : 0; belt.children.forEach((c, i) => { const s = i + 1 - e, j = Math.min(pts.length - 2, Math.floor(s)), k = s - j, a = pts[j], b = pts[j + 1], hang = Math.max(0, Math.min(1, (i - 2) / 4)); c.position.set(14 + sway * hang * Math.sin(i * 1.7) * 2.6, a[1] + (b[1] - a[1]) * k, a[0] + (b[0] - a[0]) * k - sway * hang * 2.4 * Math.sin(i * .9 + .6)); c.rotation.x = sway * hang * .16 * Math.sin(i * 1.3); }); };
  thread(1, false); G.magazine.add(belt);

  // ── 擊發組與握把 ──
  const gr = loft([[-124, -44, -190, -44, 14, 5], [-122, -60, -192, -58, 15, 4.4], [-126, -76, -186, -74, 15.4, 3.4], [-136, -104, -184, -100, 15.8, 3], [-152, -136, -200, -128, 16.2, 2.9], [-166, -164, -218, -152, 16.4, 2.9], [-170, -188, -219, -178, 16.4, 3], [-172, -201, -213, -192, 15, 3]], 2, 6, 48);
  const ribs: Geo[] = []; for (let i = 0; i < 17; i++) ribs.push(...[1, -1].map(q => move(rot(box(-19, 19, -1.3, 1.3, q > 0 ? 13 : -17.6, q > 0 ? 17.6 : -13, .9), 'z', -.06), -153 - i * 2.6, -80 - i * 6.2, 0)));
  const guard = band([[-126, -46], [-128, -84, 9], [-120, -108, 12], [-104, -116, 8], [-84, -113, 14], [-70, -94, 16], [-68, -76, 12], [-80, -62, 9], [-100, -60, 6], [-108, -50, 4]], 13, 5), web = plate(poly([[-190, -42, 2], [-190, -58, 4], [-124, -58, 4], [-108, -62, 6], [-76, -64, 5], [-62, -44, 2], [-62, -40, 2]]), 26, 2, 0, 3);
  G.grip = part().add('steel', cut(web, box(-118, -92, -80, -30, -5, 5, .3)), guard, ...screws([[-150, -62, 5], [-142, -90, 4.4]], 15.4)).add('polymer', gr, ...ribs).done();
  G.trigger = part().add('steel', plate(poly([[-98, -48], [-100, -68, 7], [-105, -82, 9], [-96, -103, 2], [-100, -105, 1.4], [-114, -86, 12], [-116, -70, 8], [-114, -48]]), 9, 2, 0, 4)).done(-106, -48, 0);

  // ── 槍托 ──
  const st: Pt[] = [[-358, 37, 3], [-400, 38, 20], [-455, 43, 40], [-500, 56, 40], [-548, 80, 40], [-585, 92, 20], [-612, 88, 12], [-626, 76, 10], [-618, 54, 16], [-596, 28, 30], [-589, -10, 40], [-592, -70, 40], [-594, -128, 10], [-584, -143, 10], [-568, -140, 14], [-530, -112, 40], [-484, -94, 20], [-468, -98, 10], [-459, -88, 9], [-464, -66, 14], [-452, -50, 12], [-400, -48, 20], [-358, -48, 3]];
  G.stock = part().add('polymer', plate(poly(st), 45, 12, 0, 9, 10, 12), ...[...Array(17)].map((_, i) => box(-598, -588, -120 + i * 8, -116.4 + i * 8, -14, 14, 1.2))).add('steel', box(-364, -352, -44, 33, -21.6, 21.6, 2), wire([[-420, -48, 0], [-420, -56, 0], [-408, -56, 0], [-408, -48, 0]], 2, 30)).done();

  const pose = newPose(); pose.mode = 2; const a = assemble(INFO, G, 600, [30, -36, 4]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k; G.charge.position.x -= pose.charge * TRAVEL * k; G.lid.rotation.z = -pose.lid * 1.15 * k; G.trigger.rotation.z = -pose.trigger * .16;
    G.magazine.position.z -= Math.min(1, pose.mag * 4) * 70; G.magazine.position.y -= Math.max(0, pose.mag - .2) * 325; G.magazine.visible = pose.magVisible; belt.children.forEach((c, i) => c.visible = i < pose.rounds); thread(pose.feed, pose.feed < 1);
  };
  pose.rounds = 9; update();
  return { spec: MG3, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round762n(mats, live), link: () => link.clone(), options: {},
    show: { scale: .68, center: [-10, -40], round: [250, -170] }, view: { eye: () => -.26, hip: [.095, .085, .0], flip: 0 } };
}
