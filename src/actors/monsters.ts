import type { Look, Surf } from './skins';
import { noise3 } from './skins';
import { type Anatomy, NOISE } from './body';
import type { Model } from './imported';
import { BEASTS } from './beasts';
import { chainsaw, forestry, handsaw } from './tools';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ss = THREE.MathUtils.smoothstep;
/** 外掛零件的舊化：掉漆見底、鏽斑、垂流鏽痕、泥垢與乾血；rust、gore 為份量 */
export function weather(m: THREE.MeshStandardMaterial, rust: number, gore: number, scale = 1) {
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`)
      .replace('#include <map_fragment>', `vec3 wP=vB*${scale.toFixed(2)}; float w1=fbm(wP*13.+3.),w2=fbm(wP*44.),w3=fbm(wP*150.),wH=(w3-.5)*.0005; diffuseColor.rgb*=.5+.9*w2; float wD=.95;
        float wC=sm(.53,.555,w1*.6+w2*.45)+sm(.85,.89,ridge(vec3(wP.x*60.+wP.y*150.,wP.yz*70.)))*sm(.45,.55,w1); wC=min(wC,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.155,.14)*(.5+w3),wC); wD=mix(wD,.68,wC); wH-=wC*.0007;
        float wR=sm(.46,.60,w2*.55+w1*.5+(w3-.5)*.2)*${rust.toFixed(2)}; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.050,.018,.008),vec3(.080,.035,.016),sm(.35,.65,w3)),wR); wD=mix(wD,.97,wR); wH+=wR*(w3-.4)*.0016;
        float wV=sm(.55,.78,vn(vec3(wP.x*95.,wP.y*9.,wP.z*95.)))*sm(.4,.6,w1+.1); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.017,.009),wV*.6);
        float wM=sm(.50,.62,fbm(wP*9.+9.)*.65+w2*.4); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.030,.022,.014),vec3(.090,.070,.047),w3),wM*.85); wD=mix(wD,.98,wM); wH+=wM*(w3-.3)*.0016;
        float wB=sm(.56,.59,fbm(wP*vec3(17.,8.,17.)+4.)+(w3-.5)*.08)*${gore.toFixed(2)}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.007,.005)*(.6+w3),wB); wD=mix(wD,.7,wB);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=wD;')
      .replace('#include <normal_fragment_maps>', '{ vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); vec3 g=sign(dt)*(dFdx(wH)*r1+dFdy(wH)*r2); if(max(length(dx),length(dy))<.004){ g/=max(abs(dt),1e-12); float gl=length(g); normal=normalize(normal-g*min(1.,.45/max(gl,1e-6))); } }'); };
  m.customProgramCacheKey = () => `weather${rust}${gore}${scale}`; return m;
}
/** 眼窩裡乾濁的眼球 */
function eyes(A: Anatomy, r: number, back: number, up: number): [string, THREE.Object3D][] {
  const m = new THREE.MeshStandardMaterial({ roughness: .38 }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <map_fragment>', `vec3 e=normalize(vB); float d=length(e.xy)*step(0.,e.z)+2.*step(e.z,0.), w=fbm(e*3.+5.); diffuseColor.rgb=mix(vec3(.20,.175,.115),vec3(.13,.080,.045),sm(.3,.7,w)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.015,.010),sm(.84,.95,ridge(e*4.5+w))*sm(.35,.75,d)*.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.125,.135,.115)*(.7+.5*fbm(e*14.)),sm(.44,.38,d)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.052,.045),sm(.24,.08,d)*.7); diffuseColor.rgb*=.62*(1.-.8*sm(.45,1.,d))*mix(1.,.35,sm(.05,.75,e.y));`); }; m.customProgramCacheKey = () => 'deadeye';
  const g = new THREE.SphereGeometry(r, 20, 14), h = A.at('head'); return [1, -1].map(s => { const o = new THREE.Mesh(g, m); o.position.set((A.eye.x + .004) * s, A.eye.y + up, A.eye.z - back).sub(h); o.rotation.set(s > 0 ? .06 : -.10, s * .10, 0); return ['head', o] as [string, THREE.Object3D]; });
}
/** 沿著背脊穿出皮膚的骨刺 */
function spines(A: Anatomy, surf: Surf): [string, THREE.Object3D][] {
  const m = weather(new THREE.MeshStandardMaterial({ color: 0x8a7a5a }), .35, .8, 1.4), out: [string, THREE.Object3D][] = [], top = A.at('neck').y, low = A.at('hips').y, names = ['hips', 'spine1', 'spine2', 'chest', 'neck'];
  for (let i = 0; i < 12; i++) { const t = Math.min(1, Math.max(0, i / 11 + (noise3(i * 5.3, 2, 8) - .5) * .09)), y = low + (top - low) * t, from = new THREE.Vector3((noise3(i * 3.1, 1, 2) - .5) * .06, y, A.at('spine2').z), q = surf(from, new THREE.Vector3(0, 0, -1)); if (!q) continue;
    const len = .045 + .075 * Math.sin(Math.PI * Math.min(1, t * .9 + .12)) * (.35 + 1.2 * noise3(i * 7.7, 4, 1)), g = new THREE.ConeGeometry(len * .16 + .006, len, 9, 6), p = g.attributes.position; g.translate(0, len * .38, 0);
    for (let k = 0; k < p.count; k++) { const h = Math.max(0, p.getY(k) / len), w = 1 + (noise3(p.getX(k) * 90 + i, p.getY(k) * 60, p.getZ(k) * 90) - .5) * .5; p.setXYZ(k, p.getX(k) * w, p.getY(k), p.getZ(k) * w * 1.4 - h * h * len * .35); } g.computeVertexNormals();
    const o = new THREE.Mesh(g, m), b = names.reduce((a, n) => Math.abs(A.at(n).y - y) < Math.abs(A.at(a).y - y) ? n : a); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((noise3(i * 2.7, 9, 3) - .5) * 1.1, .1 + .5 * noise3(i * 1.9, 3, 7), -1).normalize()); o.position.copy(q.p).sub(A.at(b)); out.push([b, o]); }
  return out;
}
/** 掙斷的手銬與鐵鍊：手銬箍在手腕，鍊子分三節垂下（見 creatures.ts 的 dangle） */
function shackles(A: Anatomy, surf: Surf): [string, THREE.Object3D][] {
  const m = weather(new THREE.MeshStandardMaterial({ color: 0x4a4540, metalness: .45, side: THREE.DoubleSide }), .95, .5, .6);
  return (['L', 'R'] as const).map((s, side) => {
    const a = A.at('fore' + s), h = A.at('hand' + s), ax = h.clone().sub(a).normalize(), c = a.clone().lerp(h, .91), u = new THREE.Vector3(0, 0, 1).addScaledVector(ax, -ax.z).normalize(), w = ax.clone().cross(u), g = new THREE.Group(), P: number[] = [], I: number[] = [], N = 36, prof = [[-.02, -.052], [.016, -.055], [.024, -.044], [.015, -.034], [.015, .034], [.024, .044], [.016, .055], [-.02, .052]];
    const R = Array.from({ length: N }, (_, i) => { const t = i / N * Math.PI * 2, d = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)); let r = .06; for (const e of [-.045, -.015, .015, .045]) { const q = surf(c.clone().addScaledVector(ax, e), d); if (q) r = Math.max(r, Math.min(.165, q.p.distanceTo(c))); } return { d, r }; });
    let even = R.map(q => q.r); even = even.map((_, i) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map(k => even[(i + k + N) % N]))); for (let n = 0; n < 4; n++) even = even.map((v, i) => (even[(i + N - 1) % N] + v * 2 + even[(i + 1) % N]) / 4);
    for (let i = 0; i <= N; i++) for (const [o, e] of prof) { const v = R[i % N].d.clone().multiplyScalar(even[i % N] + .003 + o).addScaledVector(ax, e); P.push(v.x, v.y, v.z); }
    for (let i = 0; i < N; i++) for (let j = 0; j < 7; j++) { const o = i * 8 + j; I.push(o, o + 1, o + 8, o + 1, o + 9, o + 8); }
    const cuff = new THREE.BufferGeometry(), link = new THREE.TorusGeometry(.034, .0105, 7, 14).scale(.72, 1.30, 1).deleteAttribute('uv').deleteAttribute('normal'); cuff.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cuff.setIndex(I);
    const low = R.map((q, i) => ({ q, i })).sort((x, y) => (y.q.d.x * (side ? -.55 : .55) - y.q.d.z) - (x.q.d.x * (side ? -.55 : .55) - x.q.d.z))[0], at = low.q.d.clone().multiplyScalar(even[low.i] + .034), M = new THREE.Matrix4(), ring = link.clone().applyMatrix4(M.compose(at, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), low.q.d), new THREE.Vector3(1, .8, 1)));
    const cg = mergeGeometries([cuff, ring])!; cg.computeVertexNormals(); g.add(new THREE.Mesh(cg, m)); let up: THREE.Object3D = g; const gap = .070;
    for (let j = 0, k = 0; j < 3; j++) { const n = side ? 3 : 4, seg = new THREE.Group(), geo: THREE.BufferGeometry[] = []; seg.name = 'chain' + j; seg.userData.len = n * gap; if (j) seg.position.y = -n * gap; else seg.position.copy(at); for (let i = 0; i < n; i++, k++) geo.push(link.clone().applyMatrix4(M.compose(new THREE.Vector3(0, -(i + .55) * gap, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler((noise3(k, side, 5) - .5) * .25, k % 2 * Math.PI / 2 + .3, (noise3(k, side, 1) - .5) * .25)), new THREE.Vector3(1, 1, 1)))); const all = mergeGeometries(geo)!; all.computeVertexNormals(); seg.add(new THREE.Mesh(all, m)); up.add(seg); up = seg; }
    g.position.copy(c).sub(a); g.userData.limb = side; return ['fore' + s, g] as [string, THREE.Object3D]; });
}
/** 鎮暴頭盔：盔體、護頸與破裂的面罩 */
export function riotHelmet(A: Anatomy, color = 0x14171b, visor = true, /** 多年沒保養：凹痕、掉漆、生鏽、泥垢與乾血 */ old = false) {
  const g = new THREE.Group(), c = new THREE.Vector3(0, A.eye.y + .035, A.at('head').z - .002).sub(A.at('head')), paint = new THREE.MeshStandardMaterial({ color, roughness: visor ? .42 : .85, metalness: .3, side: THREE.DoubleSide });
  paint.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nfloat q=fbm(vB*60.),z=sm(.86,.91,ridge(vec3(vB.x*70.+vB.y*170.,vB.yz*80.)))*sm(.5,.66,fbm(vB*26.)); diffuseColor.rgb=mix(diffuseColor.rgb*(.55+q),vec3(.13),z*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.036,.024),sm(.42,.7,fbm(vB*14.+7.))*.6); ' + (visor ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.003,.003),sm(.56,.60,fbm(vB*vec3(34.,14.,34.)+4.)));' : '')); };
  if (old) weather(paint, .9, .5);
  const rx = .1, ry = .125, rz = .125, P: number[] = [], I: number[] = [], U = 56, W = 30;
  for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { const a = i / U * Math.PI * 2, face = ss(Math.cos(a), .15, .55), end = visor ? THREE.MathUtils.lerp(2.12, 1.16, face) : THREE.MathUtils.lerp(1.98, 1.36, face) + .22 * Math.exp(-Math.pow((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - 1.65) / .38, 2)), t = j / W * end, k = 1 + .05 * ss(j, W - 3, W) + .03 * (1 - face) * ss(t, 1.5, 2.1); P.push(Math.sin(a) * Math.sin(t) * rx * k, Math.cos(t) * ry, Math.cos(a) * Math.sin(t) * rz * k); if (i < U && j < W) { const o = j * (U + 1) + i; I.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); } }
  if (old) { const dents = [[.55, .8, .62, .020], [-.75, .62, .15, .017], [.1, .95, -.35, .014], [-.35, .45, .85, .015], [.9, .2, -.1, .013]].map(d => ({ c: new THREE.Vector3(d[0], d[1], d[2]).normalize(), k: d[3] })), v = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) { v.set(P[i] / rx, P[i + 1] / ry, P[i + 2] / rz).normalize(); let q = 1 + (noise3(P[i] * 30, P[i + 1] * 30, P[i + 2] * 30) - .5) * .012; for (const d of dents) q -= d.k * 7 * Math.exp(-((v.distanceTo(d.c) / .26) ** 2)); P[i] *= q; P[i + 1] *= q; P[i + 2] *= q; } }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shell.setIndex(I); shell.computeVertexNormals(); g.add(new THREE.Mesh(shell, paint));
  const vis = new THREE.CylinderGeometry(.112, .104, .13, 40, 1, true, -1.15, 2.3); vis.scale(1, 1, 1.22); const vm = new THREE.MeshPhysicalMaterial({ color: 0x2a302c, roughness: .16, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }); vm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nvec2 ip=vec2(atan(vB.x,vB.z)*.115,vB.y)-vec2(.050,.012); float ia=atan(ip.y,ip.x),ir=length(ip); if(ir<.034+.022*vn(vec3(ia*2.6,3.,1.))+.010*vn(vec3(ia*9.,1.,5.)))discard; float cr=sm(.007,.0,abs(fract(ia*2.2+vn(vec3(ir*60.,ia*2.,2.))*.22)-.5)*ir*9.)*sm(.15,.05,ir),haze=sm(.4,.75,fbm(vB*60.)),bl=sm(.615,.64,fbm(vB*vec3(75.,34.,75.)+2.))+sm(.80,.84,vn(vB*330.))*sm(.45,.6,vn(vB*30.+4.)); bl=min(bl,1.); diffuseColor=mix(diffuseColor,vec4(.20,.19,.165,.55),haze*.5); diffuseColor=mix(diffuseColor,vec4(.30,.32,.31,.6),cr*.7); diffuseColor=mix(diffuseColor,vec4(.030,.003,.002,.86),bl);'); };
  const v = new THREE.Mesh(vis, vm); v.position.set(0, -.032, .002); if (visor) g.add(v); const hinge = new THREE.CylinderGeometry(.016, .016, .012, 20).rotateZ(Math.PI / 2); if (visor) for (const s of [-1, 1]) { const h = new THREE.Mesh(hinge, paint); h.position.set(s * .106, .012, .03); g.add(h); }
  g.position.copy(c); return g;
}
/** 下顎活動範圍：從轉軸往前看，低於嘴線的部分。[轉軸 y, 轉軸 z, 嘴線俯角起, 訖, 最低 y, 臉中線 x, 半寬] */
const chin = (y: number, z: number, a0: number, a1: number, low: number, x = 0, w = .08) => (p: THREE.Vector3) => p.z > z ? ss(Math.atan2(y - p.y, p.z - z), a0, a1) * ss(p.y, low, low + .03) * ss(p.z, z + .005, z + .035) * (1 - ss(Math.abs(p.x - x), w * .8, w)) : 0;
/** 噴吐者：防護衣殭屍（LxNazarov，CC BY 4.0） */
const HAZMAT: Model = { age: { fade: .35, mold: .55, mud: .62, grime: .9, gore: .3, wet: 1 }, jaw: [0, 1.612, -.012], mouth: [0, 1.580, .076], eye: [.036, 1.673, .058], bite: -.30, gape: .27, thick: 1.12,
  chin: p => { const a = -Math.atan2(p.y - 1.612, p.z + .012); return p.z > -.005 ? ss(a, .20, .46) * ss(p.y, 1.50, 1.545) * ss(p.z, -.005, .02) : 0; },
  skin: `vec3 ph=pow(texture(photoT,T).rgb,vec3(2.2)), lo=pow(textureLod(photoT,T,4.).rgb,vec3(2.2)); float L=dot(ph,vec3(.33)),D=clamp((L-dot(lo,vec3(.33)))*5.,-1.,1.); float g=sm(.02,.12,ph.g-max(ph.r,ph.b)*.98);
   col=mix(vec3(L),ph,.92)*(.38+.24*fbm(P*60.))*(1.+D*.35); height=D*.0016+(vn(P*800.)-.5)*.0002+(fbm(P*150.)-.5)*.0005; rough=.62+.2*fbm(P*90.);
   float vr=sm(.86,.95,ridge(P*22.+fbm(P*9.)*1.5)); col=mix(col,vec3(.05,.045,.075),vr*.45); height+=vr*.0005; float de=min(distance(P,eyeL),distance(P,eyeR)); col=mix(col,col*vec3(.42,.24,.26),sm(.034,.022,de)*sm(.010,.017,de)*.8);
   vec3 m=P-mouth; float in0=sm(.05,.02,length(m*vec3(1.,1.,.8))); rough=mix(rough,.34,in0); col*=mix(1.,.72,in0);
   float dr=sm(.44,.56,vn(vec3(P.x*120.,P.y*9.,3.)))*sm(.01,-.012,m.y)*(1.-sm(.028,.044,abs(m.x)))*step(.02,P.z); float bile=max(dr,in0*sm(.45,.62,fbm(P*70.))); col=mix(col,mix(vec3(.055,.062,.010),vec3(.17,.175,.05),fbm(P*110.)),bile*.7); rough=mix(rough,.30,bile); height+=bile*.0009;`,
  suit: `vec4 q=texture(photoT,T); alpha=q.a; vec3 ph=pow(q.rgb,vec3(2.2)), lo=pow(textureLod(photoT,T,4.).rgb,vec3(2.2)); float L=dot(ph,vec3(.33)),D=clamp((L-dot(lo,vec3(.33)))*6.,-1.,1.), sat=(max(ph.r,ph.g)-ph.b)/(max(ph.r,ph.g)+.01), cloth=sm(.35,.62,sat), n1=fbm(P*7.+seed),n2=fbm(P*26.+seed),n3=fbm(P*95.);
   vec3 m=P-mouth; float vis=sm(1.485,1.51,P.y)*step(.0,P.z)*(1.-sm(.13,.17,length(m.xy-vec2(0.,.035))))*(1.-sm(.40,.55,sat));
   col=mix(vec3(L),ph,.80)*(.62+.5*n3)*(1.+D*.45); height=D*.0024+(n2-.5)*.0016; rough=.62+.22*n3;
   float wv=(sin((P.x+P.z)*1500.)*sin(P.y*1500.))*.5+.5; float hw=cloth*(wv-.5)*.00009; float cr=sm(.80,.95,ridge(P*vec3(15.,11.,15.)+n1*2.))*cloth; height-=cr*.0010; col*=1.-cr*.28;
   col=mix(col,vec3(.050,.040,.024)*(.6+.8*n3),clamp(sm(.42,.70,n1*.6+n2*.45)*.72+.55*sm(.62,.05,P.y)*sm(.3,.6,n2),0.,.86)*(1.-vis)); col*=mix(vec3(.85),vec3(.50,.50,.44),cloth);
   float bf=fbm(P*vec3(12.,7.,12.)+4.)+(n2-.5)*.22+(n3-.5)*.10, bl=sm(.56,.68,bf)*(1.-vis); col=mix(col,mix(col*vec3(.34,.10,.07),mix(vec3(.036,.005,.004),vec3(.010,.003,.002),n3),sm(.62,.74,bf)),bl*.92); rough=mix(rough,.45,bl*sm(.62,.7,bf));
   float fr=step(-.02,P.z), wob=(fbm(vec3(P.x*16.,P.y*7.,1.))-.5)*.05, X=P.x+wob, run=vn(vec3(X*58.+seed,P.y*2.2,2.))*.62+vn(vec3(X*150.,P.y*4.,5.))*.38, w=.050+.045*sm(0.,-.35,m.y), dr=fr*sm(-.045,-.08,m.y)*(1.-sm(w*.5,w+.07,abs(X)))*sm(-.66,-.06,m.y+(vn(vec3(X*52.,1.,1.))-.5)*.62);
   float bz=run*.75+.36*dr-.10+(n3-.5)*.07, soak=sm(.22,.52,bz)*sm(.02,.4,dr), bile=sm(.50,.60,bz)*sm(.10,.35,dr), core=sm(.60,.76,bz);
   float ds=vn(P*85.+seed)*.8+vn(P*230.)*.2, sp=sm(.80,.84,ds)*fr*sm(-.62,-.1,m.y)*(1.-sm(.06,.20,abs(P.x)))*step(m.y,-.05); bile=max(bile,sp);
   col=mix(col,col*vec3(.30,.31,.16)+vec3(.006,.008,.001),soak*.9); rough=mix(rough,.46,soak); height+=hw*(1.-min(1.,soak*2.)); height-=soak*.0005;
   vec3 bc=mix(vec3(.050,.056,.008),vec3(.115,.115,.032),core*sm(.3,.7,fbm(P*vec3(90.,30.,90.)))); bc=mix(bc,vec3(.30,.29,.13),sm(.80,.88,vn(P*330.))*core*.6); col=mix(col,mix(col*vec3(.9,1.,.35),bc,.45+.5*core),bile); rough=mix(rough,.24,bile); height+=bile*(.0005+.0014*core);
   vec3 gl=mix(vec3(.016,.020,.016),vec3(.046,.044,.028),n2)*(.8+2.2*sm(.25,.9,D)); gl=mix(gl,vec3(.045,.052,.010),sm(.50,.62,fbm(P*vec3(40.,14.,40.)))*sm(.05,-.05,m.y)*.8); gl=mix(gl,vec3(.05,.005,.004),sm(.56,.70,fbm(P*31.+8.)+(n3-.5)*.2)*.85); col=mix(col,gl,vis); rough=mix(rough,.42+.3*sm(.4,.7,n2),vis); height=mix(height,D*.0006,vis);` };
