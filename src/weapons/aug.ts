import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AUG } from '../data/weapons';
import { alongX, box, cut, lathe, merge, move, pin, plate, poly, rail, rod, rot, slot, wire, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { coilRun, coilShade, screws } from './common';
import { assemble, holed, mark, newPose, Part, round556, sym, tracer, type Gun, type PartInfo } from './kit';

/** Steyr AUG A3：槍身、槍管與前握把依 508 mm 槍管的側面照描出（座標 S），機匣依另一張側面圖（座標 T）。原點為槍管軸線；全長 790 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '快換槍管', note: '508 mm，前端為鳥籠式防火帽', explode: [230, 0, 0] },
  forend: { name: '可摺前握把', note: '裝在槍管上，也是換槍管時的提把', explode: [150, -70, 0] },
  receiver: { name: '鋁合金機匣', note: '頂部全長導軌', explode: [30, 60, 0] },
  frontSight: { name: '環形準星', note: '夾在導軌前端', explode: [40, 130, 0] },
  rearSight: { name: '轉鼓照門', note: '夾在導軌後端', explode: [-10, 130, 0] },
  charge: { name: '拉柄', note: '左側，可上扣鎖住', explode: [30, 50, -80] },
  bolt: { name: '槍機組', note: '兩支導桿，七凸筍迴轉閉鎖', explode: [-40, 110, 0] },
  hull: { name: '聚合物槍身', note: '護弓、握把與槍托一體成型', explode: [-30, -20, 0] },
  trigger: { name: '扳機', note: '原廠以深淺行程切換單發與連發', explode: [20, -80, 0] },
  selector: { name: '橫推式保險', note: '握把上方', explode: [-20, -20, -60] },
  magazine: { name: '30 發霧面彈匣', note: '格狀補強，隱約看得到剩餘彈量', explode: [-20, -170, 0] },
  pad: { name: '橡膠托底', note: '取下後可拆出擊發組', explode: [-140, 0, 0] },
};
const P = Math.PI, TRAVEL = 92, TILT = .165, BEND = 690, MX = -202, MY = -70, T = tracer(690, 124, -10, -.575), S = tracer(608, 245, -10, -.6454), RY = T.y(60), SY = 55;

/** 隔著霧面塑膠看到的影子：下半張是貼著外殼的那一側，上半張是較遠的那一側（更糊更淡）。ink 回傳該點離輪廓邊緣的距離（公釐，內部為正）與顏色 */
function shade2(w: number, h: number, ink: (x: number, y: number) => [number, number, number, number], near: number, far: number) {
  const W = 128, H = 64, d = new Uint8Array(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const up = j >= H / 2, x = ((i + .5) / W - .5) * w, y = ((j % (H / 2) + .5) / (H / 2) - .5) * h, [e, r, g, b] = ink(x, y), k = 1 / (1 + Math.exp(-e / (up ? 1.1 : .45))), rim = Math.min(1, (w / 2 - Math.abs(x)) / 5, (h / 2 - Math.abs(y)) / 2.5); d.set([r, g, b, 255 * k * Math.max(0, rim) * (up ? far : near)], (j * W + i) * 4); }
  const t = new THREE.DataTexture(d, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const SHADE = {
  round: shade2(68, 16, (q, y) => { const x = q + 28.7, r = x < 35 ? 4.8 : x < 40 ? 4.8 - (x - 35) * .32 : x < 46 ? 3.2 : 3.2 * Math.sqrt(Math.max(0, 1 - (x - 46) / 12)), k = Math.min(1, Math.max(0, (x - 40) / 9)), c = [158, 114, 46], t = [116, 60, 34]; return [Math.min(r * .8 - Math.abs(y), x + .5, 57 - x), ...c.map((v, i) => v + (t[i] - v) * k) as [number, number, number]]; }, .94, .3),
  plate: shade2(68, 14, (x, y) => [Math.min(3.8 - Math.abs(y), 30 - Math.abs(x)), 12, 11, 10], .95, .95),
};
export function buildAUG(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.olive.color.set(0x494b39); mats.olive.roughness = .42; mats.anodized.color.set(0x35373a); mats.steel.color.set(0x2c2d30);
  // 彈匣座標：y 向上為裝入方向；y<0 的部分沿半徑 BEND 的圓弧前彎
  const bend = (x: number, y: number) => { const a = Math.max(0, -y) / BEND; return { x: BEND * (1 - Math.cos(a)) + x * Math.cos(a), y: y < 0 ? -BEND * Math.sin(a) + x * Math.sin(a) : y, a }; };
  const tilt = (g: Geo) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = bend(p.getX(i), p.getY(i)); p.setXY(i, q.x, q.y); } g.computeVertexNormals(); return move(rot(g, 'z', TILT), MX, MY, 0); };

  // ── 槍管 ── 由機匣往前逐段變細，末端為防火帽
  const X = S.x, slotCut = [0, 1, 2, 3, 4, 5].flatMap(i => [[318, 332], [336, 351]].map(([a, b]) => rot(plate(slot((a + b) / 2, 0, b - a, 4.6), 12, 0, 11, 1), 'x', i * P / 3)));
  G.barrel = part().add('steel', cut(cut(lathe([[90, 10.6], [139, 10.6], [139.4, 14.2], [205, 14.2], [207, 12.6], [207.4, 9.8], [227, 9.8], [229, 8.2], [273, 8.2], [274, 9.9], [290, 9.9], [291, 9], [294, 9], [295, 10.4], [311, 10.4], [313, 9.2], [315, 9.2], [316, 10.8], [353.6, 10.8], [355, 9.6]], 48), rod(292, 360, 6.6, .1, 28)), ...slotCut),
    ...[0, 1, 2, 3, 4].map(i => rod(209.4 + i * 3.6, 211.4 + i * 3.6, 10.7, .5, 36)), rod(168, 206, 4.6, .8, 24).translate(0, -15.4, 0) as Geo, rod(206, 212, 3.2, .8, 20).translate(0, -15.4, 0) as Geo,
    cut(plate(poly([[146, -31, 2], [146, -9, 2], [168, -9, 3], [168, -31, 2]]), 21, 2.4, 0, 4, 2), rod(120, 220, 10.7, .1, 32)))
    .add('dark', rod(291, 354, 3.4, .1, 16)).done();

  // ── 前握把 ── 前緣內凹、後緣外鼓，貼合手掌
  const stem = poly(S.p([[317, 302, 13], [320, 330, 18], [326, 372, 60], [322, 430, 60], [314, 479, 10], [378, 479, 10], [385, 430, 40], [379, 372, 60], [380, 330, 18], [380, 302, 13]]));
  G.forend = part().add('olive', plate(stem, 29, 13, 0, 10, 8.4, 14)).add('polymer', plate(poly(S.p([[318, 476, 2], [320, 482, 2], [372, 482, 2], [375, 476, 2]])), 22, 2, 0, 3)).add('steel', cut(plate(poly([[143, -38, 2], [143, -24, 4], [171, -24, 4], [171, -38, 2]]), 13, 1.4, 0, 3), box(140, 175, -30, -20, -10.6, 10.6, 0)), pin(157, -29, 3, -12.4, 12.4, .6, 20)).done();

  // ── 機匣 ── 頂部導軌座、側面拉柄槽、前端金屬框
  const frame = poly(T.p([[438, 97, 2], [432, 128, 3], [434, 178, 4], [480, 184, 1], [480, 162, 1], [690, 162, 14], [705, 145, 12], [709, 95, 1]]));
  let fr = plate(frame, 38, 5, 0, 5, 2.4, 10); fr = cut(fr, box(-60, 160, -8, 17.6, -15, 15, 1)); fr = cut(fr, rod(60, 200, 12, .1, 32)); fr = cut(fr, box(0, 160, -40, -12, -13, 13, 1));
  fr = cut(fr, ...[1, -1].map(q => plate(poly(T.p([[446, 100, 3], [446, 134, 3], [699, 134, 3], [699, 100, 3]])), 6, .1, q * 19.4, 1))); fr = cut(fr, plate(slot(T.x(560), T.y(116), 158, 6), 16, .1, -16.6, 1));
  const top = plate(poly(T.p([[386, 95, 1], [386, 90, 2], [415, 67, 4], [440, 62, 2], [860, 62, 3], [877, 69, 2], [889, 80, 2], [889, 86, 1], [712, 87, 1], [712, 108, 2], [440, 108, 2], [440, 95, 2]])), 26, 6, 0, 5, 3, 10);
  const em = [1, -1].flatMap(q => [[525, 50], [588, 66]].map(([u, w]) => plate(holed(slot(T.x(u), T.y(111.6), w * .575, 8.4), new THREE.Path(slot(T.x(u), T.y(111.6), w * .575 - 3.4, 5).getPoints(8).reverse())), 1.6, .6, q * 16.6, 2, .5)));
  G.receiver = part().add('anodized', fr, cut(top, box(-60, 200, -8, 17.6, -11, 11, 1)), move(rail(T.x(862), T.x(434)), 0, RY, 0), plate(poly(T.p([[651, 109, 1], [651, 122, 1], [695, 122, 1], [695, 109, 1]])), 1.2, .4, -16.6, 2)).add('steel', ...em.slice(2), ...screws([[T.x(406), T.y(87), 2.6]], 13.4), ...screws([[T.x(459), T.y(171), 4.6]], 19.6)).done();
  G.receiver.add(mark(['STEYR AUG A3', '5.56x45  AUSTRIA'], 40, 8, T.x(800), T.y(78), -13.3, true, 38));

  // ── 機械瞄具 ── 環形準星與轉鼓照門
  const hoop = alongX(holed(poly([[-9.4, RY - 6, 1], [-10, SY + 5, 4], [-6, SY + 10.6, 5], [6, SY + 10.6, 5], [10, SY + 5, 4], [9.4, RY - 6, 1]]), poly([[-6.4, RY + 6, 2], [-7.4, SY + 4, 3], [-4.6, SY + 8, 4], [4.6, SY + 8, 4], [7.4, SY + 4, 3], [6.4, RY + 6, 2]], true)), T.x(455), T.x(434), .8, 3, 8);
  const base = (a: number, b: number, l: Pt[]) => cut(plate(poly(T.p(l)), 27, 2, 0, 3, 1.4), alongX(poly([[-10.8, 0], [-10.8, RY + .2], [10.8, RY + .2], [10.8, 0]]), a, b, 0, 1));
  G.frontSight = part().add('anodized', hoop, base(100, 170, [[430, 73, 1], [430, 47, 2], [457, 47, 3], [471, 62, 2], [471, 73, 1]]), ...[1, -1].map(q => plate(poly(T.p([[448, 52, 1], [450, 14, 2], [456, 14, 2], [457, 34, 12], [472, 60, 2], [450, 62, 1]])), 3, .8, q * 9.4, 2, .7))).add('steel', move(rot(rod(RY, SY, 1.2, .2, 12), 'z', P / 2), T.x(444), 0, 0), ...screws([[T.x(450), T.y(60), 3.8]], 14)).done();
  const eye = new THREE.Path(); eye.absarc(0, SY, 3.7, 0, P * 2, true);
  G.rearSight = part().add('anodized', base(-110, -40, [[774, 73, 1], [774, 56, 2], [785, 45, 3], [831, 45, 2], [831, 73, 1]]), alongX(holed(poly([[-8.4, RY + 6, 1], [-8.4, SY + 4, 3], [-5.4, SY + 6, 3], [5.4, SY + 6, 3], [8.4, SY + 4, 3], [8.4, RY + 6, 1]]), eye), T.x(812), T.x(809), .6, 2, 14), ...[1, -1].map(q => plate(poly(T.p([[808, 48, 1], [808, 22, 4], [830, 22, 4], [831, 48, 1]])), 2.6, .7, q * 9, 2, .6)))
    .add('steel', ...[1, -1].map(q => rot(rod(-9, 9, 5.6, 1.2, 28), 'z', P / 2 + .28).translate(T.x(796), T.y(32), q * 10.6) as Geo), ...screws([[T.x(804), T.y(60), 3.8]], 14)).done();

  // ── 拉柄 ── 綠色弧形扣件
  const lobe = poly(T.p([[441, 134, 2], [440, 124, 3], [447, 121, 3], [448, 98, 8], [437, 82, 3], [442, 70, 4], [458, 67, 5], [474, 76, 14], [490, 98, 20], [498, 122, 10], [498, 134, 2]]));
  G.charge = part().add('steel', box(T.x(480), T.x(456), T.y(120), T.y(110), -24, -10, 1)).add('olive', plate(lobe, 9, 3.4, -25, 6, 2.6, 12), plate(poly(T.p([[444, 84, 2], [446, 73, 3], [457, 71, 5], [474, 82, 14], [488, 104, 16], [493, 122, 6], [478, 100, 24], [462, 86, 14]])), 3, 1, -29.6, 3)).add('dark', pin(T.x(464), T.y(110), 2.2, -30.4, -27, .1, 16)).done();

  // ── 槍機組 ──
  G.bolt = part().add('bolt', alongX(sym([[11.6, -8, 3], [12.2, 0, 4], [10.6, 11, 4], [5, 14, 3]]), -216, -146, 1.6, 3, 8), rod(-150, -138, 8, .6, 28), ...[1, -1].map(q => rod(-206, 20, 3.6, .6, 20).translate(0, 12, q * 5.4)), ...[0, 1, 2, 3, 4, 5, 6].map(i => rot(box(-144, -138, 7, 9, -1.8, 1.8, .4), 'x', i * P / 4))).done();

  // ── 聚合物槍身 ── 上段圓弧、下段內縮；護弓為細桿，握把較厚
  const hand = poly(S.p([[540, 306, 7], [533, 322, 10], [612, 449, 14], [632, 467, 10], [672, 467, 9], [687, 455, 9], [684, 436, 20], [652, 380, 30], [634, 352, 6], [622, 350, 4], [614, 306, 4]]), true);
  const loop = poly(S.p([[400, 262, 7], [400, 296, 9], [452, 299, 16], [492, 322, 24], [604, 466, 24], [636, 483, 12], [712, 483, 7], [712, 262, 7]]));
  const low = poly(S.p([[628, 240, 6], [619, 262, 7], [604, 267, 8], [400, 266, 7], [400, 292, 7], [590, 303, 12], [606, 312, 6], [634, 352, 9], [652, 380, 18], [684, 436, 18], [689, 460, 7], [677, 485, 7], [757, 485, 7], [761, 468, 7], [753, 420, 20], [736, 382, 20], [713, 344, 12], [709, 324, 9], [724, 309, 9], [760, 308, 14], [826, 318, 16], [844, 330, 8], [850, 347, 5], [972, 368, 20], [1008, 380, 10], [1052, 400, 14], [1094, 426, 14], [1116, 450, 9], [1107, 468, 7], [1112, 482, 6], [1222, 482, 6], [1258, 268, 7], [1258, 240, 7]]));
  const high = sym([[12.6, -34, 1], [14.4, -24, 8], [20.6, -12, 11], [21.8, 3, 18], [19.4, 15.4, 12], [10.4, 23.8, 10]]);
  let hull = plate(low, 34, 9, 0, 9, 4.6, 12), upper = cut(alongX(high, S.x(1258), T.x(711), 2, 4, 18), plate(poly(S.p([[1218, 190], [1218, 206], [1246, 217, 9], [1257, 238, 7], [1252, 270], [1230, 420], [1290, 420], [1290, 190]])), 80, 0));
  const guard = cut(plate(holed(loop, hand), 24, 9, 0, 8, 4, 14), box(X(730), X(696), -200, -20, -30, 30, 0));
  const room = box(-316, 40, -10, 17, -13.4, 13.4, 3), magwell = move(rot(box(-36.6, 37, -40, 70, -12.6, 12.6, 1), 'z', TILT + .02), MX, MY, 0), port = plate(poly([[-219, -9, 3], [-219, 14, 5], [-160, 14, 5], [-160, -9, 3]]), 24, 0, 24);
  const well = box(-29, -1, -67, -20, -5.2, 5.2, .3), loopCut = cut(guard, room, box(-29, -1, -67, -20, -5.2, 5.2, .3));
  hull = cut(hull, room); hull = cut(hull, magwell); hull = cut(hull, port, well); upper = cut(upper, room); upper = cut(upper, magwell); upper = cut(upper, port);
  const rim = plate(holed(poly([[-223, -13, 5], [-223, 17, 7], [-156, 17, 7], [-156, -13, 5]]), poly([[-219, -9, 3], [-219, 14, 5], [-160, 14, 5], [-160, -9, 3]], true)), 3, 1, 21.2, 3, .9);
  const label = plate(poly(T.p([[950, 94, 1.4], [950, 118, 1.4], [1113, 118, 1.4], [1113, 94, 1.4]])), 1.6, .5, -21.6, 3);
  const nub = [1].map(q => { const g = new THREE.SphereGeometry(1, 28, 18).scale(9, 7, 4).translate(X(1212), S.y(300), q * 15.4) as Geo; return g; });
  G.hull = part().add('olive', hull, upper, loopCut, rim, label, ...nub)
    .add('polymer', ...[1, -1].flatMap(q => [plate(poly(T.p([[907, 162, 2], [907, 182, 2], [914, 187, 2], [936, 187, 2], [942, 180, 2], [944, 168, 2], [938, 159, 2], [911, 159, 2]])), 4, 1.2, q * 18.4, 3), plate(poly(T.p([[1080, 168, 3], [1080, 217, 3], [1087, 223, 3], [1101, 223, 3], [1107, 217, 3], [1107, 168, 3], [1101, 163, 3], [1087, 163, 3]])), 4, 1.2, q * 17, 3), ...[0, 1, 2, 3].map(i => box(T.x(1105), T.x(1083), T.y(180 + i * 12), T.y(174 + i * 12), q > 0 ? 18 : -19.8, q > 0 ? 19.8 : -18, .6)), box(T.x(941), T.x(910), T.y(176), T.y(170), q > 0 ? 19.6 : -21.2, q > 0 ? 21.2 : -19.6, .7)]),
      plate(poly(S.p([[978, 360, 2], [984, 376, 3], [1022, 394, 3], [1035, 389, 3], [1030, 374, 2]])), 17, 1.6, 0, 3), ...[0, 1, 2, 3, 4, 5].map(i => rot(box(-1, 1, -1.4, 1.4, -9.2, 9.2, .6), 'z', .45).translate(X(998 + i * 5), S.y(382.4 + i * 2.35), 0) as Geo))
    .add('bolt', ...screws([[X(992), S.y(335), 4.4], [X(849), S.y(318), 3.6], [X(1188), S.y(465), 4]], 16.8), pin(X(1204), S.y(308), 4.6, -21.4, -14, 1.2), wire([[X(1199), S.y(302), -20], [X(1186), S.y(302), -20.4], [X(1178), S.y(312), -20.4], [X(1186), S.y(326), -20.4], [X(1200), S.y(326), -20.4], [X(1212), S.y(316), -20.2]], 1.7, 50, .4)).done();
  G.hull.add(mark(['STEYR MANNLICHER  AUG A3', '5.56 x 45 mm NATO'], 88, 11, T.x(1031), T.y(106), -22.6, true, 26, '#20241a'));

  G.trigger = part().add('steel', plate(poly(T.p([[676, 180], [678, 194, 5], [684, 212, 12], [680, 234, 2], [706, 235, 2], [708, 218, 8], [700, 198, 10], [697, 180]])), 8, 2, 0, 4, 1.6)).done(-10, -18, 0);
  const bx = T.x(735.5), by = T.y(175.5);
  G.selector = part().add('polymer', box(bx - 5.4, bx + 5.4, by - 5.4, by + 5.4, -21.4, 21.4, 1.4), ...[-2.6, 0, 2.6].flatMap(o => [1, -1].map(q => box(bx - 4.4, bx + 4.4, by + o - .5, by + o + .5, q > 0 ? 21 : -22, q > 0 ? 22 : -21, .3)))).done(bx, by, 0);

  // ── 霧面彈匣 ── 外殼有 4×6 格補強。外殼本身不透明；子彈、托彈板與彈簧都是貼在內側、邊緣模糊的影子，看得出彈簧把子彈往上推
  const frost = new THREE.MeshStandardMaterial({ color: 0x4a443a, roughness: .68, metalness: 0 }), pane = new THREE.MeshStandardMaterial({ color: 0x6b6355, roughness: .6, metalness: 0, transparent: true, opacity: .26, depthWrite: false });
  const cells = [1, -1].flatMap(q => [...Array(6)].flatMap((_, j) => [...Array(4)].map((_, i) => plate(poly([[-25 + i * 14.6, -98 + j * 17.6, 1.4], [-25 + i * 14.6, -84.6 + j * 17.6, 1.4], [-13.6 + i * 14.6, -84.6 + j * 17.6, 1.4], [-13.6 + i * 14.6, -98 + j * 17.6, 1.4]]), 2.6, 1.2, q * 11.8, 2, 1.1, 3))));
  const shell = new THREE.Mesh(merge([box(-34, 35.4, -106, 12, -11.4, 11.4, 2.4), ...[1, -1].map(q => box(-34.6, -28.6, -104, 2, q > 0 ? 8 : -12.8, q > 0 ? 12.8 : -8, 1))].map(tilt)), frost); shell.castShadow = shell.receiveShadow = true; const panes = new THREE.Mesh(merge(cells.map(tilt)), pane); panes.renderOrder = 3;
  // 30 發交錯雙排，每射一發少一發：i 由上往下數，左右側由匣底起算，剩下的子彈往上推時不會換邊
  const stack = new THREE.Group(); stack.rotation.z = TILT; stack.position.set(MX, MY, 0); const FULL = AUG.magSize, STEP = 5.1, one = new THREE.Object3D(), two = new THREE.Object3D(); two.rotation.order = 'ZYX';
  for (const c of round556(mats).children as THREE.Mesh[]) { const m = new THREE.InstancedMesh(c.geometry, c.material, FULL); m.name = 'rounds'; m.count = 0; m.castShadow = m.receiveShadow = true; stack.add(m); }
  const follower = part().add('polymer', box(-30, 30, -5, 1, -8, 8, 1)).done(); follower.name = 'follower'; stack.add(follower);
  // 影子：每發兩片，靠近那側較清楚、遠側較淡；匣口（HID 發以上）是不透明的，不畫
  const HID = 11, haze = (far: boolean, w: number, h: number, x: number) => { const g = new THREE.PlaneGeometry(w, h).translate(x, 0, 11.6), v = g.attributes.uv; for (let i = 0; i < v.count; i++) v.setY(i, (v.getY(i) + (far ? 1 : 0)) / 2); return far ? g.rotateX(P) : g; };
  const veil = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: .7, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const ghosts = new THREE.InstancedMesh(mergeGeometries([haze(false, 68, 16, 28.7), haze(true, 68, 16, 28.7)]), veil(SHADE.round), FULL - HID); ghosts.name = 'ghosts'; ghosts.count = 0; ghosts.renderOrder = 2; stack.add(ghosts);
  const plug = new THREE.Mesh(mergeGeometries([haze(false, 68, 14, 0), haze(true, 68, 14, 0)]), veil(SHADE.plate)); plug.name = 'plug'; plug.position.y = -2; plug.renderOrder = 2; follower.add(plug);
  const coil = coilShade(28); stack.add(coil);
  const load = (mag: THREE.Object3D, want: number, push = 0) => {
    const n = THREE.MathUtils.clamp(Math.ceil(want), 0, FULL), ammo = mag.getObjectsByProperty('name', 'rounds') as THREE.InstancedMesh[], f = mag.getObjectByName('follower'), top = 53.6 - (n + push) * STEP, at = bend(0, top), key = n + push; if (mag.userData.shown === key) return; mag.userData.shown = key; f?.position.set(at.x, at.y, 0); if (f) { f.rotation.z = at.a; const s = f.getObjectByName('plug'); if (s) s.visible = at.y < 0; }
    const c = mag.getObjectByName('coil') as THREE.InstancedMesh | undefined; if (c) { let i = 0; const gap = (top - 4 + 103) / 14; for (const q of [1, -1]) i = coilRun(c, i, 14, 4.2, new THREE.Vector3(0, 0, q), k => { const v = bend(k % 2 ? 24 : -24, top - 4 - k * gap); return new THREE.Vector3(v.x, v.y, q * 11.6); }, v => v.y < -2); }
    for (let i = 0; i < n; i++) { const q = bend(-29, 57 - (i + push) * STEP); one.position.set(q.x, q.y, (n - i) % 2 ? -4.1 : 4.1); one.rotation.z = q.a; one.updateMatrix(); for (const m of ammo) m.setMatrixAt(i, one.matrix); } for (const m of ammo) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    const g = mag.getObjectByName('ghosts') as THREE.InstancedMesh | undefined; if (!g) return; for (let i = HID; i < n; i++) { const q = bend(-29, 57 - (i + push) * STEP); two.position.set(q.x, q.y, 0); two.rotation.set((n - i) % 2 ? P : 0, 0, q.a); two.updateMatrix(); g.setMatrixAt(i - HID, two.matrix); } g.count = Math.max(0, n - HID); g.instanceMatrix.needsUpdate = true;
  };
  G.magazine = part().add('polymer', cut(tilt(box(-34, 35, 6, 55, -11.4, 11.4, 1.6)), tilt(box(-31.6, 32.4, 0, 80, -8.6, 8.6, .6))), tilt(box(-36.6, 37.6, -117, -104, -13, 13, 2)), tilt(box(-34, 35, -108, -102, -12, 12, 1))).done(); G.magazine.add(shell, panes, stack);
  load(G.magazine, FULL); for (const m of stack.children) if (m instanceof THREE.InstancedMesh) { m.computeBoundingSphere(); m.computeBoundingBox(); } // 範圍以裝滿時為準

  // ── 托底 ──
  G.pad = part().add('rubber', plate(poly(S.p([[1253, 236, 5], [1263, 247, 7], [1266, 268, 30], [1257, 330, 200], [1230, 480, 3], [1221, 482, 1], [1256, 268, 1]])), 35, 7, 0, 6, 2, 14)).done();

  const pose = newPose(), a = assemble(INFO, G, 355, [-189, 3, 26]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k; G.charge.position.x -= pose.charge * TRAVEL * k;
    G.trigger.position.x -= pose.trigger * 4.6; // 直拉式扳機
    G.selector.position.z = G.selector.userData.home.z + INFO.selector.explode[2] * pose.explode + (pose.mode ? 3 : -3) * k;
    const d = pose.mag * 270; G.magazine.position.x += d * Math.sin(TILT + .05); G.magazine.position.y -= d * Math.cos(TILT + .05); G.magazine.visible = pose.magVisible;
    // 子彈隨彈量往上補：透明彈匣可看見剩餘數
    load(G.magazine, pose.rounds, pose.push);
  };
  pose.rounds = FULL; update();
  return { spec: AUG, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), load, options: {},
    show: { scale: 1.15, center: [-40, -64], round: [120, -150] }, view: { eye: () => -.135, hip: [.085, .062, .0], flip: .5 } };
}
