import * as THREE from 'three';
import { type Anatomy, anatomy, bakedMaterial, bakeMaps, bodyGeometry, type Kind, type Sculpt } from './body';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), C = (h: number) => new THREE.Color(h);
/** CPU 端雜訊，供幾何起伏使用 */
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = (a: number, b: number, t: number) => a + (b - a) * t;
  const q = (dz: number) => L(L(hash(i, j, k + dz), hash(i + 1, j, k + dz), u), L(hash(i, j + 1, k + dz), hash(i + 1, j + 1, k + dz), u), v); return L(q(0), q(1), w);
}
const ss = THREE.MathUtils.smoothstep;

export interface Look {
  kind: Kind; seed: number;
  pale: number; sallow: number; livor: number; vein: number; veins: number;
  /** 0 光頭，1 全髮 */ hair: number; hairColor: number;
  blood: number; iris: number; eyeGlow?: number;
  /** 傷口：骨頭名、偏移、半徑（m） */ wounds: [string, V3, number][];
  shirt?: { color: number; color2: number; pattern: 0 | 1 | 2 | 3; sleeve: number; tear: number; bottom?: number };
  pants?: { color: number; end: number; tear: number }; shoes?: number;
  sculpt?: Sculpt; /** 額外皮膚著色 */ extra?: string;
  /** 護甲顏色 */ plate?: number; /** 護甲範圍：離邊緣的距離（m），≤0 為沒有護甲 */ armor?: (p: THREE.Vector3, arm: number, A: Anatomy) => number; attach?: (A: Anatomy) => [string, THREE.Object3D][];
}
type V3 = [number, number, number];
const SKIN = `
 float big=fbm(P*6.+seed), mid=fbm(P*24.+seed*2.); col=mix(pale,sallow,sm(.38,.62,big+(mid-.5)*.4));
 col=mix(col,livor,sm(.48,.72,fbm(P*9.+seed+11.))*.55); col*=.55+.42*fbm(P*70.+seed);
 float ends=max(1.-sm(.05,.42,P.y),1.-sm(.06,.24,min(distance(P,handL),distance(P,handR)))); col=mix(col,livor*.62,ends*.6);
 float vr=ridge(P*13.+vec3(fbm(P*7.+seed)*1.7)); float ve=sm(.79,.9,vr)*sm(.42,.6,fbm(P*3.6+seed*3.))*veins; col=mix(col,vein,ve*.6); height+=ve*.0007;
 height+=(vn(P*1100.)-.5)*.00016+(fbm(P*150.+seed)-.5)*.0008+(ridge(P*vec3(60.,190.,60.))-.5)*.0004; rough=.62-.12*mid+.1*vn(P*400.);
 float de=min(distance(P,eyeL),distance(P,eyeR))+(mid-.5)*.012, so=1.-sm(.017,.036,de); col=mix(col,vec3(.075,.022,.028),so*.82*min(1.,veins+.1));
 // 頭髮
 vec3 hr=P-head; float hm=sm(-.006,.012,hr.y*.75-hr.z*.62-.028+(fbm(P*55.)-.5)*.05)*sm(-.005,.03,hr.y+.0)*hairy; hm*=sm(.32,.5,fbm(P*16.+seed*5.)+hairy*.28);
 float st=vn(vec3(atan(hr.x,hr.z)*70.,hr.y*50.,1.)); col=mix(col,hairCol*(.25+.5*st),hm*.95); height+=hm*(st-.3)*.002; rough=mix(rough,.55,hm);
 // 傷口：外圈瘀血、內部撕裂的肌肉
 for(int i=0;i<WN;i++){ vec4 w=wounds[i]; if(w.w<=0.)continue; float d=distance(P,w.xyz)/w.w+(fbm(P*38.+seed)-.5)*1.1; float br=1.-sm(.9,1.9,d), inn=1.-sm(.72,.84,d);
  col=mix(col,vec3(.13,.035,.055),br*.6); vec3 fl=mix(vec3(.075,.007,.005),vec3(.018,.002,.002),sm(.35,.7,fbm(P*vec3(60.,150.,60.)))); fl=mix(fl,vec3(.2,.12,.06),sm(.62,.75,fbm(P*90.+3.))*.6);
  col=mix(col,fl,inn); height+=-inn*.004+inn*ridge(P*vec3(70.,170.,70.))*.004+sm(.98,.84,d)*sm(.7,.84,d)*.0022; rough=mix(rough,.24,inn); }
 // 口部血跡與滴流
 vec3 mr=P-mouth; float front=sm(-.05,.0,mr.z+.02+max(0.,-mr.y)*.25); float dm=length(mr*vec3(.85,1.,.7)); float bl=1.-sm(.018,.05+.035*blood,dm+(fbm(P*45.+seed)-.5)*.045);
 float dr=sm(.5,.62,vn(vec3(P.x*75.+seed,P.y*4.,seed))+.25*fbm(P*30.))*sm(.02,-.02,mr.y)*sm(-.12-.28*blood,-.03,mr.y)*(1.-sm(.03,.075,abs(mr.x)))*front; bl=max(bl*front,dr)*min(1.,blood*1.6);
 float splat=sm(.66,.7,fbm(P*17.+seed*7.))*sm(.45,.6,fbm(P*3.+seed))*blood; bl=max(bl,splat*.85);
 vec3 bc=mix(vec3(.085,.005,.004),vec3(.02,.002,.002),sm(.3,.7,fbm(P*26.+4.))); col=mix(col,bc,bl*.93); rough=mix(rough,.3+.3*fbm(P*50.),bl); height+=bl*.0005;
 float grime=sm(.42,.72,fbm(P*11.+seed*4.))*.75; col=mix(col,vec3(.035,.027,.018),grime*.7);
 if(abs(mr.x)<.027&&abs(mr.y)<.024&&mr.z<-.012&&mr.z>-.055){col=vec3(.018,.002,.002);rough=.7;}
 EXTRA`;