const NONE = { kind: 'soldier', pale: 0, sallow: 0, livor: 0, vein: 0, veins: 0, hair: 0, hairColor: 0, blood: 0, iris: 0, wounds: [], skin: '' } as const;
const look = (seed: number, model: Model, o: Partial<Look> = {}): Look => ({ ...NONE, wounds: [], seed, model, ...o });
/** 感染者 A：Aiden Studios；褲子為另外加上 */
const ROTTEN: Model = { age: { fade: .5, mold: .6, mud: .4, gore: .7 }, jaw: [0, 1.60, .035], bite: -.12, gape: .23, chin: chin(1.60, .035, .42, .62, 1.462),
  // 原模型張著嘴，下巴又長又往前突：把下顎收短、收窄並往上闔
  mold: (p, w) => { const k = Math.max(w, ss(p.z, -.02, .055) * ss(1.565 - p.y, 0, .035) * ss(p.y, 1.43, 1.50)); /* 下顎角與喉嚨也跟著順過去，才不會折出稜線 */
    const low = ss(1.55 - p.y, 0, .045), side = ss(1.605 - p.y, 0, .07) * ss(p.z, -.03, .03) * ss(p.y, 1.45, 1.50) * ss(Math.abs(p.x), .02, .05), x = p.x * (1 - .20 * side); p.y += (1.558 + (p.y - 1.543) * .74 - p.y) * k; if (p.z > .045) p.z += (.045 + (p.z - .045) * (.92 - .10 * low) - p.z) * k; p.x = x * (1 - .10 * low * k); },
  mouth: [0, 1.525, .12], eye: [.032, 1.635, .105],
  skin: `col=mix(vec3(L),col,.86)*vec3(.80,.77,.70)*(.34+.24*n1); col=mix(col,col*vec3(.72,.62,.60),sm(.45,.68,n2)*.6); rough=clamp(rough*.6+.34,.5,.9);
   float de=min(distance(P,eyeL),distance(P,eyeR)), hd=sm(.62,.70,abs(P.x)); col=mix(col,col*vec3(.55,.42,.38),hd*.7); col*=mix(1.,.55,sm(.034,.016,de)); 
   float bl=sm(.56,.64,fbm(P*vec3(13.,6.,13.)+seed*3.)+.12*sm(.20,.04,length(m*vec3(1.,.8,.8)))); col=mix(col,mix(vec3(.060,.007,.005),vec3(.018,.004,.003),n2),bl*.8); rough=mix(rough,.42,bl*.7);` };
