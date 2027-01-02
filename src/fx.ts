import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 開火特效：槍口焰、火星、硝煙與彈殼。著色器只有三支，所有槍共用。 */
const V = () => new THREE.Vector3(), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** 加色混合但不動 alpha：場景緩衝的 alpha 記錄濕地，不能被蓋掉 */
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

/** 可無縫拼接的碎形雜訊，火焰與煙共用 */
let nz: THREE.DataTexture | null = null;
function noiseTex() {
  if (nz) return nz; const N = 128, d = new Uint8Array(N * N * 4); let k = 7; const R = () => (k = k * 16807 % 2147483647) / 2147483647;
  for (let c = 0; c < 2; c++) { const f = new Float32Array(N * N); let amp = .5; for (let o = 4; o <= 64; o *= 2, amp *= .55) { const g = Float32Array.from({ length: o * o }, R); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * o / N, v = y * o / N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p: number, r: number) => g[(r % o) * o + p % o]; f[y * N + x] += amp * ((q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t); } }
    let lo = 9, hi = -9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < N * N; i++) d[i * 4 + c] = (f[i] - lo) / (hi - lo) * 255; }
  nz = new THREE.DataTexture(d, N, N); nz.wrapS = nz.wrapT = THREE.RepeatWrapping; nz.minFilter = nz.magFilter = THREE.LinearFilter; nz.needsUpdate = true; return nz;
}

