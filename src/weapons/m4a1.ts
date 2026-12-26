import * as THREE from 'three';
import { alongX, box, circle, cut, lathe, loft, band, merge, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { M4A1 } from '../data/weapons';
import { assemble, holed as cut2d, mark, newPose, Part, round556, type Gun, type PartInfo } from './kit';

type PartId = 'barrel' | 'handguard' | 'frontSight' | 'upper' | 'dustCover' | 'boltCarrier' | 'chargingHandle' | 'optic' | 'rearSight'
  | 'lower' | 'trigger' | 'selector' | 'magazine' | 'grip' | 'buffer' | 'stock';
/** 零件名稱與拆解方向（mm） */
const PARTS: Record<PartId, PartInfo> = {
  barrel: { name: '槍管與鳥籠式消焰器', note: '14.5 吋，1:7 膛線，M203 凹槽', explode: [250, 0, 0] },
  handguard: { name: '四面導軌護木', note: 'MIL-STD-1913 導軌', explode: [130, 0, 0] },
  frontSight: { name: 'A2 準星座與導氣管', note: '兼作導氣座與刺刀座', explode: [185, 78, 0] },
  upper: { name: '上機匣', note: '平頂式，附復進助推器與拋殼導板', explode: [0, 55, 0] },
  dustCover: { name: '防塵蓋', note: '槍機後退時自動彈開', explode: [0, 55, 48] },
  boltCarrier: { name: '槍機與槍機框', note: '七凸筍迴轉閉鎖', explode: [-215, 55, 0] },
  chargingHandle: { name: '拉柄', note: '上膛與排除故障', explode: [-250, 112, 0] },
  optic: { name: 'M68 紅點瞄準鏡', note: '2 MOA 紅點，不受視差影響', explode: [0, 150, 0] },
  rearSight: { name: '摺疊式覘孔照門', note: '裝紅點時可摺下', explode: [-30, 120, 0] },
  lower: { name: '下機匣', note: '7075-T6 鋁合金陽極處理', explode: [0, -45, 0] },
  trigger: { name: '扳機', note: '單發與全自動擊發組', explode: [0, -95, 0] },
  selector: { name: '快慢機', note: '保險、單發、全自動', explode: [0, -45, -55] },
  magazine: { name: '30 發 STANAG 彈匣', note: '5.56×45 mm', explode: [0, -150, 0] },
  grip: { name: 'A2 握把', note: '附指溝', explode: [-35, -105, 0] },
  buffer: { name: '緩衝管', note: '內含緩衝器與復進簧', explode: [-120, -45, 0] },
  stock: { name: '伸縮槍托', note: '收合 757 mm，展開 838 mm', explode: [-215, -45, 0] },
};
const P = Math.PI;


export function buildM4A1(): Gun {
  const mats = gunMaterials(), G = {} as Record<PartId, THREE.Group>;
  const part = () => new Part(mats);

  // ── 槍管 ──
  const bore = rod(200, 420, 2.85, .1, 16);
  const barrel = cut(lathe([[-14, 12], [0, 12], [1, 9.6], [180, 9.5], [226, 9.5], [228, 9], [245, 9], [247, 7.8], [272, 7.8], [274, 9], [335, 9], [337, 7.6], [354, 7.6]], 48), bore);
  let hider = lathe([[352, 9.2], [353, 10.8], [360, 10.8], [361.5, 11], [390, 11], [393, 9.8], [394, 8.6]], 48);
  hider = cut(hider, rod(362, 420, 6.4, .3, 32));
  const slots: Geo[] = [];
  for (const a of [0, 60, 120, -60, -120]) slots.push(rot(move(rot(plate(slot(376, 0, 23, 3.6), 9, 0), 'x', P / 2), 0, 9.5, 0), 'x', a * P / 180)); // 下方不開槽，避免揚塵
  hider = cut(hider, ...slots);
  for (const s of [1, -1]) hider = cut(hider, box(353.5, 359, 9.6, 14, -8, 8, .2).scale(1, s, 1).clone());
  const nut: Geo[] = [lathe([[0, 15.6], [2, 16.6], [6, 16.6], [6.5, 15.6], [20, 15.6], [21, 14.8]], 40)];
  G.barrel = part().add('steel', barrel, hider, lathe([[349.5, 8.4], [350.3, 9.6], [351.6, 9.6], [352.2, 8.6]], 32), ...nut).add('dark', rod(340, 354.3, 2.8, .1, 16)).done();

  // ── 四面導軌護木 ──
  let core = alongX(poly([[-23, -12, 2], [-23, 12, 2], [-12, 23, 2], [12, 23, 2], [23, 12, 2], [23, -12, 2], [12, -23, 2], [-12, -23, 2]]), 4, 176, 1, 3);
  core = cut(core, rod(-5, 190, 17.6, .1, 48));
  const vents: Geo[] = [];
  for (let q = 0; q < 4; q++) for (let i = 0; i < 8; i++) vents.push(rot(move(rot(plate(slot(20 + i * 20, 0, 13, 6.2), 12, 0), 'x', P / 2), 0, 23, 0), 'x', P / 4 + q * P / 2));
  core = cut(core, ...vents);
  const hg = part().add('anodized', core);
  for (let q = 0; q < 4; q++) hg.add('anodized', rot(move(rail(q ? 10 : 4, q ? 172 : 176), 0, 30, 0), 'x', q * P / 2));
  // 肋條護片（左右、下）
  for (const q of [1, 2, 3]) {
    const s = poly([[-13.4, -5, 1], [-13.4, 1.5, 2.5], [-9, 4.6, 2.5], [9, 4.6, 2.5], [13.4, 1.5, 2.5], [13.4, -5, 1], [11, -5], [11, -.2], [-11, -.2], [-11, -5]]);
    const g: Geo[] = [alongX(s, 48, 150, 1, 3)];
    for (let i = 0; i < 16; i++) g.push(box(51 + i * 6, 54.2 + i * 6, 3.6, 5.9, -9.5, 9.5, .8));
    hg.add('polymer', rot(move(merge(g), 0, 30, 0), 'x', q * P / 2));
  }
  G.handguard = hg.done();

  // ── 準星座 ──
  let fsb = plate(cut2d(poly([[181, 3], [181, 26, 3], [211, 69, 3], [221, 69, 4], [224, 60, 4], [224, -9, 2], [214, -9, 2], [214, 3]]),
    poly([[187, 20.4, 3], [186.6, 26, 3], [203.6, 50, 3], [213, 50, 3], [214, 42, 2], [219.4, 38, 2], [219.4, 20.4, 3]], true)), 13, 1.2, 0, 3);
  fsb = cut(cut(fsb, box(190, 240, 56.5, 80, -3.6, 3.6, .3)), box(191, 214, 8.6, 13, -20, 20, 1.6));
  for (const s of [1, -1]) fsb = cut(fsb, box(170, 240, 30, 80, s > 0 ? 6.6 : -16, s > 0 ? 16 : -6.6, .2));
  let bands = merge([rod(182, 192, 13.2, .8, 40), rod(212, 222, 13.2, .8, 40)]);
  const lug = plate(poly([[206, -11], [206, -20, 1], [209, -20, .6], [209, -17.5, .6], [215, -17.5, .6], [215, -21, 1], [221, -21, 1.5], [221, -11]]), 9, .6);
  const swivel = move(rot(new THREE.TorusGeometry(9, 1.6, 10, 28).scale(1, .55, 1) as Geo, 'y', P / 2), 187, -18, 0);
  G.frontSight = part().add('steel', fsb, bands, lug, rod(190, 214, 11, .6, 32), swivel, box(184, 190, -15, -11, -3.5, 3.5, .5),
    lathe([[176.5, 16], [177, 20.5], [179.5, 20.5], [180.5, 15]], 40),
    move(rot(rod(56, 66, 1.05, .15, 12), 'z', P / 2), 216, 0, 0), move(rot(rod(55, 58, 2.8, .3, 16), 'z', P / 2), 216, 0, 0),
    pin(187, -9.8, 1.6, -9, 9), pin(217, -9.8, 1.6, -9, 9))
    .add('bolt', move(rod(-20, 200, 2.3, .3, 16), 0, 13.4, 0)).done();

  // ── 上機匣 ──
  const sec = poly([[-8, 23.5], [-8, 19, 3], [-13.5, 12, 6], [-16.4, 3, 8], [-16.4, -5, 5], [-14, -12.6, 1.2], [14, -12.6, 1.2], [16.4, -5, 5], [16.4, 3, 8], [13.5, 12, 6], [8, 19, 3], [8, 23.5]]);
  let up = alongX(sec, -200, 0, .8, 3, 10);
  up = cut(up, rod(-230, 20, 12.9, .1, 40));
  up = cut(up, plate(poly([[-93, -8.6, 2.5], [-18, -8.6, 2.5], [-18, 8.6, 4], [-93, 8.6, 4]]), 24, 0, 20));
  up = cut(up, box(-197, 5, 14.5, 18.6, -4.2, 4.2, .3)); // 拉柄與導氣鍵溝槽
  const frame = plate(cut2d(poly([[-96, -11.4, 4], [-15, -11.4, 4], [-15, 11, 5], [-96, 11, 5]]), poly([[-93, -8.6, 2.5], [-18, -8.6, 2.5], [-18, 8.6, 4], [-93, 8.6, 4]], true)), 4.2, .7, 15.2, 3);
  const defl = move(rot(plate(poly([[-91, 13], [-94, 20, 1.5], [-99, 23.6, 3], [-105, 22, 4], [-120, 14]]), 17, 2, 0, 4), 'x', P / 2), 0, 8, 0);
  const fa = (g: Geo) => move(rot(rot(g, 'y', -2.62), 'z', .1), -166, 1.5, 9);
  const faRibs: Geo[] = []; for (let i = 0; i < 16; i++) faRibs.push(rot(box(24, 31, 5.7, 7, -.55, .55, .2), 'x', i * P / 8));
  const hinge = move(rod(-97, -12, 1.5, .3, 14), 0, -12.6, 17);
  G.upper = part().add('anodized', up, move(rail(-200, 0), 0, 30, 0), frame, defl, cut(fa(lathe([[-4, 9], [16, 8.8], [19, 8.2]], 32)), rod(-240, -100, 12.9, .1, 40)),
    plate(poly([[-20, -11, 1], [0, -11, 1], [0, -4, 2], [-20, -4, 2]]), 34, 1, 0, 3))
    .add('steel', fa(lathe([[17, 5.6], [23, 5.6], [23.6, 6.2], [31, 6.2], [32.4, 5]], 32)), fa(merge(faRibs)), hinge)
    .add('dark', rod(-1, 1, 12.9, .1)).done();

  // 防塵蓋：樞軸在拋殼口下緣，關閉時向上翻
  const cover = merge([plate(poly([[-94, -11.6, 2], [-17, -11.6, 2], [-17, 9.8, 3], [-94, 9.8, 3]]), 1.5, .5, 18.1, 2), box(-62, -48, -5, 3, 18, 19.8, .7), box(-90, -66, -7, 6, 18, 19, .8), box(-44, -21, -7, 6, 18, 19, .8)]);
  G.dustCover = part().add('anodized', cover).done(0, -12.6, 17.6);

  // ── 槍機 ──
  let carrier = lathe([[-190, 11.6], [-189, 12.5], [-142, 12.5], [-141, 11.7], [-120, 11.7], [-119, 12.5], [-79, 12.5], [-78, 11.6]], 48);
  carrier = cut(carrier, box(-186, -150, -20, -6, -7, 7, .5));
  carrier = cut(carrier, box(-112, -96, -1, 5, 9.2, 20, .5));
  const lugs: Geo[] = [rod(-80, -58, 7.6, .4, 32), lathe([[-63, 9.4], [-57, 9.4], [-56.4, 8.9]], 32)];
  const bolt = cut(merge([lugs[0]]), rod(-59, -40, 5, .2, 24));
  const tooth: Geo[] = []; for (let i = 0; i < 8; i++) if (i !== 2) tooth.push(rot(box(-63, -56.5, 6.4, 9.6, -2, 2, .5), 'x', i * P / 4));
  const serr: Geo[] = []; for (let i = 0; i < 7; i++) serr.push(rot(box(-140 + i * 2.9, -138.6 + i * 2.9, 11, 12.6, -4, 4, .3), 'x', P / 2 + .1));
  const fwd = (g: Geo) => move(g, 42, 0, 0);
  G.boltCarrier = part().add('bolt', ...[carrier, bolt, ...tooth, ...serr, box(-140, -100, 9, 14.4, -3.8, 3.8, .8), move(rod(-102, -84, 2.3, .4, 20), 0, 12, 0),
    move(rot(rod(9, 14.7, 2.2, .3, 6), 'z', P / 2), -132, 0, 0), move(rot(rod(9, 14.7, 2.2, .3, 6), 'z', P / 2), -118, 0, 0)].map(fwd)).done();

  // ── 拉柄 ──
  const chT = move(rot(plate(poly([[-200, -7, 1], [-203, -12, 2], [-205, -27, 2], [-211, -30, 3], [-215, -24, 2], [-213, -9, 3], [-215, 0, 2], [-213, 9, 3], [-215, 21, 2], [-211, 24, 3], [-205, 21, 2], [-203, 12, 2], [-200, 7, 1]]), 7, 1.2, 0, 3), 'x', P / 2), 0, 18.6, 0);
  const latch: Geo[] = []; for (let i = 0; i < 4; i++) latch.push(box(-206.5 - i * 2, -205.4 - i * 2, 15, 22.2, -23, -15, .3));
  G.chargingHandle = part().add('anodized', chT, box(-204, -45, 14.8, 18.3, -3.9, 3.9, .5), ...latch).done();

  // ── 下機匣 ──
  let well = plate(poly([[-2, -12.7], [-2.6, -24, 4], [-9, -29, 4], [-14.6, -36, 6], [-15, -64, .6], [-83, -77, .6], [-86, -60, 2], [-86, -12.7]]), 27.4, 1.2, 0, 3);
  const flare = plate(poly([[-15, -61, 1.4], [-13, -65.4, 1], [-80, -79, 1.4], [-83, -74.4, 1.4]]), 30, 1.6, 0, 3);
  const mouth = box(-79.8, -17, -90, -14, -11.9, 11.9, 1);
  well = cut(well, mouth); const flareC = cut(flare, mouth);
  // 彈匣井側面凹陷板
  for (const s of [1, -1]) well = cut(well, plate(poly([[-20, -32, 3], [-20, -58, 3], [-69, -68, 3], [-69, -32, 3]]), 2, .4, s * 13.9, 2));
  const body = plate(poly([[-85, -12.7], [-85, -56, 6], [-91, -49.6, 4], [-104, -48.6, 4], [-172, -49.4, 2], [-181, -39, 9], [-196, -32.6, 6], [-205.5, -30, 3], [-205.5, -12.7]]), 22.6, 1, 0, 3), trigSlot = box(-132, -107, -56, -28, -4.2, 4.2, .3);
  const fence = plate(cut2d(poly([[-78, -26, 4], [-78, -48, 3], [-94, -48, 3], [-94, -26, 4]]), poly([[-81, -29, 3], [-81, -45, 3], [-91, -45, 3], [-91, -29, 3]], true)), 3.4, .8, 12.4, 3);
  let tower = alongX(poly([[-11.2, -34, 3], [-11.2, -20, 4], [-17.6, -8, 6], [-17.6, 5, 8], [-9, 13.4, 5], [9, 13.4, 5], [17.6, 5, 8], [17.6, -8, 6], [11.2, -20, 4], [11.2, -34, 3]]), -205.5, -193, 1.2, 3, 10);
  tower = cut(tower, rod(-203, -180, 13, .1, 40));
  const guard = band([[-79, -74], [-85, -77.6, 2], [-123, -78, 6], [-131, -72, 6], [-134.6, -60, 6], [-128, -48]], 11, 2.8);
  const guardRear = plate(poly([[-140, -44], [-139, -78.6, 1], [-123, -79, 1], [-130.6, -71, 5], [-134, -60, 6], [-128, -46]]), 11, .8);
  G.lower = part().add('anodized', guardRear, well, flareC, cut(body, trigSlot), fence, tower, guard,
    ...[1, -1].map(s => box(-196, -168, -26, -12.8, s > 0 ? 9 : -14, s > 0 ? 14 : -9, 2.5)),
    ...[1, -1].map(s => box(-14, -3, -25, -12.8, s > 0 ? 10 : -14.6, s > 0 ? 14.6 : -10, 2)))
    .add('steel', pin(-9, -19, 3.4, -15.4, 15.4), pin(-181, -19.4, 3.4, -14.9, 14.9), pin(-128, -29, 1.95, -11.8, 11.8, .4), pin(-113, -34.5, 1.95, -11.8, 11.8, .4), pin(-139, -25, 1.6, -11.8, 11.8, .4),
      pin(-143, -47, 1.3, -6.2, 6.2, .3), pin(-83.6, -76, 1.6, -6.2, 6.2, .3),
      // 彈匣釋放鈕（右）
      plate(slot(-86, -37, 7, 13), 5, .8, 13, 3), ...[0, 1, 2].map(i => box(-88.6, -83.4, -33.6 - i * 2.6, -32.6 - i * 2.6, 15, 16, .3)),
      // 槍機卡榫（左）
      plate(poly([[-91, -15, 2], [-100, -15, 2], [-101, -21, 2], [-97, -26, 2], [-97, -37, 2], [-91, -37, 2]]), 3, .9, -13, 3), box(-101, -90, -23, -14.6, -16.6, -12.5, 1.4))
    .done();
  G.lower.add(mark(['PROPERTY OF U.S. GOVT', 'CARBINE M4A1', 'CAL 5.56 MM', 'SER W 417 208'], 34, 15, -53, -50, -13.05, true, 34),
    mark(['SAFE'], 9, 3, -143.5, -20, -11.4, true, 120), mark(['SEMI'], 9, 3, -152, -17.6, -11.4, true, 120), mark(['AUTO'], 9, 3, -168.5, -28, -11.4, true, 120));

  G.trigger = part().add('steel', plate(poly([[-113, -42], [-116, -54, 5], [-118, -63, 6], [-113.6, -74, 1], [-116, -75.4, 1], [-122.4, -64, 7], [-121.6, -53, 5], [-124, -42]]), 6.6, 1.4, 0, 4)).done(-113, -34.5, 0);
  G.selector = part().add('steel', pin(-155, -28.5, 5.2, -14.2, 12, .7, 28), plate(poly([[-159.5, -25.5, 4], [-159.5, -31.5, 4], [-151, -32.6, 3], [-137, -30.6, 2], [-137, -26.4, 2], [-151, -24.4, 3]]), 3.6, 1, -14.4, 3),
    box(-141, -138, -31, -26, -17.4, -14, .8)).done(-155, -28.5, 0);

  // ── 握把 ──
  const gripG = loft([[-137.6, -46, -171.4, -46, 13, 4], [-137.6, -64, -172.6, -61, 13.4, 3.4], [-139, -79, -181.6, -76, 14, 2.9], [-147.6, -87, -188, -86, 14.2, 2.7], [-149.4, -96, -193, -94.4, 14.4, 2.7], [-145.4, -102, -197.4, -101, 14.4, 2.7], [-155.4, -108, -202, -108.4, 14.6, 2.7], [-165.4, -124, -211, -121, 15, 2.7], [-170, -134, -217, -128.4, 15.2, 2.7], [-168.6, -142.6, -219, -132.4, 15.2, 2.8]], 1.6, 6, 48);
  const checks: Geo[] = [];
  for (const s of [1, -1]) for (let i = 0; i < 14; i++) checks.push(rot(box(-14, 12, -.6, .6, s > 0 ? 12.4 : -15, s > 0 ? 15 : -12.4, .3), 'z', .22).translate(-166.5 - i * 1.95, -80 - i * 3.5, 0) as Geo);
  G.grip = part().add('polymer', gripG, ...checks).done();

  // ── 緩衝管 ──
  let castle = cut(rod(-212.4, -206.6, 17.6, .7, 40), rod(-230, -200, 13.4, .1, 40)); const notch: Geo[] = [];
  for (let i = 0; i < 8; i++) notch.push(rot(box(-215, -210, 15.6, 20, -2.4, 2.4, .2), 'x', i * P / 4)); castle = cut(castle, ...notch);
  G.buffer = part().add('anodized', cut(rod(-350, -200, 14.6, 1, 44), rod(-344, -190, 13, .5, 40)), plate(poly([[-346, -13], [-346, -18.4, 1.5], [-226, -18.4, 1.5], [-226, -13]]), 9, .8))
    .add('steel', castle, alongX(poly([[-11, -26, 3], [-18, -8, 6], [-18, 6, 8], [-9, 14, 6], [9, 14, 6], [18, 6, 8], [18, -8, 6], [11, -26, 3]]), -208.4, -204.4, .5, 2)).done();

  // ── 伸縮槍托 ──
  let tube = loft([[-294, 15, -294, -23.4, 18.4, 3.4], [-303, 16.4, -300, -23.6, 19, 3.4], [-430, 16.4, -430, -23.6, 19, 3.4], [-438, 18, -438, -24, 18, 3.4]], 1, 3, 48);
  tube = cut(tube, rod(-395, -270, 14.9, .1, 44)); tube = cut(tube, box(-395, -270, -21.4, -10, -5, 5, .3));
  const flutes: Geo[] = []; for (const s of [1, -1]) for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) flutes.push(plate(slot(-421.6 + c * 28, -6.6 - r * 6.1, 24, r ? 3.8 : 2.8), 9, 0, s * 17.8)); tube = cut(tube, ...flutes); // 彼此不重疊，一次切完
  const web = plate(cut2d(poly([[-318, -18], [-318.6, -44, 1], [-340, -47, 2], [-358, -47, 5], [-389, -70.6, .8], [-390, -54, 1.6], [-397, -56, 4], [-408, -76, 6], [-424, -95, 4], [-427, -104, 2], [-432, -104, 2], [-442, -18]]), slot2(-416, -28, 36, 8)), 20, 2, 0, 4);
  const lever = plate(poly([[-322, -44, 2], [-324, -36, 6], [-332, -32, 3], [-362, -32, 5], [-390, -50, 2], [-389, -71, 1], [-358, -48, 6], [-322, -48, 2]]), 22, 1.4, 0, 3), brace = plate(poly([[-433, -73, 1], [-398, -57, 1], [-409, -76, 4], [-425, -96, 3], [-431, -102, 2]]), 26, 2, 0, 3);
  const pad: Geo[] = [loft([[-431, 18, -443, 19, 17.4, 4], [-433, 5, -444.4, 6, 18, 4], [-431, -40, -440, -41, 15.6, 3.6], [-427, -80, -435, -81, 13.4, 3.2], [-425, -103.6, -432, -104.6, 12, 3]], 1.4, 5, 40)];
  for (let i = 0; i < 19; i++) { const y = 10 - i * 5.8; pad.push(box(-445 + Math.max(0, -y) * .114, -438 + Math.max(0, -y) * .114, y - 1.4, y + 1.4, -13 + i * .25, 13 - i * .25, .6)); }
  G.stock = part().add('polymer', tube, web, brace).add('steel', move(rot(rod(-54, -46, 4.4, 1.4, 20), 'z', P / 2), -341, 0, 0), pin(-326, -40, 2, -11.6, 11.6)).add('polymer', lever).add('rubber', ...pad).done();

  // ── 彈匣：上段直、下段曲率 ──
  const C = 30, path = (t: number) => { // t: 0..1 → 中心點與切線角
    const L = 162 * t, S = 60, R = 275;
    if (L <= S) return { x: -48.4, y: -13 - L, a: 0 };
    const a = (L - S) / R; return { x: -48.4 + R * (1 - Math.cos(a)), y: -13 - S - R * Math.sin(a), a };
  };
  const strip = (o0: number, o1: number, t0: number, t1: number, r = 0) => {
    const N = 14, A: Pt3[] = [], B: Pt3[] = [];
    for (let i = 0; i <= N; i++) { const q = path(t0 + (t1 - t0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); A.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); }
    return poly([...A, ...B.reverse()]);
  };
  let magBody = plate(strip(-C, C, 0, 1), 22.4, 2.2, 0, 4);
  magBody = cut(magBody, box(-76, -22, -24, -5, -7.5, 7.5, .5));
  const e = path(1), floor = move(rot(box(-C - 1.8, C + 2.4, -4.5, 1, -12.8, 12.8, 1.3), 'z', e.a), e.x, e.y, 0);
  const ribs = [[-22, -17], [-6, -1], [13, 20]].map(([a, b]) => plate(strip(a, b, .42, .95, 3), 24.2, .9, 0, 3));
  const rounds = new THREE.Group();
  for (let i = 0; i < 2; i++) { const r = round556(mats); r.position.set(-77.6, -14.4 - i * 7.6, i ? -4 : 4); rounds.add(r); }
  G.magazine = part().add('magazine', magBody, floor, ...ribs).add('polymer', box(-76, -22, -23.5, -21, -7.4, 7.4, .5)).done();
  rounds.name = 'rounds'; G.magazine.add(rounds);

  // ── 照門 ──
  const leaf = alongX(cut2d(poly([[-4, 36], [-4, 54, 3], [-7, 60, 4], [-7, 72.6, 6.5], [7, 72.6, 6.5], [7, 60, 4], [4, 54, 3], [4, 36]]), circlePath(3.1, 0, 66)), -179, -176, .7, 2, 14);
  G.rearSight = new THREE.Group();
  const flip = part().add('steel', leaf, move(rot(rod(6.5, 12, 3.8, .6, 20), 'y', -P / 2), -177.5, 61, 0)).done(-177.5, 37, 0); flip.name = 'flip';
  G.rearSight.add(part().add('anodized', railClamp(-190, -165, 35), box(-184, -171, 33, 41, -10, -6, 1), box(-184, -171, 33, 41, 6, 10, 1)).add('steel', pin(-177.5, 37, 2, -11.5, 11.5)).done(), flip);

  // ── M68 紅點 ──
  let ot = lathe([[-142, 17.5], [-141, 19], [-128, 19], [-126.5, 17.6], [-74, 17.6], [-72, 20], [-52, 20], [-51, 18.6]], 56);
  ot = cut(ot, rod(-160, -30, 15.6, .1, 56));
  const knob = (g: Geo) => g, cap = () => lathe([[16.6, 8.8], [22, 8.8], [22.5, 8.2], [27, 8.2], [28.2, 7]], 32);
  const knurl: Geo[] = []; for (let i = 0; i < 20; i++) knurl.push(rot(box(-103, -90, 7.6, 8.6, -.6, .6, .2), 'x', i * P / 10));
  const bat = (g: Geo) => move(g, 0, -14.5, 21);
  const optic = part().add('anodized', move(ot, 0, 66, 0),
    move(rot(cap(), 'z', P / 2), -100, 66, 0), move(rot(cap(), 'y', -P / 2), -100, 66, 0),
    move(bat(rod(-118, -88, 7.6, .8, 32)), 0, 66, 0), move(bat(merge(knurl)), 0, 66, 0), move(bat(rod(-87, -79, 8.8, .8, 32)), 0, 66, 0),
    railClamp(-122, -78, 42), box(-118, -82, 38, 49.4, -11, 11, 2),
    move(alongX(cut2d(circle(21.4) as THREE.Shape, circlePath(17.6)), -108, -92, 1, 2, 20), 0, 66, 0))
    .add('dark', move(cut(rod(-140, -54, 15.75, .1, 56), rod(-160, -30, 15.45, .1, 56)), 0, 66, 0))
    .add('steel', pin(-100, 25, 7.4, 11, 21, 1, 28), pin(-112, 47, 2.4, -12.5, 12.5), pin(-88, 47, 2.4, -12.5, 12.5));
  G.optic = optic.done();
  const glass = (x: number, tint: number, o: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(15.6, 48), new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0, roughness: .03, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 })); m.rotation.y = P / 2; m.position.set(x, 66, 0); return m; };
  G.optic.add(glass(-55, 0x7a4a5a, .13), glass(-139, 0x20303a, .05), redDot());

  // ── 組合 ──
  const pose = newPose(), a = assemble(PARTS, G, 396, [-55, 2, 20]);
  const update = () => {
    a.place(pose.explode);
    G.boltCarrier.position.x -= pose.bolt * 78 * (1 - pose.explode);
    G.chargingHandle.position.x -= pose.charge * 72;
    G.stock.position.x += pose.collapsed * 81;
    G.dustCover.rotation.x = Math.max(pose.cover, 0) * 2.75;
    G.trigger.rotation.z = -pose.trigger * .22;
    G.selector.rotation.z = -pose.mode * P / 2;
    G.magazine.position.y -= pose.mag * 260; G.magazine.position.x += pose.mag * 30; G.magazine.rotation.z = pose.mag * .15; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
    G.optic.visible = pose.optic; flip.rotation.z = pose.optic ? P / 2 : 0;
  };
  update();
  return { spec: M4A1, root: a.root, parts: G, info: PARTS, mats, muzzle: a.muzzle, port: a.port, pose, update, round: live => round556(mats, live), options: { optic: true, stock: true },
    show: { scale: 1, center: [-30, -30], round: [70, -230] }, view: { eye: p => p.optic ? -.325 : -.236, hip: [.075, .062, .05], flip: 0, flash: 1 } };
}