/** 感染者 B：Sho 80 */
const OFFICE: Model = { age: { fade: .45, mold: .5, mud: .55, gore: .6 }, jaw: [0, 1.575, .03], bite: -.17, gape: .20, chin: chin(1.575, .03, .38, .55, 1.44), mouth: [0, 1.53, .12], eye: [.037, 1.622, .10],
  skin: `col=mix(vec3(L),col,.80)*vec3(.74,.70,.66)*(.36+.26*n1)*mix(1.,.72,sm(.35,.7,L)); rough=clamp(rough*.55+.40,.55,.92); col=mix(col,vec3(.045,.036,.024),sm(.46,.74,n1*.6+n2*.42)*.45);` };
/** 奔跑者：shedmon */
const SKULL: Model = { age: { fade: .5, mold: .45, mud: .6, grime: .9, gore: .75, wet: .3, lift: 1.25 }, jaw: [0, 1.70, .075], gape: -.95, chin: p => p.y < 1.715 && p.y > 1.505 && Math.abs(p.x) < .019 && (p.y > 1.60 || p.z > .125) ? ss(p.z + (p.y - 1.70) * .15, .066, .082) * ss(1.712 - p.y, 0, .05) : 0, mouth: [0, 1.72, .17], eye: [.034, 1.80, .165], hunch: .75, thick: .85,
  skin: `col=mix(vec3(L),col,.9)*(.42+.28*n1)*mix(1.,.72,sm(.35,.7,L)); rough=clamp(rough*.55+.34,.44,.85); height+=D*.0006; col=mix(col,vec3(.030,.006,.005),sm(.52,.66,n1*.7+n2*.32)*.55);` };
