import * as THREE from 'three';
import { SCARL } from '../data/weapons';
import { alongX, band, box, cut, lathe, loft, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { flipSight, holo, screws } from './common';
import { assemble, holed, mark, newPose, Part, round556, sym, type Gun, type PartInfo } from './kit';

/** FN SCAR-L STD：依正側面照描出輪廓。原點為槍管軸線；槍管 355 mm，槍托收合 845 mm、伸出 889 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管與消焰器', note: '355 mm，自由浮動', explode: [210, 0, 0] },
  gas: { name: '導氣座', note: '短行程活塞，可調節', explode: [180, 40, 0] },
  frontSight: { name: '摺疊式準星', note: '裝在導氣座上', explode: [180, 110, 0] },
  upper: { name: '上機匣', note: '整支鋁擠型，含四面導軌', explode: [0, 50, 0] },
  bolt: { name: '槍機組', note: '七凸筍迴轉閉鎖', explode: [-190, 90, 0] },
  charge: { name: '拉柄', note: '左側，隨槍機往復', explode: [0, 50, -80] },
  optic: { name: '全像式瞄具', note: '65 MOA 圓環加中心點', explode: [0, 150, 0] },
  rearSight: { name: '摺疊式覘孔照門', note: '裝瞄具時摺下', explode: [-20, 130, 0] },
  lower: { name: '下機匣', note: '聚合物，含彈匣井', explode: [0, -45, 0] },
  trigger: { name: '扳機', note: '單發與全自動', explode: [0, -100, 0] },
  selector: { name: '快慢機', note: '保險、單發、全自動', explode: [0, -45, -50] },
  magazine: { name: '30 發彈匣', note: '5.56×45 mm，STANAG', explode: [0, -160, 0] },
  grip: { name: '握把', note: 'A2 規格', explode: [-30, -110, 0] },
  hinge: { name: '槍托鉸鏈', note: '可向右摺疊', explode: [-90, 0, 0] },
  stock: { name: '伸縮摺疊槍托', note: '六段長度，貼腮可升高', explode: [-190, 0, 0] },
};
const P = Math.PI, TRAVEL = 88;

export function buildSCARL(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);

  // ── 槍管 ── 兩室制退式消焰器
  const ports = [0, 1].flatMap(i => [0, 90, 180, 270].map(a => rot(plate(slot(368 + i * 16, 0, 11, 5), 12, .1, 9, 1), 'x', (a + 45) * P / 180)));
  G.barrel = part().add('steel', lathe([[60, 12], [150, 11], [186, 10.4], [192, 7.4], [349, 7], [350, 9], [354, 9.4]], 44), cut(cut(lathe([[354, 10], [356, 11], [394, 11], [400, 10], [402, 8.4]], 44), rod(358, 430, 5.4, .1, 28)), ...ports)).add('dark', rod(356, 360, 5.2, .1, 20)).done();

  // ── 導氣座 ──
  const block = cut(plate(poly([[150, -14, 4], [150, 28, 3], [186, 28, 3], [192, 22, 4], [192, -10, 5], [186, -14, 4]]), 26, 4, 0, 4), rod(140, 200, 10.3, .1, 30));
  G.gas = part().add('steel', block, rod(34, 156, 7.2, .6, 24).translate(0, 17, 0), cut(alongX(sym([[13.6, -12.6, 2], [15.6, 2, 4], [15.6, 11, 5], [11.4, 22.6, 5], [5.4, 26, 2]]), 120, 148, .6, 2, 8), rod(100, 160, 12.4, .1, 30)), rod(188, 200, 7.4, 1, 28).translate(0, 17, 0), ...[0, 1, 2, 3].map(i => rot(box(192, 199, 6.6, 8.6, -1.4, 1.4, .4), 'x', i * P / 2).translate(0, 17, 0) as Geo), pin(172, -8, 2.4, -14, 14), pin(160, 20, 2.4, -14, 14), box(154, 186, 26, 41, -8, 8, 2)).done();
  const fs = flipSight(mats, 170, 41, 77, true); G.frontSight = fs.g;

  // ── 上機匣 ── 整支擠型：頂部導軌、側面拉柄槽、前段為護木
  const outer = sym([[17, -18, 1], [18.6, -14, 3], [20.6, 0, 4], [20.6, 12, 5], [17, 24, 5], [11.4, 31, 2], [10, 33, .6]]);
  let up = alongX(outer, -246, 152, 1, 3, 10);
  up = cut(up, alongX(sym([[14.6, -30], [15, -13, 2], [16.4, 2, 4], [16.4, 11, 5], [12, 23, 5], [6, 27, 2]]), -240, 160, .1, 1, 8));
  up = cut(up, plate(poly([[-123, -11.4, 1.5], [-123, .6, 2.5], [-38, .6, 2.5], [-38, -11.4, 1.5]]), 16, 0, 20)); // 拋殼口
  up = cut(up, ...[1, -1].flatMap(q => [plate(slot(-40, 21.6, 144, 5.6), 14, .1, q * 18, 1), ...[52, 82, 112].map(x => plate(slot(x, 21.6, 23, 4.8), 14, .1, q * 18, 1))]));
  up = cut(up, ...[1, -1].map(q => plate(poly([[-230, -9], [-230, -7.4], [140, -7.4], [140, -9]]), 2, .1, q * 20.8, 1))); // 側面細槽
  const sideRail = [1, -1].map(q => move(rot(rail(54, 152), 'x', q * P / 2), 0, -8, q * 29));
  const deflect = loft([[-138, -14, -136, 1, 24, 4], [-131, -13, -129, 3, 27, 4], [-124, -12, -124, 1, 24, 3]], 1, 4, 28), dz = box(-150, -110, -30, 20, -40, 18, .1);
  const boss = [1, -1].map(q => plate(poly([[-36, -13, 5], [-36, 2, 5], [2, 3, 10], [17, -5, 5], [2, -13, 6]]), 5, 1.6, q * 21.6, 3));
  G.upper = part().add('sand', up, move(rail(-198, 152), 0, 41, 0), box(-198, 152, 30, 34, -7.8, 7.8, .6), cut(deflect, dz), ...boss)
    .add('anodized', ...sideRail, move(rot(rail(-12, 152), 'x', P), 0, -27, 0), box(-12, 152, -20, -15, -13, 13, 1))
    .add('steel', ...screws([[-228, -8, 3.4], [-217, -8, 3.4], [-147, -8, 3.4]], 20.6), ...screws([[-30, -8.6, 3.6], [-17.6, -8.6, 3.6], [-5, -8.6, 3.6]], 24), ...screws([[70, -9, 3], [128, -9, 3]], 25)).done();
  G.upper.add(mark(['FN HERSTAL  BELGIUM', 'SCAR-L  CAL 5.56x45'], 62, 12, -196, 10, -20.8, true, 40, '#2b241a'));

  // ── 槍機 ── 前端上方的連桿帶動拉柄
  const carrier = cut(alongX(sym([[12.6, -10, 3], [14, 0, 5], [13, 10, 5], [8, 16, 4]]), -146, -44, 1.4, 3, 10), rod(-60, -30, 9.6, .1, 30));
  G.bolt = part().add('bolt', carrier, rod(-80, -33, 8.2, .8, 28), box(-140, 26, 17, 24, -5, 5, 1.2), ...[0, 1, 2, 3, 4, 5, 6].map(i => rot(box(-38, -32, 7, 9.4, -2, 2, .4), 'x', i * P / 4))).done();
  // ── 拉柄 ── 左側（射手支撐手可直接操作）
  G.charge = part().add('steel', box(6, 26, 19.4, 23.8, -24, -4, 1)).add('anodized', loft([[6, 17, 6, 26, 5, 3], [16, 15.6, 16, 27.6, 5.6, 3], [28, 17, 28, 26.4, 5, 3]], 1.4, 5, 28).rotateY(P / 2).translate(-5, 0, -14.6) as Geo, box(8, 25, 17, 26, -27, -23, 1.4)).done();

  // ── 照門與瞄具 ──
  const rs = flipSight(mats, -224, 41, 77, false); G.rearSight = rs.g; G.rearSight.add(part().add('sand', plate(poly([[-240, 30, 1], [-240, 42, 4], [-198, 42, 3], [-198, 30, 1]]), 22, 1.4, 0, 3)).done());
  G.optic = holo(mats, -128, 41);

  // ── 下機匣 ── 聚合物
  let lo = plate(poly([[-246, -17.6, 1], [-246, -41, 2], [-212, -42, 9], [-199, -50, 5], [-196, -56, 2], [-104, -56, 2], [-104, -78, 1.5], [-36, -63.4, 1.5], [-33.6, -56, 3], [-39.4, -48, 3], [-39, -34, 5], [-30, -30, 5], [-19, -24, 4], [-18, -17.6, 1]]), 33, 3, 0, 4);
  lo = cut(lo, plate(poly([[-101, -100], [-101, -10], [-39.6, -10], [-39.6, -30], [-40.6, -100]]), 23.6, .1, 0, 1)); // 彈匣井
  lo = cut(lo, box(-240, -104, -36, -10, -12, 12, 1)); lo = cut(lo, box(-151, -126, -70, -30, -4.4, 4.4, .4));
  lo = cut(lo, ...[1, -1].map(q => plate(poly([[-98, -40, 5], [-98, -67, 3], [-46, -56.6, 4], [-46, -40, 6]]), 3, .8, q * 17, 2)));
  const lip = cut(plate(poly([[-105, -71, 1.5], [-105, -79.6, 1.5], [-33, -64, 2], [-32, -56, 3]]), 35.6, 2, 0, 3), plate(poly([[-101, -100], [-101, -10], [-39.6, -10], [-40.6, -100]]), 23.6, .1, 0, 1));
  const guard = band([[-104, -64], [-104, -76, 3], [-153, -76, 5], [-157, -52, 3]], 13, 3), gh = plate(poly([[-200, -48, 4], [-197, -57, 3], [-160, -80, 1], [-156, -80, 1], [-155, -50]]), 27, 2, 0, 3);
  G.lower = part().add('tan', lo, lip, guard, gh).add('steel', ...screws([[-28.6, -24, 4.4]], 16.6), ...screws([[-180, -24, 2.6], [-146, -47, 2], [-168, -45, 2]], 16.6),
    ...[1, -1].map(q => plate(poly([[-129, -36, 5], [-120, -30.6, 3], [-100, -32, 2], [-99, -49, 2], [-122, -49, 5]]), 3.4, 1, q * 17, 3)), ...[1, -1].map(q => pin(-109, -41, 3.6, q > 0 ? 17 : -21, q > 0 ? 21 : -17, .8)), plate(poly([[-118, -20, 2], [-104, -20, 2], [-104, -28, 3], [-110, -31, 3], [-118, -26, 3]]), 4, 1, -17.6, 3)).done();
  G.lower.add(mark(['FN'], 16, 8, -62, -28, -16.9, true, 190, '#2b241a'));
  G.trigger = part().add('steel', plate(poly([[-130, -48], [-133, -58, 5], [-134.6, -65, 5], [-129, -73, 1], [-131.6, -74.4, 1], [-140.6, -66, 7], [-142, -56, 5], [-142, -48]]), 7, 1.6, 0, 4)).done(-136, -44, 0);
  G.selector = part().add('steel', pin(-166, -34, 5, -18.4, 18.4, .8, 28), ...[1, -1].map(q => plate(poly([[-171, -31, 4], [-171, -37, 4], [-162, -38.4, 3], [-148, -36, 2], [-148, -32, 2], [-162, -29.6, 3]]), 4, 1.2, q * 19, 3))).done(-166, -34, 0);

  // ── 握把 ──
  const gr = loft([[-159, -56, -196, -56, 13.6, 4], [-161, -70, -199, -67, 14, 3], [-168, -82, -205, -78, 14.4, 2.8], [-170, -92, -212, -89, 14.6, 2.7], [-178, -103, -219, -100, 14.8, 2.7], [-186, -121, -231, -116, 15.4, 2.7], [-187, -133, -236, -125, 15.4, 2.8]], 1.6, 6, 48), chk: Geo[] = [];
  for (const q of [1, -1]) for (let i = 0; i < 15; i++) chk.push(rot(box(-13, 12, -.6, .6, q > 0 ? 12.6 : -15.4, q > 0 ? 15.4 : -12.6, .3), 'z', .2).translate(-186.6 - i * 1.7, -78 - i * 3.1, 0) as Geo);
  G.grip = part().add('polymer', gr, ...chk).done();

  // ── 鉸鏈 ──
  G.hinge = part().add('sand', plate(poly([[-250, 33, 2], [-236, 33, 1], [-236, -41, 1], [-252, -48, 4], [-252, 24, 3]]), 33, 2.4, 0, 3)).add('polymer', move(rot(rod(-48, 24, 8, 1.2, 28), 'z', P / 2), -254, 0, 12), ...[[-20, -8], [2, 16]].map(([a, b]) => box(-262, -248, a, b, 15, 21, 1.4)), box(-250, -243, 14, 26, -20, -15, 1.6)).done();

  // ── 槍托 ── 外殼沿內桿伸縮
  let st = loft([[-262, 31, -262, -40, 15.6, 4.4], [-290, 31, -290, -41, 17.6, 4.4], [-330, 28, -330, -41, 18, 4.4], [-362, 23, -360, -42, 18, 4.2], [-376, 20, -366, -62, 17.6, 4], [-392, 17, -379, -92, 17, 4], [-408, 16, -398, -108, 16.6, 4], [-432, 16, -416, -112, 16.6, 4]], 1.4, 6, 48);
  st = cut(st, ...[1, -1].map(q => plate(slot(-404, 2.6, 34, 5), 6, .4, q * 17.6, 2)), ...[1, -1].map(q => plate(poly([[-352, -36, 4], [-352, 12, 6], [-272, 14, 4], [-272, -36, 4]]), 3, .8, q * 18.6, 2)));
  const teeth: Geo[] = []; for (let i = 0; i < 9; i++) teeth.push(pin(-362 - i * 2.9, -47 - i * 6.4, 2.6, -13, 13, 1.4, 16));
  const pad = [plate(poly([[-428, 17, 4], [-441, 16, 6], [-443.6, 6, 8], [-431, -60, 60], [-424, -108, 8], [-420, -115, 3], [-406, -113, 3], [-414, -60]]), 34, 4, 0, 5, 4, 12)];
  G.stock = part().add('tan', st, ...teeth, loft([[-268, 28, -268, 34, 11, 3], [-300, 26, -300, 33.4, 12.4, 3], [-345, 20, -345, 26.6, 12.4, 3], [-372, 14, -372, 21.6, 11, 3]], 2, 5, 32)).add('polymer', ...screws([[-276, 8, 3.6], [-410, -50, 3.4]], 18), ...[1, -1].map(q => plate(holed(poly([[-383, 10, 7], [-383, -4, 7], [-364, -4, 6], [-364, 15, 4]]), poly([[-379, 7, 4], [-379, 0, 5], [-368, 0, 4], [-368, 11, 3]], true)), 3, .8, q * 18, 2))).add('rubber', ...pad, ...[...Array(17)].map((_, i) => { const y = 8 - i * 7; return box(-444.6 + (8 - y) * .14, -437 + (8 - y) * .14, y - 1.6, y + 1.6, -14, 14, .6); })).done();
  const tube = part().add('anodized', box(-400, -256, -26, 14, -9, 9, 3)).done(); G.hinge.add(tube);

  // ── 彈匣 ── 上段直、下段微彎
  const C = 29.4, path = (t: number) => { const L = 143 * t, S = 24, R = 285, x = -69.8, y = -22; if (L <= S) return { x, y: y - L, a: 0 }; const a = (L - S) / R; return { x: x + R * (1 - Math.cos(a)), y: y - S - R * Math.sin(a), a }; };
  const strip = (o0: number, o1: number, t0: number, t1: number, r = 0) => { const N = 16, A: [number, number, number][] = [], B: [number, number, number][] = []; for (let i = 0; i <= N; i++) { const q = path(t0 + (t1 - t0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); A.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); } return poly([...A, ...B.reverse()]); };
  const e = path(1); let mb = plate(strip(-C, C, 0, 1), 22.4, 2.4, 0, 4); mb = cut(mb, box(-97, -44, -34, -10, -7.6, 7.6, .5));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const r = round556(mats); r.position.set(-98.6, -21.6 - i * 7.6, i ? -4 : 4); rounds.add(r); }
  G.magazine = part().add('magazine', mb, ...[[-22, -17], [-6, -1], [13, 20]].map(([a, b]) => plate(strip(a, b, .42, .95, 3), 24.2, .9, 0, 3)), move(rot(box(-C - 1.8, C + 2.4, -4.5, 1, -12.8, 12.8, 1.3), 'z', e.a), e.x, e.y, 0)).add('polymer', box(-97, -44, -32.5, -30, -7.4, 7.4, .5)).done(); G.magazine.add(rounds);

  const pose = newPose(), a = assemble(INFO, G, 402, [-80, -5, 24]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = Math.max(pose.bolt, pose.charge) * TRAVEL * k;
    G.bolt.position.x -= b; G.charge.position.x -= b; // 拉柄與槍機相連，射擊時一起往復
    G.trigger.rotation.z = -pose.trigger * .22; G.selector.rotation.z = [0, -P / 4, -P / 2][Math.round(pose.mode)] ?? 0;
    G.stock.position.x -= (1 - pose.collapsed) * 44 * k;
    G.optic.visible = pose.optic; fs.flip.rotation.z = pose.optic ? P / 2 : 0; rs.flip.rotation.z = pose.optic ? -P / 2 : 0;
    G.magazine.position.y -= pose.mag * 260; G.magazine.visible = pose.magVisible; rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: SCARL, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), options: { optic: true, stock: true },
    show: { scale: 1, center: [-32, -40], round: [70, -130] }, view: { eye: p => p.optic ? -.30 : -.29, hip: [.085, .075, .05], flip: 1 } };
}
