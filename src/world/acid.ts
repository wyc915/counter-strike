import * as THREE from 'three';
import { surface } from '../core/land';
import type { Acid } from '../core/sim';
import type { View } from './creatures';

const rnd = (a: number, b: number) => a + Math.random() * (b - a), damp = THREE.MathUtils.damp;
/** 可無縫拼接的貼圖：R 起伏、G 泡沫細胞、B 細碎雜訊、A 大塊雜訊 */
function field(n = 256) {
  let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647, d = new Uint8Array(n * n * 4);
  const layer = (c: number) => { const g = Float32Array.from({ length: c * c }, R); return (x: number, y: number) => { const u = x * c, v = y * c, i = Math.floor(u), j = Math.floor(v), f = (t: number) => t * t * (3 - 2 * t), a = f(u - i), b = f(v - j), q = (p: number, r: number) => g[(r % c) * c + p % c]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
  const [a, b, c, e, f, h] = [4, 8, 16, 32, 64, 128].map(layer), C = 14, pts = Array.from({ length: C * C }, () => [R(), R(), .45 + R() * .75]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, cu = u * C, cv = v * C, ci = Math.floor(cu), cj = Math.floor(cv); let m = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[((cj + j + C) % C) * C + (ci + i + C) % C]; m = Math.min(m, Math.hypot(ci + i + p[0] - cu, cj + j + p[1] - cv) / p[2]); }
    const k = (y * n + x) * 4; d[k] = 255 * (a(u, v) * .1 + b(u, v) * .3 + c(u, v) * .35 + e(u, v) * .25); d[k + 1] = 255 * Math.min(1, m); d[k + 2] = 255 * (e(u, v) * .4 + f(u, v) * .35 + h(u, v) * .25); d[k + 3] = 255 * (a(u, v) * .6 + b(u, v) * .4);
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const RINGS = 26, SEG = 10, SPAN = .24, POOLS = 20, DROPS = 260, PUFFS = 120, BUBBLES = 90, LIFE = 5, SCAR = 32;
/** 飛行中的黏液：沿彈道拉長、粗細不均的一條 */
class Glob {
  readonly mesh: THREE.Mesh; age = 0; seen = true; drip = 0; private p: THREE.BufferAttribute;
  constructor(m: THREE.Material, readonly seed: number) {
    const g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array((RINGS * SEG + 2) * 3), 3); this.p.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); const I: number[] = [], A = RINGS * SEG, B = A + 1;
    for (let r = 0; r < RINGS - 1; r++) for (let k = 0; k < SEG; k++) { const a = r * SEG + k, b = r * SEG + (k + 1) % SEG; I.push(a, a + SEG, b, b, a + SEG, b + SEG); } for (let k = 0; k < SEG; k++) { I.push(A, k, (k + 1) % SEG); I.push(B, (RINGS - 1) * SEG + (k + 1) % SEG, (RINGS - 1) * SEG + k); }
    g.setIndex(I); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /** 第 u 段（0 前端、1 尾端）的半徑 */
  private girth(u: number) { const s = this.seed, t = this.age, head = Math.sqrt(Math.max(0, 1 - ((u - .10) / .115) ** 2)) * .080, mid = Math.exp(-(((u - .40 - .03 * Math.sin(s)) / .075) ** 2)) * .060, end = Math.exp(-(((u - .68 + .04 * Math.cos(s * 3)) / .05) ** 2)) * .036, thread = .013 * (1 - u) * (.7 + .5 * Math.sin(u * 34 - t * 22 + s)); return Math.max(.0008, Math.max(head, thread) + mid + end) * (1 + .16 * Math.sin(u * 23 + t * 26 + s) + .10 * Math.sin(u * 47 - t * 31)); }
  update(dt: number, a: Acid) {
    this.age += dt; const span = Math.min(SPAN, this.age + .03), g = -9.8, vx = a.vx, vz = a.vz, sp = Math.hypot(vx, vz) || 1, sx = -vz / sp, sz = vx / sp, P = this.p; this.mesh.position.set(a.x, a.y, a.z);
    const at = (u: number) => { const t = u * span, w = t * .55, s = this.seed; return [-vx * t + sx * Math.sin(u * 7 + s + this.age * 9) * w * .16, -a.vy * t + .5 * g * t * t + Math.sin(u * 9 + s * 2 - this.age * 7) * w * .13, -vz * t + sz * Math.sin(u * 7 + s + this.age * 9) * w * .16]; };
    for (let r = 0; r < RINGS; r++) { const u = r < 9 ? r / 8 * .20 : .20 + (r - 8) / (RINGS - 9) * .80, c = at(u), vy = a.vy - g * u * span, L = Math.hypot(sp, vy), ux = -vx / sp * vy / L, uy = sp / L, uz = -vz / sp * vy / L, R = this.girth(u);
      for (let k = 0; k < SEG; k++) { const q = k / SEG * 6.2832, l = R * (1 + .20 * Math.sin(q * 2 + u * 13 + this.age * 15 + this.seed) + .13 * Math.sin(q * 3 - this.age * 19 + u * 30)), C = Math.cos(q) * l, S = Math.sin(q) * l; P.setXYZ(r * SEG + k, c[0] + sx * C + ux * S, c[1] + uy * S, c[2] + sz * C + uz * S); } }
    const h = at(-.012), e = at(1.01); P.setXYZ(RINGS * SEG, h[0], h[1], h[2]); P.setXYZ(RINGS * SEG + 1, e[0], e[1], e[2]); P.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
interface Drop { p: THREE.Vector3; v: THREE.Vector3; r: number; t: number; life: number; land: number; stain: boolean }
interface Puff { p: THREE.Vector3; v: THREE.Vector3; r: number; t: number; life: number; a: number }
interface Pool { x: number; y: number; z: number; t: number; r: number; seed: number; end: number; fizz: number }
interface Bubble { pool: Pool; x: number; z: number; r: number; t: number; life: number }
/** 酸液的全部畫面：口水、噴流、飛濺、腐蝕池、氣泡、煙霧與灼痕 */
export class AcidFx {
  readonly root = new THREE.Group(); private T = { value: 0 }; private tex = { value: field() }; private globs = new Map<number, Glob>(); private known = new Map<number, Pool | null>();
  private drops: Drop[] = []; private puffs: Puff[] = []; private pools: Pool[] = []; private bubbles: Bubble[] = []; private fired = new WeakSet<View>(); private drool = new WeakMap<View, number>();
  private goo = this.liquid(); private dropM: THREE.InstancedMesh; private bubM: THREE.InstancedMesh; private poolM: THREE.InstancedMesh; private info: THREE.InstancedBufferAttribute; private smoke: THREE.Points; private sAttr: THREE.BufferAttribute[]; private o = new THREE.Object3D(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  constructor() {
    this.dropM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), this.goo, DROPS); this.bubM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 7, 0, 6.2832, 0, 1.5708), this.film(), BUBBLES);
    const pg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.info = new THREE.InstancedBufferAttribute(new Float32Array(POOLS * 4), 4); pg.setAttribute('info', this.info); this.poolM = new THREE.InstancedMesh(pg, this.puddle(), POOLS); this.poolM.receiveShadow = true;
    const sg = new THREE.BufferGeometry(); this.sAttr = [new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3), new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3)]; sg.setAttribute('position', this.sAttr[0]); sg.setAttribute('look', this.sAttr[1]); this.smoke = new THREE.Points(sg, this.vapour()); this.smoke.renderOrder = 3;
    for (const m of [this.poolM, this.dropM, this.bubM, this.smoke]) { m.frustumCulled = false; if (m instanceof THREE.InstancedMesh) { m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } } sg.setDrawRange(0, 0); this.root.add(this.poolM, this.dropM, this.bubM, this.smoke);
  }
  clear() { for (const g of this.globs.values()) { g.mesh.removeFromParent(); g.mesh.geometry.dispose(); } this.globs.clear(); this.known.clear(); this.drops = []; this.puffs = []; this.pools = []; this.bubbles = []; this.draw(1); }

  // ── 材質（皆為標準材質加幾行，避免拖慢首次編譯）──
  /** 混濁膽汁：厚處暗褐綠、薄邊透黃光 */
  private liquid() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .16, envMapIntensity: .6, transparent: true });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),1.6); diffuseColor.rgb=mix(vec3(.030,.030,.003),vec3(.115,.108,.010),fr); diffuseColor.a=mix(.93,.55,fr); totalEmissiveRadiance+=vec3(.020,.020,.001)*(.3+fr);'); }; return m;
  }
  /** 氣泡薄膜 */
  private film() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .07, transparent: true, depthWrite: false });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),1.7); diffuseColor.rgb=mix(vec3(.05,.05,.008),vec3(.17,.165,.05),fr); diffuseColor.a=.18+.6*fr;'); }; return m;
  }
  /** 腐蝕池：info = 亂數種子、擴散、液量、灼痕濃度 */
  private puddle() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: .42, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    m.onBeforeCompile = s => {
      s.uniforms.tx = this.tex; s.uniforms.tm = this.T;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; varying vec4 vI; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=info; vQ=position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tx; uniform float tm; varying vec4 vI; varying vec2 vQ; float wet,scar,foam; vec3 pn;`)
        .replace('#include <color_fragment>', `float r=length(vQ); vec2 dir=vQ/max(r,.001), o=vI.xx*vec2(.37,.61); vec4 A=texture2D(tx,dir*.17+o), B=texture2D(tx,vQ*.42+o+.5), F=texture2D(tx,vQ*1.05+o.yx);
float edge=.42+.55*(A.a-.5)+.30*max(A.r-.52,0.)+.62*(B.a-.5)+.34*(F.r-.5)+.03*(F.b-.5); float d=edge*(.35+.65*vI.y)*1.45-r;
float lv=d-(1.-vI.z)*1.15; wet=smoothstep(0.,.016,lv)*smoothstep(0.,.08,vI.z); float depth=smoothstep(.0,.34,lv+(F.b-.5)*.12);
vec2 fl=vec2(tm*.011,-tm*.008); vec4 C=texture2D(tx,vQ*1.15+o+fl), D=texture2D(tx,vQ*2.3-o-fl*1.7);
float e=.006; float h0=C.r*.6+D.r*.3, hx=texture2D(tx,vQ*1.15+o+fl+vec2(e,0.)).r*.6+texture2D(tx,vQ*2.3-o-fl*1.7+vec2(e*2.,0.)).r*.3, hy=texture2D(tx,vQ*1.15+o+fl+vec2(0.,e)).r*.6+texture2D(tx,vQ*2.3-o-fl*1.7+vec2(0.,e*2.)).r*.3;
float rim=(1.-smoothstep(.0,.05,lv))*wet; pn=normalize(vec3((h0-hx)*2.2+dir.x*rim*.7,1.,(h0-hy)*2.2+dir.y*rim*.7));
vec4 G=texture2D(tx,vQ*4.1+o+fl*2.); foam=(smoothstep(.55,.85,G.g)*.7+smoothstep(.6,.9,D.g)*.5)*smoothstep(.54,.68,C.a+.16*rim+.06*sin(tm*1.7+C.b*9.))*wet*vI.z;
vec3 liq=mix(vec3(.066,.060,.006),vec3(.014,.015,.002),depth); liq=mix(liq,vec3(.17,.165,.07),foam*.8); liq*=.75+.5*C.b;
scar=smoothstep(-.17,.03,d+(F.b-.5)*.16)*vI.w; vec3 burn=mix(vec3(.062,.050,.034),vec3(.012,.010,.008),smoothstep(-.10,.12,d+(C.b-.5)*.25)); burn*=.7+.7*D.b; burn+=vec3(.030,.028,.014)*smoothstep(.45,.75,G.b)*(1.-wet);
diffuseColor.rgb=mix(burn,liq,wet); diffuseColor.a=mix(scar*.86,mix(.50,.95,min(1.,depth*1.6+rim*.5+foam)),wet); if(diffuseColor.a<.01)discard;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,.16+.30*foam,wet);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(mix(normal,normalize((viewMatrix*vec4(pn,0.)).xyz),wet)); totalEmissiveRadiance+=vec3(.007,.007,.0005)*wet;');
    }; return m;
  }
  /** 刺鼻煙霧：柔邊團塊，只用一張貼圖打散輪廓 */
  private vapour() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tx: this.tex, h: { value: 700 } }, vertexShader: 'attribute vec3 look; uniform float h; varying vec3 vL; void main(){vL=look; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(420.,look.x*h/max(.3,-p.z)); vL.y*=smoothstep(.35,1.4,-p.z);}',
      fragmentShader: 'uniform sampler2D tx; varying vec3 vL; void main(){vec2 q=gl_PointCoord-.5; float c=cos(vL.z),s=sin(vL.z); vec2 u=mat2(c,-s,s,c)*q; vec4 t=texture2D(tx,u*.34+vL.z*.37); float r=length(q)*2.; float a=smoothstep(1.,.15,r+(t.r-.5)*1.1)*smoothstep(1.,.7,r)*(.45+t.b); a*=vL.y; if(a<.004)discard; gl_FragColor=vec4(mix(vec3(.20,.20,.11),vec3(.34,.34,.25),t.a),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  }

  // ── 產生 ──
  private drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, stain = false) { if (this.drops.length >= DROPS) this.drops.shift(); this.drops.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, vy, vz), r, t: 0, life: 2.2, land: -1, stain }); }
  private puff(x: number, y: number, z: number, r: number, a: number, vy = .3, life = 1.6) { if (this.puffs.length >= PUFFS) this.puffs.shift(); this.puffs.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(rnd(-.1, .1), vy, rnd(-.1, .1)), r, t: 0, life: life * rnd(.8, 1.25), a }); }
  private burst(a: Acid, from: THREE.Vector3) {
    const y = surface(a.x, a.z), hit = Math.max(y + .05, from.y), l = Math.hypot(a.vx, a.vz) || 1, fx = a.vx / l, fz = a.vz / l;
    for (let i = 0; i < 46; i++) { const q = rnd(0, 6.2832), s = rnd(.5, 3.6) * (i < 14 ? 1.25 : 1), up = i < 14 ? rnd(.4, 1.2) : rnd(1.2, 4.3); this.drop(a.x + Math.cos(q) * .10, hit, a.z + Math.sin(q) * .10, Math.cos(q) * s + fx * 1.1, up, Math.sin(q) * s + fz * 1.1, Math.pow(Math.random(), 2.2) * .034 + .006, i % 5 === 0); }
    for (let i = 0; i < 7; i++) this.puff(a.x + rnd(-.35, .35), y + .12, a.z + rnd(-.35, .35), rnd(.7, 1.3), .42, rnd(.35, .8), 1.7);
    const p: Pool = { x: a.x, y, z: a.z, t: 0, r: rnd(1.45, 1.6), seed: a.id * 1.618 % 17, end: LIFE, fizz: 0 }; this.pools.push(p); if (this.pools.length > POOLS) this.pools.shift(); return p;
  }
  /** 嘴角流涎、噴吐瞬間的噴沫 */
  private mouths(dt: number, views: Iterable<View>, eye: THREE.Vector3) {
    for (const v of views) { if (v.type !== 'spitter' || v.m.dead >= 0 || !v.group.visible) continue; const a = v.m.attack, far = Math.hypot(v.x - eye.x, v.z - eye.z); if (a < 0) this.fired.delete(v); if (far > 26) continue;
      const wind = a >= 0 && a < .45, blow = a >= .45 && a < .62; let k = (this.drool.get(v) ?? 0) + dt * (wind ? 46 : blow ? 85 : a >= 0 ? 16 : .9); if (k < 1) { this.drool.set(v, k); continue; }
      const h = v.rig.sk.getBoneByName('jaw') ?? v.rig.sk.getBoneByName('head')!, p = h.getWorldPosition(new THREE.Vector3()), fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); p.x += fx * .15; p.z += fz * .15; p.y -= .03;
      if (a >= .45 && !this.fired.has(v)) { this.fired.add(v); for (let i = 0; i < 5; i++) this.puff(p.x + fx * i * .09, p.y, p.z + fz * i * .09, rnd(.16, .32), .13, -.1, .6); }
      for (; k >= 1; k--) { const s = blow ? rnd(2.5, 8.5) : rnd(0, wind ? .45 : .12); this.drop(p.x + rnd(-.025, .025), p.y + rnd(-.02, .01), p.z + rnd(-.025, .025), fx * s + rnd(-.5, .5) * s * .3, blow ? rnd(.2, 2.4) : rnd(-.5, 0), fz * s + rnd(-.5, .5) * s * .3, blow ? rnd(.005, .020) : rnd(.004, .010)); } this.drool.set(v, k); }
  }

  update(dt: number, list: Acid[], views: Iterable<View>, eye: THREE.Vector3) {
    this.T.value += dt; if (dt > 0) this.mouths(dt, views, eye); for (const g of this.globs.values()) g.seen = false; const live = new Set<number>();
    for (const a of list) { live.add(a.id); if (a.pool > 0) { if (!this.known.get(a.id)) { const g = this.globs.get(a.id), from = g ? g.mesh.position : new THREE.Vector3(a.x, .1, a.z); const p = a.pool > LIFE - .6 ? this.burst(a, from) : null; if (p) this.known.set(a.id, p); } continue; }
      let g = this.globs.get(a.id); if (!g) { g = new Glob(this.goo, a.id * 2.4 % 6.28); this.globs.set(a.id, g); this.known.set(a.id, null); this.root.add(g.mesh); } g.seen = true; g.update(dt, a); g.drip += dt * 130;
      for (; g.drip >= 1; g.drip--) { const t = rnd(.02, Math.min(.2, g.age)); this.drop(a.x - a.vx * t + rnd(-.03, .03), a.y - a.vy * t - 4.9 * t * t + rnd(-.03, .03), a.z - a.vz * t + rnd(-.03, .03), a.vx * rnd(.45, .85) + rnd(-.5, .5), a.vy * .7 + rnd(-.4, .6), a.vz * rnd(.45, .85) + rnd(-.5, .5), Math.pow(Math.random(), 1.6) * .019 + .004); if (Math.random() < .07) this.puff(a.x - a.vx * t, a.y - a.vy * t, a.z - a.vz * t, rnd(.18, .34), .11, 0, .8); } }
    for (const [id, g] of this.globs) if (!g.seen) { g.mesh.removeFromParent(); g.mesh.geometry.dispose(); this.globs.delete(id); } for (const id of this.known.keys()) if (!live.has(id)) this.known.delete(id); this.draw(dt, eye);
  }
  private draw(dt: number, eye?: THREE.Vector3) {
    const o = this.o; let n = 0;
    for (const d of this.drops) { d.t += dt; if (d.land < 0) { d.v.y -= 9.8 * dt; d.v.multiplyScalar(1 - .5 * dt); d.p.addScaledVector(d.v, dt); const y = surface(d.p.x, d.p.z); if (d.p.y < y + .004) { d.p.y = y + .003; d.land = 0; d.life = d.stain ? 5 : rnd(1.2, 2.6); d.t = 0; d.v.set(0, 0, 0); if (d.stain && Math.random() < .7) this.puff(d.p.x, y + .05, d.p.z, .16, .14, .25, .9); } } else d.land += dt;
      o.position.copy(d.p); if (d.land >= 0) { const k = Math.min(1, d.land * 14), f = Math.max(0, 1 - Math.max(0, d.t / d.life - .6) / .4), w = d.r * (1 + k * .9) * f; o.quaternion.identity(); o.scale.set(w, d.r * (1 - .72 * k) * f, w); } else { const L = d.v.length(), s = 1 + Math.min(1.1, L * .13); this.q.setFromUnitVectors(this.up, L > .01 ? d.v.clone().divideScalar(L) : this.up); o.quaternion.copy(this.q); const w = d.r / Math.sqrt(s); o.scale.set(w, d.r * s, w); } if (eye && d.land < 0) o.scale.multiplyScalar(THREE.MathUtils.smoothstep(d.p.distanceTo(eye), .5, 1.4)); o.updateMatrix(); this.dropM.setMatrixAt(n++, o.matrix); }
    this.drops = this.drops.filter(d => d.t < d.life); this.dropM.count = Math.min(n, DROPS); this.dropM.instanceMatrix.needsUpdate = true;
    // 池子
    n = 0; const I = this.info; for (const p of this.pools) { p.t += dt; const grow = 1 - Math.exp(-p.t * 7), wet = p.t < p.end - 1.6 ? 1 : Math.max(0, (p.end + .4 - p.t) / 2), scar = Math.min(1, p.t / 1.6) * Math.min(1, Math.max(0, (SCAR - p.t) / 7)); o.position.set(p.x, p.y + .012 + n * .0006, p.z); o.quaternion.identity(); o.scale.set(p.r, 1, p.r); o.updateMatrix(); this.poolM.setMatrixAt(n, o.matrix); I.setXYZW(n, p.seed, .25 + .75 * grow, wet, scar); n++;
      if (wet > .05 && dt > 0) { p.fizz += dt * 17 * wet; for (; p.fizz >= 1; p.fizz--) { const q = rnd(0, 6.2832), l = Math.sqrt(Math.random()) * .62 * p.r * grow * (.4 + .6 * wet); if (this.bubbles.length < BUBBLES) this.bubbles.push({ pool: p, x: p.x + Math.cos(q) * l, z: p.z + Math.sin(q) * l, r: Math.pow(Math.random(), 1.8) * .042 + .008, t: 0, life: rnd(.25, .9) }); if (Math.random() < .5) this.puff(p.x + Math.cos(q) * l, p.y + .06, p.z + Math.sin(q) * l, rnd(.3, .8), .20 * wet + .05, rnd(.22, .55), 1.9); } } }
    this.pools = this.pools.filter(p => p.t < SCAR); this.poolM.count = Math.min(n, POOLS); this.poolM.instanceMatrix.needsUpdate = I.needsUpdate = true;
    n = 0; for (const b of this.bubbles) { b.t += dt; const u = Math.min(1, b.t / b.life), s = b.r * Math.sqrt(u); o.position.set(b.x, b.pool.y + .012, b.z); o.quaternion.identity(); o.scale.set(s, s * (.55 + .4 * u), s); o.updateMatrix(); this.bubM.setMatrixAt(n++, o.matrix); if (b.t >= b.life && b.r > .022) for (let i = 0; i < 3; i++) this.drop(b.x, b.pool.y + .03, b.z, rnd(-.5, .5), rnd(.6, 1.5), rnd(-.5, .5), rnd(.003, .006)); }
    this.bubbles = this.bubbles.filter(b => b.t < b.life); this.bubM.count = Math.min(n, BUBBLES); this.bubM.instanceMatrix.needsUpdate = true;
    // 煙：由遠到近
    for (const p of this.puffs) { p.t += dt; p.v.y = damp(p.v.y, .22, 1.2, dt); p.v.x += .10 * dt; p.p.addScaledVector(p.v, dt); } this.puffs = this.puffs.filter(p => p.t < p.life); if (eye) this.puffs.sort((a, b) => b.p.distanceToSquared(eye) - a.p.distanceToSquared(eye));
    n = 0; for (const p of this.puffs) { const u = p.t / p.life; this.sAttr[0].setXYZ(n, p.p.x, p.p.y, p.p.z); this.sAttr[1].setXYZ(n, p.r * (.55 + 1.1 * u), p.a * Math.min(1, u * 6) * (1 - u) ** 1.3, p.r * 40 + u * .6); n++; } this.smoke.geometry.setDrawRange(0, n); for (const a of this.sAttr) a.needsUpdate = true;
  }
  /** 依畫面高度換算煙霧大小 */
  view(px: number, fov: number) { (this.smoke.material as THREE.ShaderMaterial).uniforms.h.value = px / (2 * Math.tan(fov * Math.PI / 360)); }
}
