import * as THREE from 'three';
import { M10 } from '../data/weapons';
import { alongX, box, cut, lathe, loft, merge, move, pin, plate, poly, rod, rot, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { round38, screws } from './common';
import { assemble, holed, mark, newPose, Part, pebbles, sym, tracer, type Gun, type PartInfo } from './kit';

/** Smith & Wesson M10：依正側面照描出輪廓（4 吋錐形槍管、方底胡桃木握把）。原點為槍管軸線與彈巢後端的交點；槍管 102 mm、全長 231 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '102 mm 錐形槍管，準星與槍管一體', explode: [70, 14, 0] },
  frame: { name: '槍身', note: 'K 型中型槍身，照門是頂樑上的溝槽', explode: [0, 0, 0] },
  crane: { name: '彈巢架', note: '繞下方的軸往左甩出', explode: [66, -30, 0] },
  cylinder: { name: '彈巢', note: '6 發，每扣一次轉 60 度', explode: [6, 62, 0] },
  ejector: { name: '退殼桿與星形退殼器', note: '往後一推，六發一起退出', explode: [58, -10, 0] },
  magazine: { name: '快速裝彈器', note: '一次裝入 6 發 .38 Special', explode: [16, -80, 0] },
  hammer: { name: '擊錘', note: '擊針裝在擊錘上', explode: [-34, 40, 0] },
  trigger: { name: '扳機', note: '雙動：先轉彈巢、扳開擊錘再擊發', explode: [2, -46, 0] },
  latch: { name: '彈巢釋放鈕', note: '往前推，彈巢即可甩出', explode: [-66, 24, 0] },
  grip: { name: '胡桃木握把', note: '方底，兩側有菱格防滑紋', explode: [-60, -30, 0] },
};
const P = Math.PI, T = tracer(462, 53, 0, -.3165), { x: X, y: Y } = T;
/** 彈巢軸心高度、膛室所在半徑、彈巢架轉軸 */
const CY = Y(89.7), CR = -CY, PY = -34.5, PZ = -7, OPEN = -1.62;

export function buildM10(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.bolt.color.set(0x4c433c); mats.bolt.roughness = .36; mats.walnut.color.set(0x5a2f16); mats.walnut.roughness = .34; // 擊錘與扳機為表面硬化的雜色
  const ax = (g: Geo) => move(g, 0, CY, 0), six = (f: (a: number) => Geo) => [...Array(6)].map((_, i) => f(i / 6 * P * 2));

  // ── 槍管 ── 往槍口收細；準星為半圓形斜坡
  const mz = X(10), brl = cut(lathe([[X(334), 5.6], [X(323), 5.6], [X(322), 8.4], [X(272), 8.3], [X(236), 7.8], [X(100), 6.95], [mz - 1.6, 6.7], [mz - .4, 6.1], [mz, 5.2]], 56), rod(-20, mz + 10, 4.55, .1, 32));
  const blade = plate(poly(T.p([[30, 36], [29, 25, 2], [35, 14, 6], [45, 6.5, 8], [57, 6, 8], [72, 13, 14], [82, 22, 10], [86, 36]])), 3.2, .6), ramp = loft(T.s([[24, 33, 24, 42, 2.4, 3], [40, 30, 40, 42, 2.8, 3], [80, 30, 80, 42, 2.8, 3], [100, 34, 100, 42, 2.2, 3]]), 1, 4, 28);
  const lug = plate(poly(T.p([[108, 70], [117, 82, 6], [122, 90, 2], [122, 100.6, 1], [159, 100.6, 1], [159, 70]])), 7.4, 1.4, 0, 3);
  G.barrel = part().add('blued', brl, blade, ramp, cut(lug, ax(rod(X(175), X(136), 2.5, .1, 24))), pin(X(143), Y(80), .9, -4.1, 4.1, .2)).add('dark', rod(X(330), mz - 4, 4.5, .1, 24)).done();
  const names = [mark(['SMITH & WESSON'], 34, 4, X(148), Y(55), -7.36, true, 52, '#8d929a'), mark(['.38 S.& W. SPECIAL CTG.'], 34, 4, X(148), Y(55), 7.36, false, 40, '#8d929a')]; names.forEach((m, i) => { m.rotation.y += i ? .021 : -.021; }); G.barrel.add(...names); // 字跟著錐形管壁斜

  // ── 槍身 ── 頂樑、彈巢窗、後膛護盾與護弓
  const crane: Pt[] = T.p([[291, 105], [323.5, 105], [323.5, 181], [291, 181]]);
  let fr = plate(holed(poly(T.p([[318, 24], [330, 15, 8], [472, 15, 8], [487, 19, 20], [496, 30, 10], [506, 49, 20], [522, 69, 20], [546, 86, 20], [577, 96, 20], [618, 100.6, 6], [625, 108, 8], [627, 134, 20], [645, 178, 40], [682, 228, 60], [705, 269, 60], [735, 370, 10], [739, 393, 3], [735, 397, 2], [600, 396.4, 3], [595, 390, 3], [598, 356, 5], [598.6, 300, 40], [593, 270, 40], [578, 230, 40], [561, 212, 20], [542, 206, 20], [521, 208, 16], [508, 220, 14], [496, 222], [488, 204, 18], [470, 189, 20], [440, 183.6, 20], [410, 184.6, 20], [386, 190, 16], [366, 206, 16], [350, 212], [344, 203, 8], [337, 198, 10], [321, 192, 10], [287, 192, 2], [286, 181], [318, 181]])),
    new THREE.Path(poly(T.p([[322, 32.4, 1], [322, 147.6, 1], [463, 147.6, 2], [463, 32.4, 3]])).getPoints(6))), 15.6, 2.2, 0, 4, 1.8, 12);
  const nose = alongX(sym([[9, Y(191.6), 2], [9.4, Y(170), 6], [9.4, -5, 8], [8.6, 5, 7], [6.4, 11.4, 5]]), X(321.6), X(272.4), 1, 3, 12);
  const front = cut(cut(nose, plate(poly(T.p([[260, 81], [272, 103, 4], [283.5, 118, 12], [285, 192], [286, 230], [240, 230], [240, 81]])), 40, 0)), rod(X(340), X(260), 8.35, .1, 44)), swing = (r: number) => move(rod(-10, 90, r, .1, 64), 0, PY, PZ), both = (g: Geo, h: Geo) => cut(g, cut(g, h)), yoke = (d: number) => both(plate(poly(crane.map(([x, y, r]) => [x + (x > 45 ? d : -d), y + (y > -30 ? d : -d), r] as Pt)), 40, 0), swing(18.2 + d)); // 甩出時掃過的範圍是以轉軸為圓心的圓柱，超出的部分留給槍身
  const guard = cut(plate(holed(poly(T.p([[350, 205], [345, 222, 20], [349, 243, 20], [358, 262, 20], [374, 276, 20], [396, 285, 20], [435, 292.4, 40], [460, 289, 14], [476, 284, 10], [491, 268, 14], [500, 246, 20], [508, 220, 14], [508, 156], [350, 156]])), new THREE.Path(poly(T.p([[372, 178], [366, 209, 14], [360, 226, 20], [363, 246, 14], [375, 262, 16], [398, 272, 20], [436, 280, 40], [463, 277, 14], [477, 267, 10], [486, 247, 20], [483.6, 220, 20], [478, 178]])).getPoints(8))), 9.4, 2.2, 0, 4, 1.4, 10), box(X(452), X(412), Y(206), Y(160), -3.4, 3.4, .1));
  const shield = cut(ax(lathe([[X(492), 6], [X(484), 11.6], [X(475), 15.4], [X(467), 17], [X(463.4), 17.4]], 56)), box(-30, 3, 5.4, 20, -30, 30, .1), box(-30, 3, -60, Y(151), -30, 30, .1)); // 後膛護盾
  fr = cut(fr, yoke(.1), rod(X(340), X(300), 8.35, .1, 44)); fr = cut(fr, box(X(592), X(496), Y(140), Y(20), -3.7, 3.7, .2)); fr = cut(fr, box(X(452), X(412), Y(206), Y(168), -3.4, 3.4, .2)); // 彈巢架缺口、擊錘槽、扳機槽
  fr = cut(fr, rot(rod(X(500), X(320), 1.5, .2, 12), 'x', 0).translate(0, Y(14.6), 0) as Geo);
  G.frame = part().add('blued', fr, cut(front, yoke(.1)), guard, cut(shield, box(X(520), X(478), Y(122), Y(60), -3.7, 3.7, .2), rod(-3, 3, 5.6, .1, 28)), ...[[478, 172, 2.4], [500, 236, 1.8], [568, 188, 2.2]].map(([a, b, r]) => cut(pin(X(a), Y(b), r, 6.4, 8.2, .3, 20), box(X(a) - 4, X(a) + 4, Y(b) - .35, Y(b) + .35, 7.8, 10, .05)))).done();
  { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.strokeStyle = g.fillStyle = '#8d929a'; g.lineWidth = 5; for (const r of [58, 44]) { g.beginPath(); g.arc(64, 64, r, 0, P * 2); g.stroke(); } g.font = 'italic 700 46px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('S&W', 64, 66, 76); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; // 槍身左側的圓形廠徽
    const m = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 12.4), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: .55, roughness: .6, metalness: .4, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(X(511), Y(158), -7.85); m.rotation.y = P; G.frame.add(m); }
  G.frame.add(mark(['MADE IN U.S.A.', 'SMITH & WESSON', 'SPRINGFIELD, MASS.'], 17, 5.4, X(372), Y(168), 7.85, false, 40, '#8d929a'));

  // ── 彈巢架 ──
  const arm = merge([cut(both(plate(poly(crane.map(([x, y]) => [x, y, .8] as Pt)), 18.6, .9, 0, 3, .5), swing(17.2)), ax(rod(X(340), X(280), 3.1, .1, 24))), cut(box(X(333), X(321), -29.2, CY, -7, 4.6, 1), ax(rod(X(340), X(280), 3.1, .1, 24))), ax(cut(rod(X(336), X(321), 5.2, .5, 36), rod(X(345), X(310), 3.1, .1, 24)))]);
  G.crane = part().add('blued', arm).done(0, PY, PZ);

  // ── 彈巢 ── 六個膛室、六道溝槽、六個定位缺口
  let cyl = lathe([[X(456.6), 16.6], [X(455), 17.7], [X(337), 17.9], [X(334.6), 16.6]], 72);
  cyl = cut(cyl, ...six(a => rot(rod(-5, 60, 4.86, .1, 26).translate(0, CR, 0) as Geo, 'x', a))); cyl = cut(cyl, rod(-5, 60, 3.2, .1, 24));
  cyl = cut(cyl, ...six(a => rot(loft([[X(422), 19.2, X(422), 26, 1.4, 2], [X(414), 16.8, X(414), 27, 4, 2], [X(396), 14.9, X(396), 28, 6.4, 2], [X(320), 14.7, X(320), 28, 6.6, 2]], .5, 5, 26), 'x', a + P / 6)));
  cyl = cut(cyl, ...six(a => rot(merge([box(X(452), X(434), 16.9, 20, -1, 1, .2)]), 'x', a + P / 18)), rot(box(X(456), X(455), 30, 31, 0, 1, .1), 'x', 0));
  G.cylinder = part().add('blued', cyl).done(0, 0, 0); G.cylinder.position.set(0, CY, 0);

  // ── 退殼桿與星形退殼器 ──
  const star = cut(rod(X(459.4), X(456.8), 11.4, .3, 48), ...six(a => rot(rod(-5, 10, 5.05, .1, 26).translate(0, CR, 0) as Geo, 'x', a))), knurl = six(a => rot(box(X(183), X(165), 2.5, 3.2, -.4, .4, .15), 'x', a)).concat(six(a => rot(box(X(183), X(165), 2.5, 3.2, -.4, .4, .15), 'x', a + P / 6)));
  G.ejector = part().add('bolt', star).add('blued', rod(X(458), X(183), 2.5, .2, 24), rod(X(183), X(164), 2.9, .3, 24), ...knurl).done(0, 0, 0); G.ejector.position.set(0, CY, 0);

  // ── 膛內與裝彈器上的子彈 ── 打過的只剩彈殼，彈頭看不到
  const inside = [...Array(6)].map((_, i) => { const g = new THREE.Group(), live = round38(mats), empty = round38(mats, false); g.rotation.x = i / 6 * P * 2; for (const r of [live, empty]) { r.position.set(X(459.2), CR, 0); g.add(r); } live.name = 'live'; empty.name = 'spent'; G.cylinder.add(g); return { g, live, empty }; });
  const clip = part().add('dark', lathe([[-7, 13.4], [-6, 14.6], [-.6, 14.6], [0, 14]], 44), lathe([[-24, 6.4], [-23, 7.6], [-14, 7.6], [-12.6, 5], [-6.6, 5]], 32), ...[...Array(14)].map((_, i) => rot(box(-22.4, -14.6, 7.2, 8.1, -.6, .6, .2), 'x', i / 14 * P * 2))).done(), load = new THREE.Group(); load.name = 'load';
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(), r = round38(mats); g.rotation.x = i / 6 * P * 2; r.position.set(0, CR, 0); g.add(r); load.add(g); } clip.add(load); G.magazine = clip; G.magazine.position.set(X(459.2), CY, 0);

  // ── 擊錘 ──
  G.hammer = part().add('bolt', plate(poly(T.p([[494, 34, 2], [500, 26, 3], [508, 25, 2], [516, 28, 3], [528, 47, 6], [535, 53.6, 4], [543, 53, 3], [553, 42, 6], [566, 36.6, 10], [583, 35.6, 2], [586, 42, 2], [570, 47, 8], [553, 60, 6], [549, 68, 4], [562, 76, 10], [574, 88, 6], [566, 112, 6], [530, 122, 6], [508, 108, 8], [498, 70, 10]])), 6.4, 1.2, 0, 3, 1), loft(T.s([[553, 41, 553, 50, 3.3, 3], [566, 36.8, 568, 47, 4.3, 3], [577, 35.2, 578, 44, 4.6, 3], [584.6, 35.8, 585.6, 42, 4.2, 3]]), .8, 4, 24)).done(X(526), Y(108), 0);

  // ── 扳機 ──
  G.trigger = part().add('bolt', plate(poly(T.p([[411, 184], [413, 192, 5], [419, 203, 8], [427, 217, 8], [429, 233, 10], [424, 247, 10], [414, 256, 8], [399, 262, 1.4], [398, 265, 1.4], [403, 269.6, 2], [414, 268, 8], [432, 255, 14], [442, 238, 14], [445.6, 224, 10], [446, 206, 5], [451, 190, 3], [450, 184]])), 6, 1.7, 0, 4, 1.3)).done(X(438), Y(186), 0);

  // ── 釋放鈕 ──
  const thumb = plate(poly(T.p([[499, 101, 3], [510, 98, 4], [530, 97, 5], [540, 92, 6], [551, 92.6, 6], [558, 104, 8], [556, 121, 8], [547, 130, 6], [531, 129, 5], [524, 121.6, 4], [505, 121, 5]])), 3.4, 1.1, -9.2, 3, 1);
  G.latch = part().add('blued', thumb, ...pebbles(move(thumb, 0, 0, 0), T.p([[533, 98], [551, 96], [555, 106], [553, 120], [545, 127], [533, 126]]), 1.1, .6, .5, [-1])).add('bolt', cut(pin(X(511), Y(110), 2.5, -11.5, -8, .4, 24), box(X(511) - 4, X(511) + 4, Y(110) - .4, Y(110) + .4, -12, -11, .05))).done();

  // ── 握把 ── 兩側木片包住槍身，前後露出一線鋼材
  const wood = loft(T.s([[616, 113, 604, 116, 8.8, 2.4], [623.6, 134, 577, 138, 11, 2.4], [632.6, 160, 562.6, 166, 12.4, 2.5], [648, 190, 561, 196, 13, 2.5], [668, 219, 574, 221, 13.2, 2.5], [687, 247, 589, 247, 13.4, 2.5], [701.6, 279, 598.6, 279, 13.8, 2.5], [713, 311, 602.4, 311, 14.4, 2.5], [724, 343, 602.6, 343, 15.2, 2.5], [731, 372, 600, 372, 16, 2.6], [736, 393, 598.6, 393, 16.6, 2.7]]), 1.2, 5, 60);
  const panel: Pt[] = T.p([[614, 238], [632, 228], [648, 214], [669, 239], [691, 290], [702, 330], [708, 362], [633, 360], [627, 330], [619, 270]]);
  const at = (px: number, py: number) => { const ray = new THREE.Raycaster(new THREE.Vector3(X(px), Y(py), 90), new THREE.Vector3(0, 0, -1)), m = new THREE.Mesh(wood, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); return ray.intersectObject(m)[0]?.point.z ?? 13; }, zm = at(608, 196), zs = at(659, 302);
  G.grip = part().add('walnut', wood, ...pebbles(wood, panel, 1.45, .82, .5)).add('chrome', ...[1, -1].map(s => pin(X(608), Y(196), 5, s > 0 ? zm - 2 : -zm - .5, s > 0 ? zm + .5 : -zm + 2, .5, 36))).add('blued', ...screws([[X(659), Y(302), 2.2]], zs)).done();

  const pose = newPose(); pose.rounds = 6; const a = assemble(INFO, G, mz + 1, [X(470), CY, 0]), home = a.port.position.clone();
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, ang = OPEN * pose.lid * k, c = Math.cos(ang), s = Math.sin(ang), x = CY - PY, z = -PZ;
    // 彈巢、退殼桿跟著彈巢架繞下方的軸轉
    const y1 = PY + x * c - z * s, z1 = PZ + x * s + z * c; G.crane.rotation.x = ang;
    for (const id of ['cylinder', 'ejector']) { G[id].position.y += (y1 - CY) * k; G[id].position.z += z1 * k; G[id].rotation.x = ang + pose.spin * P / 3 * k; }
    G.ejector.position.x -= pose.eject * 19 * k; a.port.position.set(home.x, home.y + y1 - CY, z1);
    inside.forEach(({ live, empty }, i) => { const shot = i < 6 - pose.rounds; live.visible = !shot && pose.cases && pose.explode < .02; empty.visible = shot && pose.cases && pose.explode < .02; for (const r of [live, empty]) r.position.x = X(459.2) - pose.eject * 19 * k; });
    // 裝彈器：由彈巢後方對準膛室推入
    const held = pose.explode > .02 || pose.magVisible && pose.mag > .001; G.magazine.visible = held; load.visible = !pose.cases || pose.explode > .02; G.magazine.position.x -= pose.mag * 62 * k; G.magazine.position.y += (y1 - CY) * k; G.magazine.position.z += z1 * k; G.magazine.rotation.x = ang;
    G.hammer.rotation.z = .62 * pose.bolt * k; G.trigger.rotation.z = -.34 * pose.trigger; G.latch.position.x += Math.min(1, pose.lid * 6) * (1 - Math.max(0, pose.lid * 1.4 - .4)) * 2.6 * k;
  };
  update();
  return { spec: M10, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round38(mats, live), options: {},
    show: { scale: 2.5, center: [26, -38], round: [92, -92] }, view: { eye: () => -.54, hip: [.065, .062, -.055], flip: 1 } };
}