// ── 槍口焰 ──
interface Jet { axis: [number, number, number]; len: number; wide: number }
interface Muzzle { /** 正面火球半徑（m） */ size: number; /** 火舌數，消焰器的開槽數；0 為不規則火球 */ petals: number; /** 偏離槍管軸線：斜切制退器把燃氣導向上方 */ lift?: [number, number]; jets: Jet[]; sparks: number; smoke: number }
/** 座標為槍身座標：+x 槍口、+y 上、+z 右 */
const F: [number, number, number] = [1, 0, 0];
export const MUZZLE: Record<string, Muzzle> = {
  glock17: { size: .155, petals: 0, jets: [{ axis: F, len: .20, wide: .055 }], sparks: 9, smoke: .5 },
  mp5a3: { size: .150, petals: 3, jets: [{ axis: F, len: .20, wide: .05 }], sparks: 8, smoke: .4 },
  m4a1: { size: .215, petals: 5, jets: [{ axis: F, len: .30, wide: .07 }], sparks: 13, smoke: .6 },
  m249: { size: .240, petals: 5, jets: [{ axis: F, len: .36, wide: .08 }], sparks: 13, smoke: .6 },
  akm: { size: .270, petals: 0, lift: [.05, .16], jets: [{ axis: F, len: .34, wide: .09 }, { axis: [.55, .75, .30], len: .24, wide: .08 }], sparks: 20, smoke: .8 },
  deagle: { size: .280, petals: 0, lift: [0, .06], jets: [{ axis: F, len: .42, wide: .10 }], sparks: 24, smoke: 1 },
  rem870: { size: .350, petals: 0, jets: [{ axis: F, len: .70, wide: .15 }], sparks: 44, smoke: 1.5 },
  scarl: { size: .235, petals: 4, jets: [{ axis: F, len: .30, wide: .07 }], sparks: 12, smoke: .6 },
  aug: { size: .190, petals: 3, jets: [{ axis: F, len: .26, wide: .06 }], sparks: 10, smoke: .5 },
  groza: { size: .310, petals: 0, jets: [{ axis: F, len: .44, wide: .11 }], sparks: 26, smoke: .9 },
  m10: { size: .165, petals: 0, jets: [{ axis: F, len: .22, wide: .055 }], sparks: 12, smoke: .8 },
  p90: { size: .165, petals: 4, jets: [{ axis: F, len: .20, wide: .05 }], sparks: 8, smoke: .35 },
  f2000: { size: .205, petals: 5, jets: [{ axis: F, len: .28, wide: .065 }], sparks: 12, smoke: .55 },
  stakeout: { size: .390, petals: 0, jets: [{ axis: F, len: .82, wide: .18 }], sparks: 56, smoke: 1.7 },
  vector: { size: .175, petals: 0, jets: [{ axis: F, len: .22, wide: .06 }], sparks: 9, smoke: .5 },
  kar98k: { size: .290, petals: 0, jets: [{ axis: F, len: .46, wide: .10 }], sparks: 24, smoke: 1.1 },
  awm: { size: .290, petals: 0, jets: [{ axis: F, len: .45, wide: .11 }, { axis: [-.35, .10, 1], len: .58, wide: .15 }, { axis: [-.35, .10, -1], len: .58, wide: .15 }], sparks: 30, smoke: 1.5 },
  mg3: { size: .270, petals: 4, jets: [{ axis: F, len: .40, wide: .09 }], sparks: 16, smoke: .7 },
  m82a1: { size: .330, petals: 0, jets: [{ axis: F, len: .55, wide: .14 }, { axis: [-.45, .10, 1], len: .74, wide: .19 }, { axis: [-.45, .10, -1], len: .74, wide: .19 }], sparks: 40, smoke: 2 },
};
const LIFE = .056, QUAD = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)).setIndex([0, 1, 2, 0, 2, 3]);
/** 一片火焰：axis 為零時永遠面向鏡頭，否則沿該軸伸展並繞軸轉向鏡頭 */
export function flame() {
  const m = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { nz: { value: noiseTex() }, a: { value: 0 }, s: { value: 0 }, pet: { value: 0 }, lift: { value: new THREE.Vector2() }, ax: { value: V() }, dim: { value: new THREE.Vector2(.2, .2) } },
    vertexShader: `uniform vec3 ax; uniform vec2 dim; varying vec2 u; void main(){ u=position.xy; vec4 o=modelViewMatrix*vec4(0.,0.,0.,1.);
      if(dot(ax,ax)>0.){ vec3 d=normalize((modelViewMatrix*vec4(ax,0.)).xyz),c=cross(d,normalize(-o.xyz)); c/=max(length(c),.02); o.xyz+=d*(u.x*.5+.5)*dim.x+c*u.y*dim.y; } else o.xy+=u*dim; gl_Position=projectionMatrix*o; }`,
    fragmentShader: `uniform sampler2D nz; uniform float a,s,pet; uniform vec2 lift; uniform vec3 ax; varying vec2 u;
      void main(){ float h,g=0.; vec2 sd=vec2(s,s*1.7);
        if(dot(ax,ax)>0.){ float x=u.x*.5+.5; vec2 n=texture2D(nz,vec2(x*.30-s,u.y*.16+s)).rg,m=texture2D(nz,vec2(x*.8+s,u.y*.45)).rg; float w=(.20+1.5*x*(1.-x)*(.45+n.g))*(.6+.4*a); h=smoothstep(w,0.,abs(u.y+(n.r-.5)*1.1*x))*smoothstep(1.,.30,x+(m.r-.5)*.7)*smoothstep(0.,.05,x); h*=smoothstep(.20,.80,m.g+h*.66); }
        else { vec2 p=u-lift; float r=length(p),t=atan(p.y,p.x); vec2 n=texture2D(nz,p*.17+sd).rg,m=texture2D(nz,p*.48-sd).rg; float st=pet>0.?pow(abs(cos(t*pet*.5+s*6.3)),5.):.35; float k=(.24+.46*st*(.45+m.r)+.50*(n.r-.42))*(.65+.35*a); h=smoothstep(max(k,.05),0.,r); h*=smoothstep(.22,.78,m.g+h*.72); h*=smoothstep(1.,.72,max(abs(u.x),abs(u.y))); g=exp(-length(u)*4.4)*smoothstep(1.,.55,length(u)); }
        float d=h*h; vec3 q=vec3(1.,.24,.04)*h*.95+vec3(.35,.46,.10)*d+vec3(.10,.34,.55)*d*d*h*1.5+vec3(1.,.40,.11)*g*.42; gl_FragColor=vec4(q*a,0.); }` }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
