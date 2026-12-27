import * as THREE from 'three';
import { VECTOR } from '../data/weapons';
import { alongX, box, cut, lathe, loft, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { flipSight, holo, round45, screws } from './common';
import { assemble, holed, mark, newPose, Part, type Gun, type PartInfo } from './kit';

/** KRISS Vector SMG：依左右側面照描出輪廓。原點為槍管軸線；槍管 140 mm，全長 617 mm（托摺疊 406 mm）。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '140 mm，附螺紋', explode: [170, 0, 0] },
  upper: { name: '機匣上部', note: '整條頂部導軌', explode: [0, 50, 0] },
  bolt: { name: '槍機', note: 'Super V：後退時往下導，抵銷上揚', explode: [0, 60, 80] },
  charge: { name: '拉柄', note: '左側，平時摺平', explode: [20, 0, -80] },
  optic: { name: '全像式瞄具', note: '65 MOA 圓環加中心點', explode: [0, 140, 0] },
  rearSight: { name: '摺疊式覘孔照門', note: '裝瞄具時摺下', explode: [-20, 120, 0] },
  frontSight: { name: '摺疊式準星', note: '裝瞄具時摺下', explode: [30, 120, 0] },
  body: { name: '聚合物槍身', note: '斜向彈匣井與握把一體', explode: [0, -20, 0] },
  trigger: { name: '扳機', note: '單發與全自動', explode: [0, -30, 60] },
  selector: { name: '快慢機', note: '保險、單發、全自動', explode: [-20, 20, -60] },
  foregrip: { name: '垂直前握把', note: '裝在下導軌', explode: [70, -90, 0] },
  magazine: { name: '25 發彈匣', note: '.45 ACP，沿彈匣井斜向裝入', explode: [-50, -150, 0] },
  stock: { name: '摺疊槍托', note: '向右摺疊', explode: [-150, 0, 0] },
};
const P = Math.PI, TILT = .325, HX = -250, HZ = 21;

export function buildVector(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.polymer.color.set(0x1d1e20); mats.anodized.color.set(0x232427);
  const tilt = (g: Geo) => move(rot(g, 'z', -TILT), -40, -20, 0); // 彈匣座標：y 向上為裝入方向

  G.barrel = part().add('steel', cut(lathe([[-10, 11], [83, 11], [84, 8.6], [104, 8.6], ...[...Array(8)].flatMap((_, i): [number, number][] => [[105 + i * 2.2, 8.3], [106 + i * 2.2, 7.7]]), [123, 8.2], [125, 7.4]], 40), rod(90, 140, 5.75, .1, 28))).add('dark', rod(88, 118, 5.7, .1, 20)).done();

  // ── 機匣上部 ──
  let up = alongX(poly([[-16.4, 18, 1], [-17, 42, 3], [-12, 49.6, 2], [12, 49.6, 2], [17, 42, 3], [16.4, 18, 1]]), -247, 83, 1.2, 3);
  up = cut(up, box(-112, -1, 13, 45, -12.6, 13, 1)); up = cut(up, plate(poly([[-46, 12], [-46, 44.6, 2], [-5, 44.6, 2], [-5, 12]]), 20, 0, 20));
  up = cut(up, plate(slot(4, 43.4, 34, 4.6), 12, .1, -18, 1), rod(30, 120, 11.2, .1, 30));
  G.upper = part().add('anodized', up, move(rail(-247, 83), 0, 55, 0)).add('steel', ...screws([[-127, 30, 5.4], [-57, 29, 4.4], [-20, 41, 4.4], [17, 32, 5]], 16.8), ...screws([[-127, 30, 2.4], [17, 32, 2.4]], 17.6)).done();
  G.upper.add(mark(['KRISS', '.45 ACP'], 26, 8, 52, 33, -17.2, true, 62), mark(['KRISS'], 26, 8, 52, 33, 17.2, false, 80));

  // ── 槍機 ──
  G.bolt = part().add('bolt', box(-50, -5, 14.6, 43, -11.6, 11.8, 1.4), box(-46, -20, 27, 31, 11, 12.6, .6)).add('dark', box(-40, -14, 34, 38, 11, 12, .3)).done();
  // ── 拉柄 ── 平時貼著槍身，使用時先向外翻
  G.charge = part().add('anodized', plate(poly([[8, 16.6, 2], [8, 25.6, 3], [62, 25.6, 2], [70, 24, 2], [70, 16, 2], [58, 16, 2]]), 4.4, 1, -21, 3), box(54, 69, 15.6, 26, -25.6, -19.4, 1.2)).add('steel', pin(12, 21, 3, -24, -17.4, .6)).done(12, 21, -20);

  const rs = flipSight(mats, -212, 55, 91, false), fs = flipSight(mats, 52, 55, 91, true); G.rearSight = rs.g; G.frontSight = fs.g; G.optic = holo(mats, -142, 55);

  // ── 聚合物槍身 ── 握把、護弓與斜向彈匣井為一體
  const hole1 = poly([[-222, -84, 9], [-192, -95.6, 8], [-167, -78, 12], [-147, -23.5, 4], [-176, -22.6, 4], [-196, -17.5, 4]], true), hole2 = poly([[-186, 15.6, 5], [-142, 15.6, 7], [-136.6, 8, 5], [-144.5, -15, 3], [-174, -14.4, 3], [-193, -8, 4], [-191, 4, 6]], true);
  const outline = poly([[-247, 28, 3], [83, 28, 3], [84, -15.6, 3], [3, -16.4, 1], [2, -24.6, 3], [-9, -25, 6], [-19, -31, 9], [-50, -97, 3], [-44, -103, 3], [-46.4, -109, 3], [-172, -112.6, 4], [-236, -88, 3], [-239, -80, 2], [-253, -82.6, 5], [-262, -76, 5], [-260, -52, 16], [-247, -16, 18], [-236.6, 6, 10], [-240, 18, 4]]);
  let body = plate(holed(outline, hole1, hole2), 31, 3, 0, 5, 4, 10); const well = tilt(box(-23.6, 19.6, -120, 60, -10.6, 10.6, 1));
  body = cut(body, well); body = cut(body, box(-112, -1, 12, 40, -12.6, 13, 1)); body = cut(body, plate(poly([[-46, 13], [-46, 30], [-5, 30], [-5, 13]]), 20, 0, 20), box(-186, -168, 6, 40, -4.4, 4.4, .3));
  body = cut(body, rod(-4, 120, 11.2, .1, 30));
  let panel = plate(poly([[-160, -111, 3], [-133, -28, 6], [-122, 2, 24], [-100, 11.4, 14], [80, 11.4, 2], [80, -14, 3], [2, -14.4, 1], [0, -23, 3], [-10, -23.6, 6], [-21, -30, 9], [-52, -97, 3], [-58, -107, 3]]), 35.4, 1.4, 0, 3);
  panel = cut(panel, well); panel = cut(panel, box(-112, -1, 12, 40, -12.6, 13, 1), rod(4, 120, 11.2, .1, 30));
  panel = cut(panel, ...[1, -1].flatMap(q => [move(rot(plate(slot(0, 0, 13, 56), 3, .8, q * 18, 2), 'z', -.36), -52.6, -51, 0), move(rot(plate(slot(0, 0, 9, 40), 3, .8, q * 18, 2), 'z', -.36), -136, -78, 0)]));
  const emblem = [1, -1].map(q => plate(holed(poly([[-118, -21, 2], [-78, -21, 2], [-97, -51, 2]]), poly([[-112.6, -23.6, 1], [-83.4, -23.6, 1], [-97, -46, 1]], true)), 1, .3, q * 17.9, 1));
  const stip: Geo[] = []; for (const q of [1, -1]) stip.push(plate(poly([[-238, 0, 10], [-212, 0, 10], [-209, -8, 6], [-226, -70, 6], [-252, -74, 8], [-254, -58, 14]]), 2.4, 1, q * 15.6, 3));
  const fr: Geo[] = []; for (let i = 0; i < 11; i++) fr.push(rot(box(-2, 1.4, -1.6, 1.6, -12, 12, .8), 'z', -.27).translate(-207.4 - i * 1.5, -20 - i * 5.4, 0) as Geo);
  G.body = part().add('polymer', body, panel, ...emblem).add('rubber', ...stip, ...fr).add('anodized', move(rot(rail(4, 85), 'x', P), 0, -24.6, 0))
    .add('steel', ...screws([[17, -2, 6], [66, -2, 6], [-109, -101, 6.4], [-173, -101, 6.4]], 18), ...screws([[-4, -8, 4], [-74, -36, 4], [-91, -88, 4]], 18), ...screws([[17, -2, 2.6], [66, -2, 2.6], [-109, -101, 2.6], [-173, -101, 2.6]], 18.8),
      box(-62, -24, -5, 5, -20.4, -17, 1), ...[-52, -34].map(x => box(x - 4, x + 4, -7, 7, -22, -19, 1)), box(-60, -40, -12, -8, 17, 19, .8)).done();

  G.trigger = part().add('steel', plate(poly([[-184, 24], [-184, 10, 4], [-183, -2, 4], [-190, -8, 2], [-187, -11, 2], [-171, -12, 1], [-171.6, -8, 3], [-175, 4, 6], [-173, 24]]), 7.4, 1.4, 0, 3)).done(-178, 24, 0);
  G.selector = part().add('steel', pin(-199, 34, 5.4, -19, 19, .8, 26), ...[1, -1].map(q => plate(poly([[-203, 39, 4], [-195, 39, 4], [-194, 32, 4], [-214, 29.6, 2], [-216, 33.6, 2]]), 3, 1, q * 18.6, 3))).done(-199, 34, 0);

  // ── 前握把 ──
  const fg = loft([[33, -34, 60, -34, 12.4, 2.2], [33, -46, 60, -46, 12.6, 2.1], [31, -62, 62, -62, 14.6, 2.1], [30, -80, 63, -80, 15.4, 2.1], [30, -106, 63, -106, 15.4, 2.1], [32.6, -117, 60.4, -117, 13.4, 2.1]], 2, 6, 44);
  G.foregrip = part().add('polymer', fg, ...[0, 1, 2, 3, 4].map(i => lathe([[-86 - i * 5.4 - 1.3, 16.2], [-86 - i * 5.4 - .8, 17], [-86 - i * 5.4 + .8, 17], [-86 - i * 5.4 + 1.3, 16.2]], 40).rotateZ(P / 2).translate(46.5, 0, 0) as Geo), plate(poly([[19.6, -19.4, 2], [19.6, -31, 4], [30, -36, 3], [62, -36, 3], [74, -33, 4], [74, -19.4, 2]]), 27, 2, 0, 3)).add('steel', pin(33, -25, 4.6, -16, 16, .8, 24)).done();

  // ── 彈匣 ── 沿斜向彈匣井
  const mb = cut(box(-22.4, 17.6, -201, 8, -9.6, 9.6, 2.4), box(-20, 12, -6, 20, -6.8, 6.8, .6));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round45(mats); c.position.set(-20, 4 - i * 9.6, i ? -2.6 : 2.6); const h = new THREE.Group(); h.add(c); rounds.add(h); }
  rounds.rotation.z = -TILT; rounds.position.set(-40, -20, 0);
  G.magazine = part().add('polymer', tilt(mb), tilt(box(-24.4, 19.6, -205, -194, -11.8, 11.8, 2)), ...[1, -1].map(q => tilt(plate(slot(0, -186, 17, 8), 2, .6, q * 9.8, 2)))).add('steel', ...[...Array(5)].map((_, i) => tilt(pin(-6, -118 - i * 14, 1.6, -10, 10, .2, 14)))).done(); G.magazine.add(rounds);

  // ── 摺疊槍托 ──
  const st = plate(poly([[-249, 55, 2], [-262, 55, 6], [-284, 46, 10], [-300, 35, 10], [-394, 35, 10], [-404, 29, 6], [-411, 8, 4], [-446, 4, 3], [-449, -4, 4], [-448, -20, 4], [-428, -22, 6], [-424, -38, 14], [-437, -68, 8], [-447, -73, 3], [-447, -111, 3], [-428, -106, 5], [-419, -86, 6], [-393, -10, 8], [-383, 8, 12], [-368, 16, 8], [-249, 16, 1]]), 22, 4, 0, 5, 4, 10);
  G.stock = part().add('polymer', st).add('rubber', plate(poly([[-492, 2, 5], [-472, 9, 8], [-457, 5, 4], [-456, -115, 6], [-474, -121, 8], [-490, -116, 6]]), 34, 5, 0, 5, 4, 12), ...[...Array(14)].map((_, i) => box(-493.4, -489, -110 + i * 8, -105.4 + i * 8, -12, 12, .8)))
    .add('steel', ...[-6, -83].flatMap(y => [rod(-460, -430, 6, .8, 24).translate(0, y, 0), pin(-442, y, 7, -12.4, 12.4, 1), pin(-442, y, 2.6, -13.2, 13.2, .4)]), pin(-262, 31, 10, 9, 13.4, .8, 30), ...[...Array(6)].map((_, i) => box(-270, -254, 23.6 + i * 2.8, 25 + i * 2.8, 13, 14, .2))).done(HX, 30, HZ);
  G.upper.add(part().add('anodized', box(-256, -246, 17, 49, 8, 24, 2), pin(HX, 0, .1, -.1, .1, .01)).add('steel', move(rot(rod(16, 50, 3, .5, 18), 'z', P / 2), HX, 0, HZ)).done());

  const pose = newPose(), a = assemble(INFO, G, 125, [-25, 30, 20]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = pose.bolt * k, c = pose.charge * k;
    G.bolt.position.x -= Math.max(b, c) * 50;
    G.charge.rotation.y = Math.min(1, c * 6) * P / 2; G.charge.position.x -= Math.max(0, c - .12) / .88 * 66;
    G.trigger.rotation.z = -pose.trigger * .045; G.selector.rotation.z = -[0, .8, 1.6][Math.round(pose.mode)] || 0;
    G.stock.rotation.y = pose.collapsed * P * k;
    G.optic.visible = pose.optic; fs.flip.rotation.z = pose.optic ? P / 2 : 0; rs.flip.rotation.z = pose.optic ? -P / 2 : 0;
    G.magazine.position.y -= pose.mag * 235; G.magazine.position.x -= pose.mag * 235 * Math.tan(TILT); G.magazine.visible = pose.magVisible; rounds.children.forEach((q, i) => q.visible = i < pose.rounds);
  };
  update();
  return { spec: VECTOR, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round45(mats, live), options: { optic: true, stock: true },
    show: { scale: 1.3, center: [-180, -50], round: [0, -170] }, view: { eye: p => p.optic ? -.31 : -.30, hip: [.085, .07, .05], flip: .5 } };
}
