import * as THREE from 'three';
import { AWM } from '../data/weapons';
import { alongX, box, cut, lathe, loft, move, pin, plate, poly, rail, rod, rot, slot, wire, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round338, screws } from './common';
import { assemble, holed, mark, newPose, Part, sym, type Gun, type PartInfo } from './kit';

/** Accuracy International AWM：依右側照描出輪廓。原點為槍管軸線；槍管 686 mm、全長約 1230 mm。 */
const INFO: Record<string, PartInfo> = {
  brake: { name: '制退器', note: '兩側排氣', explode: [280, 0, 0] },
  barrel: { name: '槍管', note: '686 mm，不鏽鋼，縱向溝槽', explode: [190, 0, 0] },
  receiver: { name: '機匣', note: '黏合並以螺栓固定在鋁合金底座', explode: [0, 40, 0] },
  bolt: { name: '槍機', note: '六凸筍，拉柄抬 60 度', explode: [-150, 90, 0] },
  scope: { name: '8 倍瞄準鏡', note: '56 mm 物鏡，軸高 75 mm', explode: [0, 160, 0] },
  stock: { name: '拇指孔槍托', note: '聚合物外殼包住鋁合金底座', explode: [0, -40, 0] },
  cheek: { name: '貼腮板', note: '高低可調', explode: [-40, 90, 0] },
  pad: { name: '托底', note: '墊片調整長度', explode: [-150, 0, 0] },
  trigger: { name: '兩段式扳機', note: '1.5–2 kg 可調', explode: [0, -100, 0] },
  magazine: { name: '5 發彈匣', note: '.338 Lapua Magnum', explode: [20, -150, 0] },
  bipod: { name: '兩腳架', note: '向前收折', explode: [120, -90, 0] },
};
const P = Math.PI, SY = 75, TRAVEL = 112;

