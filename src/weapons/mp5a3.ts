import * as THREE from 'three';
import { MP5A3 } from '../data/weapons';
import { alongX, box, circle, cut, lathe, merge, move, pin, plate, poly, rod, rot, slot, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round9, type Gun, type PartInfo } from './kit';

/** MP5A3：原點在機匣前緣的槍管軸線。槍管 225 mm、全長 551–700 mm、瞄準基線 340 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '225 mm，槍口有三凸耳', explode: [150, 0, 0] },
  frontSight: { name: '準星座', note: '準星外有圓形護圈', explode: [150, 66, 0] },
  tube: { name: '拉柄導管', note: '拉柄滑槽在左上方', explode: [70, 78, 0] },
  handle: { name: '拉柄', note: '射擊時不動；可向後拉並上轉鎖住', explode: [70, 130, 0] },
  handguard: { name: '寬型護木', note: '聚合物，兩側有防滑溝', explode: [80, -62, 0] },
  receiver: { name: '沖壓機匣', note: '鋼板沖壓焊接', explode: [0, 0, 0] },
  bolt: { name: '槍機組', note: '滾柱延遲反衝，閉膛待擊', explode: [-40, 84, 0] },
  rearSight: { name: '轉鼓照門', note: '四種孔徑', explode: [-30, 130, 0] },
  lower: { name: 'SEF 擊發組與握把', note: 'S 保險、E 單發、F 全自動', explode: [-20, -62, 0] },
  selector: { name: '快慢機', note: '位於左側', explode: [-20, -62, -50] },
  trigger: { name: '扳機', note: '單發與全自動擊發組', explode: [10, -112, 0] },
  magazine: { name: '30 發彈匣', note: '9×19 mm，弧形鋼製', explode: [30, -120, 0] },
  stock: { name: '伸縮槍托', note: '收合 551 mm，展開 700 mm', explode: [-110, 0, 0] },
};
const P = Math.PI, TRAVEL = 85, TUBE = 24;
/** 對稱截面：只寫右半邊 (z, y)，由下往上 */
const sym = (h: Pt[]) => poly([...h, ...[...h].reverse().map(([z, y, r]): Pt => [-z, y, r])]);
/** 繞拉柄導管軸線旋轉；a=0 朝上，正值朝左 */
const aroundTube = (g: Geo, a: number) => move(rot(g, 'x', -a), 0, TUBE, 0);

