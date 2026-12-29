import * as THREE from 'three';
import { AKM } from '../data/weapons';
import { alongX, box, circle, clean, band, cut, lathe, loft, merge, move, pin, plate, poly, rod, rot, slot, smooth2, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { holo, showSight, tubeDot } from './common';
import { assemble, holed, mark, newPose, Part, round762, type Gun, type PartInfo } from './kit';

/** AKM：依正側面照描出輪廓。原點為槍管軸線、機匣前緣附近；槍管 415 mm、全長 880 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管與斜切式防跳器', note: '415 mm，斜切口朝右上，把槍口往左下壓', explode: [205, 0, 0] },
  frontSight: { name: '準星座', note: '準星有弧形護翼', explode: [205, 72, 0] },
  gasBlock: { name: '導氣座與通條', note: '長行程活塞導氣，洩氣孔環狀排列', explode: [205, -58, 0] },
  gasTube: { name: '導氣管與上護木', note: '樺木層板', explode: [95, 98, 0] },
  handguard: { name: '下護木', note: '樺木層板，兩側有握持隆起', explode: [95, -58, 0] },
  rearSight: { name: '表尺照門', note: 'U 形缺口，刻度 100–1000 m', explode: [15, 72, 0] },
  cover: { name: '機匣蓋', note: '沖壓鋼板，附橫向加強筋', explode: [-40, 125, 0] },
  carrier: { name: '槍機框與活塞', note: '活塞與槍機框連成一體', explode: [-55, 62, 0] },
  holo: { name: '全像式瞄具', note: '以側軌鏡座架在機匣蓋上方', explode: [0, 200, -40] },
  dot: { name: '紅點瞄準鏡', note: '2 MOA 紅點，以側軌鏡座架在機匣蓋上方', explode: [0, 200, -40] },
  receiver: { name: '沖壓機匣', note: '1 mm 鋼板鉚接', explode: [0, 0, 0] },
  selector: { name: '快慢機兼保險', note: '上為保險，中為全自動，下為單發', explode: [0, 0, 60] },
  trigger: { name: '扳機', note: '單發與全自動擊發組', explode: [0, -62, 0] },
  magazine: { name: '30 發彈匣', note: '7.62×39 mm，沖壓鋼製', explode: [35, -105, 0] },
  grip: { name: '電木握把', note: '酚醛樹脂，紅褐色', explode: [-25, -82, 0] },
  stock: { name: '木質槍托', note: '樺木層板，鋼製托底板', explode: [-120, 0, 0] },
};
/** 全像瞄具的導軌頂面高度（mm） */ const HY = 56;
const P = Math.PI;

export function buildAKM(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x26262a); mats.steel.roughness = .4; mats.magazine.color.set(0x2a2b2e); mats.walnut.color.set(0x5c2b10); mats.bakelite.color.set(0x4a1c0c);

  // ── 槍管與防跳器 ──
  const barrel = cut(lathe([[-36, 11], [44, 11], [46, 8.8], [200, 8.4], [236, 7.5], [340, 7.4], [372, 7.4], [380, 7]], 44), rod(340, 420, 3.95, .1, 20));
  let brake = lathe([[364, 9], [365.5, 9.6], [394, 9.6], [396, 9.4]], 44);
  brake = cut(brake, rod(376, 420, 6, .2, 28));
  brake = cut(brake, move(rot(box(-2, 60, -40, 40, -40, 40, .1), 'z', -.62), 391.4, 3, 0));
  brake = rot(brake, 'x', .45); // 斜切口朝右上，約一點鐘方向
  G.barrel = part().add('steel', barrel, brake, ...[0, 1, 2, 3].map(i => rot(box(364, 369, 9, 10.2, -1.3, 1.3, .3), 'x', i * P / 2 + .4))).add('dark', rod(355, 379, 3.95, .1, 16)).done();

  // ── 準星座 ── 兩側護翼，下方有減重窗
  const wx = poly([[348, 12.6, 1.5], [349.6, 23.4, 1.5], [361, 23.4, 1.5], [361, 12.6, 1.5]], true);
  let tower = plate(holed(poly([[341, -7], [341, 7, 2], [347, 22, 6], [351, 40, 4], [351, 50.6, 3], [364, 50.6, 3], [364.4, 9, 1], [366, 8, 1], [366, -8, 1], [363, -14.6, 1], [352, -16, 2], [346, -9, 3]]), wx), 15, 1.6, 0, 3);
  tower = cut(tower, box(330, 380, 33, 60, -4.4, 4.4, 1)); tower = cut(tower, rod(330, 380, 7, .1, 24));
  G.frontSight = part().add('steel', tower, rod(341, 366, 10.4, .8, 40), move(rot(rod(30, 38, 3.6, .4, 20), 'z', P / 2), 357, 0, 0), move(rot(rod(36, 45.5, 1.05, .15, 12), 'z', P / 2), 357, 0, 0), pin(357, 29, 4.6, -8.2, 8.2, .6), pin(346, 5, 1.6, -9, 9, .3), pin(360, -9, 1.6, -8.4, 8.4, .3)).done();

  // ── 導氣座、通條 ──
  const GY = 25;
  let gb = plate(poly([[222, 16.4], [237, 16.4, 5], [245, 8, 5], [245, -7, 1], [262, -7, 1], [262, -18.4, 1.4], [270, -18.4, 1.4], [270, -7, 1], [272, -7, 1], [272, 8, 2], [261, 12, 8], [252, 22, 8], [246, 33.6, 3], [222, 33.6]]), 16, 1.8, 0, 3); gb = cut(gb, rod(230, 280, 7, .1, 24)); gb = cut(gb, move(rod(200, 236, 7.7, .1, 32), 0, GY, 0));
  const ports = [0, 1, 2, 3].map(i => move(rot(rot(rod(-20, 20, 1.9, .1, 16), 'z', P / 2), 'x', (i + .5) * P / 4), 216, GY, 0));
  const collar = cut(move(rod(207, 224, 9.6, .8, 40), 0, GY, 0), move(rod(200, 230, 7.7, .1, 32), 0, GY, 0));
  G.gasBlock = part().add('steel', gb, cut(cut(cut(cut(collar, ports[0]), ports[1]), ports[2]), ports[3]), rod(246, 272, 10.2, .8, 40), pin(251, -4, 1.6, -9, 9, .3), pin(267, -4, 1.6, -9, 9, .3))
    .add('bolt', move(rod(30, 362, 2.4, .5, 18), 0, -13.4, 0), move(rod(340, 350, 3.1, .6, 18), 0, -13.4, 0)).done();

  // ── 導氣管與上護木 ──
  const tube = cut(move(rod(38, 210, 8.8, .5, 36), 0, GY, 0), move(rod(30, 220, 7.7, .1, 36), 0, GY, 0));
  const U = (x: number, o = 0) => [x, 41.6 - o, x, 14.6 + o, 18.4 - o, 2.5] as [number, number, number, number, number, number];
  const bore2 = (g: Geo) => cut(g, move(rod(30, 220, 8.6, .1, 36), 0, GY, 0));
  G.gasTube = part().add('steel', tube, bore2(loft([U(50, 2), U(55, 2)], .8, 1)), bore2(loft([U(160, 1.4), U(167, 1.8)], .8, 1))).add('wood', bore2(loft([U(55, .4), U(80), U(140, .4), U(160, .8)], 1, 5, 48))).done();

  // ── 下護木 ── 後端下緣隆起，兩側有指槽
  let low = loft([[7.6, 12.6, 7.6, -28, 18.6, 3], [13, 12.6, 13, -33, 20.4, 2.8], [21, 12.6, 21, -35, 21.4, 2.7], [33, 12.6, 33, -32, 21.8, 2.7], [46, 12.6, 46, -26.6, 21.6, 2.8], [70, 12.4, 70, -24.8, 21.4, 2.8], [120, 12.2, 120, -23.4, 20.6, 2.8], [160, 12, 160, -22, 19.2, 2.8]], 1.4, 7, 56);
  low = cut(low, rod(-10, 180, 10.4, .1, 36)); low = cut(low, box(-10, 180, 2, 20, -9, 9, .2));
  for (const s of [1, -1]) { const g = clean(new THREE.SphereGeometry(1, 40, 24)); g.scale(38, 8.6, 5); low = cut(low, g.translate(84, -7, s * 23.4)); }
  G.handguard = part().add('wood', low).add('steel', cut(loft([[160, 12.4, 160, -21.6, 18.6, 3], [168, 11.6, 168, -20, 17, 3]], .8, 1), rod(140, 180, 8.6, .1, 30)), cut(box(168, 178, -8, 11.6, -13, 13, 1.4), rod(140, 190, 8.6, .1, 30)), pin(173, 3, 2.6, -14.6, 14.6, .5)).done();

  // ── 表尺 ──
  let rsb = plate(poly([[-13, 5], [-13, 36.6, 1], [18, 42.6, 4], [27, 47, 3], [33, 47, 3], [36, 43, 2], [44, 45, 5], [50.6, 39, 4], [50.6, 14.6, 1], [8, 14.6, 1], [8, 5]]), 25, 1.8, 0, 3);
  rsb = cut(rsb, plate(poly([[-20, 36], [18, 42], [18, 60], [-20, 60]]), 14, 0)); rsb = cut(rsb, move(rod(-30, 70, 8.7, .1, 36), 0, GY, 0));
  const leafLine = (g: Geo) => move(rot(g, 'z', -.03), -20, 44, 0);
  let leaf = leafLine(merge([box(0, 46, -1.5, 1.5, -6.2, 6.2, .5), box(0, 3.4, -1.4, 4, -6.8, 6.8, .5)]));
  leaf = cut(leaf, leafLine(move(rot(plate(poly([[-1.1, 1, .9], [1.1, 1, .9], [1.1, 9], [-1.1, 9]]), 14, 0), 'y', P / 2), 2, 0, 0)));
  const ticks: Geo[] = []; for (let i = 0; i < 7; i++) ticks.push(leafLine(box(20 + i * 3.4, 20.5 + i * 3.4, 1.2, 1.7, i % 2 ? -5.6 : .8, i % 2 ? -.8 : 5.6, .1)));
  G.rearSight = part().add('steel', rsb, leaf, leafLine(box(9, 16, -4.4, 3.2, -9, 9, 1)), leafLine(pin(12.5, -.6, 2.4, 8.6, 11.2, .5, 16)), cut(rod(-12, 46, 13.4, 1, 40), box(-20, 60, 14, 20, -20, 20, .1)), plate(slot(22, 30, 8, 3), 26, .5), pin(-3, 13, 4, -13.6, 13.6, .6)).add('bolt', ...ticks).done();

  // ── 機匣 ──
  let rec = plate(poly([[7.4, 6, 1], [7.4, -26, 1], [-249, -34.8, 1], [-249, 6, 1]]), 32, 2, 0, 4);
  rec = cut(rec, plate(poly([[2, 20], [2, -23], [-243, -31.4], [-243, 20]]), 28.6, 1));
  rec = cut(rec, box(-101, -36.6, -60, -20, -13.6, 13.6, 1));                    // 彈匣井
  rec = cut(rec, box(-162, -14, 1.6, 20, 8, 30, .3));                          // 拉機柄滑槽
  for (const s of [1, -1]) rec = cut(rec, plate(slot(-73, -17.6, 24, 9), 2.2, .5, s * 16.4, 2)); // 彈匣井上方定位凹痕
  rec = cut(rec, box(-176, -147, -44, -20, -4.8, 4.8, .3));                    // 扳機槽
  const rivets: Geo[] = [], rivet = (x: number, y: number, r = 2.6) => rivets.push(pin(x, y, r, -17.1, 17.1, .8, 20));
  rivet(-20, -1.6, 3); rivet(-3, -1.6, 3); rivet(-51, -19, 2.8); rivet(-233, -1, 3); rivet(-207, -13, 2.8); rivet(-164, -28, 2.2);
  for (const x of [-128, -146]) rivets.push(pin(x, -18, 2.2, -16.8, 16.8, .4, 18));
  const guard = band([[-178, -30], [-178, -56, 9], [-169, -65.4, 8], [-135, -64.6, 8], [-125, -59, 6], [-124.6, -28]], 14, 1.8);
  const catchBox = plate(poly([[-124, -26], [-124, -57.6, 1], [-112, -57.6, 2], [-106.4, -52, 2], [-106.4, -28]]), 10, 1, 0, 3), catchLever = plate(poly([[-117, -54], [-116, -70, 1], [-113.6, -70, 1], [-111, -58, 2], [-111, -54]]), 8, .8, 0, 2);
  G.receiver = part().add('steel', rec, guard, catchBox, catchLever, ...rivets, box(-40, 4, -22, 5, -14.6, 14.6, 1), box(-248, -231, -28, 11, -14, 14, 1.6), ...[1, -1].map(s => plate(poly([[-248, 4, .6], [-248, 7.4, .6], [-172, 7.4, .6], [-164, 4, .6]]), 1.6, .5, s * 15.4, 2))).add('dark', plate(poly([[-104, -24.6], [-104, -28], [-240, -32.6], [-240, -29.6]]), 27, .3)).done();
  G.receiver.add(mark(['АКМ 7.62×39', '1972  УВ 4178'], 38, 11, -20, -11, -16.1, true, 58));

  // ── 機匣蓋 ──（內側須高於活塞桿頂端，否則槍機後退時會穿出）
  const arch = (o: number): Pt[] => [[-15.6 - o, 6.6], [-15.8 - o, 17, 5], [-12.6 - o * .7, 31 + o, 7], [-5, 36.4 + o, 5], [5, 36.4 + o, 5], [12.6 + o * .7, 31 + o, 7], [15.8 + o, 17, 5], [15.6 + o, 6.6]];
  const hollow = alongX(poly([[-14.4, 0], [-14.6, 17, 5], [-11.4, 30, 6], [-4.4, 35.2, 4], [4.4, 35.2, 4], [11.4, 30, 6], [14.6, 17, 5], [14.4, 0]]), -260, 5, .1, 1, 12);
  const port = (g: Geo) => cut(cut(g, box(-160, 6, 0, 13, 4, 30, .3)), plate(poly([[-98, 2], [-98, 14], [-84, 29.6, 5], [-8, 29.6], [-8, 2]]), 30, 0, 18));
  const slope = (g: Geo, d: number) => cut(g, plate(poly([[-246 + d, 0], [-243.6 + d, 13], [-219 + d, 38], [-219 + d, 60], [-280, 60], [-280, 0]]), 60, 0));
  let cover = slope(alongX(poly(arch(0)), -250, -13, .8, 3, 12), 0); cover = port(cut(cover, slope(hollow, 2)));
  const ribs = [-104, -171, -206].map(x => port(cut(alongX(poly(arch(.8)), x - 3, x + 3, .8, 3, 10), hollow)));
  G.cover = part().add('steel', cover, ...ribs, box(-245, -236, 14, 20, -4.6, 4.6, 1.2)).done();

  // ── 槍機框、槍機、活塞 ──
  let carrier = alongX(poly([[-11, -4, 3], [-11.6, 13, 5], [-8, 23, 5], [8, 23, 5], [11.6, 13, 5], [11, -4, 3]]), -119, -16, 1.4, 3, 10);
  carrier = cut(carrier, box(-100, -58, -10, 3, -20, 20, 1.5));
  const handle = move(rot(lathe([[0, 5], [16, 4.4], [24, 4.2], [30, 5.4], [35, 5.8], [38, 4.6]], 28), 'y', -P / 2), -28, 8, 8);
  G.carrier = part().add('bolt', carrier, rod(-70, -37, 8, .6, 32), move(rod(-20, 197, 4.6, .4, 24), 0, GY, 0), move(lathe([[195, 6], [196, 7.3], [201, 7.3], [202, 6.4], [205, 6.4], [206, 7.3], [215, 7.3], [217, 6.6]], 32), 0, GY, 0), box(-34, -14, 15, 29, -5, 5, 2), handle).done();

  // ── 快慢機 ──
  const lever = plate(poly([[-197, -7, 8], [-190, 2, 6], [-176, -1, 4], [-150, -2.6, 4], [-98, -5.4, 1], [-89, -6.6, 2], [-88, -14, 2], [-97, -14.4, 3], [-108, -11.4, 3], [-168, -15.6, 4], [-188, -17, 7], [-197, -14, 7]]), 1.8, .5, 17.6, 2);
  G.selector = part().add('steel', lever, pin(-187, -8.4, 5, 15, 19.6, .7, 28), box(-96, -90, -14, -6.6, 17.6, 22.6, 1), plate(poly([[-172, -9, 1], [-172, -4.6, 1], [-106, -7, 1], [-106, -10.4, 1]]), 1.6, .5, 18.3, 2)).done(-187, -8.4, 0);
  G.receiver.add(mark(['АВ'], 8, 4.4, -82, -7, 16.15, false, 210), mark(['ОД'], 8, 4.4, -82, -26, 16.15, false, 210));

  G.trigger = part().add('steel', plate(poly([[-154, -28], [-160, -35, 4], [-163, -44, 7], [-158.6, -52, 7], [-149.6, -57, 1], [-151, -58.4, 1], [-161.6, -54, 7], [-166.6, -44, 6], [-165, -36, 4], [-172, -28]]), 7.4, 1.4, 0, 4)).done(-164, -28, 0);

  // ── 彈匣 ── 前後緣為照片上量得的弧線
  const B = smooth2([[-99, -18], [-98, -46], [-90, -78], [-76, -111], [-56, -142], [-30, -171], [6, -200]], 28), F = smooth2([[-44, -18], [-41, -46], [-29, -80], [-9, -110], [9, -128], [25, -141], [36, -149.6]], 28);
  const mix = (i: number, k: number): Pt => [B[i][0] + (F[i][0] - B[i][0]) * k, B[i][1] + (F[i][1] - B[i][1]) * k];
  const strip = (k0: number, k1: number, i0: number, i1: number) => { const a: Pt[] = [], b: Pt[] = []; for (let i = i0; i <= i1; i++) { a.push(mix(i, k0)); b.push(mix(i, k1)); } return poly([...a, ...b.reverse()]); };
  let mb = plate(strip(0, 1, 0, 28), 24.6, 2.6, 0, 4); mb = cut(mb, box(-95, -46, -26, -10, -8.4, 8.4, .5));
  const mr = [[.1, .16, 25], [.23, .29, 25], [.36, .42, 25], [.49, .55, 25], [.72, .8, 26]].map(([a, b, n]) => plate(strip(a, b, 5, n), 26.6, 1, 0, 3));
  const cross = [plate(strip(.12, .62, 26, 27), 26.2, .5, 0, 2), plate(strip(.7, .96, 26, 27), 26.2, .5, 0, 2)], fa = Math.atan2(50.4, 30);
  const floor = move(rot(box(-29.6, 30.4, -3.4, 1, -13.4, 13.4, 1.2), 'z', fa), 21.6, -175.6, 0);
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round762(mats); c.position.set(-98, -14.5 - i * 8.6, i ? -4 : 4); rounds.add(c); }
  G.magazine = part().add('magazine', mb, ...mr, ...cross, floor, plate(strip(-.05, .06, 5, 27), 9, .8, 0, 3), box(-46, -39.5, -31, -25, -6, 6, 1.5)).done(); G.magazine.add(rounds);

  // ── 握把與槍托 ──
  const gs = loft([[-179.4, -31, -235, -33, 13.6, 4], [-179.4, -42, -233, -41, 14, 3.4], [-180.4, -53, -228.6, -50, 14, 2.8], [-190, -62, -228.4, -60, 14, 2.6], [-195.6, -80, -234.4, -78, 14.4, 2.6], [-201, -96, -240, -96, 14.8, 2.6], [-206.4, -113, -244.6, -112, 15, 2.6], [-205, -126, -245, -120, 15.2, 2.6], [-206, -134, -238, -128, 14.6, 2.7]], 2, 6, 48);
  const checks: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 17; i++) checks.push(move(rot(box(-10.4, 10.4, -.5, .5, s > 0 ? 12.4 : -14.9, s > 0 ? 14.9 : -12.4, .3), 'z', .5), -212 - i * 1.02, -60 - i * 3.3, 0));
  G.grip = part().add('bakelite', gs, ...checks).add('steel', move(rot(rod(-136, -131.6, 4.6, .5, 20), 'z', P / 2), -220, 0, 0)).done();
  const stock = loft([[-248, 7, -248, -36.6, 15, 4], [-270, 2.6, -270, -41, 15.4, 3.4], [-300, -3.4, -300, -48.4, 16, 2.7], [-322, -5, -322, -53, 16.4, 2.5], [-334, -3.6, -334, -56, 16.8, 2.5], [-346, 1.6, -345, -59.6, 17.2, 2.5], [-360, 4.6, -360, -64, 17.8, 2.5], [-400, 6.6, -400, -75.6, 19, 2.6], [-440, 7.2, -440, -84.4, 19.6, 2.7], [-477, 6.2, -477, -92.4, 20, 2.8]], .8, 6, 52);
  const butt = plate(poly([[-476, 5, 2], [-484, 3.4, 2], [-481, -30, 40], [-482, -91.4, 2], [-476, -93, 2]]), 39, 2, 0, 3), teeth: Geo[] = []; for (let i = 0; i < 13; i++) teeth.push(box(-482.6, -479, -14 - i * 5.4, -11.4 - i * 5.4, -15, 15, .5));
  G.stock = part().add('wood', stock).add('steel', butt, ...teeth, plate(poly([[-240, 10, 2], [-240, 2], [-272, 0, 1], [-272, 5.6, 2]]), 13, 1, 0, 3), move(rot(box(-13, 13, -4, 4, -19.8, -17.6, .8), 'z', .26), -432, -66, 0), move(rot(clean(new THREE.TorusGeometry(9, 1.5, 10, 28)), 'x', .2), -434, -80, -20.5)).done();

  // ── 紅點與側軌鏡座 ── 鏡座扣在機匣左側，繞過機匣蓋上方，拆蓋清槍不受影響
  G.receiver.add(new Part(mats).add('steel', plate(poly([[-172, -13, 1], [-172, 1, 1], [-62, 1, 1], [-62, -13, 1]]), 3.4, .6, -17.6, 2), plate(poly([[-170, -10.6, .6], [-170, -1.4, .6], [-64, -1.4, .6], [-64, -10.6, .6]]), 3, .8, -20, 2), ...[-160, -117, -74].map(x => pin(x, -6, 2.6, -22.4, -18, .6, 20))).done());
  let arm = alongX(poly([[27, -15, 1.5], [27, 28, 8], [13.5, 47.6, 6], [-11, 47.6, 2], [-11, 41.4, 1.5], [9, 41.4, 5], [20.4, 26, 6], [20.4, 2, 1], [22.6, 0, .5], [22.6, -12, .5], [20.4, -13.6, .5], [20.4, -15, .8]]), -146, -58, 1, 3, 10);
  arm = cut(arm, plate(poly([[-122, 6, 5], [-126, 30, 5], [-78, 30, 5], [-82, 6, 5]]), 30, 0, -26, 6));
  const screws = () => [rot(rod(-9, 9, 5, .8, 24), 'y', P / 2).translate(-132, -6, -27) as Geo, plate(poly([[-136, -4, 3], [-128, -4, 3], [-100, -9, 3], [-100, -13, 2], [-130, -11, 3]]), 3.4, .8, -30.4, 2)];
  G.dot = tubeDot(mats, 70, [arm, box(-120, -80, 46, 54, -11, 11, 2)], screws());
  // 全像瞄具：同一副側軌鏡座，上面多一段導軌
  const rail = [box(-146, -58, 46.6, HY - 5, -8, 8, .6), cut(alongX(poly([[-8, HY - 5.4, .3], [-10.6, HY - 3.4, .5], [-10.6, HY - 1.6, .5], [-8.6, HY, .4], [8.6, HY, .4], [10.6, HY - 1.6, .5], [10.6, HY - 3.4, .5], [8, HY - 5.4, .3]]), -146, -58, .5, 2), merge([0, 1, 2, 3, 4, 5, 6, 7].map(i => box(-142 + i * 10, -136.8 + i * 10, HY - 3, HY + 2, -14, 14, 0))))];
  G.holo = new THREE.Group(); G.holo.add(new Part(mats).add('anodized', arm.clone(), ...rail).add('steel', ...screws()).done(), holo(mats, -132, HY));

  // ── 組合 ──
  const pose = newPose(); pose.optic = 'dot'; const a = assemble(INFO, G, 398, [-50, 14, 20]);
  const update = () => {
    a.place(pose.explode); G.carrier.position.x -= pose.bolt * 108 * (1 - pose.explode); G.trigger.rotation.z = -pose.trigger * .2;
    G.selector.rotation.z = pose.mode === 0 ? .06 : pose.mode === 2 ? -.05 : -.17; // 向下撥：先全自動，再單發
    G.magazine.position.x += pose.mag * 60; G.magazine.position.y -= pose.mag * 270; G.magazine.rotation.z = Math.min(pose.mag * 3, 1) * .3; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds); showSight(G, pose.optic);
  };
  update();
  return { spec: AKM, root: a.root, parts: G, info: INFO, mats, muzzle: a.muzzle, port: a.port, pose, update, round: live => round762(mats, live), options: {},
    show: { scale: 1, center: [-45, -55], round: [130, -190] }, view: { eye: p => p.optic === 'holo' ? -.36 : p.optic ? -.385 : -.46, sight: p => p.optic === 'holo' ? (HY + 36) / 1000 : p.optic ? .070 : AKM.sightHeight, hip: [.08, .075, .05], flip: 0 } };
}
