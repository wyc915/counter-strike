/** 伐木巨漢的手持工具與安全帽。工具座標：握點在原點，鋸片朝 +x、握把上端朝 +y；由 rig.ts 的 gripOf() 固定在右手 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Anatomy, NOISE } from './body';
import { FAR } from './far';
import { weather } from './monsters';
import { gripOf } from './rig';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { smoothstep: ss, lerp } = THREE.MathUtils;
/** 鏈條與排煙共用的時間（秒），由 Creatures 與展示間推進 */
export const engine = { value: 0 };
type Pt = readonly [number, number];
const shape = (p: readonly Pt[]) => new THREE.Shape(p.map(q => new THREE.Vector2(...q)));
/** 圓角外框：轉角以二次曲線帶過 */
function round(p: readonly Pt[], r: number) { const s = new THREE.Shape(), n = p.length, v = p.map(q => new THREE.Vector2(...q)); v.forEach((c, i) => { const a = v[(i + n - 1) % n], b = v[(i + 1) % n], k = (q: THREE.Vector2) => c.clone().lerp(q, Math.min(.48, r / c.distanceTo(q))), x = k(a), y = k(b); if (i) s.lineTo(x.x, x.y); else s.moveTo(x.x, x.y); s.quadraticCurveTo(c.x, c.y, y.x, y.y); }); s.closePath(); return s; }
/** 沿 z 置中擠出 */
const slab = (s: THREE.Shape, d: number, bevel = .004, z = 0) => new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, z - d / 2 + bevel);
const tube = (p: THREE.Vector3[], r: number, n = 40, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, closed, 'catmullrom', .5), n, r, 7, closed);
const flat = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return o; };
const part = (m: THREE.Material, ...g: THREE.BufferGeometry[]) => new THREE.Mesh(mergeGeometries(g.map(flat)), m);
const mat = (color: number, rough: number, metal: number, rust: number, gore: number, scale = 1) => weather(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }), rust, gore, scale);
const inHand = (A: Anatomy, o: THREE.Object3D): [string, THREE.Object3D] => { const G = gripOf(A, 'R'), g = new THREE.Group(); g.add(o); g.position.copy(G.p); g.quaternion.copy(G.q).invert(); g.userData.limb = 1; return ['handR', g]; };

