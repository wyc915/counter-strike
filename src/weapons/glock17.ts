import * as THREE from 'three';
import { GLOCK17 } from '../data/weapons';
import { alongX, box, clean, cut, lathe, move, pin, plate, poly, rod, rot, type Geo } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, holed, mark, newPose, Part, round9, type Gun, type PartInfo } from './kit';

/** Glock 17：原點在膛室後端的槍管軸線；滑套 186 mm、槍管 114 mm、含彈匣高約 139 mm。 */
const INFO: Record<string, PartInfo> = {
  slide: { name: '滑套', note: '鋼製，表面氮化處理', explode: [0, 40, 0] },
  barrel: { name: '槍管', note: '114 mm，膛室方塊與拋殼口閉鎖', explode: [46, 15, 0] },
  spring: { name: '復進簧與導桿', note: '射擊後推動滑套復位', explode: [62, -12, 0] },
  frame: { name: '聚合物底把', note: '前緣附配件導軌', explode: [0, -20, 0] },
  trigger: { name: '扳機', note: '中央附扳機保險片', explode: [66, -40, 0] },
  controls: { name: '滑套卡榫與彈匣釋放鈕', note: '位於左側', explode: [0, -20, -46] },
  magazine: { name: '17 發彈匣', note: '9×19 mm，雙排彈匣', explode: [-24, -62, 0] },
};
const P = Math.PI, T = 22 * P / 180; // 握把後傾角

