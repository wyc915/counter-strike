import * as THREE from 'three';
import { SCARL } from '../data/weapons';
import { alongX, box, cut, lathe, loft, merge, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { clamp, flipSight, holo, round762n, screws, showSight, tubeDot } from './common';
import { assemble, holed, mark, newPose, Part, pebbles, sym, tracer, type Gun, type PartInfo } from './kit';

/** FN SCAR 17S：依 FN 官方左右側面照描出輪廓。原點為槍管軸線；槍管 413 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管與制退器', note: '413 mm，兩室制退器', explode: [230, 0, 0] },
  gas: { name: '導氣座', note: '短行程活塞，可調節', explode: [150, 60, 60] },
  frontSight: { name: '摺疊式準星', note: '裝瞄具時摺下', explode: [90, 110, 0] },
  upper: { name: '上機匣', note: '整支鋁擠型，全長導軌', explode: [0, 50, 0] },
  handguard: { name: 'M-LOK 護木', note: '側面、斜面與底面皆可裝配件', explode: [60, -40, 0] },
  bolt: { name: '槍機組', note: '七凸筍迴轉閉鎖', explode: [-190, 90, 0] },
  charge: { name: '拉柄', note: '左右皆可操作', explode: [0, 50, -80] },
  holo: { name: '全像式瞄具', note: '65 MOA 圓環加中心點', explode: [0, 150, 0] },
  dot: { name: '紅點瞄準鏡', note: '2 MOA 紅點，不受視差影響', explode: [0, 150, 0] },
  rearSight: { name: '摺疊式覘孔照門', note: '裝瞄具時摺下', explode: [-20, 130, 0] },
  lower: { name: '下機匣', note: '聚合物，含彈匣井', explode: [0, -45, 0] },
  trigger: { name: '扳機', note: '單發與全自動', explode: [0, -100, 0] },
  selector: { name: '快慢機', note: '保險、單發、全自動', explode: [0, -45, -50] },
  magazine: { name: '20 發彈匣', note: '7.62×51 mm，直型鋼製', explode: [0, -160, 0] },
  grip: { name: '握把', note: '兩側防滑紋', explode: [-30, -110, 0] },
  foregrip: { name: '垂直前握把', note: '裝在 M-LOK 底面', explode: [50, -120, 0] },
  hinge: { name: '槍托鉸鏈與貼腮板', note: '可向右摺疊', explode: [-90, 0, 0] },
  stock: { name: '伸縮槍托', note: '六段長度', explode: [-190, 0, 0] },
};
const P = Math.PI, TRAVEL = 96, T = tracer(597, 333, -135, .64), RY = 49;

export function buildSCARL(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.sand.color.set(0x675339); mats.tan.color.set(0x735a3b); mats.bakelite.color.set(0x755d3e); mats.bakelite.roughness = .62; mats.olive.color.set(0x62503a); mats.olive.roughness = .85; mats.magazine.color.set(0x6d5230); mats.magazine.metalness = .35;

  // ── 槍管 ── 兩室制退器，左右貫穿的方孔
  const ports = [[1524, 21], [1550, 14]].map(([u, w]) => plate(poly([[T.x(u) - w * .32, -7.6, 2], [T.x(u) - w * .32, 7.6, 2], [T.x(u) + w * .32, 7.6, 2], [T.x(u) + w * .32, -7.6, 2]]), 40, .1, 0, 1));
  G.barrel = part().add('steel', lathe([[-2, 13], [60, 13], [62, 10.4], [220, 10.2], [222, 8.8], [398, 8.8], [402, 10.2], [410, 10.2], [411, 9.4]], 48),
    cut(cut(lathe([[410, 10], [412, 11], [427, 11], [428, 10.3], [429.4, 10.3], [430, 11], [431, 10.3], [432.4, 10.3], [433, 11], [434, 10.3], [435.4, 10.3], [436, 11], [483, 11], [485, 9.8]], 52), rod(446, 476, 8.4, .1, 28), rod(470, 500, 5, .1, 28)), ...ports, pin(445, 6.4, 1.3, -20, 20, .1, 12))).add('dark', rod(438, 447, 5, .1, 20)).done();

  // ── 導氣座 ── 由側面窗口可見
  G.gas = part().add('steel', cut(plate(poly([[232, -12, 4], [232, 30, 4], [262, 30, 4], [262, -12, 4]]), 24, 3, 0, 3), rod(200, 280, 10.4, .1, 30)), rod(40, 236, 6.6, .6, 24).translate(0, 21, 0), rod(258, 276, 7.6, 1, 28).translate(0, 21, 0), pin(247, 23, 3, -14.5, 14.5)).done();
  const fs = flipSight(mats, 308, RY, RY + 36, true), rs = flipSight(mats, -209, RY, RY + 36, false); G.frontSight = fs.g; G.rearSight = rs.g; G.holo = holo(mats, -128, RY);
  G.dot = tubeDot(mats, RY + 36, [clamp(-122, -78, RY, 12), box(-118, -82, RY + 8, RY + 19.4, -11, 11, 2)], [pin(-100, RY - 5, 7.4, 11, 21, 1, 28)]);

  // ── 上機匣 ── 頂部導軌、兩道側稜、拉柄槽、拋殼口
  const x0 = T.x(440), x1 = T.x(1326);
  let up = alongX(sym([[19.6, -14, 1], [21.4, -9, 3], [22.6, 4, 5], [22.6, 15, 6], [18.4, 23, 3], [17.6, 33, 3], [12, 38, 1.5], [10.6, 40, .6], [10.6, 44, .4]]), x0, x1, .8, 3, 10);
  up = cut(up, alongX(sym([[17, -40], [18.6, -10, 2], [20, 4, 5], [20, 14, 6], [15.8, 22, 3], [15, 31, 3], [9, 35, 1.5]]), x0 + 5, x1 + 20, .1, 1, 8));
  up = cut(up, plate(poly(T.p([[1290, 230], [1306, 250], [1326, 302], [1345, 302], [1345, 230]])), 90, 0), plate(poly(T.p([[650, 321, 2], [650, 344, 2], [805, 344, 2], [805, 321, 2]])), 20, 0, 24)); // 前端斜切、拋殼口
  up = cut(up, ...[1, -1].flatMap(q => [plate(slot(T.x(775), T.y(289), 154, 6.6), 16, .1, q * 20, 1), pin(T.x(660), T.y(289), 5.6, q > 0 ? 12 : -28, q > 0 ? 28 : -12, .1), plate(poly(T.p([[1174, 277, 2], [1174, 311, 3], [1214, 311, 3], [1212, 277, 2]])), 16, .1, q * 20, 1)])); // 導氣座窗口
  up = cut(up, box(T.x(912), x1 + 30, -60, 7.4, -40, 40, .1)); // 護木範圍內挖空，槽孔才看得到槍管
  const boss = (l: [number, number, number?][], z: number) => [1, -1].map(q => plate(poly(T.p(l)), 7, 2.6, q * z, 5, 2.6, 10));
  G.upper = part().add('sand', up, move(rail(x0, T.x(1306)), 0, RY, 0), box(x0, T.x(1300), 38, 42, -9, 9, .5))
    .add('anodized', ...boss([[807, 333, 7], [815, 322, 6], [866, 322, 8], [892, 335, 3], [866, 345, 8], [815, 345, 6]], 24), ...boss([[1247, 285, 7], [1255, 273, 6], [1290, 273, 8], [1313, 285, 3], [1290, 296, 8], [1255, 296, 6]], 20.6),
      plate(poly(T.p([[435, 266, 2], [435, 404, 2], [444, 404, 2], [444, 266, 2]])), 40, 1, 0, 2), plate(poly(T.p([[412, 262, 2], [418, 256, 2], [442, 256, 1], [442, 266, 1], [412, 268, 1]])), 22, 1, 0, 2),
      plate(poly(T.p([[602, 331, 4], [608, 325, 4], [628, 319, 5], [652, 319, 2], [652, 346, 2], [630, 347, 3], [622, 341, 4], [608, 339, 4]])), 9, 2.4, 25, 4, 2, 8))
    .add('dark', box(-100, 54, 26.4, 32, -5.4, 5.4, .3))
    .add('steel', ...screws([[T.x(818), 0, 3.4], [T.x(838), 0, 3], [T.x(858), 0, 3.4]], 27.4), ...screws([[T.x(1258), T.y(285), 3.4], [T.x(1281), T.y(285), 3.4]], 24), ...screws([[T.x(451), 0, 3.6], [T.x(469), 0, 3.6]], 22.8), ...screws([[T.x(1100), T.y(283), 3.6], [T.x(1118), T.y(283), 3.6]], 18.6),
      ...[1, -1].map(q => cut(pin(T.x(451), T.y(285), 7.2, q > 0 ? 16 : -24, q > 0 ? 24 : -16, 1.4, 32), pin(T.x(451), T.y(285), 5, q > 0 ? 18 : -30, q > 0 ? 30 : -18, .1, 24)))).done();
  G.upper.add(mark(['FN COLUMBIA, SC USA', 'SCAR 17S   CAL 7.62x51'], 56, 11, -152, 16, -22.9, true, 40, '#2b241a'));

  // ── M-LOK 護木 ── 中空，槽孔可直接看到槍管
  const hx = T.x(843), sec = (d: number, top: number) => sym([[12.4 - d * .5, -26.6 + d, 1], [24 - d, -14.4 + d * .4, 1.5], [25 - d, -9, 1.5], [25 - d, top, 1.4]]);
  let hg = cut(alongX(sec(0, 7.8), hx, x1, .8, 2, 6), alongX(sec(2.6, 30), hx - 10, x1 + 10, .1, 1, 4));
  hg = cut(hg, plate(poly(T.p([[820, 300], [913, 300], [913, 321, 4], [886, 346, 5], [872, 350, 5], [820, 350]])), 90, 0), plate(poly(T.p([[1326, 345], [1340, 345], [1340, 390], [1314, 390]])), 90, 0));
  const us = [965, 1030, 1095, 1159, 1224, 1288].map(T.x);
  hg = cut(hg, ...us.map(x => plate(slot(x, -3.8, 33, 7.6), 80, .1, 0, 1))); hg = cut(hg, ...us.flatMap(x => [1, -1].map(q => rot(plate(slot(x, 0, 33, 6.4), 9, .1, q * 27.2, 1), 'x', q * .79)))); hg = cut(hg, ...us.map(x => rot(plate(slot(x, 0, 33, 7), 9, .1, 26.6, 1), 'x', P / 2)));
  G.handguard = part().add('sand', hg).done();

  // ── 槍機 ── 前端上方的連桿帶動拉柄
  const carrier = cut(alongX(sym([[13.6, -11, 3], [15.4, 0, 5], [15, 9, 5], [9, 17, 4]]), -128, -14, 1.4, 3, 10), rod(-30, 0, 10, .1, 30));
  G.bolt = part().add('bolt', carrier, rod(-60, -3, 8.6, .8, 28), box(-120, 52, 18.6, 25.6, -5, 5, 1.2), ...[0, 1, 2, 3, 4, 5, 6].map(i => rot(box(-9, -3, 7, 10, -2, 2, .4), 'x', i * P / 4))).add('dark', box(-86, -20, -3.4, 5.4, 14.6, 15.8, .4)).done();
  const kx = 54, ky = T.y(290), knob = (a: number, b: number) => rot(lathe([[a, 4.4], [b - 9, 4.4], [b - 7, 6.2], [b - 1.4, 6.8], [b, 5.6]], 28), 'y', -P / 2);
  G.charge = part().add('steel', move(cut(knob(6, 36), pin(0, 0, 3.6, 29, 40, .1, 20)), kx, ky, 0), move(rot(knob(6, 42), 'y', P), kx, ky, 0)).done();

  // ── 下機匣 ──
  const well = plate(poly([[-95.4, -160], [-95.4, -10], [-9.4, -10], [-9.4, -160]]), 25.4, .1, 0, 1);
  let lo = plate(poly(T.p([[444, 355, 1], [444, 403, 3], [468, 401, 8], [505, 425, 4], [560, 425, 1], [656, 425, 1], [658, 474, 2], [803, 450, 2], [804, 438, 3], [797, 428, 5], [797, 396, 9], [812, 383, 6], [830, 377, 5], [832, 355, 1]])), 38, 3, 0, 4);
  lo = cut(lo, well); lo = cut(lo, box(-225, -99, -52, -10, -14, 14, 1)); lo = cut(lo, box(-150, -126, -70, -48, -4.4, 4.4, .3));
  const lip = cut(plate(poly(T.p([[658, 463, 2], [658, 476, 2], [804, 451, 2], [804, 437, 3]])), 40.6, 2, 0, 3), well);
  const guard = plate(holed(poly(T.p([[558, 420, 1], [558, 476, 2], [660, 476, 2], [662, 420, 1]])), poly(T.p([[574, 424, 5], [571, 455, 9], [580, 470, 6], [646, 470, 6], [656, 458, 7], [655, 432, 7], [646, 424, 5]]), true)), 15, 1.6, 0, 3, 1.2);
  const fence = plate(holed(poly(T.p([[624, 377, 7], [680, 377, 9], [682, 417, 7], [656, 420, 3], [624, 404, 5]])), poly(T.p([[634, 388, 4], [662, 384, 5], [672, 390, 5], [672, 408, 5], [656, 411, 3], [630, 400, 3]]), true)), 3, 1, 19.6, 3, .9);
  G.lower = part().add('tan', lo, lip, guard, fence).add('steel', ...screws([[T.x(818), T.y(369), 4.6], [T.x(535), T.y(366), 2.8], [T.x(589), T.y(410), 2]], 19), pin(T.x(632), T.y(390), 3.6, 18, 20.6, .6))
    .add('polymer', plate(poly(T.p([[631, 408, 4], [648, 388, 5], [664, 390, 5], [664, 402, 5], [640, 415, 5]])), 5, 1.2, 20.6, 3), plate(poly(T.p([[595, 377, 1], [617, 377, 3], [650, 369, 3], [662, 367, 1], [662, 374, 1], [640, 377, 4], [620, 384, 3], [595, 384, 1]])), 4, 1, 20.4, 3, .8),
      plate(poly(T.p([[646, 347, 3], [646, 384, 3], [656, 384, 3], [656, 347, 3]])), 5, 1.2, -20.6, 3), plate(poly(T.p([[632, 393, 2], [658, 385, 4], [668, 395, 4], [706, 395, 2], [706, 402, 2], [666, 408, 5], [634, 403, 2]])), 4.4, 1, -20.4, 3)).done();
  G.lower.add(mark(['S'], 7, 7, T.x(583), T.y(388), 19.2, false, 420, '#2b241a'), mark(['1'], 7, 7, T.x(577), T.y(371), 19.2, false, 420, '#2b241a'));
  G.trigger = part().add('steel', plate(poly(T.p([[584, 418], [585, 440, 8], [589, 458, 10], [599, 470, 1], [602, 468, 1], [596, 450, 12], [600, 435, 12], [617, 422, 4], [617, 418]])), 7.4, 1.4, 0, 4, 1)).done(T.x(596), T.y(420), 0);
  const sx = T.x(556), sy = T.y(387);
  G.selector = part().add('polymer', pin(sx, sy, 6.4, -23, 23, 1.2, 28), ...[1, -1].map(q => plate(poly(T.p([[529, 377, 2], [548, 377, 4], [566, 379, 6], [571, 388, 3], [563, 397, 6], [549, 396, 6], [541, 385, 5], [530, 384, 2]])), 4, 1.2, q * 21, 3))).add('steel', ...[1, -1].map(q => box(sx - 4, sx + 4, sy - .9, sy + .9, q > 0 ? 22.6 : -23.6, q > 0 ? 23.6 : -22.6, .3))).done(sx, sy, 0);

  // ── 握把與前握把 ── 淺色聚合物，側面為深色防滑面
  const panel = (l: [number, number, number?][], z: number) => [1, -1].map(q => plate(poly(T.p(l)), 2.6, 1, q * z, 3, 1, 10));
  const grit = (l: [number, number, number?][], z: number) => { const g = panel(l, z); return [...g, ...pebbles(merge(g), T.p(l), 1.5, .8, .45)]; };
  G.grip = part().add('bakelite', loft(T.s([[558, 424, 497, 424, 13, 3], [558, 446, 487, 440, 14, 3], [557, 472, 482, 462, 14.6, 3], [541, 492, 472, 484, 15, 3], [534, 520, 458, 514, 15.4, 3], [527, 552, 446, 543, 16, 3], [523, 578, 438, 567, 16.4, 3.2]]), 1.6, 6, 48), plate(poly(T.p([[470, 401, 3], [482, 397, 7], [498, 408, 14], [510, 428, 4], [508, 448, 3], [488, 444, 6], [488, 424, 14]])), 24, 5, 0, 4, 4, 10))
    .add('olive', ...grit([[492, 470, 6], [512, 474, 8], [517, 492, 20], [508, 569, 4], [456, 561, 4], [462, 538, 20]], 15.6)).done();
  G.foregrip = part().add('bakelite', loft(T.s([[1201, 371, 1109, 371, 12.6, 3], [1200, 381, 1110, 381, 12.8, 3], [1189, 397, 1118, 397, 13.4, 3], [1187, 425, 1117, 425, 14.6, 3], [1184, 460, 1114, 460, 15.4, 3], [1182, 490, 1111, 490, 15.8, 3], [1180, 497, 1113, 497, 14.6, 3]]), 1.4, 6, 48))
    .add('olive', ...grit([[1131, 423, 5], [1171, 423, 5], [1175, 450, 20], [1173, 489, 4], [1127, 489, 4], [1129, 450, 20]], 15)).done();

  for (const [u, v] of [[484, 551], [1149, 477]]) for (const q of [1, -1]) (u < 900 ? G.grip : G.foregrip).add(mark(['FN'], 13, 9, T.x(u), T.y(v), q * (u < 900 ? 17 : 16.4), q < 0, 300, '#b89a6c'));

  // ── 鉸鏈與貼腮板 ── 內部中空，讓槍托伸縮
  const cave = box(T.x(180), T.x(384), -43, 16.6, -15.6, 15.6, .6);
  const cheek = cut(plate(poly(T.p([[410, 266, 3], [388, 266, 8], [368, 274, 20], [240, 288, 40], [214, 297, 10], [192, 299, 5], [189, 318, 8], [197, 348, 3], [391, 348, 2], [402, 338, 4]])), 41, 6, 0, 6, 5, 12), cave);
  const shell = cut(plate(poly(T.p([[214, 342, 1], [228, 405, 4], [396, 405, 2], [396, 342, 1]])), 37, 4, 0, 5, 3.6, 8), cave);
  G.hinge = part().add('tan', cheek, shell, plate(poly(T.p([[414, 268, 2], [434, 268, 1], [434, 406, 1], [414, 406, 2]])), 36, 2, 0, 3), ...[[285, 314, 7.6], [316, 344, 9], [346, 358, 7.6], [360, 390, 9], [392, 408, 7.6]].map(([a, b, r]) => move(rot(rod(-T.y(a), -T.y(b), r, 1, 28), 'z', -P / 2), T.x(413), 0, 15)))
    .add('dark', ...[[318, 344], [364, 390]].map(([a, b]) => box(T.x(420), T.x(425), T.y(b), T.y(a), 18, 23.4, .8)), plate(poly(T.p([[199, 303, 4], [222, 299, 4], [218, 322, 5], [204, 322, 5]])), 3, .1, 19.6, 2)).add('polymer', ...screws([[T.x(386), T.y(306), 3.4]], 20.8), box(T.x(388), T.x(372), T.y(324), T.y(299), -23, -19, 2)).add('tan', pin(T.x(217), T.y(336), 4, -21.4, 21.4, .5)).done();
  let bt = plate(poly(T.p([[66, 305, 3], [130, 305, 6], [143, 326, 14], [153, 366, 16], [152, 398, 12], [110, 497, 10], [98, 517, 12], [80, 529, 8], [66, 529, 3]])), 36, 5, 0, 5, 4.4, 12);
  bt = cut(bt, plate(slot(T.x(99), T.y(315), 37, 5), 60, .1, 0, 1), pin(T.x(98), T.y(334), 4.4, -30, 30, .1)); bt = cut(bt, ...[1, -1].map(q => pin(T.x(98), T.y(334), 6.6, q > 0 ? 14 : -30, q > 0 ? 30 : -14, .1)));
  const teeth = [...Array(8)].map((_, i) => { const u = 151 - i * 7.1, v = 415 + i * 12.9; return rot(box(-6, 5, -1.7, 1.7, -17, 17, 1.4), 'z', -.3).translate(T.x(u), T.y(v), 0) as Geo; });
  G.stock = part().add('tan', bt, ...teeth, box(T.x(128), T.x(296), T.y(399), T.y(308), -14.8, 14.8, 3)).add('polymer', ...screws([[T.x(71), T.y(414), 3.4]], 18.4), box(T.x(85), T.x(108), T.y(392), T.y(364), -20, -15, 2))
    .add('rubber', plate(poly(T.p([[68, 301, 4], [70, 540, 5], [41, 545, 4], [35, 537, 4], [42, 470, 80], [43, 400, 80], [38, 325, 40], [32, 298, 5], [40, 295, 4]])), 37, 5, 0, 5, 4, 12), ...[...Array(24)].map((_, i) => { const v = 332 + i * 7.6; return box(T.x(37 + 4 * Math.sin(P * Math.min(1, (v - 320) / 190))), T.x(48), T.y(v + 2.4), T.y(v - 2.4), -15, 15, .8); })).done();
  for (const [i, c] of ['6', '5', '4', '3'].entries()) if (i < 3) G.stock.add(mark([c], 8, 8, T.x([143, 166, 187][i]), T.y(355), i ? 14.9 : 18.1, false, 460, '#33281a'), mark([c], 8, 8, T.x([143, 166, 187][i]), T.y(355), i ? -14.9 : -18.1, true, 460, '#33281a'));

  // ── 彈匣 ── 直型，底蓋前高後低並鏤空
  const mb = cut(plate(poly(T.p([[664, 352, 1], [664, 592, 2], [790, 571, 2], [790, 352, 1]])), 22.6, 2.4, 0, 4, 2), box(-91, -13, -30, 0, -9.6, 9.6, .6));
  const base = cut(plate(poly(T.p([[666, 592, 1], [667, 602, 3], [735, 606, 60], [790, 602, 4], [790, 570, 1]])), 25.4, 1.8, 0, 3, 1.6), plate(poly(T.p([[694, 598, 1], [783, 579, 2], [785, 596, 2], [735, 599, 40]])), 40, .1, 0, 1));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round762n(mats); c.position.set(-90, -15 - i * 10.6, i ? -4.4 : 4.4); rounds.add(c); }
  G.magazine = part().add('magazine', mb, base, ...[1, -1].flatMap(q => [[680, 688], [757, 766], [772, 788]].map(([a, b]) => plate(poly(T.p([[a, 372, 2], [a, 588 - (a - 664) * .17, 2], [b, 588 - (b - 664) * .17, 2], [b, 372, 2]])), 2, .7, q * 11.4, 2)))).add('steel', ...[1, -1].map(q => plate(poly(T.p([[721, 380], [721, 576], [723.4, 576], [723.4, 380]])), .8, .2, q * 11.5, 1))).add('dark', box(T.x(700), T.x(784), T.y(597), T.y(582), -9, 9, .5)).done(); G.magazine.add(rounds);

  const pose = newPose(); pose.optic = 'holo'; const a = assemble(INFO, G, 485, [-50, 0, 26]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = Math.max(pose.bolt, pose.charge) * TRAVEL * k;
    G.bolt.position.x -= b; G.charge.position.x -= b; // 拉柄與槍機相連，射擊時一起往復
    G.trigger.rotation.z = -pose.trigger * .22; G.selector.rotation.z = (Math.round(pose.mode) - 1) * P / 4;
    G.stock.position.x += pose.collapsed * 26 * k;
    showSight(G, pose.optic); fs.flip.rotation.z = pose.optic ? P / 2 : 0; rs.flip.rotation.z = pose.optic ? -P / 2 : 0;
    G.magazine.position.y -= pose.mag * 270; G.magazine.visible = pose.magVisible; rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: SCARL, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round762n(mats, live), options: { stock: true },
    show: { scale: .9, center: [-5, -40], round: [100, -140] }, view: { eye: p => p.optic === 'dot' ? -.325 : p.optic ? -.30 : -.262, hip: [.085, .075, .05], flip: 1 } };
}
