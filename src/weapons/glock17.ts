import * as THREE from 'three';
import { GLOCK17 } from '../data/weapons';
import { alongX, box, clean, cut, lathe, loft, move, pin, plate, poly, rod, rot, smooth2, wire, type Geo, type Pt, type Sec } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round9, tracer, type Gun, type PartInfo } from './kit';

/** Glock 17：原點在膛室後端的槍管軸線；滑套 186 mm、槍管 114 mm、含彈匣高約 139 mm。 */
const INFO: Record<string, PartInfo> = {
  slide: { name: '滑套', note: '鋼製，沙漠色塗層', explode: [0, 40, 0] },
  barrel: { name: '槍管', note: '114 mm，膛室方塊與拋殼口閉鎖', explode: [46, 15, 0] },
  spring: { name: '復進簧與導桿', note: '射擊後推動滑套復位', explode: [62, -12, 0] },
  frame: { name: '聚合物底把', note: '沙漠色，前緣附配件導軌', explode: [0, -20, 0] },
  trigger: { name: '扳機', note: '中央附扳機保險片', explode: [66, -40, 0] },
  controls: { name: '滑套卡榫與彈匣釋放鈕', note: '位於左側', explode: [0, -20, -46] },
  magazine: { name: '17 發彈匣', note: '9×19 mm，雙排彈匣', explode: [-24, -62, 0] },
};
const P = Math.PI, T = 22 * P / 180, AX = -18.4; // 握把後傾角、彈匣中軸
/** 依第三代側面照描點：滑套前緣 111 mm、槍管軸線在圖上 v=118。 */
const S = tracer(54, 118, 111, -.2831);

