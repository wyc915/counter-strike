import * as THREE from 'three';
import { AUG } from '../data/weapons';
import { alongX, box, cut, lathe, loft, merge, move, pin, plate, poly, rod, rot, slot, type Geo, type Pt } from '../render/geo';
import { gunMaterials } from '../render/materials';
import { lens, redDot, screws, tubeShell } from './common';
import { assemble, holed, mark, newPose, Part, round556, sym, type Gun, type PartInfo } from './kit';

/** Steyr AUG A1：無托配置，全長 790 mm、槍管 508 mm。原點為槍管軸線，機匣前緣約在 x=88。 */
const INFO: Record<string, PartInfo> = {
  barrel: { name: '快換槍管', note: '508 mm，含導氣座', explode: [230, 0, 0] },
  foregrip: { name: '摺疊前握把', note: '兼作換槍管的把手', explode: [170, -90, 0] },
  receiver: { name: '鋁合金機匣', note: '與提把鏡一體壓鑄', explode: [30, 50, 0] },
  optic: { name: '1.5 倍提把鏡', note: '圓環分劃，約等於 300 m 處的人高', explode: [0, 150, 0] },
  charge: { name: '拉柄', note: '左側，可上扣鎖住', explode: [30, 50, -80] },
  bolt: { name: '槍機組', note: '兩支導桿，七凸筍迴轉閉鎖', explode: [-40, 100, 0] },
  hull: { name: '聚合物槍身', note: '墨綠色玻纖尼龍，護弓包住整隻手', explode: [-30, -20, 0] },
  trigger: { name: '扳機', note: '原廠以深淺行程切換單發與連發', explode: [20, -80, 0] },
  selector: { name: '橫推式保險', note: '握把上方', explode: [-20, -20, -60] },
  magazine: { name: '30 發透明彈匣', note: '可直接看見剩餘彈量', explode: [-20, -170, 0] },
  pad: { name: '橡膠托底', note: '取下後可拆出擊發組', explode: [-140, 0, 0] },
};
const P = Math.PI, SY = 68, TRAVEL = 96;

