import type { Sight } from '../core/sights';
import * as THREE from 'three';
import type { WeaponSpec } from '../data/weapons';
import { clean, lathe, merge, poly, shade, type Geo, type Pt, type Sec } from '../render/geo';
import type { GunMats } from '../render/materials';

export interface PartInfo { name: string; note: string; explode: [number, number, number] }
/** 所有動畫由這幾個值決定，0–1 為主 */
export interface Pose { explode: number; bolt: number; cover: number; trigger: number; mode: number; mag: number; charge: number; collapsed: number; /** 目前裝的瞄準鏡 */ optic: Sight; magVisible: boolean; rounds: number; /** 霧面彈匣：剛射出一發，剩下的子彈還差幾格（1→0）才被彈簧推到位 */ push: number; lid: number; /** 提把放倒 */ fold: number; /** 彈鏈往供彈盤前進一節的進度 0–1；橋夾式步槍為子彈壓入彈倉的進度 */ feed: number; /** 手動槍機的拉柄抬起程度 */ turn: number; /** 左輪：彈巢轉過幾格、退殼桿推到底的程度、膛內有沒有彈殼 */ spin: number; eject: number; cases: boolean }
export const newPose = (): Pose => ({ explode: 0, bolt: 0, cover: 0, trigger: 0, mode: 1, mag: 0, charge: 0, collapsed: 0, optic: '', magVisible: true, rounds: 2, push: 0, lid: 0, fold: 0, feed: 1, turn: 0, spin: 0, eject: 0, cases: true });
export interface Gun {
  spec: WeaponSpec; root: THREE.Group; parts: Record<string, THREE.Group>; info: Record<string, PartInfo>; mats: GunMats;
  muzzle: THREE.Object3D; port: THREE.Object3D; pose: Pose; update(): void;
  round(live: boolean): THREE.Group; /** 彈鏈的單一鏈節 */ link?(): THREE.Group; /** 透明彈匣：讓 mag（本槍或複製品的彈匣）裡剩 n 發，push 為還沒推到位的格數 */ load?(mag: THREE.Object3D, n: number, push?: number): void;
  /** 展示間：放大倍率與擺放中心（mm） */
  show: { scale: number; center: [number, number]; round: [number, number] };
  /** 第一人稱：瞄準時眼睛在槍身座標的 x（m）、腰射偏移（m）、瞄準時槍口上跳程度 */
  view: { eye(p: Pose): number; /** 瞄準線高度（m）；省略則為機械瞄具的高度 */ sight?(p: Pose): number; hip: [number, number, number]; flip: number };
  options: { stock?: boolean };
}

