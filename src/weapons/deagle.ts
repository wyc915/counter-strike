import * as THREE from 'three';
import { DEAGLE } from '../data/weapons';
import { alongX, box, cut, loft, move, pin, plate, poly, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, mark, newPose, Part, pebbles, round50ae, sym, type Gun, type PartInfo } from './kit';

/** Desert Eagle Mark XIX .50 AE：依正側面照描出輪廓。原點為槍管軸線；槍管 152 mm、全長 273 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '固定式槍管', note: '152 mm，銀色不鏽鋼，上方有鏡座溝槽', explode: [50, 34, 0] },
  slide: { name: '滑套', note: '兩側長臂包住槍管下方', explode: [-14, 34, 0] },
  bolt: { name: '迴轉槍機', note: '多凸筍閉鎖，像步槍', explode: [-14, 74, 0] },
  piston: { name: '活塞與復進簧', note: '導氣式，火藥氣體推動短活塞', explode: [56, 0, 0] },
  frame: { name: '底把', note: '鋼製', explode: [0, -22, 0] },
  grips: { name: '橡膠握把', note: '一體包覆背部', explode: [0, -22, 60] },
  trigger: { name: '扳機', note: '單動', explode: [58, -44, 0] },
  hammer: { name: '擊錘', note: '滑套後退時壓倒待擊', explode: [-48, 0, 0] },
  magazine: { name: '7 發彈匣', note: '.50 AE，單排', explode: [-16, -84, 0] },
};
const P = Math.PI, T = 10 * P / 180, TRAVEL = 46;

export function buildDeagle(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x17181a); mats.steel.roughness = .46; mats.steel.metalness = .55; /* 銀色槍管 */ mats.magazine.color.set(0xc4c7ca); mats.magazine.roughness = .3; mats.magazine.metalness = .8; mats.rubber.color.set(0x15171a);

  // ── 槍管 ── 後段為圓弧、前段為梯形截面，槍口呈尖弧
  const bodySec = sym([[15.6, -2.4], [15.4, -1, 3], [10.6, 8.8, 1.4], [8, 9.4, .6], [8, 13.9, .8]]), noseSec = sym([[8, -28, 5], [13, -25, 5], [15.7, -19, 3], [15.7, -8, 4], [10.6, 8.8, 1.4], [8, 9.4, .6], [8, 14.4, .8]]);
  let brl = alongX(bodySec, 27, 124, .3, 2, 8), nose = alongX(noseSec, 122, 160, .3, 2, 10);
  nose = cut(nose, plate(poly([[151, 30], [151.4, 12, 1], [150.4, 9], [152, -1.5, 6], [149.6, -10, 6], [143.6, -25, 4], [139, -28.4], [136, -40], [180, -40], [180, 30]]), 60, 0));
  nose = cut(nose, plate(poly([[118, -21.8], [134, -21.8], [131, -40], [118, -40]]), 60, 0));
  let breech = cut(rod(-6.5, 34, 14.3, .4, 64), box(-20, 60, -30, -2.4, -30, 30, .1)); breech = cut(breech, rod(-20, 12, 7, .1, 32));
  const slots: Geo[] = []; for (let i = 0; i < 8; i++) { const x = 38 + i * 10.9; slots.push(plate(poly([[x, 12.2], [x, 20], [x + 5.4, 20], [x + 5.4, 12.2]]), 40, 0)); } brl = cut(brl, ...slots);
  nose = cut(nose, rod(110, 170, 6.35, .1, 40)); nose = cut(nose, rod(149.4, 170, 7.6, 1, 40));
  const front = plate(poly([[132.6, 13], [132.6, 15, .5], [140.4, 20, 2], [143.4, 20, 2], [144.4, 17.6, 1], [144.4, 13]]), 3.4, .5);
  G.barrel = part().add('magazine', brl, nose, breech).add('steel', front).add('dark', rod(20, 146, 6.3, .1, 20)).done();
  G.barrel.add(mark(['.50AE'], 13, 4, 136.5, -15.4, -15.8, true, 90, '#26282b'));

  // ── 滑套 ── 後段罩住槍機，兩側長臂托住槍管下方
  const slSec = sym([[15.8, -21.6, .8], [15.8, -4, 6], [12.4, 10, 4], [9.4, 16, 2.4]]);
  let sl = alongX(slSec, -96, -6, .7, 3, 10);
  sl = cut(sl, plate(poly([[-110, 30], [-46, 30], [-46, 16.2], [-51, 14.4, 6], [-76.4, 14.4, 1], [-86, 5.6, 1], [-94.4, -21.4], [-94.4, -40], [-110, -40]]), 60, 0));
  sl = cut(sl, plate(poly([[-47, -1.6, 4], [-47, 22, 4], [0, 22], [0, -1.6]]), 26, 0, 9)); // 拋殼口：右側與上方
  sl = cut(sl, rod(-64, 6, 9.6, .1, 40)); sl = cut(sl, alongX(slot(0, -23, 17, 28), -88, 6, 0, 1));
  sl = cut(sl, box(-104, -85, -30, -9, -5.4, 5.4, .3));
  const arms = [1, -1].map(s => plate(poly([[-7, -21.6, .8], [-7, 1, 1], [-3, -2.6, 3], [121, -2.6, 1], [121.8, -21.6, 1]]), 5.4, .6, s * 13.1, 2));
  const ridge: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const x = -88 + i * 4.8, short = i < 9, h = short ? 14 + Math.max(0, 2 - i) * 4 : 26; if (s > 0 && i > 8) continue; ridge.push(move(rot(box(-1.45, 1.45, 0, h, s > 0 ? 15 : -16.3, s > 0 ? 16.3 : -15, .3), 'z', -.265), x, -21, 0)); }
  let rear = plate(poly([[-73.4, 12], [-73.4, 21.4, .6], [-68.6, 21.4, 1.4], [-62, 15.6, 1], [-62, 12]]), 20, .8, 0, 3); rear = cut(rear, box(-80, -55, 17.6, 30, -1.7, 1.7, .1));
  const safety = [1, -1].flatMap(s => [plate(poly([[-80, 2.6, 9], [-80, 10, 8], [-71, 10.2, 6], [-49, 10.2, 3], [-47.6, 4.6, 3], [-63, -2, 6], [-70, -5.6, 5], [-80, -5.6, 9]]), 2.6, .8, s * 16.4, 3), plate(poly([[-61, 3.6, 1.5], [-60, 6.6, 2], [-53, 10, 3], [-48.4, 8, 3], [-48.4, 3.6, 2]]), 5, 1, s * 18, 3), pin(-71.6, 2.6, 3.8, s > 0 ? 15 : -18.6, s > 0 ? 18.6 : -15, .6, 32)]);
  G.slide = part().add('steel', sl, ...arms, ...ridge, rear, ...safety).add('dark', ...[1, -1].map(s => move(rot(box(-3.4, 3.4, -.5, .5, s > 0 ? 18.2 : -18.7, s > 0 ? 18.7 : -18.2, .1), 'z', .1), -71.6, 2.6, 0))).done();
  G.slide.add(mark(['DESERT EAGLE PISTOL', 'MAGNUM RESEARCH INC.'], 62, 12, 40, -12.4, -15.9, true, 30, '#8f9194'));

  // ── 槍機 ──
  const lugs = [0, 1, 2, 3].map(i => rot(box(-15, -7.4, 6.4, 9, -2.2, 2.2, .4), 'x', i * P / 2 + P / 4));
  G.bolt = part().add('bolt', cut(rod(-60, -9, 8.6, .8, 40), box(-12, -4, -3, 3, 5.4, 12, .2)), rod(-15, -7.2, 7.6, .5, 36), ...lugs, box(-44, -16, 7.2, 9.2, -2, 2, .5)).done();

  // ── 活塞與復進簧 ──
  const spring: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 26; i++) spring.push(move(rot(new THREE.TorusGeometry(2.6, .5, 6, 14), 'y', P / 2), 18 + i * 3.8, -18, s * 6));
  G.piston = part().add('bolt', move(rod(24, 124, 3.6, .6, 24), 0, -10, 0), ...[1, -1].map(s => move(rod(12, 124, 1.6, .3, 12), 0, -18, s * 6)), ...spring).done();

  // ── 底把 ──
  let fr = plate(poly([[133.4, -21.9], [133.4, -26, 2], [129, -31.4, 5], [46, -30, 16], [34, -30, 14], [22.6, -40, 14], [19, -54, 4], [20.4, -63.4, 1.4], [18, -64.4, 1], [-10, -64, 10], [-22, -69, 12], [-28, -76, 10], [-31, -86, 10], [-38, -115, 6], [-40.4, -129.4, 1.4], [-95.4, -129.4, 1], [-104.4, -124, 1], [-104.4, -120.6], [-97, -119], [-90, -100], [-79, -72], [-77, -57, 1], [-83, -52, 1], [-84.4, -42, 12], [-94, -35, 10], [-117, -35, 2], [-121, -30.4, 1.4], [-110, -25, 8], [-98, -22.6, 3], [-93, -21.9]]), 26.6, 2.6, 0, 4, 2);
  fr = cut(fr, plate(poly([[-9, -35, 4], [5, -35, 5], [11, -39.5, 4], [15, -44, 3], [15, -57, 3], [11, -60.2, 3], [-9, -60.2, 7], [-19, -58, 6], [-23.6, -48, 7], [-19, -37, 5]]), 40, 0));
  fr = cut(fr, box(12, 128, -26, 0, -9.6, 9.6, 1)); fr = cut(fr, move(rot(box(-22.4, 22.4, -150, 0, -9, 9, 1), 'z', -T), -42, 0, 0));
  fr = cut(fr, box(-126, -80, -36, -10, -4.8, 4.8, .3)); fr = cut(fr, box(-30, -5, -54, -18, -5, 5, .3)); fr = cut(fr, box(-30, -13.5, -61.4, -50, -5, 5, .3)); // 擊錘與扳機的槽
  const release = [plate(poly([[-56, -23, .6], [-46, -23, .6], [-46, -26.6], [-18, -27, 2], [-18, -33, 2], [-55, -33, 1]]), 3.4, .7, -14.4, 2), ...[0, 1, 2].map(i => box(-54, -34 - i * 3, -28.2 - i * 1.6, -27.5 - i * 1.6, -16.6, -15.6, .2)), pin(-17.6, -30, 3.4, -16.8, 14.6, .8)];
  G.frame = part().add('steel', fr, ...release, pin(16.4, -24.6, 5, -15, 15, .8, 32), pin(16, -34.4, 4, -14.6, 14.6, .8, 32), pin(-26, -56.2, 3.3, -14.6, 14.6, .8, 28)).done();

  // ── 握把 ── 橡膠包覆式，背部圓潤
  const wrap = loft([[-32.4, -42, -77, -41, 15.2, 3.4], [-34.6, -55, -82.6, -54, 15.9, 3.2], [-38.4, -74, -91.8, -73, 16.6, 3.1], [-42.4, -92, -99.4, -91, 16.8, 3.1], [-45.6, -107, -103.4, -106, 16.6, 3.1], [-48, -120.6, -105, -120.6, 16.2, 3.2]], 2, 6, 52);
  const inWell = (g: Geo) => cut(g, move(rot(box(-27, 23.4, -150, 10, -9.8, 9.8, .3), 'z', -T), -42, 0, 0));
  const upper = plate(poly([[-70, -23.6, 1], [-59, -23.6, 1.4], [-58, -34.4, 1], [-34, -34.4, 3], [-31, -39, 2], [-33, -52], [-79, -52], [-76, -41]]), 30, 2, 0, 3);
  // 兩側顆粒防滑面與圓形徽記
  const inside = inWell(wrap), stud = pebbles(wrap, [[-39, -57], [-76, -57], [-83, -72], [-91, -92], [-98, -112], [-99.4, -117], [-53, -117], [-47, -92]], 1.9, 1.05, .6).filter(g => { g.computeBoundingSphere(); const c = g.boundingSphere!.center; return Math.hypot(c.x + 66, c.y + 80) > 9.6; });
  G.grips = part().add('rubber', inside, inWell(upper), ...stud, ...[1, -1].map(s => pin(-66, -80, 8.6, s > 0 ? 12 : -17.3, s > 0 ? 17.3 : -12, .6, 40))).done();

  G.trigger = part().add('steel', plate(poly([[-8, -31], [-13, -37, 5], [-14.6, -46, 8], [-13, -53, 6], [-9.4, -60, .6], [-12, -60, 1], [-19, -53, 7], [-21, -45, 7], [-20, -35, 3], [-18, -31]]), 8.6, 1.6, 0, 4)).done(-15, -32, 0);
  G.hammer = part().add('steel', plate(poly([[-86, -20], [-85, 2.6, 1], [-88.6, 3, .6], [-96, 5.4, 2.4], [-101, 3, 2.6], [-96.4, -3, 5], [-94, -13, 5], [-94.6, -20]]), 7.6, 1, 0, 3)).done(-90, -19, 0);

  // ── 彈匣 ──
  const mb = cut(box(-21.4, 21.4, -128, -16, -8.2, 8.2, 1.6), box(-19, 19, -26, -10, -7, 7, .4));
  const holes: Geo[] = []; for (let i = 0; i < 6; i++) holes.push(pin(-13, -42 - i * 13, 2, 7.4, 12, .1, 16));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round50ae(mats); c.position.set(-20.4, -19.4 - i * 13.4, 0); rounds.add(c); }
  G.magazine = part().add('steel', cut(mb, ...holes)).done(); G.magazine.add(rounds);
  for (const c of G.magazine.children) c.applyMatrix4(new THREE.Matrix4().makeTranslation(-42, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(-T)));
  G.magazine.add(part().add('steel', box(-93, -40.6, -134.6, -131, -12, 12, 1.2), box(-89, -44, -132, -128, -9, 9, .6)).done());

  const pose = newPose(), a = assemble(INFO, G, 156, [-26, 9, 14]);
  const update = () => {
    a.place(pose.explode); const b = pose.bolt * (1 - pose.explode);
    G.slide.position.x -= b * TRAVEL; G.bolt.position.x -= b * TRAVEL; G.piston.position.x -= Math.min(b, .15) * 12;
    G.trigger.rotation.z = -pose.trigger * .2; G.hammer.rotation.z = pose.explode > .5 ? 0 : .35 + Math.min(1, b * 9) * .97 - pose.trigger * (b > .05 ? 0 : .29);
    G.magazine.position.x -= pose.mag * 200 * Math.sin(T); G.magazine.position.y -= pose.mag * 200 * Math.cos(T); G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: DEAGLE, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round50ae(mats, live), options: {},
    show: { scale: 2.5, center: [15, -54], round: [96, -112] }, view: { eye: () => -.5, hip: [.07, .072, 0], flip: 1.3 } };
}
