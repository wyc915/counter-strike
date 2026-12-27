import * as THREE from 'three';
import { KAR98K } from '../data/weapons';
import { alongX, band, box, cut, lathe, loft, move, pin, plate, poly, rod, rot, wire, type Geo, type Sec } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round792, screws } from './common';
import { assemble, holed, mark, newPose, Part, sym, type Gun, type PartInfo } from './kit';

/** Karabiner 98k：依右側照描出輪廓。原點為槍管軸線；槍管 600 mm、全長 1110 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管與準星', note: '600 mm，階梯狀外徑', explode: [200, 60, 0] },
  rearSight: { name: '切線式照門', note: '100–2000 m 刻度', explode: [60, 110, 0] },
  receiver: { name: '機匣', note: '左側有拇指缺口，方便壓入橋夾', explode: [0, 60, 0] },
  bolt: { name: '毛瑟 98 式槍機', note: '前方雙凸筍加後方安全凸筍', explode: [-160, 110, 0] },
  striker: { name: '擊針座與保險', note: '拉栓時自動待擊', explode: [-230, 60, 0] },
  magazine: { name: '五發橋夾', note: '7.92×57 mm，一次壓入彈倉', explode: [-60, 190, 0] },
  bands: { name: '前箍與刺刀座', note: '含清槍條', explode: [170, -50, 0] },
  stock: { name: '胡桃木槍托', note: '含分解擊針用的鐵圓盤', explode: [0, -40, 0] },
  floor: { name: '彈倉底板與護弓', note: '整塊鋼材銑製', explode: [0, -110, 0] },
  trigger: { name: '兩段式扳機', note: '單發', explode: [-10, -160, 0] },
};
const P = Math.PI, TRAVEL = 104, HX = -214;
/** 照片讀數 → 槍管軸線座標（照片槍身略為傾斜） */
const T = (x: number, y: number) => y + 3.4 - .0297 * x;

