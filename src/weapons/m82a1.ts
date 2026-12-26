import * as THREE from 'three';
import { M82A1 } from '../data/weapons';
import { alongX, box, circle, cut, lathe, move, pin, plate, poly, rail, rod, rot, slot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round50bmg, sym, type Gun, type PartInfo } from './kit';

/** Barrett M82A1：原點在上機匣前段的槍管軸線。槍管 737 mm、全長 1448 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '737 mm，擊發時後退，分散後座', explode: [260, 40, 0] },
  brake: { name: '箭頭形制退器', note: '兩段側向開口，約減少 70% 後座', explode: [330, 40, 0] },
  upper: { name: '上機匣', note: '鋼板沖壓，前段有散熱孔', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '三凸筍迴轉閉鎖', explode: [-60, 110, 0] },
  scope: { name: '10 倍瞄準鏡', note: '密位點分劃', explode: [0, 190, 0] },
  lower: { name: '下機匣', note: '鋼板沖壓焊接', explode: [0, -100, 0] },
  bipod: { name: '兩腳架', note: '向後收折', explode: [180, -110, 0] },
  trigger: { name: '扳機', note: '單發', explode: [60, -200, 0] },
  grip: { name: '握把', note: '聚合物', explode: [-10, -190, 0] },
  magazine: { name: '10 發彈匣', note: '.50 BMG，雙排', explode: [60, -240, 0] },
  pad: { name: '槍托墊', note: '橡膠', explode: [-120, -100, 0] },
};
const P = Math.PI, TRAVEL = 150;

export function buildM82A1(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x272829); mats.steel.roughness = .52; mats.anodized.roughness = .5;

  // ── 槍管 ── 前段有縱向溝槽
  let brl = lathe([[-90, 22], [-30, 22], [0, 17.6], [230, 17], [240, 15.6], [620, 14], [647, 13.4]], 48);
  const fl: Geo[] = []; for (let i = 0; i < 6; i++) fl.push(rot(move(rod(262, 590, 4.4, 2, 16), 0, 18.4, 0), 'x', i * P / 3)); brl = cut(brl, ...fl);
  G.barrel = part().add('steel', brl).done();

  // ── 制退器 ── 先畫俯視輪廓 (x, z)，再轉成水平板
  const top = poly([[612, 15, 3], [630, 17, 3], [634, 36, 3], [645, 39, 2], [662, 20, 3], [664, 33, 3], [674, 35, 2], [690, 14, 4], [690, -14, 4], [674, -35, 2], [664, -33, 3], [662, -20, 3], [645, -39, 2], [634, -36, 3], [630, -17, 3], [612, -15, 3]]);
  let brake = rot(plate(top, 38, 3, 0, 5), 'x', P / 2); brake = cut(brake, rod(600, 700, 7.4, .1, 32)); brake = cut(brake, rod(684, 700, 11, 3, 32));
  for (const s of [1, -1]) for (const x of [643, 671]) brake = cut(brake, move(rot(box(-4.6, 4.6, -12, 12, -26, 26, 1.2), 'y', s * .72), x - 5, 0, s * 25));
  G.brake = part().add('steel', brake, ...[620, 626].map(x => pin(x, -12, 3, -17.6, 17.6, .6))).add('dark', rod(615, 684, 7.3, .1, 24)).done();

  // ── 上機匣 ──
  const sec = (o: number) => sym([[22 - o, -24, 2], [24 - o, -18, 3], [24 - o, 14 - o * .5, 6], [15 - o * .7, 29 - o, 4]]);
  let up = alongX(sec(0), -560, 214, 1.6, 3, 8); up = cut(up, alongX(sec(2.2), -550, 230, .1, 1, 8));
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) up = cut(up, plate(slot(34 + i * 37, -3, 25, 15), 12, 0, s * 23)); // 前段散熱孔
  up = cut(up, plate(poly([[-236, -10, 4], [-236, 14, 4], [-96, 14, 4], [-96, -10, 4]]), 24, 0, 22)); // 拋殼口
  up = cut(up, plate(poly([[-352, -5.5, 4], [-352, 7.5, 4], [-240, 7.5], [-240, -5.5]]), 24, 0, 22)); // 拉柄滑槽
  const ring = cut(alongX(sym([[21, -23, 3], [23, -16, 4], [23, 13, 6], [14, 26, 4]]), 196, 216, 1.4, 3), rod(180, 230, 17.2, .1, 36));
  const rib = [1, -1].map(s => plate(poly([[-540, -8, 2], [-540, -13, 2], [-262, -13, 2], [-262, -8, 2]]), 2.6, 1, s * 24, 3));
  G.upper = part().add('steel', up, ring, ...rib, ...[-520, -300, -60, 10].map(x => pin(x, -18, 3.2, -25.4, 25.4, .7)), move(rail(-440, 100), 0, 38, 0)).done();
  G.upper.add(mark(['BARRETT FIREARMS', 'MODEL 82A1   CAL .50'], 100, 17, -120, 2, -24.2, true, 40));

  // ── 槍機組 ──
  const lugs = [0, 1, 2].map(i => rot(box(-104, -91, 12, 17.4, -5, 5, .8), 'x', i * P * 2 / 3 + P / 3));
  const handle = [box(-196, -176, -4, 6, 18, 34, 1.6), move(rot(rod(30, 66, 7.4, 2, 28), 'y', -P / 2), -186, 1, 0)];
  G.bolt = part().add('bolt', alongX(sym([[19, -20, 3], [20.6, -10, 3], [20.6, 10, 5], [12, 24, 4]]), -400, -150, 2, 3, 8), rod(-152, -91, 14, 1, 40), ...lugs).add('steel', ...handle).done();

  // ── 瞄準鏡 ── 管軸 y=80
  let tube = lathe([[-452, 19], [-450, 21], [-392, 21], [-376, 15], [-268, 15], [-266, 17], [-232, 17], [-230, 15], [-170, 15], [-150, 28], [-70, 28.6], [-68, 27.6]], 56);
  tube = cut(cut(tube, rod(-90, -60, 25.6, .1, 48)), rod(-460, -440, 17.6, .1, 44)); const Y = (g: Geo) => move(g, 0, 80, 0);
  const turret = [move(rot(lathe([[14, 12.6], [22, 12.6], [23, 11.6], [34, 11.6], [35, 10.6]], 36), 'z', P / 2), -249, 0, 0), move(rot(lathe([[14, 11.6], [22, 11.6], [23, 10.8], [32, 10.8], [33, 9.8]], 36), 'y', -P / 2), -249, 0, 0)];
  const mounts = [-344, -196].flatMap(x => [Y(cut(rod(x - 11, x + 11, 18.6, 1, 44), rod(x - 20, x + 20, 14.9, .1, 40))), box(x - 11, x + 11, 34, 64, -11, 11, 2), box(x - 9, x + 9, 31, 41, -15, 15, 1.6), ...[1, -1].map(s => box(x - 11, x + 11, 76, 84, s > 0 ? 17 : -24, s > 0 ? 24 : -17, 1.6)), move(pin(x, 36, 5, 14, 22, 1, 20), 0, 0, 0)]);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1a1030, roughness: .04, metalness: .2, clearcoat: 1, iridescence: .7, iridescenceIOR: 1.6 });
  G.scope = part().add('anodized', Y(tube), ...turret.map(Y), Y(alongX(holed(circle(21.8), new THREE.Path(circle(20.8).getPoints(40))), -412, -398, .4, 1, 24))).add('steel', ...mounts).done();
  for (const [x, r, d] of [[-88, 25.5, 1], [-441.5, 17.5, -1]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), glass); m.position.set(x, 80, 0); m.rotation.y = d * P / 2; G.scope.add(m); }

  // ── 下機匣 ──
  let low = plate(poly([[60, -23, 2], [60, -40, 5], [-30, -62, 6], [-268, -62, 5], [-300, -66, 6], [-452, -66, 10], [-480, -56, 16], [-560, -64, 30], [-690, -112, 12], [-738, -118, 5], [-738, 14, 6], [-700, 20, 14], [-558, 20, 3], [-558, -23, 1]]), 45, 3, 0, 4);
  low = cut(low, box(-250, -86, -80, -18, -17.4, 17.4, 2)); low = cut(low, box(-548, 50, -58, -10, -19, 19, 2));
  for (const s of [1, -1]) low = cut(low, plate(poly([[-590, -18, 8], [-590, -56, 10], [-690, -90, 10], [-716, -88, 8], [-716, -18, 8]]), 4, 1, s * 22.6, 2));
  const guard = plate(poly([[-338, -62], [-339, -92, 9], [-348, -103, 8], [-396, -103, 9], [-410, -86, 6], [-410, -62], [-405, -62], [-404, -84, 6], [-394, -98, 7], [-350, -98, 7], [-344, -90, 7], [-343, -62]]), 18, 1.4, 0, 3);
  G.lower = part().add('steel', low, guard, pin(40, -31, 5, -25, 25, 1), pin(-500, -40, 5, -25, 25, 1), pin(-420, -56, 5.6, -26, -20, .8), plate(poly([[-425, -51, 3], [-425, -60, 3], [-396, -58, 2], [-396, -53, 2]]), 3, .8, -26, 2), plate(poly([[-266, -60], [-266, -80, 3], [-272, -98, 3], [-277, -97, 3], [-273, -78, 3], [-273, -60]]), 20, 1.2, 0, 3)).done();

  // ── 兩腳架 ──
  const legs = [1, -1].flatMap(s => [move(rod(-70, 200, 7.4, 1, 28), 0, -52, s * 26), move(rod(-150, -60, 5.4, .8, 24), 0, -52, s * 26), move(lathe([[-168, 4], [-152, 11], [-148, 11], [-147, 6]], 28), 0, -52, s * 26)]);
  G.bipod = part().add('steel', ...legs, box(182, 212, -60, -22, -31, 31, 4)).done();

  G.trigger = part().add('steel', plate(poly([[-366, -62], [-367, -74, 6], [-373, -83, 6], [-367, -95, 2], [-371, -96.6, 2], [-380, -83, 7], [-377, -70, 5], [-379, -62]]), 10, 2, 0, 4)).done(-372, -60, 0);
  const grip = cut(plate(poly([[-402, -46, 2], [-406, -70, 12], [-414, -96, 16], [-424, -136, 14], [-430, -164, 6], [-470, -158, 8], [-465, -134, 14], [-457, -102, 24], [-450, -80, 16], [-466, -62, 8], [-468, -46, 2]]), 33, 10, 0, 8, 5, 12), box(-500, -380, -64, 0, -30, 30, .1));
  const gr: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 12; i++) gr.push(box(-455 - i * .9, -430 - i * .9, -108 - i * 4, -106.4 - i * 4, s > 0 ? 15.9 : -17.3, s > 0 ? 17.3 : -15.9, .4));
  G.grip = part().add('polymer', grip, ...gr).done();

  // ── 彈匣 ──
  let mb = plate(poly([[-246, -26, 3], [-246, -172, 4], [-92, -166, 4], [-92, -26, 3]]), 33, 2.6, 0, 4); mb = cut(mb, box(-240, -98, -44, -10, -13, 13, 1));
  const mr = [1, -1].flatMap(s => [-212, -170, -128].map(x => plate(poly([[x - 6, -76, 4], [x - 6, -160, 4], [x + 6, -159, 4], [x + 6, -76, 4]]), 3, 1.2, s * 16.6, 3)));
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round50bmg(mats); c.position.set(-238, -32 - i * 17, i ? -5 : 5); rounds.add(c); }
  G.magazine = part().add('steel', mb, ...mr, move(rot(box(-80, 80, -5, 1, -18.4, 18.4, 1.6), 'z', .039), -169, -169, 0)).done(); G.magazine.add(rounds);

  const pg: Geo[] = []; for (let i = 0; i < 12; i++) pg.push(box(-760, -756.4, -2 - i * 9, 1.4 - i * 9, -18, 18, .8));
  G.pad = part().add('rubber', cut(plate(poly([[-736, 15, 5], [-736, -120, 5], [-758, -119, 6], [-756, -50, 60], [-758, 14, 6]]), 44, 4, 0, 5), ...pg)).done();

  const pose = newPose(), a = assemble(INFO, G, 700, [-166, 2, 26]);
  const update = () => {
    a.place(pose.explode); const b = pose.bolt * (1 - pose.explode), rec = Math.min(b * 4, 1) * 25 * (pose.charge > .02 ? 0 : 1);
    G.bolt.position.x -= b * TRAVEL; G.barrel.position.x -= rec; G.brake.position.x -= rec; // 槍管隨擊發短行程後退
    G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.y -= pose.mag * 300; G.magazine.position.x += pose.mag * 40; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: M82A1, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round50bmg(mats, live), options: {},
    show: { scale: .57, center: [-22, -35], round: [180, -190] }, view: { eye: () => -.53, hip: [.1, .06, .02], flip: 0, flash: 2 } };
}