export class MuzzleFx {
  readonly root = new THREE.Group(); private parts = Array.from({ length: 4 }, flame); private t = 9; private kind: Muzzle = MUZZLE.m4a1; private k = 1; private warm = 2;
  constructor() { this.root.add(...this.parts); }
  get spec() { return this.kind; }
  use(id: string) { const M = this.kind = MUZZLE[id] ?? MUZZLE.m4a1; this.t = 9; this.warm = 2; this.parts.forEach((p, i) => { const q = (p.material as THREE.ShaderMaterial).uniforms, j = M.jets[i - 1]; q.pet.value = M.petals; q.lift.value.set(...(M.lift ?? [0, 0])); if (j) q.ax.value.set(...j.axis); else q.ax.value.set(0, 0, 0); p.userData.on = !i || !!j; }); }
  fire() { this.t = 0; this.k = rnd(.78, 1.18); for (const p of this.parts) (p.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 7; }
  /** 回傳亮度 0–1，供光源使用；ads 時縮小以免蓋住目標 */
  update(dt: number, ads: number) {
    const f = this.t < .016 ? 1 : Math.max(0, 1 - (this.t - .016) / (LIFE - .016)) ** 1.4, k = this.k * (1 + this.t * 6) * (1 - ads * .42); this.t += dt; const on = f > 0 || this.warm-- > 0;
    this.parts.forEach((p, i) => { p.visible = on && p.userData.on; const q = (p.material as THREE.ShaderMaterial).uniforms, j = this.kind.jets[i - 1]; q.a.value = f * (1 - ads * .25); if (j) q.dim.value.set(j.len * k, j.wide * k); else q.dim.value.setScalar(this.kind.size * k * 1.35); }); return f;
  }
}

// ── 火星 ──
interface Spark { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; w: number; drag: number; c: THREE.Color }
/** 燃燒的火藥粒與金屬屑：每顆是一條沿速度方向拉長的光痕，隨溫度由白轉橙轉紅 */
export class Sparks {
  readonly mesh: THREE.Mesh; private live: Spark[] = []; private pos: THREE.BufferAttribute; private col: THREE.BufferAttribute; private uv: THREE.BufferAttribute;
  constructor(private max = 160, private gain = 1) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    const at = (n: number) => { const a = new THREE.BufferAttribute(new Float32Array(max * 4 * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }; this.pos = at(3); this.col = at(3); this.uv = at(2); for (let i = 0; i < max; i++) this.uv.array.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8);
    g.setAttribute('position', this.pos).setAttribute('color', this.col).setAttribute('uv', this.uv).setIndex(idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, vertexShader: 'attribute vec3 color; varying vec3 c; varying vec2 u; void main(){u=uv;c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 c; varying vec2 u; void main(){ float e=1.-u.y*u.y; gl_FragColor=vec4(c*e*e*mix(.12,1.,u.x*u.x),0.); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  /** cone：0 為筆直、1 約 45°；speed 為最高初速 */
  burst(p: THREE.Vector3, dir: THREE.Vector3, n: number, speed: number, cone: number, life: number, w: number, heat = 1, drag = 5) {
    for (let i = 0; i < n; i++) { if (this.live.length >= this.max) this.live.shift(); const j = V().set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(cone), q = Math.random(); this.live.push({ p: p.clone(), v: dir.clone().add(j).normalize().multiplyScalar(speed * (.15 + .85 * q * q)), t: 0, life: life * rnd(.35, 1), w: w * rnd(.6, 1.2), drag, c: new THREE.Color(1, rnd(.62, .85), rnd(.25, .55)).multiplyScalar(heat * this.gain * rnd(.6, 1.4)) }); }
  }
  update(dt: number, eye: THREE.Vector3, floor = -1e9) {
    if (!this.live.length) { this.mesh.geometry.setDrawRange(0, 0); return; } const tail = V(), side = V(), P = this.pos.array as Float32Array, C = this.col.array as Float32Array; let i = 0;
    this.live = this.live.filter(s => (s.t += dt) < s.life);
    for (const s of this.live) {
      s.v.multiplyScalar(Math.exp(-s.drag * dt)); s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < floor) { s.p.y = floor; s.v.y *= -.45; s.v.x *= .7; s.v.z *= .7; }
      const k = 1 - s.t / s.life, L = Math.min(.016, s.t) + .002; tail.copy(s.p).addScaledVector(s.v, -L); side.copy(s.p).sub(eye); const far = side.length(); side.cross(s.v).normalize().multiplyScalar(s.w * Math.max(1, far * .22)); if (s.v.lengthSq() < .01) side.set(s.w, 0, 0);
      P.set([tail.x - side.x, tail.y - side.y, tail.z - side.z, tail.x + side.x, tail.y + side.y, tail.z + side.z, s.p.x - side.x, s.p.y - side.y, s.p.z - side.z, s.p.x + side.x, s.p.y + side.y, s.p.z + side.z], i * 12);
      const h = Math.min(1, k * 1.8), r = s.c.r * h, g = s.c.g * h * h, b = s.c.b * h * h * h; for (let q = 0; q < 4; q++) C.set([r, g, b], i * 12 + q * 3); i++;
    }
    this.pos.needsUpdate = this.col.needsUpdate = true; this.mesh.geometry.setDrawRange(0, i * 6);
  }
}

// ── 硝煙 ──
/** 會翻騰擴散的煙團；hot 為剛離開槍口時被火光映亮的程度 */
export class Smoke {
  readonly root = new THREE.Group(); private list: { m: THREE.Mesh; v: THREE.Vector3; t: number; life: number; size: number; grow: number; a: number; hot: number; c: THREE.Color }[] = []; private i = 0;
  constructor(n: number) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { nz: { value: noiseTex() }, a: { value: 0 }, k: { value: .1 }, t: { value: 0 }, s: { value: Math.random() * 9 }, c: { value: new THREE.Color() } },
    vertexShader: 'uniform float k,s; varying vec2 u; void main(){ u=position.xy; vec4 o=modelViewMatrix*vec4(0.,0.,0.,1.); float a=cos(s*7.),b=sin(s*7.); o.xy+=mat2(a,b,-b,a)*u*k; gl_Position=projectionMatrix*o; }',
    fragmentShader: 'uniform sampler2D nz; uniform float a,s,t; uniform vec3 c; varying vec2 u; void main(){ vec2 n=texture2D(nz,u*.17+s+t*.05).rg,m=texture2D(nz,u*.42-s+(n-.5)*.25).rg; float r=length(u)+(n.r-.5)*.7; float d=smoothstep(.95,.10,r)*smoothstep(.18,.85,m.g*.7+n.g*.5); gl_FragColor=vec4(c*(.78+.4*m.r),d*a); }' })); m.visible = m.frustumCulled = false; m.renderOrder = 4; this.root.add(m); this.list.push({ m, v: V(), t: 9, life: 1, size: 1, grow: 1, a: 1, hot: 0, c: new THREE.Color() }); } this.add(V(), new THREE.Color(), .01, V(), 0, 1e9); /* 留一團看不見的煙，讓著色器在進場時就編好 */ }
  add(p: THREE.Vector3, c: THREE.Color, size: number, v: THREE.Vector3, a = .7, life = .9, grow = 2.2, hot = 0) { const s = this.list[this.i++ % this.list.length]; s.m.position.copy(p); s.v.copy(v); s.c.copy(c); Object.assign(s, { t: 0, life: life * rnd(.8, 1.2), size: size * rnd(.8, 1.2), grow, a, hot }); (s.m.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 9; s.m.visible = true; }
  update(dt: number) { for (const s of this.list) { if (!s.m.visible) continue; s.t += dt; const k = s.t / s.life; if (k >= 1) { s.m.visible = false; continue; } s.v.multiplyScalar(Math.exp(-3.2 * dt)); s.v.y += .22 * dt; s.m.position.addScaledVector(s.v, dt); const q = (s.m.material as THREE.ShaderMaterial).uniforms, h = s.hot * Math.exp(-s.t * 26); q.k.value = s.size * .5 * (1 + s.grow * Math.sqrt(k)); q.t.value = s.t; q.a.value = s.a * (1 - k) ** 1.5; (q.c.value as THREE.Color).setRGB(s.c.r + h, s.c.g + h * .45, s.c.b + h * .14); } }
}

