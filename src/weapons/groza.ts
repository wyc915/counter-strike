import * as THREE from 'three';
import { GROZA } from '../data/weapons';
import { alongX, band, box, cut, lathe, loft, move, pin, plate, poly, rod, rot, slot, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { screws } from './common';
import { assemble, holed, mark, newPose, Part, round762, sym, type Gun, type PartInfo } from './kit';

/** OTs-14-4A Groza：依側面圖描出輪廓。原點為槍管軸線；槍管 240 mm、全長 610 mm，無托配置。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '短槍管', note: '240 mm，大半藏在前機匣內', explode: [230, 0, 0] },
  gas: { name: '導氣管隔熱罩', note: 'AK 式長行程活塞', explode: [60, 60, 0] },
  handle: { name: '提把', note: '內含照門與準星', explode: [30, 130, 0] },
  cover: { name: '機匣蓋', note: '沖壓鋼板', explode: [-30, 90, 0] },
  carrier: { name: '槍機組與拉柄', note: '右側拉柄隨槍機往復', explode: [-30, 40, 90] },
  receiver: { name: '機匣', note: '由 AKS-74U 改造，零件約 75% 通用', explode: [-40, 0, 0] },
  housing: { name: '前機匣', note: '容納扳機連桿', explode: [40, -30, 0] },
  trigger: { name: '扳機', note: '以連桿帶動後方擊發組', explode: [60, -100, 0] },
  grip: { name: '握把', note: '電木', explode: [20, -110, 0] },
  foregrip: { name: '前握把', note: '可拆，換裝 40 mm 榴彈發射器', explode: [180, -60, 0] },
  selector: { name: '快慢機', note: '保險、全自動、單發', explode: [-40, 0, 70] },
  magazine: { name: '30 發彈匣', note: '7.62×39 mm，與 AKM 相同', explode: [-20, -160, 0] },
  stock: { name: '托底板', note: '直接裝在機匣後方', explode: [-140, 0, 0] },
};
const P = Math.PI, TRAVEL = 100, /** 側面圖座標的槍管軸線高度 */ AY = 12;

export function buildGroza(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.bakelite.color.set(0x43200e); mats.walnut.color.set(0x5a3015); mats.steel.color.set(0x262729); mats.polymer.color.set(0x1b1c1d);

  // ── 槍管 ── 前端為前握把座與槍口護環
  G.barrel = part().add('steel', cut(lathe([[0, 14], [160, 13], [166, 9.4], [168, 14], [170, 15.6], [176, 15.6], [178, 14], [180, 10], [296, 9.4], [300, 8.4]], 44), rod(250, 320, 4, .1, 20)).translate(0, AY, 0), ...[...Array(20)].map((_, i) => rot(box(169.4, 176.6, 15, 16.6, -1, 1, .3), 'x', i / 20 * P * 2).translate(0, AY, 0) as Geo)).add('dark', rod(249, 294, 3.95, .1, 16).translate(0, AY, 0)).done();

  // ── 導氣管隔熱罩 ──
  G.gas = part().add('bolt', rod(-8, 160, 7, .6, 28).translate(0, 44, 0)).add('steel', move(lathe([[17, 10.6], [18, 12.6], [23, 12.8], [24, 11.6]], 44), 0, 44, 0), move(lathe([[133, 11.6], [134, 12.8], [139, 12.6], [140, 10.6]], 44), 0, 44, 0)).add('walnut', move(lathe([[23, 11.6], [24.4, 13], [40, 13.5], [118, 13.5], [132.6, 13], [134, 11.6]], 56), 0, 44, 0)).done();

  // ── 提把 ── 上方一條瞄準槽
  const hx: Pt[] = [[-8, 56, 1], [-8, 98, 4], [-3, 101, 3], [15, 101.6, 6], [140, 87, 3], [146, 90, 3], [146, 98, 5], [150, 100, 4], [161, 100, 4], [164, 96, 4], [164, 18, 4], [158, 15, 3], [148, 15, 4], [138, 26, 4], [138, 48, 2], [146, 52, 2], [147, 64, 2], [142, 76, 3], [22, 80, 6], [13, 74, 5], [13, 56, 1]];
  let hd = plate(poly(hx), 21, 3.4, 0, 5, 3.4, 10); hd = cut(hd, box(-20, 180, 86, 130, -4.4, 4.4, .6)); hd = cut(hd, plate(slot(154.6, 71, 5, 9), 40, .2, 0, 1), rod(130, 200, 12, .1, 30).translate(0, AY, 0));
  const ears = [1, -1].map(q => plate(poly([[147, 94, 1], [148, 114, 3], [160, 114, 3], [163, 94, 1]]), 2.6, .7, q * 6.6, 2));
  G.handle = part().add('steel', hd, ...ears, move(rot(rod(84, 106, 1.2, .2, 14), 'z', P / 2), 154, 0, 0), move(rot(rod(84, 97, 2.8, .4, 18), 'z', P / 2), 154, 0, 0),
    cut(box(-3, 0, 88, 107.6, -7, 7, .8), box(-6, 3, 103.4, 112, -1.5, 1.5, .1)), ...[1, -1].map(q => plate(poly([[-7, 96, 2], [-7, 109, 3], [4, 109, 3], [9, 98, 2]]), 2.2, .6, q * 8.6, 2)), pin(10, 91, 8, -11.4, 11.4, 1.2, 32), pin(10, 91, 4.2, -14, 14, .8), ...screws([[155, 53, 5.4], [155, 53, 2.6]], 11.6), rod(-15, -7, 6.6, .8, 24).translate(0, 90, 0), rod(-19, -14, 3, .5, 16).translate(0, 90, 0)).done();

  // ── 機匣蓋 ──
  let cv = alongX(sym([[15.6, 20, 1], [16.4, 40, 5], [12, 52, 7], [5, 56, 3]]), -268, -20, 1, 3, 10); cv = cut(cv, alongX(sym([[14.2, 10], [14.8, 40, 5], [10.6, 50.6, 6], [4.4, 54.2, 2]]), -258, -10, .1, 1, 8));
  cv = cut(cv, plate(poly([[-290, 20], [-290, 70], [-256, 70], [-266, 40], [-276, 25]]), 60, 0)); cv = cut(cv, plate(poly([[-72, 24], [-72, 38, 3], [-23, 38, 3], [-23, 24]]), 20, 0, 18), plate(slot(-150, 31, 214, 6.6), 12, .1, 17, 1));
  G.cover = part().add('steel', cv, ...[-238, -206, -100].map(x => cut(alongX(sym([[16.2, 28, 1], [17.6, 40, 5], [12.6, 52.8, 7], [5, 57, 3]]), x, x + 5, .8, 2), alongX(sym([[14.6, 20], [15, 40, 5], [10.6, 50.6, 6], [4.4, 54.2, 2]]), x - 5, x + 10, 0, 1, 8))).map(g => cut(g, box(-400, 0, 26, 36, 10, 30, .1))), plate(poly([[-56, 54, 2], [-54, 60, 2], [-34, 60, 3], [-12, 73, 2], [-8, 70, 2], [-12, 54, 2]]), 13, 1.4, 0, 3)).done();

  // ── 槍機組 ── 拉柄在拋殼口後緣
  G.carrier = part().add('bolt', alongX(sym([[12.6, 27.6, 3], [13.4, 38, 4], [9, 48, 4]]), -150, -30, 1.4, 3, 8), rod(-34, -22, 7.4, .8, 24).translate(0, 34, 0)).add('steel', box(-88, -74, 28.6, 33.4, 11, 26, 1), move(rot(lathe([[15, 4.4], [18, 5.4], [30, 6.6], [35, 6], [36.4, 3.6]], 30), 'y', -P / 2), -81, 31, 0)).done();

  // ── 機匣 ── 沖壓鋼板加鉚釘
  let rc = plate(poly([[-276, 24, 2], [2, 26, 1], [2, -9, 1], [-60, -14, 2], [-180, -16, 2], [-268, -19, 3]]), 33, 1.6, 0, 3); rc = cut(rc, box(-262, 0, 2, 40, -13.8, 13.8, 1)); rc = cut(rc, box(-116, -52, -40, 10, -12, 12, .6));
  const dim = [1, -1].map(q => plate(slot(-88, -2, 28, 8.6), 2, .8, q * 16.4, 3));
  const lug = cut(plate(poly([[-146, -13], [-146, -40, 3], [-142, -45, 2], [-126, -45, 2], [-124, -27, 2], [-112, -25, 2], [-112, -13]]), 18, 1.6, 0, 3), box(-150, -120, -60, -26, -5.4, 5.4, .2));
  G.receiver = part().add('steel', rc, ...dim, lug, ...screws([[-266, 17, 3.6], [-261, -9, 3.6], [-230, 4, 3.6], [-198, -4, 2.8], [-185, -5, 2.8], [-155, 1, 3.4], [-143, 2, 3.4], [-129, 2, 3.4], [-153, -9, 2.8], [-142, -9, 2.8], [-129, -7, 2.8], [-62, -1, 3.6], [-29, 15, 3.6], [-9, 15, 3.6]], 16.6), pin(-110, -1, 6.4, -18, 18, 1), pin(-132, -34, 4.2, -10.6, 10.6, .8), plate(poly([[-20, 26, 1], [-20, 55, 3], [4, 55, 3], [4, 26, 1]]), 26, 2, 0, 3), alongX(sym([[8, 40, 2], [8, 51, 2]]), 0, 22, .6, 2))
    .add('steel', box(-2, 21, 22, 42, -9, 9, 1.4), box(-9, 14, 48, 62, -9.6, 9.6, 1.4)).add('bolt', wire([[-131, -40, 0], [-129, -48, 0], [-128, -56, 0], [-130, -62, 0]], 2.4, 24)).done();
  G.receiver.add(mark(['ОЦ-14-4А', '7.62x39   0417'], 44, 11, -226, 12, -16.7, true, 56));
  G.selector = part().add('steel', plate(poly([[-116, 4, 5], [-116, -5, 5], [-108, -7, 4], [-44, 1, 3], [-38, 6, 2], [-40, 9, 2], [-108, 6, 4]]), 2.4, .7, 18.4, 2), box(-44, -38, 0, 8, 17.6, 23, 1)).done(-110, -1, 0);

  // ── 前機匣 ──
  let hs = plate(poly([[-2, 26, 1], [140, 28, 2], [150, 20, 3], [167, 20, 1.5], [167, -10, 1.5], [150, -12, 2], [30, -12, 2], [-2, -11, 1]]), 32, 3, 0, 4); hs = cut(hs, rod(-20, 200, 14.4, .1, 36).translate(0, AY, 0)); hs = cut(hs, box(100, 124, -30, -10, -4.6, 4.6, .3));
  const pan = [1, -1].map(q => plate(poly([[10, 8, 3], [10, 23, 3], [144, 23, 3], [144, 8, 3]]), 3, 1.2, q * 16, 3)), top = cut(alongX(sym([[14.6, 24, 2], [14.6, 28, 2], [10, 36, 4]]), 20, 138, 1, 3), rod(10, 150, 13.2, .1, 36).translate(0, 44, 0));
  const guard = band([[95, -10], [96, -36, 5], [102, -41, 4], [144, -41, 5], [150, -36, 5], [151, -10]], 13, 3);
  G.housing = part().add('polymer', hs, ...pan, top).add('steel', guard, ...screws([[114, -3, 4.4], [114, -3, 2]], 16.4), box(147, 160, -27, -10, -7, 7, 1), pin(148, -21.6, 3.4, -9, 9, .6)).done();
  G.trigger = part().add('steel', plate(poly([[110, -8], [109, -18, 4], [113, -27, 8], [126, -35, 1], [125, -36.6, 1], [112, -31, 9], [105, -20, 6], [104, -8]]), 7, 1.6, 0, 4)).done(108, -8, 0);

  // ── 握把 ──
  G.grip = part().add('bakelite', loft([[94, -12, 33, -12, 13, 4], [92, -26, 38, -26, 13.6, 3.6], [80, -37, 40, -36, 14.2, 3], [74, -52, 36, -47, 14.8, 2.7], [66, -76, 26, -70, 15.4, 2.7], [59, -97, 18, -90, 15.6, 2.7], [57, -106, 14, -100, 16, 2.8], [52, -117, 18, -108, 15.4, 2.8]], 2, 6, 48), ...[1, -1].map(q => plate(poly([[56, -27, 8], [75, -36, 8], [56, -94, 8], [31, -90, 10]]), 2.4, 1, q * 15, 3))).add('steel', pin(36, -106, 3, -4, 4)).done();

  // ── 前握把 ──
  let br = plate(poly([[178, 21, 2], [276, 21, 3], [290, 20, 6], [298, 8, 12], [299, -4, 10], [292, -20, 6], [280, -21, 5], [277, -6, 4], [270, -1, 3], [246, -1, 3], [222, -1, 4], [214, 7, 6], [200, 1, 4], [178, 0, 2]]), 27, 4, 0, 5, 4, 10); br = cut(br, rod(170, 320, 10.6, .1, 32).translate(0, AY, 0));
  const fg = loft([[221, 0, 246, 0, 11, 2.6], [220, -14, 247, -14, 12.4, 2.4], [218, -34, 249.6, -34, 14.6, 2.3], [217.6, -52, 249.6, -52, 15, 2.2], [219, -82, 248, -82, 14.4, 2.2], [222, -97, 245, -97, 12.4, 2.2]], 2, 6, 44);
  G.foregrip = part().add('polymer', br, fg, ...[0, 1, 2, 3].map(i => lathe([[-54 - i * 8 - 3.2, 14], [-54 - i * 8 - 1.6, 16.6], [-54 - i * 8 + 1.6, 16.6], [-54 - i * 8 + 3.2, 14]], 40).rotateZ(P / 2).translate(234, 0, 0) as Geo)).done();

  // ── 彈匣 ── 與 AKM 同款，電木殼帶橫向加強肋
  const R = 440, cx = -84, cy = -8, path = (L: number) => { const a = L / R; return { x: cx + R * (1 - Math.cos(a)), y: cy - R * Math.sin(a), a }; };
  const strip = (o0: number, o1: number, l0: number, l1: number, r = 0) => { const N = 16, A: Pt[] = [], B: Pt[] = []; for (let i = 0; i <= N; i++) { const q = path(l0 + (l1 - l0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); A.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); } return poly([...A, ...B.reverse()]); };
  const rib = (l: number) => { const q = path(l); return [1, -1].map(z => move(rot(plate(slot(0, 0, 28, 8), 3, 1.3, z * 12, 3), 'z', q.a), q.x - 7 * Math.cos(q.a), q.y - 7 * Math.sin(q.a), 0)); }, e = path(143);
  let mb = plate(strip(-30, 30, 0, 142), 24, 3, 0, 5); mb = cut(mb, box(-108, -58, -20, 4, -8, 8, .5));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round762(mats); c.position.set(-110, -7 - i * 8.6, i ? -4.6 : 4.6); rounds.add(c); }
  G.magazine = part().add('magazine', mb, ...[26, 40, 54, 68, 83, 98, 113, 128].flatMap(rib), ...[1, -1].map(q => plate(strip(14, 26, 14, 138, 4), 2.4, .9, q * 12.2, 2))).add('steel', move(rot(box(-31, 31.6, -3, 2, -12.8, 12.8, 1.2), 'z', e.a), e.x, e.y, 0), box(-118, -110, -24, -8, -7, 7, 1)).done(); G.magazine.add(rounds);

  // ── 托底板 ──
  const frame = plate(holed(poly([[-298, 56, 3], [-250, 56, 2], [-256, 45, 3], [-268, 26, 2], [-262, -20, 2], [-254, -26, 4], [-284, -60, 4], [-298, -60, 2]]), poly([[-280, 50, 3], [-262, 50, 3], [-272, 34, 2], [-280, 36, 2]], true)), 26, 2, 0, 3);
  G.stock = part().add('steel', frame, wire([[-258, -29, 0], [-250, -34, 0], [-262, -60, 0], [-270, -66, 0], [-278, -60, 0]], 1.9, 50)).add('rubber', plate(poly([[-296, 64, 6], [-308, 60, 6], [-309.6, 40, 20], [-306, -10, 60], [-300, -56, 14], [-294, -64, 4], [-284, -63, 4], [-289, 30, 40], [-289, 60, 4]]), 38, 5, 0, 5, 4, 12), ...[...Array(9)].map((_, i) => { const y = 46 - i * 12; return box(-311 + Math.max(0, 30 - y) * .075, -304 + Math.max(0, 30 - y) * .075, y - 3, y + 3, -13, 13, 1.2); })).done();

  const pose = newPose(), a = assemble(INFO, G, 300, [-46, 32, 20]); a.muzzle.position.y = AY; a.muzzle.parent!.position.y = -AY / 1000;
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.carrier.position.x -= Math.max(pose.bolt, pose.charge) * TRAVEL * k; G.trigger.rotation.z = -pose.trigger * .17;
    G.selector.rotation.z = pose.mode === 0 ? .1 : pose.mode === 2 ? 0 : -.12;
    G.magazine.position.x += pose.mag * 60; G.magazine.position.y -= pose.mag * 270; G.magazine.rotation.z = Math.min(pose.mag * 3, 1) * .3; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: GROZA, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round762(mats, live), options: {},
    show: { scale: 1.25, center: [-5, -42], round: [-190, -120] }, view: { eye: () => -.17, hip: [.085, .085, .02], flip: 0 } };
}
