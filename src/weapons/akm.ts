import * as THREE from 'three';
import { AKM } from '../data/weapons';
import { alongX, box, circle, clean, cut, lathe, merge, move, pin, plate, poly, rod, rot, slot, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round762, type Gun, type PartInfo } from './kit';

/** AKM：原點在機匣前緣的槍管軸線。槍管 415 mm、全長 880 mm、瞄準基線 378 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管與斜切式防跳器', note: '415 mm，斜切口朝右上，把槍口往左下壓', explode: [205, 0, 0] },
  frontSight: { name: '準星座', note: '準星有弧形護翼', explode: [205, 72, 0] },
  gasBlock: { name: '導氣座與通條', note: '長行程活塞導氣，洩氣孔環狀排列', explode: [205, -58, 0] },
  gasTube: { name: '導氣管與上護木', note: '樺木層板', explode: [95, 98, 0] },
  handguard: { name: '下護木', note: '樺木層板，兩側有握持隆起', explode: [95, -58, 0] },
  rearSight: { name: '表尺照門', note: 'U 形缺口，刻度 100–1000 m', explode: [15, 72, 0] },
  cover: { name: '機匣蓋', note: '沖壓鋼板，附橫向加強筋', explode: [-40, 125, 0] },
  carrier: { name: '槍機框與活塞', note: '活塞與槍機框連成一體', explode: [-55, 62, 0] },
  receiver: { name: '沖壓機匣', note: '1 mm 鋼板鉚接', explode: [0, 0, 0] },
  selector: { name: '快慢機兼保險', note: '上為保險，中為全自動，下為單發', explode: [0, 0, 60] },
  trigger: { name: '扳機', note: '單發與全自動擊發組', explode: [0, -62, 0] },
  magazine: { name: '30 發彈匣', note: '7.62×39 mm，沖壓鋼製', explode: [35, -105, 0] },
  grip: { name: '電木握把', note: '酚醛樹脂，紅褐色', explode: [-25, -82, 0] },
  stock: { name: '木質槍托', note: '樺木層板，鋼製托底板', explode: [-120, 0, 0] },
};
const P = Math.PI;

export function buildAKM(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x26262a); mats.steel.roughness = .4; mats.magazine.color.set(0x2a2b2e);

  // ── 槍管與防跳器 ──
  const barrel = cut(lathe([[-36, 11], [44, 11], [46, 8.8], [200, 8.4], [236, 7.5], [340, 7.4], [372, 7.4], [380, 7]], 44), rod(340, 420, 3.95, .1, 20));
  let brake = lathe([[366, 9.6], [367.5, 11.2], [400, 11.2], [402, 11]], 44);
  brake = cut(brake, rod(378, 420, 6.6, .2, 28));
  brake = cut(brake, move(rot(box(-2, 60, -40, 40, -40, 40, .1), 'z', -.62), 392.8, 3, 0));
  brake = rot(brake, 'x', .45); // 斜切口朝右上，約一點鐘方向
  G.barrel = part().add('steel', barrel, brake, ...[0, 1, 2, 3].map(i => rot(box(366, 371, 10.4, 11.8, -1.3, 1.3, .3), 'x', i * P / 2 + .4))).add('dark', rod(355, 379, 3.95, .1, 16)).done();

  // ── 準星座 ──
  const tower = plate(poly([[341, -6], [341, 9, 3], [349, 17, 5], [351, 36, 3], [365, 36, 3], [367, 17, 5], [373, 9, 3], [373, -17, 2], [366, -18, 2], [362, -11, 3], [345, -11, 3]]), 11, 1.4, 0, 3);
  let ring = alongX(holed(circle(10.4, 0, 45.5), new THREE.Path(circle(7.6, 0, 45.5).getPoints(20))), 351.5, 364.5, .8, 2, 14);
  ring = cut(ring, box(340, 376, 48, 62, -4.2, 4.2, .3));
  G.frontSight = part().add('steel', tower, ring, rod(341, 373, 11.2, .8, 40), move(rot(rod(33, 39, 3.6, .4, 20), 'z', P / 2), 358, 0, 0), move(rot(rod(38, 47, 1.05, .15, 12), 'z', P / 2), 358, 0, 0), pin(346, -8.6, 1.5, -8.4, 8.4, .3), pin(368, -8.6, 1.5, -8.4, 8.4, .3)).done();

  // ── 導氣座、通條、刺刀座 ──
  const gb = plate(poly([[200, -10], [198, 14, 3], [198, 33, 3], [214, 33, 4], [226, 24, 5], [234, 9, 4], [234, -10, 2]]), 17, 1.8, 0, 3);
  // AKM 的洩氣孔在導氣座前段環狀排列；AK-47 才是排在導氣管側面
  const ports = [0, 1, 2, 3].map(i => move(rot(rot(rod(-20, 20, 2, .1, 16), 'z', P / 2), 'x', (i + .5) * P / 4), 203, 23, 0));
  const collar = cut(move(rod(195, 211, 11, 1, 40), 0, 23, 0), ...ports);
  G.gasBlock = part().add('steel', gb, collar, rod(202, 234, 11.4, .8, 40), plate(poly([[206, -8], [207, -21, 2], [217, -21, 2], [219, -8]]), 9, .8),
    move(rot(clean(new THREE.TorusGeometry(8, 1.5, 10, 28)), 'x', .25), 212, -20, -9), pin(207, -8.8, 1.5, -9.4, 9.4, .3), pin(228, -8.8, 1.5, -9.4, 9.4, .3))
    .add('bolt', move(rod(30, 384, 2.6, .5, 18), 0, -13.6, 0), move(rod(380, 389, 3.3, .6, 18), 0, -13.6, 0)).done();

  // ── 導氣管與上護木 ──
  const tube = move(rod(38, 200, 8.6, .5, 36), 0, 23, 0);
  const upper = alongX(poly([[-17.5, 9.5, 1.5], [-18.6, 20, 7], [-13, 35, 10], [0, 38.5, 12], [13, 35, 10], [18.6, 20, 7], [17.5, 9.5, 1.5]]), 48, 166, 3, 4, 12);
  G.gasTube = part().add('steel', tube, alongX(poly([[-17, 10, 2], [-17.4, 21, 7], [-12, 34, 9], [12, 34, 9], [17.4, 21, 7], [17, 10, 2]]), 165, 173, .8, 2, 10), alongX(poly([[-16, 10, 2], [-16, 21, 7], [-11, 33, 9], [11, 33, 9], [16, 21, 7], [16, 10, 2]]), 42, 49, .8, 2, 10)).add('wood', upper).done();

  // ── 下護木 ──
  const low = alongX(poly([[-18, 8.6, 1.5], [-20.4, -8, 8], [-16.5, -25, 9], [-7, -31, 8], [7, -31, 8], [16.5, -25, 9], [20.4, -8, 8], [18, 8.6, 1.5]]), 1, 171, 3, 4, 12);
  const swell = [1, -1].map(s => { const g = clean(new THREE.SphereGeometry(1, 40, 24)); g.scale(58, 14.5, 7.5); return g.translate(92, -8, s * 17.6); });
  G.handguard = part().add('wood', low, ...swell).add('steel', alongX(poly([[-17, 8, 2], [-19, -8, 8], [-15.4, -24, 8], [-6.5, -29.6, 7], [6.5, -29.6, 7], [15.4, -24, 8], [19, -8, 8], [17, 8, 2]]), 170, 184, 1.4, 3, 10), pin(178, 3, 2.6, -19, 19, .5)).done();

  // ── 表尺 ──
  const rsb = plate(poly([[-6, 4], [-6, 38.6, 1.5], [40, 34.4, 3], [46, 28, 3], [46, 4]]), 24, 2, 0, 3);
  const leafLine = (g: Geo) => move(rot(g, 'z', -.085), -20, 42.8, 0);
  let leaf = leafLine(merge([box(0, 62, -1.6, 1.6, -6.2, 6.2, .5), box(0, 4, -1.4, 4.4, -7.4, 7.4, .5)]));
  leaf = cut(leaf, leafLine(move(rot(plate(poly([[-1.1, 1.4, .9], [1.1, 1.4, .9], [1.1, 9], [-1.1, 9]]), 14, 0), 'y', P / 2), 2, 0, 0)));
  const ticks: Geo[] = []; for (let i = 0; i < 9; i++) ticks.push(leafLine(box(12 + i * 4.4, 12.5 + i * 4.4, 1.3, 1.85, i % 2 ? -5.6 : .8, i % 2 ? -.8 : 5.6, .1)));
  G.rearSight = part().add('steel', rsb, leaf, leafLine(box(17, 26, -3.4, 3.4, -9.4, 9.4, 1)), leafLine(pin(21.5, 0, 2.4, 9, 11.5, .5, 16)), move(rod(-8, 46, 13.4, 1, 40), 0, 0, 0)).add('bolt', ...ticks).done();

  // ── 機匣 ──
  let rec = plate(poly([[0, 6.5, 1], [0, -37, 3], [-6, -41.5, 3], [-250, -41.5, 6], [-263, -30, 4], [-263, 6.5, 1]]), 32.4, 2.4, 0, 4);
  rec = cut(rec, box(-250, -6, -38, 20, -14.4, 14.4, 1));
  rec = cut(rec, box(-101, -27, -60, -30, -13.4, 13.4, 1));                    // 彈匣井
  rec = cut(rec, box(-176, -22, 1.8, 20, 8, 30, .3));                          // 拉機柄滑槽
  for (const s of [1, -1]) rec = cut(rec, plate(slot(-60, -21, 26, 13), 2.6, .5, s * 16.8, 2)); // 彈匣井上方定位凹痕
  const rivets: Geo[] = [], rivet = (x: number, y: number, r = 2.6) => rivets.push(pin(x, y, r, -17.1, 17.1, .8, 20));
  rivet(-9, -7, 3); rivet(-9, -29, 3); rivet(-20, -31); rivet(-236, -9, 3); rivet(-250, -9, 3); rivet(-243, -30, 3); rivet(-109, -34); rivet(-168, -36);
  for (const x of [-128, -146]) rivets.push(pin(x, -20, 2.4, -16.9, 16.9, .4, 18));
  const guard = plate(poly([[-104, -41], [-104, -46, 2], [-111, -47, 3], [-114, -63, 7], [-123, -68.5, 7], [-152, -68.5, 9], [-165, -58, 7], [-168, -47, 3], [-176, -46, 1], [-176, -41, 1], [-164, -41, 3], [-161, -56, 7], [-151, -66, 8], [-124, -66, 6], [-117, -61, 6], [-114, -44, 2], [-114, -41]]), 14, .8, 0, 2);
  const catchLever = plate(poly([[-101.5, -40], [-101, -50, 2], [-105, -62, 2], [-109, -61, 2], [-107, -50, 3], [-108, -40]]), 9, 1, 0, 3);
  G.receiver = part().add('steel', rec, guard, catchLever, ...rivets, box(-24, -2, -30, 5, -14.6, 14.6, 1), box(-262, -232, -30, 12, -14.6, 14.6, 2)).add('dark', box(-248, -26, -37.6, -36, -14, 14, .3)).done();
  G.receiver.add(mark(['АКМ 7.62×39', '1972  УВ 4178'], 38, 11, -34, 0, -16.3, true, 58));

  // ── 機匣蓋 ──（內側須高於活塞桿頂端 y=27.6，否則槍機後退時會穿出）
  const arch = (o: number): Pt[] => [[-16 - o, 6.4], [-16.2 - o, 14, 6], [-11 - o * .7, 28 + o, 9], [0, 30.6 + o, 8], [11 + o * .7, 28 + o, 9], [16.2 + o, 14, 6], [16 + o, 6.4]];
  const ribs = [-70, -92, -114, -188, -208, -228].map(x => alongX(poly(arch(1.1)), x - 3, x + 3, 1, 3, 10));
  let cover = alongX(poly(arch(0)), -252, -7, 1.2, 3, 12);
  const hollow = alongX(poly([[-14.8, 0], [-15, 14, 6], [-10, 27, 8], [0, 29.5, 8], [10, 27, 8], [15, 14, 6], [14.8, 0]]), -250, 5, .1, 1, 12);
  const port = (g: Geo) => cut(cut(g, box(-178, 6, 0, 10, 4, 30, .3)), plate(poly([[-132, 2], [-132, 19, 4], [-24, 19, 4], [-24, 2]]), 30, 0, 18));
  cover = port(cut(cover, hollow));
  G.cover = part().add('steel', cover, ...ribs.map(g => port(cut(g, hollow))), box(-257, -250, 7, 18, -5, 5, 1.2)).done();

  // ── 槍機框、槍機、活塞 ──
  let carrier = alongX(poly([[-11.5, -4, 3], [-12, 12, 5], [-8, 21, 5], [8, 21, 5], [12, 12, 5], [11.5, -4, 3]]), -141, -38, 1.4, 3, 10);
  carrier = cut(carrier, box(-120, -78, -10, 3, -20, 20, 1.5));
  const handle = move(rot(lathe([[0, 5], [16, 4.4], [24, 4.2], [30, 5.4], [35, 5.8], [38, 4.6]], 28), 'y', -P / 2), -62, 6.4, 8);
  G.carrier = part().add('bolt', carrier, rod(-92, -37, 8, .6, 32), move(rod(-40, 172, 4.6, .4, 24), 0, 23, 0), move(lathe([[170, 6], [171, 7.4], [176, 7.4], [177, 6.4], [180, 6.4], [181, 7.4], [190, 7.4], [192, 6.6]], 32), 0, 23, 0), box(-56, -36, 14, 27, -5, 5, 2), rot(handle, 'z', 0)).done();

  // ── 快慢機 ──
  const lever = plate(poly([[-196, -8, 6], [-196, 5, 6], [-181, 7, 4], [-172, 3, 6], [-96, 6.5, 2], [-89, 6, 2], [-88, -4, 3], [-97, -5.6, 4], [-168, -5, 5], [-181, -11, 5]]), 1.8, .5, 18, 2);
  G.selector = part().add('steel', lever, pin(-187, -1.5, 5.4, 15, 19.8, .7, 28), box(-95, -89, -3.4, 4.6, 18, 23, 1), plate(poly([[-170, -1.6, 1.4], [-170, 2, 1.4], [-102, 3.6, 1.4], [-102, -2.4, 1.4]]), 1.6, .5, 18.7, 2)).done(-187, -1.5, 0);
  G.receiver.add(mark(['АВ'], 9, 5, -80, -14, 16.35, false, 210), mark(['ОД'], 9, 5, -80, -30, 16.35, false, 210));

  G.trigger = part().add('steel', plate(poly([[-127, -36], [-129, -47, 6], [-135, -54, 6], [-131, -62.5, 1.8], [-134.5, -63.6, 1.8], [-140, -54, 6], [-137, -44, 5], [-139, -36]]), 7.4, 1.6, 0, 4)).done(-131, -34, 0);

  // ── 彈匣 ──
  const C = 33.5, R = 235, path = (t: number) => { const L = 186 * t; if (L < 14) return { x: -64, y: -24 - L, a: 0 }; const a = (L - 14) / R; return { x: -64 + R * (1 - Math.cos(a)), y: -38 - R * Math.sin(a), a }; };
  const strip = (o0: number, o1: number, t0: number, t1: number, r = 0) => { const N = 18, A: Pt[] = [], B: Pt[] = []; for (let i = 0; i <= N; i++) { const q = path(t0 + (t1 - t0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); A.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); } return poly([...A, ...B.reverse()]); };
  let mb = plate(strip(-C, C, 0, 1), 24.6, 2.6, 0, 4); mb = cut(mb, box(-92, -36, -31, -10, -8.4, 8.4, .5));
  const mr = [[-27, -22], [-17, -12], [10, 15], [20, 25]].map(([a, b]) => plate(strip(a, b, .2, .95, 2.4), 26.6, 1, 0, 3));
  const cross = [.36, .55, .74].map(t => plate(strip(-9, 7, t, t + .025, 1), 26.2, .8, 0, 2));
  const e = path(1), floor = move(rot(box(-C - 1.5, C + 3, -5, 1, -13.8, 13.8, 1.3), 'z', e.a), e.x, e.y, 0);
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round762(mats); c.position.set(-93, -19.5 - i * 8.6, i ? -4 : 4); rounds.add(c); }
  G.magazine = part().add('magazine', mb, ...mr, ...cross, floor, plate(strip(-C - 2.6, -C + 2, .12, .97, 1), 9, 1, 0, 3), box(-34, -26.5, -36, -30, -6, 6, 1.5)).done(); G.magazine.add(rounds);

  // ── 握把與槍托 ──
  const grip = plate(poly([[-157, -24, 2], [-159, -44, 14], [-164, -62, 14], [-172, -84, 20], [-183, -128, 10], [-187, -138, 5], [-219, -132, 6], [-216, -116, 12], [-203, -82, 26], [-200, -62, 14], [-205, -47, 8], [-202, -24, 2]]), 28, 9, 0, 8, 5, 12);
  const checks: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 9; i++) for (const k of [1, -1]) checks.push(move(rot(box(-6.5, 6.5, -.4, .4, -.5, .5, .2), 'z', .32 + k * .5), -186.5 - i * 1.7, -76 - i * 5.6, s * 13.9));
  G.grip = part().add('bakelite', grip, ...checks).add('steel', move(rot(rod(-141, -136, 5, .5, 20), 'z', P / 2), -203, 0, 0)).done();
  const stock = plate(poly([[-258, 3, 3], [-258, -36, 4], [-290, -43, 40], [-340, -57, 60], [-476, -127, 4], [-479, -122, 3], [-479, -10, 5], [-470, -5, 8], [-300, 3, 40]]), 37, 11, 0, 9, 7, 12);
  const butt: Geo[] = [plate(poly([[-477, -4, 3], [-483, -8, 3], [-483, -125, 5], [-477, -129, 3]]), 37, 1.8, 0, 3)]; for (let i = 0; i < 17; i++) butt.push(box(-483.8, -482, -16 - i * 6.4, -13.2 - i * 6.4, -15, 15, .5));
  G.stock = part().add('wood', stock).add('steel', ...butt, plate(poly([[-256, 11, 2], [-256, 2], [-292, 2, 1], [-292, 5.5, 2]]), 13, 1, 0, 3), box(-398, -372, -84, -76, -17.6, -15.4, .8), move(rot(clean(new THREE.TorusGeometry(9, 1.6, 10, 28)), 'x', .2), -385, -86, -19)).done();

  // ── 組合 ──
  const pose = newPose(); pose.optic = false; const a = assemble(INFO, G, 404, [-70, 10, 20]);
  const update = () => {
    a.place(pose.explode); G.carrier.position.x -= pose.bolt * 108 * (1 - pose.explode); G.trigger.rotation.z = -pose.trigger * .2;
    G.selector.rotation.z = pose.mode === 0 ? 0 : pose.mode === 2 ? -.15 : -.3; // 向下撥：先全自動，再單發
    G.magazine.position.x += pose.mag * 60; G.magazine.position.y -= pose.mag * 270; G.magazine.rotation.z = Math.min(pose.mag * 3, 1) * .3; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: AKM, root: a.root, parts: G, info: INFO, mats, muzzle: a.muzzle, port: a.port, pose, update, round: live => round762(mats, live), options: {},
    show: { scale: 1, center: [-45, -55], round: [130, -190] }, view: { eye: () => -.33, hip: [.08, .075, .05], flip: 0, flash: 1.1 } };
}
