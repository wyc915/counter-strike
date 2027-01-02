import * as THREE from 'three';
import { by } from '../render/quality';
import type { Surf } from './skin';
import { depth, ground } from '../core/city';
import type { Pickup } from '../core/sim';
import type { Sight } from '../core/sights';
import { POOL } from './creatures';

/** 彈孔與血跡：固定數量循環使用 */
/** 各種表面的彈孔在著色器裡的編號與大小（m）：石材崩落、木頭纖維撕裂、鐵板翻邊露底、玻璃放射裂紋、布料小孔、泥土淺坑 */
const HOLE: Record<Surf, [number, number]> = { stone: [0, .12], wood: [1, .12], metal: [2, .09], glass: [3, .26], soft: [4, .06], soil: [5, .13] };
export class Decals {
  readonly root = new THREE.Group(); private holes: THREE.InstancedMesh; private blood: THREE.InstancedMesh; private i = 0; private j = 0; private o = new THREE.Object3D(); private kinds: THREE.InstancedBufferAttribute;
  constructor(n = 160, order = 0) {
    const hm = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 1, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false });
    // 破口：中央黑洞、周圍不規則崩落的淺坑，再往外是細裂紋與粉塵；每個彈孔形狀都不同
    hm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vq; flat varying float vk,vt; attribute float surf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvt=surf; vq=position.xy*2.; vk=fract(sin(dot(instanceMatrix[3].xyz,vec3(127.1,311.7,74.7)))*43758.5)*50.;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vq; flat varying float vk,vt; float shine=0.; float hq(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float nq(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hq(i),hq(i+vec2(1,0)),f.x),mix(hq(i+vec2(0,1)),hq(i+vec2(1,1)),f.x),f.y);}`).replace('#include <color_fragment>', `#include <color_fragment>
