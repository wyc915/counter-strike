import * as THREE from 'three';
import { MP5A3 } from '../data/weapons';
import { alongX, box, circle, cut, lathe, loft, band, merge, move, pin, plate, poly, rod, rot, slot, smooth2, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round9, sym, type Gun, type PartInfo } from './kit';

/** MP5A3：依正側面照描出輪廓。原點為槍管軸線、機匣前緣附近；槍管 225 mm、全長 551–700 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '225 mm，槍口有三凸耳', explode: [150, 0, 0] },
  frontSight: { name: '準星座', note: '準星外有圓形護圈', explode: [150, 66, 0] },
  tube: { name: '拉柄導管', note: '拉柄滑槽在左上方', explode: [70, 78, 0] },
  handle: { name: '拉柄', note: '射擊時不動；可向後拉並上轉鎖住', explode: [70, 130, 0] },
  handguard: { name: '護木', note: '聚合物，前窄後寬', explode: [80, -62, 0] },
  receiver: { name: '沖壓機匣', note: '鋼板沖壓焊接', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '滾柱延遲反衝，閉膛待擊', explode: [-40, 84, 0] },
  endcap: { name: '後蓋', note: '以插銷固定，抽出後可分解', explode: [-80, 40, 0] },
  rearSight: { name: '轉鼓照門', note: '四種孔徑', explode: [-30, 130, 0] },
  lower: { name: 'SEF 擊發組與握把', note: 'S 保險、E 單發、F 全自動', explode: [-20, -62, 0] },
  selector: { name: '快慢機', note: '位於左側', explode: [-20, -62, -50] },
  trigger: { name: '扳機', note: '單發與全自動擊發組', explode: [10, -112, 0] },
  magazine: { name: '30 發彈匣', note: '9×19 mm，弧形鋼製', explode: [30, -120, 0] },
  stock: { name: '伸縮槍托', note: '收合 551 mm，展開 700 mm', explode: [-110, 0, 0] },
};
const P = Math.PI, TRAVEL = 78, TUBE = 31;
/** 繞拉柄導管軸線旋轉；a=0 朝上，正值朝左 */
const aroundTube = (g: Geo, a: number) => move(rot(g, 'x', -a), 0, TUBE, 0);