/** 爬行者：LasquetiSpice；衣領內補上髒汙的內衣，破口加深 */
const CRAWL: Model = { age: { fade: .4, mold: .5, mud: .5, grime: 1, gore: .7, front: .9, lift: 1.25 }, jaw: [0, 1.505, -.004], bite: -.03, gape: .22, mouth: [0, 1.475, .075], eye: [.030, 1.5435, .050], cut: true,
  chin: p => (1 - ss(p.y, 1.471, 1.477)) * ss(p.z - Math.max(0, 1.454 - p.y) * .9, 0, .025), // 以嘴縫分界，喉嚨不跟著動
  // in_ 為喉嚨深處，gr 為臉上乾掉的泥塊
  head: `col=ph*(.80+.45*n2); rough=clamp(rough,.25,.95); float in_=sm(.052,.030,P.z)*sm(.024,.017,abs(P.x))*sm(1.452,1.460,P.y)*sm(1.494,1.486,P.y); col*=1.-.93*in_; rough=mix(rough,1.,in_);
   col*=mix(1.,.42+.3*n2,sm(1.462,1.436,P.y-P.z*.25));
   float gr=sm(.44,.54,fbm(vec3(P.x*16.,P.y*13.,P.z*16.)+4.)*.6+n2*.4)*max(max(sm(1.462,1.438,P.y),sm(.075,.02,length((P-vec3(-.045,1.515,.06))*vec3(1.,.8,1.)))*.9),sm(1.565,1.59,P.y)*.7)*(1.-sm(.034,.026,length(P-mouth))*.8)*sm(.016,.021,distance(P,eyeL));
   col=mix(col,mix(vec3(.030,.020,.012),vec3(.115,.084,.052),sm(.35,.65,n3)),gr*.9); height+=gr*(.0010+.0016*n3); rough=mix(rough,.97,gr);`,
  skin: `float face=1.-sm(.07,.12,length(P-vec3(0.,1.51,.05))), chest=sm(1.345,1.325,P.y+.6*P.x*P.x)*step(1.0,P.y)*step(-.01,P.z)*(1.-sm(.10,.135,abs(P.x)));
   col=mix(vec3(L),col,.78)*vec3(.74,.72,.68)*(.62+.45*n1); rough=clamp(rough*.35+.56,.6,.95);
   vec3 vest=vec3(.17,.16,.14)*(.55+.7*n2); col=mix(col,vest,chest); nm=normalize(mix(nm,vec3(0.,0.,1.),chest*.85)); height=mix(height,(n2-.5)*.003,chest); rough=mix(rough,.9,chest);
   col=mix(col,vec3(.050,.040,.028)*(.6+.8*n3),sm(.42,.74,n1*.62+n2*.42)*.66*(1.-face*.8)); float bl=sm(.55,.65,fbm(P*vec3(11.,7.,11.)+seed)+chest*.03)*(1.-face*.8); col=mix(col,mix(vec3(.055,.007,.005),vec3(.015,.003,.003),n2),bl*.8);` };
