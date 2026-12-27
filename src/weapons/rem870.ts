import * as THREE from 'three';
import { REM870 } from '../data/weapons';
import { alongX, band, box, cut, lathe, loft, merge, move, pin, plate, poly, rod, rot, type Geo, type Sec } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { assemble, mark, newPose, Part, pebbles, round12, sym, type Gun, type PartInfo } from './kit';

/** Remington 870：依正側面照描出輪廓（木製槍托、加長彈倉）。原點為槍管軸線；槍管 457 mm、全長 978 mm。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '槍管', note: '457 mm，12 號，珠型準星', explode: [170, 40, 0] },
  tube: { name: '管狀彈倉', note: '含延長管，共 6 發', explode: [170, -30, 0] },
  forend: { name: '護木與推桿', note: '每發之後拉到底再推回', explode: [110, -96, 0] },
  bolt: { name: '槍機', note: '單凸筍閉鎖於槍管延伸套', explode: [-20, 84, 0] },
  receiver: { name: '機匣', note: '整塊鋼材銑製', explode: [0, 0, 0] },
  lower: { name: '擊發組與護弓', note: '後緣附保險橫銷', explode: [-10, -70, 0] },
  trigger: { name: '扳機', note: '單發', explode: [10, -120, 0] },
  shell: { name: '霰彈', note: '2¾ 吋，由機匣下方逐發裝填', explode: [10, -84, 0] },
  stock: { name: '胡桃木槍托', note: '半手槍式握把，橡膠托底', explode: [-130, 0, 0] },
};
const P = Math.PI, TY = -30, TRAVEL = 84;

export function buildRem870(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.steel.color.set(0x232326); mats.steel.roughness = .44; mats.bolt.color.set(0x2c2c2e); mats.walnut.color.offsetHSL(.006, -.06, .004);

  // ── 槍管 ──
  const brl = cut(lathe([[-54, 13], [-30, 13], [20, 11.6], [90, 10.6], [413, 10], [414, 9.6]], 48), rod(200, 440, 8.9, .1, 36));
  G.barrel = part().add('steel', brl, box(391, 397, 8, 12, -1.6, 1.6, .6)).add('brass', move(new THREE.SphereGeometry(1.9, 18, 14), 394, 12.6, 0)).add('dark', rod(198, 409, 8.85, .1, 24)).done();

  // ── 管狀彈倉 ──
  const knurl: Geo[] = []; for (let i = 0; i < 28; i++) knurl.push(rot(box(214.5, 233.5, 12.6, 14.2, -.8, .8, .3), 'x', i / 28 * P * 2)); for (const k of knurl) k.translate(0, TY, 0);
  const clamp = [1, -1].map(s => plate(poly([[354, 7, 3], [354, -9, 2], [352, -12, 2], [352, TY - 12.6, 3], [374, TY - 12.6, 3], [374, -12, 2], [372, -9, 2], [372, 7, 3]]), 4.4, 1.2, s * 11.4, 3));
  G.tube = part().add('steel', move(lathe([[-60, 11.6], [212, 11.6], [213, 13.3], [235, 13.3], [236, 11.8], [406, 11.8], [407, 12.6], [417, 12.6], [420, 11], [423, 7.5], [424, 4]], 44), 0, TY, 0), ...knurl, ...clamp, pin(363, -16, 3.6, -16, 16, .8), box(361.8, 364.2, -16.5, -15.5, 15.6, 16.4, .2)).done();

  // ── 護木 ── 平滑胡桃木，上緣平直、下緣微鼓，兩側有指槽
  const F: Sec[] = [[34, -7.4, 34, -46.4, 17.6, 3.2], [38, -5.4, 38, -49.4, 20, 3.2], [46, -4.6, 46, -51.2, 21, 3.2], [80, -4.4, 80, -52, 21.4, 3.2], [125, -4.4, 125, -52.2, 21.4, 3.2], [170, -4.6, 170, -51.6, 21, 3.2], [198, -5, 198, -50, 20.2, 3.2], [208, -6, 208, -48, 19, 3.2], [213, -8.4, 213, -45, 17, 3.2]];
  let fe = loft(F, 2, 6, 64); fe = cut(fe, move(rod(20, 230, 12, .1, 36), 0, TY, 0)); fe = cut(fe, rod(20, 230, 12.3, .1, 36));
  for (const s of [1, -1]) fe = cut(fe, ...[0, 1, 2].map(i => rot(rod(62, 186, 1.5, 1.2, 14), 'x', 0).translate(0, -22 - i * 6.4, s * 21.9) as Geo));
  G.forend = part().add('walnut', fe).add('bolt', ...[1, -1].map(s => box(-120, 60, -24.5, -14.5, s > 0 ? 11.2 : -13, s > 0 ? 13 : -11.2, .4))).done();

  // ── 機匣 ── 頂面圓弧，後段弧線下降
  let rec = alongX(sym([[13.4, -42.6, 2.4], [14.2, -30, 6], [14.2, 1, 10], [8, 13, 7]]), -240, -51, 1, 3, 12);
  rec = cut(rec, plate(poly([[-191, 40], [-191, 13.2], [-205, 11.6, 20], [-222, 6.4, 16], [-237.6, -1, 3], [-228, -42.6, 1], [-228, -60], [-260, -60], [-260, 40]]), 60, 0));
  rec = cut(rec, alongX(sym([[11, -41, 1], [11.6, -30, 3], [11.6, 0, 6], [7, 10.6, 4]]), -196, -56, .4, 2, 10)); rec = cut(rec, alongX(sym([[11, -41, 1], [11.3, -5, 4], [10.4, 3, 4], [5.2, 8.5, 3]]), -210, -190, .3, 2, 8)); // 後段頂面下降，內腔不可挖穿 rec = cut(rec, rod(-70, -40, 13.02, .1, 48));
  rec = cut(rec, move(rod(-70, -40, 11.62, .1, 44), 0, TY, 0)); rec = cut(rec, box(-214, -40, -25.2, -13.8, -13.4, 13.4, .2)); rec = cut(rec, box(-146, -60, -60, -36, -10.6, 10.6, 1));
  rec = cut(rec, plate(poly([[-137, -15, 4], [-137, 8.4, 9], [-65, 8.4, 5], [-65, -15, 4]]), 20, 0, 16)); // 拋殼口：右側
  rec = cut(rec, box(-221, -200, -60, -30, -4.4, 4.4, .3)); // 扳機穿過底板的槽
  G.receiver = part().add('steel', rec, pin(-220, -30, 3, -14.8, 14.8, .5), pin(-171, -30, 2.2, -14.8, 14.8, .4)).done();
  G.receiver.add(mark(['Remington', 'MODEL 870 MAGNUM'], 52, 11, -100, -8, -14.4, true, 46));

  // ── 槍機 ──
  const body = alongX(sym([[10, -14, 2], [10.8, -4, 4], [10, 2, 4], [5, 7.6, 3]]), -132, -64, 1.2, 3, 10);
  G.bolt = part().add('bolt', cut(body, box(-92, -60, -4, 5, 8.6, 14, .4)), box(-91, -66, -2.4, 3.4, 8, 10.6, .6), box(-140, -88, -26, -14, -9.4, 9.4, 1.4)).done();

  // ── 擊發組與護弓 ──
  const house = merge([box(-228, -148, -45, -34, -9.6, 9.6, 1.6), plate(poly([[-226.6, -40], [-226.4, -56, 4], [-222, -56, 3], [-219, -46, 4], [-212, -44.4], [-212, -40]]), 12.4, 1), plate(poly([[-186, -40], [-181, -47, 4], [-180, -57, 5], [-168, -50, 5], [-158, -43]]), 12.4, 1)].map(g => cut(g, box(-221, -200, -60, -30, -4.4, 4.4, .3))));
  const guard = band([[-224.4, -43], [-223, -57, 9], [-211, -66.4, 7], [-200, -67.4, 8], [-184, -62.6, 12], [-167, -51, 10], [-150, -44.6]], 12.4, 4.6);
  G.lower = part().add('steel', house, guard, pin(-223, -47.5, 3.8, -8.6, 8.6, .7)).done();
  const lifter = part().add('bolt', plate(poly([[-158, -42, 1], [-158, -39, 1], [-66, -39, 1], [-62, -41.6, .6], [-66, -42, .6]]), 19, .8, 0, 2)).done(-156, -40, 0); G.lower.add(lifter);
  G.trigger = part().add('steel', plate(poly([[-204, -41], [-207.6, -50, 5], [-210, -56, 6], [-207.8, -61.4, 1], [-210, -62, 1], [-215, -55, 6], [-216, -48, 5], [-215, -41]]), 7, 1.4, 0, 3)).done(-210, -42, 0);

  // ── 霰彈 ── 原點在底緣，裝填完成前停在彈倉口後方
  G.shell = round12(mats); G.shell.position.set(-124, TY, 0);

  // ── 槍托 ── 上下緣取自照片
  const st = loft([[-236.6, -1, -227, -43, 13.6, 3], [-251, -6, -246, -46.4, 14, 2.6], [-270, -15, -268, -54, 15.4, 2.3], [-284, -21, -283, -66, 16.4, 2.2], [-295, -25.6, -292, -85, 16.6, 2.2], [-305, -27, -301, -94.4, 16.4, 2.2], [-322, -26.4, -320, -90, 16.6, 2.2], [-342, -25, -342, -85.4, 17.6, 2.2], [-362, -27, -362, -90.6, 18.8, 2.2], [-400, -30, -400, -107, 20.4, 2.3], [-450, -35, -450, -127, 21.6, 2.3], [-522, -42.4, -512, -152, 22.2, 2.4]], 1, 6, 52);
  const pad = cut(plate(poly([[-505, -40], [-538, -44, 5], [-546, -56, 14], [-550.6, -78, 30], [-546, -112, 30], [-540, -148, 12], [-533, -161, 4], [-505, -151]]), 43, 6, 0, 5, 5, 12), plate(poly([[-490, -20], [-524, -30], [-522.6, -42], [-512, -153], [-509, -180], [-490, -180]]), 70, 0));
  const vents: Geo[] = []; for (let i = 0; i < 8; i++) { const y = -58 - i * 11.6, x = -536.5 + Math.abs(i - 2.6) * 1.1; vents.push(plate(poly([[x - 3.6, y - 4, .8], [x + 3.6, y - 4, .8], [x, y + 3.4, .8]]), 60, 0)); }
  G.stock = part().add('walnut', st, ...pebbles(st, [[-262, -24], [-280, -34], [-300, -52], [-318, -84], [-304, -86], [-294, -74], [-284, -58], [-264, -46]], 1.7, .95, .45)).add('rubber', cut(pad, ...vents)).done();

  const pose = newPose(), a = assemble(INFO, G, 415, [-100, -3, 17]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode, b = pose.bolt * k;
    G.forend.position.x -= b * TRAVEL; G.bolt.position.x -= b * 74; G.trigger.rotation.z = -pose.trigger * .2;
    // 裝填：霰彈由下方送入，再往前推進彈倉
    const load = pose.magVisible && pose.mag > 0 && k > .99, m = pose.mag, up = Math.min(1, m / .55), fwd = Math.max(0, (m - .55) / .45);
    G.shell.visible = pose.explode > .02 || load; if (load) { G.shell.position.y -= (1 - up) * 90; G.shell.position.x += -30 * (1 - up) + fwd * 72; G.shell.rotation.z = (1 - up) * .5; } else G.shell.rotation.z = 0;
    lifter.rotation.z = load ? .27 : 0;
  };
  update();
  return { spec: REM870, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: () => round12(mats), options: {},
    show: { scale: .88, center: [-68, -65], round: [40, -170] }, view: { eye: () => -.47, hip: [.08, .07, .05], flip: 0 } };
}