export function buildAWM(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.olive.color.set(0x2f3629); mats.olive.roughness = .66;

  // ── 制退器與槍管 ──
  G.brake = part().add('steel', cut(cut(alongX(poly([[-15, -13, 5], [-15, 13, 5], [-9, 17.6, 4], [9, 17.6, 4], [15, 13, 5], [15, -13, 5], [9, -17.6, 4], [-9, -17.6, 4]]), 707, 790, 2, 4), rod(700, 800, 5.2, .1, 28)), ...[724, 742, 760].map(x => plate(poly([[x - 4, -11, 2], [x - 6, 11, 2], [x + 3, 11, 2], [x + 5, -11, 2]]), 60, .1, 0, 1))), rod(700, 709, 13.4, 1, 36)).done();
  const fl = [...Array(8)].map((_, i) => rot(rot(plate(slot(530, 0, 330, 4.6), 5, .1, 14.6, 1), 'x', 0), 'x', i * P / 4 + .39));
  G.barrel = part().add('steel', cut(lathe([[176, 16.4], [184, 15.6], [240, 14.8], [350, 13.8], [704, 12.4], [708, 11]], 56), ...fl)).add('dark', rod(709, 712, 4.2, .1, 16)).done();

  // ── 機匣 ── 平底圓頂，右側長方形拋殼口
  let rc = alongX(sym([[15.6, -13, 1], [16.8, 0, 8], [13, 11, 6], [7.8, 14, 2]]), -118, 180, 1.2, 3, 10); rc = cut(rc, rod(-130, 176, 11.4, .1, 36)); rc = cut(rc, plate(poly([[26, -9, 2], [26, 8, 4], [114, 8, 4], [114, -9, 2]]), 24, 0, 16)); rc = cut(rc, box(12, 116, -30, -8, -10.6, 10.6, 1));
  rc = cut(rc, plate(poly([[-112, -8, 2], [-112, 6, 2], [-10, 6, 2], [-10, -8, 2]]), 16, 0, 16)); // 拉柄溝
  G.receiver = part().add('steel', rc, rail(-40, 200).translate(0, 23, 0), box(-40, 200, 12, 16, -8, 8, .8), box(176, 184, -15, 10, -14, 14, 1), pin(120, -5, 1.8, 15, 17.4, .3)).add('dark', rod(118, 176, 11.3, .1, 24)).done();
  G.receiver.add(mark(['ACCURACY INTERNATIONAL  ENGLAND', '.338 LAPUA MAG    08-SM-2283'], 58, 10, 146, 2, -17.1, true, 27));

  // ── 槍機 ── 抬柄時整支旋轉
  const kn = [...Array(16)].map((_, i) => rot(box(-148, -138, 10.2, 11.6, -.9, .9, .3), 'x', i * P / 8)), hx = -122;
  const arm = wire([[hx, -5, 9], [hx - 1, -14, 20], [hx - 3, -27, 33], [hx - 4, -37, 42]], 4.2, 40), ball = move(rot(lathe([[-14, 3], [-11, 9], [-5, 12.6], [2, 13.2], [8, 11.4], [12, 7], [13.4, 2]], 36), 'y', -P / 2), 0, 0, 0);
  ball.rotateX(.78); ball.translate(hx - 4.4, -45, 49);
  G.bolt = part().add('bolt', cut(rod(-134, 26, 10.8, .8, 44), rod(20, 30, 7.6, .2, 28)), arm, ...[0, 1, 2].map(i => rot(box(17, 25, 9.6, 11.2, -3, 3, .4), 'x', i * P * 2 / 3 + .4)), ...[...Array(5)].map((_, i) => rot(plate(slot(-60, 0, 90, 2.4), 1, .3, 10.8, 1), 'x', i * P * 2 / 5 + .8))).add('steel', rod(-166, -134, 11, 1.6, 40), ...kn, ball).done();

  // ── 槍托 ──
  let st = plate(holed(poly([[-332, -14, 9], [-332, -152, 10], [-308, -153, 10], [-304, -114, 8], [-226, -113, 14], [-186, -147, 14], [-148, -150, 10], [-120, -161, 14], [-86, -164, 12], [-75, -112, 12], [-57, -86, 8], [-54, -66, 9], [-14, -64, 5], [-16, -96, 10], [6, -92, 10], [30, -89, 10], [40, -80, 10], [54, -78, 10], [66, -85, 10], [104, -80, 10], [178, -59, 14], [374, -57.6, 16], [374, -9, 16], [-60, -12, 9], [-150, -14, 9], [-200, -20, 20]]),
    poly([[-150, -63, 12], [-138, -57, 10], [-114, -58, 8], [-105, -74, 14], [-116, -99, 18], [-146, -112, 16], [-165, -92, 20]], true)), 46, 9, 0, 8, 7, 12);
  const guard = plate(poly([[-74, -104, 3], [-52, -106, 9], [-18, -106, 10], [2, -96, 3], [0, -86, 3], [-12, -90, 4], [-20, -96, 7], [-46, -97, 9], [-58, -84, 5], [-68, -88, 3]]), 26, 3, 0, 5, 3, 10); // 護弓另成一件：太細，容不下槍托的大倒角
  st = cut(st, box(-150, 380, -12.6, 40, -16.2, 16.2, 1)); st = cut(st, rod(170, 400, 18, .1, 40)); st = cut(st, box(-4, 105, -130, -5, -15.4, 15.4, 1.6), box(-52, -28, -80, -8, -4.8, 4.8, .3));
  st = cut(st, plate(poly([[-140, -14], [-141, 4], [-104, 4], [-104, -14], [-112, -30, 6], [-132, -30, 6]]), 30, .1, 26, 1)); // 拉柄缺口
  st = cut(st, ...[1, -1].flatMap(q => [plate(poly([[356, -28, 4], [350, -36, 6], [362, -45, 8], [371, -37, 6], [369, -25, 5]]), 4, .8, q * 23, 2), plate(poly([[-228, -56, 8], [-226, -104, 6], [-306, -104, 6], [-306, -56, 8]]), 2.4, .8, q * 23, 2), plate(slot(-160, -128, 3, 42), 3, .6, q * 23, 2).translate(0, 0, 0)]));
  G.stock = part().add('olive', st, guard).add('steel', ...screws([[-95, -43, 5.6], [18, -51, 5.6], [130, -52, 5.6], [234, -42, 5.6], [331, -43, 5.6], [-147, -43, 5.6], [-218, -103, 5.6], [-93, -137, 5.6]], 22.6), ...screws([[-95, -43, 2.4], [18, -51, 2.4], [130, -52, 2.4], [234, -42, 2.4], [331, -43, 2.4], [-147, -43, 2.4], [-218, -103, 2.4], [-93, -137, 2.4]], 23.2), ...screws([[-223, -38, 7.4]], 23.6), box(-152, 372, -14, -9, -17, -15.4, .4), wire([[308, -57, 0], [311, -66, 0], [318, -66, 0], [321, -57, 0]], 1.8, 30), pin(-38, -72, 2.6, -11, 11)).done();

  // ── 貼腮板與托底 ──
  G.cheek = part().add('olive', cut(cut(loft([[-338, 5, -330, -4, 9, 2.2], [-322, 16, -322, -5, 15, 2.4], [-300, 19, -300, -5, 17.4, 2.6], [-200, 19, -200, -5, 17.4, 2.6], [-184, 12, -182, -5, 14, 2.4]], 3, 6, 44), alongX(poly([[-12.2, 40], [-12.2, -4, 4], [-7, -11.6, 4], [7, -11.6, 4], [12.2, -4, 4], [12.2, 40]]), -292, -160, 0, 1)), box(-292, -160, 2, 40, 0, 30, .1))).add('steel', ...[-256, -241, -208].map(x => move(rot(rod(-26, -12, 3.4, .4, 20), 'z', P / 2), x, 0, 0))).done();
  const seg = (x0: number, x1: number, lean: number) => plate(poly([[x0 - lean, -152, 4], [x0, 0, 8], [x1, 0, 5], [x1 - lean * .6, -154, 3]]), 42, 5, 0, 5, 4, 10);
  G.pad = part().add('polymer', seg(-352, -331, 4), seg(-367, -352.4, 4)).add('rubber', plate(poly([[-404, -152, 8], [-394, -60, 80], [-392, 2, 9], [-366, 3, 4], [-370, -154, 3]]), 44, 6, 0, 6, 5, 12), ...[...Array(11)].map((_, i) => box(-398 - i * .7, -390, -20 - i * 12, -13 - i * 12, -15, 15, 1.6))).add('steel', pin(-341, -30, 3, -21.6, 21.6), pin(-341, -120, 3, -21.6, 21.6)).done();
  // 後腳釘
  G.pad.add(part().add('steel', move(rot(lathe([[-172, 6], [-170, 18], [-162, 19], [-160, 10], [-146, 10], [-144, 15], [-134, 15], [-132, 8], [-112, 7]], 32), 'z', P / 2), -300, 0, 0)).done());

  G.trigger = part().add('steel', plate(poly([[-36, -58], [-38, -72, 6], [-39, -84, 8], [-31, -93, 2], [-35, -94.4, 1], [-45, -84, 9], [-46, -70, 6], [-45, -58]]), 7, 1.6, 0, 4)).done(-40, -58, 0);

  // ── 彈匣 ──
  const mb = cut(plate(poly([[2, -12, 1], [0, -122, 4], [98, -115, 4], [101, -12, 1]]), 27, 2.4, 0, 4), box(5, 98, -26, 0, -10.6, 10.6, 1)), rounds = new THREE.Group();
  for (let i = 0; i < 2; i++) { const c = round338(mats); c.position.set(5, -19 - i * 13, i ? -4 : 4); rounds.add(c); }
  G.magazine = part().add('magazine', mb, ...[1, -1].flatMap(q => [22, 66].map(x => plate(slot(x, -88, 6, 44), 2, .8, q * 13.4, 2))), move(rot(box(-1, 101, -3, 2, -14.6, 14.6, 1.2), 'z', .07), 0, -122, 0)).done(); G.magazine.add(rounds);

  // ── 瞄準鏡 ──
  const tube = cut(lathe([[-138, 19.4], [-136, 22], [-68, 22], [-66, 23.4], [-40, 23.4], [-38, 20], [-30, 17], [96, 17], [122, 17.4], [206, 34.6], [308, 34.6], [310, 33.4]], 60), rod(250, 330, 31.4, .6, 48), rod(-160, -130, 18.6, .6, 40));
  const knob = (g: Geo) => move(g, 36, SY, 0), tw = () => lathe([[14, 15], [24, 15], [25, 16.4], [43, 16.4], [45, 15]], 40);
  const ring = [2, 78].flatMap(x => [cut(cut(rod(x - 13, x + 13, 22, 2, 44).translate(0, SY, 0), rod(x - 30, x + 30, 16.9, .1, 40).translate(0, SY, 0)), box(x - 1, x + 1, SY - 30, SY + 30, -30, 30, .1)), ...[1, -1].flatMap(q => [x - 6, x + 6].map(u => pin(u, SY - 14, 4, q > 0 ? 15 : -21, q > 0 ? 21 : -15, .8, 6)))]);
  G.scope = part().add('anodized', move(tube, 0, SY, 0), knob(rot(tw(), 'z', P / 2)), knob(rot(tw(), 'y', -P / 2)), knob(rot(lathe([[14, 13], [34, 13], [36, 11.6]], 36), 'y', P / 2)), ...[...Array(22)].map((_, i) => rot(box(-64, -43, 22.8, 24.4, -1.5, 1.5, .5), 'x', i * P / 11).translate(0, SY, 0) as Geo), ...ring,
    alongX(poly([[-15, 14.6, 1], [-15, 25, 2], [-12, 57, 3], [12, 57, 3], [15, 25, 2], [15, 14.6, 1], [10.8, 14.6], [10.8, 23.2], [-10.8, 23.2], [-10.8, 14.6]]), -26, 92, 1.2, 3)).add('steel', pin(8, 19, 5, 14, 20, .8, 6), pin(62, 19, 5, 14, 20, .8, 6)).done();
  for (const [x0, r0, s] of [[256, 31.2, 1], [-135, 18.4, -1]] as const) { const m = new THREE.Mesh(move(lathe(s > 0 ? [[x0 - 6, r0], [x0, r0], [x0 + 3, r0 * .6], [x0 + 4, 1]] : [[x0 - 4, 1], [x0 - 3, r0 * .6], [x0, r0], [x0 + 6, r0]], 40), 0, SY, 0), new THREE.MeshPhysicalMaterial({ color: 0x182430, roughness: .06, metalness: .4, clearcoat: 1, iridescence: .5 })); G.scope.add(m); }

  // ── 兩腳架 ── 收折在槍管下方
  const leg = (q: number) => [move(rot(rod(392, 520, 6.6, 1, 28), 'z', .0), 0, -44, q * 13), move(rod(515, 610, 5, .8, 24), 0, -44, q * 13), move(lathe([[606, 6], [608, 9], [622, 9], [626, 5]], 24), 0, -44, q * 13), move(rod(505, 522, 8, 1.4, 28), 0, -44, q * 13)];
  G.bipod = part().add('steel', plate(poly([[368, -24, 3], [368, -58, 4], [388, -60, 6], [404, -54, 6], [404, -34, 5], [390, -26, 4]]), 34, 3, 0, 4), pin(388, -44, 6, -21, 21, 1), ...leg(1), ...leg(-1)).done();

  const pose = newPose(), a = assemble(INFO, G, 790, [70, 0, 20]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.rotation.x = -Math.max(pose.turn, Math.min(1, pose.bolt * 20)) * 1.05 * k; G.bolt.position.x -= pose.bolt * TRAVEL * k; G.trigger.rotation.z = -pose.trigger * .16;
    G.magazine.position.y -= pose.mag * 260; G.magazine.position.x -= Math.max(0, pose.mag - .3) * 40; G.magazine.visible = pose.magVisible; rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: AWM, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round338(mats, live), options: {},
    show: { scale: .66, center: [190, -30], round: [250, -170] }, view: { eye: () => -.23, hip: [.095, .06, .06], flip: 0 } };
}