/** 裝甲巨漢：ItsKrish7；護具與頭盔為另外加上 */
const BERSERK: Model = { age: { fade: .3, mold: .35, mud: .75, gore: .55 }, jaw: [-.05, 1.92, .48], bite: -.16, gape: .20, chin: chin(1.92, .48, .35, .50, 1.70, -.05, .125), mouth: [0, 1.7, .6], eye: [.035, 1.85, .6], thick: 1.25, hunch: .35, plates: true,
  skin: `col=mix(vec3(L),col,1.05)*vec3(.80,.76,.72)*(.62+.40*n1); rough=.62+.2*n2; height=D*.0022+(n3-.5)*.0009; float wet=sm(.04,.14,(ph.r-ph.g)/(ph.r+.03)*step(.02,ph.r))*sm(.45,.62,n2); rough=mix(rough,.36,wet*.7); float vr=sm(.88,.95,ridge(P*16.+n1*1.5)); col=mix(col,vec3(.05,.035,.05),vr*.35); height+=vr*.0007;` };
/** 自爆者：Deko；膿囊為另外加上 */
const BLOAT: Model = { age: { fade: .45, mold: .7, mud: .6, grime: .9, gore: .5 }, jaw: [0, 1.70, .06], mouth: [0, 1.64, .30], eye: [.05, 1.75, .28], thick: 1.35, hunch: .55,
  skin: `col=mix(vec3(L),col,.72)*vec3(.92,.84,.70)*(.34+.26*n1); rough=clamp(rough*.5+.30,.34,.82); height+=D*.0014; float belly=1.-sm(.10,.46,length((P-vec3(0.,1.24,.12))*vec3(1.,.9,1.))); col=mix(col,vec3(.105,.078,.056)*(.7+.6*n2),belly*.55); rough=mix(rough,.30,belly*.6);
   float vr=sm(.86,.95,ridge(P*10.+n1*1.8))+.6*sm(.90,.96,ridge(P*23.+n2)); col=mix(col,vec3(.060,.018,.040),clamp(vr,0.,1.)*(.35+.4*belly)); height+=vr*.0016; col=mix(col,vec3(.055,.010,.007),sm(.55,.68,fbm(P*vec3(9.,5.,9.)+seed))*.62);
   float sac=1.-sm(.12,.34,distance(P,vec3(.61,1.02,.06))); col=mix(col,mix(vec3(.16,.045,.012),vec3(.05,.010,.008),n2),sac*.85); rough=mix(rough,.28,sac*.8);` };
