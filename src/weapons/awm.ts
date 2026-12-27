import * as THREE from 'three';
import { AWM } from '../data/weapons';
import { alongX, box, cut, lathe, move, pin, plate, poly, rail, rod, rot, slot, wire, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round338, screws } from './common';
import { assemble, holed, mark, newPose, Part, sym, tracer, type Gun, type PartInfo } from './kit';

/** Accuracy International AWM：依右側照描出輪廓。原點為槍管軸線；槍管 686 mm、全長約 1200 mm。 */
const INFO: Record<string, PartInfo> = {
  brake: { name: '制退器', note: '圓柱形，三道直槽', explode: [280, 0, 0] },
  barrel: { name: '槍管', note: '686 mm，粗直型重槍管', explode: [190, 0, 0] },
  receiver: { name: '機匣', note: '頂部導軌，黏合並以螺栓固定在鋁合金底座', explode: [0, 40, 0] },
  bolt: { name: '槍機', note: '六凸筍，拉柄抬 60 度', explode: [-150, 90, 0] },
  scope: { name: '8 倍瞄準鏡', note: '56 mm 物鏡，軸高 75 mm', explode: [0, 160, 0] },
  stock: { name: '拇指孔槍托', note: '黑色聚合物外殼包住鋁合金底座', explode: [0, -40, 0] },
  cheek: { name: '貼腮板', note: '高低可調', explode: [-40, 90, 0] },
  pad: { name: '托底', note: '墊片調整長度，下方為後腳架座', explode: [-150, 0, 0] },
  trigger: { name: '兩段式扳機', note: '1.5–2 kg 可調', explode: [0, -100, 0] },
  magazine: { name: '5 發彈匣', note: '.338 Lapua Magnum', explode: [20, -150, 0] },
  mount: { name: '腳架座', note: '前端插桿與下方快拆座', explode: [120, -60, 0] },
};
const P = Math.PI, SY = 75, TRAVEL = 96, T = tracer(1545, 418, 790, .8);