type Pt3 = [number, number, number];
function circlePath(r: number, x = 0, y = 0) { const p = new THREE.Path(); p.absarc(x, y, r, 0, P * 2, true); return p; }
function slot2(cx: number, cy: number, w: number, h: number) { return new THREE.Path(slot(cx, cy, w, h).getPoints(8)); }
function railClamp(x0: number, x1: number, top: number) {
  return alongX(poly([[-14, 21.5, 1.5], [-14, 32, 3], [-10, top, 2], [10, top, 2], [14, 32, 3], [14, 21.5, 1.5], [10.8, 21.5, .5], [10.8, 30.2], [-10.8, 30.2], [-10.8, 21.5, .5]]), x0, x1, .9, 3);
}
/** 準直紅點：依視線方向計算，移動頭部時紅點仍指向同一遠點。 */
function redDot() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(15.4, 40), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTilt: { value: 0 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vL; uniform vec3 uCam; uniform float uTilt;
      void main(){ vec3 d=normalize(vL-uCam); if(d.z>0.) discard; vec2 a=vec2(d.x, d.y+uTilt)/-d.z; float r=length(a), w=max(fwidth(r),1e-5);
        float R=max(.0006, w*1.6); float c=1.-smoothstep(R-w,R+w,r); float g=exp(-r*r/(R*R*5.))*.2;
        gl_FragColor=vec4(vec3(1.,.07,.03)*(c*2.5+g),1.); }`,
  }));
  m.name = 'dot'; m.rotation.y = -P / 2; m.position.set(-60, 66, 0); m.renderOrder = 5;
  const inv = new THREE.Matrix4();
  m.onBeforeRender = (_r, _s, cam) => { inv.copy(m.matrixWorld).invert(); (m.material as THREE.ShaderMaterial).uniforms.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv); (m.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
  return m;
}