/** 膿囊：許多泡泡黏成一團，半透明的膜底下透出光 */
function blister(lobes: [number, number, number, number][], hot: number, detail = 22) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a1208, roughness: .27, emissive: 0xff5a10, emissiveIntensity: hot, vertexColors: true }); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <emissivemap_fragment>', 'float gap=vColor.r, w=fbm(vB*22.), v=.75*sm(.90,.99,ridge(vB*17.+w*1.4)*1.12)+.45*sm(.90,.99,ridge(vB*44.+w*2.)*1.12), f=clamp(dot(normalize(vViewPosition),normal),0.,1.), p=vn(vB*150.); v=clamp(v,0.,1.); diffuseColor.rgb=mix(vec3(.10,.022,.014),diffuseColor.rgb/max(gap,.05),gap)*(.55+.6*w+.2*p); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.006,.010),v*.8); totalEmissiveRadiance*=mix(vec3(.75,.16,.05),vec3(1.,.95,.75),pow(f,2.5)*sm(.35,.7,w))*(.05+.95*pow(f,2.2))*gap*gap*(.25+1.1*sm(.28,.66,w))*(1.-.75*v);'); };
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'), 1e-5), p = g.attributes.position, d = new THREE.Vector3(), q = new THREE.Vector3(), c = lobes.map(l => new THREE.Vector3(l[0], l[1], l[2])), K = 95, C = new Float32Array(p.count * 3);
  const sdf = (x: THREE.Vector3) => { let s = 0; lobes.forEach((l, i) => { s += Math.exp(-K * (x.distanceTo(c[i]) - l[3])); }); return -Math.log(s) / K; };
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); let t = .5; for (let k = 0; k < 48; k++) { const e = sdf(q.copy(d).multiplyScalar(t)); t -= e * .8; if (Math.abs(e) < 1e-4 || t < .01) break; } q.copy(d).multiplyScalar(t); q.addScaledVector(d, (noise3(q.x * 26, q.y * 26, q.z * 26) - .5) * .020); q.toArray(p.array, i * 3); let sum = 0, top = 0; lobes.forEach((l, j) => { const e = Math.exp(-K * .55 * (q.distanceTo(c[j]) - l[3])); sum += e; top = Math.max(top, e); }); C.fill(ss(top / sum, .42, .97), i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.computeVertexNormals(); return new THREE.Mesh(g, mat);
}
/** 自爆者左手的膿囊；名為 heart 的可被打中，userData.limb 為跟著哪隻手 */
function sacs(A: Anatomy, surf: Surf): [string, THREE.Object3D][] {
  const up = A.at('foreL').sub(A.at('handL')).normalize(), at = (t: number, x = 0, y = 0, z = 0): [number, number, number] => [up.x * t + x, up.y * t + y, up.z * t + z];
  const hand = blister([[...at(-.02), .105], [...at(.09, .06, 0, .06), .075], [...at(.10, -.055, .01, -.03), .066], [...at(-.10, .06, 0, .02), .072], [...at(-.09, -.06, 0, .05), .062], [...at(.0, .105, 0, -.04), .058], [...at(.02, -.075, .0, .085), .056], [...at(.19, .0, 0, .03), .056], [...at(-.17, .0, 0, .04), .046], [...at(.03, .02, 0, -.115), .054], [...at(-.03, .055, 0, .115), .044], [...at(.05, -.115, 0, .01), .040], [...at(.16, .055, 0, -.02), .040]], 2.6); hand.name = 'heart'; hand.userData.limb = 0;
  const arm = blister([[0, 0, 0, .040], [.028, .035, .01, .028], [-.02, .05, .02, .022], [.01, -.045, .01, .026]], 1.6, 10), a = A.at('foreL'), m = a.clone().lerp(A.at('handL'), .30), s = surf(m, new THREE.Vector3(.5, 0, .85).normalize()); arm.position.copy(s?.p ?? m).sub(a); arm.userData.limb = 0;
  return [['handL', hand], ['foreL', arm]];
}
/** 跳躍者：Fridge；原稿為黃綠色，改為失血的灰白皮膚；頭改用 tools/sculpt_leaper.py 雕塑的殭屍頭 */
const POUNCE: Model = { age: { fade: .25, mold: .65, mud: .55, grime: 1, gore: .85, lift: 1.35 }, jaw: [0, 1.800, .185], bite: -.04, gape: .34, mouth: [0, 1.768, .27], eye: [.0345, 1.844, .24], thick: .92,
  chin: p => (1 - ss(p.y, 1.764, 1.772)) * ss(p.z - Math.max(0, 1.752 - p.y) * .8, .175, .215), // 以嘴縫分界，喉嚨不跟著動
  head: `col=ph*(.78+.42*n2); rough=clamp(rough,.25,.95); col=mix(col,vec3(.022,.016,.014),sm(.50,.72,fbm(P*9.+seed*2.))*.5*(1.-sm(.09,.05,length(P-mouth))));`,
  skin: `float D2=clamp((L-dot(lo,vec3(.33)))*9.,-1.,1.); col=mix(vec3(L),col,.16)*vec3(.96,.82,.76)*(.40+.52*n1); height+=D2*.0022; rough=.50+.22*n2;
   float st=ridge(vec3(P.x*7.,P.y*34.,P.z*34.)+n1*1.3), wr=ridge(P*vec3(30.,13.,30.)+n2); float limb=sm(.24,.34,abs(P.x)); height+=mix(wr,st,limb)*.0024; col*=mix(1.,.62+.5*mix(wr,st,limb),.7);
   float vr=sm(.84,.95,ridge(P*12.+n1*2.)); col=mix(col,vec3(.060,.018,.040),vr*.8); height+=vr*.0016; col=mix(col,vec3(.075,.012,.010),sm(.50,.66,fbm(P*vec3(8.,8.,8.)+seed))*.72); col=mix(col,vec3(.022,.016,.014),sm(.44,.70,fbm(P*5.+seed*2.))*.75);
   float tip=sm(.98,1.24,abs(P.x))+sm(.16,.03,P.y); col=mix(col,vec3(.045,.012,.010),clamp(tip,0.,1.)*.75); float in0=sm(.17,.05,length(m)); col=mix(col,vec3(.085,.010,.010),in0*.6*(1.-sm(.16,.30,dot(ph,vec3(.33))))); rough=mix(rough,.24,in0);` };