export function buildMP5A3(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x242427); mats.steel.roughness = .46; mats.magazine.color.set(0x27282a); mats.magazine.roughness = .42;

  // ── 槍管 ──
  const barrel = cut(lathe([[-10, 9.5], [30, 9.5], [32, 8], [186, 7.6], [204, 7.6], [205, 6.9], [214, 6.9], [215, 6.2]], 44), rod(120, 230, 4.5, .1, 24));
  const lugs = [0, 1, 2].map(i => rot(box(196, 202, 6.6, 9.9, -3, 3, .5), 'x', i * P * 2 / 3));
  G.barrel = part().add('steel', barrel, ...lugs).add('dark', rod(118, 190, 4.45, .1, 16)).done();

  // ── 準星座 ──
  let hood = alongX(holed(circle(12.5, 0, 50), new THREE.Path(circle(10.4, 0, 50).getPoints(28))), 170, 186, .7, 2, 20);
  const web = plate(poly([[160, 24], [163, 34, 3], [171, 39.6, 2], [185, 39.6, 1], [186, 24]]), 9, 1, 0, 3);
  hood = cut(hood, box(174, 182, 58, 66, -1.6, 1.6, .2));
  G.frontSight = part().add('steel', hood, web, rod(158, 186, 11.4, 1, 40), move(rod(158, 183, 12, 1.2, 40), 0, TUBE, 0), box(162, 184, 4, 20, -7.5, 7.5, 1.5), box(177, 179, 38, 50, -1.05, 1.05, .15), pin(166, 12, 1.8, -8.4, 8.4, .4))
    .add('bolt', move(rod(182, 185, 4, .6, 20), 0, TUBE, 0)).done();

  // ── 拉柄導管 ──
  const A = P / 4, END = 143;
  let tube = cut(move(rod(-2, 160, 10, .6, 44), 0, TUBE, 0), move(rod(-10, 157, 8, .1, 36), 0, TUBE, 0));
  tube = cut(tube, aroundTube(box(END - TRAVEL - 5, END + 5, 4, 14, -3.2, 3.2, .8), A));
  tube = cut(tube, aroundTube(box(END - TRAVEL - 5, END - TRAVEL + 4.5, 5, 14, -3, 3, .8), A - .5)); // 後端的鎖定缺口
  G.tube = part().add('steel', tube).add('dark', move(rod(0, 156, 7.6, .1, 24), 0, TUBE, 0)).done();
  const knob = merge([box(-3.6, 3.6, 6, 15, -2.4, 2.4, .9), box(-5.2, 5.2, 13.5, 33, -3.4, 3.4, 2)]);
  G.handle = part().add('steel', rot(knob, 'x', -A)).done(); G.handle.position.set(END, TUBE, 0);

  // ── 護木 ──
  const hgs = (o: number) => sym([[9, -34 - o, 8], [20 + o, -27, 9], [24 + o, -8, 9], [21 + o, 9, 5], [13, 14.5, 2]]);
  let hg = alongX(hgs(0), 3, 153, 3, 4, 12);
  hg = cut(hg, box(-5, 160, 5, 30, -10.6, 10.6, 1)); hg = cut(hg, rod(-5, 160, 12, .1, 32));
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const y = -23 + i * 5, z = y < -8 ? 24 - 4 * (-8 - y) / 19 : 24 - 3 * (y + 8) / 17; hg = cut(hg, alongX(slot(s * (z + .9), y, 4.6, 2.2), 24, 130, .4, 1)); }
  G.handguard = part().add('polymer', hg, alongX(hgs(1.1), 139, 150, 1.6, 3, 12)).add('steel', pin(144, 1, 2.6, -23.6, 23.6, .6)).done();

  // ── 機匣 ──
  const sec = (o: number) => sym([[15 - o, -20 + o, 2], [17 - o, -4, 5], [16 - o, 6, 4], [11.6 - o, 14, 4], [11.4 - o, 29 - o, 8], [4, 36 - o, 6]]);
  let rec = alongX(sec(0), -300, 0, 1, 3, 12);
  rec = cut(rec, alongX(sec(1.6), -296, 6, .1, 1, 12));
  rec = cut(rec, plate(poly([[-60, 2.5, 3], [-60, 20, 3], [-14, 20, 3], [-14, 2.5, 3]]), 26, 0, 17)); // 拋殼口
  const press: Geo[] = [];
  for (const s of [1, -1]) press.push(plate(slot(-196, -9, 168, 5), 2.4, 1, s * 16.1, 3), plate(slot(-32, -12, 44, 4), 2.2, .9, s * 16.2, 3), plate(slot(-128, 22, 90, 5), 2.2, .9, s * 11.2, 3));
  let well = plate(poly([[-57, -18], [-58, -47, 1], [-60, -52, 1.5], [-3, -52, 1.5], [-5, -47, 1], [-5, -18]]), 29.6, 1.6, 0, 3);
  well = cut(well, box(-51.5, -10.5, -60, -10, -12, 12, 1));
  const cap = alongX(sym([[17, -23, 4], [22, -6, 5], [22, 8, 5], [13.4, 17, 4], [13.2, 31, 8], [5, 38, 6]]), -306, -280, 1.6, 3, 12);
  const magCatch = plate(poly([[-61, -36], [-61, -50, 2], [-66, -64, 2], [-70, -63, 2], [-67, -50, 3], [-67, -36]]), 15, 1, 0, 3);
  G.receiver = part().add('steel', rec, ...press, well, cap, magCatch, pin(-55, -32, 4.6, 12, 17.6, .8), pin(-293, -14, 3.6, -20.6, 20.6, .8), pin(-12, -14, 3, -17.6, 17.6, .6), plate(poly([[-284, -20], [-290, -31, 3], [-302, -30, 2], [-303, -20]]), 16, 1.4, 0, 3)).done();
  G.receiver.add(mark(['MP5 A3   Kal. 9 mm×19', 'C 328104   3/87'], 58, 11, -30, 24.5, -11.9, true, 40));

  // ── 槍機組 ──（內徑須小於機匣內腔；後退終點 x=-275，不可超過機匣後壁 -296）
  const carrier = alongX(sym([[12, -14, 3], [13.4, -4, 4], [12.6, 5, 3], [8.6, 13, 3], [8.4, 26, 6], [3, 31.5, 4]]), -190, -42, 1.4, 3, 10);
  const head = cut(rod(-44, -13, 9.6, .8, 36), box(-20, -8, -4, 4, 6.5, 14, .3));
  G.bolt = part().add('bolt', carrier, head, move(rod(-60, 0, 7, .6, 28), 0, TUBE - .5, 0), box(-34, -13, 5.5, 8.4, 6.4, 10.8, .5)).done();

  // ── 轉鼓照門 ── 照門孔 x=-162，與準星（x=178）相距 340 mm
  let drum = move(rot(rod(38, 57, 10, .8, 48), 'z', P / 2), -152, 0, 0);
  drum = cut(drum, move(rot(rod(42, 70, 8.3, .1, 40), 'z', P / 2), -152, 0, 0));
  drum = cut(drum, box(-152, -138, 43, 62, -7.2, 7.2, .4)); drum = cut(drum, rod(-166, -156, 3, .1, 28).translate(0, 50, 0));
  drum = cut(drum, pin(-152, 50, 2, -14, 14, .1, 24));
  const ear = plate(poly([[-172, 32], [-170, 42, 4], [-161, 45, 3], [-141, 45, 4], [-130, 34, 3], [-130, 32]]), 24, 1.6, 0, 3);
  G.rearSight = part().add('steel', cut(ear, move(rot(rod(39, 60, 10.6, .1, 40), 'z', P / 2), -152, 0, 0)), drum, pin(-136, 38.5, 3, 10, 14.4, .6), box(-174, -128, 31, 37, -9, 9, 1.4)).done();

  // ── 擊發組與握把 ──
  const house = plate(poly([[-64, -18], [-64, -42, 3], [-78, -46, 4], [-150, -46], [-200, -42, 14], [-222, -29, 12], [-279, -25, 3], [-279, -18]]), 29, 2, 0, 3);
  const guard = plate(poly([[-72, -44], [-73, -56, 5], [-80, -76, 8], [-90, -80, 7], [-126, -80, 10], [-146, -66, 8], [-150, -54, 3], [-150, -44], [-144, -44], [-142, -62, 8], [-125, -77, 9], [-91, -77, 6], [-83, -73, 6], [-77, -56, 5], [-76, -44]]), 15, 1.1, 0, 3);
  // 上緣多延伸一段再切平：大倒角遇到小圓角會產生破面
  const grip = cut(plate(poly([[-137, -18, 2], [-141, -42, 14], [-145, -60, 14], [-153, -86, 18], [-161, -122, 14], [-166, -146, 6], [-204, -141, 8], [-202, -118, 14], [-194, -88, 26], [-187, -66, 18], [-199, -47, 10], [-205, -40, 8], [-207, -18, 2]]), 31, 10, 0, 8, 5, 12), box(-230, -120, -39.5, 0, -30, 30, .1));
  const pads = [1, -1].map(s => plate(poly([[-156, -78, 5], [-165, -122, 5], [-196, -118, 6], [-187, -80, 6]]), 1.6, .7, s * 15.3, 2));
  const dots: Geo[] = []; for (const s of [1, -1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) dots.push(box(-163.5 - i * 1.05 - j * 4.4, -161.3 - i * 1.05 - j * 4.4, -86 - i * 4, -83.8 - i * 4, s > 0 ? 15.6 : -16.8, s > 0 ? 16.8 : -15.6, .3));
  G.lower = part().add('steel', house, guard, pin(-80, -28, 3.4, -16, 16, .7), pin(-128, -33, 2.2, -15.2, 15.2, .4)).add('polymer', grip, ...pads, ...dots).done();
  for (const left of [true, false]) for (const [t, a] of [['S', .5], ['E', 0], ['F', -.5]] as const)
    G.lower.add(mark([t], 4.6, 4.6, -170 + 25 * Math.cos(a), -33 + 15 * Math.sin(a), left ? -14.7 : 14.7, left, 430, t === 'S' ? '#e6e6e2' : '#d8402c'));
  G.selector = part().add('steel', pin(-170, -33, 5.4, -18.4, 15.6, .7, 28), plate(poly([[-175.5, -28, 4], [-175.5, -38, 4], [-166, -37.4, 3], [-151, -35, 2], [-151, -31, 2], [-166, -28.6, 3]]), 3.4, .9, -17.2, 3)).done(-170, -33, 0);
  G.trigger = part().add('steel', plate(poly([[-108, -40], [-109, -52, 6], [-114, -61, 6], [-109, -72, 1.8], [-112.5, -73.4, 1.8], [-120, -62, 6], [-118, -50, 5], [-120, -40]]), 9, 1.8, 0, 4)).done(-114, -38, 0);

  // ── 彈匣 ── 上段直、下段略向前彎
  const C = 18, R = 420, TOP = -11, LEN = 185, path = (t: number) => { const L = LEN * t, a = Math.max(0, L - 48) / R; return { x: -31 + R * (1 - Math.cos(a)), y: TOP - Math.min(L, 48) - R * Math.sin(a), a }; };
  const strip = (o0: number, o1: number, t0: number, t1: number, r = 0) => { const N = 16, F: Pt[] = [], B: Pt[] = []; for (let i = 0; i <= N; i++) { const q = path(t0 + (t1 - t0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); F.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); } return poly([...F, ...B.reverse()]); };
  let body = plate(strip(-C, C, 0, 1), 21.6, 2.4, 0, 4); body = cut(body, box(-47, -14, -20, -5, -7.4, 7.4, .5));
  const ribs = [[-11, -7], [6, 10]].map(([a, b]) => plate(strip(a, b, .28, .95, 1.6), 23, .8, 0, 3)), e = path(1);
  const floor = move(rot(box(-C - 2, C + 2.6, -5, .6, -12.4, 12.4, 1.2), 'z', e.a), e.x, e.y, 0);
  const rounds = new THREE.Group(); for (let i = 0; i < 2; i++) { const c = round9(mats); c.position.set(-46, -7.5 - i * 7.6, i ? -3.4 : 3.4); rounds.add(c); }
  G.magazine = part().add('magazine', body, ...ribs, floor).done(); G.magazine.add(rounds);

  // ── 伸縮槍托 ── 兩支滑桿沿機匣兩側收入
  const rails = [1, -1].map(s => box(-466, -284, -3.6, 6.4, s > 0 ? 17.4 : -21, s > 0 ? 21 : -17.4, 1));
  const yoke = plate(poly([[-459, 20, 5], [-459, -16, 5], [-472, -40, 14], [-474, -92, 6], [-481, -96, 3], [-481, 28, 4], [-470, 30, 5]]), 43, 3, 0, 4);
  const butt = plate(poly([[-474, 32, 4], [-480, 33, 4], [-485, 28, 4], [-482.4, -10, 30], [-482.6, -50, 30], [-485, -96, 4], [-481, -101, 4], [-474, -98, 4], [-476, -40, 20]]), 38, 2.4, 0, 4);
  const grooves: Geo[] = []; for (let i = 0; i < 15; i++) grooves.push(box(-484.4, -480, 22 - i * 7.8, 24.6 - i * 7.8, -16, 16, .6));
  G.stock = part().add('steel', ...rails, cut(yoke, plate(poly([[-440, 10, 3], [-440, -10, 3], [-468, -10, 4], [-468, 10, 4]]), 33, 0))).add('rubber', butt, ...grooves).done();

  // ── 組合 ──
  const pose = newPose(); pose.optic = false; const a = assemble(INFO, G, 220, [-36, 11, 18]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= Math.max(pose.bolt, pose.charge) * TRAVEL * k; G.handle.position.x -= pose.charge * TRAVEL * k;
    G.handle.rotation.x = Math.max(0, pose.charge - .96) / .04 * .5 * k; // 拉到底後上轉，卡進缺口
    G.trigger.rotation.z = -pose.trigger * .22; G.selector.rotation.z = (1 - pose.mode) * .5;
    G.stock.position.x += pose.collapsed * 149 * k;
    G.magazine.position.x += pose.mag * 30; G.magazine.position.y -= pose.mag * 260; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: MP5A3, root: a.root, parts: G, info: INFO, mats, muzzle: a.muzzle, port: a.port, pose, update, round: live => round9(mats, live), options: { stock: true },
    show: { scale: 1.2, center: [-135, -65], round: [40, -190] }, view: { eye: () => -.248, hip: [.075, .07, .05], flip: 0, flash: .75 } };
}
