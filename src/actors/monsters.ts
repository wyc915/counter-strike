import type { Look, Surf } from './skins';
import { noise3 } from './skins';
import { type Anatomy, NOISE } from './body';
import type { Model } from './imported';
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;
/** 鎮暴頭盔：盔體、護頸與破裂的面罩 */
function riotHelmet(A: Anatomy, color = 0x14171b, visor = true) {
  const g = new THREE.Group(), c = new THREE.Vector3(0, A.eye.y + .035, A.at('head').z - .002).sub(A.at('head')), paint = new THREE.MeshStandardMaterial({ color, roughness: visor ? .42 : .85, metalness: .3, side: THREE.DoubleSide });
  paint.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nfloat q=fbm(vB*60.),z=sm(.86,.91,ridge(vec3(vB.x*70.+vB.y*170.,vB.yz*80.)))*sm(.5,.66,fbm(vB*26.)); diffuseColor.rgb=mix(diffuseColor.rgb*(.55+q),vec3(.13),z*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.036,.024),sm(.42,.7,fbm(vB*14.+7.))*.6); ' + (visor ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.003,.003),sm(.56,.60,fbm(vB*vec3(34.,14.,34.)+4.)));' : '')); };
  const rx = .1, ry = .125, rz = .125, P: number[] = [], I: number[] = [], U = 56, W = 30;
  for (let j = 0; j <= W; j++) for (let i = 0; i <= U; i++) { const a = i / U * Math.PI * 2, face = ss(Math.cos(a), .15, .55), end = visor ? THREE.MathUtils.lerp(2.12, 1.16, face) : THREE.MathUtils.lerp(1.98, 1.36, face) + .22 * Math.exp(-Math.pow((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - 1.65) / .38, 2)), t = j / W * end, k = 1 + .05 * ss(j, W - 3, W) + .03 * (1 - face) * ss(t, 1.5, 2.1); P.push(Math.sin(a) * Math.sin(t) * rx * k, Math.cos(t) * ry, Math.cos(a) * Math.sin(t) * rz * k); if (i < U && j < W) { const o = j * (U + 1) + i; I.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); } }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shell.setIndex(I); shell.computeVertexNormals(); g.add(new THREE.Mesh(shell, paint));
  const vis = new THREE.CylinderGeometry(.112, .104, .13, 40, 1, true, -1.15, 2.3); vis.scale(1, 1, 1.22); const vm = new THREE.MeshPhysicalMaterial({ color: 0x2a302c, roughness: .16, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }); vm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB; ${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\nvec2 ip=vec2(atan(vB.x,vB.z)*.115,vB.y)-vec2(.050,.012); float ia=atan(ip.y,ip.x),ir=length(ip); if(ir<.034+.022*vn(vec3(ia*2.6,3.,1.))+.010*vn(vec3(ia*9.,1.,5.)))discard; float cr=sm(.007,.0,abs(fract(ia*2.2+vn(vec3(ir*60.,ia*2.,2.))*.22)-.5)*ir*9.)*sm(.15,.05,ir),haze=sm(.4,.75,fbm(vB*60.)),bl=sm(.615,.64,fbm(vB*vec3(75.,34.,75.)+2.))+sm(.80,.84,vn(vB*330.))*sm(.45,.6,vn(vB*30.+4.)); bl=min(bl,1.); diffuseColor=mix(diffuseColor,vec4(.20,.19,.165,.55),haze*.5); diffuseColor=mix(diffuseColor,vec4(.30,.32,.31,.6),cr*.7); diffuseColor=mix(diffuseColor,vec4(.030,.003,.002,.86),bl);'); };
  const v = new THREE.Mesh(vis, vm); v.position.set(0, -.032, .002); if (visor) g.add(v); const hinge = new THREE.CylinderGeometry(.016, .016, .012, 20).rotateZ(Math.PI / 2); if (visor) for (const s of [-1, 1]) { const h = new THREE.Mesh(hinge, paint); h.position.set(s * .106, .012, .03); g.add(h); }
  g.position.copy(c); return g;
}
/** 噴吐者：防護衣殭屍（LxNazarov，CC BY 4.0） */
const HAZMAT: Model = { jaw: [0, 1.612, -.012], mouth: [0, 1.580, .076], eye: [.036, 1.673, .058], bite: -.30, thick: 1.12,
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
const ARMOR_SHAPE: Look['armor'] = (p, t, A) => { const w = A.at('spine1').y, n = A.at('neck').y, knee = A.at('shinL').y, hip = A.at('thighL').y, x = Math.abs(p.x), arm = A.at('armL').x, leg = Math.abs(x - THREE.MathUtils.lerp(A.at('shinL').x, A.at('thighL').x, (p.y - knee) / (hip - knee)));
      if (p.y > w - .02 && x < arm * .93) return Math.min(p.y - w + .01, n - .075 - p.y + Math.max(0, x - .06) * .9, arm * .93 - x);
      if (p.y > w) { const out = p.y - THREE.MathUtils.lerp(A.at('armL').y, A.at('handL').y, t); return t < .36 ? Math.min((t - .03) * .7, (.32 - t) * .7, out + .035) : Math.min((t - .56) * .7, (.92 - t) * .7, out + .03); }
      const f = p.z - A.at('shinL').z; return p.y > knee + .13 ? Math.min(p.y - knee - .15, hip - .10 - p.y, .075 - leg, f + .02) : p.y > knee - .065 ? Math.min(knee + .10 - p.y, p.y - knee + .055, .075 - leg, f + .01) : Math.min(knee - .085 - p.y, p.y - .16, .065 - leg, f + .02); };
/** 感染者 A：Aiden Studios；褲子為另外加上 */
const ROTTEN: Model = { jaw: [0, 1.545, .02], mouth: [0, 1.525, .12], eye: [.032, 1.635, .105],
  skin: `col=mix(vec3(L),col,.86)*vec3(.80,.77,.70)*(.34+.24*n1); col=mix(col,col*vec3(.72,.62,.60),sm(.45,.68,n2)*.6); rough=clamp(rough*.6+.34,.5,.9);
   float de=min(distance(P,eyeL),distance(P,eyeR)), hd=sm(.62,.70,abs(P.x)); col=mix(col,col*vec3(.55,.42,.38),hd*.7); col*=mix(1.,.55,sm(.034,.016,de)); 
   float bl=sm(.56,.64,fbm(P*vec3(13.,6.,13.)+seed*3.)+.12*sm(.20,.04,length(m*vec3(1.,.8,.8)))); col=mix(col,mix(vec3(.060,.007,.005),vec3(.018,.004,.003),n2),bl*.8); rough=mix(rough,.42,bl*.7);` };
/** 感染者 B：Sho 80 */
const OFFICE: Model = { jaw: [0, 1.57, .02], mouth: [0, 1.53, .12], eye: [.037, 1.622, .10],
  skin: `col=mix(vec3(L),col,.80)*vec3(.74,.70,.66)*(.36+.26*n1)*mix(1.,.72,sm(.35,.7,L)); rough=clamp(rough*.55+.40,.55,.92); col=mix(col,vec3(.045,.036,.024),sm(.46,.74,n1*.6+n2*.42)*.45);` };
/** 奔跑者：shedmon */
const SKULL: Model = { jaw: [0, 1.77, .10], mouth: [0, 1.72, .17], eye: [.034, 1.80, .165], hunch: .75, thick: .85,
  skin: `col=mix(vec3(L),col,.9)*(.42+.28*n1)*mix(1.,.72,sm(.35,.7,L)); rough=clamp(rough*.55+.34,.44,.85); height+=D*.0006; col=mix(col,vec3(.030,.006,.005),sm(.52,.66,n1*.7+n2*.32)*.55);` };
/** 爬行者：LasquetiSpice；衣領內補上髒汙的內衣，破口加深 */
const CRAWL: Model = { jaw: [0, 1.50, -.01], mouth: [0, 1.475, .075], eye: [.032, 1.545, .06], cut: true,
  skin: `float face=1.-sm(.07,.12,length(P-vec3(0.,1.51,.05))), chest=sm(1.345,1.325,P.y+.6*P.x*P.x)*step(1.0,P.y)*step(-.01,P.z)*(1.-sm(.10,.135,abs(P.x)));
   col=mix(vec3(L),col,.78)*vec3(.74,.72,.68)*(.62+.45*n1); rough=clamp(rough*.35+.56,.6,.95);
   vec3 vest=vec3(.17,.16,.14)*(.55+.7*n2); col=mix(col,vest,chest); nm=normalize(mix(nm,vec3(0.,0.,1.),chest*.85)); height=mix(height,(n2-.5)*.003,chest); rough=mix(rough,.9,chest);
   col=mix(col,vec3(.050,.040,.028)*(.6+.8*n3),sm(.42,.74,n1*.62+n2*.42)*.66*(1.-face*.8)); float bl=sm(.55,.65,fbm(P*vec3(11.,7.,11.)+seed)+chest*.03)*(1.-face*.8); col=mix(col,mix(vec3(.055,.007,.005),vec3(.015,.003,.003),n2),bl*.8);
   float de=min(distance(P,eyeL),distance(P,eyeR)); col=mix(col,vec3(.42,.38,.28),sm(.013,.009,de)*.55);` };
/** 裝甲巨漢：Luka25876；壓低紅色，改為屍斑膚色與暗色血痂 */
const MUTANT: Model = { jaw: [0, 1.86, .02], mouth: [0, 1.83, .135], eye: [.035, 1.915, .12], thick: 1.35,
  skin: `ph=pow(textureLod(photoT,T,2.2).rgb,vec3(2.2)); L=dot(ph,vec3(.33)); D=clamp((L-dot(lo,vec3(.33)))*4.,-1.,1.); nm=textureLod(nrmT,T,1.6).xyz*2.-1.; height=D*.0008+(vn(P*800.)-.5)*.00016;
   float red=sm(.30,.80,(ph.r-ph.g)/(ph.r+.01)), l2=dot(ph,vec3(.45,.4,.15)); vec3 fl=mix(vec3(.105,.085,.070),vec3(.25,.215,.175),sm(.02,.45,ph.r))*(.55+.7*n1), sc=mix(vec3(.022,.006,.005),vec3(.105,.030,.022),sm(.05,.6,ph.r))*(.6+.7*n2);
   col=mix(fl,sc,red*sm(.34,.60,n1*.65+n2*.4+red*.12)); col*=1.+D*.35; float vr=sm(.87,.95,ridge(P*15.+n1*1.5)); col=mix(col,vec3(.05,.040,.055),vr*.5); height+=vr*.0008; rough=.60+.22*n2; col=mix(col,vec3(.045,.036,.026),sm(.45,.72,fbm(P*9.+3.))*.5);` };
/** 暴君：KIFIR（CC BY-NC 4.0） */
const HUNTER: Model = { jaw: [0, 2.0, .28], mouth: [0, 1.96, .34], eye: [.06, 2.10, .38], hunch: .3, thick: 1.4,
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
  brute: look(33.1, MUTANT, { blood: .8, wear: { tex: 'jean', nrm: 'jean_n', shoe: 'shoe4', sat: 0, lum: 1, dye: 1, color: 0x20252d, tear: .2, end: .075 },
    // 背心、肩甲、前臂護板、大腿板、護膝與護脛；回傳離板緣的距離
    armor: ARMOR_SHAPE, attach: A => { const h = riotHelmet(A); h.scale.setScalar(1.06); return [['head', h]]; } }),
  tyrant: look(45.7, HUNTER, { attach: core }),
};
/** 隊友：迷彩服、防彈背心與頭盔 */
export const SOLDIER: Look = { kind: 'soldier', seed: 3.3, pale: 0xb8947a, sallow: 0xa98468, livor: 0x9a705c, vein: 0xb08a78, veins: 0, hair: .9, hairColor: 0x7a6048, blood: 0, iris: 0x4a3626, wounds: [],
  skin: 'skin_runner', brow: 'brow1', wear: { tex: 'stripe', nrm: 'stripe_n', shoe: 'shoe4', sat: 0, lum: 1, dye: 2, color: 0x5c5a40, color2: 0x33381f, tear: 0, rough: .92 },
  plate: 0x35372a, armor: (p, _t, A) => Math.min(p.y - A.at('spine1').y - .0, A.at('neck').y - .06 - p.y + (Math.abs(p.x) - .07) * .5, (A.at('armL').x * .93 - Math.abs(p.x)) * .8),
  extra: 'float gd=min(distance(P,handL),distance(P,handR)); float gl=1.-sm(.165,.17,gd); col=mix(col,vec3(.022,.021,.018)*(.7+.6*fbm(P*90.)),gl); rough=mix(rough,.75,gl); height+=gl*ridge(P*60.)*.0006;', attach: A => [['head', riotHelmet(A, 0x4a4b38, false)]] };