/** 噴吐者的另外兩種外觀：都由 tools/sculpt_spitter.py 雕塑，底色已含汙垢 */
const GLUTTON: Model = { fine: true, age: { fade: .03, mold: .05, mud: .36, grime: .42, gore: .18, lift: .92 }, jaw: [0, 1.6235, .06], bite: -.04, gape: .20, mouth: [0, 1.58, .155], eye: [.0299, 1.673, .133], hunch: .45, thick: 1.5, grip: .6, bulge: [{ c: [.01, 1.025, .30], r: [.27, .24, .30], push: .055 }, { c: [0, 1.42, .14], r: [.13, .11, .14], push: .040 }],
  chin: p => p.z > .06 ? ss(Math.atan2(1.6235 - p.y, p.z - .06), .26, .44) * ss(p.y, 1.505, 1.575) * ss(p.z, .085, .115) * (1 - ss(Math.abs(p.x), .050, .090)) : 0,
  skin: `col=ph*(.86+.28*n2); rough=clamp(rough,.20,.95);` };
const HANDYMAN: Model = { ...GLUTTON, bite: -.02, gape: .22, bulge: [{ c: [.05, 1.035, .31], r: [.19, .18, .28], push: .055 }, { c: [0, 1.45, .10], r: [.14, .10, .14], push: .030 }] };
/** 伐木巨漢：身體、頭、長髮與斧頭都由 tools/sculpt_axeman.py 雕塑，底色已含汙垢，這裡只加上統一的陳舊感 */
const LUMBER: Model = { age: { fade: .06, mold: .12, mud: .55, grime: .75, gore: .4, lift: 1.25 }, jaw: [0, 1.93, .06], bite: 0, gape: 0, mouth: [0, 1.905, .165], eye: [.0335, 1.989, .13], thick: 1.2, hunch: .3, mane: 'axeman_hair',
  skin: `col=ph*(.85+.3*n2); rough=clamp(rough,.35,.95);`, head: `col=ph*(.88+.24*n2); rough=clamp(rough,.35,.95);`, axe: `col=ph; rough=clamp(rough,.3,.95);` };
/** 伐木巨漢的另外兩種外觀：身體與頭由 tools/sculpt_lumber.py 雕塑，工具與安全帽在 tools.ts */
const LOGGER: Model = { ...LUMBER, mane: undefined, axe: undefined, tool: 'chainsaw', grip: .5 }, BRAWLER: Model = { ...LOGGER, tool: 'saw', age: { ...LUMBER.age, fade: .04, mold: .06, grime: .5, lift: 1.2 } };
/** 暴君：身體與頭由 tools/sculpt_tyrant_body.py、sculpt_tyrant.py 雕塑 */
const HUNTER: Model = { fine: true, age: { fade: .06, mold: 0, mud: .1, grime: .45, gore: .18, lift: 1.25 }, jaw: [0, 2.037, .272], bite: -.04, gape: .34, mouth: [0, 1.974, .419], eye: [.0501, 2.0918, .391], hunch: .3, thick: 1.55, grip: .42,
  head: `col=mix(vec3(dot(ph,vec3(.33))),ph,1.06)*vec3(1.,.97,.94)*(.58+.30*n2); rough=clamp(rough,.25,.95); col=mix(col,vec3(.022,.016,.014),sm(.50,.72,fbm(P*7.+seed*2.))*.5*(1.-sm(.16,.08,length(P-mouth))));`,
  skin: `col=mix(vec3(dot(ph,vec3(.33))),ph,1.0)*vec3(1.,.97,.96)*(.54+.28*n2); rough=clamp(rough,.22,.95);` };
