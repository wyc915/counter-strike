import * as THREE from 'three';
import { P90 } from '../data/weapons';
import { alongX, box, cut, lathe, merge, move, pin, plate, poly, rod, rot, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { coilRun, coilShade, lens, redDot, round57 } from './common';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assemble, holed, mark, newPose, Part, sym, tracer, type Gun, type PartInfo } from './kit';

/** FN P90：依正側面照描出輪廓。原點為槍管軸線與後膛的交點；槍管 264 mm、全長 505 mm。彈匣平放在槍頂，子彈橫放，到尾端的轉盤才轉 90 度朝前。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管與消焰器', note: '264 mm，大半藏在槍身裡', explode: [150, 0, 0] },
  upper: { name: '上機匣與反射式瞄具', note: '瞄具後方另有備用照門', explode: [30, 78, 0] },
  magazine: { name: '霧面彈匣', note: '50 發，子彈橫放成兩排，隱約看得出剩餘數', explode: [-70, 128, 0] },
  bolt: { name: '槍機', note: '反沖閉鎖，閉膛待擊', explode: [-60, 44, 0] },
  charge: { name: '拉柄', note: '左右各一，不隨射擊移動', explode: [40, 18, 50] },
  body: { name: '聚合物槍身', note: '拇指孔握把，空彈殼由下方掉出', explode: [0, 0, 0] },
  trigger: { name: '扳機', note: '全自動時輕扣一發、扣到底連發', explode: [16, -70, 0] },
  selector: { name: '保險轉盤', note: '扳機下方，保險／單發／連發', explode: [16, -96, 0] },
  catch: { name: '彈匣卡榫', note: '左右都能按', explode: [-20, 40, 54] },
  pad: { name: '橡膠托底', note: '', explode: [-70, 0, 0] },
};
/** 隔著霧面塑膠看到的模糊影子。ink 回傳該點離輪廓邊緣的距離（公釐，內部為正）；near、far 為貼著外殼與較遠一排的濃度，分占貼圖下、上半 */
function haze(w: number, h: number, ink: (x: number, y: number) => number, rgb: (y: number) => number[], near: number, far: number) {
  const W = 64, H = 128, d = new Uint8Array(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const up = j >= H / 2, x = ((i + .5) / W - .5) * w, y = ((j % (H / 2) + .5) / (H / 2) - .5) * h, rim = Math.min(1, (w / 2 - Math.abs(x)) / 1.2, (h / 2 - Math.abs(y)) / 1.2); d.set([...rgb(y), 255 * Math.max(0, rim) * (up ? far : near) / (1 + Math.exp(-ink(x, y) / (up ? 1 : .45)))], (j * W + i) * 4); }
  const t = new THREE.DataTexture(d, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const BRASS = [152, 114, 52], COPPER = [116, 70, 44], SHADE = {
  top: haze(11, 44, (x, y) => { const r = y < 4 ? 3.2 : y < 8.4 ? 2.9 : 2.6 * Math.sqrt(Math.max(0, 1 - Math.max(0, y - 14) / 6.4)); return Math.min(r - Math.abs(x), y + 20.2, 20.2 - y); }, y => y > 8 ? COPPER : BRASS, .88, .2),
  side: haze(11, 11, (x, y) => 3.2 - Math.hypot(x, y), () => BRASS, .8, .8),
  plate: haze(10, 44, x => 4 - Math.abs(x), () => [10, 9, 8], .95, .95),
};
const P = Math.PI, T = tracer(782, 316, 0, -.3382), { x: X, y: Y } = T, LEAN = .121;

export function buildP90(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.polymer.color.set(0x1b1c1e); mats.polymer.roughness = .62; mats.anodized.color.set(0x1d1e21);

  // ── 槍管與消焰器 ──
  const mz = X(2); let fl = cut(lathe([[X(142), 8.2], [X(106), 8.2], [X(105), 9.4], [X(100), 9.4], [X(99), 8.4], [X(94), 8.4], [X(93), 10], [X(88), 10.8], [X(17), 10.8], [mz - .6, 9], [mz, 8.4]], 52), rod(-10, mz + 9, 2.95, .1, 28), rod(X(60), mz + 9, 5.4, .1, 32));
  for (const q of [0, P / 2]) fl = cut(fl, rot(merge([pin(X(22), 0, 2.6, -14, 14, .1), pin(X(52), 0, 2.9, -14, 14, .1)]), 'x', q + P / 4));
  G.barrel = part().add('steel', fl, cut(rod(0, X(140), 7.4, .4, 32), rod(-5, X(120), 2.95, .1, 24))).add('dark', rod(2, X(64), 2.9, .1, 20)).done();

  // ── 上機匣 ── 前座、瞄具塔、後腳架與槍管上方的滑軌，中間讓彈匣穿過
  const WM = 23, chan = box(X(1100), X(238), Y(270), Y(199), -WM, WM, .3); // 彈匣通道
  const tower = cut(plate(holed(poly(T.p([[121, 200], [122, 156, 20], [129, 101, 30], [138, 67, 10], [146, 57, 8], [156, 53, 6], [188, 53, 6], [203, 62, 8], [236, 95, 20], [400, 84, 60], [470, 71, 40], [526, 59, 6], [528, 52, 2], [571, 50, 4], [602, 118, 60], [617, 153, 20], [612, 159], [508, 160], [506, 157, 4], [400, 172, 60], [282, 189, 10], [262, 200]])), new THREE.Path(poly(T.p([[498, 116, 4], [584, 116, 4], [587, 136, 4], [492, 139, 4], [491, 121, 4]])).getPoints(5))), 34, 4, 0, 5, 2.2, 10), box(X(170), X(120), Y(140), Y(118), -30, -14.4, 1), box(X(170), X(120), Y(140), Y(118), 14.4, 30, 1));
  const nose = plate(poly(T.p([[120, 351, 2], [118.5, 290, 4], [117.6, 203, 10], [121, 152, 10], [150, 130, 20], [214, 140, 16], [226, 178, 8], [233, 192, 4], [233, 283, 3], [250, 291, 3], [250, 351]])), 51, 7, 0, 6, 3.4, 10);
  const legs = cut(cut(plate(poly(T.p([[508, 156, 5], [560, 143, 20], [614, 139, 8], [628, 168, 40], [643, 202, 20], [651, 286, 12], [640, 307, 8], [548, 309.4, 2], [548, 246, 10], [530, 212, 30]])), 56, 9, 0, 7, 3, 12), chan), box(X(670), X(490), Y(203), Y(160), -WM, WM, .5));
  const deck = cut(plate(poly(T.p([[222, 276, 2], [549, 273, 2], [549, 351], [222, 351]])), 46, 5, 0, 4, 2), rod(X(560), X(200), 8, .1, 32));
  const rails = [1, -1].map(s => box(X(549), X(292), Y(347), Y(311), s > 0 ? 22 : -24, s > 0 ? 24 : -22, .7));
  // 瞄具鏡筒：由後往前看得穿
  let hood = cut(alongX(sym([[14.2, Y(98), 1], [14.2, Y(34), 8], [11, Y(9), 5]]), X(526), X(204), .5, 2, 10), alongX(sym([[12.4, Y(57), 4], [12.4, Y(32), 7], [9.4, Y(13.6), 4]]), X(560), X(180), 0, 1, 10));
  hood = cut(hood, plate(poly(T.p([[190, 90], [204, 62], [247, 40, 6], [252, 9, 2], [437, 7.4, 2], [447, 16, 6], [487, 50, 10], [530, 62], [560, 60], [560, -20], [190, -20]])), 60, 0));
  const tunnel = alongX(sym([[12.4, Y(57), 4], [12.4, Y(32), 7], [9.4, Y(13.6), 4]]), X(590), X(100), 0, 1, 10), top = cut(cut(tower, tunnel), chan);
  const pocket = [1, -1].map(s => box(X(210), X(126), Y(270), Y(211), s > 0 ? 22.6 : -40, s > 0 ? 40 : -22.6, 2));
  let base = cut(nose, ...pocket); base = cut(base, rod(X(260), X(90), 8.3, .1, 36)); base = cut(base, box(X(300), X(238), Y(272), Y(196), -WM, WM, .3));
  const hub = [1, -1].map(s => pin(X(189), Y(115), 12, s > 0 ? 15 : -20, s > 0 ? 20 : -15, 1.2, 40)), hubs = [1, -1].map(s => pin(X(189), Y(115), 2.6, s > 0 ? 19 : -20.8, s > 0 ? 20.8 : -19, .5, 20));
  const railSide = [0, 1, 2, 3, 4].map(i => box(X(300 + i * 30), X(284 + i * 30), Y(142), Y(106), 15.5, 19.4, .8)); // 右側附件軌
  G.upper = part().add('anodized', top, base, legs, deck, ...hub, ...railSide, box(X(436), X(268), Y(136), Y(112), 15, 17.6, .6)).add('polymer', hood, ...rails).add('steel', ...hubs).done();
  // 備用照門：後端橫樑上的缺口與前端小柱
  G.upper.add(part().add('steel', ...[1, -1].map(s => box(X(568), X(556), Y(54), Y(38), s > 0 ? 3 : -8, s > 0 ? 8 : -3, .5))).done());
  const eye = poly([[-12, -7.6, 3], [-12, 6, 5], [-9, 9, 3], [9, 9, 3], [12, 6, 5], [12, -7.6, 3]]);
  G.upper.add(lens(X(260), 96.5, 0, 0x7a5a4a, .16, eye), lens(X(440), 96, 0, 0x30404a, .06, poly([[-12, -7, 3], [-12, 4, 5], [-9, 7, 3], [9, 7, 3], [12, 4, 5], [12, -7, 3]])), redDot(X(290), 96.5, 0, .0125, [1, .10, .04], eye));
  G.upper.add(mark(['P90 cal 5.7x28'], 60, 7, X(338), Y(125), -17.15, true, 54, '#7d8186'));

  // ── 聚合物槍身 ── 前段與握把、後段槍托；兩個大孔是前握孔（含扳機）與拇指孔
  const front = T.p([[120, 351.6, 2], [117.5, 372, 3], [121, 421, 20], [134, 503, 4], [167, 504.6, 8], [180, 493, 8], [181, 456, 12], [192, 438, 12], [214, 435, 8], [250, 437, 14], [268, 456, 14], [271, 490, 30], [277, 520, 40], [297, 557, 40], [333, 592, 40], [378, 613, 30], [430, 618, 40], [505, 616.5, 6], [511, 606, 6], [510, 590, 12], [495.6, 540, 20], [498, 518, 12], [520, 507.6, 10], [567, 508, 20], [592, 527, 30], [632, 563, 60], [673, 587, 50], [723, 605, 50], [780, 613, 50], [900, 613, 4], [915, 597, 3], [1089, 541, 20], [1130, 541, 1], [1130, 204, 1], [1037, 203, 6], [1035, 306, 5], [966, 306, 10], [955, 299, 10], [941, 275, 10], [654, 272, 5], [651, 298, 10], [640, 309, 6], [549.4, 311, 1], [549.4, 351.6, 1]]);
  const eyelet = poly(T.p([[359.5, 443, 30], [368, 412, 30], [392, 388, 30], [434, 376.5, 40], [536, 375, 14], [555.5, 393, 14], [554, 444, 20], [536, 466, 8], [444, 489, 30], [408, 497, 30], [374, 483, 30]])), hole2 = poly(T.p([[728, 373, 20], [800, 370, 60], [852, 372, 20], [876, 386, 20], [893, 410, 20], [899, 432, 20], [893, 464, 20], [878, 487, 20], [853, 503, 20], [826, 508, 20], [795, 499, 20], [727, 469, 20], [702, 448, 16], [692, 422, 16], [698, 394, 14], [710, 381, 12]]));
  const flip = (q: THREE.Shape, n: number) => q.getPoints(n).map(v => v.setX(-v.x)); // 左右鏡射後擠出再轉回來：照原方向切三角形時，前握孔的上緣會被削成斜邊
  let fr = plate(holed(new THREE.Shape(flip(poly(front), 12)), new THREE.Path(flip(eyelet, 12)), new THREE.Path(flip(hole2, 8))), 49, 10, 0, 8, 2.1, 12).rotateY(P) as Geo;
  fr = cut(fr, box(X(1150), X(690), -17, 12.4, -17, 17, 1)); fr = cut(fr, box(X(1040), X(925), Y(620), 0, -9.4, 9.4, 1.4)); // 槍機腔、下方拋殼口
  fr = cut(fr, rod(X(800), X(100), 8, .1, 32)); fr = cut(fr, box(X(585), X(464), Y(473), Y(360), -5.4, 5.4, .4)); fr = cut(fr, box(X(1042), X(940), Y(308), Y(196), -WM, WM, .4)); // 槍管、扳機的窄槽、彈匣尾端
  fr = cut(fr, rot(rod(-4.8, 4.8, 15.2, .2, 48), 'z', P / 2).translate(X(497), Y(474.6), 0) as Geo, box(X(497) + 8, X(497) + 22, Y(474.6) - 4, Y(474.6) + 4, -14, 14, .5)); // 保險轉盤的凹槽
  const butt = plate(poly(T.p([[1108, 203, 3], [1200, 201.4, 60], [1418, 199.4, 30], [1476, 197.6, 6], [1483, 260, 60], [1482, 350, 60], [1476, 470, 60], [1478, 546, 4], [1440, 548, 4], [1120, 549.6, 3], [1110, 541, 3], [1104, 520, 10], [1108, 375, 10]])), 55, 9, 0, 7, 4, 12);
  let rear = cut(butt, box(X(1125), X(1000), Y(270), Y(222), -40, -25, .6), box(X(1125), X(1000), Y(270), Y(222), 25, 40, .6)); rear = cut(rear, box(X(1437), X(1357), Y(533.4), Y(526), -40, 40, 1)); rear = cut(rear, box(X(1330), X(1090), -17, 12.4, -17, 17, 1));
  const lip = [1, -1].map(s => box(X(1104), X(560), Y(359), Y(354), s > 0 ? 23.6 : -25, s > 0 ? 25 : -23.6, .7)); // 槍身中線的折邊
  const bolts = ([[137, 403, 24], [284, 400, 24], [634, 400, 24], [1268, 265, 27], [1447, 281, 27], [1127, 492, 27], [1345, 514, 27], [698, 541, 24], [876, 554, 24], [410, 560, 24]] as const).flatMap(([a, b, w]) => [1, -1].map(s => cut(pin(X(a), Y(b), 3.6, s > 0 ? w - 3 : -w - .9, s > 0 ? w + .9 : -w + 3, .5, 24), pin(X(a), Y(b), 1.7, s > 0 ? w - .4 : -w - 2, s > 0 ? w + 2 : -w + .4, .05, 6))));
  G.body = part().add('polymer', fr, rear, ...lip).add('steel', ...bolts).add('dark', box(X(1036), X(929), Y(470), Y(440), -9, 9, .5), box(X(955), X(300), Y(300), Y(264.4) - .9, -13, 13, .4)).done();
  G.body.add(mark(['Fabrique Nationale Herstal BELGIUM'], 88, 4.4, X(806), Y(309), -23.4, true, 27, '#74787d'), mark(['FN HERSTAL  P90'], 60, 5, X(806), Y(309), 23.4, false, 46, '#74787d'));

  // ── 拉柄 ──
  const knob = (s: number) => merge([cut(plate(poly(T.p([[206, 318, 6], [214, 306, 6], [284, 308, 6], [292, 322, 6], [292, 342, 6], [282, 350, 5], [240, 362, 12], [214, 350, 8]])), 7, 2, s * 27.6, 4, 1.8), pin(X(238), Y(333), 7, s > 0 ? 28.6 : -40, s > 0 ? 40 : -28.6, .1, 28)), box(X(290), X(262), Y(341), Y(317), s > 0 ? 23.4 : -26, s > 0 ? 26 : -23.4, .6)]);
  G.charge = part().add('polymer', knob(1), knob(-1)).done();

  // ── 槍機 ──
  G.bolt = part().add('bolt', box(X(995), X(792), -9, 9.6, -13, 13, 2), rod(X(794), X(784), 6, .6, 28)).done();

  // ── 扳機與保險轉盤 ──
  G.trigger = part().add('polymer', plate(poly(T.p([[467, 364, .4], [467, 383, 3], [475, 394, 14], [482, 410, 20], [483.6, 428, 20], [481.6, 446, 14], [480, 462.9, .6], [535.5, 462.9, .4], [535.5, 470, .4], [566, 470, 2], [566, 364, 2]])), 9.6, 2.2, 0, 5, 1.6)).done();
  const teeth: Geo[] = []; for (let i = 0; i < 18; i++) teeth.push(rot(box(12.4, 13.7, -3.2, 3.2, -.9, .9, .3), 'y', -P * .32 + i / 18 * P * 2));
  G.selector = part().add('polymer', rot(rod(-3.9, 3.9, 12.8, .3, 48), 'z', P / 2), ...teeth, box(11, 19, -3, 3, -3, 3, 1)).add('chrome', box(13.6, 16.6, 2.6, 3.3, -.7, .7, .2)).done(); G.selector.position.set(X(497), Y(474.6), 0);

  // ── 彈匣卡榫 ──
  G.catch = part().add('polymer', ...[1, -1].map(s => plate(poly(T.p([[1036, 224, 3], [1085, 224, 3], [1085, 267, 3], [1036, 267, 3]])), 4.4, 1.2, s * 25.6, 3)), ...[1, -1].flatMap(s => [0, 1, 2, 3].map(i => box(X(1078 - i * 7), X(1075 - i * 7), Y(262), Y(229), s > 0 ? 27.4 : -28.6, s > 0 ? 28.6 : -27.4, .3)))).done();

  // ── 霧面彈匣 ── 外殼、四條邊框與尾端轉盤；子彈與托彈板另外畫，隨彈量往後推
  const x0 = X(985), x1 = X(247), y0 = Y(264.4), y1 = Y(205), HW = 22, D = 8.7, first = X(972), FULL = P90.magSize, ROW = 3.35, TURN = 26;
  // 霧面：外殼本身不透明；子彈、托彈板與彈簧都是貼在頂面與兩側、邊緣模糊的影子，看得出彈簧把子彈往後推
  const smoke = new THREE.MeshStandardMaterial({ color: 0x33291f, roughness: .62, metalness: 0 });
  const skin = new THREE.Mesh(merge([box(x0, X(262), y1 - 1.6, y1 - .2, -HW + .4, HW - .4, .4), box(x0, X(262), y0 + .2, y0 + 1.6, -HW + .4, HW - .4, .4), ...[1, -1].map(s => box(x0, X(262), y0 + 1.6, y1 - 1.6, s > 0 ? HW - 1.8 : -HW + .4, s > 0 ? HW - .4 : -HW + 1.8, .4))]), smoke); skin.castShadow = skin.receiveShadow = true;
  const edge = [1, -1].flatMap(s => [[y0, y0 + 2.6], [y1 - 2.6, y1]].map(([a, b]) => box(x0, X(262), a, b, s > 0 ? HW - 2.2 : -HW, s > 0 ? HW : -HW + 2.2, .5))), ribs = [0, 1, 2, 3, 4, 5].flatMap(i => [1, -1].map(s => box(X(335 + i * 110), X(332 + i * 110), y0 + 1, y1 - 1, s > 0 ? HW - 1 : -HW - .1, s > 0 ? HW + .1 : -HW + 1, .3)));
  const cap = box(X(266), x1, y0, y1, -HW, HW, 1.4), tail = merge([box(X(1033), x0 + 1, y0, y1, -HW, HW, 1.6), rot(rod(Y(296), y0 + 2, 13, .8, 48), 'z', P / 2).translate(X(995), 0, 0) as Geo, box(X(1031), X(960), Y(296), y0 + 2, -15, 15, 3)]);
  mats.magazine.color.set(0x2c241d); mats.magazine.roughness = .5; mats.magazine.metalness = 0;
  G.magazine = part().add('magazine', cap, cut(tail, box(X(1012), X(978), Y(320), Y(284), -4.6, 21, .4)), ...edge, ...ribs).done();
  const stack = new THREE.Group(), SX = X(700), SY = (y0 + y1) / 2, one = new THREE.Object3D(); one.rotation.y = P / 2; stack.position.set(SX, SY, 0);
  for (const c of round57(mats).children as THREE.Mesh[]) { const m = new THREE.InstancedMesh(c.geometry, c.material, FULL); m.name = 'rounds'; m.count = 0; m.castShadow = m.receiveShadow = true; stack.add(m); }
  const follower = part().add('polymer', box(0, 9, y0 + 2 - SY, y1 - 2 - SY, -HW + 2.6, HW - 2.6, 1.4)).done(); follower.name = 'follower'; stack.add(follower);
  const coil = coilShade(4 * TURN); stack.add(coil);
  // 影子：頂面每發一片（上排清楚、下排淡而模糊），兩側每發一個圓點
  const film = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: .65, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const pick = (g: THREE.BufferGeometry, far: boolean) => { const v = g.attributes.uv; for (let i = 0; i < v.count; i++) v.setY(i, (v.getY(i) + (far ? 1 : 0)) / 2); return g; }, TOP = y1 - SY - .12, WALL = HW - .32;
  const rows = [false, true].map(far => new THREE.InstancedMesh(pick(new THREE.PlaneGeometry(11, 43.2), far).rotateX(-P / 2).rotateY(P).translate(0, TOP, 0), film(SHADE.top), FULL / 2)), dots = new THREE.InstancedMesh(mergeGeometries([1, -1].map(q => pick(new THREE.PlaneGeometry(9.6, 9.6), false).rotateY(q > 0 ? 0 : P).translate(0, 0, q * WALL))), film(SHADE.side), FULL);
  rows.forEach((m, i) => { m.name = i ? 'far' : 'near'; }); dots.name = 'dots'; for (const m of [...rows, dots]) { m.renderOrder = 2; stack.add(m); }
  const plug = new THREE.Mesh(mergeGeometries([pick(new THREE.PlaneGeometry(10, 43.2), false).rotateX(-P / 2).translate(4.5, TOP, 0), ...[1, -1].map(q => pick(new THREE.PlaneGeometry(10, y1 - y0 - 3), false).rotateY(q > 0 ? 0 : P).translate(4.5, 0, q * WALL))]), film(SHADE.plate)); plug.renderOrder = 2; follower.add(plug);
  G.magazine.add(stack, skin);
  const load = (mag: THREE.Object3D, want: number, push = 0) => {
    const n = THREE.MathUtils.clamp(Math.ceil(want), 0, FULL), ammo = mag.getObjectsByProperty('name', 'rounds') as THREE.InstancedMesh[], f = mag.getObjectByName('follower'), at = first - SX + (n + push) * D / 2 + 1.6, end = X(266) - SX - 1, key = n + push; if (mag.userData.shown === key) return; mag.userData.shown = key;
    if (f) f.position.x = at; const c = mag.getObjectByName('coil') as THREE.InstancedMesh | undefined, gap = Math.max(1, end - at - 9) / TURN;
    if (c) { let i = 0; const wave = (k: number, r: number) => (k % 2 ? r : -r); for (const z of [11, -11]) i = coilRun(c, i, TURN, 3, new THREE.Vector3(0, 1, 0), k => new THREE.Vector3(at + 9 + k * gap, TOP, z + wave(k, 6.4))); for (const q of [1, -1]) i = coilRun(c, i, TURN, 3, new THREE.Vector3(0, 0, q), k => new THREE.Vector3(at + 9 + k * gap, wave(k, 5.8), q * WALL)); }
    for (let i = 0; i < n; i++) { one.position.set(first - SX + (i + push) * D / 2 + .4, (n - i) % 2 ? -ROW : ROW, 20.2); one.updateMatrix(); for (const m of ammo) m.setMatrixAt(i, one.matrix); } for (const m of ammo) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    const [near, far, dots] = ['near', 'far', 'dots'].map(k => mag.getObjectByName(k) as THREE.InstancedMesh); one.rotation.set(0, 0, 0); let a = 0, b = 0;
    for (let i = 0; i < n; i++) { const low = (n - i) % 2; one.position.set(first - SX + (i + push) * D / 2 + .4, low ? -ROW : ROW, 0); one.updateMatrix(); dots.setMatrixAt(i, one.matrix); one.position.y = 0; one.updateMatrix(); if (low) far.setMatrixAt(b++, one.matrix); else near.setMatrixAt(a++, one.matrix); }
    one.rotation.y = P / 2; near.count = a; far.count = b; dots.count = n; for (const m of [near, far, dots]) m.instanceMatrix.needsUpdate = true;
  };
  load(G.magazine, FULL); for (const m of stack.children) if (m instanceof THREE.InstancedMesh) { m.computeBoundingSphere(); m.computeBoundingBox(); }

  // ── 托底 ──
  G.pad = part().add('rubber', plate(poly(T.p([[1478, 198, 1], [1489, 201, 4], [1498, 217, 8], [1499, 259, 20], [1492, 365, 60], [1492, 424, 60], [1496.6, 528, 8], [1492, 540, 4], [1486, 546, 3], [1479, 546, 1], [1477, 470, 60], [1483, 350, 60], [1484, 260, 60]])), 53, 7, 0, 6, 1.6, 12)).done();

  const pose = newPose(), a = assemble(INFO, G, mz + 1, [X(985), Y(585), 0]), px = X(260), py = y0;
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, m = pose.mag * k;
    G.bolt.position.x -= pose.bolt * 46 * k; G.charge.position.x -= pose.charge * 62 * k; G.trigger.position.x -= pose.trigger * 4.4;
    G.selector.rotation.y = (pose.mode - 1) * .5; G.catch.position.x += Math.min(1, m * 14) * (m < .2 ? 1 : 0) * 2.4;
    // 彈匣：先抬起尾端離開轉盤，再沿斜線往後抽出
    const tilt = Math.min(1, m / .16), out = Math.max(0, (m - .16) / .84), r = -LEAN * tilt; G.magazine.rotation.z = r; const c = Math.cos(r), s = Math.sin(r);
    G.magazine.position.x += px - px * c + py * s - out * 330 * c; G.magazine.position.y += py - px * s - py * c - out * 330 * s; G.magazine.visible = pose.magVisible; load(G.magazine, pose.rounds, pose.push);
  };
  pose.rounds = FULL; update();
  return { spec: P90, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round57(mats, live), load, options: {},
    show: { scale: 1.42, center: [12, -4], round: [150, -96] }, view: { eye: () => -.215, hip: [.095, .015, .0], flip: .3 } };
}
