import * as THREE from 'three';
import { AUG } from '../data/weapons';
import { alongX, box, cut, lathe, merge, move, pin, plate, poly, rail, rod, rot, slot, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { screws } from './common';
import { assemble, holed, mark, newPose, Part, round556, sym, tracer, type Gun, type PartInfo } from './kit';

/** Steyr AUG A3：依左側面照描出輪廓。原點為槍管軸線；槍管 407 mm、全長 690 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '快換槍管', note: '407 mm，槍口有螺紋', explode: [230, 0, 0] },
  forend: { name: '下護木', note: '前握把向後摺平，底面為導軌', explode: [150, -70, 0] },
  receiver: { name: '鋁合金機匣', note: '頂部全長導軌', explode: [30, 60, 0] },
  frontSight: { name: '環形準星', note: '夾在導軌前端', explode: [40, 130, 0] },
  rearSight: { name: '轉鼓照門', note: '夾在導軌後端', explode: [-10, 130, 0] },
  charge: { name: '拉柄', note: '左側，可上扣鎖住', explode: [30, 50, -80] },
  bolt: { name: '槍機組', note: '兩支導桿，七凸筍迴轉閉鎖', explode: [-40, 110, 0] },
  hull: { name: '聚合物槍身', note: '護弓、握把與槍托一體成型', explode: [-30, -20, 0] },
  trigger: { name: '扳機', note: '原廠以深淺行程切換單發與連發', explode: [20, -80, 0] },
  selector: { name: '橫推式保險', note: '握把上方', explode: [-20, -20, -60] },
  magazine: { name: '30 發半透明彈匣', note: '格狀補強，可看見剩餘彈量', explode: [-20, -170, 0] },
  pad: { name: '橡膠托底', note: '取下後可拆出擊發組', explode: [-140, 0, 0] },
};
const P = Math.PI, TRAVEL = 92, TILT = .165, BEND = 690, MX = -197, MY = -70, T = tracer(690, 124, -10, -.575), RY = T.y(60), SY = 55;

export function buildAUG(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.olive.color.set(0x494b39); mats.olive.roughness = .42; mats.anodized.color.set(0x35373a); mats.steel.color.set(0x2c2d30);
  // 彈匣座標：y 向上為裝入方向；y<0 的部分沿半徑 BEND 的圓弧前彎
  const bend = (x: number, y: number) => { const a = Math.max(0, -y) / BEND; return { x: BEND * (1 - Math.cos(a)) + x * Math.cos(a), y: y < 0 ? -BEND * Math.sin(a) + x * Math.sin(a) : y, a }; };
  const tilt = (g: Geo) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = bend(p.getX(i), p.getY(i)); p.setXY(i, q.x, q.y); } g.computeVertexNormals(); return move(rot(g, 'z', TILT), MX, MY, 0); };

  // ── 槍管 ──
  const thread = [...Array(7)].flatMap((_, i): [number, number][] => [[261.6 + i * 1.25, 7.9], [262.2 + i * 1.25, 7.2]]);
  G.barrel = part().add('steel', cut(lathe([[90, 10.6], [193, 10.6], [195, 9], [206, 8.6], [208, 7.6], [261, 7.6], ...thread, [270.4, 7.6], [270.8, 6.8]], 44), rod(240, 290, 3.4, .1, 20)),
    cut(plate(poly(T.p([[343, 104, 3], [343, 142, 3], [438, 142, 2], [438, 101, 2], [350, 101, 3]])), 24, 4, 0, 4, 3), rod(120, 220, 10.7, .1, 32))).add('dark', rod(240, 262, 3.3, .1, 16)).done();

  // ── 下護木 ──
  const block = alongX(sym([[12, -31, 2], [19.6, -28, 4], [21.4, -20, 4], [19.4, -10.6, 4], [13, -8.6, 2]]), T.x(406), T.x(225), 3.4, 3, 8);
  G.forend = part().add('polymer', block, ...[...Array(7)].flatMap((_, i) => [1, -1].map(q => box(T.x(262 + i * 18 + 6), T.x(262 + i * 18), -28, -10.6, q > 0 ? 18 : -22.8, q > 0 ? 22.8 : -18, 1.2))), ...[1, -1].flatMap(q => [[227, 242], [386, 404]].map(([a, b]) => plate(poly(T.p([[a, 146, 1], [a + 4, 140, 1], [b - 4, 140, 1], [b, 146, 1], [b, 170, 1], [b - 4, 176, 1], [a + 4, 176, 1], [a, 170, 1]])), 3, 1, q * 21, 2))))
    .add('anodized', cut(plate(poly(T.p([[226, 177, 1], [226, 183, 1], [243, 192, 2], [421, 192, 2], [442, 180, 1], [442, 177, 1]])), 24, 1.2, 0, 3, 1), ...[...Array(10)].map((_, i) => box(T.x(270.5 + i * 15), T.x(262 + i * 15), T.y(194), T.y(187.6), -20, 20, .1))), plate(poly(T.p([[404, 140, 2], [404, 179, 2], [444, 179, 1], [444, 140, 1]])), 27, 2, 0, 3)).add('steel', ...screws([[T.x(411), T.y(166), 3]], 13.8)).done();

  // ── 機匣 ── 頂部導軌座、側面拉柄槽、前端金屬框
  const frame = poly(T.p([[438, 97, 2], [432, 128, 3], [434, 178, 4], [480, 184, 1], [480, 162, 1], [690, 162, 14], [705, 145, 12], [709, 95, 1]]));
  let fr = plate(frame, 41, 4, 0, 5, 2.4, 8); fr = cut(fr, box(-60, 160, -8, 17.6, -15, 15, 1)); fr = cut(fr, rod(60, 200, 12, .1, 32)); fr = cut(fr, box(0, 160, -40, -12, -13, 13, 1));
  fr = cut(fr, ...[1, -1].map(q => plate(poly(T.p([[446, 100, 3], [446, 134, 3], [699, 134, 3], [699, 100, 3]])), 6, .1, q * 20.6, 1))); fr = cut(fr, plate(slot(T.x(560), T.y(116), 158, 6), 16, .1, -18, 1));
  const top = plate(poly(T.p([[386, 95, 1], [386, 90, 2], [415, 67, 4], [440, 62, 2], [860, 62, 3], [877, 69, 2], [889, 80, 2], [889, 86, 1], [707, 87, 1], [707, 96, 1]])), 30, 5, 0, 5, 3, 8);
  const em = [1, -1].flatMap(q => [[525, 50], [588, 66]].map(([u, w]) => plate(holed(slot(T.x(u), T.y(111.6), w * .575, 8.4), new THREE.Path(slot(T.x(u), T.y(111.6), w * .575 - 3.4, 5).getPoints(8).reverse())), 1.6, .6, q * 17.8, 2, .5)));
  G.receiver = part().add('anodized', fr, cut(top, box(-60, 200, -8, 17.6, -11, 11, 1)), move(rail(T.x(862), T.x(434)), 0, RY, 0), plate(poly(T.p([[651, 109, 1], [651, 122, 1], [695, 122, 1], [695, 109, 1]])), 1.2, .4, -17.8, 2)).add('steel', ...em.slice(2), ...screws([[T.x(406), T.y(87), 2.6]], 15.4), ...screws([[T.x(459), T.y(171), 4.6]], 21)).done();
  G.receiver.add(mark(['STEYR AUG A3', '5.56x45  AUSTRIA'], 40, 8, T.x(800), T.y(78), -15.3, true, 38));

  // ── 機械瞄具 ── 環形準星與轉鼓照門
  const hoop = alongX(holed(poly([[-9.4, RY - 6, 1], [-10, SY + 5, 4], [-6, SY + 10.6, 5], [6, SY + 10.6, 5], [10, SY + 5, 4], [9.4, RY - 6, 1]]), poly([[-6.4, RY + 6, 2], [-7.4, SY + 4, 3], [-4.6, SY + 8, 4], [4.6, SY + 8, 4], [7.4, SY + 4, 3], [6.4, RY + 6, 2]], true)), T.x(455), T.x(434), .8, 3, 8);
  const base = (a: number, b: number, l: Pt[]) => cut(plate(poly(T.p(l)), 31, 2, 0, 3, 1.4), alongX(poly([[-10.8, 0], [-10.8, RY + .2], [10.8, RY + .2], [10.8, 0]]), a, b, 0, 1));
  G.frontSight = part().add('anodized', hoop, base(100, 170, [[430, 73, 1], [430, 47, 2], [457, 47, 3], [471, 62, 2], [471, 73, 1]]), ...[1, -1].map(q => plate(poly(T.p([[448, 52, 1], [450, 14, 2], [456, 14, 2], [457, 34, 12], [472, 60, 2], [450, 62, 1]])), 3, .8, q * 9.4, 2, .7))).add('steel', move(rot(rod(RY, SY, 1.2, .2, 12), 'z', P / 2), T.x(444), 0, 0), ...screws([[T.x(450), T.y(60), 3.8]], 16)).done();
  const eye = new THREE.Path(); eye.absarc(0, SY, 3.7, 0, P * 2, true);
  G.rearSight = part().add('anodized', base(-110, -40, [[774, 73, 1], [774, 56, 2], [785, 45, 3], [831, 45, 2], [831, 73, 1]]), alongX(holed(poly([[-8.4, RY + 6, 1], [-8.4, SY + 4, 3], [-5.4, SY + 6, 3], [5.4, SY + 6, 3], [8.4, SY + 4, 3], [8.4, RY + 6, 1]]), eye), T.x(812), T.x(809), .6, 2, 14), ...[1, -1].map(q => plate(poly(T.p([[808, 48, 1], [808, 22, 4], [830, 22, 4], [831, 48, 1]])), 2.6, .7, q * 9, 2, .6)))
    .add('steel', ...[1, -1].map(q => rot(rod(-9, 9, 5.6, 1.2, 28), 'z', P / 2 + .28).translate(T.x(796), T.y(32), q * 10.6) as Geo), ...screws([[T.x(804), T.y(60), 3.8]], 16)).done();

  // ── 拉柄 ── 綠色弧形扣件
  const lobe = poly(T.p([[441, 134, 2], [440, 124, 3], [447, 121, 3], [448, 98, 8], [437, 82, 3], [442, 70, 4], [458, 67, 5], [474, 76, 14], [490, 98, 20], [498, 122, 10], [498, 134, 2]]));
  G.charge = part().add('steel', box(T.x(480), T.x(456), T.y(120), T.y(110), -24, -10, 1)).add('olive', plate(lobe, 11, 3.4, -27, 6, 2.6, 12), plate(poly(T.p([[444, 84, 2], [446, 73, 3], [457, 71, 5], [474, 82, 14], [488, 104, 16], [493, 122, 6], [478, 100, 24], [462, 86, 14]])), 3, 1, -32.6, 3)).add('dark', pin(T.x(464), T.y(110), 2.2, -33.4, -30, .1, 16)).done();

  // ── 槍機組 ──
  G.bolt = part().add('bolt', alongX(sym([[11.6, -8, 3], [12.2, 0, 4], [10.6, 11, 4], [5, 14, 3]]), -216, -146, 1.6, 3, 8), rod(-150, -138, 8, .6, 28), ...[1, -1].map(q => rod(-206, 20, 3.6, .6, 20).translate(0, 12, q * 5.4)), ...[0, 1, 2, 3, 4, 5, 6].map(i => rot(box(-144, -138, 7, 9, -1.8, 1.8, .4), 'x', i * P / 4))).done();

  // ── 聚合物槍身 ── 上段圓厚、下段收窄，護弓底與握把底齊平
  const hand = poly(T.p([[614, 212, 4], [612, 227, 6], [700, 341, 12], [736, 360, 14], [768, 355, 6], [776, 345, 5], [728, 250, 3], [708, 244, 3], [707, 236, 3], [712, 215, 8], [697, 188, 8], [626, 188, 7]]), true);
  const low = poly(T.p([[709, 120, 1], [705, 146, 12], [690, 163, 14], [480, 163, 1], [480, 184, 2], [518, 188, 12], [560, 206, 16], [582, 226, 24], [688, 358, 16], [722, 382, 14], [848, 382, 5], [855, 376, 5], [851, 312, 40], [838, 278, 40], [804, 231, 10], [805, 213, 7], [816, 200, 7], [832, 195, 6], [934, 216, 4], [942, 237, 3], [957, 241, 2], [1060, 258, 2], [1086, 263, 5], [1102, 257, 5], [1152, 277, 8], [1231, 344, 4], [1227, 373, 5], [1240, 384, 4], [1340, 384, 2], [1392, 146, 2], [1392, 120, 1]]));
  const high = sym([[18.4, -47, 1], [20.4, -32, 30], [23.4, -8, 24], [23.4, 7, 14], [18.6, 18, 10], [12, T.y(83), 6]]);
  let hull = plate(holed(low, hand), 38, 8, 0, 8, 5.4, 12), upper = cut(alongX(high, T.x(1392), T.x(711), 2, 4, 14), plate(poly(T.p([[1354, 70], [1354, 82], [1386, 96, 9], [1394, 112, 5], [1390, 146], [1368, 250], [1420, 250], [1420, 70]])), 80, 0));
  const room = box(-316, 40, -10, 17, -13.4, 13.4, 3), magwell = move(rot(box(-36.6, 37, -40, 70, -12.6, 12.6, 1), 'z', TILT + .02), MX, MY, 0), port = plate(poly([[-219, -9, 3], [-219, 14, 5], [-160, 14, 5], [-160, -9, 3]]), 24, 0, 24);
  hull = cut(hull, room); hull = cut(hull, magwell); hull = cut(hull, port, box(-29, -1, -67, -20, -5.2, 5.2, .3)); upper = cut(upper, room); upper = cut(upper, magwell); upper = cut(upper, port);
  const rim = plate(holed(poly([[-223, -13, 5], [-223, 17, 7], [-156, 17, 7], [-156, -13, 5]]), poly([[-219, -9, 3], [-219, 14, 5], [-160, 14, 5], [-160, -9, 3]], true)), 3, 1, 23.2, 3, .9);
  const label = plate(poly(T.p([[950, 93, 1.4], [950, 125, 1.4], [1113, 125, 1.4], [1113, 93, 1.4]])), 2.4, .8, -23.4, 3), swell = [1, -1].map(q => plate(poly(T.p([[899, 200, 8], [904, 172, 10], [950, 172, 12], [966, 205, 8]])), 6, 2.6, q * 17.6, 5, 2.4, 10));
  const nub = [1, -1].map(q => { const g = new THREE.SphereGeometry(1, 28, 18).scale(11, 8, 5).translate(T.x(1364), T.y(142), q * 21.6) as Geo; return g; });
  G.hull = part().add('olive', hull, upper, rim, label, ...swell, ...nub)
    .add('polymer', ...[1, -1].flatMap(q => [plate(poly(T.p([[907, 162, 2], [907, 182, 2], [914, 187, 2], [936, 187, 2], [942, 180, 2], [944, 168, 2], [938, 159, 2], [911, 159, 2]])), 5, 1.4, q * 21.4, 3), plate(poly(T.p([[1080, 168, 3], [1080, 217, 3], [1087, 223, 3], [1101, 223, 3], [1107, 217, 3], [1107, 168, 3], [1101, 163, 3], [1087, 163, 3]])), 5, 1.2, q * 19.6, 3), ...[0, 1, 2, 3].map(i => box(T.x(1105), T.x(1083), T.y(180 + i * 12), T.y(174 + i * 12), q > 0 ? 21 : -23.2, q > 0 ? 23.2 : -21, .8)), box(T.x(941), T.x(910), T.y(176), T.y(170), q > 0 ? 23 : -25, q > 0 ? 25 : -23, .8)]),
      plate(poly(T.p([[1100, 252, 2], [1104, 260, 2], [1141, 280, 2], [1149, 276, 2], [1146, 268, 2]])), 18, 1.6, 0, 3), ...[...Array(7)].map((_, i) => rot(box(-1, 1, -1.4, 1.4, -9.6, 9.6, .6), 'z', .5).translate(T.x(1110 + i * 5.2), T.y(263 + i * 2.8), 0) as Geo))
    .add('bolt', ...screws([[T.x(1097), T.y(233), 5], [T.x(1312), T.y(372), 4.6]], 19.4), ...screws([[T.x(1368), T.y(97), 4]], 19), pin(T.x(1341), T.y(208), 5.4, -24.6, -17, 1.4), wire([[T.x(1331), T.y(207), -23], [T.x(1312), T.y(207), -23.6], [T.x(1300), T.y(214), -23.6], [T.x(1300), T.y(227), -23.6], [T.x(1312), T.y(232), -23.6], [T.x(1366), T.y(232), -23.6], [T.x(1379), T.y(226), -23.6], [T.x(1377), T.y(213), -23.6], [T.x(1364), T.y(207), -23.6], [T.x(1351), T.y(207), -23]], 1.9, 70, .4)).done();
  G.hull.add(mark(['STEYR MANNLICHER  AUG A3', '5.56 x 45 mm NATO', 'MADE IN AUSTRIA'], 88, 14, T.x(1031), T.y(109), -24.8, true, 26, '#20241a'));

  G.trigger = part().add('steel', plate(poly(T.p([[676, 180], [678, 194, 5], [684, 212, 12], [680, 234, 2], [706, 235, 2], [708, 218, 8], [700, 198, 10], [697, 180]])), 9, 2, 0, 4, 1.6)).done(-10, -18, 0);
  const bx = T.x(735.5), by = T.y(175.5);
  G.selector = part().add('polymer', box(bx - 5.4, bx + 5.4, by - 5.4, by + 5.4, -26, 26, 1.4), ...[-2.6, 0, 2.6].flatMap(o => [1, -1].map(q => box(bx - 4.4, bx + 4.4, by + o - .5, by + o + .5, q > 0 ? 25.4 : -26.6, q > 0 ? 26.6 : -25.4, .3)))).done(bx, by, 0);

  // ── 半透明彈匣 ── 外殼有 4×6 格補強
  const smoke = new THREE.MeshPhysicalMaterial({ color: 0x4a3c33, roughness: .34, metalness: 0, transparent: true, opacity: .8, clearcoat: .5, clearcoatRoughness: .3, depthWrite: false });
  const pane = smoke.clone(); pane.color.set(0x8a7667); pane.opacity = .5;
  const cells = [1, -1].flatMap(q => [...Array(6)].flatMap((_, j) => [...Array(4)].map((_, i) => plate(poly([[-25 + i * 14.6, -98 + j * 17.6, 1.4], [-25 + i * 14.6, -84.6 + j * 17.6, 1.4], [-13.6 + i * 14.6, -84.6 + j * 17.6, 1.4], [-13.6 + i * 14.6, -98 + j * 17.6, 1.4]]), 2.6, 1.2, q * 11.8, 2, 1.1, 3))));
  const shell = new THREE.Mesh(merge([box(-34, 35.4, -106, 12, -11.4, 11.4, 2.4), ...[1, -1].map(q => box(-34.6, -28.6, -104, 2, q > 0 ? 8 : -12.8, q > 0 ? 12.8 : -8, 1))].map(tilt)), smoke); shell.castShadow = true; shell.renderOrder = 2; const panes = new THREE.Mesh(merge(cells.map(tilt)), pane); panes.renderOrder = 3;
  const rounds = new THREE.Group(), stack = new THREE.Group(); stack.rotation.z = TILT; stack.position.set(MX, MY, 0); stack.add(rounds);
  for (let i = 0; i < 20; i++) { const c = round556(mats); const q = bend(-29, 57 - i * 7.7); c.position.set(q.x, q.y, i % 2 ? -3.9 : 3.9); c.rotation.z = q.a; rounds.add(c); }
  const follower = part().add('polymer', box(-30, 30, -5, 1, -8, 8, 1)).done(); stack.add(follower);
  G.magazine = part().add('polymer', cut(tilt(box(-34, 35, 6, 55, -11.4, 11.4, 1.6)), tilt(box(-31.6, 32.4, 0, 80, -8.6, 8.6, .6))), tilt(box(-36.6, 37.6, -117, -104, -13, 13, 2)), tilt(box(-34, 35, -108, -102, -12, 12, 1))).done(); G.magazine.add(shell, panes, stack);

  // ── 托底 ──
  G.pad = part().add('rubber', plate(poly(T.p([[1389, 98, 4], [1398, 112, 6], [1400, 146, 40], [1383, 240, 200], [1352, 378, 4], [1345, 385, 3], [1337, 385, 1], [1390, 146, 1], [1391, 112, 1]])), 41, 5, 0, 5, 2, 12)).done();

  const pose = newPose(), a = assemble(INFO, G, 271, [-189, 3, 26]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k; G.charge.position.x -= pose.charge * TRAVEL * k;
    G.trigger.position.x -= pose.trigger * 4.6; // 直拉式扳機
    G.selector.position.z = G.selector.userData.home.z + INFO.selector.explode[2] * pose.explode + (pose.mode ? 3 : -3) * k;
    const d = pose.mag * 270; G.magazine.position.x += d * Math.sin(TILT + .05); G.magazine.position.y -= d * Math.cos(TILT + .05); G.magazine.visible = pose.magVisible;
    // 子彈隨彈量往上補：透明彈匣可看見剩餘數
    const n = Math.min(20, Math.ceil(pose.rounds * 20 / 30)); rounds.children.forEach((c, i) => c.visible = i < n); const f = bend(0, 53.6 - Math.min(n, 19) * 7.7); follower.position.set(f.x, f.y, 0); follower.rotation.z = f.a;
  };
  pose.rounds = 30; update();
  return { spec: AUG, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), options: {},
    show: { scale: 1.15, center: [-74, -60], round: [120, -150] }, view: { eye: () => -.135, hip: [.085, .08, .0], flip: .5 } };
}
