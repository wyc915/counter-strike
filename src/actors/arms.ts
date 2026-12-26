import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { worn, boneId, BONES, PARENTS, bakedMaterial, bakeMaps, bodyGeometry, type Anatomy, anatomy } from './body';
import { noise3 } from './skins';
import { Rig } from './rig';
import type { Gun } from '../weapons/kit';

/** 槍身座標（mm）：握把由扳機推得，其餘逐槍指定 */
interface Hold { half: number; trig: [number, number]; support: [number, number]; pistol?: boolean; charge: [number, number, number]; pump?: boolean; /** 直槍托：右手抬高並順著槍托頸部 */ straight?: boolean }
export const HOLD: Record<string, Hold> = {
  glock17: { half: 15, trig: [10, -42], support: [0, 0], pistol: true, charge: [-60, 6, -16] },
  deagle: { half: 17, trig: [-13, -46], support: [0, 0], pistol: true, charge: [-75, 4, -20] },
  m4a1: { half: 13, trig: [-117, -60], support: [104, -37], charge: [-62, -14, -20] },
  akm: { half: 14, trig: [-161, -46], support: [98, -35], charge: [-62, 8, 46] },
  mp5a3: { half: 15, trig: [-120, -80], support: [84, -33], charge: [96, 35, -26] },
  rem870: { half: 12, trig: [-209, -54], support: [126, -51], charge: [0, 0, 0], pump: true, straight: true },
  m249: { half: 15, trig: [-170, -84], support: [66, -80], charge: [-46, -2, 44] },
  m82a1: { half: 16, trig: [-368, -74], support: [4, -36], charge: [-160, 8, 44] },
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, UP = V(0, 1);
type Side = 'L' | 'R';
interface Grip { p: THREE.Vector3; q: THREE.Quaternion; c: number[]; /** 只對彈匣計算的彎曲度（彈匣離槍時使用） */ c2?: number[]; thumb: THREE.Vector3; follow?: 'magazine' | 'forend' | 'charge' }
/** 角色空間 ↔ 槍身空間：角色 +z = 槍口 +x，角色 +x（左）= 槍身 −z */
const toChar = (v: THREE.Vector3) => V(-v.z, v.y, v.x);

export class Arms {
  readonly root = new THREE.Group(); private rig: Rig; private A: Anatomy; private rest: Record<Side, { d: THREE.Vector3; n: THREE.Vector3; ax: THREE.Vector3; palm: THREE.Vector3 }>;
  private grips = new Map<string, Record<string, Grip>>(); private cur: { gun: Gun; g: Record<string, Grip> } | null = null;
  constructor(r: THREE.WebGLRenderer, size = 2048) {
    this.A = anatomy('soldier'); this.rig = new Rig(this.A); this.root.rotation.y = Math.PI / 2; this.root.add(this.rig.root);
    const A = this.A, hand = A.at('handL'), arm = A.at('armL'), ax = hand.clone().sub(arm), al = ax.length(); ax.normalize(); const T = (p: THREE.Vector3) => V(Math.abs(p.x), p.y, p.z).sub(arm).dot(ax) / al;
    const off = (p: THREE.Vector3) => { const q = V(Math.abs(p.x), p.y, p.z).sub(arm); return q.addScaledVector(ax, -q.dot(ax)).length(); };
    const glove = bodyGeometry('soldier', ['body'], p => .0016 + .0035 * (1 - ss(T(p), .96, 1.02)), p => T(p) > .80 && p.y > .7);
    const sleeve = bodyGeometry('soldier', worn('soldier', 'cloth'), p => { const t = T(p); return .0015 - .009 * ss(t, .45, .7) + .004 * noise3(p.x * 26, p.y * 30, p.z * 26) * (1 - ss(t, .80, .9)); }, p => { const t = T(p); return t > .24 && t < .99 && off(p) < .14; });
    const u = { hL: { value: hand }, arm: { value: arm }, ax: { value: ax }, al: { value: al }, k2: { value: A.at('f21L') }, k3: { value: A.at('f31L') }, k4: { value: A.at('f41L') }, k5: { value: A.at('f51L') } };
    const gm = bakedMaterial(bakeMaps(r, glove, `vec3 q=vec3(abs(P.x),P.yz); float t=dot(q-arm,ax)/al; float w=fbm(P*150.); float weave=sin(q.x*3000.)*sin(q.y*3000.)+sin(q.z*3000.);
      col=vec3(.050,.052,.046)*(.65+.7*fbm(P*45.)); rough=.86; height=weave*.00012+(w-.5)*.0005; vec3 qn=vec3(P.x<0.?-n.x:n.x,n.yz);
      float palm=sm(.15,.4,dot(qn,normalize(vec3(-.55,-.72,-.2)))); col=mix(col,vec3(.034,.030,.026)*(.7+.7*w),palm); rough=mix(rough,.62,palm); height+=palm*(ridge(P*220.)-.5)*.0005;
      float kd=min(min(distance(q,k2),distance(q,k3)),min(distance(q,k4),distance(q,k5)))+.004*(fbm(P*200.)-.5); float kp=(1.-sm(.0135,.0150,kd))*(1.-palm); col=mix(col,vec3(.016,.017,.018),kp); rough=mix(rough,.42,kp); height+=kp*.0022;
      float cuff=1.-sm(.985,.99,t); float st=1.-sm(.0012,.002,abs(t-.975)*al); col=mix(col,vec3(.028,.028,.026),cuff); height+=cuff*.0012-st*.0012; col=mix(col,vec3(.05,.04,.028),sm(.5,.75,fbm(P*32.+3.))*.5);`, u, size));
    const sm = bakedMaterial(bakeMaps(r, sleeve, `float t=dot(vec3(abs(P.x),P.yz)-arm,ax)/al; float a=fbm(P*vec3(17.,26.,17.)),b=fbm(P*vec3(23.,34.,23.)+9.),c=fbm(P*40.+3.); col=vec3(.105,.098,.064); col=mix(col,vec3(.052,.058,.034),sm(.47,.50,a)); col=mix(col,vec3(.060,.044,.028),sm(.53,.56,b)); col=mix(col,vec3(.018,.018,.014),sm(.60,.62,c));
      float rip=max(sm(.9,1.,sin(t*al*900.)),sm(.9,1.,sin(P.x*900.))); height=rip*.0002+(vn(P*800.)-.5)*.0002+(fbm(P*60.)-.5)*.0016; col*=.8+.4*fbm(P*90.); rough=.92; float cf=sm(.895,.9,t); height+=cf*.0012; float s2=1.-sm(.0008,.0016,abs(t-.905)*al); height-=s2*.001; col*=1.-.5*s2; col=mix(col,vec3(.06,.047,.03),sm(.5,.8,fbm(P*14.))*.5); if(t<.36||t>.925)alpha=0.;`, u, 1024, this.box(sleeve)), { side: THREE.DoubleSide, alphaTest: .5 });
    // 袖口以上的權重只留給手臂骨，軀幹骨不參與第一人稱
    const armOf = BONES.map((_, i) => { for (let k = i; k >= 0; k = PARENTS[k]) if (/^arm[LR]$/.test(BONES[k])) return i; return -1; });
    { // 去掉以軀幹骨為主的三角形（腋下與側身的衣料）
      const si = sleeve.attributes.skinIndex, sw = sleeve.attributes.skinWeight, own = (i: number) => { let a = 0; for (let k = 0; k < 4; k++) if (armOf[si.getComponent(i, k)] >= 0) a += sw.getComponent(i, k); return a > .6; }, x = sleeve.index!, out: number[] = [];
      for (let i = 0; i < x.count; i += 3) { const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)]; if (t.every(own)) out.push(...t); } sleeve.setIndex(out);
    }
    for (const g of [glove, sleeve]) { const si = g.attributes.skinIndex, p = g.attributes.position; for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (armOf[si.getComponent(i, k)] < 0) si.setComponent(i, k, boneId(p.getX(i) > 0 ? 'armL' : 'armR')); }
    for (const [g, m] of [[glove, gm], [sleeve, sm]] as const) { const k = new THREE.SkinnedMesh(g, m); k.bind(this.rig.sk, new THREE.Matrix4()); k.frustumCulled = false; k.castShadow = k.receiveShadow = true; this.root.add(k); }
    const rs = (s: Side) => { const h = A.at(`hand${s}`), m = A.at(`f31${s}`).sub(h), d = m.clone().normalize(), side = A.at(`f51${s}`).sub(A.at(`f21${s}`)), n = side.clone().cross(d).normalize(); const curl = A.end(`f33${s}`).sub(A.at(`f31${s}`)); if (n.dot(curl.clone().addScaledVector(d, -curl.dot(d))) < 0) n.negate(); return { d, n, ax: d.clone().cross(n), palm: d.clone().multiplyScalar(.072) }; };
    this.rest = { L: rs('L'), R: rs('R') };
  }
  private box(g: THREE.BufferGeometry) { const uv = g.attributes.uv, i = g.index!, b = new THREE.Vector4(9, 9, -9, -9); for (let k = 0; k < i.count; k++) { const x = uv.getX(i.getX(k)), y = uv.getY(i.getX(k)); b.set(Math.min(b.x, x), Math.min(b.y, y), Math.max(b.z, x), Math.max(b.w, y)); } for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) - b.x) / (b.z - b.x), (uv.getY(k) - b.y) / (b.w - b.y)); return new THREE.Vector4(0, 0, 1, 1); }
  /** 手掌朝向：d 為掌骨方向、n 為掌心法線（槍身座標） */
  private orient(s: Side, d: THREE.Vector3, n: THREE.Vector3) { const f = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), z = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, x.clone().cross(z))); }; const r = this.rest[s]; return f(toChar(d), toChar(n)).multiply(f(r.d, r.n).invert()); }
  private grip(s: Side, d: THREE.Vector3, n: THREE.Vector3, at: THREE.Vector3, ref: 'palm' | 'index' | 'tip', thumb: THREE.Vector3, follow?: Grip['follow']): Grip {
    const q = this.orient(s, d, n), off = ref === 'palm' ? this.rest[s].palm : ref === 'index' ? this.A.at(`f21${s}`).sub(this.A.at(`hand${s}`)) : this.A.at(`f31${s}`).sub(this.A.at(`hand${s}`)).multiplyScalar(1.6);
    return { p: toChar(at.clone().multiplyScalar(.001)).sub(off.clone().applyQuaternion(q)), q, c: new Array(12).fill(.3), thumb: toChar(thumb).normalize(), follow };
  }
  /** 換槍：計算各握持姿勢，手指逐節彎曲到碰到槍身為止 */
  equip(gun: Gun) {
    const id = gun.spec.id; gun.root.add(this.root);
    if (!this.grips.has(id)) {
      const H = HOLD[id], g: Record<string, Grip> = {}, [tx, ty] = H.trig; gun.root.updateMatrixWorld(true); const inv = gun.root.matrixWorld.clone().invert(), solids: { bvh: MeshBVH; m: THREE.Matrix4; part: string }[] = [], mb = new THREE.Box3();
      for (const [part, o] of Object.entries(gun.parts)) o.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh || m.geometry.type !== 'BufferGeometry') return; if (part === 'magazine') mb.expandByObject(m); const M = inv.clone().multiply(m.matrixWorld); solids.push({ bvh: (m.geometry.userData.bvh ??= new MeshBVH(m.geometry, { indirect: true })), m: M.invert(), part }); });
      g.R = H.straight ? this.grip('R', V(.92, -.05, .38), V(.38, -.12, -.92), V(tx - 50, ty + 7, H.half + 16), 'index', V(.9, -.3, -.3)) : this.grip('R', V(.90, -.14, .42), V(.42, 0, -.90), V(tx - 46, ty + 1, H.half + 15), 'index', V(.95, -.12, -.2));
      const [sx, sy] = H.support;
      g.support = H.pistol ? this.grip('L', V(.80, -.52, .20), V(-.1, .15, 1), V(tx - 34, ty - 30, -H.half - 23), 'palm', V(1, .02, .12)) : this.grip('L', V(.42, .06, .9), V(0, 1, -.08), V(sx, sy - 16, -26), 'palm', V(.80, .42, .42), H.pump ? 'forend' : undefined);
      if (!mb.isEmpty()) { const lo = mb.min.clone().applyMatrix4(inv), hi = mb.max.clone().applyMatrix4(inv), x0 = Math.min(lo.x, hi.x) * 1000, x1 = Math.max(lo.x, hi.x) * 1000, y0 = Math.min(lo.y, hi.y) * 1000, z0 = Math.min(lo.z, hi.z) * 1000;
        g.mag = H.pistol ? this.grip('L', V(.62, .38, .68), V(-.62, .35, .70), V(x0 + 56, y0 + 2, z0 - 12), 'palm', V(-.05, .85, .5), 'magazine') : this.grip('L', V(.66, .30, .68), V(-.62, .35, .70), V(id === 'akm' ? x1 - 14 : id === 'm249' ? -88 : (x0 + x1) / 2 + 26, y0 + 44, z0 - 13), 'palm', V(-.05, .85, .5), 'magazine'); }
      const [cx, cy, cz] = H.charge; g.charge = cz > 0 ? this.grip('L', V(-.2, .25, 1), V(-.6, .8, .1), V(cx - 4, cy - 14, cz - 8), 'tip', V(.4, .7, .6), 'charge') : H.pistol ? this.grip('L', V(.12, .10, 1), V(0, -1, .1), V(cx + 6, 34, -14), 'palm', V(-.2, -.75, .6), 'charge') // 由上方抓滑套
        : id === 'mp5a3' ? this.grip('L', V(.25, .15, .95), V(-.93, 0, .3), V(cx - 18, cy, cz - 22), 'palm', V(.1, .5, .8), 'charge') // 四指勾住拉柄
        : this.grip('L', V(.80, .58, .10), V(0, 0, 1), V(cx, cy - 4, cz - 14), 'palm', V(.1, .95, .15)); // 掌心拍下空倉釋放鈕
      const near = (p: THREE.Vector3, rad: number, only?: string) => solids.some(s => { if (only && s.part !== only) return false; const l = p.clone().applyMatrix4(s.m); const h = s.bvh.closestPointToPoint(l, undefined as never, 0, rad * 1000); return !!h && h.distance < rad * 1000; });
      const back = new THREE.Matrix4().makeRotationY(Math.PI / 2);
      const bend = (k: Grip, s: Side, pad: number, only?: string, floor?: number[]) => { const c = new Array<number>(12);
        for (let f = 2; f <= 5; f++) { let p = this.A.at(`f${f}1${s}`).sub(this.A.at(`hand${s}`)).applyQuaternion(k.q).add(k.p), acc = 0;
          for (let j = 1; j <= 3; j++) { const seg = this.A.end(`f${f}${j}${s}`).sub(this.A.at(`f${f}${j}${s}`)), rad = [.0098, .009, .008][j - 1] + pad, max = [1.45, 1.6, 1.0][j - 1]; let a = -.15, e = V();
            for (; a < max; a += .07) { const q = new THREE.Quaternion().setFromAxisAngle(this.rest[s].ax, acc + a); e = seg.clone().applyQuaternion(q).applyQuaternion(k.q); if ([.5, .8, 1].some(t => near(p.clone().addScaledVector(e, t).applyMatrix4(back), rad, only))) { a -= .05; break; } }
            if (floor) a = Math.max(a, floor[j - 1]); c[(f - 2) * 3 + j - 1] = a; acc += a; e = seg.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(this.rest[s].ax, acc)).applyQuaternion(k.q); p = p.clone().add(e); } }
        return c; };
      for (const [name, k] of Object.entries(g)) { k.c = bend(k, name === 'R' ? 'R' : 'L', H.pistol && name === 'support' ? .017 : 0, undefined, H.pistol && name === 'support' ? [.35, .80, .55] : id === 'mp5a3' && name === 'charge' ? [.5, 1, .7] : undefined); if (name === 'mag') k.c2 = bend(k, 'L', 0, 'magazine'); }
      this.grips.set(id, g);
    }
    this.cur = { gun, g: this.grips.get(id)! };
  }
  /** rt：換彈進度 0–1，<0 為未換彈。eye、view 為眼睛在槍身座標的位置（m）與朝向；肩膀跟著視角，不跟著槍身翻轉。 */
  update(eye: THREE.Vector3, view: THREE.Quaternion, rt = -1, empty = false) {
    if (!this.cur) return; const { gun, g } = this.cur, R = this.rig, H = HOLD[gun.spec.id], e = toChar(eye), pose = gun.pose; R.reset();
    const w: [Grip, number][] = [[g.support, 1]];
    if (rt >= 0 && !gun.spec.pump) { const c = empty || gun.spec.openBolt ? 1 : 0, m = ss(rt, .05, .14) * (1 - ss(rt, .64, c ? .71 : .78)), ch = c * ss(rt, .65, .73) * (1 - ss(rt, .87, .96)); const n = Math.max(0, 1 - m - ch); w.length = 0; w.push([g.support, n]); if (g.mag) w.push([g.mag, m]); w.push([g.charge, ch]); }
    const lid = pose.lid > .02 && rt >= 0; void lid;
    const L = this.mix(w, gun), D = this.mix([[g.R, 1]], gun);
    if (gun.spec.pump && rt >= 0 && g.support) { const i = pose.magVisible ? pose.mag : 0, d = Math.sin(Math.PI * Math.min(1, i)); void d; const load = this.shell(gun); const k = Math.min(1, ss(rt, 0, .08)) * (1 - ss(rt, .93, 1)); L.p.lerp(load, k); }
    R.setQ('chest', new THREE.Quaternion());
    for (const [s, h] of [['L', L], ['R', D]] as const) { const q = s === 'L' ? 1 : -1; const sh = toChar(V(-q * .185, -.22, .07).applyQuaternion(view)).add(e), reach = .52; const v = h.p.clone().sub(sh); if (v.length() > reach) sh.addScaledVector(v.normalize(), h.p.distanceTo(sh) - reach); R.pin(`arm${s}`, sh);
      R.ik(`arm${s}`, `fore${s}`, `hand${s}`, h.p, V(q * (H.pistol ? .75 : .55), -1, -.1));
      // 前臂扭轉平均分給 twist 骨
      const fq = R.quat(R.id(`fore${s}`)).clone(), rel = fq.clone().invert().multiply(h.q), ax = this.A.at(`hand${s}`).sub(this.A.at(`fore${s}`)).normalize(), dot = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, tw = new THREE.Quaternion(ax.x * dot, ax.y * dot, ax.z * dot, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
      const half = new THREE.Quaternion().slerp(tw, .3), most = new THREE.Quaternion().slerp(tw, .8); R.setQ(`twist${s}`, fq.clone().multiply(most)); R.setQ(`fore${s}`, fq.clone().multiply(half)); R.setQ(`hand${s}`, h.q);
      for (let f = 2; f <= 5; f++) { let a = 0; for (let j = 1; j <= 3; j++) { a += h.c[(f - 2) * 3 + j - 1]; R.setQ(`f${f}${j}${s}`, h.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(this.rest[s].ax, a))); } }
      const t1 = h.thumb.clone(), out = toChar(V(0, .25, s === 'L' ? -.55 : -.5)); R.aim(`f11${s}`, `f12${s}`, t1.clone().add(out.multiplyScalar(s === 'R' ? 1.1 : .25))); R.aim(`f12${s}`, `f13${s}`, t1); R.quat(R.id(`f13${s}`));
    }
    // 扣扳機的食指
    const tx = H.trig[0], ty = H.trig[1], pull = pose.trigger; R.ik('f21R', 'f22R', 'f23R', toChar(V(tx - 3 - pull * 4, ty + 3, 13).multiplyScalar(.001)), toChar(V(.2, .3, 1))); const i23 = R.at('f23R').clone(); R.aim('f22R', 'f23R', i23.clone().sub(R.at('f22R')));
    const tip = this.A.end('f23R').sub(this.A.at('f23R')).normalize(), want = toChar(V(.35, -.1, -.95)).normalize(), pq = R.quat(R.id('f22R')).clone(); R.setQ('f23R', new THREE.Quaternion().setFromUnitVectors(tip.clone().applyQuaternion(pq), want).multiply(pq));
    R.apply(1);
  }
  private shell(gun: Gun) { const p = gun.parts.shell.visible ? gun.parts.shell.position : V(-110, -90 - 30, 0); return toChar(V(p.x - 40, p.y - 34, p.z - 40).multiplyScalar(.001)); }
  private delta(gun: Gun, f: Grip['follow']) {
    if (f === 'magazine' || f === 'forend') { const o = gun.parts[f], h = o.userData.home as THREE.Vector3; return { d: toChar(o.position.clone().sub(h).multiplyScalar(.001)), r: f === 'magazine' ? o.rotation.z : 0, c: toChar(h.clone().multiplyScalar(.001)) }; }
    if (f === 'charge') { const id = gun.spec.id, o = gun.parts[id === 'mp5a3' ? 'handle' : id === 'akm' ? 'carrier' : id === 'm249' ? 'charge' : gun.parts.slide ? 'slide' : 'bolt']; if (o) return { d: toChar(o.position.clone().sub(o.userData.home).multiplyScalar(.001)), r: 0, c: V() }; }
    return null;
  }
  private mix(w: [Grip, number][], gun: Gun): Grip {
    const out: Grip = { p: V(), q: new THREE.Quaternion(), c: new Array(12).fill(0), thumb: V() }; let sum = 0;
    for (const [k, a] of w) { if (a <= 0) continue; const p = k.p.clone(), q = k.q.clone(), d = this.delta(gun, k.follow); if (d) { if (d.r) { const rq = new THREE.Quaternion().setFromAxisAngle(V(-1), d.r); p.sub(d.c).applyQuaternion(rq).add(d.c); q.premultiply(rq); } p.add(d.d); }
      sum += a; const t = a / sum; if (sum === a) out.q.copy(q); else out.q.slerp(q, t); out.p.lerp(p, t); if (sum === a) out.p.copy(p); out.thumb.lerp(k.thumb, t); if (sum === a) out.thumb.copy(k.thumb); const o = k.c2 ? ss(gun.pose.mag, .05, .4) : 0; for (let i = 0; i < 12; i++) { const c = o ? k.c[i] + (k.c2![i] - k.c[i]) * o : k.c[i]; out.c[i] += (c - out.c[i]) * t; } }
    return out;
  }
}
void UP;
