import * as THREE from 'three';
import { REM870 } from '../data/weapons';
import { alongX, box, cut, lathe, move, pin, plate, poly, rod, rot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, mark, newPose, Part, round12, sym, type Gun, type PartInfo } from './kit';

/** Remington 870 警用型：原點在機匣前緣的槍管軸線。槍管 457 mm、全長 978 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '457 mm，12 號，附步槍式瞄具', explode: [170, 40, 0] },
  tube: { name: '管狀彈倉', note: '含延長管，共 6 發', explode: [170, -30, 0] },
  forend: { name: '護木與推桿', note: '每發之後拉到底再推回', explode: [110, -96, 0] },
  bolt: { name: '槍機', note: '單凸筍閉鎖於槍管延伸套', explode: [-20, 84, 0] },
  receiver: { name: '機匣', note: '整塊鋼材銑製', explode: [0, 0, 0] },
  lower: { name: '擊發組與護弓', note: '前緣附保險橫銷', explode: [-10, -70, 0] },
  trigger: { name: '扳機', note: '單發', explode: [10, -120, 0] },
  shell: { name: '霰彈', note: '2¾ 吋，由機匣下方逐發裝填', explode: [10, -84, 0] },
  stock: { name: '聚合物槍托', note: '半手槍式握把', explode: [-130, 0, 0] },
};
const P = Math.PI, TY = -27, TRAVEL = 96;

export function buildRem870(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x232326); mats.steel.roughness = .4;

  // ── 槍管 ──
  const brl = cut(lathe([[-30, 12.4], [30, 12.4], [60, 11.6], [180, 10.9], [426, 10.7], [427, 10.2]], 48), rod(200, 440, 9.25, .1, 36));
  const sight = [plate(poly([[388, 9], [398, 18.4, 2], [412, 27, .8], [416, 27, .5], [418, 9]]), 5, .6, 0, 2), cut(box(82, 122, 9, 17, -5, 5, 1), box(94, 110, 15.4, 20, -8, 8, .2)), cut(box(84, 87, 15, 28, -8, 8, .6), box(80, 90, 24.6, 32, -1.6, 1.6, .1)), box(84, 118, 15.6, 17.4, -4, 4, .5)];
  const lug = cut(plate(poly([[318, -9], [318, TY, 2], [334, TY, 2], [334, -9]]), 12, 1), move(rod(300, 350, 12.8, .1, 32), 0, TY, 0));
  G.barrel = part().add('steel', brl, ...sight, lug, cut(move(rod(317, 335, 15.2, 1, 40), 0, TY, 0), move(rod(300, 350, 12.8, .1, 36), 0, TY, 0))).add('bolt', move(rot(rod(0, 1.2, 1.7, .3, 16), 'y', P), 412.4, 25.2, 0)).add('dark', rod(198, 424, 9.2, .1, 24)).done();

  // ── 管狀彈倉 ──
  const knurl: Geo[] = []; for (let i = 0; i < 24; i++) knurl.push(rot(box(302, 316, 13.4, 14.9, -.9, .9, .3), 'x', i / 24 * P * 2)); for (const k of knurl) k.translate(0, TY, 0);
  const clamp = plate(poly([[372, 2, 2], [372, TY - 6, 2], [390, TY - 6, 2], [390, 2, 2]]), 7, 1, 14, 2), clamp2 = plate(poly([[372, 2, 2], [372, TY - 6, 2], [390, TY - 6, 2], [390, 2, 2]]), 7, 1, -14, 2);
  G.tube = part().add('steel', move(rod(-4, 302, 12.4, .5, 44), 0, TY, 0), move(lathe([[300, 14], [317, 14], [318, 12.8], [404, 12.8], [408, 11.6], [412, 8]], 44), 0, TY, 0), ...knurl, clamp, clamp2, pin(381, -13, 3, -19, 19, .6)).done();

  // ── 護木 ──
  let fe = alongX(sym([[8, -47, 6], [18.4, -40, 9], [21, -26, 8], [17.6, -11, 5], [13, -7.4, 2]]), 112, 248, 3, 4, 10);
  fe = cut(fe, move(rod(90, 270, 13.4, .1, 36), 0, TY, 0)); fe = cut(fe, rod(90, 270, 13, .1, 36));
  for (let i = 0; i < 13; i++) fe = cut(fe, move(rot(new THREE.TorusGeometry(25.4, 1.7, 8, 44), 'y', P / 2), 126 + i * 9, -26, 0));
  G.forend = part().add('polymer', fe).add('bolt', ...[1, -1].map(s => box(-70, 128, -31, -21, s > 0 ? 12.6 : -14.6, s > 0 ? 14.6 : -12.6, .5))).done();

  // ── 機匣 ──
  let rec = plate(poly([[0, 18, 3], [0, -41, 5], [-24, -46, 6], [-196, -46, 6], [-216, -30, 10], [-222, 0, 10], [-206, 18, 12]]), 32, 5, 0, 6, 5, 10);
  rec = cut(rec, box(-206, 6, -14, 13.4, -12.6, 12.6, 2)); rec = cut(rec, box(-160, 6, -60, -13, -12, 12, 1));
  rec = cut(rec, plate(poly([[-112, -10, 4], [-112, 9.6, 4], [-32, 9.6, 3], [-32, -10, 3]]), 20, 0, 18)); // 拋殼口
  G.receiver = part().add('steel', rec, ...[-150, -204].map(x => pin(x, -33, 2.8, -16.6, 16.6, .5))).add('dark', box(-204, -161, -44, -14, -11, 11, .5)).done();
  G.receiver.add(mark(['MODEL 870', '12 GA   2¾″ / 3″'], 56, 12, -96, -4, -16.1, true, 52));

  // ── 槍機 ──
  G.bolt = part().add('bolt', cut(rod(-118, -31, 11.4, 1, 40), box(-40, -20, -3, 3, 8, 16, .3)), box(-112, -44, -18, -8, -9, 9, 1.5), box(-60, -32, 1.2, 4, 9.6, 12.2, .5)).done();

  // ── 擊發組 ──
  const house = box(-212, -128, -52, -30, -9.4, 9.4, 1.6);
  const guard = plate(poly([[-126, -46], [-124, -54, 3], [-132, -70, 8], [-144, -78, 8], [-182, -79, 10], [-206, -66, 10], [-216, -52, 4], [-216, -46], [-206, -46], [-200, -62, 8], [-181, -73, 9], [-146, -73, 7], [-137, -67, 6], [-132, -54, 4], [-132, -46]]), 13, 1.6, 0, 3);
  const carrier = plate(poly([[-140, -44, 1], [-140, -39, 1], [-30, -39, 2], [-26, -42, 1]]), 19, 1, 0, 2);
  G.lower = part().add('steel', house, guard, carrier, pin(-204, -56, 3.6, -8.4, 8.4, .6)).done();
  G.trigger = part().add('steel', plate(poly([[-182, -48], [-183, -56, 5], [-187, -63, 5], [-182, -72, 1.6], [-185.4, -73.2, 1.6], [-193, -62, 6], [-191, -48]]), 8, 1.6, 0, 4)).done(-187, -48, 0);
  G.shell = new THREE.Group(); { const s = round12(mats); s.position.set(-108, TY, 0); G.shell.add(s); }

  // ── 槍托 ──
  const st = cut(plate(poly([[-200, 17, 3], [-200, -48, 3], [-226, -53, 10], [-250, -76, 16], [-276, -80, 12], [-292, -68, 16], [-330, -64, 40], [-538, -122, 5], [-538, 0, 6], [-300, 4, 60], [-262, -2, 24], [-226, 13, 14]]), 37, 12, 0, 10, 8, 12), box(-215.5, -180, -80, 40, -30, 30, .1));
  const neck = alongX(sym([[11, -49, 6], [17.4, -36, 9], [17.4, 2, 9], [9, 16.6, 7]]), -236, -211, 2.4, 4, 10);
  const pad = plate(poly([[-538, 1, 5], [-538, -122, 5], [-551, -121, 6], [-549, -60, 40], [-551, -4, 6]]), 38, 4, 0, 5);
  const rib: Geo[] = []; for (let i = 0; i < 5; i++) rib.push(box(-546, -541, -22 - i * 18, -13 - i * 18, -19.6, 19.6, .8));
  const check: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 9; i++) check.push(box(-272 - i * .4, -248 - i * .4, -62 + i * 4, -60.6 + i * 4, s > 0 ? 17.8 : -19, s > 0 ? 19 : -17.8, .3));
  G.stock = part().add('polymer', st, neck, ...check).add('rubber', cut(pad, ...rib)).add('steel', move(rot(new THREE.TorusGeometry(8, 1.6, 10, 26), 'x', .1), -480, -113, 0)).done();

  const pose = newPose(), a = assemble(INFO, G, 432, [-70, 2, 20]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = pose.bolt * k;
    G.forend.position.x -= b * TRAVEL; G.bolt.position.x -= b * 82; G.trigger.rotation.z = -pose.trigger * .2;
    // 裝填：霰彈由下方送入，再往前推進彈倉
    const load = pose.magVisible && pose.mag > 0 && k > .99, m = pose.mag, up = Math.min(1, m / .55), fwd = Math.max(0, (m - .55) / .45);
    G.shell.visible = pose.explode > .02 || load; if (load) { G.shell.position.y -= (1 - up) * 90; G.shell.position.x += -30 * (1 - up) + fwd * 100; G.shell.rotation.z = (1 - up) * .5; } else G.shell.rotation.z = 0;
  };
  update();
  return { spec: REM870, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: () => round12(mats), options: {},
    show: { scale: .88, center: [-62, -50], round: [40, -150] }, view: { eye: () => -.28, hip: [.08, .07, .05], flip: 0, flash: 1.4 } };
}