export function buildAUG(): Gun {
  const mats = gunMaterials(), G: Record<string, THREE.Group> = {}, part = () => new Part(mats);
  mats.olive.color.set(0x2d3427); mats.anodized.color.set(0x25272a);

  // ── 槍管 ── 封閉式消焰器、導氣座
  const slits = [0, 60, 120, 180, 240, 300].map(a => rot(plate(slot(372, 0, 30, 3), 9, .1, 9, 1), 'x', (a + 30) * P / 180));
  G.barrel = part().add('steel', lathe([[60, 11.4], [104, 11.4], [106, 9], [150, 8.6], [336, 7.6], [337, 9.6], [346, 9.6], [347, 8.4], [351, 8.4]], 44), cut(cut(lathe([[351, 9.4], [353, 10.8], [390, 10.8], [394.4, 9.6]], 44), rod(355, 390, 5.4, .1, 24), rod(380, 400, 3.4, .1, 20)), ...slits),
    cut(plate(poly([[108, -13, 4], [108, 22, 4], [116, 27, 4], [146, 27, 4], [152, 21, 4], [152, -6, 5], [140, -13, 4]]), 25, 5, 0, 5), rod(90, 170, 8.7, .1, 30)), rod(70, 112, 7, .6, 26).translate(0, 17, 0), rod(150, 164, 7.6, 1, 28).translate(0, 17, 0), ...[0, 1, 2, 3, 4, 5].map(i => rot(box(156, 163, 6.6, 8.6, -1.2, 1.2, .3), 'x', i * P / 3).translate(0, 17, 0) as Geo), pin(130, -7, 3.6, -14.6, 14.6, .7), move(rot(new THREE.TorusGeometry(7.4, 1.5, 10, 26) as Geo, 'y', 0), 145, 6, -16)).add('dark', rod(388, 390, 3.3, .1, 16)).done();

  // ── 前握把 ──
  const fg = loft([[112, -12, 140, -12, 10, 3], [113, -24, 141, -24, 11.6, 2.6], [111, -44, 141, -44, 13, 2.4], [109, -66, 141, -66, 13.6, 2.3], [109, -92, 141, -92, 13.6, 2.3], [111, -112, 141, -112, 12.6, 2.3], [114, -119, 139, -119, 11, 2.4]], 2, 6, 44);
  G.foregrip = part().add('olive', fg, ...[...Array(9)].flatMap((_, i) => [1, -1].map(q => box(114, 137, -41 - i * 8, -38 - i * 8, q > 0 ? 11 : -14.4, q > 0 ? 14.4 : -11, 1.1)))).add('steel', plate(poly([[116, 2, 3], [116, -18, 3], [138, -18, 3], [138, 2, 3]]), 15, 2, 0, 3)).done();

  // ── 機匣與提把鏡座 ──
  let rc = alongX(sym([[13.6, 2, 2], [15.4, 8, 3], [15.4, 30, 4], [10, 37, 4]]), -98, 90, 1.6, 4, 8); rc = cut(rc, box(-94, 70, 10, 32, -11, 11, 2)); rc = cut(rc, plate(slot(8, 24, 142, 6.4), 12, .1, -15, 1), rod(60, 120, 7.4, .1, 24).translate(0, 17, 0)); rc = cut(rc, rod(50, 120, 11.8, .1, 32));
  const post = (p: Pt[]) => cut(plate(poly(p), 22, 5, 0, 5, 5, 8), rod(-200, 200, 16, .1, 40).translate(0, SY, 0));
  G.receiver = part().add('anodized', rc, post([[-92, 30, 2], [-86, 48, 8], [-88, 62, 4], [-58, 62, 4], [-56, 50, 10], [-40, 36, 8], [-38, 30, 2]]), post([[34, 30, 2], [44, 38, 8], [58, 52, 8], [60, 62, 4], [90, 62, 4], [88, 44, 10], [90, 30, 2]]), cut(cut(rod(66, 94, 15.6, 2, 40), rod(40, 130, 11.8, .1, 32)), box(40, 130, 18, 40, -30, 30, .1)))
    .add('steel', pin(-70, 20, 5, -17, 17, .8), box(60, 78, -6, 4, 14, 20, 1.6), ...[0, 1, 2, 3].map(i => box(62 + i * 4, 64 + i * 4, -5, 3, 19.6, 20.8, .3))).done();
  G.receiver.add(mark(['STEYR-DAIMLER-PUCH AG', 'AUSTRIA  5.56x45'], 46, 9, -30, 15.6, -15.7, true, 36));

  // ── 1.5 倍鏡 ── 鏡筒無內壁，目鏡可直接透視
  const shell = tubeShell(mats.anodized, [[-126, 14], [-126, 17.4], [-124, 18.4], [-104, 18.4], [-102, 16.6], [-88, 16.6], [-86, 17.4], [-60, 17.4], [-58, 16.4], [60, 16.4], [62, 17.4], [92, 17.4], [94, 16.4], [104, 16.4], [106, 18.4], [124, 18.4], [126, 17], [126, 14.4]], SY);
  G.optic = part().add('anodized', move(rot(lathe([[15, 7], [20, 7], [21, 6]], 26), 'z', P / 2), 20, SY, 0), move(rot(lathe([[15, 7], [20, 7], [21, 6]], 26), 'y', -P / 2), 20, SY, 0), box(-30, 34, SY + 15.4, SY + 19, -3.4, 3.4, 1), box(-28, -25, SY + 17, SY + 24, -3.4, 3.4, .5), box(29, 32, SY + 17, SY + 24, -.9, .9, .3)).add('rubber', move(cut(rod(-129, -123, 19, 1, 48), rod(-140, -100, 14.2, .1, 44)), 0, SY, 0)).done();
  G.optic.add(shell, redDot(-60, SY, 14.2, .0085, [0, 0, 0], undefined, true), lens(122, SY, 15, 0x5a3a6a, .16), lens(-120, SY, 14.4, 0x20303a, .05));

  // ── 拉柄 ──
  G.charge = part().add('steel', box(58, 74, 21.6, 26.4, -20, -8, 1)).add('polymer', box(56, 76, 18.6, 29.4, -34, -19, 3.4), ...[0, 1, 2].map(i => box(60 + i * 5, 62.4 + i * 5, 17.8, 30.2, -33, -21, .8))).done();

  // ── 槍機組 ──
  G.bolt = part().add('bolt', alongX(sym([[11.6, -8, 3], [12.6, 2, 4], [11, 12, 4], [5, 15, 3]]), -196, -118, 1.6, 3, 8), rod(-122, -110, 8, .6, 28), ...[1, -1].map(q => rod(-190, 48, 4.4, .6, 20).translate(0, 17, q * 5.4)), ...[0, 1, 2, 3, 4, 5, 6].map(i => rot(box(-116, -110, 7, 9, -1.8, 1.8, .4), 'x', i * P / 4))).done();

  // ── 聚合物槍身 ── 握把、護弓與槍托為一體
  const hand = poly([[-38, -27, 9], [-49, -60, 14], [-56, -96, 13], [-18, -101, 34], [22, -70, 34], [38, -27, 9]], true);
  const out: Pt[] = [[-394, 32, 9], [-392, -122, 9], [-372, -124, 9], [-318, -98, 30], [-240, -66, 20], [-196, -56, 6], [-193, -76, 9], [-110, -76, 9], [-106, -54, 6], [-86, -46, 12], [-98, -84, 20], [-106, -112, 9], [-88, -121, 12], [-20, -122, 40], [36, -88, 40], [58, -34, 20], [84, -20, 9], [86, 7, 9], [-60, 8, 6], [-84, 26, 12], [-108, 37, 14], [-200, 39, 20], [-330, 36, 20]];
  let hull = plate(holed(poly(out), hand), 41, 7.5, 0, 8, 6, 12);
  hull = cut(hull, box(-300, 100, -9, 34, -13.4, 13.4, 3)); // 槍機室
  hull = cut(hull, plate(poly([[-178, -12, 3], [-178, 15, 5], [-122, 15, 5], [-122, -12, 3]]), 20, 0, 22)); // 右側拋殼口
  hull = cut(hull, box(-184.6, -117.4, -100, 4, -11.8, 11.8, 1), box(-22, -1, -40, -15, -4.6, 4.6, .3));
  hull = cut(hull, box(-110, 120, 2, 60, -15.8, 15.8, 2)); // 機匣座
  const portL = plate(holed(poly([[-182, -15, 5], [-182, 18, 7], [-118, 18, 7], [-118, -15, 5]]), poly([[-178, -12, 3], [-178, 15, 5], [-122, 15, 5], [-122, -12, 3]], true)), 2.6, .8, 20, 3);
  const capL = plate(poly([[-180, -13, 5], [-180, 16, 7], [-120, 16, 7], [-120, -13, 5]]), 2.4, 1, -20.6, 3);
  const grooves = [1, -1].flatMap(q => [...Array(4)].map((_, i) => plate(slot(-268, 20 - i * 9, 110 - i * 12, 3.4), 2, .8, q * 20.6, 2)));
  const tex = [1, -1].map(q => plate(poly([[-83, -52, 8], [-54, -48, 8], [-60, -106, 8], [-96, -108, 8]]), 2, .8, q * 20.6, 3));
  G.hull = part().add('olive', hull, portL, capL, ...grooves, ...tex).add('steel', pin(-352, -44, 4.6, -21.4, 21.4, .8), pin(-104, 0, 5, -21, 21, .8), ...screws([[72, -8, 3]], 20.4)).add('polymer', plate(poly([[-108, -66, 2], [-108, -80, 2], [-98, -80, 3], [-98, -64, 3]]), 15, 1.6, 0, 3)).done();
  G.hull.add(mark(['STEYR', 'AUG / A1'], 34, 13, -322, -26, -22.4, true, 78, '#aab09a'));

  G.trigger = part().add('steel', plate(poly([[-3, -20], [-4, -34, 6], [-7, -46, 8], [-1, -58, 2], [-5, -60, 2], [-16, -48, 9], [-17, -34, 6], [-17, -20]]), 9, 2, 0, 4)).done(-10, -18, 0);
  G.selector = part().add('steel', pin(-62, -36, 4.6, -24, 24, .8, 26)).add('hull', pin(-62, -36, 4.7, -22.2, -21.2, .1, 26)).done(-62, -36, 0);

  // ── 透明彈匣 ──
  const R = 330, path = (L: number) => { const a = Math.max(0, L - 40) / R; return { x: -151 + R * (1 - Math.cos(a)), y: -10 - Math.min(L, 40) - R * Math.sin(a), a }; };
  const strip = (o0: number, o1: number, l0: number, l1: number, r = 0) => { const N = 16, A: Pt[] = [], B: Pt[] = []; for (let i = 0; i <= N; i++) { const q = path(l0 + (l1 - l0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); A.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); } return poly([...A, ...B.reverse()]); };
  const e = path(176), smoke = new THREE.MeshPhysicalMaterial({ color: 0x5a5348, roughness: .16, metalness: 0, transparent: true, opacity: .52, clearcoat: .6, depthWrite: false });
  const shellM = new THREE.Mesh(merge([plate(strip(-32, 32, 34, 174), 22.6, 3, 0, 5), ...[-20, -4, 12].map(o => plate(strip(o, o + 5, 62, 168, 2), 24.4, 1, 0, 2))]), smoke); shellM.castShadow = true; shellM.renderOrder = 2;
  const rounds = new THREE.Group(), inner = new THREE.Group(); const at = (i: number) => { const q = path(5 + i * 7.6); return { q, z: i % 2 ? -3.9 : 3.9 }; };
  for (let i = 0; i < 20; i++) { const c = round556(mats), { q, z } = at(i); c.position.set(q.x - 28.6 * Math.cos(q.a), q.y - 28.6 * Math.sin(q.a), z); c.rotation.z = q.a; rounds.add(c); }
  const follower = part().add('polymer', box(-28, 28, -5, 1, -8, 8, 1)).done(); inner.add(follower);
  G.magazine = part().add('polymer', cut(plate(strip(-32, 32, 0, 36), 22.6, 2.4, 0, 4), box(-180, -123, -60, 0, -8.4, 8.4, .6)), move(rot(box(-34, 34, -6, 2, -13, 13, 2), 'z', e.a), e.x, e.y, 0)).done(); G.magazine.add(shellM, rounds, inner);

  // ── 托底 ──
  G.pad = part().add('rubber', plate(poly([[-386, 34, 5], [-394, 33, 5], [-395, 10, 20], [-393.6, -60, 60], [-395, -122, 5], [-386, -125, 4]]), 40, 5, 0, 5, 4, 10), ...[...Array(17)].map((_, i) => box(-396, -391, -112 + i * 8, -108 + i * 8, -15, 15, .9))).done();

  const pose = newPose(), a = assemble(INFO, G, 395, [-150, 2, 26]);
  const update = () => {
    a.place(pose.explode); const k = 1 - pose.explode;
    G.bolt.position.x -= pose.bolt * TRAVEL * k; G.charge.position.x -= pose.charge * TRAVEL * k;
    G.trigger.position.x -= pose.trigger * 4.6; // 直拉式扳機
    G.selector.position.z = G.selector.userData.home.z + INFO.selector.explode[2] * pose.explode + (pose.mode ? 3 : -3) * k;
    { const d = pose.mag * 270, r = Math.min(d, 95) / R, C = Math.cos(r), N = Math.sin(r); G.magazine.position.x += 179 * (1 - C) - 50 * N; G.magazine.position.y += -50 * (1 - C) - 179 * N - Math.max(0, d - 95); G.magazine.rotation.z = r; } // 彎彈匣沿自身圓弧滑出 G.magazine.visible = pose.magVisible;
    // 子彈隨彈量往上補：透明彈匣可看見剩餘數
    const n = Math.min(20, Math.ceil(pose.rounds * 20 / 30)); rounds.children.forEach((c, i) => c.visible = i < n); const f = path(8 + Math.min(n, 19) * 7.6); follower.position.set(f.x, f.y, 0); follower.rotation.z = f.a;
  };
  pose.rounds = 30; update();
  return { spec: AUG, parts: G, info: INFO, mats, pose, update, root: a.root, muzzle: a.muzzle, port: a.port, round: live => round556(mats, live), options: {},
    show: { scale: 1.05, center: [0, -30], round: [180, -150] }, view: { eye: () => -.235, hip: [.085, .08, .0], flip: .5 } };
}