// ── 爆炸 ──
/** 膿囊爆炸：一瞬間的火光，隨後是翻滾的血霧與濃煙 */
export class Blast {
  readonly root = new THREE.Group(); readonly at = V(); private fire = [flame(), flame()]; private smoke = new Smoke(22); private t = 9;
  constructor() { this.root.add(...this.fire, this.smoke.root); this.fire.forEach(f => { f.visible = false; }); }
  go(p: THREE.Vector3, ambient: number) {
    this.at.copy(p); this.t = 0; this.fire.forEach((f, i) => { f.position.copy(p); f.position.y += i * .25; (f.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 7; });
    const c = (h: number) => new THREE.Color(h).multiplyScalar(Math.max(.35, ambient)), d = V();
    for (let i = 0; i < 6; i++) this.smoke.add(d.copy(p).add(V().set(rnd(-.4, .4), rnd(-.5, .4), rnd(-.4, .4))), c(0x3a312c), 1.7, V().set(rnd(-1.4, 1.4), rnd(.6, 1.6), rnd(-1.4, 1.4)), .95, 3.0, 1.5, .5);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + rnd(-.3, .3), v = V().set(Math.cos(a), rnd(-.1, .9), Math.sin(a)); this.smoke.add(d.copy(p).addScaledVector(v, .3), c(i % 3 ? 0x8a0f08 : 0xa03a18), rnd(.7, 1.2), v.clone().multiplyScalar(rnd(3.5, 6.5)), 1, 1.5, 1.9, i % 3 ? .8 : 3); }
  }
  /** 回傳火光亮度 0–1 */
  update(dt: number) { this.smoke.update(dt); this.t += dt; const k = Math.max(0, 1 - this.t / .16); this.fire.forEach((f, i) => { f.visible = k > 0; const q = (f.material as THREE.ShaderMaterial).uniforms; q.a.value = 7 * k * k; q.dim.value.setScalar((i ? 1.3 : 2.1) * (.55 + this.t * 5)); }); return k * k; }
}