const MISC = `
 if(part>2.5){ bool l=P.x>0.; vec3 ec=l?eyeL:eyeR; vec3 dir=normalize(vec3(l?-.05:.05,-.02,1.)), d=normalize(P-ec); float c=dot(d,dir); float a=atan(dot(d,vec3(0,1,0)),dot(d,vec3(1,0,0)));
   col=mix(vec3(.40,.33,.20),vec3(.30,.05,.035),sm(.55,.85,ridge(vec3(a*3.,c*6.,seed)))*sm(.97,.5,c)*.9+.12); col=mix(col,iris*(.55+.8*vn(vec3(a*22.,c*30.,1.))),sm(.80,.83,c)); col=mix(col,vec3(.01),sm(.962,.972,c)*.9); col=mix(col,vec3(.45,.46,.4),.10); rough=.12; height=0.; }
 else if(part>1.5){ col=vec3(.20,.035,.035)*(.6+.8*fbm(P*120.)); rough=.6; col*=.4; }
 else if(part>.5){ float y=vn(vec3(P.x*420.,P.y*90.,seed)); col=mix(vec3(.16,.115,.05),vec3(.05,.025,.01),y*.8); col=mix(col,vec3(.13,.012,.01),sm(.45,.62,fbm(P*130.+seed))); rough=.6; }`;
