import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { worn, boneId, BONES, PARENTS, bakedMaterial, maps, bodyGeometry, type Anatomy, anatomy } from './body';
import { noise3 } from './skins';
import { Rig } from './rig';
import type { HandAt } from '../viewmodel';
import type { Gun } from '../weapons/kit';

/** 槍身座標（mm）：握把由扳機推得，其餘逐槍指定 */
interface Hold { half: number; trig: [number, number]; support: [number, number]; pistol?: boolean; /** 握把後傾角 */ rake?: number; charge: [number, number, number]; pump?: boolean; /** 直槍托：右手抬高並順著槍托頸部 */ straight?: boolean;
  /** 支撐手握直立前握把 */ vert?: boolean; /** 拉柄所在零件 */ part?: string; /** 左手勾拉柄 */ hook?: boolean; /** 機蓋把手、彈鏈鋪放處 */ lid?: [number, number, number]; belt?: [number, number, number]; /** 無托：彈匣在握把後方 */ bull?: boolean; /** 雙手握棒，沒有扳機 */ melee?: boolean }
export const HOLD: Record<string, Hold> = {
  bat: { half: 14, trig: [44, 0], support: [-58, 0], charge: [0, 0, 0], melee: true },
  glock17: { half: 15, trig: [10, -42], support: [0, 0], pistol: true, charge: [-60, 6, -16] },
  deagle: { half: 17, trig: [-13, -46], support: [0, 0], pistol: true, charge: [-75, 4, -20] },
  m4a1: { half: 13, trig: [-117, -60], support: [104, -37], charge: [-62, -14, -20] },
  akm: { half: 14, trig: [-161, -46], support: [98, -35], charge: [-62, 8, 46], part: 'carrier' },
  mp5a3: { half: 15, trig: [-120, -80], support: [84, -33], charge: [96, 35, -26], part: 'handle', hook: true },
  rem870: { half: 12, trig: [-209, -54], support: [126, -51], charge: [0, 0, 0], pump: true, straight: true },
  m249: { half: 15, trig: [-170, -84], support: [108, -80], charge: [-46, -2, 44], part: 'charge', lid: [-120, 44, -20], belt: [-96, 38, -46] },
  m82a1: { half: 16, trig: [-368, -74], support: [4, -36], charge: [-160, 8, 44] },
  scarl: { half: 16, trig: [-135, -72], support: [219, -62], charge: [54, 27, -34], part: 'charge', hook: true, vert: true },
  aug: { half: 16, trig: [-6, -42], support: [158, -84], charge: [118, 14, -27], part: 'charge', hook: true, vert: true, bull: true },
  groza: { half: 15, trig: [113, -37], support: [233, -56], charge: [-81, 19, 27], part: 'carrier', vert: true, bull: true },
  vector: { half: 17, trig: [-176, -8], support: [120, -23], charge: [22, 21, -25], part: 'charge', hook: true },
  m10: { half: 15, trig: [10, -54], support: [0, 0], pistol: true, charge: [0, 0, 0] },
  p90: { half: 24, trig: [90, -36], support: [131, -84], charge: [183, -6, -36], part: 'charge', hook: true, vert: true },
  f2000: { half: 20, trig: [64, -57], support: [196, -74], charge: [176, 10, -36], part: 'charge', hook: true, bull: true },
  stakeout: { half: 16, trig: [-196, -52], support: [121, -46], charge: [0, 0, 0], pump: true },
  kar98k: { half: 17, trig: [-194, -76], support: [120, -36], charge: [-217, -42, 38], part: 'bolt', straight: true },
  awm: { half: 22, trig: [-42, -80], support: [212, -59], charge: [-43, -44, 47], part: 'bolt' },
  mg3: { half: 16, trig: [-92, -57], support: [262, -26], charge: [-20, 6, 40], part: 'charge', lid: [-90, 46, -20], belt: [50, 30, -44] },
};
/** 各指往中指靠攏的角度 */
const CLOSE = [.10, 0, -.03, -.08];
/** 拇指三節（掌骨、近節、遠節）的方向：[掌骨方向, 掌心方向, 拇指側]，由張開到閉合；手掌座標，所以不會擺出關節做不到的角度 */
const OPEN = [[.45, .45, .77], [.62, .42, .66], [.72, .42, .55]];
const THUMB: Record<string, number[][]> = {
  grip: [[.42, .74, .52], [.80, .58, .12], [.97, .24, -.05]], // 繞過握把後方，貼著左側朝前
  side: [[.50, .52, .69], [.74, .64, .20], [.82, .57, -.05]], // 托護木：沿左側往上貼，指尖略朝前
  along: [[.42, .70, .58], [.66, .74, .12], [.70, .70, -.12]], // 直槍托：跨過槍托頸部搭到左側
  wrap: [[.42, .74, .52], [.62, .78, .05], [.55, .78, -.30]], // 與四指對握
  bat: [[.18, .84, .50], [.62, .76, -.05], [.90, .30, -.30]], // 由虎口繞過棒柄，搭回食指上
  rest: [[.48, .62, .62], [.74, .52, .42], [.88, .42, .22]], // 放鬆
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, { clamp, lerp } = THREE.MathUtils;
const REST_L: HandAt = { a: 'support', b: 'support', k: 0, arc: 0 }, REST_R: HandAt = { a: 'R', b: 'R', k: 0, arc: 0 };
/** 不貼合槍身的手勢：掌指、近節、遠節的彎曲度 */
const LOOSE: Record<string, number[]> = { slap: [.05, .12, .10], slapUp: [.02, .10, .10], load: [.55, .80, .45], push: [.42, .62, .38], dip: [.60, .85, .50], belt: [.25, .40, .30], pouch: [.25, .45, .30], pouchR: [.30, .50, .35], release: [.10, .18, .12], clip: [.85, 1.15, .6], rod: [.10, .22, .16], round: [.55, .80, .45] };
/** 由右手執行的握點 */
const RIGHT = new Set(['R', 'rack', 'pouchR', 'clip', 'round']);
type Side = 'L' | 'R';
interface Grip { p: THREE.Vector3; q: THREE.Quaternion; c: number[]; /** 拇指三節的方向 */ thumb: THREE.Vector3[]; follow?: 'magazine' | 'forend' | 'charge' | 'lid' | 'cylinder' | 'ejector' }
/** 角色空間 ↔ 槍身空間：角色 +z = 槍口 +x，角色 +x（左）= 槍身 −z */
const toChar = (v: THREE.Vector3) => V(-v.z, v.y, v.x);
/** 掌指關節在指蹼後方約 1 公分；自己與隊友的手都要套用，同一組彎曲角才會得到同樣的手形 */
export function knuckles(A: Anatomy) { for (const s of ['L', 'R'] as const) { const h = A.at(`hand${s}`), d = A.at(`f31${s}`).sub(h).normalize(); [.013, .010, .009, .009].forEach((k, i) => A.rest[boneId(`f${i + 2}1${s}`)].addScaledVector(d, -k)); } return A; }
/** 隊友持槍所需的資料：與第一人稱共用同一組握點 */
export interface Stance { pistol: boolean; melee: boolean; /** 槍托底到原點的距離（m，負值在後） */ butt: number; /** 槍掛在右手骨底下的位置與朝向 */ mount: { p: THREE.Vector3; q: THREE.Quaternion }; /** 左手握點（m，槍身空間換成角色方向） */ support: THREE.Vector3; pose(r: Rig, p: THREE.Vector3, q: THREE.Quaternion): void;
  /** 換彈：雙手依握點移動，gun 的零件須已擺好；belt 為左右腰彈匣袋的位置（角色空間）。回傳槍相對右手骨的位置與朝向 */
  act(r: Rig, p: THREE.Vector3, q: THREE.Quaternion, gun: Gun, L: HandAt, R: HandAt, belt: Record<Side, THREE.Vector3>, shell: number): { p: THREE.Vector3; q: THREE.Quaternion } }

export class Arms {
  readonly root = new THREE.Group(); /** 左手掌中的位置（槍身座標，mm） */ readonly held = new THREE.Vector3(); private rig: Rig; private A: Anatomy; private rest: Record<Side, { d: THREE.Vector3; n: THREE.Vector3; ax: THREE.Vector3; palm: THREE.Vector3 }>;
  /** 把每節手指由掃描時的張開微彎轉成伸直併攏，之後的彎曲角才是真正的關節角 */ private flat = {} as Record<Side, THREE.Quaternion[]>; private grips = new Map<string, Record<string, Grip>>(); private cur: { gun: Gun; g: Record<string, Grip> } | null = null;
  private cuff!: THREE.MeshStandardMaterial;
  /** 袖子與自己的外觀同色 */
  dress(c: THREE.Color) { this.cuff.color.copy(c); }
  constructor(r: THREE.WebGLRenderer) {
    this.A = knuckles(anatomy('soldier'));
    this.rig = new Rig(this.A); this.root.rotation.y = Math.PI / 2; this.root.add(this.rig.root);
    const A = this.A, hand = A.at('handL'), arm = A.at('armL'), ax = hand.clone().sub(arm), al = ax.length(); ax.normalize(); const T = (p: THREE.Vector3) => V(Math.abs(p.x), p.y, p.z).sub(arm).dot(ax) / al;
    const off = (p: THREE.Vector3) => { const q = V(Math.abs(p.x), p.y, p.z).sub(arm); return q.addScaledVector(ax, -q.dot(ax)).length(); };
    const glove = bodyGeometry('soldier', ['body'], p => .0016 + .0035 * (1 - ss(T(p), .96, 1.02)), p => T(p) > .80 && p.y > .7);
    const sleeve = bodyGeometry('soldier', worn('soldier', 'cloth'), p => { const t = T(p); return .0015 - .009 * ss(t, .45, .7) + .004 * noise3(p.x * 26, p.y * 30, p.z * 26) * (1 - ss(t, .80, .9)); }, p => { const t = T(p); return t > .20 && t < .99 && off(p) < .14; });
    this.box(sleeve);
    const u = { hL: { value: hand }, arm: { value: arm }, ax: { value: ax }, al: { value: al }, k2: { value: A.at('f21L') }, k3: { value: A.at('f31L') }, k4: { value: A.at('f41L') }, k5: { value: A.at('f51L') } };
    const gm = bakedMaterial(maps('arms-glove', r, glove, `vec3 q=vec3(abs(P.x),P.yz); float t=dot(q-arm,ax)/al; float w=fbm(P*150.); float weave=sin(q.x*3000.)*sin(q.y*3000.)+sin(q.z*3000.);
      col=vec3(.050,.052,.046)*(.65+.7*fbm(P*45.)); rough=.86; height=weave*.00012+(w-.5)*.0005; vec3 qn=vec3(P.x<0.?-n.x:n.x,n.yz);
      float palm=sm(.15,.4,dot(qn,normalize(vec3(-.55,-.72,-.2)))); col=mix(col,vec3(.034,.030,.026)*(.7+.7*w),palm); rough=mix(rough,.62,palm); height+=palm*(ridge(P*220.)-.5)*.0005;
      float kd=min(min(distance(q,k2),distance(q,k3)),min(distance(q,k4),distance(q,k5)))+.004*(fbm(P*200.)-.5); float kp=(1.-sm(.0135,.0150,kd))*(1.-palm); col=mix(col,vec3(.016,.017,.018),kp); rough=mix(rough,.42,kp); height+=kp*.0022;
      float cuff=1.-sm(.985,.99,t); float st=1.-sm(.0012,.002,abs(t-.975)*al); col=mix(col,vec3(.028,.028,.026),cuff); height+=cuff*.0012-st*.0012; col=mix(col,vec3(.05,.04,.028),sm(.5,.75,fbm(P*32.+3.))*.5);`, u, 2048));
    const sm = bakedMaterial(maps('arms-sleeve', r, sleeve, `float t=dot(vec3(abs(P.x),P.yz)-arm,ax)/al; float a=fbm(P*vec3(17.,26.,17.)),b=fbm(P*vec3(23.,34.,23.)+9.),c=fbm(P*40.+3.); col=vec3(.105,.098,.064); col=mix(col,vec3(.052,.058,.034),sm(.47,.50,a)); col=mix(col,vec3(.060,.044,.028),sm(.53,.56,b)); col=mix(col,vec3(.018,.018,.014),sm(.60,.62,c));
      float rip=max(sm(.9,1.,sin(t*al*900.)),sm(.9,1.,sin(P.x*900.))); height=rip*.0002+(vn(P*800.)-.5)*.0002+(fbm(P*60.)-.5)*.0016; col*=.8+.4*fbm(P*90.); rough=.92; float cf=sm(.895,.9,t); height+=cf*.0012; float s2=1.-sm(.0008,.0016,abs(t-.905)*al); height-=s2*.001; col*=1.-.5*s2; col=mix(col,vec3(.06,.047,.03),sm(.5,.8,fbm(P*14.))*.5); if(t<(P.x<0.?.38:.25)||t>.925)alpha=0.;`, u, 1024), { side: THREE.DoubleSide, alphaTest: .5 });
    // 袖口以上的權重只留給手臂骨，軀幹骨不參與第一人稱
    const armOf = BONES.map((_, i) => { for (let k = i; k >= 0; k = PARENTS[k]) if (/^arm[LR]$/.test(BONES[k])) return i; return -1; });
    { // 去掉以軀幹骨為主的三角形（腋下與側身的衣料）
      const si = sleeve.attributes.skinIndex, sw = sleeve.attributes.skinWeight, own = (i: number) => { let a = 0; for (let k = 0; k < 4; k++) if (armOf[si.getComponent(i, k)] >= 0) a += sw.getComponent(i, k); return a > .6; }, x = sleeve.index!, out: number[] = [];
      for (let i = 0; i < x.count; i += 3) { const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)]; if (t.every(own)) out.push(...t); } sleeve.setIndex(out);
    }
    { // 手套同樣只留手臂骨帶動的部分（垂手時臀側也落在同一段範圍）
      const si = glove.attributes.skinIndex, sw = glove.attributes.skinWeight, own = (i: number) => { let a = 0; for (let k = 0; k < 4; k++) if (armOf[si.getComponent(i, k)] >= 0) a += sw.getComponent(i, k); return a > .5; }, x = glove.index!, out: number[] = [];
      for (let i = 0; i < x.count; i += 3) { const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)]; if (t.every(own)) out.push(...t); } glove.setIndex(out);
    }
    for (const g of [glove, sleeve]) { const si = g.attributes.skinIndex, p = g.attributes.position; for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (armOf[si.getComponent(i, k)] < 0) si.setComponent(i, k, boneId(p.getX(i) > 0 ? 'armL' : 'armR')); }
    this.cuff = sm; for (const [g, m] of [[glove, gm], [sleeve, sm]] as const) { const k = new THREE.SkinnedMesh(g, m); k.bind(this.rig.sk, new THREE.Matrix4()); k.frustumCulled = false; k.castShadow = k.receiveShadow = true; this.root.add(k); }
    const rs = (s: Side) => { const h = A.at(`hand${s}`), m = A.at(`f31${s}`).sub(h), d = m.clone().normalize(), side = A.at(`f51${s}`).sub(A.at(`f21${s}`)), n = side.clone().cross(d).normalize(); const curl = A.end(`f33${s}`).sub(A.at(`f31${s}`)); if (n.dot(curl.clone().addScaledVector(d, -curl.dot(d))) < 0) n.negate(); return { d, n, ax: d.clone().cross(n), palm: d.clone().multiplyScalar(.072) }; };
    this.rest = { L: rs('L'), R: rs('R') };
    for (const s of ['L', 'R'] as const) { const { d, n, ax } = this.rest[s], q = (a: THREE.Vector3, r: number) => new THREE.Quaternion().setFromAxisAngle(a, r), out = s === 'L' ? 1 : -1; // out：ax 朝小指為 +1
      this.flat[s] = [2, 3, 4, 5].flatMap(f => [1, 2, 3].map(j => { const v = this.A.end(`f${f}${j}${s}`).sub(this.A.at(`f${f}${j}${s}`)), side = q(n, Math.atan2(v.dot(ax), v.dot(d))); v.applyQuaternion(side); return q(n, -CLOSE[f - 2] * out).multiply(q(ax, -Math.atan2(v.dot(n), v.dot(d)))).multiply(side); })); }
  }
  /** 握把與護木的握點（mm），供檢視鏡頭對準 */
  hold(id: string) { const H = HOLD[id]; return [...H.trig, ...(H.pistol ? H.trig : H.support)]; }
  /** 把用到的 UV 範圍放大到整張貼圖 */
  private box(g: THREE.BufferGeometry) { const uv = g.attributes.uv, i = g.index!, b = new THREE.Vector4(9, 9, -9, -9); for (let k = 0; k < i.count; k++) { const x = uv.getX(i.getX(k)), y = uv.getY(i.getX(k)); b.set(Math.min(b.x, x), Math.min(b.y, y), Math.max(b.z, x), Math.max(b.w, y)); } for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) - b.x) / (b.z - b.x), (uv.getY(k) - b.y) / (b.w - b.y)); }
  /** 第 f 指第 j 節累計彎曲 a 弧度。先併攏再彎：反過來做，手指會像扇子一樣往外散開 */
  private curl(s: Side, f: number, j: number, a: number) { return new THREE.Quaternion().setFromAxisAngle(this.rest[s].ax, a).multiply(this.flat[s][(f - 2) * 3 + j - 1]); }
  /** 手掌朝向：d 為掌骨方向、n 為掌心法線（槍身座標） */
  private orient(s: Side, d: THREE.Vector3, n: THREE.Vector3) { const f = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), z = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, x.clone().cross(z))); }; const r = this.rest[s]; return f(toChar(d), toChar(n)).multiply(f(r.d, r.n).invert()); }
  private grip(s: Side, d: THREE.Vector3, n: THREE.Vector3, at: THREE.Vector3, ref: 'palm' | 'index' | 'hook', thumb: THREE.Vector3 | THREE.Vector3[], follow?: Grip['follow']): Grip {
    const q = this.orient(s, d, n), off = ref === 'palm' ? this.rest[s].palm : ref === 'index' ? this.A.at(`f21${s}`).sub(this.A.at(`hand${s}`)) : this.A.at(`f31${s}`).sub(this.A.at(`hand${s}`)).multiplyScalar(1.22);
    return { p: toChar(at.clone().multiplyScalar(.001)).sub(off.clone().applyQuaternion(q)), q, c: new Array(12).fill(.3), thumb: (Array.isArray(thumb) ? thumb : [thumb, thumb, thumb]).map(t => toChar(t).normalize()), follow };
  }
  /** 捏住拉柄：拇指與食指、中指的指腹夾住 at，無名指與小指跟著收攏 */
  private pinch(s: Side, d: THREE.Vector3, n: THREE.Vector3, at: THREE.Vector3): Grip {
    const q = this.orient(s, d, n), r = this.rest[s], u = r.ax.clone().multiplyScalar(s === 'L' ? -1 : 1), hand = this.A.at(`hand${s}`), c = [.55, .90, .50, .62, .95, .52, .85, 1.18, .64, .98, 1.28, .70], len = (b: string) => this.A.end(`${b}${s}`).sub(this.A.at(`${b}${s}`));
    const dirs = THUMB.wrap.map(o => V().addScaledVector(r.d, o[0]).addScaledVector(r.n, o[1]).addScaledVector(u, o[2]).normalize()), tip = this.A.at(`f11${s}`).sub(hand); dirs.forEach((v, j) => tip.addScaledVector(v, len(`f1${j + 1}`).length() * (j === 2 ? .7 : 1)));
    const pad = V(); for (const f of [2, 3]) { const p = this.A.at(`f${f}1${s}`).sub(hand); let a = 0; for (let j = 1; j <= 3; j++) { a += c[(f - 2) * 3 + j - 1]; p.add(len(`f${f}${j}`).applyQuaternion(this.curl(s, f, j, a)).multiplyScalar(j === 3 ? .5 : 1)); } pad.addScaledVector(p, .5); }
    return { p: toChar(at.clone().multiplyScalar(.001)).sub(tip.add(pad).multiplyScalar(.5).applyQuaternion(q)), q, c, thumb: dirs.map(v => v.applyQuaternion(q)), follow: 'charge' };
  }
  /** 換槍：計算各握持姿勢，手指逐節彎曲到碰到槍身為止 */
  equip(gun: Gun) { gun.root.add(this.root); this.cur = { gun, g: this.prepare(gun) }; }
  private prepare(gun: Gun) {
    const id = gun.spec.id;
    if (!this.grips.has(id)) {
      const H = HOLD[id], rake = H.rake ?? .22, g: Record<string, Grip> = {}, [tx, ty] = H.trig; gun.root.updateMatrixWorld(true); const inv = gun.root.matrixWorld.clone().invert(), solids: { bvh: MeshBVH; m: THREE.Matrix4; part: string }[] = [], mb = new THREE.Box3();
      for (const [part, o] of Object.entries(gun.parts)) o.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh || m.geometry.type !== 'BufferGeometry') return; if (part === 'magazine') mb.expandByObject(m); const M = inv.clone().multiply(m.matrixWorld); solids.push({ bvh: (m.geometry.userData.bvh ??= new MeshBVH(m.geometry, { indirect: true })), m: M.invert(), part }); });
      const near = (p: THREE.Vector3, rad: number, only?: string) => solids.some(s => { if (only && s.part !== only) return false; const l = p.clone().applyMatrix4(s.m); const h = s.bvh.closestPointToPoint(l, undefined as never, 0, rad * 1000); return !!h && h.distance < rad * 1000; });
      const back = new THREE.Matrix4().makeRotationY(Math.PI / 2), bone = (n: string, s: Side) => this.A.at(`${n}${s}`).sub(this.A.at(`hand${s}`));
      /** 手掌沿掌心方向靠近，直到掌面碰到槍身 */
      const settle = (k: Grip, s: Side, only?: string, from = .05, max = .11) => { const n = this.rest[s].n.clone().applyQuaternion(k.q), pts = [2, 3, 4, 5].flatMap(f => [.95, .55].map(t => bone(`f${f}1`, s).multiplyScalar(t).applyQuaternion(k.q))), p0 = k.p.clone();
        for (let d = -from; d < max - from; d += .002) { k.p.copy(p0).addScaledVector(n, d); if (pts.some(q => near(q.clone().add(k.p).applyMatrix4(back), .0145, only))) return k; } k.p.copy(p0); return k; };
      g.R = H.melee ? this.grip('R', V(.42, -.88, -.10), V(-.08, .06, -.99), V(tx, ty, 30), 'palm', V(.7, -.5, -.4)) : H.straight ? this.grip('R', V(.88, -.36, .30), V(.32, -.10, -.94), V(tx - 68, ty + (H.pump ? -6 : 10), H.half + 13), 'index', V(1))
        : this.grip('R', V(Math.cos(rake) * .94, -Math.sin(rake) * .94, .34), V(Math.cos(rake) * .34, -Math.sin(rake) * .34, -.94), V(tx - (H.pistol ? 58 : 70), ty - 2, H.half + 15), 'index', id === 'aug' ? [V(.62, .76, -.16), V(.95, .24, -.18), V(.98, -.10, -.16)] : [V(.02, .42, -.90), V(.72, .12, -.68), V(.97, -.16, .02)]);
      if (!H.pistol) settle(g.R, 'R', undefined, .02, .05);
      const [sx, sy] = H.support;
      g.support = H.melee ? settle(this.grip('L', V(.42, -.88, .10), V(-.08, .06, .99), V(sx, sy, -30), 'palm', V(.7, -.5, .4)), 'L') : H.pistol ? this.grip('L', V(.90, -.28, .33), V(-.33, .10, .94), V(tx - 34, ty - 30, -H.half - 23), 'palm', [V(.90, .30, .10), V(.98, .02, .15), V(.99, -.10, .12)])
        : H.vert ? settle(this.grip('L', V(.86, .10, .46), V(-.46, 0, .88), V(sx - 8, sy, -24), 'palm', [V(.80, .46, .12), V(.94, .14, .28), V(.92, -.10, .36)]), 'L') // 握住直立前握把
        : settle(this.grip('L', V(.80, .10, .58), V(-.10, .95, .28), V(sx, sy - 22, 0), 'palm', [V(.93, .32, -.06), V(.99, .08, .02), V(.99, -.10, .06)], H.pump ? 'forend' : undefined), 'L'); // 掌心朝上由下方托住，掌骨順著前臂往前；四指包到右側，拇指貼左側
      if (id === 'm10') { // 左輪：左手由左側包住彈巢甩出與合上、掌心往後拍退殼桿、由後方送入裝彈器
        g.wheel = settle(this.grip('L', V(.50, .66, .56), V(-.16, -.40, .90), V(14, -26, -30), 'palm', [V(-.30, .80, .30), V(-.35, .80, .50), V(-.30, .55, .78)], 'cylinder'), 'L', 'cylinder', .02, .05); g.rod = this.grip('L', V(-.12, .86, .50), V(-.98, -.12, .05), V(112, -14, 2), 'palm', V(-.10, .55, -.82), 'ejector');
        g.bring = settle(this.grip('L', V(.66, .20, .72), V(-.02, .92, .38), V(-20, -36, -10), 'palm', V(.62, .62, -.48), 'magazine'), 'L', 'magazine'); g.pouch = this.grip('L', V(.30, -.93, .10), V(-.10, .05, 1), V(-150, -420, -120), 'palm', V(.85, -.30, .40));
      } else if (id === 'p90') { // 頂置彈匣：手掌由左側貼住尾端，四指越過頂面扣住右側
        const over = (x: number) => settle(this.grip('L', V(.40, .66, .63), V(.06, -.70, .71), V(x + 28, 52, -34), 'palm', [V(-.62, .70, .30), V(-.62, .62, .48), V(-.45, .45, .77)], 'magazine'), 'L', 'magazine'); g.mag = over(-36); g.bring = over(-30); g.seat = settle(this.grip('L', V(.58, .30, .76), V(.02, -.94, .36), V(-52, 66, -16), 'palm', V(.88, .10, -.20), 'magazine'), 'L', 'magazine');
        g.pouch = this.grip('L', V(.30, -.93, .10), V(-.10, .05, 1), V(-90, -400, -130), 'palm', V(.85, -.30, .40));
      } else if (!mb.isEmpty() && id !== 'kar98k') { const lo = mb.min.clone().applyMatrix4(inv), hi = mb.max.clone().applyMatrix4(inv), x0 = Math.min(lo.x, hi.x) * 1000, x1 = Math.max(lo.x, hi.x) * 1000, y0 = Math.min(lo.y, hi.y) * 1000, z0 = Math.min(lo.z, hi.z) * 1000, zc = (lo.z + hi.z) * 500;
        const m = solids.filter(s => s.part === 'magazine'), hit = (y: number, q: 1 | -1) => { let best = NaN; for (const s of m) { const o = V(q * 3, y / 1000, zc / 1000).applyMatrix4(s.m), e = V(0, y / 1000, zc / 1000).applyMatrix4(s.m), h = s.bvh.raycastFirst(new THREE.Ray(o, e.sub(o).normalize()), THREE.DoubleSide); if (h) { const x = h.point.applyMatrix4(s.m.clone().invert()).x * 1000; if (!(q * best > q * x)) best = x; } } return Number.isNaN(best) ? (q > 0 ? x1 : x0) : best; };
        /** 某高度的彈匣中心 */ const mid = (y: number) => (hit(y, 1) + hit(y, -1)) / 2, tall = Math.min(y0 + 200, sy - 10) - y0, box = !!H.lid, yg = y0 + (H.pistol ? 6 : Math.min(52, Math.max(22, tall * .4))), xb = mid(y0 + 14), mc = V((x0 + x1) / 2, y0, zc);
        if (box) { g.mag = settle(this.grip('L', V(.82, .16, .55), V(-.10, .12, .98), V(mc.x + 14, y0 + 62, z0 - 20), 'palm', V(.45, .85, .30), 'magazine'), 'L', 'magazine'); g.bring = settle(this.grip('L', V(.62, .12, .77), V(-.05, .98, .12), V(mc.x, y0 - 20, zc - 16), 'palm', V(.30, .75, -.55), 'magazine'), 'L', 'magazine'); g.seat = settle(this.grip('L', V(.80, .02, .60), V(-.02, .99, .10), V(mc.x - 14, y0 - 20, zc - 8), 'palm', V(.40, .70, -.55), 'magazine'), 'L', 'magazine'); }
        else {
          // 抓舊彈匣：掌心貼左側、四指由前緣繞到右側，拇指在後方
          g.mag = settle(H.pistol ? this.grip('L', V(.72, .28, .62), V(-.35, .55, .76), V(xb, y0 - 8, -20), 'palm', V(.1, .85, .5), 'magazine') : H.bull ? this.grip('L', V(.40, .42, .81), V(-.62, .05, .78), V(mid(yg) + 22, yg - 6, -24), 'palm', V(-.35, .80, .45), 'magazine') : this.grip('L', V(.80, .22, .56), V(-.46, .10, .88), V(mid(yg) + 8, yg - 4, -26), 'palm', V(-.10, .88, .46), 'magazine'), 'L', 'magazine');
          // 帶新彈匣：手由下往上，彈匣底落在掌根，食指沿前緣指向彈頭
          g.bring = settle(this.grip('L', V(.26, .82, .50), V(-.86, .10, .50), V(xb + 20, y0 + (H.pistol ? -4 : 16), -8), 'palm', V(-.45, .80, -.15), 'magazine'), 'L', 'magazine');
          // 推到底：掌根朝上頂住底板
          g.seat = settle(this.grip('L', V(.66, .16, .73), V(-.10, .98, -.05), V(xb - 6, y0 - 18, -6), 'palm', V(.15, .72, -.60), 'magazine'), 'L', 'magazine');
        }
        // 腰間彈匣袋：手指朝下、掌心朝身體
        g.pouch = this.grip('L', V(.30, -.93, .10), V(-.10, .05, 1), V(mc.x - 150, y0 - 400, -120), 'palm', V(.85, -.30, .40)); }
      const [cx, cy, cz] = H.charge, bolt = !!gun.spec.boltAction;
      if (bolt) { g.rack = this.pinch('R', V(.86, .10, -.50), V(-.42, .22, -.88), V(cx, cy, cz)); g.pouchR = this.grip('R', V(.25, -.93, -.10), V(-.05, 0, -1), V(cx - 40, -330, 190), 'palm', V(.85, -.35, -.35)); }
      else if (cz > 0) g.rack = this.pinch('R', V(.80, .02, -.60), V(-.55, .25, -.80), V(cx, cy, cz)); // 手在外側、掌心朝槍，拇指與食中指夾住拉柄
      if (id === 'kar98k') { g.clip = this.grip('R', V(.20, -.10, -.97), V(.10, -.98, .10), V(-88, 122, 62), 'palm', [V(-.1, -.55, -.80), V(-.05, -.90, -.40), V(0, -1, -.05)], 'magazine'); g.round = this.grip('R', V(.30, -.35, -.88), V(-.05, -.88, .40), V(-90, 62, 66), 'palm', [V(-.1, -.35, -.9), V(-.05, -.80, -.55), V(0, -.95, -.2)], 'magazine'); }
      if (H.lid && H.belt) { g.lid = this.grip('L', V(.35, -.30, .88), V(.05, -.95, -.30), V(...H.lid), 'palm', V(.5, -.5, -.5), 'lid'); g.belt = this.grip('L', V(.30, .25, .92), V(-.10, -.94, .28), V(...H.belt), 'palm', V(.7, -.4, .4)); }
      if (id === 'mp5a3' || id === 'aug') { const aug = id === 'aug', sx = aug ? cx - 88 : cx; g.slap = this.grip('L', V(.45, -.12, .88), V(0, -1, -.1), V(sx - 2, cy + (aug ? 14 : 20), cz - (aug ? 22 : 4)), 'palm', V(.9, .1, -.3)); g.slapUp = this.grip('L', V(.40, .35, .84), V(.1, -.9, .4), V(sx - 20, cy + (aug ? 62 : 92), cz - (aug ? 84 : 40)), 'palm', V(.9, .1, -.3)); }
      if (H.pump) { const d = V(.90, .02, .43), n = V(-.05, .97, .22), t = V(1); g.load = this.grip('L', d, n, V(-128, -92, -12), 'palm', t); g.push = this.grip('L', V(.88, .16, .43), V(-.18, .95, .20), V(-104, -80, -10), 'palm', t); g.dip = this.grip('L', V(.70, -.35, .62), V(-.15, .80, .55), V(-190, -250, -120), 'palm', t); } // 掌心朝上，彈殼夾在拇指與彎起的四指間，由下方推進裝填口
      if (H.hook) g.charge = this.pinch('L', V(.80, .02, .60), V(-.55, .20, .80), V(cx, cy, cz)); // 左側拉柄：同樣的手形，左右相反
      else if (id === 'm4a1') g.release = settle(this.grip('L', V(.72, .60, .34), V(-.30, -.05, .95), V(cx, cy - 4, cz - 14), 'palm', V(.72, .66, .20)), 'L', undefined, .03, .06); // 掌根拍下空倉釋放鈕
      const touch = (p: THREE.Vector3, e: THREE.Vector3, rad: number, only?: string) => [.35, .7, 1].some(t => near(p.clone().addScaledVector(e, t).applyMatrix4(back), rad, only));
      /** 四指同時收攏：某節碰到槍身，它與前面的關節就停住，後面的繼續彎；最後讓相鄰手指彎度接近 */
      const bend = (k: Grip, s: Side, pad: number, only?: string) => { const c: number[] = [];
        for (let f = 2; f <= 5; f++) { const base = bone(`f${f}1`, s).applyQuaternion(k.q).add(k.p), len = [1, 2, 3].map(j => this.A.end(`f${f}${j}${s}`).sub(this.A.at(`f${f}${j}${s}`)));
          const blocked = (b: number[]) => { let p = base.clone(), acc = 0; for (let j = 0; j < 3; j++) { acc += b[j]; const e = len[j].clone().applyQuaternion(this.curl(s, f, j + 1, acc)).applyQuaternion(k.q); if (touch(p, e, [.0088, .0080, .0072][j] + pad, only)) return j; p = p.clone().add(e); } return -1; };
          const close = (a: number[]) => { const stop = [false, false, false]; for (let n = 0; n < 44 && !stop[2]; n++) { const b = a.map((v, j) => stop[j] ? v : Math.min(v + [.040, .052, .034][j], [1.35, 1.65, 1.0][j])), hit = blocked(b); if (hit < 0) a = b; else for (let j = 0; j <= hit; j++) stop[j] = true; } return a; };
          let a = close([.05, .15, .08]); const sum = (v: number[]) => v[0] + v[1] + v[2];
          if (sum(a) < 1.1) for (const pip of [.7, 1.1, 1.45]) for (const mcp of [.1, .4]) { const b = [mcp, pip, pip * .55]; if (blocked(b) < 0) { const e = close(b); if (sum(e) > sum(a)) a = e; } } // 伸直時就頂到東西（例如穿過護弓）：改由彎著的手形開始收
          c.push(...a); }
        for (let n = 0; n < 2; n++) for (let j = 0; j < 3; j++) { const v = [0, 1, 2, 3].map(f => c[f * 3 + j]); for (let f = 0; f < 4; f++) { const near = [v[f - 1], v[f + 1]].filter(x => x !== undefined), m = near.reduce((x, y) => x + y) / near.length; c[f * 3 + j] = clamp(v[f], m - .22, m + .22); } }
        return c; };
      /** 拇指由張開往閉合姿勢收，碰到槍身為止 */
      const press = (k: Grip, s: Side, to: number[][], only?: string) => { const { d, n, ax } = this.rest[s], u = ax.clone().multiplyScalar(s === 'L' ? -1 : 1), dir = (t: number) => OPEN.map((o, j) => V().addScaledVector(d, lerp(o[0], to[j][0], t)).addScaledVector(n, lerp(o[1], to[j][1], t)).addScaledVector(u, lerp(o[2], to[j][2], t)).normalize().applyQuaternion(k.q)), base = bone('f11', s).applyQuaternion(k.q).add(k.p);
        let best = dir(1); for (let t = 1.2; t >= 0; t -= .05) { const D = dir(t); let p = base.clone(), hit = false; D.forEach((v, j) => { const e = v.clone().multiplyScalar(this.A.end(`f1${j + 1}${s}`).distanceTo(this.A.at(`f1${j + 1}${s}`))); if (j && touch(p, e, [.010, .0085, .0075][j], only)) hit = true; p = p.clone().add(e); }); if (!hit) { best = D; break; } } if (H.pistol && only) { // 手槍彈匣窄：由張開往內收到碰到為止，才不會懸空
          for (let t = 0; t <= 2.2; t += .05) { const D = dir(t); let p = base.clone(), hit = false; D.forEach((v, j) => { const e = v.clone().multiplyScalar(this.A.end(`f1${j + 1}${s}`).distanceTo(this.A.at(`f1${j + 1}${s}`))); if (j && touch(p, e, [.010, .0085, .0075][j], only)) hit = true; p = p.clone().add(e); }); if (hit) break; best = D; } }
        k.thumb = best; };
      for (const [name, k] of Object.entries(g)) { const s = RIGHT.has(name) ? 'R' as const : 'L' as const, held = k.follow === 'magazine' ? 'magazine' : undefined;
        if (k.follow === 'charge') continue;
        press(k, s, THUMB[H.melee ? 'bat' : name === 'R' ? H.straight ? 'along' : 'grip' : name === 'support' ? H.pistol ? 'grip' : H.vert ? 'wrap' : 'side' : held || H.pump && LOOSE[name] ? 'wrap' : 'rest'], held);
        if (LOOSE[name]) k.c = [0, 1, 2, 3].flatMap(f => LOOSE[name].map(v => v * (1 + f * .07))); else k.c = bend(k, s, H.pistol && name === 'support' ? .015 : 0, held);
        if (H.pistol && name === 'support') k.c = k.c.map((v, i) => Math.max(v, [.62, .95, .50][i % 3])); } // 疊在右手三指外
      this.grips.set(id, g);
    }
    return this.grips.get(id)!;
  }
  private stances = new Map<string, Stance>();
  /** 手臂伸直的長度（留一點彎） */ private get span() { const A = this.A; return (A.at('armL').distanceTo(A.at('foreL')) + A.at('foreL').distanceTo(A.at('handL'))) * .985; }
  /** 隊友拿這把槍的姿勢 */
  stance(gun: Gun): Stance {
    const id = gun.spec.id; let S = this.stances.get(id); if (S) return S; const g = this.prepare(gun), H = HOLD[id], b = new THREE.Box3(); gun.root.updateMatrixWorld(true); const inv = gun.root.matrixWorld.clone().invert();
    for (const o of Object.values(gun.parts)) o.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh && m.geometry.type === 'BufferGeometry') { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); } });
    const iq = g.R.q.clone().invert(); S = { pistol: !!H.pistol, melee: !!H.melee, butt: b.min.x, mount: { p: g.R.p.clone().applyQuaternion(iq).negate(), q: iq }, support: g.support.p,
      pose: (r, p, q) => { for (const s of ['L', 'R'] as const) { const k = s === 'L' ? g.support : g.R; this.limb(r, s, { p: k.p.clone().applyQuaternion(q).add(p), q: q.clone().multiply(k.q), c: k.c, thumb: k.thumb.map(t => t.clone().applyQuaternion(q)) }, H.pistol ? .75 : .55); } this.finger(r, H, 0, p, q); },
      act: (r, p, q, gun, l, d, belt, shell) => this.reload(g, r, p, q, gun, l, d, belt, shell) };
    this.stances.set(id, S); return S;
  }
  /** 隊友換彈：與第一人稱走同一套握點，只把取彈匣的位置改到身上的彈匣袋；手裡的彈匣跟著手走 */
  private reload(g0: Record<string, Grip>, r: Rig, p: THREE.Vector3, q: THREE.Quaternion, gun: Gun, l: HandAt, d: HandAt, belt: Record<Side, THREE.Vector3>, shell: number) {
    const H = HOLD[gun.spec.id], iq = q.clone().invert(), g = { ...g0 }, B = new THREE.Quaternion().setFromAxisAngle(V(0, 1), Math.PI / 2);
    const bags = () => { for (const [n, s] of [['pouch', 'L'], ['dip', 'L'], ['pouchR', 'R']] as const) { const k = g0[n]; if (!k) continue; const o = s === 'L' ? 1 : -1, Q = this.orient(s, V(.10, -.93, .30 * o), V(-.80, -.05, .55 * o)), gq = iq.clone().multiply(Q), turn = gq.clone().multiply(k.q.clone().invert()); // 手指朝下伸進袋口、掌心朝身體
      g[n] = { p: belt[s].clone().sub(this.rest[s].palm.clone().applyQuaternion(Q)).sub(p).applyQuaternion(iq), q: gq, c: k.c, thumb: k.thumb.map(t => t.clone().applyQuaternion(turn)) }; } };
    const away = (s: number) => toChar(V(0, -.05, .06 * s)), mag = gun.parts.magazine, hold = (h: HandAt) => h.a === 'mag' && h.b === 'pouch' ? 'mag' : (h.a === 'pouch' || h.a === 'pouchR') && (h.b === h.a || ['bring', 'clip', 'round'].includes(h.b)) ? h.b === h.a ? h.a === 'pouch' ? 'bring' : 'clip' : h.b : '';
    const hl = hold(l), hd = hold(d), left = () => this.between(g, hl ? { ...l, full: true } : l, gun, away(-1)), right = () => this.between(g, hd ? { ...d, full: true } : d, gun, away(1));
    // 搆不到時把整把槍往肩膀收近
    p = p.clone(); bags(); let L = left(), D = right(); for (let n = 0; n < 6; n++) { let ok = true; for (const [s, k] of [['L', L], ['R', D]] as const) { const v = k.p.clone().applyQuaternion(q).add(p).sub(r.at(`arm${s}`)), over = v.length() - this.span; if (over > .001) { p.addScaledVector(v.normalize(), -over); ok = false; } } if (ok) break; bags(); L = left(); D = right(); }
    const world = (k: { p: THREE.Vector3; q: THREE.Quaternion; c: number[]; thumb: THREE.Vector3[] }) => ({ p: k.p.clone().applyQuaternion(q).add(p), q: q.clone().multiply(k.q), c: k.c, thumb: k.thumb.map(t => t.clone().applyQuaternion(q)) });
    this.limb(r, 'L', world(L), H.pistol ? .75 : .55); this.limb(r, 'R', world(D), H.pistol ? .75 : .55); if (d.a === 'R' && d.b === 'R') this.finger(r, H, gun.pose.trigger, p, q);
    for (const [n, c] of [['handL', L], ['handR', D]] as const) c.p.copy(r.at(n)).sub(p).applyQuaternion(iq); // 手臂搆不到時，手裡的東西以手的實際位置為準
    for (const [n, c] of [[hl, L], [hd, D]] as const) { const k = g[n]; if (!k || !mag?.visible) continue; const mq = c.q.clone().multiply(k.q.clone().invert()), mp = c.p.clone().sub(k.p.clone().applyQuaternion(mq)), Q = B.clone().multiply(mq).multiply(B.clone().invert()), home = mag.userData.home as THREE.Vector3; // 整個彈匣隨手掌剛性移動
      mag.position.copy(home).applyQuaternion(Q).add(mp.applyQuaternion(B).multiplyScalar(1000)); mag.quaternion.copy(Q); }
    if (shell > 0 && gun.parts.shell) { const m = this.rest.L, h = m.palm.clone().multiplyScalar(1.30).addScaledVector(m.n, .040).applyQuaternion(L.q).add(L.p).applyQuaternion(B).multiplyScalar(1000); gun.parts.shell.position.lerp(h, shell); }
    const h = r.at('handR').clone(), hq = r.quat(r.id('handR')).clone().invert(); return { p: p.clone().sub(h).applyQuaternion(hq), q: hq.multiply(q) };
  }
  /** 手臂伸到握點，並擺好手掌與每節手指 */
  private limb(R: Rig, s: Side, h: { p: THREE.Vector3; q: THREE.Quaternion; c: number[]; thumb: THREE.Vector3[] }, out: number) {
    R.ik(`arm${s}`, `fore${s}`, `hand${s}`, h.p, V((s === 'L' ? 1 : -1) * out, -1, -.1));
    // 前臂扭轉平均分給 twist 骨
    const fq = R.quat(R.id(`fore${s}`)).clone(), rel = fq.clone().invert().multiply(h.q), ax = this.A.at(`hand${s}`).sub(this.A.at(`fore${s}`)).normalize(), dot = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, tw = new THREE.Quaternion(ax.x * dot, ax.y * dot, ax.z * dot, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    const half = new THREE.Quaternion().slerp(tw, .3), most = new THREE.Quaternion().slerp(tw, .8); R.setQ(`twist${s}`, fq.clone().multiply(most)); R.setQ(`fore${s}`, fq.clone().multiply(half)); R.setQ(`hand${s}`, h.q);
    for (let f = 2; f <= 5; f++) { let a = 0; for (let j = 1; j <= 3; j++) { a += h.c[(f - 2) * 3 + j - 1]; R.setQ(`f${f}${j}${s}`, h.q.clone().multiply(this.curl(s, f, j, a))); } }
    const [t1, t2, t3] = h.thumb; R.aim(`f11${s}`, `f12${s}`, t1); R.aim(`f12${s}`, `f13${s}`, t2); { const pq = R.quat(R.id(`f12${s}`)).clone(), tip = this.A.end(`f13${s}`).sub(this.A.at(`f13${s}`)).normalize().applyQuaternion(pq); R.setQ(`f13${s}`, new THREE.Quaternion().setFromUnitVectors(tip, t3).multiply(pq)); }
  }
  /** 扣扳機的食指；p、q 為槍身在角色空間的位置與朝向 */
  private finger(R: Rig, H: Hold, pull: number, p = V(), q = new THREE.Quaternion()) {
    if (H.melee) return;
    const dir = (x: number, y: number, z: number) => toChar(V(x, y, z)).applyQuaternion(q), [tx, ty] = H.trig; R.ik('f21R', 'f22R', 'f23R', toChar(V(tx - 3 - pull * 4, ty + 3, 13).multiplyScalar(.001)).applyQuaternion(q).add(p), dir(.2, .3, 1)); const i23 = R.at('f23R').clone(); R.aim('f22R', 'f23R', i23.clone().sub(R.at('f22R')));
    const tip = this.A.end('f23R').sub(this.A.at('f23R')).normalize(), want = dir(.35, -.1, -.95).normalize(), pq = R.quat(R.id('f22R')).clone(); R.setQ('f23R', new THREE.Quaternion().setFromUnitVectors(tip.clone().applyQuaternion(pq), want).multiply(pq));
  }
  /** l、r：左右手由哪個握點移到哪個握點。eye、view 為眼睛在槍身座標的位置（m）與朝向；肩膀跟著視角，不跟著槍身翻轉。 */
  update(eye: THREE.Vector3, view: THREE.Quaternion, l: HandAt = REST_L, r: HandAt = REST_R) {
    if (!this.cur) return; const { gun, g } = this.cur, R = this.rig, H = HOLD[gun.spec.id], e = toChar(eye), pose = gun.pose; R.reset();
    const away = (s: number) => toChar(V(0, -.05, .06 * s)), L = this.between(g, l, gun, away(-1)), D = this.between(g, r, gun, away(1));
    const pm = this.rest.L, inHand = pm.palm.clone().multiplyScalar(1.30).addScaledVector(pm.n, .040).applyQuaternion(L.q).add(L.p); this.held.set(inHand.z, inHand.y, -inHand.x).multiplyScalar(1000);
    R.setQ('chest', new THREE.Quaternion());
    for (const [s, h] of [['L', L], ['R', D]] as const) { const q = s === 'L' ? 1 : -1; const sh = toChar((H.pistol || H.melee ? V(-.21 * q, -.25, .20) : q > 0 ? V(-.21, -.31, .22) : V(.22, -.36, .60)).applyQuaternion(view)).add(e), reach = .52; const v = h.p.clone().sub(sh); if (v.length() > reach) sh.addScaledVector(v.normalize(), h.p.distanceTo(sh) - reach); const wide = H.bull && q < 0; if (wide) sh.x = Math.min(sh.x, -.19); R.pin(`arm${s}`, sh); // 無托槍的握把後面還有寬槍身：右臂留在槍的右側，換彈翻槍時袖子才不會穿過去
      this.limb(R, s, h, H.pistol ? .75 : wide ? 1.8 : .55);
    }
    // 扣扳機的食指
    if (r.a !== 'R' || r.b !== 'R') return R.apply(1);
    this.finger(R, H, pose.trigger);
    R.apply(1);
  }
  private delta(gun: Gun, f: Grip['follow']): { d: THREE.Vector3; r: number; c: THREE.Vector3; roll?: number; at?: THREE.Vector3 } | null {
    if (f === 'magazine' || f === 'forend' || f === 'lid') { const o = gun.parts[f], h = o.userData.home as THREE.Vector3; const press = f === 'magazine' && gun.spec.clipReload && gun.pose.lid > .5 ? gun.pose.feed * (gun.pose.rounds < 5 ? 26 : 46) : 0; return { d: toChar(o.position.clone().sub(h).add(V(0, -press)).multiplyScalar(.001)), r: f === 'forend' ? 0 : o.rotation.z, c: toChar(h.clone().multiplyScalar(.001)) }; }
    if (f === 'cylinder' || f === 'ejector') { const o = gun.parts[f]; return { d: toChar(o.position.clone().sub(o.userData.home as THREE.Vector3).multiplyScalar(.001)), r: 0, c: V() }; }
    if (f === 'charge') { const H = HOLD[gun.spec.id], o = gun.parts[H.part ?? (gun.parts.slide ? 'slide' : 'bolt')]; if (!o) return null; const h = o.userData.home as THREE.Vector3;
      if (gun.spec.boltAction) { const k0 = V(...H.charge), k1 = k0.clone().applyEuler(o.rotation).add(o.position).sub(h); return { d: toChar(k1.sub(k0).multiplyScalar(.001)), r: 0, c: V(), roll: o.rotation.x * .5, at: toChar(k0.multiplyScalar(.001)) }; } // 手跟著拉柄球走，並隨拉柄抬起翻腕
      return { d: toChar(o.position.clone().sub(h).multiplyScalar(.001)), r: 0, c: V() }; }
    return null;
  }
  /** 某個握點目前的手部位置，跟著它抓住的零件移動；掀蓋時手腕只跟著轉四成 */
  private at(k: Grip, gun: Gun) { const p = k.p.clone(), q = k.q.clone(), thumb = k.thumb.map(t => t.clone()), d = this.delta(gun, k.follow); const turn = (rq: THREE.Quaternion, c: THREE.Vector3) => { p.sub(c).applyQuaternion(rq).add(c); q.premultiply(rq); for (const t of thumb) t.applyQuaternion(rq); };
    if (d) { if (d.r) { turn(new THREE.Quaternion().setFromAxisAngle(V(-1), d.r), d.c); if (k.follow === 'lid') { const u = new THREE.Quaternion().setFromAxisAngle(V(-1), -d.r * .6), o = this.rest.L.palm.clone().multiplyScalar(1.15); p.add(o.clone().applyQuaternion(q)); q.premultiply(u); p.sub(o.applyQuaternion(q)); for (const t of thumb) t.applyQuaternion(u); } } if (d.roll) turn(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), d.roll), d.at!); p.add(d.d); } return { p, q, thumb, c: k.c.slice() }; }
  /** 由一個握點移到另一個：路徑往外繞開槍身，途中手指張開，接觸前才收攏 */
  private between(g: Record<string, Grip>, h: HandAt, gun: Gun, away: THREE.Vector3) {
    const a = this.at(g[h.a], gun); if (h.a === h.b || h.k <= 0) return a; const b = this.at(g[h.b], gun), far = Math.min(1, a.p.distanceTo(b.p) / .14);
    a.p.lerp(b.p, h.k).addScaledVector(away, h.arc * far); a.q.slerp(b.q, h.k); a.thumb.forEach((t, i) => t.lerp(b.thumb[i], h.k).normalize()); const open = h.full ? 0 : h.arc * far * .5; a.c = a.c.map((v, i) => (v + (b.c[i] - v) * h.k) * (1 - open) + open * [.30, .48, .30][i % 3]); return a;
  }
}