export function buildGlock17(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x2c2c2f); mats.steel.roughness = .38; /* 沙漠色：滑套為塗層鋼、底把為聚合物 */ mats.sand.color.set(0x75624a); mats.sand.metalness = .15; mats.tan.color.set(0x7b684b);

  // ── 滑套 ──
  const sec = poly([[-12.7, -11, .8], [-12.7, 5, 1.2], [-9.2, 9.6, 1.4], [9.2, 9.6, 1.4], [12.7, 5, 1.2], [12.7, -11, .8]]);
  let slide = alongX(sec, -73, 111, 1.1, 3);
  slide = cut(slide, rod(-3, 130, 7.35, .1, 40));                 // 槍管孔
  slide = cut(slide, rod(4, 130, 4.9, .1, 32).translate(0, -11.8, 0)); // 復進簧孔
  slide = cut(slide, box(-68, 104, -20, -7.6, -8.4, 8.4, .4));    // 底部中空
  slide = cut(slide, box(-64, 31, -20, -3, -10.6, 10.6, .4));
  slide = cut(slide, box(0, 33, -3.6, 24, -7.4, 24, .8));         // 拋殼口：右側與上方
  slide = cut(slide, box(.1, 86, -9, 8, -7.6, 10.9, .1));          // 膛室方塊後退時的內部空間
  for (const s of [1, -1]) {
    const grooves: Geo[] = []; for (let i = 0; i < 7; i++) grooves.push(box(-62.6 + i * 4.9, -60.2 + i * 4.9, -11, 6.2, s > 0 ? 11.9 : -16, s > 0 ? 16 : -11.9, .35));
    slide = cut(slide, ...grooves);
    slide = cut(slide, plate(poly([[92, -14], [120, -14], [120, -7.5], [96, -10.4, 3]]), 8, 0, s * 15.6)); // 前緣斜角
  }
  const rear = cut(plate(poly([[-65.6, 9], [-65.6, 16, .8], [-59.4, 16, 1], [-57, 9]]), 22, .8), box(-70, -50, 11.9, 20, -1.75, 1.75, .1));
  const front = plate(poly([[98, 9.2], [99, 15.7, .8], [101.6, 15.7, 1], [107, 9.2]]), 3.6, .3);
  G.slide = part().add('sand', slide).add('steel', box(-19, -.6, -2.6, 1.8, 12, 13.2, .4))
    .add('polymer', rear, front, alongX(poly([[-8, -12, 1], [-8, 3, 2.5], [-5, 6, 2], [5, 6, 2], [8, 3, 2.5], [8, -12, 1]]), -73.7, -72, .5, 2))
    .done();
  // 白點準星與 U 形照門
  const white = new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: .6 });
  const face = (g: THREE.BufferGeometry, x: number, y: number) => { const m = new THREE.Mesh(g, white); m.rotation.y = -P / 2; m.position.set(x, y, 0); return m; };
  const u = poly([[-2.8, 15.4], [-2.8, 10.7, .8], [2.8, 10.7, .8], [2.8, 15.4], [2, 15.4], [2, 11.5, .4], [-2, 11.5, .4], [-2, 15.4]]);
  G.slide.add(face(new THREE.CircleGeometry(1.15, 20), 98.55, 13.4), face(new THREE.ShapeGeometry(u), -65.68, 0));
  const dot = G.slide.children[G.slide.children.length - 2]; dot.rotation.order = 'ZYX'; dot.rotation.z = -.153; // 貼齊準星後傾的背面
  G.slide.add(mark(['17'], 16, 5, 82, -1.6, -12.76, true, 84, '#2e261c'), mark(['9x19'], 16, 4.4, 24, -1.8, -12.76, true, 84, '#2e261c'), mark(['417 KLR'], 19, 4.4, 17, -2.4, 12.76, false, 80, '#2e261c'));

  // ── 槍管 ──
  let barrel = lathe([[20, 6.6], [32, 6.9], [104, 6.9], [106, 7.2], [113.2, 7.2], [114, 6.4]], 40);
  barrel = cut(barrel, lathe([[60, 4.5], [112.5, 4.5], [116, 5.4]], 28));
  const chamber = cut(box(.2, 32.8, -7.2, 9.4, -7.2, 10.6, .8), box(26, 40, -12, -4, -20, 20, .2));
  G.barrel = part().add('bolt', barrel, chamber, plate(poly([[2, -8], [6, -16, 1], [14, -16, 1], [17, -8]]), 9, .5)).add('dark', rod(58, 61, 4.5, .1, 20)).done(0, 0, 0);
  G.barrel.add(mark(['9x19'], 14, 4, 17, 1, 10.65, false, 110));

  // ── 復進簧 ──
  const coils: Geo[] = []; for (let i = 0; i < 24; i++) coils.push(move(rot(clean(new THREE.TorusGeometry(3.6, .5, 6, 20)), 'y', P / 2), 26 + i * 3.4, -11.8, 0));
  G.spring = part().add('bolt', ...coils).add('polymer', move(rod(20, 110, 3, .4, 20), 0, -11.8, 0), move(rod(108.5, 112.6, 4.6, .5, 28), 0, -11.8, 0), move(rod(19, 23, 4.4, .4, 24), 0, -11.8, 0)).done();

  // ── 底把 ──
  let dust = plate(poly(S.p([[52, 156.8, 1], [52, 200, 8], [62, 217, 12], [230, 226, 8], [300, 233, 14], [440, 231, 8], [478, 262, 16], [640, 262, 14], [652, 226, 26], [697, 197, 14], [712, 178, 8], [703, 156.8, 1]])), 25.6, 2.2, 0, 4, 1.8, 10);
  dust = cut(dust, box(-68, 124, -22, -8, -8, 8, .6));
  for (const q of [1, -1]) dust = cut(dust, box(61, 120, -23.4, -18.4, q > 0 ? 10.2 : -16, q > 0 ? 16 : -10.2, .6), box(57.6, 61.6, -25, -11.8, q > 0 ? 11 : -16, q > 0 ? 16 : -11, 1.2), box(23.4, 27.2, -21.6, -13.6, q > 0 ? 11.6 : -16, q > 0 ? 16 : -11.6, .8)); // 配件導軌側槽、分解片槽
  dust = cut(dust, box(86, 90.6, -34, -26.6, -20, 20, .3));
  const guard = plate(holed(poly(S.p([[296, 204, 2], [301, 262, 14], [285, 311, 3], [288, 327, 6], [428, 331, 20], [470, 314, 16], [505, 334, 4], [520, 260, 4], [500, 204, 2]])),
    poly(S.p([[314, 236, 14], [340, 218, 14], [436, 224, 22], [466, 262, 16], [456, 303, 18], [332, 302, 18], [312, 276, 14]]), true)), 13.5, 3.4, 0, 5, 1.7, 10);
  const trg = box(-9, 13, -44, -20, -4.7, 4.7, .2); dust = cut(dust, trg);
  // 握把：前緣兩道指槽、後緣凸弧皆描自照片；截面為圓角矩形，往上收窄併入機匣
  const edge = (l: [number, number][]) => { const q = smooth2(l.map(([u, v]): [number, number] => [S.y(v), S.x(u)]), 160); return (y: number) => { const i = Math.max(1, q.findIndex(r => r[0] <= y)), [y0, x0] = q[i - 1], [y1, x1] = q[i]; return x0 + (x1 - x0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); }; };
  const frontX = edge([[462, 214], [468, 270], [480, 306], [495, 330], [508, 356], [503, 378], [508, 389], [524, 402], [536, 424], [528, 440], [533, 449], [548, 460], [560, 482], [559, 505], [564, 528], [572, 543]]);
  const backX = edge([[664, 214], [652, 238], [654, 270], [668, 312], [698, 368], [728, 420], [752, 462], [764, 488], [768, 508], [758, 524], [738, 543]]);
  const half = (y: number) => 12.4 + 2.6 * Math.min(1, Math.max(0, (S.y(236) - y) / 14)) ** 1.4 - .5 * Math.max(0, (S.y(500) - y) / 11), GE = 5.6;
  const rows: Sec[] = []; for (let i = 0; i <= 64; i++) { const y = S.y(216) + (S.y(541) - S.y(216)) * i / 64; rows.push([frontX(y), y, backX(y), y, half(y), GE]); }
  const face15 = (x: number, y: number) => { const a = frontX(y), b = backX(y), t = Math.abs((x - (a + b) / 2) / ((a - b) / 2)); return half(y) * Math.max(0, 1 - t ** GE) ** (1 / GE); };
  let grip = loft(rows, 1.2, 1, 72);
  const well = (y0: number, y1: number) => move(rot(box(-17.4, 17.4, y0, y1, -11.6, 11.6, 1), 'z', -T), AX, -12, 0);
  grip = cut(grip, well(-160, 30));
  dust = cut(dust, well(-60, 30));
  // 顆粒防滑面：描出面板範圍，顆粒貼著曲面錯落排列
  const studs: Geo[] = [], panel = S.p([[522, 284], [628, 276], [650, 304], [662, 352], [716, 440], [722, 472], [600, 475], [590, 456]]);
  const inside = (x: number, y: number) => { let c = false; for (let i = 0, j = panel.length - 1; i < panel.length; j = i++) { const [xi, yi] = panel[i], [xj, yj] = panel[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (let r = 0; r < 38; r++) for (let c = 0; c < 44; c++) {
    const h = Math.sin(r * 12.99 + c * 78.23) * 43758.5, j = h - Math.floor(h), k = (j * 57.3) % 1, x = -14 - c * 1.5 - (r % 2) * .75 + (j - .5) * .8, y = -46 - r * 1.5 + (k - .5) * .8; if (!inside(x, y)) continue;
    for (const q of [1, -1]) { const g = new THREE.ConeGeometry(.8 + k * .25, .5, 5, 1, false); g.rotateX(q * P / 2); g.rotateZ(j * 6); studs.push(clean(g).translate(x, y, q * (face15(x, y) + .12))); }
  }
  const rest = [1, -1].map(q => wire(S.p([[512, 252], [535, 262], [560, 266], [586, 259], [608, 243]]).map(([x, y]): [number, number, number] => [x, y, q * (half(y) - .5)]), 1.5, 30));
  const ribs = (l: Pt[], w: number) => l.map(([u, v]) => box(S.x(u) - 1.6, S.x(u) - .5, S.y(v) - .5, S.y(v) + .5, -w, w, .4));
  const back: Geo[] = []; for (let i = 0; i < 20; i++) { const y = S.y(326 + i * 7.8); back.push(move(rot(box(-2, 2, -.95, .95, -7.6, 7.6, .5), 'z', -.5), backX(y) + 2.05, y, 0)); }
  const strap = ribs([[497, 334], [502, 342], [505, 350], [521, 402], [527, 410], [531, 418], [546, 460], [552, 468], [556, 476]], 6);
  G.frame = part().add('tan', dust, cut(cut(guard, trg), well(-60, 30)), cut(grip, trg), ...studs, ...back, ...strap, ...rest)
    .add('steel', pin(S.x(411), S.y(190), 2.2, -12.9, 12.9, .4), pin(S.x(638), S.y(248), 1.5, -13.6, 13.6, .3), box(-66, -56, -12.6, -10.4, -9.6, 9.6, .4), box(6, 16, -12.6, -10.4, -9.6, 9.6, .4)).done();
  
  // ── 扳機、操作件 ──
  const tr = plate(poly([[11, -26], [10, -35, 6], [12, -42, 6], [17.4, -49, 1.4], [15, -50.4, 1.4], [6, -43, 7], [-1, -37, 3], [-3, -32, 3], [-1, -26]]), 7.6, 1.6, 0, 4);
  G.trigger = part().add('polymer', cut(tr, box(5, 22, -46.5, -32, -1.5, 1.5, .1)), plate(poly([[5, -30], [11, -34, 4], [14.6, -40, 5], [19.4, -46, .8], [16.4, -47.6, .8], [8, -43, 4], [4, -36]]), 2.5, .5, 0, 2)).done(4, -28, 0);
  G.controls = part().add('steel', plate(poly([[-24, -11.6, 1], [-24, -16, 1.5], [-21, -18.4, 2], [-13, -18.4, 1], [-13, -14, 1], [8, -13.6, 1], [8, -11.6, 1]]), 1.8, .5, -13.6, 2), ...[0, 1, 2].map(i => box(-23, -13.6, -17.4 + i * 1.8, -16.4 + i * 1.8, -15.4, -13.6, .4)),
    box(23.8, 26.8, -20.8, -14.4, -13.3, -11, .4)).add('polymer', plate(poly(S.p([[484, 270, 3], [489, 296, 4], [508, 296, 3], [502, 266, 3]])), 3, .8, -14.4, 3), ...[0, 1, 2, 3].map(i => box(S.x(489.5 + i * 4.4) - .3, S.x(489.5 + i * 4.4) + .3, S.y(293), S.y(273), -16.3, -15.4, .2))).done();

  // ── 彈匣 ──
  const at = (q: number, d: number, r = 0): [number, number, number] => [AX - d * Math.sin(T) + q * Math.cos(T), -12 - d * Math.cos(T) - q * Math.sin(T), r];
  let body = plate(poly([at(16.6, -2, 2), at(16.6, 114), at(-16.6, 114), at(-16.6, -4, 2)]), 22.4, 3, 0, 4);
  body = cut(body, move(rot(box(-15, 15, -6, 6, -5.2, 5.2, .5), 'z', -T), AX, -9, 0));
  const holes: Geo[] = []; for (let i = 0; i < 4; i++) { const [x, y] = at(-12, 32 + i * 19); holes.push(pin(x, y, 1.7, -14, -9, .1, 14)); } body = cut(body, ...holes);
  const base = plate(poly([[-38, -115, 1], [-37, -120.2, 2], [-38, -124.4, 2.4], [-75, -124.8, 2], [-79.6, -121.6, 2], [-79.4, -117.6, 2], [-74, -115, 1]]), 29, 2, 0, 4);
  const rounds = new THREE.Group();
  for (let i = 0; i < 2; i++) { const r = round9(mats); r.position.set(-33.9 - i * 3, -13.2 - i * 8.2, i ? -3 : 2.6); r.rotation.z = .1; rounds.add(r); }
  G.magazine = part().add('tan', body, base).done(); G.magazine.add(rounds);

  const pose = newPose(), a = assemble(INFO, G, 115, [16, 4, 14]);
  const update = () => {
    a.place(pose.explode); const b = pose.bolt * (1 - pose.explode);
    G.slide.position.x -= b * 45; G.barrel.rotation.z = Math.min(b * 10, 1) * .022; G.barrel.position.y -= Math.min(b * 10, 1) * 1.8; G.barrel.position.x -= Math.min(b * 10, 1) * 3;
    const k = 1 - b * .42; G.spring.scale.x = k; G.spring.position.x += 20 * (1 - k);
    G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.x -= pose.mag * 200 * Math.sin(T); G.magazine.position.y -= pose.mag * 200 * Math.cos(T); G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: GLOCK17, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round9(mats, live), options: {},
    show: { scale: 3.1, center: [16, -50], round: [70, -122] }, view: { eye: () => -.47, hip: [.07, .07, 0], flip: 1.3 } };
}
