import * as THREE from 'three';
import { alongX, box, circle, cut, lathe, merge, move, pin, plate, poly, rail, rod, rot, shade, slot, type Geo } from '../render/geo';
import { gunMaterials, type GunMats } from '../render/materials';

export type PartId = 'barrel' | 'handguard' | 'frontSight' | 'upper' | 'dustCover' | 'boltCarrier' | 'chargingHandle' | 'optic' | 'rearSight'
  | 'lower' | 'trigger' | 'selector' | 'magazine' | 'grip' | 'buffer' | 'stock';
/** 零件名稱與拆解方向（mm） */
export const PARTS: Record<PartId, { name: string; note: string; explode: [number, number, number] }> = {
  barrel: { name: '槍管與鳥籠式消焰器', note: '14.5 吋，1:7 膛線，M203 凹槽', explode: [250, 0, 0] },
  handguard: { name: '四面導軌護木', note: 'MIL-STD-1913 導軌', explode: [130, 0, 0] },
  frontSight: { name: 'A2 準星座與導氣管', note: '兼作導氣座與刺刀座', explode: [185, 78, 0] },
  upper: { name: '上機匣', note: '平頂式，附復進助推器與拋殼導板', explode: [0, 55, 0] },
  dustCover: { name: '防塵蓋', note: '槍機後退時自動彈開', explode: [0, 55, 48] },
  boltCarrier: { name: '槍機與槍機框', note: '七凸筍迴轉閉鎖', explode: [-215, 55, 0] },
  chargingHandle: { name: '拉柄', note: '上膛與排除故障', explode: [-250, 112, 0] },
  optic: { name: 'M68 紅點瞄準鏡', note: '2 MOA 紅點，不受視差影響', explode: [0, 150, 0] },
  rearSight: { name: '摺疊式覘孔照門', note: '裝紅點時可摺下', explode: [-30, 120, 0] },
  lower: { name: '下機匣', note: '7075-T6 鋁合金陽極處理', explode: [0, -45, 0] },
  trigger: { name: '扳機', note: '單發與全自動擊發組', explode: [0, -95, 0] },
  selector: { name: '快慢機', note: '保險、單發、全自動', explode: [0, -45, -55] },
  magazine: { name: '30 發 STANAG 彈匣', note: '5.56×45 mm', explode: [0, -150, 0] },
  grip: { name: 'A2 握把', note: '附指溝', explode: [-35, -105, 0] },
  buffer: { name: '緩衝管', note: '內含緩衝器與復進簧', explode: [-120, -45, 0] },
  stock: { name: '伸縮槍托', note: '收合 757 mm，展開 838 mm', explode: [-215, -45, 0] },
};
const P = Math.PI;

class Part {
  readonly group = new THREE.Group();
  constructor(readonly mats: GunMats) {}
  private bins = new Map<keyof GunMats, Geo[]>();
  add(m: keyof GunMats, ...g: Geo[]) { const b = this.bins.get(m) ?? []; b.push(...g.map(x => shade(x))); this.bins.set(m, b); return this; }
  done(x = 0, y = 0, z = 0) {
    for (const [m, gs] of this.bins) {
      const g = merge(gs); g.translate(-x, -y, -z);
      const mesh = new THREE.Mesh(g, this.mats[m]); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh);
    }
    this.group.position.set(x, y, z); return this.group;
  }
}
/** 5.56×45 彈藥，原點在底緣，朝 +x。live=false 為空彈殼。 */
export function cartridge(mats: GunMats, live = true) {
  const p = new Part(mats);
  p.add('brass', lathe([[0, 4.3], [.4, 4.8], [1.1, 4.8], [1.5, 4.2], [2.6, 4.2], [3.2, 4.78], [36.5, 4.5], [39.5, 3.2], [44.7, 3.18]], 24));
  if (live) p.add('copper', lathe([[44, 2.84], [47, 2.84], [50, 2.55], [53, 1.95]], 20)).add('tip', lathe([[53, 1.95], [55.5, 1.2], [57.4, .5]], 20));
  return p.done();
}
/** 雷雕文字，貼在槍身側面。 */
function mark(lines: string[], w: number, h: number, x: number, y: number, z: number, left: boolean, size = 30) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d')!; g.fillStyle = '#c9cac6'; g.font = `600 ${size}px Arial, sans-serif`; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 4, 4 + i * size * 1.25));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: .75, roughness: .6, metalness: .4, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, y, z); if (left) m.rotation.y = P; return m;
}