export function buildMP5A3(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x242427); mats.steel.roughness = .46; mats.magazine.color.set(0x27282a); mats.magazine.roughness = .42;
  mats.polymer.color.set(0x111213); mats.bolt.color.set(0x2e2e2f);

  // ── 槍管 ──
  const barrel = cut(lathe([[-10, 9.5], [30, 9.5], [32, 8], [186, 7.4], [204, 7.4], [205, 6.8], [224, 6.6], [225, 5.9]], 44), rod(120, 240, 4.5, .1, 24));
  const lugs = [0, 1, 2].map(i => rot(box(193, 203, 6, 9.8, -3, 3, .8), 'x', i * P * 2 / 3));
  G.barrel = part().add('steel', barrel, ...lugs).add('dark', rod(118, 200, 4.45, .1, 16)).done();

  // ── 準星座 ── 護圈中心與照門同高 55.5
  let hood = alongX(holed(circle(14.2, 0, 55.5), new THREE.Path(circle(11, 0, 55.5).getPoints(32))), 170.5, 187, .8, 2, 24);
  hood = cut(hood, plate(poly([[180, 72], [188, 46], [200, 46], [200, 72]]), 40, 0));
  const tower = loft([[171, 44, 187, 44, 6, 5], [171, 30, 188.5, 30, 8, 5], [171, 14, 188, 14, 8.2, 5], [171, 2, 186, 2, 9, 5]], .6, 4);
  G.frontSight = part().add('steel', hood, tower, move(rod(170.5, 188.5, 9.6, 1, 40), 0, TUBE, 0), rod(171, 186, 11.2, 1, 40), box(177.2, 179, 42, 55.5, -1, 1, .15), pin(179.5, 10.5, 2.8, -9.8, 9.8, .5), pin(182, 21.5, 2, -9.2, 9.2, .4))
    .add('bolt', move(rod(188, 189.4, 5, .6, 20), 0, TUBE, 0)).done();

  // ── 拉柄導管 ── 拉柄在左上方
  const A = 1.32, END = 96;
  let tube = cut(move(rod(-6, 172, 7.6, .5, 40), 0, TUBE, 0), move(rod(-10, 150, 6, .1, 32), 0, TUBE, 0));
  tube = cut(tube, aroundTube(box(END - TRAVEL - 5, END + 5, 3, 12, -2.8, 2.8, .8), A));
  tube = cut(tube, aroundTube(box(END - TRAVEL - 5, END - TRAVEL + 4.5, 4, 12, -2.8, 2.8, .8), A - .55)); // 後端的鎖定缺口
  G.tube = part().add('steel', tube, move(rod(151, 165, 8.9, .8, 36), 0, TUBE, 0), box(151, 166, 24, 31, -5, 5, 1)).add('dark', move(rod(0, 149, 5.7, .1, 24), 0, TUBE, 0)).done();
  const knob = merge([box(-3, 3, 4, 13, -2.2, 2.2, .8), loft([[-5.4, 0, 5.4, 0, 4.4, 2.4], [-8, 3.4, 8, 3.4, 6, 2.3], [-8.8, 8, 8.8, 8, 6.8, 2.2], [-8, 13, 8, 13, 6.2, 2.2], [-5.6, 16.6, 5.6, 16.6, 4.6, 2.2]], 2, 6, 40).translate(0, 10, 0)]);
  G.handle = part().add('steel', rot(knob, 'x', -A)).done(); G.handle.position.set(END, TUBE, 0);

  // ── 護木 ── 上緣平直、下緣往前收
  const hg = loft([[-5, 23.5, -5, -33.5, 22.5, 4.5], [60, 23.5, 60, -26, 22, 4.4], [120, 23.2, 120, -19.6, 20.6, 4.2], [164, 22.6, 168.5, -14.8, 18.6, 4]], 2.2, 5, 56);
  G.handguard = part().add('polymer', cut(hg, move(rod(-20, 180, 8.2, .1, 32), 0, TUBE, 0)), ...[1, -1].map(s => pin(158, 11, 13.5, s > 0 ? 15 : -19.7, s > 0 ? 19.7 : -15, .5, 40))).add('steel', pin(159.5, 14.5, 3.8, -20.6, 20.6, .7)).done();

  // ── 機匣 ── 沖壓鋼板：下半為圓弧，上半收窄包住導管
  const sec = (o: number) => sym([[12 - o, -13 + o, 4], [15.6 - o, -9, 5], [15.8 - o, 8, 4], [12.6 - o, 13, 3], [12.2 - o, 21, 3], [9.4 - o, 24, 2], [9.4 - o, 35 - o, 7], [4, 39 - o, 3]]);
  let rec = alongX(sec(0), -206, -4, .8, 3, 12);
  rec = cut(rec, alongX(sec(1.5), -210, 10, .1, 1, 12));
  rec = cut(rec, plate(poly([[-79, 11.5, 5], [-79, 30.5, 5], [-39, 30.5, 5], [-39, 14, 8], [-45, 11.5, 5]]), 26, 0, 17)); // 拋殼口
  for (const s of [1, -1]) rec = cut(rec, box(-230, -40, 3, 8, s > 0 ? 14.8 : -20, s > 0 ? 20 : -14.8, .6));
  const press: Geo[] = [box(-204, -150, 37.4, 39.6, -4, 4, .8), box(-101, -82, 38, 41, -4.6, 4.6, .8), box(-60, -4, 37.4, 39.4, -4.2, 4.2, .8)];
  for (const s of [1, -1]) press.push(plate(slot(-122, -2, 162, 2.4), 2, .8, s * 15.6, 2), plate(slot(-91, 30, 19, 7), 2.2, .9, s * 9.4, 3), plate(slot(-21, 30, 28, 8), 2.4, 1, s * 9.4, 3), pin(-22, 3, 4, s > 0 ? 14 : -16.8, s > 0 ? 16.8 : -14, .8));
  let well = plate(poly([[-61, -9], [-52.5, -62, 1.5], [-14, -48.6, 1], [-12.6, -45, 1], [-13.6, -9]]), 28.4, 2, 0, 3);
  well = cut(well, plate(poly([[-50, -80], [-49.6, -5], [-16, -5], [-16, -40], [-14.6, -56], [-4, -80]]), 22.4, .8)); // 彈匣口
  const wellPad = [1, -1].map(s => plate(poly([[-50, -20, 2], [-46, -45, 3], [-24, -37, 3], [-23, -20, 3]]), 1.8, .8, s * 14.3, 2));
  G.receiver = part().add('steel', rec, ...press, well, ...wellPad, plate(poly([[-14.6, -10], [-14.4, -20, 2], [-10, -20.5, 2], [-4, -22, 1], [-4, -10]]), 18, 1.4), plate(poly([[-112, 14.4, 1], [-112, 19.8, 1], [-86, 19.8, 1], [-86, 14.4, 1]]), 3, .8, 12.6, 2)).done();
  G.receiver.add(mark(['MP5 A3   Kal. 9 mm×19', 'C 328104   3/87'], 46, 9.4, -122, 17, -12.8, true, 38), mark(['Cal. 9 mm x 19'], 25, 4, -33, -14.4, -14.5, true, 68));

  // ── 槍機組 ──（須小於機匣內腔；後退終點仍在後蓋之內）
  const carrier = alongX(sym([[10, -10, 3], [13, -4, 4], [13, 7, 3], [10.4, 12, 3], [10, 20, 3], [7.2, 24, 2], [7.2, 32, 4], [3, 36, 2]]), -166, -42, 1.4, 3, 10);
  G.bolt = part().add('bolt', carrier, cut(rod(-44, -13, 9.6, .8, 36), box(-20, -8, -4, 4, 6.5, 14, .3)), move(rod(-60, 0, 5.4, .6, 28), 0, TUBE, 0)).done();

  // ── 後蓋 ── 兩側為槍托滑桿的通道
  let cap = alongX(sym([[19, -13, 3], [22.4, -8, 4], [22.4, 9, 5], [15, 17, 5], [13, 32, 8], [6, 40.5, 5]]), -256.5, -203.5, 1.6, 3, 12);
  cap = cut(cap, plate(poly([[-280, 60], [-242, 60], [-242, 42], [-249, 32, 8], [-256, 17, 6], [-258, 0], [-280, 0]]), 60, 0));
  cap = cut(cap, alongX(sym([[13.9, -11.6, 3], [13.9, 9, 4], [11.6, 18, 3], [8.6, 37.4, 5]]), -249, -190, .5, 2, 8));
  const capLow = plate(poly([[-253, -10], [-253, -16, 2], [-240.5, -36.5, 3], [-208, -36.5, 2], [-208, -10]]), 32, 2.4, 0, 3);
  const lever = plate(holed(poly([[-259, -14, 3], [-262, -24, 4], [-266, -41, 5], [-246, -41, 5], [-253, -26, 4], [-255, -14, 2]]), poly([[-258.5, -25, 1], [-262, -36, 2], [-251, -36, 2], [-256, -25, 1]], true)), 6, 1, 0, 2);
  G.endcap = part().add('polymer', cap).add('steel', capLow, lever, box(-278, -252, -20, -10, -6, 6, 1.4), box(-281, -252, 6, 13.6, -8, 8, 2), pin(-221, -24, 7.4, -17.4, 17.4, 1), pin(-221, -24, 3.6, -18.4, 18.4, .6)).done();

  // ── 轉鼓照門 ── 鼓身前傾 22°，照門孔高 55.5
  const D = -22 * P / 180, drumAt = (g: Geo) => move(rot(rot(g, 'z', P / 2), 'z', D), -169, 53.6, 0);
  let drum = drumAt(rod(-7, 7, 9.4, .9, 48)); drum = cut(drum, drumAt(rod(-20, 20, 7.6, .1, 40)));
  drum = cut(drum, rod(-186, -170, 1.7, .1, 28).translate(0, 55.5, 0)); drum = cut(drum, box(-166, -150, 50, 62, -5, 5, .3));
  const ears = [1, -1].map(s => plate(poly([[-196, 36], [-196, 50, 8], [-189, 58, 8], [-177, 58.5, 5], [-161, 44.5, 3], [-158, 40, 2], [-166, 36]]), 2.6, .8, s * 11, 2));
  G.rearSight = part().add('steel', ...ears, drum, box(-196, -160, 35.6, 42.4, -10, 10, 1), pin(-190, 45, 3.6, -14, 14, .7), pin(-190, 45, 1.8, -14.6, 14.6, .4)).done();

  // ── 擊發組與握把 ──
  const house = plate(poly([[-58, -12], [-54, -58, 4], [-66, -64, 5], [-141, -64, 2], [-150, -89, 2], [-160, -92], [-190, -70], [-196, -62, 8], [-198, -52, 8], [-207, -42, 4], [-208, -12]]), 30, 2.4, 0, 4);
  const grip = loft([[-152, -52, -198.5, -50, 14.6, 4], [-149, -66, -195, -63, 14.8, 3.4], [-148.5, -80, -199.5, -76, 14.6, 3], [-157, -94, -213, -89.5, 15.2, 2.7], [-164.5, -106, -222.5, -103, 16, 2.6], [-172, -118, -229.5, -115, 16.4, 2.6], [-174, -130, -234, -123, 16.8, 2.6], [-181.5, -142, -236, -128, 17.2, 2.7], [-185, -158.5, -237, -131.5, 16.6, 2.8]], 2, 6, 48);
  const guard = band([[-152, -86], [-149, -90.5, 2], [-130, -101.7, 7], [-97, -101.7, 13], [-88, -94, 8], [-80, -70, 6], [-70, -63]], 12, 4.6);
  const panel = [1, -1].flatMap(s => [plate(poly([[-147, -18, 14], [-157.5, -30, 10], [-157.5, -46, 12], [-143, -59, 8], [-70, -58, 4], [-60, -50, 4], [-63, -17, 3]]), 2, .9, s * 15, 3), plate(poly([[-205, -16, 1], [-205, -40, 2], [-171, -40, 4], [-171, -16, 1]]), 1.6, .7, s * 15, 2), plate(poly([[-137, -22, 3], [-134, -25, 2], [-74, -54, 2], [-74, -49.5, 2]]), 1.4, .6, s * 16.2, 2)]);
  G.lower = part().add('polymer', house, grip, guard, ...panel).add('steel', pin(-61, -38, 4.8, -17.4, 17.4, .9), pin(-61, -55, 4, -16.8, 16.8, .7), plate(poly([[-57, -60], [-60, -68, 2], [-65, -80.5, 1], [-67, -80, 1], [-62, -60]]), 14, .8)).done();
  for (const left of [true, false]) for (const [t, a] of [['S', .75], ['E', 0], ['F', -.75]] as const)
    G.lower.add(mark([t], 7, 7, -138 - 13.6 * Math.cos(a), -37 + 13.6 * Math.sin(a), left ? -16.2 : 16.2, left, 430, t === 'S' ? '#e6e6e2' : '#d8402c'));
  G.selector = part().add('steel', pin(-138, -37, 7.6, -20, 17.4, 1.2, 36), box(-141.5, -134.5, -37.8, -36.2, 16.8, 17.9, .3), plate(poly([[-146, -30, 6], [-146, -44, 6], [-132, -43.6, 5], [-114, -41, 3], [-112, -33.6, 3], [-132, -30.4, 5]]), 5, 1.6, -19, 4, 1.4)).done(-138, -37, 0);
  G.trigger = part().add('steel', plate(poly([[-114, -58], [-118, -66, 4], [-121, -76, 10], [-119, -88, 8], [-113.5, -97, 1], [-117, -96, 2], [-126, -88, 8], [-128.6, -74, 8], [-128, -58]]), 9, 2, 0, 4)).done(-121, -58, 0);

  // ── 彈匣 ── 前後緣為照片上量得的弧線
  const back: [number, number][] = [[-44, -14], [-48, -62], [-45, -80], [-38, -108], [-27.5, -138], [-13.5, -168], [2.5, -204]], front: [number, number][] = [[-18, -14], [-17.5, -52], [-12, -76], [-1.5, -108], [10, -138], [24, -168], [33.5, -189]];
  const B = smooth2(back), F = smooth2(front), mix = (i: number, k: number): Pt => [B[i][0] + (F[i][0] - B[i][0]) * k, B[i][1] + (F[i][1] - B[i][1]) * k];
  const strip = (k0: number, k1: number, i0: number, i1: number) => { const a: Pt[] = [], b: Pt[] = []; for (let i = i0; i <= i1; i++) { a.push(mix(i, k0)); b.push(mix(i, k1)); } return poly([...a, ...b.reverse()]); };
  let body = plate(strip(0, 1, 0, 24), 20.4, 2.2, 0, 4); body = cut(body, box(-41, -20, -24, -8, -7, 7, .5));
  const ribs = [strip(.3, .37, 6, 23), strip(.45, .66, 6, 23)].map(s => plate(s, 21.8, .7, 0, 2)), fa = Math.atan2(15, 30);
  const floor = move(rot(box(-17.4, 17.6, -4, 4, -10.8, 10.8, 1.2), 'z', fa), 18.4, -199, 0);
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round9(mats); c.position.set(-45, -13 - i * 7.6, i ? -3.4 : 3.4); rounds.add(c); }
  G.magazine = part().add('magazine', body, ...ribs, floor).done(); G.magazine.add(rounds);

  // ── 伸縮槍托 ── 兩支滑桿沿機匣兩側收入
  const rails = [1, -1].flatMap(s => [box(-440, -216, -13, 5.6, s > 0 ? 16.6 : -20.4, s > 0 ? 20.4 : -16.6, 1.2), box(-440, -258, 1.6, 3, s > 0 ? 20 : -20.8, s > 0 ? 20.8 : -20, .3)]);
  const butt = loft([[-432, 18, -466, 24.5, 21, 4], [-430.5, 8, -467.5, 12, 21.5, 4], [-430.5, -8, -468, -4, 21.5, 3.6], [-440, -28, -469, -24, 19, 3], [-448, -50, -470.5, -48, 15, 2.8], [-456, -76, -473, -74, 13.4, 2.8], [-461, -99.5, -474, -96, 12, 2.6]], 3, 6, 44);
  const teeth: Geo[] = []; for (let i = 0; i < 25; i++) { const y = 19 - i * 4.6, k = Math.max(0, -4 - y) / 90; teeth.push(box(-469 - k * 5.4, -465, y - 1.3, y + 1.3, -15 + k * 6, 15 - k * 6, .7)); }
  G.stock = part().add('steel', ...rails).add('polymer', butt).add('rubber', ...teeth).done();

  // ── 組合 ──
  const pose = newPose(); pose.optic = false; const a = assemble(INFO, G, 226, [-59, 21, 16]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= Math.max(pose.bolt, pose.charge) * TRAVEL * k; G.handle.position.x -= pose.charge * TRAVEL * k;
    G.handle.rotation.x = Math.max(0, pose.charge - .96) / .04 * .5 * k; // 拉到底後上轉，卡進缺口
    G.trigger.rotation.z = -pose.trigger * .22; G.selector.rotation.z = (1 - pose.mode) * .5;
    G.stock.position.x += pose.collapsed * 149 * k;
    G.magazine.position.x += Math.max(0, pose.mag - .22) * 90; G.magazine.position.y -= pose.mag * 260; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: MP5A3, root: a.root, parts: G, info: INFO, mats, muzzle: a.muzzle, port: a.port, pose, update, round: live => round9(mats, live), options: { stock: true },
    show: { scale: 1.2, center: [-125, -65], round: [40, -190] }, view: { eye: () => -.262, hip: [.075, .07, .05], flip: 0 } };
}