const CLOTH = `
 float arm=max(dot(P-armL,normalize(handL-armL)),dot(P-armR,normalize(handR-armR)))/distance(armL,handL); bool shoe=P.y<shoeY; float rag=(fbm(P*42.+seed)-.5), rag2=(fbm(P*9.+seed*3.)-.5);
 bool up=P.y>waist+.012*(vn(P*14.)-.5)+rag*.02; float wv=vn(P*vec3(900.,900.,900.));
 if(shoe){ col=shoeCol*(.6+.8*fbm(P*40.)); rough=.55; height=(fbm(P*120.)-.5)*.0008; if(P.y<.024){col=vec3(.018);rough=.9;} float la=sm(.4,.6,sin(P.y*420.+P.z*300.)*.5+.5)*(1.-sm(.012,.02,abs(abs(P.x)-footX))); col=mix(col,vec3(.12,.11,.09),la*.6*step(.05,P.y)); height+=la*.001; if(shoeOn<.5)alpha=0.; }
 else if(up){ col=shirtA; if(pat>2.5)col=camo(P,shirtA,shirtB); else if(pat>1.5){ float s=sm(.45,.55,fract(P.y*9.)); col=mix(shirtA,shirtB,s); } else if(pat>.5){ float u=(abs(n.z)>.6?P.x:P.z)*16., v=P.y*16.; float gx=sm(.42,.5,abs(fract(u)-.5)+.12),gy=sm(.42,.5,abs(fract(v)-.5)+.12); col=mix(shirtA,shirtB,(gx+gy)*.5); col*=.85+.3*step(.5,fract(u*4.+v*4.)); }
   height=(wv-.5)*.0005; rough=.88; float pl=1.-sm(.004,.0055,abs(P.x)); if(pat<1.5&&pat>.5&&P.z>0.){height+=pl*.001; col*=1.-.25*pl;}
   alpha=step(arm+rag*.10,sleeve)*step(rag*.05+bottom,P.y)*step(P.y,neckY-.02-.55*max(0.,.085-abs(P.x))*sm(-.02,.06,P.z-neckC.z)+rag*.008); if(sleeve<=0.)alpha=0.;
   float t=fbm(P*6.5+seed*9.)+rag*.55; alpha*=step(t,1.-tearS); col*=1.-.6*sm(1.-tearS-.06,1.-tearS,t); }
 else { col=(pat>2.5?camo(P,pantC,shirtB):pantC)*(.8+.4*fbm(P*60.)); float tw=.5+.5*sin((P.x+P.y+P.z)*2600.); height=(tw-.5)*.0003+(wv-.5)*.0003; rough=.9; float seam=1.-sm(.002,.0035,abs(P.z-hipZ)); height+=seam*.001; col=mix(col,col*1.7,sm(.5,.75,fbm(P*5.+2.))*sm(.0,.1,P.z)*.5);
   float belt=step(waist-.045,P.y); col=mix(col,vec3(.03,.02,.014),belt); rough=mix(rough,.5,belt); height+=belt*.002;
   alpha=step(pantEnd,P.y+rag*.06); float t=fbm(P*7.+seed*5.)+rag*.6; alpha*=max(belt,step(t,1.-tearP)); col*=1.-.55*sm(1.-tearP-.06,1.-tearP,t); if(pantOn<.5)alpha=0.; }
 float grime=sm(.35,.75,fbm(P*8.+seed)); col=mix(col,vec3(.05,.038,.024),grime*.62+.35*(1.-sm(.05,.5,P.y))); vec3 mr=P-mouth; float bb=sm(.52,.64,fbm(P*vec3(13.,6.,13.)+seed*2.)+.35*blood*sm(.45,.05,-mr.y)*(1.-sm(.05,.16,abs(mr.x)))*step(0.,P.z)-.05); col=mix(col,vec3(.04,.004,.0035),bb*min(1.,blood*1.4)*.92); rough=mix(rough,.6,bb*.7);
 height+=(fbm(P*30.+seed)-.5)*.003;`;