export function buildM4A1() {
  const mats = gunMaterials(), G = {} as Record<PartId, THREE.Group>;
  const part = () => new Part(mats);

  // ── 槍管 ──
  const bore = rod(200, 420, 2.85, .1, 16);
  const barrel = cut(lathe([[-14, 12], [0, 12], [1, 9.6], [180, 9.5], [226, 9.5], [228, 9], [245, 9], [247, 7.8], [272, 7.8], [274, 9], [335, 9], [337, 7.6], [354, 7.6]], 48), bore);
  let hider = lathe([[352, 9.2], [353, 10.8], [360, 10.8], [361.5, 11], [390, 11], [393, 9.8], [394, 8.6]], 48);
  hider = cut(hider, rod(362, 420, 6.4, .3, 32));
  const slots: Geo[] = [];
  for (const a of [0, 60, 120, -60, -120]) slots.push(rot(move(rot(plate(slot(376, 0, 23, 3.6), 9, 0), 'x', P / 2), 0, 9.5, 0), 'x', a * P / 180)); // 下方不開槽，避免揚塵
  hider = cut(hider, ...slots);
  for (const s of [1, -1]) hider = cut(hider, box(353.5, 359, 9.6, 14, -8, 8, .2).scale(1, s, 1).clone());
  const nut: Geo[] = [lathe([[0, 15.6], [2, 16.6], [6, 16.6], [6.5, 15.6], [20, 15.6], [21, 14.8]], 40)];
  G.barrel = part().add('steel', barrel, hider, lathe([[349.5, 8.4], [350.3, 9.6], [351.6, 9.6], [352.2, 8.6]], 32), ...nut).add('dark', rod(340, 354.3, 2.8, .1, 16)).done();

  // ── 四面導軌護木 ──
  let core = alongX(poly([[-23, -12, 2], [-23, 12, 2], [-12, 23, 2], [12, 23, 2], [23, 12, 2], [23, -12, 2], [12, -23, 2], [-12, -23, 2]]), 4, 176, 1, 3);
  core = cut(core, rod(-5, 190, 17.6, .1, 48));
  const vents: Geo[] = [];
  for (let q = 0; q < 4; q++) for (let i = 0; i < 8; i++) vents.push(rot(move(rot(plate(slot(20 + i * 20, 0, 13, 6.2), 12, 0), 'x', P / 2), 0, 23, 0), 'x', P / 4 + q * P / 2));
  core = cut(core, ...vents);
  const hg = part().add('anodized', core);
  for (let q = 0; q < 4; q++) hg.add('anodized', rot(move(rail(q ? 10 : 4, q ? 172 : 176), 0, 30, 0), 'x', q * P / 2));
  // 肋條護片（左右、下）
  for (const q of [1, 2, 3]) {
    const s = poly([[-13.4, -5, 1], [-13.4, 1.5, 2.5], [-9, 4.6, 2.5], [9, 4.6, 2.5], [13.4, 1.5, 2.5], [13.4, -5, 1], [11, -5], [11, -.2], [-11, -.2], [-11, -5]]);
    const g: Geo[] = [alongX(s, 48, 150, 1, 3)];
    for (let i = 0; i < 16; i++) g.push(box(51 + i * 6, 54.2 + i * 6, 3.6, 5.9, -9.5, 9.5, .8));
    hg.add('polymer', rot(move(merge(g), 0, 30, 0), 'x', q * P / 2));
  }
  G.handguard = hg.done();

  // ── 準星座 ──
  let fsb = plate(cut2d(poly([[182, 6], [184, 13, 3], [191, 22, 6], [196.5, 57, 4], [196, 70, 1.2], [210, 70, 1.2], [209.5, 57, 4], [215, 22, 6], [222, 13, 3], [222, 6]]),
    poly([[195.5, 21, 2], [210.5, 21, 2], [206.5, 50, 2], [199.5, 50, 2]], true)), 13, 1.2, 0, 3);
  fsb = cut(fsb, box(190, 216, 56.5, 80, -3.6, 3.6, .3));
  for (const s of [1, -1]) fsb = cut(fsb, box(188, 218, 30, 80, s > 0 ? 6.6 : -16, s > 0 ? 16 : -6.6, .2));
  let bands = merge([rod(182, 192, 13.2, .8, 40), rod(212, 222, 13.2, .8, 40)]);
  const lug = plate(poly([[206, -11], [206, -20, 1], [209, -20, .6], [209, -17.5, .6], [215, -17.5, .6], [215, -21, 1], [221, -21, 1.5], [221, -11]]), 9, .6);
  const swivel = move(rot(new THREE.TorusGeometry(9, 1.6, 10, 28).scale(1, .55, 1) as Geo, 'y', P / 2), 187, -18, 0);
  G.frontSight = part().add('steel', fsb, bands, lug, rod(190, 214, 11, .6, 32), swivel, box(184, 190, -15, -11, -3.5, 3.5, .5),
    lathe([[176.5, 16], [177, 20.5], [179.5, 20.5], [180.5, 15]], 40),
    move(rot(rod(56, 66, 1.05, .15, 12), 'z', P / 2), 203, 0, 0), move(rot(rod(56, 58, 2.8, .3, 16), 'z', P / 2), 203, 0, 0),
    pin(187, -9.8, 1.6, -9, 9), pin(217, -9.8, 1.6, -9, 9))
    .add('bolt', move(rod(-20, 200, 2.3, .3, 16), 0, 13.4, 0)).done();

  // ── 上機匣 ──
  const sec = poly([[-8, 23.5], [-8, 19, 3], [-13.5, 12, 6], [-16.4, 3, 8], [-16.4, -5, 5], [-14, -12.6, 1.2], [14, -12.6, 1.2], [16.4, -5, 5], [16.4, 3, 8], [13.5, 12, 6], [8, 19, 3], [8, 23.5]]);
  let up = alongX(sec, -200, 0, .8, 3, 10);
  up = cut(up, rod(-230, 20, 12.9, .1, 40));
  up = cut(up, plate(poly([[-129, -8.6, 2.5], [-62, -8.6, 2.5], [-62, 9.4, 2.5], [-129, 9.4, 2.5]]), 24, 0, 20));
  up = cut(up, box(-197, 5, 14.5, 18.6, -4.2, 4.2, .3)); // 拉柄與導氣鍵溝槽
  const frame = plate(cut2d(poly([[-133, -11.4, 4], [-58, -11.4, 4], [-58, 12, 4], [-133, 12, 4]]), poly([[-129, -8.6, 2.5], [-62, -8.6, 2.5], [-62, 9.4, 2.5], [-129, 9.4, 2.5]], true)), 4.2, .7, 15.2, 3);
  const defl = move(rot(plate(poly([[-131, 13], [-134.5, 20, 1.5], [-140, 23.6, 3], [-146, 22, 4], [-163, 14]]), 15, 2, 0, 4), 'x', P / 2), 0, 1.5, 0);
  const fa = (g: Geo) => move(rot(rot(g, 'y', -2.62), 'z', .1), -166, 1.5, 9);
  const faRibs: Geo[] = []; for (let i = 0; i < 16; i++) faRibs.push(rot(box(24, 31, 5.7, 7, -.55, .55, .2), 'x', i * P / 8));
  const hinge = move(rod(-134, -56, 1.5, .3, 14), 0, -12.6, 17);
  G.upper = part().add('anodized', up, move(rail(-200, 0), 0, 30, 0), frame, defl, fa(lathe([[-4, 9], [16, 8.8], [19, 8.2]], 32)),
    plate(poly([[-20, -11, 1], [0, -11, 1], [0, -4, 2], [-20, -4, 2]]), 34, 1, 0, 3))
    .add('steel', fa(lathe([[17, 5.6], [23, 5.6], [23.6, 6.2], [31, 6.2], [32.4, 5]], 32)), fa(merge(faRibs)), hinge)
    .add('dark', rod(-1, 1, 12.9, .1)).done();

  // 防塵蓋：樞軸在拋殼口下緣，關閉時向上翻
  const cover = merge([plate(poly([[-131, -11.6, 2], [-60, -11.6, 2], [-60, 10.4, 3], [-131, 10.4, 3]]), 1.5, .5, 18.1, 2), box(-104, -88, -4, 3, 18, 19.8, .7), box(-128, -63, 8, 9.4, 18, 19.4, .5)]);
  G.dustCover = part().add('anodized', cover).done(0, -12.6, 17.6);

  // ── 槍機 ──
  let carrier = lathe([[-190, 11.6], [-189, 12.5], [-142, 12.5], [-141, 11.7], [-120, 11.7], [-119, 12.5], [-79, 12.5], [-78, 11.6]], 48);
  carrier = cut(carrier, box(-186, -150, -20, -6, -7, 7, .5));
  carrier = cut(carrier, box(-112, -96, -1, 5, 9.2, 20, .5));
  const lugs: Geo[] = [rod(-80, -58, 7.6, .4, 32), lathe([[-63, 9.4], [-57, 9.4], [-56.4, 8.9]], 32)];
  const bolt = cut(merge([lugs[0]]), rod(-59, -40, 5, .2, 24));
  const tooth: Geo[] = []; for (let i = 0; i < 8; i++) if (i !== 2) tooth.push(rot(box(-63, -56.5, 6.4, 9.6, -2, 2, .5), 'x', i * P / 4));
  const serr: Geo[] = []; for (let i = 0; i < 7; i++) serr.push(rot(box(-140 + i * 2.9, -138.6 + i * 2.9, 11, 12.6, -4, 4, .3), 'x', P / 2 + .1));
  G.boltCarrier = part().add('bolt', carrier, bolt, ...tooth, ...serr, box(-140, -100, 11, 17.4, -3.8, 3.8, .8), move(rod(-102, -84, 3.4, .4, 20), 0, 14.4, 0),
    move(rot(rod(12, 18.4, 2.2, .3, 6), 'z', P / 2), -132, 0, 0), move(rot(rod(12, 18.4, 2.2, .3, 6), 'z', P / 2), -118, 0, 0)).done();

  // ── 拉柄 ──
  const chT = move(rot(plate(poly([[-200, -7, 1], [-203, -12, 2], [-205, -27, 2], [-211, -30, 3], [-215, -24, 2], [-213, -9, 3], [-215, 0, 2], [-213, 9, 3], [-215, 21, 2], [-211, 24, 3], [-205, 21, 2], [-203, 12, 2], [-200, 7, 1]]), 7, 1.2, 0, 3), 'x', P / 2), 0, 18.6, 0);
  const latch: Geo[] = []; for (let i = 0; i < 4; i++) latch.push(box(-206.5 - i * 2, -205.4 - i * 2, 15, 22.2, -23, -15, .3));
  G.chargingHandle = part().add('anodized', chT, box(-204, -45, 14.8, 18.3, -3.9, 3.9, .5), ...latch).done();

  // ── 下機匣 ──
  let well = plate(poly([[-2, -12.7], [-2, -21, 4], [-9, -28, 4], [-14, -31, 3], [-18.5, -70.5, .6], [-87, -70.5, .6], [-87, -12.7]]), 27.4, 1.2, 0, 3);
  const flare = plate(poly([[-17, -65, 1.5], [-17, -72, 1.5], [-88.5, -72, 1.5], [-88.5, -65, 1.5]]), 30, 1.6, 0, 3);
  const mouth = box(-84.2, -21.6, -90, -14, -11.9, 11.9, 1);
  well = cut(well, mouth); const flareC = cut(flare, mouth);
  // 彈匣井側面凹陷板
  for (const s of [1, -1]) well = cut(well, plate(poly([[-29, -38, 3], [-32, -62, 3], [-76, -62, 3], [-76, -38, 3]]), 2, .4, s * 13.9, 2));
  const body = plate(poly([[-85, -12.7], [-85, -56, 6], [-91, -46, 4], [-104, -44, 4], [-140, -44, 2], [-147, -52, 2], [-181, -52, 3], [-192, -40, 8], [-205.5, -23, 3], [-205.5, -12.7]]), 22.6, 1, 0, 3);
  const fence = plate(cut2d(poly([[-89, -20, 4], [-89, -39, 4], [-108, -39, 4], [-108, -20, 4]]), poly([[-92, -23, 3], [-92, -36, 3], [-104, -36, 3], [-104, -23, 3]], true)), 3.4, .8, 12.4, 3);
  let tower = alongX(poly([[-11.2, -34, 3], [-11.2, -20, 4], [-17.6, -8, 6], [-17.6, 5, 8], [-9, 13.4, 5], [9, 13.4, 5], [17.6, 5, 8], [17.6, -8, 6], [11.2, -20, 4], [11.2, -34, 3]]), -205.5, -193, 1.2, 3, 10);
  tower = cut(tower, rod(-203, -180, 13, .1, 40));
  const guard = plate(poly([[-86, -64, 1], [-91, -70.5, 3], [-100, -70.5, 5], [-134, -69, 8], [-146, -54, 4], [-146, -49, 1], [-141, -49, 1], [-132, -65, 7], [-100, -66.8, 5], [-92, -66.4, 3], [-88, -60, 1]]), 11, 1, 0, 3);
  G.lower = part().add('anodized', well, flareC, body, fence, tower, guard,
    ...[1, -1].map(s => box(-196, -168, -26, -12.8, s > 0 ? 9 : -14, s > 0 ? 14 : -9, 2.5)),
    ...[1, -1].map(s => box(-14, -3, -25, -12.8, s > 0 ? 10 : -14.6, s > 0 ? 14.6 : -10, 2)))
    .add('steel', pin(-9, -19, 3.4, -15.4, 15.4), pin(-181, -19.4, 3.4, -14.9, 14.9), pin(-128, -29, 1.95, -11.8, 11.8, .4), pin(-113, -34.5, 1.95, -11.8, 11.8, .4), pin(-139, -25, 1.6, -11.8, 11.8, .4),
      pin(-143, -47, 1.3, -6.2, 6.2, .3), pin(-90, -64, 1.6, -6.2, 6.2, .3),
      // 彈匣釋放鈕（右）
      pin(-98, -29.5, 5.4, 11, 15, .8, 28), ...[0, 1, 2].map(i => box(-102, -94, -27.8 - i * 2.2, -26.8 - i * 2.2, 14.6, 15.5, .3)),
      // 槍機卡榫（左）
      plate(poly([[-91, -15, 2], [-100, -15, 2], [-101, -21, 2], [-97, -26, 2], [-97, -37, 2], [-91, -37, 2]]), 3, .9, -13, 3), box(-101, -90, -23, -14.6, -16.6, -12.5, 1.4))
    .done();
  G.lower.add(mark(['PROPERTY OF U.S. GOVT', 'CARBINE M4A1', 'CAL 5.56 MM', 'SER W 417 208'], 34, 15, -53, -50, -13.05, true, 34),
    mark(['SAFE'], 9, 3, -143.5, -20, -11.4, true, 120), mark(['SEMI'], 9, 3, -152, -17.6, -11.4, true, 120), mark(['AUTO'], 9, 3, -168.5, -28, -11.4, true, 120));

  G.trigger = part().add('steel', plate(poly([[-111, -40], [-113, -50, 5], [-118, -58, 5], [-113, -66.5, 1.6], [-116, -67.5, 1.6], [-122.5, -58, 6], [-120, -47, 4], [-122, -40]]), 6.6, 1.4, 0, 4)).done(-113, -34.5, 0);
  G.selector = part().add('steel', pin(-155, -28.5, 5.2, -14.2, 12, .7, 28), plate(poly([[-159.5, -25.5, 4], [-159.5, -31.5, 4], [-151, -32.6, 3], [-137, -30.6, 2], [-137, -26.4, 2], [-151, -24.4, 3]]), 3.6, 1, -14.4, 3),
    box(-141, -138, -31, -26, -17.4, -14, .8)).done(-155, -28.5, 0);

  // ── 握把 ──
  const gripG = plate(poly([[-144, -46.5, 2], [-149, -66, 8], [-157, -80, 7], [-154.5, -88, 5], [-161, -97, 8], [-176, -139, 7], [-181, -146, 4], [-211, -138, 6], [-209, -128, 6], [-196, -88, 30], [-189, -66, 16], [-199, -53, 7], [-193, -46.5, 3]]), 29, 9, 0, 8, 5.5, 12);
  const checks: Geo[] = [];
  for (const s of [1, -1]) for (let i = 0; i < 11; i++) { const y = -76 - i * 5, x = -176 - i * 1.75; checks.push(rot(box(-12, 12, -.6, .6, -.7, .7, .3), 'z', .3).translate(x, y, s * 14.5) as Geo); }
  G.grip = part().add('polymer', gripG, ...checks).done();

  // ── 緩衝管 ──
  let castle = rod(-222, -212, 17.6, .7, 40); const notch: Geo[] = [];
  for (let i = 0; i < 8; i++) notch.push(rot(box(-224, -218.5, 15.6, 20, -2.4, 2.4, .2), 'x', i * P / 4)); castle = cut(castle, ...notch);
  G.buffer = part().add('anodized', rod(-392, -200, 14.6, 1, 44), plate(poly([[-388, -13], [-388, -18.4, 1.5], [-226, -18.4, 1.5], [-226, -13]]), 9, .8))
    .add('steel', castle, alongX(poly([[-11, -26, 3], [-18, -8, 6], [-18, 6, 8], [-9, 14, 6], [9, 14, 6], [18, 6, 8], [18, -8, 6], [11, -26, 3]]), -211.8, -206, .7, 2)).done();

  // ── 伸縮槍托 ──
  let tube = alongX(poly([[-19, -8, 6], [-19, 10, 10], [-9, 19.4, 8], [9, 19.4, 8], [19, 10, 10], [19, -8, 6], [10, -23, 4], [-10, -23, 4]]), -437, -290, 2, 4, 10);
  tube = cut(tube, rod(-395, -270, 14.9, .1, 44));
  tube = cut(tube, box(-395, -270, -19.4, -10, -5, 5, .3));
  let web = plate(cut2d(poly([[-292, -17], [-296, -27, 4], [-322, -33, 10], [-352, -44, 14], [-398, -96, 12], [-414, -108, 6], [-437, -108, 3], [-437, -10], [-292, -10]]),
    slot2(-424, -62, 7, 34)), 24, 2.4, 0, 4);
  for (const s of [1, -1]) {
    const z = s * 12.5;
    web = cut(web, plate(poly([[-366, -30, 3], [-366, -46, 4], [-388, -46, 3], [-388, -30, 3]]), 8, .5, z, 2), plate(poly([[-393, -30, 3], [-393, -46, 3], [-414, -46, 3], [-414, -30, 3]]), 8, .5, z, 2),
      plate(poly([[-376, -51, 4], [-393, -72, 4], [-393, -51, 3]]), 8, .5, z, 2), plate(poly([[-398, -51, 3], [-398, -80, 4], [-414, -96, 4], [-414, -51, 3]]), 8, .5, z, 2));
  }
  const lever = plate(poly([[-318, -27, 2], [-318, -36, 3], [-326, -39, 3], [-362, -49.5, 3], [-364, -45, 2], [-346, -36, 5], [-336, -27, 3]]), 15, 1.4, 0, 3);
  const pad: Geo[] = [plate(poly([[-436.5, 21, 3], [-444, 20, 4], [-444, -106, 5], [-436.5, -111, 3]]), 35, 2.4, 0, 4)];
  for (let i = 0; i < 15; i++) pad.push(box(-444.7, -443, 12 - i * 8, 15 - i * 8, -14.5, 14.5, .6));
  G.stock = part().add('polymer', tube, web, alongX(poly([[-15, -105, 4], [-15, 16, 6], [15, 16, 6], [15, -105, 4]]), -437.5, -431, 1.4, 3)).add('steel', pin(-341, -31, 2.4, -9, 9)).add('polymer', lever).add('rubber', ...pad).done();

  // ── 彈匣：上段直、下段曲率 ──
  const C = 30.4, path = (t: number) => { // t: 0..1 → 中心點與切線角
    const L = 182 * t, S = 78, R = 330;
    if (L <= S) return { x: -53, y: -13 - L, a: 0 };
    const a = (L - S) / R; return { x: -53 + R * (1 - Math.cos(a)), y: -13 - S - R * Math.sin(a), a };
  };
  const strip = (o0: number, o1: number, t0: number, t1: number, r = 0) => {
    const N = 14, A: Pt3[] = [], B: Pt3[] = [];
    for (let i = 0; i <= N; i++) { const q = path(t0 + (t1 - t0) * i / N), c = Math.cos(q.a), s = Math.sin(q.a); A.push([q.x + o1 * c, q.y + o1 * s, i % N ? 0 : r]); B.push([q.x + o0 * c, q.y + o0 * s, i % N ? 0 : r]); }
    return poly([...A, ...B.reverse()]);
  };
  let magBody = plate(strip(-C, C, 0, 1), 22.4, 2.2, 0, 4);
  magBody = cut(magBody, box(-80, -25, -24, -5, -7.5, 7.5, .5));
  const e = path(1), floor = move(rot(box(-C - 1.8, C + 2.4, -4.5, 1, -12.8, 12.8, 1.3), 'z', e.a), e.x, e.y, 0);
  const ribs = [[-24.5, -17], [-4, 4], [17, 24.5]].map(([a, b]) => plate(strip(a, b, .42, .95, 3), 24.2, .9, 0, 3));
  const rounds = new THREE.Group();
  for (let i = 0; i < 2; i++) { const r = cartridge(mats); r.position.set(-81, -11.5 - i * 7.6, i ? -4 : 4); rounds.add(r); }
  G.magazine = part().add('magazine', magBody, floor, ...ribs).add('polymer', box(-80, -26, -23.5, -21, -7.4, 7.4, .5)).done();
  rounds.name = 'rounds'; G.magazine.add(rounds);

  // ── 照門 ──
  const leaf = alongX(cut2d(poly([[-4, 36], [-4, 54, 3], [-7, 60, 4], [-7, 72.6, 6.5], [7, 72.6, 6.5], [7, 60, 4], [4, 54, 3], [4, 36]]), circlePath(3.1, 0, 66)), -179, -176, .7, 2, 14);
  G.rearSight = new THREE.Group();
  const flip = part().add('steel', leaf, move(rot(rod(6.5, 12, 3.8, .6, 20), 'y', -P / 2), -177.5, 61, 0)).done(-177.5, 37, 0); flip.name = 'flip';
  G.rearSight.add(part().add('anodized', railClamp(-190, -165, 35), box(-184, -171, 33, 41, -10, -6, 1), box(-184, -171, 33, 41, 6, 10, 1)).add('steel', pin(-177.5, 37, 2, -11.5, 11.5)).done(), flip);

  // ── M68 紅點 ──
  let ot = lathe([[-142, 17.5], [-141, 19], [-128, 19], [-126.5, 17.6], [-74, 17.6], [-72, 20], [-52, 20], [-51, 18.6]], 56);
  ot = cut(ot, rod(-160, -30, 15.6, .1, 56));
  const knob = (g: Geo) => g, cap = () => lathe([[16.6, 8.8], [22, 8.8], [22.5, 8.2], [27, 8.2], [28.2, 7]], 32);
  const knurl: Geo[] = []; for (let i = 0; i < 20; i++) knurl.push(rot(box(-103, -90, 7.6, 8.6, -.6, .6, .2), 'x', i * P / 10));
  const bat = (g: Geo) => move(g, 0, -14.5, 21);
  const optic = part().add('anodized', move(ot, 0, 66, 0),
    move(rot(cap(), 'z', P / 2), -100, 66, 0), move(rot(cap(), 'y', -P / 2), -100, 66, 0),
    move(bat(rod(-118, -88, 7.6, .8, 32)), 0, 66, 0), move(bat(merge(knurl)), 0, 66, 0), move(bat(rod(-87, -79, 8.8, .8, 32)), 0, 66, 0),
    railClamp(-122, -78, 42), box(-118, -82, 38, 49.4, -11, 11, 2),
    move(alongX(cut2d(circle(21.4) as THREE.Shape, circlePath(17.6)), -108, -92, 1, 2, 20), 0, 66, 0))
    .add('dark', move(cut(rod(-140, -54, 15.75, .1, 56), rod(-160, -30, 15.45, .1, 56)), 0, 66, 0))
    .add('steel', pin(-100, 25, 7.4, 11, 21, 1, 28), pin(-112, 47, 2.4, -12.5, 12.5), pin(-88, 47, 2.4, -12.5, 12.5));
  G.optic = optic.done();
  const glass = (x: number, tint: number, o: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(15.6, 48), new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0, roughness: .03, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 })); m.rotation.y = P / 2; m.position.set(x, 66, 0); return m; };
  G.optic.add(glass(-55, 0x7a4a5a, .13), glass(-139, 0x20303a, .05), redDot());

  // ── 組合 ──
  const root = new THREE.Group(), body3 = new THREE.Group(); body3.scale.setScalar(.001); root.add(body3);
  for (const id of Object.keys(PARTS) as PartId[]) { const g = G[id]; g.name = id; g.userData.home = g.position.clone(); body3.add(g); }
  const muzzle = new THREE.Object3D(); muzzle.position.set(398, 0, 0); const port = new THREE.Object3D(); port.position.set(-95, 2, 20); body3.add(muzzle, port);

  /** 姿態：所有動畫由這幾個值決定 */
  const pose = { explode: 0, bolt: 0, cover: 0, trigger: 0, mode: 1, mag: 0, charge: 0, collapsed: 0, optic: true, magVisible: true, rounds: 2 };
  const v = new THREE.Vector3();
  const update = () => {
    for (const id of Object.keys(PARTS) as PartId[]) G[id].position.copy(G[id].userData.home).add(v.fromArray(PARTS[id].explode).multiplyScalar(pose.explode));
    G.boltCarrier.position.x -= pose.bolt * 68 * (1 - pose.explode);
    G.chargingHandle.position.x -= pose.charge * 72;
    G.stock.position.x += pose.collapsed * 81;
    G.dustCover.rotation.x = Math.max(pose.cover, 0) * 2.75;
    G.trigger.rotation.z = -pose.trigger * .22;
    G.selector.rotation.z = -pose.mode * P / 2;
    G.magazine.position.y -= pose.mag * 260; G.magazine.position.x += pose.mag * 30; G.magazine.rotation.z = pose.mag * .15; G.magazine.visible = pose.magVisible;
    rounds.children.forEach((c, i) => c.visible = i < pose.rounds);
    G.optic.visible = pose.optic; flip.rotation.z = pose.optic ? P / 2 : 0;
  };
  update();
  return { root, parts: G, mats, muzzle, port, pose, update };
}
export type GunModel = ReturnType<typeof buildM4A1>;

