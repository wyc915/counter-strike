import * as THREE from 'three';
import { by, picture } from '../render/quality';
import { BRIDGES, HALF_Z, relief, river, ROAD, WATER } from '../core/land';
import { rng } from '../core/city';
import { FLOW, FLOW_GEO, FLOW_UNIFORMS } from './flow';
import type { Kit } from './kit';
import { plume } from './smoke';
import { sceneUrl } from './tiles';
const OUT = 16;
/** 河面：淺處看得見河床，越深越濁；顏色是「水的顏色＋透過來的河床」，另外把透明度寫成固定值，讓後製知道這裡會倒映 */
export function water(root: THREE.Group, time: { value: number }, quality: number) {
  const P: number[] = [], T: number[] = [], I: number[] = [], Z = HALF_Z + OUT, D: number[] = [], X = [-13, -12, -11, -10, -9, -8, -7, -6, -4, 0, 4, 6, 7, 8, 9, 10, 11, 12, 13], n = X.length; let k = 0; for (let z = -Z; z <= Z; z += 1.5, k++) { const x = river(z); for (const u of X) { P.push(x + u, WATER, z); T.push(u, z); D.push(WATER - relief(x + u, z, true)); } if (z + 1.5 <= Z) for (let i = 0; i < n - 1; i++) { const a = k * n + i; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('dep', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .07, metalness: 0, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: .26 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, FLOW_UNIFORMS); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; attribute float dep; varying float vDep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDep=dep; vR=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; varying float vDep; ${FLOW}\nfloat foam=0.,thru=1.,span=0.; vec3 wF=vec3(0.);`)
      .replace('#include <map_fragment>', `vec3 toE=cameraPosition-vR; span=length(toE); toE/=span; wF=wave(vR.xz,span); vec2 q=vec2(vR.x-rvx(vR.z),vR.z); float fd=min(1.,ford(q.y)),dep=max(0.,vDep);
        /* 水面起伏時看進去的角度會變，河床隨之忽明忽暗 */ float cs=clamp(dot(toE,normalize(vec3(-wF.x*1.6,1.,-wF.y*1.6))),.02,1.),fr=.02+.98*pow(1.-cs,5.),path=dep*(1.+1./sqrt(1.-(1.-cs*cs)*.565));
        float v=pace(q.x,q.y),a=fract(fT/5.),b=fract(fT/5.+.5),w=abs(a*2.-1.); vec2 r1=q-vec2(0.,v*(a-.5)*5.),r2=q+vec2(5.3,2.9)-vec2(0.,v*(b-.5)*5.); vec2 st=vec2(.55,.20); float n1=mix(texture2D(fN,r1*st).b,texture2D(fN,r2*st).b,w),n2=mix(texture2D(fN,r1*1.7).r,texture2D(fN,r2*1.7).r,w);
        foam=fd*smoothstep(9.8,7.,abs(q.x))*smoothstep(.50,.72,n1*.72+n2*.36); /* 岸邊的水痕：斷斷續續，隨著輕浪一進一退 */ float lap=.018*sin(fT*.9+q.y*.35+n1*5.),brk=smoothstep(.46,.60,texture2D(fN,vec2(q.y*.037,q.x*.02+.13)).g*.65+n1*.35); foam=max(foam,.42*smoothstep(.030,.0,abs(dep-.035-lap+(n2-.5)*.07))*brk*smoothstep(.36,.62,n2));
        ${BRIDGES.map(z => `{ float d=q.y-(${(z + ROAD + .7).toFixed(2)}); if(d>-.6&&d<8.){ float t=abs(abs(q.x)-5.4); foam=max(foam,(1.-max(d,0.)/8.)*(.45+.55*n2)*smoothstep(.50,.80,n1*.45+n2*.62)*smoothstep(.9+d*.18,.1,t)); } }`).join(' ')}
        thru=exp(-path*1.25)*(1.-fr)*(1.-foam*.85); diffuseColor.rgb=mix(vec3(.024,.030,.017)*(1.-exp(-path*1.25)),vec3(.33,.36,.35),foam*.55);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.07,.24,clamp(span/90.,0.,1.)),.75,foam);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mat3(viewMatrix)*normalize(vec3(-wF.x,1.,-wF.y)));').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n/* 月光斜射的高光很寬，整片會發白，壓低只留波峰；高畫質的天光與倒影由後製算，才會被對岸的樹擋住 */ reflectedLight.directSpecular*=.45; reflectedLight.indirectSpecular*=${quality > 1 ? .12 : .45};`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=thru;'); };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = -1; o.name = 'river'; root.add(o); drift(root, by(400, 800, 1300, quality));
  if (quality) { const L: number[][] = [], R = rng(77); for (let z = -HALF_Z + 6; z < HALF_Z; z += 15) L.push([river(z) + (R() - .5) * 13, WATER + .12, z + R() * 8, 1]); root.add(plume(L, time, { n: 4, life: 17, rise: .55, r: [1.5, 3.3], lean: .9, alpha: .030, tint: [.50, .56, .62], glow: [0, 0, 0], reach: 1, sky: [.055, .066, .085] })); }
}
/** 順流漂的落葉：位置全由時間算出，不佔 CPU；越靠河心越快 */
function drift(root: THREE.Group, n: number) {
  const R = rng(808), g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), im = new THREE.InstancedMesh(g, undefined, n), M = new THREE.Matrix4(), id = new Float32Array(n * 4), t = picture(sceneUrl('drift')); t.colorSpace = THREE.SRGBColorSpace; for (let i = 0; i < n; i++) { im.setMatrixAt(i, M); const e = R() < .45 ? (R() < .5 ? -1 : 1) * (7 + R() * 2) : (R() - .5) * 14; id.set([e, R() * 472, R(), .11 + R() * .10], i * 4); }
  g.setAttribute('id4', new THREE.InstancedBufferAttribute(id, 4)); const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .6, color: 0xffe9c8 });
  m.onBeforeCompile = s => { s.uniforms.fT = FLOW_UNIFORMS.fT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 id4; uniform float fT; ${FLOW_GEO}`).replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((vMapUv.x+floor(id4.z*3.999))*.25,vMapUv.y);')
    .replace('#include <begin_vertex>', `float a=id4.z*40.+fT*(.10+.25*fract(id4.z*7.))*(id4.z>.5?1.:-1.),z=mod(id4.y+fT*mix(.30,1.15,1.-smoothstep(0.,10.5,abs(id4.x))),472.)-236.; vec3 transformed=vec3(mat2(cos(a),sin(a),-sin(a),cos(a))*position.xz*id4.w,0.).xzy; transformed+=vec3(rvx(z)+id4.x+sin(fT*.21+id4.z*50.)*.5,${(WATER + .012).toFixed(3)}+.006*sin(fT*1.3+id4.z*30.),z);`); };
  im.material = m; im.frustumCulled = false; im.receiveShadow = true; root.add(im);
}
/** 順流漂的枯枝：半沉在水裡，大致順著水流方向慢慢擺，避開橋墩 */
export function driftwood(root: THREE.Group, kit: Kit, quality: number) {
  const R = rng(911), N = by(6, 11, 16, quality); for (let k = 0; k < 3; k++) for (const p of kit['branch' + k] ?? []) {
    const b = p.g.boundingBox ?? (p.g.computeBoundingBox(), p.g.boundingBox!), long = b.max.z - b.min.z > b.max.x - b.min.x ? 0 : 1.571, mid = (b.min.y + b.max.y) / 2, im = new THREE.InstancedMesh(p.g.clone(), undefined, N), id = new Float32Array(N * 4), M = new THREE.Matrix4();
    for (let i = 0; i < N; i++) { im.setMatrixAt(i, M); id.set([(R() - .5) * 7.6, (i + R()) * 472 / N, R(), .8 + R() * .8], i * 4); } im.geometry.setAttribute('id4', new THREE.InstancedBufferAttribute(id, 4));
    const m = (p.m as THREE.MeshStandardMaterial).clone(); m.roughness = .5; m.color.setRGB(.75, .7, .62); m.onBeforeCompile = s => { s.uniforms.fT = FLOW_UNIFORMS.fT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 id4; uniform float fT; ${FLOW_GEO} mat2 turn(){ float a=${long.toFixed(3)}+(id4.z-.5)*1.3+.35*sin(fT*.13+id4.z*40.); return mat2(cos(a),sin(a),-sin(a),cos(a)); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xz=turn()*objectNormal.xz;')
      .replace('#include <begin_vertex>', `float z=mod(id4.y+fT*mix(.30,1.15,1.-smoothstep(0.,10.5,abs(id4.x))),472.)-236.; vec3 transformed=position*id4.w; transformed.y-=${mid.toFixed(3)}*id4.w; transformed.xz=turn()*transformed.xz; transformed+=vec3(rvx(z)+id4.x+sin(fT*.17+id4.z*50.)*.4,${(WATER + .012).toFixed(3)}+.012*sin(fT*1.1+id4.z*30.),z);`); };
    im.material = m; im.frustumCulled = false; im.receiveShadow = true; im.name = 'driftwood'; root.add(im); }
}
/** 水花：拋物線水滴，落回水面就消失 */
export class Splash {
  readonly root: THREE.Points; private p: Float32Array; private v: Float32Array; private live: Float32Array; private i = 0; private busy = false;
  constructor(readonly max = 420) { this.p = new Float32Array(max * 3).fill(-99); this.v = new Float32Array(max * 3); this.live = new Float32Array(max); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!, r = x.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, '#fff'); r.addColorStop(.5, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); const m = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: .07, transparent: true, opacity: .7, depthWrite: false }); /* 水珠大小不一 */ m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', '{ float k=fract(sin(float(gl_VertexID)*12.9898)*43758.5); gl_PointSize*=.22+.78*k*k; }\n#include <logdepthbuf_vertex>'); }; this.root = new THREE.Points(g, m); this.root.frustumCulled = false; this.root.visible = false; }
  /** power 1 約為一步；子彈較高較窄 */
  burst(x: number, z: number, n: number, up: number, out: number, light: THREE.Color) { (this.root.material as THREE.PointsMaterial).color.copy(light); for (let k = 0; k < n; k++) { const i = this.i++ % this.max, a = Math.random() * 6.283, r = Math.random(); this.p.set([x + Math.cos(a) * .1, WATER + .02, z + Math.sin(a) * .1], i * 3); this.v.set([Math.cos(a) * out * r, up * (.35 + .65 * Math.random()), Math.sin(a) * out * r], i * 3); this.live[i] = 1; } this.busy = this.root.visible = true; }
  update(dt: number) { if (!this.busy) return; let on = false; for (let i = 0; i < this.max; i++) { if (!this.live[i]) continue; const k = i * 3; this.v[k + 1] -= 9.8 * dt; for (let q = 0; q < 3; q++) this.p[k + q] += this.v[k + q] * dt; if (this.p[k + 1] < WATER && this.v[k + 1] < 0) { this.live[i] = 0; this.p[k + 1] = -99; } else on = true; } this.root.geometry.attributes.position.needsUpdate = true; this.busy = this.root.visible = on; }
}
