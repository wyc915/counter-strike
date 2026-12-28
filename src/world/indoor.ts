import * as THREE from 'three';
import { rng } from '../core/city';
import { decal } from './buildings';
import { loadKit } from './kit';
import { Mesher } from './mesh';
import { makeTiles, sceneUrl, surface } from './tiles';

/** 室內靶場的淨空尺寸（m）；射擊線在 z=0，靶道朝 -z */
export const HALL = { x: 4, h: 3.5, back: 5, end: -208 };
/** 靶距由近到遠；城市地圖長寬約 220 m，最遠取 200 m */
export const RANGES = [5, 10, 15, 25, 50, 75, 100, 150, 200] as const;
/** 靶道吊軌的 x；射手站在右邊，斜看過去每面靶都不會被前一面擋住 */
export const LANE = -.7, STAND = 1.3;
/** 射手身後的大鏡子（m）：中心 x、底邊高度、寬、高、鏡面所在的 z */
export const MIRROR = { x: STAND, y: .12, w: 2.6, h: 2.2, z: HALL.back - .07 };
type P = [number, number, number]; 
/** 彈著面的材質：決定破口大小、顏色與是否噴火星 */
export type Hard = 'stone' | 'wood' | 'metal' | 'soft';
export interface Impact { k: number; n: THREE.Vector3; kind: Hard; /** 物件最窄處（m），彈孔不可比它大 */ thin: number }
interface Solid { b: THREE.Box3; kind: Hard; thin: number; mesh?: THREE.Mesh }
interface Tube { x: number; z: number; on: number; bad: boolean }

