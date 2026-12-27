import * as THREE from 'three';
import { M82A1 } from '../data/weapons';
import { alongX, band, box, circle, cut, lathe, loft, wire, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round50bmg, sym, type Gun, type PartInfo } from './kit';

/** Barrett M82A1：依正側面照描出輪廓。原點為槍管軸線；槍管 737 mm、全長 1448 mm，腳架展開。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '737 mm，擊發時後退，分散後座', explode: [260, 40, 0] },
  brake: { name: '箭頭形制退器', note: '兩段側向開口，約減少 70% 後座', explode: [330, 40, 0] },
  upper: { name: '上機匣', note: '鋼板沖壓，前段有散熱孔', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '三凸筍迴轉閉鎖', explode: [-60, 110, 0] },
  scope: { name: '10 倍瞄準鏡', note: '密位點分劃', explode: [0, 190, 0] },
  lower: { name: '下機匣', note: '鋼板沖壓焊接', explode: [0, -100, 0] },
  bipod: { name: '兩腳架', note: '展開狀態，腳板可插地', explode: [180, -110, 0] },
  trigger: { name: '扳機', note: '單發', explode: [60, -200, 0] },
  grip: { name: '握把', note: '聚合物', explode: [-10, -190, 0] },
  magazine: { name: '10 發彈匣', note: '.50 BMG，雙排', explode: [60, -240, 0] },
  pad: { name: '托底墊', note: '橡膠', explode: [-120, -100, 0] },
};
const P = Math.PI, TRAVEL = 150;

export function buildM82A1(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x343635); mats.steel.roughness = .56; mats.steel.metalness = .6; mats.bolt.color.set(0x38383a); mats.anodized.roughness = .5;

  // ── 槍管 ── 出機匣後有縱向溝槽
  let brl = lathe([[-150, 19], [-90, 19], [-70, 11.6], [180, 11.6], [186, 15.4], [203, 15.4], [236, 14.4], [240, 13.6], [584, 12.6], [600, 12.6]], 48);
  const fl: Geo[] = []; for (let i = 0; i < 6; i++) fl.push(rot(move(rod(250, 560, 3.6, 2, 16), 0, 15.2, 0), 'x', i * P / 3)); brl = cut(brl, ...fl);
  G.barrel = part().add('steel', brl).done();

  // ── 制退器 ── 先畫俯視輪廓 (x, z)，再轉成水平板；兩段側向方窗
  const top = poly([[594, 15, 3], [600, 18, 2], [612, 34, 3], [627, 40, 2], [632, 24, 3], [646, 36, 3], [661, 40, 2], [666, 24, 3], [689, 15, 3], [689, -15, 3], [666, -24, 3], [661, -40, 2], [646, -36, 3], [632, -24, 3], [627, -40, 2], [612, -34, 3], [600, -18, 2], [594, -15, 3]]);
  let brake = rot(plate(top, 44, 3, 0, 5), 'x', P / 2); brake = cut(brake, rod(560, 720, 7.4, .1, 32));
  for (const x of [600, 634]) brake = cut(brake, plate(poly([[x, -17.6, 2], [x, 13, 2], [x + 27, 13, 2], [x + 27, -17.6, 2]]), 100, 0));
  G.brake = part().add('steel', brake, ...[670, 680].map(x => pin(x, 14, 2.6, -22, 22, .6, 6))).add('dark', rod(664, 684, 7.3, .1, 24)).done();

  // ── 上機匣 ── 沖壓鋼板，側面中段有折線
  const sec = (o: number) => sym([[24 - o, -12, 1], [24 - o, 0, 2], [21 - o, 20, 5], [16 - o, 28 - o, 4]]);
  let up = alongX(sec(0), -726, 202, 1.2, 3, 8); up = cut(up, alongX(sec(2.2), -716, 230, .1, 1, 8));
  const vents = (y: number, h: number) => [-51, -21, 8, 38, 67, 97, 127, 156].map(x => plate(slot(x, y, 22, h), 90, 0));
  up = cut(up, ...vents(10.5, 11));
  up = cut(up, plate(poly([[-421, -20], [-421, 3, 3], [-360, 3, 6], [-332, 14, 6], [-165, 14, 4], [-165, -20]]), 20, 0, 22)); // 右側槍機長開口
  const ringF = cut(alongX(sym([[22, -12, 2], [22, 0, 3], [19, 20, 5], [14, 26, 4]]), 190, 200, 1, 2), rod(180, 230, 16.6, .1, 40));
  const fold = [loft([[131, 26, 131, 34, 9, 4], [150, 26, 150, 38, 9, 4], [188, 26, 188, 36, 7, 4]], 1.4, 4, 32), box(140, 176, 36, 39.4, -3.4, 3.4, 1), box(-431, -386, 26, 33, -13, 13, 1.6), plate(poly([[-428, 30], [-428, 44, 8], [-420, 53, 8], [-411, 50, 6], [-406, 40, 3], [-406, 30]]), 22, 2, 0, 3), pin(-419, 42, 7, -14.6, 14.6, 1), move(rod(-410, -372, 2.6, .5, 16), 0, 46.6, 0), move(rod(-376, -371, 4.6, .8, 20), 0, 46.6, 0), box(-118, -80, 26, 36.6, -9, 9, 1.6), pin(-108, 34, 3, -10.6, 10.6, .6), wire([[-84, 34, 0], [-68, 33.4, 0], [-64, 28, 0], [-64, 24, 0]], 2.4, 30), pin(144, 31, 3.4, -11, 11, .7)];
  G.upper = part().add('steel', up, ringF, ...fold, ...[1, -1].flatMap(q => [plate(poly([[-712, -3, 1], [-712, 1.4, 1], [-430, 1.4, 1], [-430, -3, 1]]), 1.6, .7, q * 24, 2)])).done();
  G.upper.add(mark(['BARRETT FIREARMS MFG INC', 'MURFREESBORO, TENN. U.S.A.', 'CAL .50   MODEL 82A1'], 100, 18, -300, 10, -23.9, true, 40));

  // ── 槍機組 ── 拉柄在右側長開口內滑動
  const carrier = alongX(sym([[15, -10, 3], [19, -2, 4], [17, 14, 6], [10, 22, 5]]), -322, -170, 2, 3, 10);
  G.bolt = part().add('bolt', carrier, rod(-172, -153, 13, 1, 36)).add('steel', box(-196, -174, -8, 4, 16, 32, 2), wire([[-185, 0, 31], [-184, -10, 36], [-181, -33, 38]], 5, 30)).done();

  // ── 瞄準鏡 ── 軸高 82
  const S = 82, tube = cut(lathe([[-455, 18.6], [-453, 20.4], [-436, 20.4], [-434.6, 19.4], [-433, 20.4], [-398, 20.4], [-384, 15], [-330, 15], [-326, 17.6], [-270, 17.6], [-266, 14], [-240, 14.4], [-204, 23.6], [-186, 27], [-138, 28.4], [-136, 29.6], [-114, 29.6], [-112, 28.4]], 60), rod(-150, -90, 26.4, .6, 48), rod(-480, -448, 17, .6, 40));
  const glass = [move(lathe([[-146, 26.6], [-141, 26.2], [-139, 16], [-138, 1]], 36), 0, S, 0), move(lathe([[-452, 1], [-450.6, 10], [-448, 17.2], [-445, 17.2]], 32), 0, S, 0)];
  const turret = [move(rot(lathe([[14, 12], [21, 12], [22, 14.6], [40, 14.6], [42, 13.2]], 32), 'z', P / 2), -297, S, 0), move(rot(lathe([[14, 12], [20, 12], [21, 14], [34, 14], [36, 12.8]], 32), 'y', -P / 2), -297, S, 0)];
  const rings = [-346, -237].flatMap(x => [cut(move(rod(x - 9, x + 9, 18.6, 1.4, 40), 0, S, 0), move(rod(x - 20, x + 20, x < -300 ? 14.8 : 13.8, .1, 36), 0, S, 0)), box(x - 9, x + 9, 48, 66, -11, 11, 2), ...[1, -1].map(q => pin(x, S, 4, q > 0 ? 20 : -25, q > 0 ? 25 : -20, .8, 6))]);
  const mount = cut(plate(poly([[-362, 27, 2], [-362, 50, 3], [-219, 50, 3], [-219, 27, 2]]), 24, 1.4, 0, 2), ...[-338, -302, -266].map(x => plate(slot(x + 8, 37, 26, 9), 40, 0)));
  G.scope = part().add('anodized', move(tube, 0, S, 0), ...turret, ...rings, mount, box(-338, -245, 48, 55, -8, 8, 1)).done();
  for (const g of glass) { const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: 0x182430, roughness: .06, metalness: .4, clearcoat: 1, iridescence: .5 })); G.scope.add(m); }

  // ── 下機匣 ── 前段槽形、中段彈匣井、後段鏤空槍托
  let lo = alongX(sym([[21.6, -30, 3], [23, -24, 2], [23, -11, .6]]), -728, 200, 1, 2, 6); lo = cut(lo, alongX(sym([[19, -27.6, 2], [20.6, -23, 2], [20.6, 0, .4]]), -720, 230, .1, 1, 6));
  lo = cut(lo, ...vents(-20.5, 7)); lo = cut(lo, box(-331, -179, -50, -14, -19, 19, .5)); lo = cut(lo, plate(poly([[-421, -14], [-421, 5], [-165, 5], [-165, -14]]), 20, 0, 24));
  const wellO = poly([[-343, -14, 2], [-142, -17, 2], [-150, -31, 4], [-160, -55, 3], [-172, -58, 3], [-328, -88, 3], [-343, -90, 2]]);
  const well = cut(plate(wellO, 52, 2, 0, 3), plate(poly([[-332, 20], [-332, -120], [-179, -120], [-179, 20]]), 38, 0));
  const wellR = cut(well, rod(-200, -130, 20, .1, 40));
  const ribW = [1, -1].flatMap(q => [plate(poly([[-334, -27, 4], [-332, -76, 6], [-178, -48, 5], [-170, -27, 4]]), 2.4, 1, q * 26, 2)]);
  const fcg = plate(poly([[-464, -28], [-432, -60, 3], [-338, -60, 2], [-338, -28]]), 34, 2, 0, 3);
  const guard = band([[-395, -58], [-393.4, -88, 5], [-383, -95, 6], [-367, -95, 8], [-348, -87, 6], [-339, -84]], 14, 3.6);
  const frame = cut(plate(poly([[-712, -9], [-728, -9], [-728, -105, 4], [-708, -105, 3], [-604, -92, 5], [-573, -30, 4], [-573, -9]]), 30, 2.4, 0, 3), plate(poly([[-709.6, -29.6, 1], [-709.6, -76, 5], [-606, -61, 8], [-588, -29.6, 2]]), 60, 0));
  const lug = [box(-112, -78, -42, -28, -9, 9, 2)];
  const handle = [wire([[-66, -26, 0], [-65, -40, 0], [-65, -60, 0], [-70, -71, 0], [-84, -73, 0]], 4.8, 50), loft([[-78, -61, -78, -83, 11, 2], [-92, -60, -92, -86, 13, 2], [-108, -63, -108, -84, 12, 2], [-124, -60, -124, -87, 13.4, 2], [-140, -63, -140, -84, 12, 2], [-156, -60, -156, -87, 13.4, 2], [-172, -61, -172, -84, 12, 2], [-180, -60, -180, -86, 12.6, 2]], 3, 5, 36)];
  G.lower = part().add('steel', lo, wellR, ...ribW, cut(fcg, box(-384, -356, -70, -20, -5.4, 5.4, .3)), guard, frame, ...lug, handle[0], pin(196, -22, 7, -25, 25, 1.4), pin(-406, -43, 4.4, -18.4, 18.4, .8), pin(-352, -43, 4.4, -18.4, 18.4, .8), box(-343, -333, -106, -88, -10, 10, 1.6), move(rot(lathe([[17, 6], [22, 6], [23, 8], [30, 8], [31, 6]], 24), 'y', P / 2), -426, -44, 0)).add('polymer', handle[1]).done();

  // ── 兩腳架 ── 向前下方展開
  const leg = [1, -1].flatMap(q => {
    const T = (g: Geo) => move(rot(g, 'x', -q * .3), 0, -28, q * 20);
    const side = (x0: number, x1: number, y1: number, k: number) => plate(poly([[x0, -20, 2], [x0 + k, y1, 3], [x1 + k, y1, 3], [x1, -20, 2]]), 2.4, .6, q * 4.4, 2);
    let a = side(69, 83, -222, 0), c = side(93, 107, -206, 3);
    a = cut(a, ...[...Array(13)].map((_, i) => plate(circle(3.3, 76, -34 - i * 14.6), 30, 0))); c = cut(c, ...[...Array(12)].map((_, i) => plate(circle(3.3, 100.4 + i * .22, -34 - i * 14.6), 30, 0)));
    return [T(a), T(c), T(rot(rod(-276, 6, 5.4, .8, 24), 'z', P / 2).translate(88, 0, 0)), T(box(72, 104, -34, 4, -7, 7, 2)), T(box(68, 109, -214, -204, -5, 5, 1)), T(box(100, 122, -200, -194, -2, 2, .8)), T(box(62, 113, -288, -279, -13, 13, 3)), T(rod(80, 96, 7, 1, 20).translate(0, -274, 0))];
  });
  G.bipod = part().add('steel', box(70, 106, -44, -26, -27, 27, 3), pin(88, -36, 6, -32, 32, 1.2), ...leg).done();

  // ── 扳機、握把 ──
  G.trigger = part().add('steel', plate(poly([[-360, -56], [-365, -68, 6], [-368, -76, 6], [-364, -87, 1], [-367, -88, 1], [-375, -79, 6], [-377, -68, 5], [-377, -56]]), 9, 1.8, 0, 4)).done(-369, -58, 0);
  G.grip = part().add('polymer', loft([[-396, -56, -432, -56, 15, 4], [-394, -72, -432, -70, 15.4, 3], [-395, -88, -449, -86, 15.4, 2.8], [-403, -101, -458, -98, 16, 2.7], [-402, -114, -467, -109, 16.4, 2.7], [-413, -126, -476, -123, 16.6, 2.7], [-424, -146, -484, -138, 16.6, 2.7], [-430, -160, -486, -149, 16, 2.8]], 2, 6, 48)).done();

  // ── 彈匣 ──
  let mb = plate(poly([[-328, -15, 1], [-328, -166, 3], [-183, -145, 3], [-183, -15, 1]]), 36, 2, 0, 3); mb = cut(mb, box(-324, -187, -34, 0, -13, 13, 1));
  const mr = [1, -1].flatMap(q => [-300, -262, -224].map(x => plate(poly([[x - 4, -92, 2], [x - 4, -152, 2], [x + 4, -150, 2], [x + 4, -86, 2]]), 2.2, 1, q * 18, 2)));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round50bmg(mats); c.position.set(-323, -22 - i * 17, i ? -6.4 : 6.4); rounds.add(c); }
  G.magazine = part().add('magazine', mb, ...mr, move(rot(box(-72.6, 72.6, -4, 1.4, -18.6, 18.6, 1.4), 'z', .144), -255.6, -152.6, 0)).done(); G.magazine.add(rounds);

  // ── 托底墊 ──
  G.pad = part().add('rubber', cut(plate(poly([[-722, 27, 3], [-746, 26, 6], [-757.6, 9, 5], [-750, -22, 20], [-745, -56, 20], [-751, -90, 10], [-746, -103, 5], [-722, -103, 3]]), 46, 6, 0, 5, 5, 10), ...[0, 1, 2, 3, 4, 5, 6].map(i => plate(slot(-737, 8 - i * 16, 12, 6), 80, 0)))).add('steel', box(-729, -720, -104, 26, -22, 22, 1.4)).done();

  const pose = newPose(), a = assemble(INFO, G, 690, [-240, 2, 27]);
  const update = () => {
    a.place(pose.explode); const b = pose.bolt * (1 - pose.explode), rec = Math.min(b * 4, 1) * 25 * (pose.charge > .02 ? 0 : 1);
    G.bolt.position.x -= b * TRAVEL; G.barrel.position.x -= rec; G.brake.position.x -= rec; // 槍管隨擊發短行程後退
    G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.y -= pose.mag * 300; G.magazine.position.x += Math.max(0, pose.mag - .3) * 60; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: M82A1, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round50bmg(mats, live), options: {},
    show: { scale: .57, center: [-34, -75], round: [210, -200] }, view: { eye: () => -.54, hip: [.1, .06, .02], flip: 0 } };
}