float r=length(vq); if(r>1.)discard; vec2 dq=vq/max(r,.001); if(vt<.5){ float n1=nq(dq*1.7+vk),n2=nq(vq*7.+vk),n3=nq(vq*18.+vk*2.);
float e=.36+.34*n1+.16*(n2-.5),core=.17+.05*n2; float pit=1.-smoothstep(e-.07,e+.03,r),hole=1.-smoothstep(core,core+.07,r); float rim=smoothstep(e-.20,e-.04,r)*pit;
vec3 cq=diffuseColor.rgb*(.30+.28*n3+.55*rim*(.6+.8*n2)); float dust=(1.-smoothstep(e,1.,r))*.34*n2; float ck=step(.80,nq(dq*6.+vk*3.))*(1.-smoothstep(e,e+.30,r));
diffuseColor.rgb=mix(mix(mix(diffuseColor.rgb*.55,vec3(.03),ck*.7),cq,pit),vec3(.008),hole); diffuseColor.a=max(max(pit,dust),ck*.55); } else { float n1=nq(dq*1.7+vk),n3=nq(vq*18.+vk*2.),A=0.; vec3 c=vec3(0.),L=diffuseColor.rgb;
if(vt<1.5){ float f=nq(vec2(vq.x*1.6+vk,vq.y*24.)),l=length(vec2(vq.x*(.62+.3*n1),vq.y*1.15)),h=1.-smoothstep(.15,.23,l+.05*n3),t=1.-smoothstep(.26,.34,l-.30*f*f); c=mix(L*mix(vec3(.62,.44,.27),vec3(.30,.18,.10),f),vec3(.012,.008,.005),h); A=max(max(h,t),(1.-smoothstep(.2,.75,l))*.35); }
else if(vt<2.5){ float n5=nq(dq*3.1+vk*3.),k=.31+.07*n1+.03*n5,h=1.-smoothstep(k-.04,k,r),m=(1.-smoothstep(k+.03+.09*n5,k+.07+.12*n5,r+.04*n3)),p=1.-smoothstep(.62,.72,r+.38*(n1-.5)+.18*n3); c=mix(L*vec3(.13,.095,.075),L*(.20+.42*n3*n5+.16*smoothstep(-.4,.9,dot(dq,vec2(.5,.8)))),m); c=mix(c,vec3(.004),h); shine=m*(1.-h); A=max(max(h,m),p*.92); }
else if(vt<3.5){ float a=atan(vq.y,vq.x)*2.546+vk,i=mod(floor(a),16.),g=abs(fract(a)-.2-.6*hq(vec2(i,vk)))/2.546*r,q=.35+.65*hq(vec2(i+.5,vk)),h=1.-smoothstep(.07,.10,r+.02*n3),fr=(1.-smoothstep(.12,.30,r+.10*n3))*.75,ln=(1.-smoothstep(.006,.022,g))*smoothstep(q,q*.6,r),w=max(fwidth(r),.012); for(int z=0;z<2;z++)ln=max(ln,(1.-smoothstep(w*.5,w*1.5,abs(r-(.27+.23*float(z))*(1.+.18*(hq(vec2(i,float(z)+vk))-.5)))))*step(.45,hq(vec2(i+30.,float(z)+vk)))*.7); c=mix(L*vec3(.85,.92,.95),vec3(.004),h); shine=.6; A=max(h,max(fr,ln*.8)); }
else if(vt<4.5){ float h=1.-smoothstep(.26,.40,r+.16*n1),b=1.-smoothstep(.35,.95,r+.2*n3); c=mix(L*.12,vec3(.004),h); A=max(h,b*.45); }
else { float e=.5+.3*n1,h=1.-smoothstep(e-.3,e,r),b=smoothstep(e-.12,e,r)*(1.-smoothstep(e+.05,1.,r+.2*n3)); c=mix(vec3(.030,.022,.014)*(.5+n3),L*vec3(.16,.12,.08)*(.6+.8*n3),b); A=max(h*.9,b*.7); }
diffuseColor.rgb=c; diffuseColor.a=A; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.32,shine);'); };
    this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), hm, n); const bm = new THREE.MeshStandardMaterial({ color: 0x2a0303, roughness: .3, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }); this.blood = new THREE.InstancedMesh(POOL, bm, n);
    this.kinds = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.holes.geometry.setAttribute('surf', this.kinds);
    if (order) { this.holes.renderOrder = order; this.holes.setColorAt(0, new THREE.Color(1, 1, 1)); } for (const m of [this.holes, this.blood]) { m.frustumCulled = false; m.receiveShadow = true; this.root.add(m); } this.clear();
  }
  clear() { this.o.scale.setScalar(0); this.o.updateMatrix(); for (const m of [this.holes, this.blood]) { for (let k = 0; k < m.count; k++) m.setMatrixAt(k, this.o.matrix); m.instanceMatrix.needsUpdate = true; } }
  /** tint 為破口邊緣的顏色，依材質與所在亮度而定 */
  hole(p: THREE.Vector3, n: THREE.Vector3, size: number, tint?: THREE.Color, turn = Math.random() * 6.28) { if (tint) { this.holes.setColorAt(this.i % this.holes.count, tint); this.holes.instanceColor!.needsUpdate = true; } const o = this.o; o.position.copy(p).addScaledVector(n, .006); o.lookAt(p.x + n.x, p.y + n.y, p.z + n.z); o.rotateZ(turn); o.scale.setScalar(size); o.updateMatrix(); this.holes.setMatrixAt(this.i++ % this.holes.count, o.matrix); this.holes.instanceMatrix.needsUpdate = true; }
  /** 依表面種類打一個彈孔；k 為口徑倍率。木頭的裂口順著橫向木紋 */
  mark(p: THREE.Vector3, n: THREE.Vector3, surf: Surf, k = 1) { const [id, size] = HOLE[surf], i = this.i % this.holes.count; this.hole(p, n, size * k * (.85 + Math.random() * .3), undefined, surf === 'wood' ? (Math.random() - .5) * .2 : undefined); this.kinds.setX(i, id); this.kinds.needsUpdate = true; }
  splat(x: number, z: number, size: number) { if (depth(x, z) > .05) return; const o = this.o; o.position.set(x, ground(x, z) + .008 + Math.random() * .004, z); o.rotation.set(0, Math.random() * 6.28, 0); o.scale.set(size, 1, size * (.5 + Math.random() * .7)); o.updateMatrix(); this.blood.setMatrixAt(this.j++ % this.blood.count, o.matrix); this.blood.instanceMatrix.needsUpdate = true; }
}