type Pt3 = [number, number, number];
function cut2d(s: THREE.Shape, hole: THREE.Path) { s.holes.push(hole); return s; }
function circlePath(r: number, x = 0, y = 0) { const p = new THREE.Path(); p.absarc(x, y, r, 0, P * 2, true); return p; }
function slot2(cx: number, cy: number, w: number, h: number) { return new THREE.Path(slot(cx, cy, w, h).getPoints(8)); }
function railClamp(x0: number, x1: number, top: number) {
  return alongX(poly([[-14, 21.5, 1.5], [-14, 32, 3], [-10, top, 2], [10, top, 2], [14, 32, 3], [14, 21.5, 1.5], [10.8, 21.5, .5], [10.8, 30.2], [-10.8, 30.2], [-10.8, 21.5, .5]]), x0, x1, .9, 3);
}
/** 準直紅點：依視線方向計算，移動頭部時紅點仍指向同一遠點。 */
function redDot() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(15.4, 40), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTilt: { value: 0 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vL; uniform vec3 uCam; uniform float uTilt;
      void main(){ vec3 d=normalize(vL-uCam); if(d.z>0.) discard; vec2 a=vec2(d.x, d.y+uTilt)/-d.z; float r=length(a), w=max(fwidth(r),1e-5);
        float R=max(.0006, w*1.6); float c=1.-smoothstep(R-w,R+w,r); float g=exp(-r*r/(R*R*5.))*.2;
        gl_FragColor=vec4(vec3(1.,.07,.03)*(c*2.5+g),1.); }`,
  }));
  m.name = 'dot'; m.rotation.y = -P / 2; m.position.set(-60, 66, 0); m.renderOrder = 5;
  const inv = new THREE.Matrix4();
  m.onBeforeRender = (_r, _s, cam) => { inv.copy(m.matrixWorld).invert(); (m.material as THREE.ShaderMaterial).uniforms.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv); (m.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
  return m;
}