// ── 彈殼 ──
interface Case { p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3; t: number; k: number; still: boolean; hits: number }
interface Kind { mesh: THREE.InstancedMesh; r: number; snd: string; list: Case[]; i: number }
export interface Place { /** 地面高度 */ floor(x: number, z: number, y: number): number; /** 撞到牆或車時的法線 */ wall(p: THREE.Vector3, d: THREE.Vector3): THREE.Vector3 | null; land(kind: string, p: THREE.Vector3, v: number): void }
/** 世界中的彈殼：每種口徑一個實體化網格，落地後留在原處直到被新的取代 */
export class Casings {
  readonly root = new THREE.Group(); private kinds = new Map<string, Kind>(); private mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .55, roughness: .34 }); private o = new THREE.Object3D();
  constructor(private cap = 110) { this.add('_', new THREE.BoxGeometry(.001, .001, .001), 0, ''); } // 先放一個，讓著色器在載入時就編好
  private add(id: string, g: THREE.BufferGeometry, r: number, snd: string) { if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); const mesh = new THREE.InstancedMesh(g, this.mat, this.cap); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(mesh); const k: Kind = { mesh, r, snd, list: [], i: 0 }; this.kinds.set(id, k); return k; }
  /** 由槍的空彈殼模型（mm）建立一種彈殼；r 為半徑（m） */
  define(id: string, make: () => THREE.Object3D, snd: string) {
    if (this.kinds.has(id)) return; const o = make(), gs: THREE.BufferGeometry[] = []; o.updateMatrixWorld(true);
    o.traverse(m => { if (!(m instanceof THREE.Mesh)) return; const g = (m.geometry as THREE.BufferGeometry).index ? m.geometry.toNonIndexed() : m.geometry.clone(), c = (m.material as THREE.MeshStandardMaterial).color, n = g.attributes.position.count, a = new Float32Array(n * 3); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.applyMatrix4(m.matrixWorld); gs.push(g); });
    const g = mergeGeometries(gs)!; g.scale(.001, .001, .001); g.computeBoundingBox(); const b = g.boundingBox!, c = b.getCenter(V()), s = b.getSize(V()); g.translate(-c.x, -c.y, -c.z); this.add(id, g, Math.min(s.y, s.z) / 2, snd);
  }
  spawn(id: string, p: THREE.Vector3, q: THREE.Quaternion, v: THREE.Vector3, w: THREE.Vector3, k: number) { const K = this.kinds.get(id); if (!K) return; const c: Case = { p: p.clone(), q: q.clone(), v: v.clone(), w: w.clone(), t: 0, k, still: false, hits: 0 }; K.list[K.i % this.cap] = c; K.i++; K.mesh.count = K.list.length; }
  clear() { for (const k of this.kinds.values()) { k.list = []; k.i = 0; k.mesh.count = 0; } }
  update(dt: number, at: Place) {
    const o = this.o, step = V(), dq = new THREE.Quaternion();
    for (const K of this.kinds.values()) { let dirty = false;
      K.list.forEach((c, i) => { if (c.still) return; dirty = true; c.t += dt; c.v.y -= 9.81 * dt; step.copy(c.v).multiplyScalar(dt); const n = at.wall(c.p, step); if (n) { c.v.addScaledVector(n, -1.45 * c.v.dot(n)); c.w.multiplyScalar(-.6); } else c.p.add(step);
        const a = c.w.length(); if (a > .01) c.q.premultiply(dq.setFromAxisAngle(step.copy(c.w).divideScalar(a), a * dt)); const fl = at.floor(c.p.x, c.p.z, c.p.y) + K.r;
        if (c.p.y < fl) { const hit = -c.v.y; c.p.y = fl; if (!c.hits++) at.land(K.snd, c.p, Math.min(1, hit / 4)); c.v.y = hit * .34; c.v.x *= .55; c.v.z *= .55; c.w.set(c.w.x * .5 + rnd(-5, 5), c.w.y * .5 + rnd(-6, 6), c.w.z * .5 + rnd(-5, 5));
          if (hit < .75) { c.still = true; const f = step.set(1, 0, 0).applyQuaternion(c.q); c.q.setFromAxisAngle(V().set(0, 1, 0), Math.atan2(-f.z, f.x)).multiply(dq.setFromAxisAngle(V().set(1, 0, 0), Math.random() * 6.28)); } }
        const e = Math.min(1, c.t / .25); o.position.copy(c.p); o.quaternion.copy(c.q); o.scale.setScalar(c.k + (1 - c.k) * e); o.updateMatrix(); K.mesh.setMatrixAt(i, o.matrix); });
      if (dirty) K.mesh.instanceMatrix.needsUpdate = true; }
  }
}
/** 拋殼方向（m/s，鏡頭座標：右、上、後）與彈殼種類。M10 退殼時六發一起掉；P90 與 Stakeout 往下掉，F2000 由右前方送出。AKM 往右前方用力拋，MP5 抓殼鉤也偏前，M4 往右後，M249 由右下方掉出 */
export const EJECT: Record<string, { v: [number, number, number]; spin: number; snd: string; gas: number }> = {
  glock17: { v: [2.1, 1.9, .9], spin: 30, snd: 'brass.small', gas: .5 }, mp5a3: { v: [3.3, 1.2, -.7], spin: 34, snd: 'brass.small', gas: .5 }, m4a1: { v: [2.9, 1.2, .9], spin: 32, snd: 'brass.rifle', gas: .8 },
  akm: { v: [3.7, 1.5, -1.5], spin: 38, snd: 'brass.steel', gas: .9 }, deagle: { v: [1.3, 2.5, 1.0], spin: 24, snd: 'brass.rifle', gas: .8 }, rem870: { v: [1.9, .9, .4], spin: 13, snd: 'brass.hull', gas: 1 },
  m249: { v: [2.5, -.3, -.4], spin: 34, snd: 'brass.rifle', gas: .7 }, m82a1: { v: [2.7, 1.5, 1.0], spin: 15, snd: 'brass.big', gas: 2 },
  scarl: { v: [3.0, 1.0, .5], spin: 32, snd: 'brass.rifle', gas: .7 }, aug: { v: [3.1, .8, -.3], spin: 32, snd: 'brass.rifle', gas: .7 }, groza: { v: [3.5, 1.3, -1.0], spin: 38, snd: 'brass.steel', gas: .9 },
  m10: { v: [-.25, -.35, .85], spin: 7, snd: 'brass.small', gas: .3 }, p90: { v: [.25, -2.2, .3], spin: 26, snd: 'brass.small', gas: .5 }, stakeout: { v: [.35, -1.9, .35], spin: 10, snd: 'brass.hull', gas: 1 },
  f2000: { v: [1.5, .5, -2.4], spin: 20, snd: 'brass.rifle', gas: .4 }, vector: { v: [2.6, .9, -.2], spin: 30, snd: 'brass.small', gas: .5 }, kar98k: { v: [1.5, 1.7, .7], spin: 17, snd: 'brass.rifle', gas: .8 }, awm: { v: [1.6, 1.4, .7], spin: 14, snd: 'brass.big', gas: 1 }, mg3: { v: [1.2, -2.4, -.3], spin: 34, snd: 'brass.rifle', gas: .7 },
};