/** 衣物覆蓋範圍：用於把皮膚往內縮，避免從布料穿出 */
export function dress(L: Look) {
  const A = anatomy(L.kind), waist = A.at('spine1').y + .05, hand = A.at('handL'), arm = A.at('armL'), ad = hand.clone().sub(arm), al = ad.length(); ad.normalize();
  const armT = (p: THREE.Vector3) => (Math.abs(p.x) - arm.x) * ad.x / al + (p.y - arm.y) * ad.y / al + (p.z - arm.z) * ad.z / al;
  const bottom = L.shirt?.bottom ?? waist - .13, pe = L.pants?.end ?? 9, neckY = A.at('neck').y + .015, shoeY = A.at('footL').y + .035;
  const covered = (p: THREE.Vector3) => { const t = armT(p); if (p.y > waist) return !!L.shirt && p.y > bottom + .03 && p.y < neckY - .05 && t < L.shirt.sleeve - .05; return p.y < shoeY - .01 ? L.shoes !== undefined : !!L.pants && p.y > pe + .04; };
  return { A, waist, arm, hand, al, armT, bottom, neckY, shoeY, covered };
}
export function buildLook(r: THREE.WebGLRenderer, L: Look, size = 2048, more: Record<string, THREE.Vector3> = {}) {
  const D = dress(L), { A, waist, neckY, shoeY, armT } = D, W = L.wounds.map(([b, o, s]) => new THREE.Vector4(...A.at(b).add(V(...o)).toArray(), s)); while (W.length < 8) W.push(new THREE.Vector4(0, -9, 0, 0));
  const eyeL = A.eye, jaw = A.at('jaw'), jt = A.end('jaw'), mouth = V(0, THREE.MathUtils.lerp(jaw.y, jt.y, .42) - .004, A.eye.z + .005);
  const skinSculpt: Sculpt = (p, n, part) => {
    if (part !== 'body') return; let d = 0;
    if (D.covered(p)) d -= .007; for (const w of W) if (w.w > 0) { const q = p.distanceTo(V(w.x, w.y, w.z)) / w.w; d -= (1 - ss(q, .4, 1)) * Math.min(.012, w.w * .22); }
    return d + (L.sculpt?.(p, n, part) || 0);
  };
  const u: Record<string, THREE.IUniform> = { seed: { value: L.seed }, pale: { value: C(L.pale) }, sallow: { value: C(L.sallow) }, livor: { value: C(L.livor) }, vein: { value: C(L.vein) }, veins: { value: L.veins }, hairy: { value: L.hair }, hairCol: { value: C(L.hairColor) }, blood: { value: L.blood }, iris: { value: C(L.iris) },
    wounds: { value: W }, mouth: { value: mouth }, head: { value: A.at('head') }, eyeL: { value: eyeL }, eyeR: { value: V(-eyeL.x, eyeL.y, eyeL.z) }, handL: { value: A.end('handL') }, handR: { value: A.end('handR') }, ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, { value: v }])) };
  const skin = bodyGeometry(L.kind, ['body', 'teeth', 'tongue', 'eyes'], skinSculpt), baked = bakeMaps(r, skin, `if(part<.5){${SKIN.replace('WN', '8').replace('EXTRA', L.extra ?? '')}}else{${MISC}}`, u, size);
  const out = { A, armor: null as null | { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }, attach: [] as [string, THREE.Object3D][], hair: L.hair > .1 ? hairShells(L) : null, skin: { geo: skin, mat: bakedMaterial(baked) }, cloth: null as null | { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }, mouth };
  if (L.shirt || L.pants || L.shoes !== undefined) {
    const s = L.shirt ?? { color: 0, color2: 0, pattern: 0, sleeve: 0, tear: 0 }, foot = A.at('footL');
    const geo = bodyGeometry(L.kind, ['cloth'], (p, n) => { const k = L.seed * 3.1; const x = L.sculpt?.(p, n, 'cloth') || 0;
      if (p.y < shoeY) { if (p.y < .02) { p.y = Math.min(p.y, -.0) - .004; return .004; } return .009; }
      const f = Math.pow(Math.abs(noise3(p.x * 9 + k, p.y * 22, p.z * 9 + k) * 2 - 1), .7), t = armT(p);
      if (p.y > waist) { const hang = ss(A.at('chest').y - p.y, .0, .28), sl = ss(t, .1, .6); return x + .014 + hang * .024 + sl * .013 - f * (.008 + hang * .017 + sl * .013); }
      const lo = 1 - ss(p.y, .1, .5); return x + .013 + lo * .02 - f * (.007 + lo * .017); }, p => (p.y > waist ? !!L.shirt && armT(p) < s.sleeve + .12 && p.y > D.bottom - .06 : p.y < shoeY ? L.shoes !== undefined : !!L.pants && p.y > L.pants.end - .08));
    const cu = { ...u, waist: { value: waist }, neckY: { value: neckY }, neckC: { value: A.at('neck') }, shoeY: { value: shoeY }, armL: { value: A.at('armL') }, armR: { value: A.at('armR') }, shirtA: { value: C(s.color) }, shirtB: { value: C(s.color2) }, pat: { value: s.pattern }, sleeve: { value: s.sleeve }, tearS: { value: s.tear }, bottom: { value: D.bottom },
      pantC: { value: C(L.pants?.color ?? 0) }, pantEnd: { value: L.pants?.end ?? 0 }, tearP: { value: L.pants?.tear ?? 0 }, pantOn: { value: L.pants ? 1 : 0 }, shoeCol: { value: C(L.shoes ?? 0) }, shoeOn: { value: L.shoes === undefined ? 0 : 1 }, footX: { value: foot.x }, hipZ: { value: A.at('thighL').z } };
    for (const k of ['pale', 'sallow', 'livor', 'vein', 'veins', 'hairy', 'hairCol', 'iris', 'wounds', 'head', 'eyeL', 'eyeR', ...Object.keys(more)]) delete (cu as Record<string, unknown>)[k];
    const uv = geo.attributes.uv, box = new THREE.Box2(); for (let i = 0; i < uv.count; i++) box.expandByPoint(new THREE.Vector2(uv.getX(i), uv.getY(i))); const e = .004; const sx = box.max.x - box.min.x, sy = box.max.y - box.min.y;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, e + (uv.getX(i) - box.min.x) / sx * (1 - 2 * e), e + (uv.getY(i) - box.min.y) / sy * (1 - 2 * e));
    out.cloth = { geo, mat: bakedMaterial(bakeMaps(r, geo, CLOTH, cu, size), { alphaTest: .5, side: THREE.DoubleSide }) };
  }
  if (L.armor) { // 外推的模壓護甲：邊緣收回貼身，形成厚度
    const keep = L.armor, h = (p: THREE.Vector3) => keep(p, armT(p), A), geo = bodyGeometry(L.kind, ['cloth'], p => .002 + .052 * ss(h(p), 0, .09), p => h(p) > 0), uv = geo.attributes.uv;
    const lo = [9, 9], hi = [-9, -9]; for (let i = 0; i < uv.count; i++) { lo[0] = Math.min(lo[0], uv.getX(i)); hi[0] = Math.max(hi[0], uv.getX(i)); lo[1] = Math.min(lo[1], uv.getY(i)); hi[1] = Math.max(hi[1], uv.getY(i)); }
    for (let i = 0; i < uv.count; i++) uv.setXY(i, .004 + (uv.getX(i) - lo[0]) / (hi[0] - lo[0]) * .992, .004 + (uv.getY(i) - lo[1]) / (hi[1] - lo[1]) * .992);
    out.armor = { geo, mat: bakedMaterial(bakeMaps(r, geo, ARMOR, { seed: { value: L.seed }, blood: { value: L.blood }, plateC: { value: L.plate === undefined ? new THREE.Color(.030, .033, .038) : C(L.plate) } }, size), { metalness: .25, side: THREE.DoubleSide }) };
  }
  if (L.attach) out.attach = L.attach(A);
  return out;
}
const ARMOR = `
 float sc=fbm(P*vec3(30.,9.,30.)+seed); col=plateC*(.7+.7*fbm(P*50.)); rough=.42+.25*sc; height=(fbm(P*90.)-.5)*.0006;
 float scr=sm(.80,.86,ridge(vec3(P.x*13.+P.y*40.,P.y*9.,P.z*21.)))*sm(.45,.6,fbm(P*7.+2.)); col=mix(col,vec3(.20,.19,.18),scr*.7); height-=scr*.0006;
 float rib=sm(.10,.05,abs(fract(P.y*8.)-.5)); height-=rib*.004; col*=1.-.6*rib; float mid=1.-sm(.003,.006,abs(P.x)); height-=mid*.003; col*=1.-.5*mid;
 float bl=sm(.56,.66,fbm(P*vec3(12.,5.,12.)+seed*2.)+.1*blood)*step(.01,blood); col=mix(col,vec3(.05,.005,.004),bl*.9); rough=mix(rough,.35,bl); col=mix(col,vec3(.06,.046,.03),sm(.45,.75,fbm(P*8.+seed))*.6);`;
