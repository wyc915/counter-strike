import * as THREE from 'three';
import { STAKEOUT } from '../data/weapons';
import { alongX, band, box, cut, lathe, loft, move, pin, plate, poly, rod, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, mark, newPose, Part, pebbles, round12, sym, tracer, type Gun, type PartInfo } from './kit';

/** Ithaca 37 Stakeout：依正側面照描出輪廓，外觀取烤藍槍身配木質護木。原點為槍管軸線；槍管 338 mm、全長約 550 mm。機匣兩側沒有開口，裝填與拋殼都走下方同一個口。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '338 mm，12 號，珠型準星', explode: [150, 44, 0] },
  tube: { name: '管狀彈倉', note: '4 發，前端有滾花帽與擋手塊', explode: [150, -34, 0] },
  forend: { name: '溝槽木護木與推桿', note: '每發之後拉到底再推回', explode: [86, -100, 0] },
  bolt: { name: '槍機', note: '後端上抬卡住機匣頂面閉鎖', explode: [-20, 84, 0] },
  receiver: { name: '機匣', note: '兩側封閉，只有下方一個開口', explode: [0, 0, 0] },
  lower: { name: '擊發組與護弓', note: '護弓後緣附保險橫銷', explode: [-10, -76, 0] },
  trigger: { name: '扳機', note: '單發', explode: [10, -124, 0] },
  shell: { name: '霰彈', note: '2¾ 吋，由機匣下方逐發裝填，空彈殼也往下掉', explode: [20, -88, 0] },
  grip: { name: '手槍握把', note: '取代槍托，兩側有防滑面', explode: [-100, -10, 0] },
};
const P = Math.PI, TRAVEL = 82, T = tracer(387, 39.5, -55, .625), { x: X, y: Y } = T, TY = Y(84);

export function buildStakeout(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.bolt.color.set(0x3a3b3e); mats.walnut.color.set(0x38200f); mats.polymer.color.set(0x141516);

  // ── 槍管 ── 往槍口略為收細
  const muzzle = X(891), brl = cut(lathe([[-72, 12.6], [-54, 12.6], [-20, 11.9], [120, 11.2], [muzzle - .8, 10.5], [muzzle, 9.9]], 52), rod(100, muzzle + 20, 9.25, .1, 40));
  G.barrel = part().add('blued', brl, box(muzzle - 13, muzzle - 7, 9.6, 12, -1.5, 1.5, .5)).add('brass', move(new THREE.SphereGeometry(1.9, 18, 14), muzzle - 10, 13, 0)).add('dark', rod(98, muzzle - 6, 9.2, .1, 28)).done();

  // ── 管狀彈倉、固定環、滾花帽、擋手塊 ──
  const k0 = X(807), k1 = X(837), ridges: Geo[] = []; for (let i = 0; i < 36; i++) ridges.push(move(box(k0 + 5, k1 - 4, 13.9, 14.9, -.6, .6, .3).rotateX(i / 36 * P * 2) as Geo, 0, TY, 0));
  const ring = (x0: number, x1: number) => cut(alongX(sym([[4, TY - 14.6, 4], [12, TY - 11, 7], [13.6, TY, 7], [10.4, -14, 4], [12.4, -3, 4], [12.4, 3, 3]]), x0, x1, 1, 3, 12), rod(x0 - 5, x1 + 5, 10.9, .1, 40), move(rod(x0 - 5, x1 + 5, 11.7, .1, 40), 0, TY, 0));
  const stop = plate(poly(T.p([[838, 54, 2], [870, 54, 2], [868, 60, 4], [853, 72, 12], [847, 94, 2], [838, 94, 2]])), 15, 3, 0, 4);
  G.tube = part().add('blued', move(lathe([[-62, 11.8], [k0, 11.8], [k0 + .5, 14], [k0 + 4, 14.4], [k0 + 5, 13.9], [k1 - 5, 13.9], [k1 - 4, 14.4], [k1 - 1, 14], [k1, 12]], 52), 0, TY, 0), ...ridges, ring(X(789), X(806)), pin(X(798), Y(63), 2.2, -14.4, 14.4, .6), cut(stop, rod(X(800), X(900), 10.2, .1, 40))).done();

  // ── 護木 ── 圓木上車出一圈圈溝槽
  const f0 = X(556), f1 = X(782), R = 18.6, prof: [number, number][] = [[f0, R - 2.6], [f0 + 1.6, R - .5]], n = 15, step = (f1 - f0 - 9) / n;
  for (let i = 0; i <= n; i++) { const x = f0 + 4.5 + i * step; prof.push([x - 1.5, R], [x - 1, R - 1.7], [x + 1, R - 1.7], [x + 1.5, R]); if (i < n) prof.push([x + step / 2, R + .35]); }
  prof.push([f1 - 1.6, R - .5], [f1, R - 2.6]); let fe = move(lathe(prof, 60), 0, TY, 0); fe = cut(fe, move(rod(f0 - 9, f1 + 9, 12.1, .1, 44), 0, TY, 0)); fe = cut(fe, rod(f0 - 9, f1 + 9, 12.9, .1, 44));
  const hook = (x: number) => wire([[x, TY - 15, 5], [x + 1.5, TY - 24, 5.6], [x + 4, TY - 31, 3], [x + 4, TY - 31, -3], [x + 1.5, TY - 24, -5.6], [x, TY - 15, -5]], 1.15, 40);
  G.forend = part().add('walnut', fe).add('blued', ...[f0 - 1.4, f1 - 1.2].map(x => cut(move(rod(x, x + 2.6, 16.2, .4, 48), 0, TY, 0), move(rod(x - 5, x + 9, 12.15, .1, 44), 0, TY, 0), move(box(x - 5, x + 9, -13.5, 10, -20, 20, .2), 0, 0, 0))), hook(f0 + 1), hook(f1 - 2)).add('bolt', box(-118, f0 + 4, -18.4, -12.4, 8.4, 11, .5)).done();

  // ── 機匣 ── 側面平整，頂面圓弧，後緣斜切接握把
  let rec = alongX(sym([[15.4, Y(105), 2.6], [16.4, -32, 6], [16.4, 1, 11], [11, 14, 8], [5, 16.6, 5]]), X(120), X(387), 1, 3, 12);
  rec = cut(rec, plate(poly([...T.p([[60, -20], [60, 140], [142, 140], [137.5, 100], [122, 21.4], [140, 17.4, 30], [169, 13.2, 30], [205, 10], [205, -20]])]), 60, 0));
  rec = cut(rec, box(X(100), X(361), Y(125), Y(99.4), -30, 30, .2));
  rec = cut(rec, alongX(sym([[13, -36, 1], [13.6, -28, 3], [13.6, 0, 7], [8, 11.6, 5]]), -198, -58, .4, 2, 10)); rec = cut(rec, alongX(sym([[13, -36, 1], [13.4, -5, 4], [11, 3, 4], [5, 8, 3]]), -208, -190, .3, 2, 8));
  rec = cut(rec, rod(-75, -40, 12.65, .1, 48)); rec = cut(rec, move(rod(-75, -40, 11.85, .1, 44), 0, TY, 0)); rec = cut(rec, box(-90, -40, -19, -12, 7.8, 11.6, .2)); // 推桿穿過前壁
  rec = cut(rec, box(X(258), X(361), -60, -30, -12, 12, 1.4)); rec = cut(rec, box(X(150), X(178), -60, -30, -4.4, 4.4, .3)); // 裝填口、扳機槽
  const screw = (px: number, py: number, r: number) => [1, -1].map(s => cut(pin(X(px), Y(py), r, s > 0 ? 15 : -17.1, s > 0 ? 17.1 : -15, .5, 24), box(X(px) - r - 1, X(px) + r + 1, Y(py) - .45, Y(py) + .45, s > 0 ? 16.5 : -20, s > 0 ? 20 : -16.5, .05)));
  G.receiver = part().add('blued', rec, ...screw(153, 46, 4), ...screw(145, 47.5, 2.1), pin(X(153), Y(80), 2.8, -17, 17, .5), pin(X(275), Y(85), 1.9, -17, 17, .4)).done();
  G.receiver.add(mark(['ITHACA GUN CO.', 'MODEL 37  12 GA'], 62, 12, X(262), Y(62), -16.6, true, 42, '#8f949c'), mark(['FEATHERLIGHT', 'STAKEOUT'], 56, 12, X(262), Y(62), 16.6, false, 44, '#8f949c'));

  // ── 槍機 ──
  G.bolt = part().add('bolt', alongX(sym([[10, -11, 2], [11, -3, 4], [9.6, 3, 4], [5, 7.6, 3]]), -132, -76, 1.2, 3, 10), box(-134, -92, -19, -10, -9.4, 9.4, 1.4)).done();

  // ── 擊發組與護弓 ──
  const plateY = Y(99.6), house = cut(box(X(139), X(258), plateY - 3.4, plateY + 8, -9.4, 9.4, 1.4), box(X(150), X(178), -70, -20, -4.4, 4.4, .3)), rear = plate(poly(T.p([[139, 98, 2], [139, 112, 4], [146, 120, 4], [153, 124, 3], [158, 112, 5], [159, 100]])), 12.6, 1.6, 0, 3), front = plate(poly(T.p([[208, 100], [214, 112, 6], [219, 121, 3], [226, 112, 8], [240, 106, 8], [256, 101]])), 12.6, 1.6, 0, 3);
  G.lower = part().add('blued', house, cut(rear, box(X(150), X(178), -70, -20, -4.4, 4.4, .3)), front, band(T.p([[150, 112], [152.5, 128, 8], [161, 141.6, 8], [176, 142.6, 10], [198, 142.6, 10], [212, 136, 12], [220, 119, 14], [226, 109]]) as Pt[], 12.6, 4), pin(X(149), Y(110), 3.2, -8.8, 8.8, .8)).done();
  const lifter = part().add('bolt', plate(poly([[X(262), plateY, .8], [X(262), plateY + 2.6, .8], [X(357), plateY + 2.6, .8], [X(360), plateY + .3, .5], [X(357), plateY, .5]]), 20, .8, 0, 2)).done(X(262), plateY + 1.3, 0); G.lower.add(lifter);
  G.trigger = part().add('blued', plate(poly(T.p([[160, 102], [161, 112, 4], [163, 124, 6], [168, 136, 1.5], [171.4, 136.6, 1.5], [169, 124, 6], [170, 112, 4], [172, 102]])), 6.6, 1.5, 0, 3)).done(X(166), Y(103), 0);

  // ── 霰彈 ──
  G.shell = round12(mats); G.shell.position.set(X(361) - 58, TY, 0);

  // ── 手槍握把 ── 上段包住機匣後端並往後收圓，下段斜向後下方
  const slab = cut(loft(T.s([[121.6, 21.6, 139, 104, 16.3, 3.6], [112, 23.6, 126, 112, 16.6, 3], [92, 30, 104, 118, 16.8, 2.6], [70, 38.4, 76, 118, 16.4, 2.4], [46, 50, 50, 113.6, 15.2, 2.3], [30, 59.6, 33, 110, 13.8, 2.3], [23, 64.6, 25, 105.4, 12.6, 2.2], [19, 70.4, 19.8, 99.4, 10.4, 2.1], [17, 76, 17.3, 94, 7.4, 2.1]]), .8, 6, 56), plate(poly(T.p([[122, 21.4], [137.5, 100], [150, 170], [200, 170], [200, 0], [118, 0]])), 60, 0));
  const g0 = loft(T.s([[62, 98, 139, 100, 14.6, 2.6], [61, 117, 142, 116, 14.7, 2.6], [58, 134, 150, 139, 14.7, 2.6], [52, 151, 130, 149, 14.9, 2.5], [39, 175, 118.6, 171, 15.3, 2.4], [25, 201, 109.6, 199, 15.5, 2.4], [12.6, 226, 102.4, 224, 15.4, 2.5], [8.6, 240, 105.6, 238, 15, 2.6], [10, 248, 107, 247, 14.6, 2.7], [16, 252.6, 100, 253.6, 13.6, 2.7]]), 2.4, 6, 56);
  const swivel = wire([[X(92), Y(249), 0], [X(88), Y(256), 3.4], [X(84), Y(264), 2.4], [X(84), Y(264), -2.4], [X(88), Y(256), -3.4], [X(92), Y(249), 0]], 1.1, 36), loop = wire([[X(110), Y(23), 0], [X(107), Y(14), 0], [X(98), Y(9), 0], [X(88), Y(10), 0], [X(88), Y(14), 0], [X(100), Y(19), 0], [X(109), Y(24), 0]], 1.1, 40);
  G.grip = part().add('polymer', slab, g0, ...pebbles(g0, T.p([[62, 155], [75, 139], [94, 141], [101, 155], [99, 180], [78, 230], [66, 236], [30, 231], [32, 215]]), 1.9, 1.05, .6)).add('blued', swivel, loop, box(X(116), X(106), Y(25.5), Y(20), -2.6, 2.6, .8)).done();

  const pose = newPose(), a = assemble(INFO, G, muzzle + 1, [X(300), plateY - 8, 0]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = pose.bolt * k;
    G.forend.position.x -= b * TRAVEL; G.bolt.position.x -= b * 70; G.trigger.rotation.z = -pose.trigger * .13;
    // 裝填：霰彈由下方送入，再往前推進彈倉
    const load = pose.magVisible && pose.mag > 0 && k > .99, m = pose.mag, up = Math.min(1, m / .55), fwd = Math.max(0, (m - .55) / .45);
    G.shell.visible = pose.explode > .02 || load; if (load) { G.shell.position.y -= (1 - up) * 90; G.shell.position.x += -30 * (1 - up) + fwd * 66; G.shell.rotation.z = (1 - up) * .5; } else G.shell.rotation.z = 0;
    lifter.rotation.z = load ? .27 : b * .16; // 退殼時托彈板往下讓開
  };
  update();
  return { spec: STAKEOUT, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: () => round12(mats), options: {},
    show: { scale: 1.32, center: [-16, -52], round: [70, -130] }, view: { eye: () => -.56, hip: [.075, .085, -.04], flip: .5 } };
}
