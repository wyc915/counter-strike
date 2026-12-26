import * as THREE from 'three';
import { DEAGLE } from '../data/weapons';
import { alongX, box, cut, move, pin, plate, poly, rod, rot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, mark, newPose, Part, round50ae, sym, type Gun, type PartInfo } from './kit';

/** Desert Eagle Mark XIX .50 AE：原點在槍管後端的軸線。槍管 152 mm、全長 273 mm、高 159 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '固定式槍管', note: '152 mm，上方有鏡座溝槽', explode: [50, 34, 0] },
  slide: { name: '滑套', note: '兩側長臂包住槍管下方', explode: [-14, 34, 0] },
  bolt: { name: '迴轉槍機', note: '多凸筍閉鎖，像步槍', explode: [-14, 74, 0] },
  piston: { name: '活塞與復進簧', note: '導氣式，火藥氣體推動短活塞', explode: [56, 0, 0] },
  frame: { name: '底把', note: '鋼製', explode: [0, -22, 0] },
  grips: { name: '橡膠握把片', note: '兩側防滑紋', explode: [0, -22, 60] },
  trigger: { name: '扳機', note: '單動', explode: [58, -44, 0] },
  hammer: { name: '擊錘', note: '滑套後退時壓倒待擊', explode: [-48, 0, 0] },
  magazine: { name: '7 發彈匣', note: '.50 AE，單排', explode: [-16, -84, 0] },
};
const P = Math.PI, T = 11 * P / 180, TRAVEL = 46;

export function buildDeagle(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x1f1f21); mats.steel.roughness = .3;

  // ── 槍管 ── 梯形截面，頂面有鏡座橫溝
  let brl = alongX(sym([[15.4, -9.6, 1], [15.4, -1, 5], [8.6, 14, 3], [7.4, 18, .8]]), 0, 152, 1.4, 3, 8);
  brl = cut(brl, rod(20, 170, 6.35, .1, 36)); brl = cut(brl, rod(149.5, 160, 8.4, 1.6, 36)); brl = cut(brl, rod(-10, 34, 7, .1, 32));
  const slots: Geo[] = []; for (let i = 0; i < 7; i++) slots.push(box(38 + i * 12, 42.6 + i * 12, 15.4, 24, -14, 14, .4)); brl = cut(brl, ...slots);
  for (const s of [1, -1]) brl = cut(brl, plate(poly([[16, 0.5, 2], [16, 5, 2], [136, 5, 2], [136, 0.5, 2]]), 3, .8, s * 16.4, 2));
  const front = plate(poly([[133, 17], [142, 25.4, 1], [147, 25.4, .6], [148, 17]]), 3.4, .4);
  G.barrel = part().add('steel', brl, front).add('dark', rod(18, 146, 6.3, .1, 20)).done();
  G.barrel.add(mark(['DESERT EAGLE  .50 AE'], 62, 5, 74, -4.6, -15.5, true, 38));

  // ── 滑套 ──
  let sl = alongX(sym([[15.9, -17, 1], [15.9, 2, 4], [10.4, 15, 4], [8, 19.4, 2]]), -106, -1, 1.4, 3, 8);
  sl = cut(sl, box(-44, 6, -10.2, 30, -8.4, 30, 1)); // 拋殼口：上方與右側
  sl = cut(sl, rod(-62, 6, 10.4, .1, 36));
  for (const s of [1, -1]) { const g: Geo[] = []; for (let i = 0; i < 9; i++) g.push(box(-101 + i * 4, -98.8 + i * 4, -14, 4.4, s > 0 ? 14.7 : -20, s > 0 ? 20 : -14.7, .3)); sl = cut(sl, ...g); }
  const arms = [1, -1].map(s => plate(poly([[-4, -21.6, 1], [-4, -10.2, 1], [138, -10.2, 1.5], [141, -13, 2], [141, -21.6, 1.5]]), 5.6, .8, s * 13.1, 2));
  const nose = cut(box(124, 141, -21.6, -10.4, -13, 13, 1), rod(110, 150, 4.6, .1, 24).translate(0, -16, 0));
  const rear = cut(box(-101, -90, 18, 26.2, -9.5, 9.5, .9), box(-110, -80, 21.8, 30, -1.9, 1.9, .1));
  const safety = [1, -1].flatMap(s => [pin(-84, -1, 4.6, s > 0 ? 14 : -18.4, s > 0 ? 18.4 : -14, .6, 24), plate(poly([[-87, 2.6, 3], [-87, -4.6, 3], [-66, -5.6, 2], [-64, 1, 2]]), 3, .8, s * 17.4, 2)]);
  G.slide = part().add('steel', sl, ...arms, nose, rear, ...safety).done();

  // ── 槍機 ──
  const lugs = [0, 1, 2, 3].map(i => rot(box(-8, -2, 7, 10, -2.4, 2.4, .4), 'x', i * P / 2 + P / 4));
  G.bolt = part().add('bolt', cut(rod(-60, -1.5, 8.7, .8, 36), box(-4, 4, -3, 3, 6, 12, .2)), ...lugs, box(-40, -6, 7.4, 9.6, -2, 2, .5)).done();

  // ── 活塞與復進簧 ──
  const spring: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 26; i++) spring.push(move(rot(new THREE.TorusGeometry(3.1, .55, 6, 14), 'y', P / 2), 14 + i * 4, -26, s * 5.6));
  G.piston = part().add('bolt', move(rod(24, 118, 4.2, .6, 24), 0, -16, 0), ...[1, -1].map(s => move(rod(8, 118, 1.8, .3, 12), 0, -26, s * 5.6)), ...spring).done();

  // ── 底把 ──
  let fr = plate(poly([[118, -21, 2], [118, -33, 4], [58, -38, 8], [-14, -42, 8], [-24, -70, 14], [-40, -129, 3], [-97, -118, 3], [-91, -102, 18], [-83, -72, 22], [-91, -50, 16], [-117, -38, 6], [-120, -28, 4], [-104, -17.4, 3], [-20, -17.4, 2], [-10, -21, 2]]), 27.5, 3, 0, 4);
  fr = cut(fr, box(4, 114, -31, 0, -10.6, 10.6, 1));
  fr = cut(fr, move(rot(box(-23.6, 23.6, -130, 20, -9.4, 9.4, 1), 'z', -T), -47, -16, 0));
  const guard = plate(poly([[60, -34], [57, -60, 8], [50, -79, 7], [42, -82, 6], [6, -83, 8], [-20, -74, 8], [-30, -60, 4], [-20, -56], [-13, -69, 8], [6, -78, 7], [42, -77, 6], [51, -60, 6], [53, -34]]), 14, 1.3, 0, 3);
  G.frame = part().add('steel', fr, guard, pin(16, -29, 3, -15.6, 15.6, .6), plate(poly([[-14, -19, 1.5], [-14, -24, 2], [14, -26.5, 2], [30, -24, 2], [30, -20, 1]]), 2.6, .6, -15, 2), pin(-28, -58, 4.4, -17.4, 0, .8)).done();

  // ── 握把片 ──
  const panel = poly([[-20, -47, 4], [-31, -74, 14], [-43, -124, 4], [-92, -114.6, 4], [-86, -100, 16], [-78, -74, 20], [-85, -52, 10], [-80, -46, 5]]);
  const ridges: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 13; i++) { const y = -62 - i * 4.4, x = -52 - i * .95; ridges.push(move(rot(box(-17, 17, -.8, .8, -.7, .7, .3), 'z', -.06), x, y, s * 18.2)); }
  G.grips = part().add('rubber', ...[1, -1].map(s => plate(panel, 5, 2, s * 15.4, 4)), ...ridges).add('bolt', ...[1, -1].map(s => pin(-60, -53, 2.6, s > 0 ? 17 : -18.6, s > 0 ? 18.6 : -17, .4, 20))).done();

  G.trigger = part().add('steel', plate(poly([[17, -36], [16, -48, 6], [13, -57, 6], [17, -69, 1.8], [13.4, -70.6, 1.8], [6, -58, 7], [7, -48, 5], [5, -36]]), 9, 1.8, 0, 4)).done(12, -36, 0);
  G.hammer = part().add('steel', plate(poly([[-103, -26], [-103, -8, 4], [-105, 0, 4], [-112, 5, 2], [-115, 1.5, 2], [-111, -7, 5], [-112, -26]]), 7.6, 1, 0, 3)).done(-107, -26, 0);

  // ── 彈匣 ──
  const mb = cut(box(-22.4, 22.4, -113.5, -4, -8.4, 8.4, 1.6), box(-20, 20, -16, 4, -7.2, 7.2, .4)), base = box(-27, 25, -117.6, -112.4, -12, 12, 1.8);
  const holes: Geo[] = []; for (let i = 0; i < 6; i++) holes.push(pin(-13, -30 - i * 13, 2, 7.6, 12, .1, 16));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round50ae(mats); c.position.set(-20.5, -10 - i * 13.4, 0); rounds.add(c); }
  G.magazine = part().add('steel', cut(mb, ...holes), base).done(); G.magazine.add(rounds);
  for (const c of G.magazine.children) c.applyMatrix4(new THREE.Matrix4().makeTranslation(-47, -13, 0).multiply(new THREE.Matrix4().makeRotationZ(-T)));

  const pose = newPose(), a = assemble(INFO, G, 156, [-22, 8, 14]);
  const update = () => {
    a.place(pose.explode); const b = pose.bolt * (1 - pose.explode);
    G.slide.position.x -= b * TRAVEL; G.bolt.position.x -= b * TRAVEL; G.piston.position.x -= Math.min(b, .15) * 12;
    G.trigger.rotation.z = -pose.trigger * .2; G.hammer.rotation.z = pose.explode > .5 ? 0 : .25 + Math.min(1, b * 3) * .3 - pose.trigger * (b > .05 ? 0 : .25);
    G.magazine.position.x -= pose.mag * 200 * Math.sin(T); G.magazine.position.y -= pose.mag * 200 * Math.cos(T); G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: DEAGLE, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round50ae(mats, live), options: {},
    show: { scale: 2.5, center: [16, -52], round: [96, -112] }, view: { eye: () => -.5, hip: [.07, .072, 0], flip: 1.3, flash: .9 } };
}
