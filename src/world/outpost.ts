import * as THREE from 'three';
import { RADIO, type Siege } from '../core/defend';
import { ground } from '../core/city';
import type { Mat } from './buildings';
import { depotFixtures } from './depots';
import { Mesher, stamp } from './mesh';
import { both, IRON, lathe, type P, shade, STEEL, TAU } from './parts';
import { plume } from './smoke';
const M = () => new Mesher(), OLIVE: P = [.25, .28, .17], PALE: P = [.62, .60, .42];
/** 指示燈的顏色：完好、受損、快撐不住 */
const GOOD = new THREE.Color(.25, 1, .35), HURT = new THREE.Color(1, .62, .12), BAD = new THREE.Color(1, .10, .05);
/** 無線電台：防水布上的軍用無線電、伸縮天線桿與拉線、手提電瓶 */
function station() {
  const w = M(), t = M(), c = M(), set = depotFixtures().fieldradio; for (const [m, k] of set) stamp(m, k === 'wood' ? w : t, 0, 0, 0, 0, 1, 1.12);
  // 鋪在地上的帆布，邊緣微皺
  const N = 10, q = (i: number, j: number): P => { const u = i / N * 2 - 1, v = j / N * 2 - 1; return [u * 1.5 + .03 * Math.sin(v * 7), .012 + .012 * Math.abs(Math.sin(u * 5 + v * 4)) * (Math.abs(u) > .5 || Math.abs(v) > .5 ? 1 : .3), v * 1.3 + .03 * Math.sin(u * 8)]; }; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) c.quad(q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), q(i, j), 1, shade(OLIVE, .5 + .035 * ((i * 7 + j * 3) % 3)));
  // 天線桿：三節伸縮管、頂端十字振子、三條拉線與地釘
  const ax = -.72, az = -.42, H = 6.2; for (const [y0, y1, r] of [[0, 2.3, .034], [2.2, 4.3, .027], [4.2, H, .019]] as const) t.tube([[ax, y0, az], [ax, y1, az]], r, 9, 1, shade(STEEL, .75)); for (const y of [2.25, 4.25]) lathe(t, ax, az, [[.045, y - .05], [.045, y + .05], [.02, y + .06]], 10, 1, IRON); for (const a of [0, TAU / 4]) t.tube([[ax - Math.cos(a) * .62, H - .12, az - Math.sin(a) * .62], [ax + Math.cos(a) * .62, H - .12, az + Math.sin(a) * .62]], .008, 5, 1, STEEL);
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .5, x = ax + Math.cos(a) * 1.5, z = az + Math.sin(a) * 1.5; t.tube([[ax, 4.2, az], [x, .05, z]], .004, 4, 1, [.5, .48, .4]); t.tube([[x, .14, z], [x - Math.cos(a) * .05, -.05, z - Math.sin(a) * .05]], .012, 5, 1, IRON); } t.tube([[ax, .5, az], [-.5, .35, -.35], [-.35, .95, -.2]], .008, 5, 1, [.05, .05, .05]);
  // 電瓶與接線
  t.box(.78, .14, .1, .34, .26, .22, 1, [.08, .09, .08]); t.box(.78, .285, .1, .35, .03, .23, 1, [.16, .17, .15]); for (const [e, k] of [[-.1, [.5, .06, .04]], [.1, [.06, .06, .07]]] as [number, P][]) { t.tube([[.78 + e, .29, .1], [.78 + e, .33, .1]], .016, 7, 1, k); t.tube([[.78 + e, .33, .1], [.62, .42 + e * .3, .12], [.48, .66, .1]], .009, 5, 1, k); }
  return [[w, 'wood'], [t, 'trim'], [c, 'fabric']] as [Mesher, Mat][];
}
/** 打開的長條武器箱：箱蓋往後掀，內襯有槍形凹槽 */
function chest() {
  const w = M(), t = M(), c = M(), L = 1.7, D = .52, k = shade(PALE, .62), body = (y: number, z: number, h: number, tilt = 0) => { const s = Math.sin(tilt), q = Math.cos(tilt), at = (v: number, u: number): [number, number] => [y + v * q + u * s, z + u * q - v * s]; for (const e of [-1, 1]) { const [a, b] = at(0, e * D / 2); both(w, [-L / 2, a - h / 2 * q, b + h / 2 * s], [L / 2, a - h / 2 * q, b + h / 2 * s], [L / 2, a + h / 2 * q, b - h / 2 * s], [-L / 2, a + h / 2 * q, b - h / 2 * s], 1.2, k); } for (const e of [-1, 1]) { const A = at(-h / 2, -D / 2), B = at(-h / 2, D / 2), C = at(h / 2, D / 2), E = at(h / 2, -D / 2); both(w, [e * L / 2, ...A], [e * L / 2, ...B], [e * L / 2, ...C], [e * L / 2, ...E], 1.2, shade(k, .9)); } return at; };
  const a = body(.17, 0, .30); { const [y, z] = a(-.12, 0); w.box(0, y, z, L, .03, D, 1.2, k); } c.box(0, .25, 0, L - .06, .05, D - .06, 1, [.07, .075, .06]); for (let i = 0; i < 3; i++) c.box(-.1 + i * .06, .277, -.15 + i * .15, 1.15, .006, .07, 1, [.025, .027, .022]);
  const b = body(.50, -.40, .14, -1.25); { const A = b(.07, -D / 2), B = b(.07, D / 2); both(w, [-L / 2, ...A], [L / 2, ...A], [L / 2, ...B], [-L / 2, ...B], 1.2, shade(k, 1.05)); } for (const x of [-.5, .5]) { t.box(x, .2, D / 2 + .008, .06, .1, .016, 1, IRON); w.box(x * 1.2, .17, 0, .05, .31, D + .03, 1.2, shade(k, .8)); } for (const e of [-1, 1]) t.tube([[e * (L / 2 + .02), .2, -.1], [e * (L / 2 + .06), .16, -.05], [e * (L / 2 + .06), .16, .05], [e * (L / 2 + .02), .2, .1]], .012, 6, 1, [.3, .26, .16]); t.box(0, .2, D / 2 + .004, .5, .07, .004, 1, PALE);
  return [[w, 'wood'], [t, 'trim'], [c, 'fabric']] as [Mesher, Mat][];
}
/** 據點防守的無線電台與武器箱；平時不在場景裡 */
export class Outpost {
  readonly root = new THREE.Group(); private box = new THREE.Group(); private led = new THREE.MeshStandardMaterial({ color: 0x080808, emissive: 0xffffff, emissiveIntensity: 9 }); private smoke: THREE.Object3D; private t = 0;
  constructor(mats: Record<Mat, THREE.Material>, time: { value: number }, private glow: THREE.PointLight) {
    const put = (g: THREE.Group, list: [Mesher, Mat][]) => { for (const [m, k] of list) { const o = new THREE.Mesh(m.geo(), mats[k]); o.castShadow = o.receiveShadow = true; g.add(o); } }; put(this.root, station()); put(this.box, chest());
    const lamp = (r: number, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), this.led); o.position.set(x, y, z); this.root.add(o); }; lamp(.035, -.72, 6.25, -.42); lamp(.02, .02, 1.01, .24); lamp(.02, .1, 1.01, .24);
    this.root.add(this.smoke = plume([[0, 1.1, 0, 1]], time, { n: 40, life: 5, rise: 7, r: [.12, 1.3], lean: .12, alpha: .7, tint: [.03, .03, .03], glow: [.12, .05, .02], reach: 4, sky: [.03, .03, .035] })); this.root.add(this.box); this.root.visible = false;
  }
  place(s: Siege | null, day: boolean) { this.root.visible = !!s; if (!s) return; const y = ground(s.x, s.z), a = s.post.yaw; this.root.position.set(s.x, y, s.z); this.root.rotation.y = a; this.box.position.set(s.box.x - s.x, ground(s.box.x, s.box.z) - y, s.box.z - s.z); this.glow.position.set(s.x + .2, y + 1.9, s.z + .7); this.glow.intensity = day ? 4 : 16; }
  /** 指示燈隨耐久變色，越危險閃得越快；剩不到四成時冒煙 */
  update(dt: number, s: Siege) { const u = s.hp / RADIO.hp, c = this.led.emissive; this.t += dt * (u < .35 ? 3 : u < .7 ? 1.6 : .8); c.copy(u < .35 ? BAD : u < .7 ? HURT : GOOD); this.glow.color.copy(c).lerp(new THREE.Color(1, .78, .5), u < .35 ? .35 : .8); this.led.emissiveIntensity = u <= 0 ? 0 : 1 + 3.5 * +(this.t % 1 < .5); this.smoke.visible = u < .4; }
}