/** 地上的補給、掉落的槍 */
/** 平放在地上的防彈背心：初級為橄欖綠軟甲，高級為黑色重甲，多了護肩、側板與抗彈板 */
function plateCarrier(heavy: boolean) {
  const g = new THREE.Group(), c = document.createElement('canvas'), q = c.getContext('2d')!; c.width = c.height = 256; q.fillStyle = heavy ? '#2b2d31' : '#59603f'; q.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { q.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.10)'; q.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1); }
  for (let y = 14; y < 256; y += 32) { q.fillStyle = heavy ? '#383b40' : '#6c7450'; q.fillRect(0, y, 256, 15); q.fillStyle = 'rgba(0,0,0,.45)'; q.fillRect(0, y + 15, 256, 3); for (let x = 10; x < 256; x += 25) q.fillRect(x, y, 2, 15); } // 織帶
  q.globalAlpha = .22; q.fillStyle = '#6b5a3c'; for (let i = 0; i < 14; i++) { q.beginPath(); q.ellipse(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 26, 5 + Math.random() * 12, Math.random() * 3, 0, 7); q.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3.4, 3.4); const cloth = new THREE.MeshStandardMaterial({ map: t, roughness: .92 }), dark = new THREE.MeshStandardMaterial({ color: heavy ? 0x17181a : 0x33371f, roughness: .8 }), plain = new THREE.MeshStandardMaterial({ color: heavy ? 0x34373b : 0x646b47, roughness: .9 });
  const put = (o: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => { const e = new THREE.Mesh(o, m); e.position.set(x, y, z); e.rotation.y = ry; e.castShadow = e.receiveShadow = true; g.add(e); }, slab = (pts: [number, number][], h: number, b = .012) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3 }).rotateX(-Math.PI / 2); }, box = (w: number, h: number, d: number) => slab([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], h, .006);
  const body: [number, number][] = [[-.215, -.25], [.215, -.25], [.225, .04], [.17, .12], [.155, .30], [.085, .30], [.06, .22], [-.06, .22], [-.085, .30], [-.155, .30], [-.17, .12], [-.225, .04]];
  put(slab(body.map(([x, y]) => [x * .97, y * .97 + .02]), .022), dark, 0, .014, 0); put(slab(body, .034), cloth, 0, .046, 0); // 後片、前片
  for (const s of [-1, 1]) { put(box(.055, .012, .13), dark, s * .12, .092, -.25); put(box(.05, .02, .17), plain, s * .245, .02, .1); }
  if (heavy) { put(slab([[-.13, -.13], [.13, -.13], [.13, .06], [.085, .12], [-.085, .12], [-.13, .06]], .022, .01), dark, 0, .092, -.03); for (const s of [-1, 1]) { put(slab([[-.07, -.09], [.07, -.09], [.075, .03], [.03, .09], [-.03, .09], [-.075, .03]], .022, .012), cloth, s * .235, .05, -.22, s * -.5); put(box(.09, .03, .2), cloth, s * .285, .02, .1); } }
  for (let i = -1; i < 2; i++) { put(box(.085, .035, .13), plain, i * .112, heavy ? .092 : .09, .165); put(box(.087, .008, .055), dark, i * .112, heavy ? .134 : .132, .125); }
  return g;
}
export class Items {
  readonly root = new THREE.Group(); private shown = new Map<number, THREE.Group>(); private t = 0;
  private std = (color: number, rough = .7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  private ringG = new THREE.RingGeometry(.34, .40, 40).rotateX(-Math.PI / 2); private rings = Object.fromEntries(Object.entries({ ammo: 0xffd27a, med: 0xf4f4ec, gun: 0xff8a3c, vest: 0x7fbcf0, high: 0xb98cff }).map(([k, c]) => [k, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .55, depthWrite: false })])) as Record<Pickup['kind'] | 'high', THREE.MeshBasicMaterial>;
  private ammoBox: THREE.Group; private medBox: THREE.Group; private vests: THREE.Group[];
  constructor(private guns: (id: string, sight?: Sight, mag?: number) => THREE.Object3D | undefined, /** 屋內地板高度，屋外為 -Infinity */ private floor: (x: number, z: number) => number = () => -Infinity) {
    const box = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const label = (w: number, h: number, bg: string, f: (c: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d')!; q.fillStyle = bg; q.fillRect(0, 0, w, h); f(q); q.globalAlpha = .18; q.fillStyle = '#2a2014'; for (let i = 0; i < 260; i++) q.fillRect(Math.random() * w, Math.random() * h, Math.random() * 10, Math.random() * 2.5); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: .75 }); };
    const a = this.ammoBox = new THREE.Group(), od = this.std(0x3f4429, .6, .3), st = this.std(0x26281e, .5, .6); box(a, .30, .17, .15, 0, .085, 0, od); box(a, .31, .022, .16, 0, .18, 0, od); box(a, .12, .012, .022, 0, .215, 0, st); for (const s of [-1, 1]) { box(a, .012, .035, .022, s * .055, .2, 0, st); box(a, .012, .09, .05, s * .157, .13, 0, st); }
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(.24, .1), label(240, 100, '#41462b', q => { q.fillStyle = '#d9c668'; q.font = '700 34px Arial'; q.fillText('AMMO', 14, 44); q.font = '600 20px Arial'; q.fillText('200 CARTRIDGES', 14, 78); })); lb.position.set(0, .09, .0765); a.add(lb);
    const m = this.medBox = new THREE.Group(), wh = this.std(0xc9c6ba, .55); box(m, .30, .12, .22, 0, .06, 0, wh); box(m, .29, .012, .21, 0, .126, 0, this.std(0x8f8d84)); box(m, .1, .014, .02, 0, .075, .125, st); const cr = new THREE.Mesh(new THREE.PlaneGeometry(.26, .18).rotateX(-Math.PI / 2), label(260, 180, '#c9c6ba', q => { q.fillStyle = '#2f8a4c'; q.fillRect(108, 36, 44, 108); q.fillRect(76, 68, 108, 44); })); cr.position.y = .1335; m.add(cr);
    this.vests = [plateCarrier(false), plateCarrier(true)];
  }
  clear() { this.root.clear(); this.shown.clear(); }
  update(dt: number, list: Pickup[], cam: THREE.PerspectiveCamera) {
    this.t += dt; const seen = new Set<number>(); for (const m of Object.values(this.rings)) m.opacity = .38 + .22 * Math.sin(this.t * 3);
    for (const p of list) { seen.add(p.id); if (this.shown.has(p.id)) continue; const g = new THREE.Group(), r = new THREE.Mesh(this.ringG, this.rings[p.tier === 2 ? 'high' : p.kind]); const sunk = depth(p.x, p.z) <= 0 ? 0 : Math.max(0, depth(p.x, p.z) - /* 槍是深色的，要浮在水面才看得到 */ (p.kind === 'gun' ? -.01 : .13)); r.position.y = sunk > .02 ? p.kind === 'gun' ? .03 : .15 : .015; if (p.kind === 'gun') r.scale.setScalar(1.5); else if (p.kind === 'vest') r.scale.setScalar(1.3); g.add(r); g.position.set(p.x, Math.max(ground(p.x, p.z), this.floor(p.x, p.z)) + sunk, p.z); g.rotation.y = p.id * 2.4;
      if (p.kind === 'gun') { const q = this.guns(p.gun!, p.sight, p.mag); if (q) { const w = new THREE.Group(), c = q.clone(); w.add(c); w.rotation.x = -Math.PI / 2; const b = new THREE.Box3().setFromObject(w), k = b.getCenter(new THREE.Vector3()); w.position.set(-k.x, -b.min.y + .012, -k.z); g.add(w); } } else g.add((p.kind === 'ammo' ? this.ammoBox : p.kind === 'med' ? this.medBox : this.vests[p.tier === 2 ? 1 : 0]).clone()); this.root.add(g); this.shown.set(p.id, g); }
    /* 槍用的是手上那把的完整模型，遠到只剩幾個像素就不畫；開鏡時看得比較遠 */ const far = by(45, 60, 70) * .7 / Math.tan(cam.fov * Math.PI / 360); for (const [id, g] of this.shown) if (!seen.has(id)) { g.removeFromParent(); this.shown.delete(id); } else g.visible = Math.hypot(g.position.x - cam.position.x, g.position.z - cam.position.z) < far;
  }
}