export function buildKar98k(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.walnut.color.set(0x64391b); mats.steel.color.set(0x232427);

  // ── 槍管 ──
  G.barrel = part().add('steel', cut(lathe([[-14, 15], [6, 15], [10, 14], [34, 13.4], [120, 12.6], [124, 10.6], [300, 9.6], [540, 8.2], [556, 8.2], [559, 7]], 48), rod(500, 580, 3.96, .1, 20)), cut(rod(520, 546, 11, 1.4, 36), rod(500, 560, 8, .1, 30)), plate(poly([[522, 9, 1], [524, 17, 3], [530, 20, 2], [546, 20, 1], [546, 9, 1]]), 9, 1, 0, 3), plate(poly([[528, 19], [540, 30.6, 1], [543, 30.6, 1], [543, 19]]), 2.6, .4, 0, 2)).add('dark', rod(498, 555, 3.9, .1, 16)).done();

  // ── 照門 ──
  const leaf = [cut(box(52, 128, 21, 24.6, -7, 7, .8), box(60, 112, 10, 40, -2.4, 2.4, .3)), cut(box(47, 54, 21, 31.4, -8.6, 8.6, .8), rot(box(40, 60, -2.4, 2.4, -2.4, 2.4, .1), 'x', P / 4).translate(0, 32.2, 0))];
  G.rearSight = part().add('steel', cut(rod(36, 134, 15.4, 1.2, 44), rod(20, 150, 12.4, .1, 36), box(20, 150, -30, 1, -30, 30, .1)), ...[1, -1].map(q => plate(poly([[60, 12, 1], [60, 18, 2], [112, 24, 14], [124, 27, 4], [131, 24, 4], [132, 12, 2]]), 3, .8, q * 9, 2)), ...leaf.map(g => rot(g.translate(-126, -22, 0), 'z', -.03).translate(126, 22, 0) as Geo), box(76, 88, 20, 28.6, -11, 11, 1.4), pin(126, 22, 2.6, -11, 11, .4), ...[...Array(12)].map((_, i) => box(56 + i * 5, 56.7 + i * 5, 24.6, 25.5, 3, 7, .1).translate(0, i * .12, 0))).done();

  // ── 機匣 ── 前環、左側壁拇指缺口、後橋附橋夾導槽
  const bore = rod(-300, 0, 9.7, .1, 40);
  let ring = cut(rod(-58, -8, 16.8, 1.2, 48), rod(-60, -20, 9.7, .1, 40)); ring = cut(ring, box(-60, -40, -14, -4, -12, 12, .4));
  let bridge = cut(alongX(sym([[13, -14, 2], [15.4, -4, 6], [14.4, 8, 6], [8, 14, 3]]), -176, -136, 1.4, 3, 8), rod(-300, 0, 12.4, .1, 40)); bridge = cut(bridge, box(-144, -130, 9, 20, -7.4, 7.4, .4)); // 橋夾導槽
  const wall = (q: number, x0: number, x1: number, top: number) => cut(alongX(poly([[q * 10.6, -14, 1], [q * 15.4, -12, 2], [q * 15.8, top - 2, 3], [q * 13, top, 1], [q * 10.6, top, .6]]), x0, x1, .8, 2), bore);
  let left = wall(-1, -140, -54, 5); left = cut(left, plate(poly([[-134, 8], [-130, -2, 6], [-104, -2, 6], [-100, 8]]), 12, 0, -14));
  const tang = cut(plate(poly([[-250, T(-250, -28), 2], [-250, T(-250, -21), 2], [-222, T(-222, -13), 3], [-176, -9, 2], [-176, -15, 2], [-222, -20, 2]]), 18, 1.6, 0, 3), rod(-229, -192, 14.4, .1, 36));
  G.receiver = part().add('steel', ring, cut(bridge, box(-300, 0, -30, -4, 9, 30, .1)), left, wall(1, -140, -54, -3), box(-140, -56, -15, -12, -13, -10.4, .4), box(-140, -56, -15, -12, 10.4, 13, .4), tang, box(-168, -146, -4, 8, -19.4, -14, 1.6)).done();
  G.receiver.add(mark(['byf  42'], 20, 7, -33, 4, 16.9, false, 120), mark(['Mod. 98', '7431 k'], 26, 9, -78, -4, -16, true, 90));

  // ── 槍機 ── 拉柄下彎；抬起時整支旋轉
  const arm = wire([[HX, -4, 7], [HX - .4, -10, 18], [HX - 1.4, -22, 31], [HX - 2.4, -36, 36]], 4.6, 40);
  G.bolt = part().add('bolt', cut(rod(-196, -58, 9.3, .7, 44), rod(-62, -50, 6.4, .1, 24)), ...[1, -1].map(q => box(-72, -59, q > 0 ? 6 : -11, q > 0 ? 11 : -6, -4.4, 4.4, .8)), rod(-222, -196, 9.6, 1, 40), box(HX - 7, HX + 7, -9, 5, 3, 12.6, 2.4), arm, move(new THREE.SphereGeometry(9.6, 30, 22), HX - 3, -42.4, 38.4), plate(poly([[-168, -1, .6], [-168, 1, .6], [-62, 3.4, 1], [-60, -3.4, 1]]), 3, .8, 10, 2)).done();
  G.striker = part().add('steel', rod(-242, -222, 9.2, 1.4, 36), cut(rod(-262, -240, 6.6, 1.2, 32), box(-256, -246, 4, 10, -10, 10, .4)), box(-250, -226, 6, 14.6, -3.6, 3.6, 1.4), rod(-248, -226, 3.8, .6, 20).translate(0, 13.6, 0), rot(plate(poly([[-244, 0, 1], [-247, 12, 4], [-241, 17, 4], [-236, 0, 1]]), 5, 1.4, 0, 3), 'x', -P / 2 + .35).translate(0, 13.6, 0) as Geo).done();

  // ── 槍托 ── 上下緣取自照片
  const S: Sec[] = [[-542, T(-542, -73), -531, T(-531, -178), 19, 2.6], [-530, T(-530, -66), -520, T(-520, -180), 20.6, 2.5], [-500, T(-500, -60.6), -490, T(-490, -173), 21, 2.4], [-450, T(-450, -54.4), -440, T(-440, -153), 20.6, 2.3], [-400, T(-400, -49), -394, T(-394, -134.6), 19.8, 2.3], [-350, T(-350, -42), -346, T(-346, -115), 18.6, 2.3], [-330, T(-330, -40.6), -328, T(-328, -107.6), 17.6, 2.3], [-308, T(-308, -48.4), -309, T(-309, -109), 16.4, 2.2], [-292, T(-292, -49), -290, T(-290, -110), 16.2, 2.2], [-272, T(-272, -40), -266, T(-266, -91), 16.6, 2.2], [-248, T(-248, -27), -244, T(-244, -73.6), 18.4, 2.4], [-222, T(-222, -18), -218, T(-218, -67), 20.4, 2.7], [-186, 0, -184, T(-184, -64), 22.4, 3], [-140, 2, -138, T(-138, -60), 23, 3.1], [-60, 3, -60, T(-60, -54), 23, 3], [0, 8, 0, T(0, -49), 22.6, 2.7], [60, 9, 60, T(60, -44.6), 21.4, 2.5], [130, 9, 130, T(130, -39), 20, 2.4], [288, 8, 288, T(288, -26), 17.4, 2.3], [380, 7, 380, T(380, -18.4), 15.8, 2.2], [418, 7, 418, T(418, -16), 15.2, 2.2]];
  let st = loft(S, 1, 5, 56); st = cut(st, box(-20, 440, 0, 40, -40, 40, .1)); st = cut(st, box(-196, -20.05, -6, 40, -40, 40, .1)); st = cut(st, rod(-60, 440, 12.7, .1, 40)); st = cut(st, box(-264, -50, -15.4, 30, -15.9, 15.9, 1.6)); st = cut(st, box(-143, -48, -80, -10, -11.4, 11.4, 1), box(-204, -186, -90, -10, -4.4, 4.4, .3));
  st = cut(st, plate(poly([[-229, 20], [-229, -14, 6], [-222, -34, 6], [-206, -34, 6], [-199, -14, 6], [-199, 20]]), 24, .4, 26, 2)); // 拉柄缺口
  st = cut(st, ...[1, -1].map(q => plate(poly([[-376, T(-376, -64), 5], [-376, T(-376, -96), 5], [-352, T(-352, -92), 4], [-352, T(-352, -62), 4]]), 5, .8, q * 19, 2)));
  let hg = loft([[136, 14, 136, -9, 14.6, 2.2], [146, 15.6, 146, -9, 16.4, 2.2], [280, 14, 280, -9, 15.6, 2.2], [290, 12.6, 290, -9, 14.6, 2.2]], 1, 4, 44); hg = cut(hg, rod(100, 440, 12.7, .1, 40)); hg = cut(hg, box(100, 440, -30, .3, -30, 30, .1));
  const disc = [1, -1].map(q => move(rot(cut(lathe([[0, 15], [1.4, 15], [2, 14.2]], 44), rod(-4, 8, 5, .1, 24)), 'y', q > 0 ? -P / 2 : P / 2), -415, T(-415, -94), q * 19.4));
  G.stock = part().add('walnut', st, hg).add('steel', plate(poly([[-538, T(-538, -70), 3], [-545, T(-545, -73), 5], [-544, T(-544, -90), 10], [-534, T(-534, -165), 20], [-531, T(-531, -182), 3], [-514, T(-514, -181), 2], [-528, T(-528, -150), 6]]), 39, 2.4, 0, 4), ...disc, ...screws([[-39, T(-39, -26), 7]], 22.8), ...screws([[-39, T(-39, -26), 2]], 23.4), box(-366, -360, T(-363, -90), T(-363, -66), -18.4, 18.4, 1)).add('dark', pin(-415, T(-415, -94), 4.9, -20.4, 20.4, .1)).done();

  // ── 前箍、刺刀座、清槍條 ──
  const hoop = (x0: number, x1: number, g: number, top: number, bot: number, w: number) => { const a = (k: number): THREE.Shape => sym([[w * .55 + k, bot - k, 5], [w + k, (top + bot) / 2, 9], [w * .6 + k, top + k, 6]]); return alongX(holed(a(g), new THREE.Path(a(0).getPoints(10))), x0, x1, .7, 3, 10); };
  G.bands = part().add('steel', hoop(289, 305, 2, 14, T(297, -25.6), 17.2), hoop(380, 396, 2, 11.4, T(388, -18.6), 15.8), hoop(406, 424, 2.2, 10.6, T(415, -17), 15), plate(poly([[396, 6, 2], [396, -2, 2], [406, -2, 2], [406, 6, 2]]), 33, 1), box(424, 462, -22, -13, -4.6, 4.6, 1.4), rod(424, 526, 2.6, .6, 18).translate(0, -18, 0), rod(512, 527, 3.4, .8, 20).translate(0, -18, 0), box(296, 302, T(300, -28), T(300, -24), -4, 4, 1)).done();

  // ── 彈倉底板與護弓 ──
  const by = (x: number) => T(x, -58 + (x + 140) * .075);
  G.floor = part().add('steel', plate(poly([[-236, by(-236) + 3, 2], [-238, by(-238) - 1.6, 2], [-50, by(-50) - 1.6, 2], [-46, by(-46) + 3, 2]]), 19, 1, 0, 3), band([[-221, by(-221)], [-220, T(-220, -84), 14], [-206, T(-206, -95), 12], [-184, T(-184, -95), 14], [-168, T(-168, -84), 12], [-167, by(-167)]], 11, 3), ...[-232, -52].map(x => move(rot(rod(-2, 0, 4, .5, 20), 'z', P / 2), x, by(x) - 1.4, 0)), cut(box(-142, -49, by(-100) + 2, -13, -11.2, 11.2, 1), box(-140, -51, by(-100) + 5, 0, -9.6, 9.6, 1))).done();
  G.trigger = part().add('steel', plate(poly([[-190, by(-190) + 4], [-193, T(-193, -72), 5], [-197, T(-197, -82), 7], [-190, T(-190, -92), 1], [-193, T(-193, -93), 1], [-202, T(-202, -83), 8], [-201, T(-201, -70), 5], [-200, by(-200) + 4]]), 7, 1.6, 0, 4)).done(-195, by(-195) + 4, 0);

  // ── 橋夾 ── 原點在裝入導槽的位置；五發逐漸壓入彈倉
  G.magazine = new THREE.Group();
  const strip = part().add('bolt', box(-135.4, -134.2, 10, 72, -6.8, 6.8, .3), ...[1, -1].flatMap(q => [box(-135.4, -131, 10, 72, q > 0 ? 6 : -6.8, q > 0 ? 6.8 : -6, .2)])).done(), cart = new THREE.Group();
  for (let i = 0; i < 5; i++) { const c = round792(mats); c.position.set(-133.6, 16.6 + i * 12.1, 0); cart.add(c); }
  G.magazine.add(strip, cart);

  const pose = newPose(), a = assemble(INFO, G, 560, [-98, 6, 10]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = pose.bolt * TRAVEL * k;
    G.bolt.rotation.x = -Math.max(pose.turn, Math.min(1, pose.bolt * 20)) * 1.5 * k; G.bolt.position.x -= b; G.striker.position.x -= b; G.trigger.rotation.z = -pose.trigger * .16;
    // 裝填：mag 1→0 由上方就位；feed 0→1 壓入彈倉。單發時不帶橋夾
    const load = pose.magVisible && pose.lid > .5 && k > .99, one = pose.rounds < 5; G.magazine.visible = pose.explode > .02 || load; strip.visible = !load || !one;
    if (load) { G.magazine.position.y += pose.mag * 130; G.magazine.position.x -= pose.mag * 20; G.magazine.position.z += pose.mag * 40; G.magazine.rotation.set(pose.mag * .3, 0, pose.mag * .2); } else G.magazine.rotation.set(0, 0, 0);
    cart.children.forEach((c, i) => { const f = load ? pose.feed : 0, y = 16.6 + i * 12.1 - f * (one ? 34 : 74); c.visible = !(load && one && i) && y > -26; c.position.y = y; c.rotation.z = one && load ? (1 - f) * .12 : 0; });
  };
  update();
  return { spec: KAR98K, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round792(mats, live), options: {},
    show: { scale: .74, center: [8, -40], round: [200, -150] }, view: { eye: () => -.40, hip: [.09, .06, .05], flip: 0 } };
}