export class Part {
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
/** 依零件清單組合，並提供拆解位移。 */
export function assemble(info: Record<string, PartInfo>, G: Record<string, THREE.Group>, muzzleX: number, portAt: [number, number, number]) {
  const root = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(.001); root.add(body);
  for (const id of Object.keys(info)) { const g = G[id]; g.name = id; g.userData.home = g.position.clone(); body.add(g); }
  const muzzle = new THREE.Object3D(), port = new THREE.Object3D(); muzzle.position.set(muzzleX, 0, 0); port.position.set(...portAt); body.add(muzzle, port);
  const v = new THREE.Vector3();
  const place = (k: number) => { for (const id of Object.keys(info)) G[id].position.copy(G[id].userData.home).add(v.fromArray(info[id].explode).multiplyScalar(k)); };
  return { root, muzzle, port, place };
}
/** 5.56×45 彈藥，原點在底緣，朝 +x。live=false 為空彈殼。 */
export function round556(mats: GunMats, live = true) {
  const p = new Part(mats);
  p.add('brass', lathe([[0, 4.3], [.4, 4.8], [1.1, 4.8], [1.5, 4.2], [2.6, 4.2], [3.2, 4.78], [36.5, 4.5], [39.5, 3.2], [44.7, 3.18]], 24));
  if (live) p.add('copper', lathe([[44, 2.84], [47, 2.84], [50, 2.55], [53, 1.95]], 20)).add('tip', lathe([[53, 1.95], [55.5, 1.2], [57.4, .5]], 20));
  return p.done();
}
/** 9×19 彈藥，全長 29.7 mm */
export function round9(mats: GunMats, live = true) {
  const p = new Part(mats);
  p.add('brass', lathe([[0, 4.5], [.4, 4.98], [1.2, 4.98], [1.5, 4.4], [2.6, 4.4], [3.3, 4.97], [19.15, 4.83]], 24));
  if (live) p.add('copper', lathe([[18.5, 4.51], [21, 4.51], [24, 4.15], [26.8, 3.15], [28.8, 1.7], [29.7, .6]], 24));
  return p.done();
}
/** 7.62×39 彈藥，全長 56 mm，漆鋼彈殼 */
export function round762(mats: GunMats, live = true) {
  const p = new Part(mats);
  p.add('lacquer', lathe([[0, 5.2], [.4, 5.67], [1.4, 5.67], [1.7, 4.8], [2.8, 4.8], [3.6, 5.62], [30.5, 5.05], [33.6, 4.32], [38.7, 4.3]], 24));
  if (live) p.add('copper', lathe([[38, 3.96], [42, 3.96], [46, 3.55], [50, 2.75], [54, 1.6], [56, .7]], 24));
  return p.done();
}
/** .50 AE 彈藥，全長 40.9 mm，底緣比彈殼小一圈 */
export function round50ae(mats: GunMats, live = true) {
  const p = new Part(mats);
  p.add('brass', lathe([[0, 6.1], [.4, 6.5], [1.5, 6.5], [1.8, 5.6], [3, 5.6], [3.8, 6.9], [32.6, 6.85]], 28));
  if (live) p.add('copper', lathe([[32, 6.35], [34, 6.35], [38, 5.3], [40, 3.9], [40.4, 2.6], [39, 1.6]], 28));
  return p.done();
}
/** 12 號 2¾ 吋霰彈 */
export function round12(mats: GunMats, _live = true) {
  return new Part(mats).add('brass', lathe([[0, 10.6], [.4, 11.2], [1.5, 11.2], [1.8, 10.3], [16, 10.3], [16.4, 10.1]], 32))
    .add('hull', lathe([[16, 10.15], [57, 10.05], [58.5, 9.2], [57.6, 7], [57, 2]], 32)).done();
}
/** .50 BMG 彈藥，全長 138 mm */
export function round50bmg(mats: GunMats, live = true) {
  const p = new Part(mats);
  p.add('brass', lathe([[0, 9.6], [.6, 10.2], [2, 10.2], [2.4, 8.9], [5, 8.9], [6.4, 10.1], [76, 9.1], [84, 7.1], [99, 7.05]], 32));
  if (live) p.add('copper', lathe([[98, 6.5], [106, 6.5], [116, 5.5], [126, 3.7], [134, 1.7], [138, .5]], 28));
  return p.done();
}
/** 雷雕文字，貼在槍身側面。 */
export function mark(lines: string[], w: number, h: number, x: number, y: number, z: number, left: boolean, size = 30, color = '#c9cac6') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d')!; g.fillStyle = color; g.font = `600 ${size}px Arial, sans-serif`; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 4, 4 + i * size * 1.25));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: .75, roughness: .6, metalness: .4, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, y, z); if (left) m.rotation.y = Math.PI; return m;
}
/** 對稱截面：只寫右半邊 (z, y)，由下往上 */
export const sym = (h: Pt[]) => poly([...h, ...[...h].reverse().map(([z, y, r]): Pt => [-z, y, r])]);
export const holed = (s: THREE.Shape, ...h: THREE.Path[]) => { s.holes.push(...h); return s; };
/** 把側面圖上的座標換成槍身座標：圖上 (px, py) 對應 (X, 0)，每單位 k mm；槍口朝左的圖 k 為負 */
export const tracer = (px: number, py: number, X: number, k: number) => {
  const x = (u: number) => X + (u - px) * k, y = (v: number) => (py - v) * Math.abs(k);
  return { x, y, p: (l: Pt[]): Pt[] => l.map(([u, v, r]) => [x(u), y(v), r]), s: (l: Sec[]): Sec[] => l.map(([a, b, c, d, ...w]) => [x(a), y(b), x(c), y(d), ...w] as Sec) };
};
/** 顆粒防滑面：在輪廓 l 內錯落撒上小凸點，並投射貼合 g 的兩側曲面。 */
export function pebbles(g: Geo, l: Pt[], step = 1.6, r = .85, h = .5, sides = [1, -1]): Geo[] {
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), out: Geo[] = [], xs = l.map(p => p[0]), ys = l.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  m.updateMatrixWorld(); const z = new THREE.Vector3(0, 0, 1);
  for (let b = 0; b * step < Math.max(...ys) - y0; b++) for (let a = 0; a * step < Math.max(...xs) - x0; a++) {
    const n = Math.sin(b * 12.99 + a * 78.23) * 43758.5, j = n - Math.floor(n), k = (j * 57.3) % 1, x = x0 + (a + (b % 2) / 2 + (j - .5) * .55) * step, y = y0 + (b + (k - .5) * .55) * step;
    let c = false; for (let i = 0, p = l.length - 1; i < l.length; p = i++) { const [xi, yi] = l[i], [xj, yj] = l[p]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } if (!c) continue;
    for (const q of sides) {
      ray.set(new THREE.Vector3(x, y, q * 90), new THREE.Vector3(0, 0, -q)); const f = ray.intersectObject(m)[0]; if (!f || f.point.z * q < 1) continue;
      const e = new THREE.ConeGeometry(r * (.85 + k * .3), h, 5, 1, false); e.rotateX(q * Math.PI / 2); e.rotateZ(j * 6); e.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(z, f.face!.normal.clone().multiplyScalar(Math.sign(f.face!.normal.z * q || 1) * q))); out.push(clean(e).translate(f.point.x, f.point.y, f.point.z + q * .1));
    }
  }
  return out;
}