export function buildGlock17(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x2c2c2f); mats.steel.roughness = .38;

  // ── 滑套 ──
  const sec = poly([[-12.7, -13, .8], [-12.7, 5, 1.2], [-9.2, 9.6, 1.4], [9.2, 9.6, 1.4], [12.7, 5, 1.2], [12.7, -13, .8]]);
  let slide = alongX(sec, -73, 113, 1.1, 3);
  slide = cut(slide, rod(-3, 130, 7.35, .1, 40));                 // 槍管孔
  slide = cut(slide, rod(4, 130, 5.9, .1, 32).translate(0, -9.2, 0)); // 復進簧孔
  slide = cut(slide, box(-68, 104, -20, -7.6, -8.4, 8.4, .4));    // 底部中空
  slide = cut(slide, box(0, 33, -3.6, 24, -7.4, 24, .8));         // 拋殼口：右側與上方
  for (const s of [1, -1]) {
    const grooves: Geo[] = []; for (let i = 0; i < 7; i++) grooves.push(box(-68 + i * 4.6, -65.6 + i * 4.6, -11, 6.2, s > 0 ? 11.9 : -16, s > 0 ? 16 : -11.9, .35));
    slide = cut(slide, ...grooves);
    slide = cut(slide, plate(poly([[92, -16], [120, -16], [120, -9.5], [96, -12.4, 3]]), 8, 0, s * 15.6)); // 前緣斜角
  }
  const rear = cut(box(-66, -53.5, 9.3, 16, -11, 11, .9), box(-70, -50, 11.9, 20, -1.75, 1.75, .1));
  const front = plate(poly([[100, 9.2], [101, 15.7, .8], [106, 15.7, .5], [107, 9.2]]), 3.6, .3);
  G.slide = part().add('steel', slide, box(-19, -.6, -2.6, 1.8, 12, 13.2, .4))
    .add('polymer', rear, front, alongX(poly([[-8, -12, 1], [-8, 3, 2.5], [-5, 6, 2], [5, 6, 2], [8, 3, 2.5], [8, -12, 1]]), -73.7, -72, .5, 2))
    .done();
  // 白點準星與 U 形照門
  const white = new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: .6 });
  const face = (g: THREE.BufferGeometry, x: number, y: number) => { const m = new THREE.Mesh(g, white); m.rotation.y = -P / 2; m.position.set(x, y, 0); return m; };
  const u = poly([[-2.8, 15.4], [-2.8, 10.7, .8], [2.8, 10.7, .8], [2.8, 15.4], [2, 15.4], [2, 11.5, .4], [-2, 11.5, .4], [-2, 15.4]]);
  G.slide.add(face(new THREE.CircleGeometry(1.15, 20), 100.35, 13.4), face(new THREE.ShapeGeometry(u), -66.05, 0));
  G.slide.children[G.slide.children.length - 2].rotation.z = .15;
  G.slide.add(mark(['17   9x19'], 40, 7, 60, -2, -12.76, true, 74), mark(['417 KLR'], 19, 4.4, 17, -2.4, -12.76, true, 86));

  // ── 槍管 ──
  let barrel = lathe([[20, 6.6], [32, 6.9], [104, 6.9], [106, 7.2], [113.2, 7.2], [114, 6.4]], 40);
  barrel = cut(barrel, lathe([[60, 4.5], [112.5, 4.5], [116, 5.4]], 28));
  const chamber = cut(box(.2, 32.8, -9, 9.4, -7.2, 10.6, .8), box(26, 40, -12, -4, -20, 20, .2));
  G.barrel = part().add('bolt', barrel, chamber, plate(poly([[2, -8], [8, -16, 1], [18, -16, 1], [22, -8]]), 9, .5)).add('dark', rod(58, 61, 4.5, .1, 20)).done(0, 0, 0);
  G.barrel.add(mark(['9x19'], 14, 4, 17, 1, 10.65, false, 110));

  // ── 復進簧 ──
  const coils: Geo[] = []; for (let i = 0; i < 24; i++) coils.push(move(rot(clean(new THREE.TorusGeometry(4.3, .55, 6, 20)), 'y', P / 2), 26 + i * 3.4, -9.2, 0));
  G.spring = part().add('bolt', ...coils).add('polymer', move(rod(20, 110, 3, .4, 20), 0, -9.2, 0), move(rod(108.5, 112.6, 5.3, .5, 28), 0, -9.2, 0), move(rod(19, 23, 5.4, .4, 24), 0, -9.2, 0)).done();

  // ── 底把 ──
  let dust = plate(poly([[-71, -13.2], [-73, -17, 2], [-70, -24, 6], [-54, -34, 8], [-10, -34, 4], [-4, -29, 4], [40, -28.6, 2], [46, -28, 3], [108, -27, 2.5], [110, -24, 3], [110, -13.2]]), 25.6, 1.4, 0, 3);
  dust = cut(dust, box(-68, 124, -22, -8, -8, 8, .6));
  for (const s of [1, -1]) dust = cut(dust, box(52, 120, -23.6, -20.6, s > 0 ? 10.4 : -16, s > 0 ? 16 : -10.4, .3)); // 配件導軌側槽
  dust = cut(dust, box(74, 79.2, -30, -25, -20, 20, .3));
  const guard = plate(holed(poly([[-14, -30], [50, -27], [48.5, -36, 5], [46, -45, 4], [47.5, -57, 2.5], [44, -61.5, 3], [10, -61, 10], [-14, -57.5, 4]]),
    poly([[-3, -33, 5], [36, -31.4, 6], [41, -40, 6], [40.5, -56, 5], [8, -56.5, 8], [-4.5, -51, 7]], true)), 13.5, 2.2, 0, 4);
  const guardRib: Geo[] = []; for (let i = 0; i < 6; i++) guardRib.push(box(46.2, 48.4, -56 + i * 2, -55 + i * 2, -5, 5, .3));
  let grip = plate(poly([[-6, -30, 4], [-7, -52, 5], [-15, -63, 5], [-14.5, -69, 4], [-19.5, -78, 6], [-20, -85, 4], [-25.5, -94, 6], [-26.5, -100, 4], [-31, -106, 5], [-34, -118, 2], [-41, -119, 2], [-84, -116, 3], [-88, -110, 5], [-83, -92, 18], [-75, -72, 24], [-64, -46, 14], [-66, -33, 9], [-75, -25, 5], [-74, -18, 4], [-50, -20]]), 30, 9, 0, 8, 5, 12);
  const well = (w: number, d: number, y0: number, y1: number) => move(rot(box(-d / 2, d / 2, y0, y1, -w / 2, w / 2, 1), 'z', -T), -17, -12, 0);
  grip = cut(grip, well(23, 34.5, -160, 30));
  dust = cut(dust, well(23, 34.5, -60, 30));
  const studs: Geo[] = [], stud = (x: number, y: number, z: number, a: number) => { const g = clean(new THREE.ConeGeometry(1.1, .5, 4)); g.rotateY(P / 4); g.rotateX(z > 0 ? P / 2 : -P / 2); g.rotateZ(a); studs.push(g.translate(x, y, z)); };
  for (const s of [1, -1]) for (let r = 0; r < 25; r++) for (let c = 0; c < 13; c++) { const q = -13.5 + c * 2.25, d = 40 + r * 2.4; if (q > 6 && r < 5) continue; stud(-17 - d * Math.sin(T) + q * Math.cos(T), -12 - d * Math.cos(T) + q * -Math.sin(T), s * 15.2, -T); }
  const back: Geo[] = []; for (let i = 0; i < 17; i++) { const d = 50 + i * 3.2; back.push(move(rot(box(-1.4, 1.4, -.7, .7, -7, 7, .4), 'z', -T), -17 - d * Math.sin(T) - 25.6 * Math.cos(T) + Math.sin(i / 16 * P) * -1.2, -12 - d * Math.cos(T) + 25.6 * Math.sin(T), 0)); }
  G.frame = part().add('polymer', dust, guard, grip, ...guardRib, ...studs, ...back)
    .add('steel', pin(25, -20.5, 1.7, -12.9, 12.9, .3), pin(-8.5, -24, 2, -12.9, 12.9, .3), pin(-57, -29.5, 1.7, -13.4, 13.4, .3), box(-66, -56, -14.4, -12, -9.6, 9.6, .4), box(6, 16, -14.4, -12, -9.6, 9.6, .4)).done();
  G.frame.add(mark(['417 KLR'], 15, 3.4, 93, -17, 12.9, false, 86));

  // ── 扳機、操作件 ──
  const tr = plate(poly([[5, -28], [8, -36, 6], [9.5, -43, 5], [14.5, -52, 1.6], [11.5, -53.6, 1.6], [4, -45, 6], [-2, -36, 4], [-3, -28]]), 7.6, 1.6, 0, 4);
  G.trigger = part().add('polymer', cut(tr, box(3, 20, -48.5, -33, -1.5, 1.5, .1)), plate(poly([[3, -33], [8.6, -36, 5], [10.6, -42, 4], [13.6, -48, .8], [6, -47], [2, -40]]), 2.5, .5, 0, 2)).done(1, -28, 0);
  G.controls = part().add('steel', plate(poly([[-38, -15.5, 1.5], [-38, -19, 1.5], [-26, -20.6, 2], [-6, -18.4, 1.5], [-6, -15.6, 1]]), 1.8, .5, -13.6, 2), box(-37.5, -28, -17, -15, -16, -13.2, .6),
    box(17, 24.5, -21.8, -17.4, -14.4, -12.2, .5)).add('polymer', plate(poly([[-18, -41, 2], [-18, -48.5, 2], [-9.5, -48.5, 2], [-9.5, -41, 2]]), 3.4, .9, -15, 3)).done();

  // ── 彈匣 ──
  const at = (q: number, d: number, r = 0): [number, number, number] => [-17 - d * Math.sin(T) + q * Math.cos(T), -12 - d * Math.cos(T) - q * Math.sin(T), r];
  let body = plate(poly([at(16.6, -2, 2), at(16.6, 114), at(-16.6, 114), at(-16.6, -4, 2)]), 22.4, 3, 0, 4);
  body = cut(body, move(rot(box(-15, 15, -6, 6, -5.2, 5.2, .5), 'z', -T), -17, -9, 0));
  const holes: Geo[] = []; for (let i = 0; i < 4; i++) { const [x, y] = at(-12, 32 + i * 19); holes.push(pin(x, y, 1.7, -14, -9, .1, 14)); } body = cut(body, ...holes);
  const base = plate(poly([[-30.5, -117.4, 1.5], [-29, -122.6, 3], [-88, -122.6, 3], [-90, -115.6, 2], [-86, -113.6, 1], [-34, -116.6, 1]]), 29, 2, 0, 4);
  const rounds = new THREE.Group();
  for (let i = 0; i < 2; i++) { const r = round9(mats); r.position.set(-32.5 - i * 3, -4.6 - i * 8.2, i ? -3 : 2.6); r.rotation.z = .1; rounds.add(r); }
  G.magazine = part().add('polymer', body, base).done(); G.magazine.add(rounds);

  const pose = newPose(), a = assemble(INFO, G, 118, [16, 4, 14]);
  const update = () => {
    a.place(pose.explode); const b = pose.bolt * (1 - pose.explode);
    G.slide.position.x -= b * 45; G.barrel.rotation.z = Math.min(b * 6, 1) * .022; G.barrel.position.y -= Math.min(b * 6, 1) * 1.8; G.barrel.position.x -= Math.min(b * 6, 1) * 3;
    const k = 1 - b * .42; G.spring.scale.x = k; G.spring.position.x += 20 * (1 - k);
    G.trigger.rotation.z = -pose.trigger * .2;
    G.magazine.position.x -= pose.mag * 200 * Math.sin(T); G.magazine.position.y -= pose.mag * 200 * Math.cos(T); G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
  };
  update();
  return { spec: GLOCK17, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round9(mats, live), options: {},
    show: { scale: 3.1, center: [16, -50], round: [70, -122] }, view: { eye: () => -.47, hip: [.07, .07, 0], flip: 1.3, flash: .45 } };
}