export function buildAWM(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.polymer.color.set(0x0e0f10); mats.polymer.roughness = .5; mats.steel.color.set(0x18191a); mats.magazine.color.set(0x131415); mats.anodized.color.set(0x1a1b1d);

  // ── 制退器與槍管 ──
  G.brake = part().add('steel', cut(cut(lathe([[692, 15.4], [694, 16.6], [716, 16.6], [718, 17.8], [788, 17.8], [790, 16.4]], 60), rod(724, 772, 12, .2, 40), rod(700, 800, 5.2, .1, 28)), ...[1475, 1497, 1519].map(u => plate(poly([[T.x(u) - 3.6, -10.6, 3], [T.x(u) - 3.6, 10.6, 3], [T.x(u) + 3.6, 10.6, 3], [T.x(u) + 3.6, -10.6, 3]]), 60, .1, 0, 1)))).done();
  G.barrel = part().add('steel', lathe([[172, 15.6], [173, 14.6], [176, 14.6], [177, 15.4], [690, 15], [693, 14]], 64)).add('dark', rod(720, 724.6, 11.8, .1, 28)).done();

  // ── 機匣 ── 平底圓頂，右側長方形拋殼口；後端敞開讓拉柄旋起
  let rc = alongX(sym([[15.6, -14, 1], [17, 0, 8], [13.4, 11, 6], [8, 15, 2]]), T.x(533), 174, 1.2, 3, 10); rc = cut(rc, rod(-60, 176, 11.4, .1, 36)); rc = cut(rc, plate(poly(T.p([[573, 407, 2], [573, 432, 1], [677, 432, 1], [677, 407, 2]])), 24, 0, 16)); rc = cut(rc, box(8, 110, -30, -8, -10.6, 10.6, 1));
  G.receiver = part().add('steel', rc, rail(T.x(510), 174).translate(0, 29.6, 0), cut(box(T.x(510), 174, 12, 23, -9, 9, .8), box(-60, -17, 0, 20.4, -20, 20, .1)), box(T.x(720), 172, -15, 12, -17.6, 17.6, 1), cut(box(T.x(678), T.x(717), -12, 13, -17.4, 17.4, 2), rod(80, 109, 11.4, .1, 36))).add('dark', rod(108, 176, 11.3, .1, 24)).done();
  G.receiver.add(mark(['ACCURACY INTERNATIONAL  ENGLAND', '.338 LAPUA MAG    08-SM-2283'], 54, 9, 58, 3, -17.3, true, 27));

  // ── 槍機 ── 抬柄時整支旋轉
  const hx = -28, arm = wire([[hx + 2, 3, 9], [hx + 1, -4, 18], [hx - 4, -18, 28], [hx - 10, -32, 35], [hx - 15, -43, 39]], 6, 40), ball = rot(lathe([[-12, 4], [-9, 9], [-2, 10.6], [5, 10.6], [8, 9.6], [9, 7]], 40), 'y', -P / 2);
  ball.rotateX(.5); ball.translate(T.x(503), T.y(473), 47);
  G.bolt = part().add('bolt', cut(rod(-46, 104, 10.8, .8, 44), rod(98, 110, 7.6, .2, 28)), ball, ...[0, 1, 2].map(i => rot(box(95, 103, 9.6, 11.2, -3, 3, .4), 'x', i * P * 2 / 3 + .4))).add('steel', arm, lathe([[T.x(460), 7], [T.x(461), 8], [T.x(473), 8.6], [T.x(474), 10.8], [T.x(507), 11.6], [T.x(508), 10]], 44)).done();

  // ── 槍托 ── 厚實外殼、拇指孔與外擴的握把底
  const width = 46, thumb = poly(T.p([[350, 497, 9], [396, 496, 10], [405, 514, 13], [398, 545, 18], [374, 562, 16], [350, 558, 14], [328, 536, 12], [331, 517, 9]]), true);
  let st = plate(holed(poly(T.p([[137, 440, 2], [200, 442, 20], [285, 440, 30], [350, 445, 30], [436, 444, 10], [470, 434, 14], [718, 436, 1], [722, 427, 1], [1062, 431, 4], [1066, 438, 2], [1080, 438, 2], [1080, 490, 2], [776, 493, 8], [742, 504, 12], [700, 512, 8], [688, 516, 2], [566, 519, 2], [552, 508, 5], [545, 497, 5], [470, 492, 4], [466, 545, 4], [456, 562, 9], [452, 628, 3], [445, 632, 3], [386, 622, 6], [358, 609, 6], [328, 601, 16], [300, 586, 24], [254, 557, 4], [137, 557, 2]])), thumb), width, 9, 0, 8, 6.4, 12);
  st = cut(st, box(-90, 176, -14.4, 60, -17.8, 17.8, 1)); st = cut(st, rod(160, 440, 17.2, .1, 44)); st = cut(st, box(4.6, 114.6, -140, -5, -15.4, 15.4, 1.6), box(-62, -26, -80, -8, -4.8, 4.8, .3));
  st = cut(st, plate(poly(T.p([[486, 420], [540, 420], [533, 455, 8], [522, 492, 8], [488, 490, 8], [484, 460, 8]])), 30, .1, 28, 1)); // 拉柄缺口
  st = cut(st, ...[1, -1].flatMap(q => [plate(poly(T.p([[777, 437, 2], [1050, 437, 9], [1059, 446, 8], [1059, 466, 6], [1052, 471, 5], [1036, 470, 6], [1030, 454, 3], [777, 454, 2]])), 9, 1, q * 24, 3, .9), plate(poly(T.p([[590, 524], [600, 508, 5], [606, 502, 4], [632, 502, 4], [638, 512, 4], [642, 524]])), 13, .1, q * 24, 1)])); st = cut(st, plate(slot(T.x(147.5), T.y(464), 10, 21), 80, .1, 0, 1));
  const guard = cut(plate(holed(poly(T.p([[462, 488, 1], [463, 541, 4], [476, 546, 8], [500, 553, 8], [540, 553, 12], [560, 540, 6], [568, 538, 2], [568, 500, 1], [552, 488, 1]])), poly(T.p([[482, 520, 10], [486, 508, 5], [497, 505, 5], [512, 500, 8], [532, 500, 14], [549, 512, 14], [549, 530, 14], [534, 546, 12], [502, 546, 14], [486, 536, 12]]), true)), 18, 2.4, 0, 4, 1.8), box(-62, -26, -72, -40, -4.8, 4.8, .3));
  const swell = [1, -1].map(q => plate(poly(T.p([[432, 528, 4], [450, 532, 5], [455, 548, 5], [449, 624, 4], [402, 615, 4], [406, 575, 20]])), 5, 2, q * 21.6, 4, 1.8, 10));
  G.stock = part().add('polymer', st, guard, ...swell, plate(poly(T.p([[358, 608, 3], [372, 621, 5], [398, 626, 4], [444, 633, 4], [453, 628, 4], [454, 618, 3], [400, 611, 3]])), 45, 3, 0, 4, 2.4)).add('steel', ...screws([[T.x(157), T.y(536), 6]], 22.4), box(-70, 340, -16, -13, -17.4, -15, .4), pin(T.x(505), T.y(496), 2.6, -9.6, 9.6)).add('dark', ...screws([[T.x(157), T.y(536), 3]], 23), box(T.x(143), T.x(152), T.y(477), T.y(451), -3, 3, .3)).done();

  // ── 貼腮板 ──
  G.cheek = part().add('polymer', plate(poly(T.p([[138, 446, 1], [139, 414, 6], [152, 406, 9], [304, 406, 14], [321, 416, 12], [328, 446, 2], [270, 446, 1]])), 40, 11, 0, 8, 7, 12)).done();

  // ── 托底 ── 墊片與厚橡膠
  const seg = (a: number, b: number, t: number, u: number, w = 43) => plate(poly(T.p([[a, t, 3], [b, t, 1], [b, u, 1], [a, u, 3]])), w, 5, 0, 5, 3, 10);
  G.pad = part().add('polymer', seg(72, 104, 428, 607), seg(104.6, 110, 430, 604, 41), seg(110.6, 118, 431, 603, 41), seg(118.6, 137.6, 429, 604), plate(poly(T.p([[134, 556, 1], [199, 556, 2], [201, 570, 4], [204, 598, 4], [181, 606, 5], [134, 606, 2]])), 36, 4, 0, 4, 3))
    .add('rubber', plate(poly(T.p([[74, 425, 2], [55, 427, 5], [51, 440, 12], [54, 520, 120], [53, 608, 5], [74, 609, 2]])), 44.6, 6, 0, 6, 4, 12)).add('steel', ...[1, -1].flatMap(q => [107, 124].map(u => box(T.x(u - 3), T.x(u + 3), T.y(551), T.y(489), q > 0 ? 19.8 : -22, q > 0 ? 22 : -19.8, .6))), ...[1, -1].map(q => plate(poly(T.p([[156, 576, 2], [180, 576, 3], [200, 588, 3], [196, 597, 3], [156, 597, 2]])), 3, 1, q * 18.2, 3)), ...screws([[T.x(141), T.y(587), 3.2]], 18.4)).add('dark', ...screws([[T.x(191), T.y(589), 4]], 20)).done();

  G.trigger = part().add('steel', plate(poly(T.p([[494, 490], [496, 512, 8], [501, 532, 10], [508, 541, 1], [510, 540, 1], [506, 520, 10], [513, 502, 6], [516, 490]])), 7.4, 1.6, 0, 4, 1.2)).done(T.x(503), T.y(492), 0);

  // ── 彈匣 ──
  const mb = cut(plate(poly(T.p([[568, 434, 1], [568, 572, 2], [697, 558, 2], [696, 434, 1]])), 27, 2.4, 0, 4, 2), box(10, 108, -26, 0, -10.6, 10.6, 1)), rounds = new THREE.Group();
  for (let i = 0; i < 2; i++) { const c = round338(mats); c.position.set(11, -19 - i * 13, i ? -4 : 4); rounds.add(c); }
  G.magazine = part().add('magazine', mb, ...[1, -1].flatMap(q => [[588, 7], [612, 26], [668, 40]].map(([u, w]) => plate(poly([[T.x(u) - w * .4, -56, 2], [T.x(u) - w * .4, T.y(566 - (u - 568) * .1), 2], [T.x(u) + w * .4, T.y(566 - (u - 568) * .1), 2], [T.x(u) + w * .4, -56, 2]]), 2.4, .9, q * 13.4, 2))), plate(poly(T.p([[565, 571, 1], [566, 582, 2], [700, 568, 2], [700, 556, 1]])), 31, 1.6, 0, 3, 1.4)).done(); G.magazine.add(rounds);

  // ── 瞄準鏡 ──
  const tube = cut(lathe([[-138, 19.4], [-136, 22], [-68, 22], [-66, 23.4], [-40, 23.4], [-38, 20], [-30, 17], [96, 17], [122, 17.4], [206, 34.6], [308, 34.6], [310, 33.4]], 60), rod(250, 330, 31.4, .6, 48), rod(-160, -130, 18.6, .6, 40));
  const knob = (g: Geo) => move(g, 36, SY, 0), tw = () => lathe([[14, 15], [24, 15], [25, 16.4], [43, 16.4], [45, 15]], 40);
  const ring = [2, 78].flatMap(x => [cut(cut(rod(x - 13, x + 13, 22, 2, 44).translate(0, SY, 0), rod(x - 30, x + 30, 16.9, .1, 40).translate(0, SY, 0)), box(x - 1, x + 1, SY - 30, SY + 30, -30, 30, .1)), ...[1, -1].flatMap(q => [x - 6, x + 6].map(u => pin(u, SY - 14, 4, q > 0 ? 15 : -21, q > 0 ? 21 : -15, .8, 6)))]);
  G.scope = part().add('anodized', move(tube, 0, SY, 0), knob(rot(tw(), 'z', P / 2)), knob(rot(tw(), 'y', -P / 2)), knob(rot(lathe([[14, 13], [34, 13], [36, 11.6]], 36), 'y', P / 2)), ...[...Array(22)].map((_, i) => rot(box(-64, -43, 22.8, 24.4, -1.5, 1.5, .5), 'x', i * P / 11).translate(0, SY, 0) as Geo), ...ring,
    alongX(poly([[-15, 21, 1], [-15, 32, 2], [-12, 57, 3], [12, 57, 3], [15, 32, 2], [15, 21, 1], [10.8, 21], [10.8, 29.8], [-10.8, 29.8], [-10.8, 21]]), -11, 15, 1.2, 3), alongX(poly([[-15, 21, 1], [-15, 32, 2], [-12, 57, 3], [12, 57, 3], [15, 32, 2], [15, 21, 1], [10.8, 21], [10.8, 29.8], [-10.8, 29.8], [-10.8, 21]]), 65, 91, 1.2, 3), alongX(poly([[-13.6, 30, 1], [-12.6, 39, 2], [12.6, 39, 2], [13.6, 30, 1]]), 13, 67, .8, 2)).add('steel', pin(2, 26, 5, 14, 20, .8, 6), pin(78, 26, 5, 14, 20, .8, 6)).done();
  for (const [x0, r0, s] of [[256, 31.2, 1], [-135, 18.4, -1]] as const) { const m = new THREE.Mesh(move(lathe(s > 0 ? [[x0 - 6, r0], [x0, r0], [x0 + 3, r0 * .6], [x0 + 4, 1]] : [[x0 - 4, 1], [x0 - 3, r0 * .6], [x0, r0], [x0 + 6, r0]], 40), 0, SY, 0), new THREE.MeshPhysicalMaterial({ color: 0x182430, roughness: .06, metalness: .4, clearcoat: 1, iridescence: .5 })); G.scope.add(m); }

  // ── 腳架座 ──
  G.mount = part().add('steel', lathe([[T.x(1078), 6.6], [T.x(1106), 6.6], [T.x(1114), 8], [T.x(1121), 8.8], [T.x(1123), 8]], 36).translate(0, T.y(470), 0)).add('polymer', plate(poly(T.p([[971, 490, 1], [970, 501, 3], [989, 503, 1], [990, 510, 2], [1008, 511, 2], [1010, 505, 1], [1050, 505, 2], [1050, 490, 1]])), 27, 2, 0, 3, 1.6)).add('steel', pin(T.x(999), T.y(504), 4, -17, 17, 1), pin(T.x(1034), T.y(498), 2.6, -14.6, 14.6, .6)).done();

  const pose = newPose(), a = assemble(INFO, G, 790, [54, 0, 20]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.rotation.x = -Math.max(pose.turn, Math.min(1, pose.bolt * 20)) * 1.05 * k; G.bolt.position.x -= pose.bolt * TRAVEL * k; G.trigger.rotation.z = -pose.trigger * .16;
    G.magazine.position.y -= pose.mag * 260; G.magazine.position.x -= Math.max(0, pose.mag - .3) * 40; G.magazine.visible = pose.magVisible; rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: AWM, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round338(mats, live), options: {},
    show: { scale: .66, center: [190, -30], round: [250, -170] }, view: { eye: () => -.23, hip: [.095, .06, .06], flip: 0 } };
}