export type Built = ReturnType<typeof buildLook>;

/** 短髮：沿頭皮外推多層薄殼，以髮絲圖樣做透空 */
export function hairShells(L: Look, len = .010, layers = 9) {
  const A = anatomy(L.kind), h = A.at('head'), mask = (p: THREE.Vector3) => { const y = p.y - h.y, z = p.z - h.z; return ss(y * .75 - z * .62 - .028 + (noise3(p.x * 60, p.y * 60, p.z * 60) - .5) * .02, -.004, .016) * ss(y, .0, .03) * (1 - ss(Math.abs(p.x), .055, .072) * (1 - ss(y, .055, .085))); };
  const g = bodyGeometry(L.kind, ['body'], undefined, p => p.y > h.y && mask(p) > .02), src = g.index!.array, used = new Map<number, number>(), order: number[] = []; for (const i of src) if (!used.has(i)) { used.set(i, order.length); order.push(i); }
  const n = order.length, P: number[] = [], N: number[] = [], B: number[] = [], S: number[] = [], W: number[] = [], K: number[] = [], I: number[] = [], v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let l = 1; l <= layers; l++) { const t = l / layers; order.forEach(i => { v.fromBufferAttribute(g.attributes.position, i); q.fromBufferAttribute(g.attributes.normal, i); B.push(v.x - h.x, v.y - h.y, v.z - h.z); K.push(t, mask(v)); const d = v.clone().sub(h).setY(0).normalize(); const w = noise3(v.x * 45, v.y * 45, v.z * 45) - .5;
      v.addScaledVector(q, len * t).addScaledVector(d, len * t * t * .35 + w * len * t * .8); v.y -= len * t * t * .5; P.push(v.x, v.y, v.z); N.push(q.x, q.y, q.z); for (let k = 0; k < 4; k++) { S.push(g.attributes.skinIndex.getComponent(i, k)); W.push(Math.round(g.attributes.skinWeight.getComponent(i, k) * 255)); } });
    for (const i of src) I.push(used.get(i)! + (l - 1) * n); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('root', new THREE.Float32BufferAttribute(B, 3)); o.setAttribute('shell', new THREE.Float32BufferAttribute(K, 2)); o.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(S, 4)); o.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(W, 4, true)); o.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ color: L.hairColor, roughness: .7, side: THREE.DoubleSide }), hair = L.hair, seed = L.seed;
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 root; attribute vec2 shell; varying vec3 vR; varying vec2 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=root;vK=shell;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; varying vec2 vK; float hh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);} float hn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=0.;for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,k>>2);vec3 w=mix(1.-f,f,o);a+=w.x*w.y*w.z*hh(i+o);}return a;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat st=hn(vR*vec3(700.,700.,700.)); float cl=hn(vR*120.+${seed.toFixed(1)}); float patch0=hn(vR*28.+${(seed * 5).toFixed(1)}); if(st*.75+cl*.35<vK.x*.72+.14||vK.y<.25+.3*cl||patch0>${(.25 + hair * .75).toFixed(2)})discard; diffuseColor.rgb*=(.25+vK.x*.9)*(.6+.8*st);`); };
  return { geo: o, mat: m };
}