/** 導板：起點、直線長度、半徑 */
const BAR = { x: .335, y: -.012, len: .60, r: .043 }, LOOP = 2 * BAR.len + 2 * Math.PI * BAR.r;
const MOVING = new WeakMap<THREE.BufferGeometry, THREE.Material>(), HALTED = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: .42, metalness: .75 });
/** 電鋸發動或熄火：熄火時鏈條停住、不再冒煙 */
export function ignite(o: THREE.Object3D, on: boolean) { o.traverse(q => { if (q.name === 'thin-smoke') q.visible = on; else if (q.name === 'chain') { const c = q as THREE.Mesh; c.material = on ? MOVING.get(c.geometry)! : HALTED; } }); }
/** 沿著導板走動的鏈條：每一節記下位置，著色器再往前推 */
function chain() {
  const n = 54, pitch = LOOP / n, P: number[] = [], N: number[] = [], S: number[] = [], out: THREE.BufferGeometry[] = [];
  const link = mergeGeometries([new THREE.BoxGeometry(pitch * .86, .011, .008).translate(0, .003, 0), new THREE.BoxGeometry(pitch * .40, .010, .013).translate(-pitch * .1, .008, 0)].map(flat)), tooth = flat(slab(shape([[-.008, .008], [.009, .008], [.011, .024], [-.004, .017]]), .014, 0));
  for (let i = 0; i < n; i++) { const g = (i % 2 ? link : mergeGeometries([link, tooth])).clone(), q = g.attributes.position; for (let j = 0; j < q.count; j++) { S.push(i * pitch + q.getX(j), q.getY(j)); } out.push(g); }
  const g = mergeGeometries(out), p = g.attributes.position, nn = g.attributes.normal; for (let j = 0; j < p.count; j++) { const [o, t, u] = along(S[j * 2]); P.push(o[0] + u[0] * S[j * 2 + 1], o[1] + u[1] * S[j * 2 + 1], p.getZ(j)); N.push(t[0] * nn.getX(j) + u[0] * nn.getY(j), t[1] * nn.getX(j) + u[1] * nn.getY(j), nn.getZ(j)); }
  g.setAttribute('run', new THREE.Float32BufferAttribute(S, 2)); g.setAttribute('flat', nn.clone()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const m = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: .42, metalness: .75 }), f = (x: number) => x.toFixed(5);
  m.onBeforeCompile = s => { s.uniforms.clock = engine; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 run; attribute vec3 flat_; uniform float clock;
    void track(float s,out vec2 o,out vec2 t){ s=mod(s,${f(LOOP)}); const float L=${f(BAR.len)},R=${f(BAR.r)},H=3.14159265*${f(BAR.r)}; float a; if(s<L){ o=vec2(s,R); t=vec2(1.,0.); } else if(s<L+H){ a=(s-L)/R; o=vec2(L+sin(a)*R,cos(a)*R); t=vec2(cos(a),-sin(a)); } else if(s<2.*L+H){ o=vec2(2.*L+H-s,-R); t=vec2(-1.,0.); } else { a=(s-2.*L-H)/R; o=vec2(-sin(a)*R,-cos(a)*R); t=vec2(-cos(a),sin(a)); } o+=vec2(${f(BAR.x)},${f(BAR.y)}); }`)
    .replace('#include <beginnormal_vertex>', 'vec2 kO,kT; track(run.x+clock*7.3,kO,kT); vec2 kN=vec2(-kT.y,kT.x); vec3 objectNormal=vec3(kT*flat_.x+kN*flat_.y,flat_.z);').replace('#include <begin_vertex>', 'vec3 transformed=vec3(kO+kN*run.y,position.z);'); };
  g.setAttribute('flat_', g.attributes.flat); g.deleteAttribute('flat'); m.customProgramCacheKey = () => 'sawchain'; MOVING.set(g, m); FAR.set(g, null); const o = new THREE.Mesh(g, m); o.name = 'chain'; return o;
}
/** 導板外緣上的一點：位置、前進方向、朝外的方向 */
function along(s: number): [Pt, Pt, Pt] {
  const { x, y, len: L, r: R } = BAR, H = Math.PI * R; s = (s % LOOP + LOOP) % LOOP; let o: Pt, t: Pt; if (s < L) { o = [s, R]; t = [1, 0]; } else if (s < L + H) { const a = (s - L) / R; o = [L + Math.sin(a) * R, Math.cos(a) * R]; t = [Math.cos(a), -Math.sin(a)]; } else if (s < 2 * L + H) { o = [2 * L + H - s, -R]; t = [-1, 0]; } else { const a = (s - 2 * L - H) / R; o = [-Math.sin(a) * R, -Math.cos(a) * R]; t = [-Math.cos(a), Math.sin(a)]; }
  return [[o[0] + x, o[1] + y], t, [-t[1], t[0]]];
}
/** 排氣孔冒出的藍白煙，往上飄散 */
function smoke(at: THREE.Vector3) {
  const n = 14, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => at.toArray()).flat(), 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => i / n), 1)); g.boundingSphere = new THREE.Sphere(at.clone(), .8);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { clock: engine }, vertexShader: `attribute float k; uniform float clock; varying float a; varying float s; void main(){ float c=clock*.9+k,i=floor(c)+k*31.; a=fract(c); s=i; vec4 w=modelMatrix*vec4(position,1.); w.xyz+=vec3(sin(i*7.1)*.10,.55,cos(i*5.3)*.10)*a+vec3(sin(a*5.+i),0.,cos(a*4.+i))*.025*a; vec4 p=viewMatrix*w; gl_Position=projectionMatrix*p; gl_PointSize=min(160.,projectionMatrix[1][1]*(.045+.17*a)*520./-p.z); }`,
    fragmentShader: 'varying float a; varying float s; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2., n=.75+.25*sin(q.x*9.+s)*sin(q.y*11.+s*2.); gl_FragColor=vec4(vec3(.20,.205,.215),smoothstep(1.,.1,d)*n*.20*smoothstep(0.,.08,a)*(1.-a)*(1.-a)); }' });
  const p = new THREE.Points(g, m); p.name = 'thin-smoke'; return p;
}
/** 電鋸：後握把、機身、拉繩啟動器、消音器、前把手與護手板、導板 */
export function chainsaw(A: Anatomy) {
  const g = new THREE.Group(), shell = mat(0xb8480f, .5, .05, .30, .75, 1.3), dark = mat(0x1b1b1a, .7, .1, .10, .45, 1.6), steel = mat(0x8d8a82, .38, .7, .42, .95, 1.5), pipe = mat(0x57524a, .55, .6, .9, .2, 2);
  // 後握把：握住的一段在 x=0，上下兩端往前接機身；下方有踏板
  const grip = round([[-.058, -.082], [-.030, -.105], [.155, -.112], [.155, .084], [.020, .078], [-.045, .070]], .022); grip.holes.push(round([[.024, -.062], [.108, -.066], [.108, .048], [.030, .044]], .016) as THREE.Path as never); g.add(part(dark, slab(grip, .040, .009), slab(round([[.026, -.034], [.044, -.030], [.040, .014], [.026, .018]], .006), .012, .002), new THREE.BoxGeometry(.15, .010, .075).translate(.040, -.108, 0)));
  // 機身
  g.add(part(shell, slab(round([[.110, -.062], [.330, -.070], [.350, -.030], [.342, .052], [.250, .094], [.128, .098], [.104, .050]], .024), .148, .014), slab(round([[.120, .070], [.232, .080], [.224, .128], [.140, .126]], .020), .104, .012), new THREE.CylinderGeometry(.060, .066, .022, 32).rotateX(Math.PI / 2).translate(.212, .008, .082)));
  g.add(part(dark, slab(round([[.102, -.122], [.345, -.118], [.352, -.060], [.100, -.052]], .014), .160, .008), new THREE.CylinderGeometry(.020, .020, .022, 16).translate(.150, .134, .012), new THREE.CylinderGeometry(.021, .023, .020, 18).rotateX(Math.PI / 2).translate(.145, -.082, .086), new THREE.CylinderGeometry(.024, .024, .018, 18).rotateX(Math.PI / 2).translate(.306, -.082, .084), ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2; return new THREE.BoxGeometry(.030, .006, .006).rotateZ(a).translate(.212 + Math.cos(a) * .036, .008 + Math.sin(a) * .036, .094); }), new THREE.TorusGeometry(.055, .003, 5, 24).translate(.212, .008, .094), ...Array.from({ length: 5 }, (_, i) => new THREE.BoxGeometry(.004, .034, .110).rotateZ(-.12).translate(.262 + i * .013, .086 - i * .006, 0))));
  // 拉繩把手、消音器、離合器蓋（鏈條側）
  g.add(part(dark, new THREE.CapsuleGeometry(.0075, .045, 4, 10).rotateZ(.5).translate(.246, .066, .100)), part(pipe, slab(round([[.336, .010], [.392, .004], [.392, .070], [.340, .078]], .010), .085, .006, .02), new THREE.CylinderGeometry(.010, .012, .024, 12).rotateZ(-1.2).translate(.398, .054, .040), ...[.018, .034, .05].map(y => new THREE.BoxGeometry(.003, .005, .060).translate(.394, y, .015))));
  g.add(part(shell, slab(round([[.200, -.066], [.372, -.060], [.380, .022], [.230, .050], [.196, .010]], .020), .022, .006, -.082)), part(steel, ...[[.262, -.012], [.316, -.012]].map(([x, y]) => new THREE.CylinderGeometry(.009, .009, .010, 6).rotateX(Math.PI / 2).translate(x, y, -.096)), slab(shape([[.352, -.075], [.372, -.078], [.396, -.064], [.374, -.050], [.374, -.040], [.398, -.026], [.374, -.010], [.374, 0], [.398, .014], [.352, .026]]), .006, .001, -.040)));
  // 前把手（繞過機身上方）與護手板
  g.add(part(dark, tube([V(.190, -.105, .092), V(.178, -.02, .108), V(.170, .10, .104), V(.170, .150, .060), V(.170, .153, 0), V(.172, .146, -.066), V(.186, .08, -.104), V(.210, 0, -.100)], .0125, 44)), part(shell, slab(round([[.240, .060], [.262, .058], [.246, .150], [.262, .196], [.248, .200], [.228, .150]], .006), .150, .003)));
  // 導板（鏈條在右側，與機身中線錯開）
  const { x, y, len, r } = BAR, b = new THREE.Shape(); b.moveTo(x - .05, y + r - .004); b.lineTo(x + len, y + r - .004); b.absarc(x + len, y, r - .004, Math.PI / 2, -Math.PI / 2, true); b.lineTo(x - .05, y - r + .004); b.closePath(); const bar = part(steel, slab(b, .0062, .001)), c = chain(); for (const o of [bar, c]) o.position.z = -.046; g.add(bar, c, part(dark, new THREE.CylinderGeometry(.010, .010, .0075, 14).rotateX(Math.PI / 2).translate(x + len, y, -.046)));
  g.add(smoke(V(.41, .06, .044))); return inHand(A, g);
}
/** 鋸木刀：一公尺長的寬鋸片，木握把以鉚釘固定 */
export function handsaw(A: Anatomy) {
  const g = new THREE.Group(), blade = mat(0x86837b, .42, .72, .62, 1.25, 1.1), edge = mat(0xb4b0a5, .30, .85, .12, .9, 2), wood = mat(0x4c311b, .8, 0, 0, .55, 1.4), brass = mat(0x8a7038, .4, .8, .3, .2, 3), X0 = .062, X1 = 1.05, low = (x: number) => -.118 + .050 * ss(x, .1, 1.05) - .012 * Math.sin((x - X0) / (X1 - X0) * Math.PI), top = (x: number) => .078 - .046 * (x - X0) + .010 * Math.sin(x * 3);
  const back: Pt[] = Array.from({ length: 20 }, (_, i) => { const x = lerp(X0, X1 - .05, i / 19); return [x, top(x)] as const; }), n = 26, w = (X1 - .02 - .13) / n, cut: Pt[] = [], tip: THREE.BufferGeometry[] = [];
  // 齒：兩大齒之間留一個深溝，缺了幾顆
  for (let i = n - 1; i >= 0; i--) { const x = .13 + i * w, y = low(x + w / 2), miss = i === 7 || i === 18, h = miss ? .010 : i % 4 === 3 ? .022 : .034; cut.push([x + w * .96, y + .006], [x + w * (i % 2 ? .62 : .40), y - h], [x + w * .06, y + .006]); if (!miss) tip.push(slab(shape([[x + w * .80, y - h * .28], [x + w * (i % 2 ? .62 : .40), y - h - .0015], [x + w * .20, y - h * .28]]), .0058, 0)); }
  g.add(part(blade, slab(shape([...back, [X1, top(X1) - .022], [X1 + .004, low(X1) + .004], ...cut, [.125, low(.125) + .004], [X0, low(X0) + .012]]), .0042, .0008)), part(edge, ...tip));
  // 封閉式木握把：前方兩片夾住鋸片
  const h = round([[-.052, -.092], [-.024, -.122], [.060, -.112], [.150, -.100], [.176, -.040], [.160, .040], [.120, .088], [.030, .098], [-.020, .118], [-.050, .092], [-.030, .040], [-.034, -.040]], .020); h.holes.push(round([[.024, -.074], [.070, -.076], [.078, .050], [.026, .056]], .018) as THREE.Path as never); g.add(part(wood, slab(h, .034, .010)), part(brass, ...([[.112, -.066], [.136, -.012], [.118, .046]] as const).flatMap(([x, y]) => [new THREE.CylinderGeometry(.009, .009, .040, 14).rotateX(Math.PI / 2).translate(x, y, 0)])));
  // 握把上纏的破布
  g.add(part(mat(0x5a4c38, .95, 0, 0, 1, 2), ...[-.030, -.012, .008, .026].map((y, i) => new THREE.TorusGeometry(.0235, .0075, 8, 20).scale(1, .86, 1).rotateX(Math.PI / 2 + (i % 2 ? .16 : -.12)).translate(-.006, y, 0)))); return inHand(A, g);
}

/** 伐木安全帽：帽殼、抗噪耳罩、放下的網狀面罩 */
export function forestry(A: Anatomy): [string, THREE.Object3D] {
  const g = new THREE.Group(), c = V(0, A.eye.y + .044, .066), R = V(.108, .106, .138), shell = mat(0x9c5614, .5, 0, 0, .8, 1.1), dark = new THREE.MeshStandardMaterial({ color: 0x141413, roughness: .7 }), on = (a: number, t: number, k: number) => V(Math.sin(a) * Math.pow(Math.sin(t), .85) * (R.x + k), Math.pow(Math.max(0, Math.cos(t)), .85) * (R.y + k), Math.cos(a) * Math.pow(Math.sin(t), .85) * (R.z + k));
  const sheet = (at: (a: number, v: number) => THREE.Vector3, U: number, W: number, a0: number, a1: number) => { const P: number[] = [], I: number[] = [], T: number[] = []; for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { P.push(...at(lerp(a0, a1, i / U), j / W).toArray()); T.push(i / U, j / W); if (i < U && j < W) { const o = j * (U + 1) + i; I.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); o.setIndex(I); o.computeVertexNormals(); return o; };
  shell.side = dark.side = THREE.DoubleSide; const rib = (a: number, t: number) => { const x = Math.sin(a) * Math.sin(t); return [-.38, 0, .38].reduce((k, q) => k + .0055 * Math.exp(-(((x - q) / .09) ** 2)), 0) * ss(t, 1.35, .9); };
  g.add(new THREE.Mesh(sheet((a, v) => on(a, v * Math.PI / 2, rib(a, v * Math.PI / 2)), 60, 16, 0, Math.PI * 2), shell), new THREE.Mesh(sheet((a, v) => { const f = Math.pow(Math.max(0, Math.cos(a)), 1.5); return on(a, Math.PI / 2, .002).add(V(Math.sin(a) * .010 * v, -.006 - .012 * v * v, Math.cos(a) * (.010 + .040 * f) * v)); }, 60, 3, 0, Math.PI * 2), shell), part(dark, new THREE.TorusGeometry(1, .045, 5, 48).rotateX(Math.PI / 2).scale(R.x - .003, .10, R.z - .003).translate(0, -.004, 0)));
  for (const s of [-1, 1]) { // 耳罩與懸臂
    const cup = new THREE.CapsuleGeometry(.031, .026, 5, 16).scale(.55, 1, 1).translate(s * (R.x + .012), -.066, -.022), pad = new THREE.CapsuleGeometry(.035, .026, 5, 16).scale(.34, 1, 1).translate(s * (R.x - .008), -.066, -.022); g.add(part(shell, cup), part(dark, pad, tube([V(s * (R.x + .010), .012, -.004), V(s * (R.x + .030), -.018, -.006), V(s * (R.x + .030), -.066, -.022)], .0045, 16), new THREE.CylinderGeometry(.015, .015, .012, 18).rotateZ(Math.PI / 2).translate(s * (R.x + .006), .006, .040)));
  }
  // 網罩：外框是實心，中間為細網；一角被扯破
  const face = (a: number, v: number) => { const r = 1 + .05 * Math.sin(v * Math.PI); return V(Math.sin(a) * (R.x + .020) * r, .002 - .170 * v, Math.cos(a) * (R.z + .030) * r - .020 * v * v); }, W = 1.12, m = new THREE.MeshStandardMaterial({ color: 0x10100f, roughness: .6, metalness: .4, side: THREE.DoubleSide, transparent: true });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vG; ${NOISE}`).replace('#include <map_fragment>', 'vec2 q=vG*vec2(92.,58.),w=fwidth(q),l=smoothstep(.34-w,.34+w,abs(fract(q)-.5)*1.+.0); float k=mix(max(l.x,l.y),.52,smoothstep(.35,.9,max(w.x,w.y))); float t=length((vG-vec2(.80,.98))*vec2(1.5,1.))+.05*sin(vG.x*70.)+.04*sin(vG.y*53.+vG.x*31.); if(t<.30) discard; k=mix(1.,k,smoothstep(.0,.03,t-.30)); diffuseColor.a*=k; float b=sm(.57,.61,fbm(vec3(vG*vec2(9.,5.),2.))*.7+fbm(vec3(vG*vec2(46.,30.),5.))*.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.007,.005),b); diffuseColor.a=max(diffuseColor.a,b*.9);'); };
  m.customProgramCacheKey = () => 'visor'; const net = new THREE.Mesh(sheet(face, 28, 10, -W, W), m), rim = Array.from({ length: 61 }, (_, i) => { const t = i / 60 * 4, k = Math.floor(t), f = t - k; return k === 0 ? face(lerp(-W, W, f), 0) : k === 1 ? face(W, f * .72) : k === 2 ? face(lerp(W, -W, f), f < .30 ? .72 + .28 * ss(f, 0, .3) : 1) : k === 3 ? face(-W, 1 - f) : face(-W, 0); }); net.name = 'thin-visor'; /* 不投影：網子透光 */ g.add(net, part(dark, tube(rim, .0042, 110, true)));
  g.position.copy(c).sub(A.at('head')); g.rotation.set(-.05, 0, .045); return ['head', g];
}
