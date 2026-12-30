import * as THREE from 'three';
import { VECTOR } from '../data/weapons';
import { alongX, box, cut, lathe, merge, move, pin, plate, poly, rail, rod, rot, slot, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { clamp, flipSight, holo, round45, screws, showSight, tubeDot } from './common';
import { assemble, holed, mark, newPose, Part, pebbles, sym, tracer, type Gun, type PartInfo } from './kit';

/** KRISS Vector CRB：依右側面照描出輪廓。原點為槍管軸線；方形護套包住 406 mm 槍管，槍托收到底時全長 825 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '406 mm，包在護套內', explode: [240, 0, 0] },
  shroud: { name: '方形槍管護套', note: '鋁合金，前上緣有斜紋', explode: [130, 0, 0] },
  upper: { name: '機匣上部', note: '整條頂部導軌', explode: [0, 50, 0] },
  bolt: { name: '槍機', note: 'Super V：後退時往下導，抵銷上揚', explode: [0, 60, 80] },
  charge: { name: '拉柄', note: '左側，平時摺平', explode: [20, 0, -80] },
  dot: { name: '紅點瞄準鏡', note: '2 MOA 紅點，不受視差影響', explode: [0, 150, 0] },
  holo: { name: '全像式瞄具', note: '65 MOA 圓環加中心點', explode: [0, 140, 0] },
  rearSight: { name: '摺疊式覘孔照門', note: '裝瞄具時摺下', explode: [-20, 120, 0] },
  frontSight: { name: '摺疊式準星', note: '裝瞄具時摺下', explode: [30, 120, 0] },
  body: { name: '聚合物槍身', note: '斜向彈匣井與握把一體', explode: [0, -20, 0] },
  trigger: { name: '扳機', note: '單發與全自動', explode: [0, -30, 60] },
  selector: { name: '快慢機', note: '保險、單發、全自動', explode: [-20, 20, -60] },
  magazine: { name: '30 發彈匣', note: '.45 ACP，沿彈匣井斜向裝入', explode: [-50, -150, 0] },
  stock: { name: '伸縮槍托', note: 'DS150 型，套在 M4 規格托管上', explode: [-150, 0, 0] },
};
const P = Math.PI, TILT = .352, MX = -84.6, MY = -109, T = tracer(600, 445, -178, .59), RY = 47.8;

export function buildVector(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.polymer.color.set(0x24272a); mats.olive.color.set(0x1b1d1f); mats.olive.roughness = .85; mats.anodized.color.set(0x2e3032); mats.anodized.metalness = .35; mats.magazine.color.set(0x151617); mats.magazine.metalness = .1; mats.magazine.roughness = .6;
  const tilt = (g: Geo) => move(rot(g, 'z', -TILT), MX, MY, 0); // 彈匣座標：y 向上為裝入方向

  // ── 槍管與方形護套 ──
  G.barrel = part().add('steel', cut(lathe([[-34, 12], [66, 12], [68, 9.4], [345, 9.4], [346, 8.4], [349, 8.4]], 40), rod(300, 360, 5.75, .1, 28))).add('dark', rod(298, 320, 5.7, .1, 20)).done();
  const s0 = T.x(1016), s1 = T.x(1500), ss = sym([[15.6, -22.6, 2], [20.6, -17.4, 2], [20.6, 17.4, 2], [15.6, 22.6, 2]]);
  let sh = alongX(ss, s0, s1, 1.8, 4, 6); sh = cut(sh, rod(s0 - 20, s1 - 14, 14, .1, 40), rod(s1 - 20, s1 + 10, 12, .1, 40)); sh = cut(sh, cut(box(T.x(1039), T.x(1041), -40, 40, -40, 40, .1), alongX(sym([[14.8, -21.8, 2], [19.8, -17, 2], [19.8, 17, 2], [14.8, 21.8, 2]]), s0, s1, .1, 1)));
  const slash: Geo[] = []; for (let i = 0; i < 12; i++) slash.push(...[1, -1].map(q => rot(rot(box(-4.6, 4.6, -.7, .7, -.8, .8, .4), 'z', -.62), 'x', -q * .78).translate(T.x(1284 + i * 12), 20, q * 18.1) as Geo));
  G.shroud = part().add('polymer', sh, ...slash).add('dark', alongX(sym([[14, -20, 2], [18, -16, 2], [18, 16, 2], [14, 20, 2]]), T.x(1008), s0 + 2, .2, 1)).done();
  G.shroud.add(mark(['KRISS  VECTOR'], 52, 6.4, T.x(1428), T.y(454), 20.8, false, 52, '#e6e6e2'), mark(['KRISS  VECTOR'], 52, 6.4, T.x(1428), T.y(454), -20.8, true, 52, '#e6e6e2'));

  // ── 機匣上部 ──
  const px0 = T.x(775), px1 = T.x(849), hole: Pt[] = [[px0, T.y(436), 1], [px0, T.y(378), 2], [px1, T.y(378), 2], [px1, T.y(436), 1]];
  let up = alongX(poly([[-16.6, 14, 1], [-17, 34, 3], [-12.4, 41, 2], [12.4, 41, 2], [17, 34, 3], [16.6, 14, 1]]), T.x(410), T.x(1011), 1.2, 3);
  up = cut(up, box(-126, px1 + 4, 6, 39.6, -12.6, 13, 1), rod(-40, 120, 12.4, .1, 30)); up = cut(up, plate(poly(hole), 20, 0, 20), plate(slot(-14, 32, 40, 4.6), 12, .1, -18, 1));
  const big = [[670, 398], [902, 397]] as const;
  G.upper = part().add('polymer', up).add('anodized', move(rail(T.x(410), T.x(1003)), 0, RY, 0)).add('steel', ...screws(big.map(([u, v]) => [T.x(u), T.y(v), 7]), 17)).add('bolt', ...screws(big.map(([u, v]) => [T.x(u), T.y(v), 3.4]), 17.8)).add('dark', ...screws(big.map(([u, v]) => [T.x(u), T.y(v), 1.7]), 18.2)).done();
  G.upper.add(mark(['KRISS', '.45 ACP'], 26, 8, 36, 33, -17.2, true, 62), mark(['CRB  .45 ACP'], 30, 5, T.x(612), T.y(395), 17.2, false, 60));

  G.bolt = part().add('steel', box(-77, -34, 8, 38, -11.6, 9, 1.4), box(-73, -46, 14, 18, 8, 10, .6)).add('dark', box(-67, -41, 29, 33, 8, 9.2, .3)).done();
  const cx = -18; // 拉柄平時貼著槍身，使用時先向外翻
  G.charge = part().add('anodized', plate(poly(([[8, 16.6, 2], [8, 25.6, 3], [62, 25.6, 2], [70, 24, 2], [70, 16, 2], [58, 16, 2]] as Pt[]).map(([x, y, r]) => [x + cx, y, r])), 4.4, 1, -22, 3), box(54 + cx, 69 + cx, 15.6, 26, -26.6, -20.4, 1.2)).add('steel', pin(12 + cx, 21, 3, -25, -17.4, .6)).done(12 + cx, 21, -21);
  const rs = flipSight(mats, T.x(470), RY, RY + 36, false), fs = flipSight(mats, T.x(962), RY, RY + 36, true); G.rearSight = rs.g; G.frontSight = fs.g; G.holo = holo(mats, -150, RY);
  G.dot = tubeDot(mats, RY + 36, [clamp(-122, -78, RY, 12), box(-118, -82, RY + 8, RY + 19.4, -11, 11, 2)], [pin(-100, RY - 5, 7.4, 11, 21, 1, 28)]);

  // ── 聚合物槍身 ── 握把、扳機框、大護弓與斜向彈匣井為一體
  const h1 = poly(T.p([[559, 477, 3], [566, 476, 3], [598, 490, 5], [632, 490, 2], [636, 497, 4], [615, 556, 18], [576, 603, 14], [558, 607, 10], [519, 594, 4], [516, 584, 4]]), true), h2 = poly(T.p([[578, 435, 3], [640, 435, 8], [653, 448, 4], [642, 481, 2], [600, 481, 5], [563, 465, 3]]), true);
  let body = plate(holed(poly(T.p([[410, 385, 1], [410, 433, 2], [445, 435, 5], [463, 429, 12], [482, 428, 10], [493, 438, 10], [494, 453, 12], [470, 490, 30], [452, 535, 40], [441, 575, 4], [540, 616, 4], [574, 632, 3], [600, 638, 3], [710, 638, 2], [713, 630, 2], [794, 629, 3], [798, 622, 3], [848, 503, 5], [858, 496, 6], [882, 494, 2], [886, 480, 1], [1012, 480, 2], [1017, 468, 2], [1012, 414, 1], [1009, 385, 1]])), h1, h2), 31, 3.4, 0, 5, 2.2, 10);
  const well = tilt(box(-22.4, 19.4, -60, 125, -11, 11, 1)), room = box(-126, px1 + 4, 0, 60, -12.6, 13, 1);
  body = cut(body, well); body = cut(body, room, rod(-40, 120, 12.4, .1, 30)); body = cut(body, plate(poly(hole), 20, 0, 20), box(T.x(577), T.x(600), 5, 34, -4.6, 4.6, .3));
  let panel = plate(poly(T.p([[614, 627, 2], [656, 512, 60], [678, 452, 30], [706, 428, 16], [918, 428, 4], [929, 416, 4], [1011, 416, 1], [1016, 467, 2], [928, 468, 4], [915, 475, 4], [882, 476, 3], [856, 493, 8], [844, 505, 5], [790, 627, 2]])), 36.6, 1.6, 0, 3, 1.2);
  panel = cut(panel, well); panel = cut(panel, room, rod(-40, 120, 12.4, .1, 30)); panel = cut(panel, plate(poly(hole), 20, 0, 20));
  const lean = (u: number, v: number, w: number, h: number, d: number, q: number) => move(rot(plate(slot(0, 0, w, h), d, .1, q * 18.4, 1), 'z', -.36), T.x(u), T.y(v), 0);
  panel = cut(panel, ...[1, -1].flatMap(q => [lean(784, 538, 15, 64, 2.6, q), lean(655, 568, 8, 37, 5, q), plate(poly(T.p([[746, 628], [752, 617, 4], [762, 612, 6], [770, 613, 6], [778, 628]])), 5, .1, q * 18.4, 1)]));
  const tri = [1, -1].flatMap(q => [plate(holed(poly(T.p([[681, 489, 1], [746, 489, 1], [706, 537, 1]])), poly(T.p([[686, 491, 1], [741, 491, 1], [706, 533, 1]]), true)), .8, .2, q * 18.4, 1), plate(poly(T.p([[694, 494], [702, 494], [712, 507], [718, 497], [711, 497], [711, 494], [727, 494], [713, 516]])), .8, .2, q * 18.4, 1)]);
  const stip = [1, -1].map(q => plate(poly(T.p([[500, 452, 8], [547, 462, 6], [541, 492, 8], [508, 574, 5], [454, 563, 5], [464, 525, 40], [483, 487, 30]])), 3, 1.2, q * 15.6, 4, 1.2, 10));
  const fr: Geo[] = []; for (let i = 0; i < 13; i++) fr.push(rot(box(-2.4, 1.6, -1.3, 1.3, -12.5, 12.5, .8), 'z', -.36).translate(T.x(547.5 - i * 2.75), T.y(488 + i * 7), 0) as Geo);
  const rib: Geo[] = []; for (let i = 0; i < 21; i++) rib.push(rot(box(-5, 1.6, -1.1, 1.1, -14.5, 14.5, .7), 'z', -.36).translate(T.x(844 - i * 2.42), T.y(511 + i * 5.6), 0) as Geo); for (let i = 0; i < 5; i++) rib.push(rot(box(-1.1, 1.1, -4, 3, -14.5, 14.5, .7), 'z', -.2).translate(T.x(858 + i * 5.4), T.y(489 - i * .6), 0) as Geo);
  const bigs: [number, number][] = [[904, 453], [984, 453], [593, 611], [696, 611]], small: [number, number][] = [[870, 462], [757, 509], [727, 592]], at = (l: [number, number][], r: number) => l.map(([u, v]): [number, number, number] => [T.x(u), T.y(v), r]);
  G.body = part().add('polymer', body, panel, ...tri, plate(poly(T.p([[463, 577, 2], [466, 568, 3], [490, 578, 3], [488, 588, 2]])), 33, 1, 0, 2)).add('olive', ...stip, ...fr, ...pebbles(merge(stip), T.p([[500, 452], [547, 462], [541, 492], [508, 574], [454, 563], [464, 525], [483, 487]]), 1.6, .85, .45)).add('rubber', ...rib, ...[1, -1].map(q => box(T.x(775), T.x(792), T.y(472), T.y(458), q > 0 ? 17 : -21, q > 0 ? 21 : -17, 1.2)))
    .add('anodized', move(rot(rail(T.x(884), T.x(1012)), 'x', P), 0, T.y(498), 0), box(T.x(884), T.x(1010), T.y(486), T.y(474), -10, 10, .6)).add('steel', ...screws(at(bigs, 7), 18.6), ...screws(at(small, 5), 18.4)).add('bolt', ...screws(at(bigs, 3.4), 19.4), ...screws(at(small, 2.4), 19)).add('dark', ...screws(at(bigs, 1.7), 19.8), ...screws(at(small, 1.2), 19.4), ...[1, -1].map(q => move(rot(plate(slot(0, 0, 7.6, 36), .6, .1, q * 15.9, 1), 'z', -.36), T.x(655), T.y(568), 0))).done();

  G.trigger = part().add('steel', plate(poly(T.p([[580, 425], [580, 438, 3], [591, 450, 14], [598, 468, 3], [606, 471, 1], [607, 468, 1], [600, 446, 10], [599, 425]])), 7.4, 1.4, 0, 3, 1)).done(T.x(590), T.y(425), 0);
  const sx = T.x(553), sy = T.y(389);
  G.selector = part().add('steel', pin(sx, sy, 6.2, -20, 20, 1, 28), ...[1, -1].map(q => plate(poly(T.p([[553, 378, 6], [565, 389, 6], [553, 400, 6], [530, 400, 2], [522, 395, 1], [541, 387, 6]])), 3, 1, q * 18.4, 3))).add('bolt', pin(sx, sy, 2.6, -20.6, 20.6, .4)).done(sx, sy, 0);

  // ── 彈匣 ── 沿斜向彈匣井
  const mb = cut(box(-21.4, 18.6, -123, 104, -9.8, 9.8, 2.6), box(-19, 12, 88, 120, -6.8, 6.8, .6));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round45(mats); c.position.set(-19, 98 - i * 9.6, i ? -2.6 : 2.6); const h = new THREE.Group(); h.add(c); rounds.add(h); }
  rounds.rotation.z = -TILT; rounds.position.set(MX, MY, 0);
  G.magazine = part().add('magazine', tilt(mb), tilt(box(-22.2, 19.4, -133, -121, -10.8, 10.8, 2)), ...[1, -1].map(q => tilt(plate(holed(slot(3, -108, 27, 14), new THREE.Path(slot(3, -108, 24, 11).getPoints(8).reverse())), 1.4, .4, q * 10, 1))), ...[...Array(18)].map((_, i) => tilt(box(12, 16.4, -88 + i * 4.6, -86 + i * 4.6, -10.5, 10.5, .5)))).add('dark', ...[1, -1].map(q => tilt(plate(slot(3, -108, 17, 4), .8, .2, q * 9.9, 1)))).done(); G.magazine.add(rounds);

  // ── 伸縮槍托 ── 圓管上套 DS150 型托：上緣圓厚、下方三角骨架
  const top = plate(poly(T.p([[389, 378, 2], [124, 378, 6], [128, 430, 2], [350, 430, 30], [391, 418, 2]])), 41, 10, 0, 8, 6, 12);
  let low = plate(poly(T.p([[390, 412, 1], [393, 448, 4], [387, 468, 4], [330, 477, 3], [322, 456, 4], [246, 456, 6], [232, 470, 6], [222, 502, 10], [211, 545, 8], [209, 560, 4], [216, 571, 5], [212, 580, 4], [138, 582, 3], [122, 412, 1]])), 31, 4, 0, 5, 2.6, 10);
  low = cut(low, plate(poly(T.p([[162, 451, 1], [162, 457, 1], [214, 455, 1], [214, 451, 1]])), 60, .1, 0, 1), plate(slot(T.x(158), T.y(531), 5, 38), 60, .1, 0, 1));
  low = cut(low, ...[1, -1].flatMap(q => [plate(poly(T.p([[144, 432, 5], [218, 432, 7], [214, 448, 2], [144, 448, 3]])), 14, .1, q * 17, 1), plate(poly(T.p([[180, 486, 3], [178, 462, 4], [213, 460, 3], [202, 514, 3]])), 14, .1, q * 17, 1), plate(poly(T.p([[170, 502, 4], [177, 500, 3], [200, 524, 4], [195, 566, 4], [171, 566, 4]])), 14, .1, q * 17, 1), plate(poly(T.p([[336, 447, 2], [378, 452, 2], [372, 462, 2], [337, 463, 2]])), 6, .1, q * 17, 1)]));
  const lever = plate(poly(T.p([[326, 449, 3], [280, 449, 10], [240, 463, 10], [232, 482, 4], [241, 496, 4], [325, 478, 2]])), 26, 4, 0, 4, 3, 8), saw = [...Array(7)].map((_, i) => rot(box(-2, 2, -1.6, 1.6, -13, 13, 1), 'z', .2).translate(T.x(247 + i * 9.6), T.y(495 - i * 2.1), 0) as Geo), steps = [...Array(9)].map((_, i) => rot(box(-2, 1.8, -1.6, 1.6, -13, 13, 1), 'z', -.24).translate(T.x(223 - i * 1.7), T.y(496 + i * 6.4), 0) as Geo);
  G.stock = part().add('polymer', top, low, ...steps, ...[1, -1].map(q => plate(slot(T.x(237), T.y(417), 66, 1.2), 1.4, .4, q * 20, 2))).add('anodized', rod(T.x(180), T.x(412), 14.6, 1, 40).translate(0, T.y(404), 0), cut(rod(T.x(391), T.x(411), 16.4, 1.2, 44), box(T.x(403), T.x(405), -30, 30, -30, 30, .1)).translate(0, T.y(405), 0)).add('rubber', lever, ...saw,
    plate(poly(T.p([[127, 378, 2], [142, 581, 2], [134, 583, 6], [124, 571, 6], [120, 540, 40], [108, 470, 60], [101, 405, 14], [109, 383, 9], [119, 379, 6]])), 38, 6, 0, 6, 4, 12), ...[...Array(16)].map((_, i) => { const v = 418 + i * 9.6; return box(T.x(100.4 + ((v - 400) / 170) ** 1.35 * 22), T.x(122), T.y(v + 3), T.y(v - 3), -14, 14, 1.2); }))
    .add('dark', box(T.x(155), T.x(161), T.y(562), T.y(500), -4, 4, .3)).add('steel', ...[1, -1].map(q => cut(pin(T.x(154), T.y(476), 7, q > 0 ? 13 : -17.6, q > 0 ? 17.6 : -13, 1.2, 32), pin(T.x(154), T.y(476), 4.6, q > 0 ? 14.6 : -20, q > 0 ? 20 : -14.6, .1, 24)))).done();

  const pose = newPose(); const a = assemble(INFO, G, 353, [-53, 24, 20]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = pose.bolt * k, c = pose.charge * k;
    G.bolt.position.x -= Math.max(b, c) * 47;
    G.charge.rotation.y = Math.min(1, c * 6) * P / 2; G.charge.position.x -= Math.max(0, c - .12) / .88 * 60;
    G.trigger.rotation.z = -pose.trigger * .045; G.selector.rotation.z = (Math.round(pose.mode) - 1) * .8;
    showSight(G, pose.optic); fs.flip.rotation.z = pose.optic ? P / 2 : 0; rs.flip.rotation.z = pose.optic ? -P / 2 : 0;
    G.magazine.position.y -= pose.mag * 250; G.magazine.position.x -= pose.mag * 250 * Math.tan(TILT); G.magazine.visible = pose.magVisible; rounds.children.forEach((q, i) => q.visible = i < pose.rounds);
  };
  update();
  return { spec: VECTOR, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round45(mats, live), options: {},
    show: { scale: 1.05, center: [-60, -60], round: [120, -170] }, view: { eye: p => p.optic ? -.33 : -.315, hip: [.085, .07, .05], flip: .5 } };
}