/** 廢棄地下靶場：光照預先算進頂點色，兩百公尺長也只需要三盞即時燈 */
export class Hall {
  readonly root = new THREE.Group(); readonly ready: Promise<void>;
  /** 會照出玩家影子的燈：天花板的與鏡子上方的 */ readonly lamps: THREE.SpotLight[] = [];
  private solids: Solid[] = []; private ray = new THREE.Raycaster();
  private tubes: Tube[] = []; private t = 0; private bad: THREE.MeshBasicMaterial; private near: THREE.PointLight;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.Scene) {
    const wait: Promise<unknown>[] = [], T = makeTiles(r, wait, ['plaster', 'concrete', 'metal', 'wood', 'corrug', 'rubble']), R = rng(77), v = { vertexColors: true }, { x: X, h: H, back: B, end: E } = HALL;
    for (let z = 2.5, i = 0; z > E + 3; z -= 5, i++) { const near = i < 3, bad = i === 4 || (!near && R() < .10), on = near ? 1 : bad ? .5 : R() < .26 ? 0 : .75 + R() * .35; this.tubes.push({ x: i % 2 ? -2.5 : 1.7, z, on, bad }); }
    const m: Record<string, THREE.MeshStandardMaterial> = {
      // 牆：下半截是剝落的綠漆，上半截是發黃的灰泥
      wall: surface(T.plaster, { ...v, wear: .7, streak: .55, moss: .25, glsl: `float pe=sm(.50,.56,n2*.5+n3*.5+.05*sm(.4,0.,vW.y)); float lo=1.-step(1.32+.012*n3,vW.y); vec3 pg=vec3(.115,.175,.130)*(.75+.5*n3); diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.,.93,.78),mix(pg,diffuseColor.rgb*.8,pe),lo); float bd=step(abs(vW.y-1.34),.022)*(1.-pe); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.07,.055),bd);` }),
      roof: surface(T.concrete, { ...v, wear: .8, streak: 0, moss: 0, glsl: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.10,.055),sm(.60,.74,n1*.4+n2*.6)*.6);' }),
      floor: surface(T.concrete, { ...v, wear: .9, moss: 0, glsl: 'wet=.85*sm(.60,.68,n1*.5+n2*.5); diffuseColor.rgb*=.72-.30*wet;' }),
      conc: surface(T.concrete, { ...v, wear: .7, streak: .5, moss: .1 }), wood: surface(T.wood, { ...v, moss: 0, wear: .9 }), berm: surface(T.rubble, { ...v, moss: 0 }),
      metal: surface(T.metal, { ...v, moss: 0, metalness: .4, glsl: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.7)*.8;' }), duct: surface(T.metal, { ...v, moss: 0, metalness: .55, glsl: 'diffuseColor.rgb=mix(vec3(.30,.31,.30)*(.6+.5*n3),diffuseColor.rgb,sm(.5,.66,n2));' }),
    };
    const G: Record<string, Mesher> = {}, M = (k: string) => G[k] ??= new Mesher(), lit = (p: P, n: P): P => this.lit(p, n);
    // ── 牆、地、頂：每公尺切一段，頂點才能記錄燈光明暗 ──
    const sheet = (k: string, at: (a: number, b: number) => P, n: P, A: number, na: number, L: number, nb: number, uv: number) => { const q = M(k); for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const c: P[] = [at(i / na, j / nb), at((i + 1) / na, j / nb), at((i + 1) / na, (j + 1) / nb), at(i / na, (j + 1) / nb)]; q.quad(c[0], c[1], c[2], c[3], [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / na * A / uv, b / nb * L / uv] as [number, number]), c.map(p => lit(p, n))); } };
    const L = B - E, seg = Math.round(L);
    sheet('floor', (a, b) => [-X + a * 2 * X, 0, B - b * L], [0, 1, 0], 2 * X, 6, L, seg, 3.2);
    sheet('roof', (a, b) => [X - a * 2 * X, H, B - b * L], [0, -1, 0], 2 * X, 6, L, seg, 3.2);
    sheet('wall', (a, b) => [-X, b * H, B - a * L], [1, 0, 0], L, seg, H, 4, 3); sheet('wall', (a, b) => [X, b * H, E + a * L], [-1, 0, 0], L, seg, H, 4, 3);
    sheet('wall', (a, b) => [X - a * 2 * X, b * H, B], [0, 0, -1], 2 * X, 8, H, 4, 3); sheet('metal', (a, b) => [-X + a * 2 * X, b * H, E], [0, 0, 1], 2 * X, 8, H, 4, 2);
    const box = (k: string, x: number, y: number, z: number, a: number, b: number, c: number, tint = 1, yaw = 0, uv = 2) => { this.solid(x, y, z, a, b, c, k === 'wood' ? 'wood' : k === 'conc' ? 'stone' : 'metal'); const l = lit([x, y - b / 2, z], [0, 0, 0]).map(q => q * tint) as P; M(k).box(x, y, z, a, b, c, uv, l, yaw); };
    // ── 結構：壁柱與橫梁，愈遠愈能看出距離 ──
    for (let z = 0; z > E + 2; z -= 10) { for (const s of [-1, 1]) box('conc', s * (X - .14), H / 2, z - 7.6, .28, H, .5, .9); box('conc', 0, H - .13, z - 7.6, 2 * X, .26, .4, .8); }
    // ── 管線：右側風管、左側水管與線槽 ──
    for (let z = B - .1; z > E; z -= 4) { const zz = z - 2; box('duct', X - .52, H - .34, zz, .5, .42, 3.94, .9); box('duct', X - .52, H - .34, z, .56, .48, .05, 1.1); if (zz < -40) continue; box('metal', X - .52, H - .06, zz, .04, .14, .04, .7); }
    for (const [x, y, q] of [[-X + .16, H - .22, .055], [-X + .34, H - .16, .035], [-X + .10, 2.55, .025]] as const) { this.solid(x, y, (B + E) / 2, q * 1.8, q * 1.8, L, 'metal'); for (let z = B; z > E; z -= 6) M('metal').tube([[x, y, z], [x, y, z - 6]], q, 7, 1, lit([x, y, z - 3], [0, 0, 0])); }
    // ── 靶軌：兩條平行鋼管，一路通到底 ──
    for (const s of [-1, 1]) this.solid(LANE + s * .16, H - .36, (E + 4) / 2, .036, .036, -E - 8, 'metal');
    for (const s of [-1, 1]) for (let z = -2; z > E + 6; z -= 4) M('metal').tube([[LANE + s * .16, H - .36, z], [LANE + s * .16, H - .36, z - 4]], .02, 6, 1, lit([LANE, H - .4, z - 2], [0, 0, 0]));
    for (let z = -2; z > E + 6; z -= 5) { box('metal', LANE, H - .18, z, .05, .34, .05, .8); box('metal', LANE, H - .35, z, .44, .035, .05, .9); }
    // ── 射擊台：水泥墩、木檯面、隔板 ──
    for (const x of [-3.6, -1.7, 0, 2.6, 3.7]) box('conc', x, .42, -.95, .24, .84, .5, .85); box('wood', -2.62, .87, -.95, 2.7, .06, .62, 1, 0, 1.4); box('wood', 2.42, .87, -.95, 3.1, .06, .62, 1, 0, 1.4); box('wood', -.2, .87, -.95, 2.1, .06, .62, .8, 0, 1.4);
    for (const x of [-1.7, 3.3]) { box('metal', x, 1.55, -.95, .05, 1.35, .05); box('metal', x, 1.55, -.42, .05, 1.35, .05); box('wood', x, 1.55, -.68, .035, 1.2, .55, .8, 0, 1.4); }
    // ── 射手身後的鏡子：背板與鐵框 ──
    { const { x, y, w, h, z } = MIRROR, f = .06; this.solid(x, y + h / 2, z + .03, w, h, .06, 'stone'); box('metal', x, y + h + .34, z - .10, 1.3, .06, .12, 1.3); for (const s of [-1, 1]) M('metal').tube([[x + s * .5, y + h + .36, z - .08], [x + s * .5, y + h + .36, HALL.back]], .012, 5, 1, [.4, .4, .38]); for (const s of [-1, 1]) { box('metal', x + s * (w + f) / 2, y + h / 2, z + .015, f, h + f * 2, .09, .8); box('metal', x, y + h / 2 + s * (h + f) / 2, z + .015, w, f, .09, .8); } }
    // ── 終端：斜鋼板收彈器與沙堤 ──
    { const q = M('metal'), l = lit([0, 1.5, E + 4], [0, 0, 1]); for (let i = 0; i < 5; i++) q.quad([-X, .2 + i * .66, E + 2.4 - i * .1], [X, .2 + i * .66, E + 2.4 - i * .1], [X, .9 + i * .66, E + 1.5 - i * .1], [-X, .9 + i * .66, E + 1.5 - i * .1], 2, l); M('berm').quad([-X, 0, E + 6], [X, 0, E + 6], [X, 1.2, E + 2.4], [-X, 1.2, E + 2.4], 1.6, l); }
    // ── 地面：距離標線 ──
    for (const d of RANGES) { const w = .10 + d * .0012, l = lit([0, 0, -d], [0, 1, 0]).map((q, i) => q * [.95, .68, .16][i]) as P; for (let i = 0; i < 12; i++) if (R() < .86) M('line').box(-X + .4 + i * .66, .004, -d, .62, .006, w, 1, l, 0, 0, false); }
    // ── 汙漬、紙屑、塗鴉、水痕 ──
    const D = M('decal'), flat = (c: number, x: number, z: number, w: number, k = 1, sub?: [number, number, number, number]) => { const a = R() * 6.28, u = Math.cos(a) * w / 2, n = Math.sin(a) * w / 2, y = .008 + R() * .006; decal(D, c, [[x - u - n, y, z + u - n], [x + u - n, y, z + u + n], [x + u + n, y, z - u + n], [x - u + n, y, z - u - n]], lit([x, 0, z], [0, 1, 0]).map(q => q * k) as P, sub); };
    const side = (c: number, s: number, z: number, y: number, w: number, h: number, sub?: [number, number, number, number]) => { const x = s * (X - .012), l = lit([x, y, z], [-s, 0, 0]); decal(D, c, s < 0 ? [[x, y, z + w / 2], [x, y, z - w / 2], [x, y + h, z - w / 2], [x, y + h, z + w / 2]] : [[x, y, z - w / 2], [x, y, z + w / 2], [x, y + h, z + w / 2], [x, y + h, z - w / 2]], l, sub); };
    for (let i = 0; i < 46; i++) { const z = 4 - Math.pow(R(), 1.7) * 120; flat([2, 1, 3, 4, 14, 14][Math.floor(R() * 6)], (R() - .5) * 7, z, .9 + R() * 1.1); } for (let i = 0; i < 26; i++) flat(R() < .5 ? 6 : 15, (R() - .5) * 7, 4 - R() * 150, 1.4 + R() * 2.2);
    for (let i = 0; i < 40; i++) side(12, R() < .5 ? -1 : 1, 4 - R() * 180, 1.35 + R() * .3, 2.6 + R() * 2, 2, [0, 0, 1, 1]);
    for (const [c, s, z, w, top] of [[8, -1, -8.8, 2.4, 1], [10, 1, -5.4, 2.4, 1], [10, -1, -26, 2.6, 0], [11, 1, -19.4, 2.6, 0], [9, -1, -45, 2.8, 0], [11, 1, -33, 2.6, 1]] as const) side(c, s, z, .75, w, w * .5, [0, top / 2, 1, top / 2 + .5]);
    side(4, -1, -3.4, 1.2, 1, 1); side(4, 1, 1.6, 1.15, 1.1, 1.1);
    // ── 燈具 ──
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .95, .80).multiplyScalar(5), fog: false }), bad = this.bad = glow.clone(), dead = new THREE.MeshStandardMaterial({ color: 0x4a4b45, roughness: .5 }), g = [new Mesher(), new Mesher(), new Mesher()];
    for (const q of this.tubes) { box('metal', q.x, H - .30, q.z, .24, .06, 1.3, 1.3, q.on ? 0 : .05); for (const s of [-1, 1]) { g[q.on ? q.bad ? 1 : 0 : 2].box(q.x + s * .055, H - .345, q.z, .032, .032, 1.2); M('metal').tube([[q.x, H, q.z + s * .5], [q.x, H - .28, q.z + s * .5]], .008, 4, 1, [.3, .3, .3]); } }
    g[0].box(MIRROR.x, MIRROR.y + MIRROR.h + .30, MIRROR.z - .10, 1.2, .03, .04); const lamp = new THREE.SpotLight(0xfff0d4, 15, 6, 1.0, .7, 1.3); lamp.position.set(MIRROR.x, MIRROR.y + MIRROR.h + .26, MIRROR.z - .12); lamp.target.position.set(MIRROR.x, 1, 2.4); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .03; lamp.shadow.camera.near = .25; lamp.shadow.radius = 2.5; this.lamps.push(lamp); this.root.add(lamp, lamp.target); // 照亮鏡前的人
    g.forEach((q, i) => { if (q.i.length) this.root.add(new THREE.Mesh(q.geo(), [glow, bad, dead][i])); });
    // ── 送進場景 ──
    const dm = new THREE.TextureLoader().load(sceneUrl('decals')); dm.colorSpace = THREE.SRGBColorSpace; dm.anisotropy = 8;
    Object.assign(m, { decal: new THREE.MeshStandardMaterial({ map: dm, vertexColors: true, roughness: .85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), line: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }) });
    for (const [k, q] of Object.entries(G)) { const o = new THREE.Mesh(q.geo(), m[k]); o.receiveShadow = true; o.castShadow = k === 'wood' || k === 'conc'; if (k === 'decal') o.renderOrder = 1; this.root.add(o); }
    this.brass(R);
    // ── 即時燈：只負責射擊線附近的立體感與影子 ──
    const spot = new THREE.SpotLight(0xffeccb, 60, 26, 1.05, .8, 1.6); spot.position.set(1.7, H - .45, 1.4); spot.target.position.set(-.4, 0, -6); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0006; spot.shadow.normalBias = .03; spot.shadow.camera.near = .3; this.lamps.push(spot);
    this.near = new THREE.PointLight(0xfff0d4, 9, 14, 1.8); this.near.position.set(-2.4, H - .5, -7.5); const far = new THREE.PointLight(0xfff0d4, 14, 22, 1.7); far.position.set(1.6, H - .5, -14); this.root.add(spot, spot.target, this.near, far, new THREE.HemisphereLight(0xf6efdc, 0x8c8470, 2.3)); scene.add(this.root);
    scene.background = new THREE.Color(0x0b0b09); scene.fog = new THREE.FogExp2(0x1b1a15, .0040);
    const es = new THREE.Scene(), room = new THREE.Mesh(new THREE.BoxGeometry(8, 3.5, 40), new THREE.MeshBasicMaterial({ color: 0x2b2a23, side: THREE.BackSide })); es.add(room); for (let i = 0; i < 8; i++) { const q = new THREE.Mesh(new THREE.BoxGeometry(.22, .05, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .94, .80).multiplyScalar(26) })); q.position.set(i % 2 ? -2 : 1.4, 1.5, 14 - i * 5); es.add(q); }
    const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(es, .02, .1, 60).texture; pm.dispose(); scene.environment = env; scene.environmentIntensity = .5; view.environment = env; view.environmentIntensity = .9;
    this.ready = Promise.all([...wait, this.furnish(R)]).then(() => undefined);
  }
  /** 登記一塊會擋子彈的長方體 */
  solid(x: number, y: number, z: number, a: number, b: number, c: number, kind: Hard) { this.solids.push({ b: new THREE.Box3(new THREE.Vector3(x - a / 2, y - b / 2, z - c / 2), new THREE.Vector3(x + a / 2, y + b / 2, z + c / 2)), kind, thin: [a, b, c].sort((p, q) => p - q)[1] }); }
  /** 子彈這一步（p0→p1）最先碰到的面；k 為 0–1 的比例。結構用長方體，雜物用實際模型 */
  hit(p0: THREE.Vector3, p1: THREE.Vector3): Impact | null {
    const { x: X, h: H, back: B, end } = HALL, E = end + 2.4, o = [p0.x, p0.y, p0.z], d = [p1.x - p0.x, p1.y - p0.y, p1.z - p0.z]; let r: Impact | null = null, k = 1;
    const face = (ax: number, at: number, s: number, kind: Hard) => { if (d[ax] * s >= 0) return; const f = (at - o[ax]) / d[ax]; if (f >= 0 && f <= k) { k = f; r = { k, n: new THREE.Vector3().setComponent(ax, s), kind, thin: 9 }; } };
    face(0, -X, 1, 'stone'); face(0, X, -1, 'stone'); face(1, 0, 1, 'stone'); face(1, H, -1, 'stone'); face(2, E, 1, 'metal'); face(2, B, -1, 'stone');
    { const s = (y: number, z: number) => (z - end - 6) * 1.2 + y * 3.6, a = s(p0.y, p0.z), b = s(p1.y, p1.z); if (a > 0 && b <= 0) { const f = a / (a - b); if (f <= k) { k = f; r = { k, n: new THREE.Vector3(0, 3.6, 1.2).normalize(), kind: 'soft', thin: 9 }; } } }
    for (const q of this.solids) {
      const lo = q.b.min.toArray(), hi = q.b.max.toArray(); let t0 = -Infinity, t1 = Infinity, ax = 0; for (let i = 0; i < 3 && t0 <= t1; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) t1 = -Infinity; continue; } let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i]; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; ax = i; } t1 = Math.min(t1, b); }
      if (t0 > t1 || t1 < 0 || t0 > k) continue;
      if (!q.mesh) { if (t0 >= 0) { k = t0; r = { k, n: new THREE.Vector3().setComponent(ax, -Math.sign(d[ax])), kind: q.kind, thin: q.thin }; } continue; }
      const v = new THREE.Vector3(...d), len = v.length(); this.ray.set(p0, v.divideScalar(len)); this.ray.far = len * k; const h = this.ray.intersectObject(q.mesh, false)[0];
      if (h?.face) { const n = h.face.normal.clone().transformDirection(q.mesh.matrixWorld); if (n.dot(v) > 0) n.negate(); k = h.distance / len; r = { k, n, kind: q.kind, thin: q.thin }; }
    }
    return r;
  }
  /** 某點的預算光照；n 為零向量時取平均 */
  lit(p: P, n: P): P {
    let s = .10; const flat = !n[0] && !n[1] && !n[2]; for (const q of this.tubes) { if (!q.on || Math.abs(q.z - p[2]) > 16) continue; for (const o of [-.4, .4]) { const dx = q.x - p[0], dy = HALL.h - .35 - p[1], dz = q.z + o - p[2], d2 = dx * dx + dy * dy + dz * dz + .25, d = Math.sqrt(d2), c = flat ? .55 : Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d); s += q.on * (c * 1.35 + .16) / (d2 * .55 + .7); } }
    s = Math.min(1.5, s); return [s, s * .965, s * .87];
  }
  /** 舊家具與雜物，依所在位置的亮度上色 */
  private async furnish(R: () => number) {
    const kit = await loadKit(), at: Record<string, [number, number, number, number, number?][]> = { sofa: [[-2.3, 0, 4.2, Math.PI]], chair: [[2.9, 0, 2.4, 2.3], [-3.2, 0, 1.5, .6]], drum_r: [[-3.5, 0, -2.2, .4], [3.45, 0, -12, 1], [-3.45, 0, -38, 2]], drum_b: [[-3.4, 0, -3, 2], [3.4, 0, -27, .2]], carton: [[3.3, 0, 3.9, .3], [3.2, 0, 3.2, 1.1], [-3.3, 0, -16, .8]], tyre: [[3.3, 0, -20.5, .5], [3.35, .2, -20.4, 1.5], [-3.3, 0, -31, 1]], bag: [[3.4, 0, -4.2, .8], [2.9, 0, -4.7, 2], [-3.4, 0, -11.5, 1]], utility_a: [[-3.72, 0, 3, Math.PI / 2]], bin: [[3.5, 0, .9, -1.4]], block: [[-3.2, 0, -21, 1.5], [3.2, 0, -62, 1.6]], jug: [[-2.3, .9, -.95, 1]], tin: [[-3.1, .9, -.9, 0], [2.95, .9, -1.05, 2], [-2.9, .9, -1.05, 2]], chest: [[-3.35, 0, 4.3, 1.57]] };
    for (let i = 0; i < 10; i++) at[['carton', 'tyre', 'drum_r', 'bag'][i % 4]].push([(R() < .5 ? -1 : 1) * (3.2 + R() * .3), 0, -48 - R() * 130, R() * 6]);
    const o = new THREE.Object3D(), c = new THREE.Color(), box = new THREE.Box3();
    for (const [k, list] of Object.entries(at)) { if (!kit[k]) continue; box.makeEmpty(); for (const p of kit[k]) { p.g.computeBoundingBox(); box.union(p.g.boundingBox!); } for (const p of kit[k]) { const im = new THREE.InstancedMesh(p.g, p.m, list.length); list.forEach(([x, y, z, yaw], i) => { o.position.set(x, y - box.min.y, z); o.rotation.y = yaw; o.updateMatrix(); im.setMatrixAt(i, o.matrix); const h = new THREE.Mesh(p.g, p.m); h.matrixAutoUpdate = false; h.matrixWorld.copy(o.matrix); this.solids.push({ b: p.g.boundingBox!.clone().applyMatrix4(o.matrix), kind: /drum|tin|utility|bin/.test(k) ? 'metal' : k === 'block' ? 'stone' : k === 'chest' ? 'wood' : 'soft', thin: .2, mesh: h }); const l = this.lit([x, .8, z], [0, 0, 0]); im.setColorAt(i, c.setRGB(...l)); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.root.add(im); } }
  }
  /** 射擊線上散落的舊彈殼 */
  private brass(R: () => number) {
    const n = 260, g = new THREE.CylinderGeometry(.0048, .0052, .034, 8).rotateZ(Math.PI / 2), im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xa8823c, metalness: .8, roughness: .42 }), n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const wall = R() < .3; o.position.set(wall ? 3.3 + R() * .5 : -2 + R() * 5.4, .006, wall ? R() * 3 - .5 : -1.6 + R() * 3.4 * R()); o.rotation.y = R() * 6.28; o.scale.setScalar(.7 + R() * .6); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setScalar(.45 + R() * .6)); } this.root.add(im);
  }
  /** 接觸不良的燈管 */
  update(dt: number) { this.t += dt; const t = this.t, k = Math.sin(t * 1.7) + Math.sin(t * .73 + 1) > .9 ? Math.sin(t * 47) * Math.sin(t * 31) > 0 ? .12 : 1 : 1; this.bad.color.setRGB(1, .95, .80).multiplyScalar(5 * k); }
}
