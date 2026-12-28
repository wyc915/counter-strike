import type { Look, Surf } from './skins';
import { noise3 } from './skins';
import { type Anatomy, NOISE } from './body';
import type { Model } from './imported';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ss = THREE.MathUtils.smoothstep;
/** 鎮暴頭盔：盔體、護頸與破裂的面罩 */
export function riotHelmet(A: Anatomy, color = 0x14171b, visor = true) {
  const g = new THREE.Group(), c = new THREE.Vector3(0, A.eye.y + .035, A.at('head').z - .002).sub(A.at('head')), paint = new THREE.MeshStandardMaterial({ color, roughness: visor ? .42 : .85, metalness: .3, side: THREE.DoubleSide });
  paint.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nfloat q=fbm(vB*60.),z=sm(.86,.91,ridge(vec3(vB.x*70.+vB.y*170.,vB.yz*80.)))*sm(.5,.66,fbm(vB*26.)); diffuseColor.rgb=mix(diffuseColor.rgb*(.55+q),vec3(.13),z*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.036,.024),sm(.42,.7,fbm(vB*14.+7.))*.6); ' + (visor ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.003,.003),sm(.56,.60,fbm(vB*vec3(34.,14.,34.)+4.)));' : '')); };
  const rx = .1, ry = .125, rz = .125, P: number[] = [], I: number[] = [], U = 56, W = 30;
  for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { const a = i / U * Math.PI * 2, face = ss(Math.cos(a), .15, .55), end = visor ? THREE.MathUtils.lerp(2.12, 1.16, face) : THREE.MathUtils.lerp(1.98, 1.36, face) + .22 * Math.exp(-Math.pow((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - 1.65) / .38, 2)), t = j / W * end, k = 1 + .05 * ss(j, W - 3, W) + .03 * (1 - face) * ss(t, 1.5, 2.1); P.push(Math.sin(a) * Math.sin(t) * rx * k, Math.cos(t) * ry, Math.cos(a) * Math.sin(t) * rz * k); if (i < U && j < W) { const o = j * (U + 1) + i; I.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); } }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shell.setIndex(I); shell.computeVertexNormals(); g.add(new THREE.Mesh(shell, paint));
  const vis = new THREE.CylinderGeometry(.112, .104, .13, 40, 1, true, -1.15, 2.3); vis.scale(1, 1, 1.22); const vm = new THREE.MeshPhysicalMaterial({ color: 0x2a302c, roughness: .16, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }); vm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nvec2 ip=vec2(atan(vB.x,vB.z)*.115,vB.y)-vec2(.050,.012); float ia=atan(ip.y,ip.x),ir=length(ip); if(ir<.034+.022*vn(vec3(ia*2.6,3.,1.))+.010*vn(vec3(ia*9.,1.,5.)))discard; float cr=sm(.007,.0,abs(fract(ia*2.2+vn(vec3(ir*60.,ia*2.,2.))*.22)-.5)*ir*9.)*sm(.15,.05,ir),haze=sm(.4,.75,fbm(vB*60.)),bl=sm(.615,.64,fbm(vB*vec3(75.,34.,75.)+2.))+sm(.80,.84,vn(vB*330.))*sm(.45,.6,vn(vB*30.+4.)); bl=min(bl,1.); diffuseColor=mix(diffuseColor,vec4(.20,.19,.165,.55),haze*.5); diffuseColor=mix(diffuseColor,vec4(.30,.32,.31,.6),cr*.7); diffuseColor=mix(diffuseColor,vec4(.030,.003,.002,.86),bl);'); };
  const v = new THREE.Mesh(vis, vm); v.position.set(0, -.032, .002); if (visor) g.add(v); const hinge = new THREE.CylinderGeometry(.016, .016, .012, 20).rotateZ(Math.PI / 2); if (visor) for (const s of [-1, 1]) { const h = new THREE.Mesh(hinge, paint); h.position.set(s * .106, .012, .03); g.add(h); }
  g.position.copy(c); return g;
}
/** 下顎活動範圍：從轉軸往前看，低於嘴線的部分。[轉軸 y, 轉軸 z, 嘴線俯角起, 訖, 最低 y, 臉中線 x, 半寬] */
const chin = (y: number, z: number, a0: number, a1: number, low: number, x = 0, w = .08) => (p: THREE.Vector3) => p.z > z ? ss(Math.atan2(y - p.y, p.z - z), a0, a1) * ss(p.y, low, low + .03) * ss(p.z, z + .005, z + .035) * (1 - ss(Math.abs(p.x - x), w * .8, w)) : 0;
/** 噴吐者：防護衣殭屍（LxNazarov，CC BY 4.0） */
const HAZMAT: Model = { jaw: [0, 1.612, -.012], mouth: [0, 1.580, .076], eye: [.036, 1.673, .058], bite: -.30, gape: .27, thick: 1.12,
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
const ROTTEN: Model = { jaw: [0, 1.60, .035], bite: -.20, gape: .16, chin: chin(1.60, .035, .42, .62, 1.462), mouth: [0, 1.525, .12], eye: [.032, 1.635, .105],
  skin: `col=mix(vec3(L),col,.86)*vec3(.80,.77,.70)*(.34+.24*n1); col=mix(col,col*vec3(.72,.62,.60),sm(.45,.68,n2)*.6); rough=clamp(rough*.6+.34,.5,.9);
   float de=min(distance(P,eyeL),distance(P,eyeR)), hd=sm(.62,.70,abs(P.x)); col=mix(col,col*vec3(.55,.42,.38),hd*.7); col*=mix(1.,.55,sm(.034,.016,de)); 
   float bl=sm(.56,.64,fbm(P*vec3(13.,6.,13.)+seed*3.)+.12*sm(.20,.04,length(m*vec3(1.,.8,.8)))); col=mix(col,mix(vec3(.060,.007,.005),vec3(.018,.004,.003),n2),bl*.8); rough=mix(rough,.42,bl*.7);` };
/** 感染者 B：Sho 80 */
const OFFICE: Model = { jaw: [0, 1.575, .03], bite: -.17, gape: .20, chin: chin(1.575, .03, .38, .55, 1.44), mouth: [0, 1.53, .12], eye: [.037, 1.622, .10],
  skin: `col=mix(vec3(L),col,.80)*vec3(.74,.70,.66)*(.36+.26*n1)*mix(1.,.72,sm(.35,.7,L)); rough=clamp(rough*.55+.40,.55,.92); col=mix(col,vec3(.045,.036,.024),sm(.46,.74,n1*.6+n2*.42)*.45);` };
/** 奔跑者：shedmon */
const SKULL: Model = { jaw: [0, 1.70, .075], gape: -.95, chin: p => p.y < 1.715 && p.y > 1.505 && Math.abs(p.x) < .019 && (p.y > 1.60 || p.z > .125) ? ss(p.z + (p.y - 1.70) * .15, .066, .082) * ss(1.712 - p.y, 0, .05) : 0, mouth: [0, 1.72, .17], eye: [.034, 1.80, .165], hunch: .75, thick: .85,
  skin: `col=mix(vec3(L),col,.9)*(.42+.28*n1)*mix(1.,.72,sm(.35,.7,L)); rough=clamp(rough*.55+.34,.44,.85); height+=D*.0006; col=mix(col,vec3(.030,.006,.005),sm(.52,.66,n1*.7+n2*.32)*.55);` };
/** 爬行者：LasquetiSpice；衣領內補上髒汙的內衣，破口加深 */
const CRAWL: Model = { jaw: [0, 1.50, 0], bite: -.16, gape: .24, chin: chin(1.50, 0, .24, .44, 1.405, 0, .055), mouth: [0, 1.475, .075], eye: [.032, 1.545, .06], cut: true,
  skin: `float face=1.-sm(.07,.12,length(P-vec3(0.,1.51,.05))), chest=sm(1.345,1.325,P.y+.6*P.x*P.x)*step(1.0,P.y)*step(-.01,P.z)*(1.-sm(.10,.135,abs(P.x)));
   col=mix(vec3(L),col,.78)*vec3(.74,.72,.68)*(.62+.45*n1); rough=clamp(rough*.35+.56,.6,.95);
   vec3 vest=vec3(.17,.16,.14)*(.55+.7*n2); col=mix(col,vest,chest); nm=normalize(mix(nm,vec3(0.,0.,1.),chest*.85)); height=mix(height,(n2-.5)*.003,chest); rough=mix(rough,.9,chest);
   col=mix(col,vec3(.050,.040,.028)*(.6+.8*n3),sm(.42,.74,n1*.62+n2*.42)*.66*(1.-face*.8)); float bl=sm(.55,.65,fbm(P*vec3(11.,7.,11.)+seed)+chest*.03)*(1.-face*.8); col=mix(col,mix(vec3(.055,.007,.005),vec3(.015,.003,.003),n2),bl*.8);
   float de=min(distance(P,eyeL),distance(P,eyeR)); col=mix(col,vec3(.42,.38,.28),sm(.013,.009,de)*.55);` };
/** 裝甲巨漢：ItsKrish7；護具與頭盔為另外加上 */
const BERSERK: Model = { jaw: [-.05, 1.92, .48], bite: -.16, gape: .20, chin: chin(1.92, .48, .35, .50, 1.70, -.05, .125), mouth: [0, 1.7, .6], eye: [.035, 1.85, .6], thick: 1.25, hunch: .35, plates: true,
  skin: `col=mix(vec3(L),col,1.05)*vec3(.80,.76,.72)*(.62+.40*n1); rough=.62+.2*n2; height=D*.0022+(n3-.5)*.0009; float wet=sm(.04,.14,(ph.r-ph.g)/(ph.r+.03)*step(.02,ph.r))*sm(.45,.62,n2); rough=mix(rough,.36,wet*.7); float vr=sm(.88,.95,ridge(P*16.+n1*1.5)); col=mix(col,vec3(.05,.035,.05),vr*.35); height+=vr*.0007;` };
/** 自爆者：Deko；膿囊為另外加上 */
const BLOAT: Model = { jaw: [0, 1.70, .06], mouth: [0, 1.64, .30], eye: [.05, 1.75, .28], thick: 1.35, hunch: .55,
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
/** 跳躍者：Fridge；原稿為黃綠色，改為失血的灰白皮膚 */
const POUNCE: Model = { jaw: [0, 1.741, .263], bite: -.05, gape: .42, mouth: [0, 1.74, .34], eye: [.05, 1.87, .22], thick: .92,
  skin: `float D2=clamp((L-dot(lo,vec3(.33)))*9.,-1.,1.); col=mix(vec3(L),col,.16)*vec3(.96,.82,.76)*(.40+.52*n1); height+=D2*.0022; rough=.50+.22*n2;
   float st=ridge(vec3(P.x*7.,P.y*34.,P.z*34.)+n1*1.3), wr=ridge(P*vec3(30.,13.,30.)+n2); float limb=sm(.24,.34,abs(P.x)); height+=mix(wr,st,limb)*.0024; col*=mix(1.,.62+.5*mix(wr,st,limb),.7);
   float vr=sm(.84,.95,ridge(P*12.+n1*2.)); col=mix(col,vec3(.060,.018,.040),vr*.8); height+=vr*.0016; col=mix(col,vec3(.075,.012,.010),sm(.50,.66,fbm(P*vec3(8.,8.,8.)+seed))*.72); col=mix(col,vec3(.022,.016,.014),sm(.44,.70,fbm(P*5.+seed*2.))*.75);
   float tip=sm(.98,1.24,abs(P.x))+sm(.16,.03,P.y); col=mix(col,vec3(.045,.012,.010),clamp(tip,0.,1.)*.75); float in0=sm(.17,.05,length(m)); col=mix(col,vec3(.085,.010,.010),in0*.6*(1.-sm(.16,.30,dot(ph,vec3(.33))))); rough=mix(rough,.24,in0);` };
/** 暴君：KIFIR（CC BY-NC 4.0） */
const HUNTER: Model = { jaw: [0, 2.01, .22], bite: -.10, gape: .34, chin: p => ss(1.956 - p.y, 0, .007) * ss(p.y, 1.835, 1.865) * ss(p.z, .22, .31) * (1 - ss(Math.abs(p.x), .12, .15)), mouth: [0, 1.96, .34], eye: [.06, 2.10, .38], hunch: .3, thick: 1.4,
  skin: `col=mix(vec3(L),col,.92)*vec3(.74,.70,.68)*(.62+.42*n1); rough=clamp(rough*.6+.26,.40,.88); height+=D*.0014; float vr=sm(.88,.95,ridge(P*11.+n1*1.6)); col=mix(col,vec3(.055,.014,.020),vr*.5); height+=vr*.0012; col=mix(col,vec3(.032,.005,.004),sm(.54,.66,fbm(P*vec3(8.,4.,8.)+seed))*.7);` };
/** 暴君的弱點：腹部裂口中跳動的核心 */
function core(A: Anatomy, surf: Surf): [string, THREE.Object3D][] {
  const hm = new THREE.MeshStandardMaterial({ color: 0x3a0806, roughness: .2, emissive: 0xff3a10, emissiveIntensity: .5 }); hm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <emissivemap_fragment>', 'float q=1.-abs(2.*vn(vB*34.+vn(vB*24.)*2.)-1.),e=sm(.62,.95,q); diffuseColor.rgb*=.5+vn(vB*140.); totalEmissiveRadiance*=.05+e*e*1.1;'); };
  const g = new THREE.IcosahedronGeometry(.085, 12), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + (noise3(v.x * 38, v.y * 38, v.z * 38) - .5) * .5); v.y *= 1.25; v.z *= .7; v.toArray(p.array, i * 3); } g.computeVertexNormals();
  const c = A.at('spine2'), q = surf(c.clone().add(new THREE.Vector3(0, -.08, .02)), new THREE.Vector3(0, 0, 1)), heart = new THREE.Mesh(g, hm); heart.name = 'heart'; heart.position.set(0, -.08, (q?.p.z ?? c.z + .2) - c.z - .03); return [['spine2', heart]];
}
export const LOOKS: Record<string, Look> = {
  walker: look(1.3, ROTTEN, { blood: .7, wear: { tex: 'jean', nrm: 'jean_n', sat: .15, lum: .24, tear: .3, end: .17 } }),
  walker2: look(4.7, OFFICE), runner: look(8.2, SKULL), crawler: look(12.4, CRAWL), spitter: look(21.9, HAZMAT),
  brute: look(33.1, BERSERK, { blood: .8, attach: A => { const h = riotHelmet(A, 0x262b2f, false); h.scale.set(1.27, 1.17, 1.16); h.position.set(.001, .046, .052); h.rotation.set(-.16, 0, .06); return [['head', h]]; } }),
  leaper: look(39.6, POUNCE),
  bloater: look(27.4, BLOAT, { attach: sacs }),
  tyrant: look(45.7, HUNTER, { attach: core }),
};
/** 隊友：迷彩服、防彈背心與頭盔 */
export const SOLDIER: Look = { kind: 'soldier', seed: 3.3, pale: 0xb8947a, sallow: 0xa98468, livor: 0x9a705c, vein: 0xb08a78, veins: 0, hair: .9, hairColor: 0x7a6048, blood: 0, iris: 0x4a3626, wounds: [],
  skin: 'skin_runner', brow: 'brow1', wear: { tex: 'stripe', nrm: 'stripe_n', shoe: 'shoe4', sat: 0, lum: 1, dye: 2, color: 0x5c5a40, color2: 0x33381f, tear: 0, rough: .92 },
  plate: 0x35372a, armor: (p, _t, A) => Math.min(p.y - A.at('spine1').y - .0, A.at('neck').y - .06 - p.y + (Math.abs(p.x) - .07) * .5, (A.at('armL').x * .93 - Math.abs(p.x)) * .8),
  extra: 'float gd=min(distance(P,handL),distance(P,handR)); float gl=1.-sm(.165,.17,gd); col=mix(col,vec3(.022,.021,.018)*(.7+.6*fbm(P*90.)),gl); rough=mix(rough,.75,gl); height+=gl*ridge(P*60.)*.0006;', attach: A => [['head', riotHelmet(A, 0x4a4b38, false)]] };