/** 暴君的弱點：腹部異變組織底下的核心，只從縫隙透出微光 */
function core(A: Anatomy): [string, THREE.Object3D][] {
  const hm = new THREE.MeshStandardMaterial({ color: 0x3a0806, roughness: .42, emissive: 0xff2408, emissiveIntensity: .06 }); hm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <emissivemap_fragment>', 'float q=1.-abs(2.*vn(vB*34.+vn(vB*24.)*2.)-1.),e=sm(.62,.95,q); diffuseColor.rgb*=.5+vn(vB*140.); totalEmissiveRadiance*=.05+e*e*1.1;'); };
  const g = new THREE.IcosahedronGeometry(.085, 12), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + (noise3(v.x * 38, v.y * 38, v.z * 38) - .5) * .5); v.x *= .68; v.y *= .82; v.z *= .4; v.toArray(p.array, i * 3); } g.computeVertexNormals();
  const c = A.at('spine2'), heart = new THREE.Mesh(g, hm); heart.name = 'heart'; heart.position.set(.012, 1.508, .150).sub(c); return [['spine2', heart]];
}
/** 暴君僅存的右眼：混濁的眼白與琥珀色虹膜，只有虹膜微微發亮 */
function amber(A: Anatomy): [string, THREE.Object3D][] {
  const m = new THREE.MeshStandardMaterial({ roughness: .14, emissive: 0xffffff }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE} float iris; vec3 amb;`).replace('#include <map_fragment>', 'vec3 e=normalize(vB); vec2 q=e.xy-vec2(.06,-.04); float d=length(q)+2.*step(e.z,0.),a=atan(q.y,q.x),f=vn(vec3(a*7.,d*5.,2.)); iris=sm(.47,.42,d)*sm(.15,.19,d); amb=mix(vec3(.36,.10,.012),vec3(.62,.30,.05),f)*(.45+.8*sm(.42,.22,d)); diffuseColor.rgb=mix(vec3(.105,.080,.062),vec3(.085,.016,.012),sm(.80,.95,ridge(e*4.+f))*.8+.5*sm(.55,.95,d)); diffuseColor.rgb=mix(diffuseColor.rgb,amb*.35,iris); diffuseColor.rgb*=mix(1.,.04,sm(.19,.15,d)); diffuseColor.rgb*=1.-.75*sm(.50,.44,d)*sm(.40,.45,d);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=amb*iris*.55;'); };
  const o = new THREE.Mesh(new THREE.SphereGeometry(.0192, 24, 16), m); o.position.set(-A.eye.x, A.eye.y, A.eye.z).sub(A.at('head')); return [['head', o]];
}
export const LOOKS: Record<string, Look> = {
  walker: look(1.3, ROTTEN, { attach: A => eyes(A, .0160, .0118, -.0115), blood: .7, wear: { tex: 'jean', nrm: 'jean_n', sat: .15, lum: .24, tear: .3, end: .17 } }),
  walker2: look(4.7, OFFICE), runner: look(8.2, SKULL), crawler: look(12.4, CRAWL), spitter: look(21.9, HAZMAT), spitter2: look(26.3, GLUTTON), spitter3: look(29.8, HANDYMAN),
  brute: look(33.1, BERSERK, { blood: .8, attach: A => { const h = riotHelmet(A, 0x2b2f2c, false, true); h.scale.set(1.27, 1.17, 1.16); h.position.set(.001, .046, .052); h.rotation.set(-.16, 0, .06); return [['head', h]]; } }),
  leaper: look(39.6, POUNCE, { attach: spines }),
  bloater: look(27.4, BLOAT, { attach: sacs }),
  axeman: look(17.3, LUMBER), axeman2: look(14.6, LOGGER, { attach: A => [chainsaw(A), forestry(A)] }), axeman3: look(51.2, BRAWLER, { attach: A => [handsaw(A)] }), ...Object.fromEntries(Object.entries(BEASTS).map(([k, b]) => [k, look(b.seed, b.model, b.extra)])),
  tyrant: look(45.7, HUNTER, { attach: (A, f) => [...core(A), ...amber(A), ...shackles(A, f)] }),
};
/** 隊友：迷彩服、防彈背心與頭盔 */
export const SOLDIER: Look = { kind: 'soldier', seed: 3.3, pale: 0xb8947a, sallow: 0xa98468, livor: 0x9a705c, vein: 0xb08a78, veins: 0, hair: .9, hairColor: 0x7a6048, blood: 0, iris: 0x4a3626, wounds: [],
  skin: 'skin_runner', brow: 'brow1', wear: { tex: 'stripe', nrm: 'stripe_n', shoe: 'shoe4', sat: 0, lum: 1, dye: 2, color: 0x5c5a40, color2: 0x33381f, tear: 0, rough: .92 },
  plate: 0x35372a, armor: (p, _t, A) => Math.min(p.y - A.at('spine1').y - .0, A.at('neck').y - .06 - p.y + (Math.abs(p.x) - .07) * .5, (A.at('armL').x * .93 - Math.abs(p.x)) * .8),
  extra: 'float gd=min(distance(P,handL),distance(P,handR)); float gl=1.-sm(.165,.17,gd); col=mix(col,vec3(.022,.021,.018)*(.7+.6*fbm(P*90.)),gl); rough=mix(rough,.75,gl); height+=gl*ridge(P*60.)*.0006;', attach: A => [['head', riotHelmet(A, 0x4a4b38, false)]] };
