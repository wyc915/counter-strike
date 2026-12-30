import * as THREE from 'three';
import { alongX, box, circle, cut, lathe, merge, move, pin, plate, poly, rail, rod, rot, slot, type Geo, type Pt } from '../render/geo';
import type { GunMats } from '../render/materials';
import { holed, Part } from './kit';

const P = Math.PI;
/** .338 Lapua Magnum，全長 93.5 mm */
export function round338(m: GunMats, live = true) {
  const p = new Part(m); p.add('brass', lathe([[0, 6.9], [.5, 7.46], [1.6, 7.46], [2, 6.6], [3.6, 6.6], [4.6, 7.45], [54.9, 6.9], [60.2, 4.73], [69.2, 4.72]], 30));
  if (live) p.add('copper', lathe([[68, 4.29], [74, 4.29], [80, 3.7], [87, 2.2], [92, .8], [93.5, .4]], 26)); return p.done();
}
/** 7.92×57 mm，全長 82 mm */
export function round792(m: GunMats, live = true) {
  const p = new Part(m); p.add('brass', lathe([[0, 5.5], [.4, 5.97], [1.3, 5.97], [1.6, 5.1], [3, 5.1], [4, 5.96], [46, 5.48], [49, 4.58], [57, 4.55]], 28));
  if (live) p.add('copper', lathe([[56, 4.1], [62, 4.1], [68, 3.4], [75, 2], [81, .6], [82, .3]], 24)); return p.done();
}
/** 7.62×51 mm NATO，全長 71 mm */
export function round762n(m: GunMats, live = true) {
  const p = new Part(m); p.add('brass', lathe([[0, 5.5], [.4, 6], [1.3, 6], [1.6, 5.1], [3, 5.1], [4, 5.97], [39.6, 5.76], [43.7, 4.38], [51.2, 4.35]], 28));
  if (live) p.add('copper', lathe([[50, 3.91], [55, 3.91], [61, 3.2], [67, 1.8], [70.4, .6], [71, .3]], 24)); return p.done();
}
/** .45 ACP，全長 32.4 mm */
export function round45(m: GunMats, live = true) {
  const p = new Part(m); p.add('brass', lathe([[0, 5.6], [.4, 6.09], [1.2, 6.09], [1.5, 5.1], [2.6, 5.1], [3.4, 6.04], [22.8, 6]], 26));
  if (live) p.add('copper', lathe([[22, 5.74], [24.5, 5.74], [28, 4.9], [31, 3], [32.2, 1.2], [32.4, .4]], 26)); return p.done();
}
/** .38 Special 158 gr 圓頭鉛彈，全長 39 mm，有凸緣 */
export function round38(m: GunMats, live = true) {
  const p = new Part(m); p.add('brass', lathe([[0, 5.1], [.3, 5.5], [1.2, 5.5], [1.6, 4.82], [29, 4.8], [29.3, 4.6]], 26)).add('copper', lathe([[-.05, 2.2], [.1, 2.2]], 16));
  if (live) p.add('lead', lathe([[28.6, 4.54], [31, 4.54], [34, 4.1], [37, 2.9], [38.6, 1.5], [39, .5]], 26)); return p.done();
}
/** 5.7×28 mm SS190，全長 40.5 mm */
export function round57(m: GunMats, live = true) {
  const p = new Part(m); p.add('brass', lathe([[0, 3.5], [.3, 3.97], [1.1, 3.97], [1.4, 3.3], [2.4, 3.3], [3, 3.97], [21.6, 3.9], [24.4, 3.2], [28.8, 3.18]], 20));
  if (live) p.add('copper', lathe([[28, 2.84], [31, 2.84], [36, 1.9]], 18)).add('dark', lathe([[36, 1.9], [39, .95], [40.5, .3]], 18)); return p.done();
}
/** 夾住皮卡汀尼導軌的底座；y 為導軌頂面 */
export const clamp = (x0: number, x1: number, y: number, top: number, w = 14) => alongX(poly([[-w, y - 8.5, 1.5], [-w, y + 2, 3], [-w + 4, y + top, 2], [w - 4, y + top, 2], [w, y + 2, 3], [w, y - 8.5, 1.5], [10.8, y - 8.5, .5], [10.8, y + .2], [-10.8, y + .2], [-10.8, y - 8.5, .5]]), x0, x1, .9, 3);
/** 摺疊式機械瞄具：axis 為瞄準線高度，front 為準星（含護翼），否則為覘孔 */
export function flipSight(mats: GunMats, x: number, y: number, axis: number, front: boolean) {
  const g = new THREE.Group(), leaf = new Part(mats), py = y + 6;
  if (front) leaf.add('steel', alongX(holed(poly([[-9, py - 2, 1], [-9.6, axis + 5, 2], [-6.4, axis + 7, 1.6], [-5, axis - 2, 2], [-3, axis - 7, 2], [3, axis - 7, 2], [5, axis - 2, 2], [6.4, axis + 7, 1.6], [9.6, axis + 5, 2], [9, py - 2, 1]])), x - 3, x + 3, .7, 2), move(rot(rod(axis - 9, axis, 1.2, .2, 12), 'z', P / 2), x, 0, 0));
  else { const h = new THREE.Path(); h.absarc(0, axis, 4.4, 0, P * 2, true); leaf.add('steel', alongX(holed(poly([[-7, py - 2, 1], [-6, axis - 7, 3], [-7.2, axis, 4], [-4.6, axis + 6.6, 4], [4.6, axis + 6.6, 4], [7.2, axis, 4], [6, axis - 7, 3], [7, py - 2, 1]]), h), x - 1.6, x + 1.6, .6, 2, 12)); }
  const flip = leaf.done(x, py, 0); flip.name = 'flip';
  g.add(new Part(mats).add('anodized', clamp(x - 13, x + 13, y, 5), ...[1, -1].map(s => box(x - 6, x + 6, y + 3, y + 10, s > 0 ? 7.8 : -11, s > 0 ? 11 : -7.8, 1))).add('steel', pin(x, py, 1.9, -12, 12)).done(), flip);
  return { g, flip };
}
/** 霧面彈匣：裡面是真的立體零件，隔著外殼看進去。離外殼越遠、越靠近輪廓邊緣就越融進霧色，所以邊緣柔和又保有立體感。
 *  零件都要用 InstancedMesh 放在彈匣座標（mm）；mid、half 為內腔的中心與半尺寸，deep 為看得進去的深度，fog 為霧色 */
export function frosted(mid: number[], half: number[], deep: number, fog: number) {
  const v = (a: number[]) => `vec3(${a.map(x => x.toFixed(2)).join(',')})`, c = new THREE.Color(fog);
  const inside = (color: number, metalness = .35, roughness = .45) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMag; varying vec3 vEye;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vMag=(instanceMatrix*vec4(position,1.)).xyz; vEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMag; varying vec3 vEye;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q=vMag-${v(mid)}, e=vEye-${v(mid)}, r=q-e, w=(-sign(r)*${v(half)}-e)/(sign(r)*max(abs(r),vec3(1e-4)));
          float t=clamp(max(w.x,max(w.y,w.z)),0.,1.), far=(1.-t)*length(r), k=1.;
          if(all(lessThan(abs(q),${v(half)}+.6))) k=exp(-far/${deep.toFixed(1)})*smoothstep(.1,.98,abs(dot(normal,normalize(vViewPosition))));
          diffuseColor.rgb=mix(vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)}),diffuseColor.rgb,k); metalnessFactor*=k; roughnessFactor=mix(.7,roughnessFactor,k); normal=normalize(mix(normalize(vViewPosition),normal,.35+.65*k)); }`);
    }; m.customProgramCacheKey = () => `frost${mid}|${half}|${deep}|${fog}`; return m;
  };
  /** 外殼：內壁不透明，外層只有一層薄霧 */
  const shell = (g: THREE.BufferGeometry, haze: number) => { const o = { color: fog, roughness: .62, metalness: 0 }, back = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ ...o, side: THREE.BackSide })), front = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ ...o, transparent: true, opacity: haze, depthWrite: false })); back.name = 'back'; front.name = 'haze'; front.castShadow = true; front.renderOrder = 2; return [back, front]; };
  return { inside, shell };
}
/** 彈匣裡的子彈各零件的顏色：照原材質，彈殼與彈頭稍微加亮，隔著霧面才分得出來 */
export const tint = (c: THREE.Mesh, mats: GunMats) => c.material === mats.brass ? 0xd09a3c : c.material === mats.copper ? 0xb4683a : (c.material as THREE.MeshStandardMaterial).color.getHex();
const RING = 12, UP = new THREE.Vector3(0, 1, 0);
/** 彈匣彈簧：一條鋼線繞成長圓形線圈，一小段一小段接起來，伸縮時鋼線粗細不變 */
export function magSpring(turns: number, wire: number, mat: THREE.Material) { const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(wire, wire, 1, 8), mat, turns * RING); m.name = 'coil'; m.frustumCulled = false; return m; }
/** 擺好彈簧。a、b 為線圈長、短邊的半徑；at(t, u, w) 把軸向進度 t（0–1）與線圈平面上的 u、w 換成彈匣座標 */
export function setSpring(m: THREE.InstancedMesh, a: number, b: number, at: (t: number, u: number, w: number) => THREE.Vector3) {
  const ring = [...Array(RING)].map((_, i) => { const s = i < RING / 2 ? 1 : -1, r = (i % (RING / 2)) / (RING / 2 - 1) * P - P / 2; return [s * (a - b + b * Math.cos(r)), s * b * Math.sin(r)]; });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), n = m.count, pt = (k: number) => { const [u, w] = ring[k % RING]; return at(k / n, u, w); };
  for (let k = 0, p0 = pt(0); k < n; k++) { const p1 = pt(k + 1), d = p1.clone().sub(p0), l = d.length(); m.setMatrixAt(k, M.compose(p0.clone().add(p1).multiplyScalar(.5), q.setFromUnitVectors(UP, d.divideScalar(l)), new THREE.Vector3(1, l + .3, 1))); p0 = p1; }
  m.instanceMatrix.needsUpdate = true;
}
/** 目鏡看得穿：眼睛靠近鏡軸時先寫入深度，擋住瞄具內部與槍身，露出已畫好的場景；要與手上的槍一起在場景之後畫。r 為半徑，x 要在實體鏡片後方一點 */
export function seeThrough(x: number, y: number, r: number) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.ShaderMaterial({ colorWrite: false, uniforms: { uCam: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; uniform vec3 uCam; void main(){ if(uCam.z<0.||uCam.z>240.||length(vP)>${r.toFixed(1)}*(1.-smoothstep(10.,28.,length(uCam.xy)))) discard; gl_FragColor=vec4(0.); }` }));
  m.name = 'window'; m.rotation.y = -P / 2; m.position.set(x, y, 0); m.renderOrder = -10; const inv = new THREE.Matrix4();
  m.onBeforeRender = (_r, _s, cam) => { const u = m.material as THREE.ShaderMaterial; u.uniforms.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv.copy(m.matrixWorld).invert()); u.uniformsNeedUpdate = true; };
  return m;
}
/** 準直光點：依視線方向計算，移動頭部時光點仍指向同一遠點。ring 為外圈半徑（rad），0 表示只有紅點；ink 為刻在玻璃上的黑色圓環分劃 */
export function redDot(x: number, y: number, r: number, ring = 0, color: [number, number, number] = [1, .07, .03], shape?: THREE.Shape, ink = false) {
  const m = new THREE.Mesh(shape ? new THREE.ShapeGeometry(shape) : new THREE.CircleGeometry(r, 40), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: ink ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTilt: { value: 0 }, uCam: { value: new THREE.Vector3() }, uRing: { value: ring }, uC: { value: new THREE.Vector3(...color) } },
    vertexShader: 'varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: ink ? `varying vec3 vL; uniform vec3 uCam,uC; uniform float uTilt,uRing;
      void main(){ vec3 d=normalize(vL-uCam); if(d.z>0.) discard; vec2 a=vec2(d.x, d.y+uTilt)/-d.z, q=abs(a); float r=length(a), w=max(fwidth(r),1e-5), t=max(.0006,w*.8);
        float c=1.-smoothstep(.0015,.0015+w*1.5,abs(r-uRing)); c=max(c,(1.-smoothstep(t-w*.5,t+w,min(q.x,q.y)))*smoothstep(uRing,uRing+w,r)); gl_FragColor=vec4(uC,c*.94); }` : `varying vec3 vL; uniform vec3 uCam,uC; uniform float uTilt,uRing;
      void main(){ vec3 d=normalize(vL-uCam); if(d.z>0.) discard; vec2 a=vec2(d.x, d.y+uTilt)/-d.z; float r=length(a), w=max(fwidth(r),1e-5);
        float R=max(.0006, w*1.6); float c=1.-smoothstep(R-w,R+w,r); float g=exp(-r*r/(R*R*5.))*.2;
        if(uRing>0.){ float t=max(.0007,w*.9); c=max(c,1.-smoothstep(t-w*.5,t+w,abs(r-uRing))); vec2 q=abs(a); c=max(c,(1.-smoothstep(t-w*.5,t+w,min(q.x,q.y)))*step(uRing,r)*step(r,uRing*1.28)); g+=exp(-pow((r-uRing)/(t*3.),2.))*.12; }
        gl_FragColor=vec4(uC*(c*2.5+g),1.); }`,
  }));
  m.name = 'reticle'; m.rotation.y = -P / 2; m.position.set(x, y, 0); m.renderOrder = 5;
  const inv = new THREE.Matrix4();
  m.onBeforeRender = (_r, _s, cam) => { inv.copy(m.matrixWorld).invert(); (m.material as THREE.ShaderMaterial).uniforms.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv); (m.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; };
  return m;
}
export const lens = (x: number, y: number, r: number, tint: number, o: number, shape?: THREE.Shape) => { const m = new THREE.Mesh(shape ? new THREE.ShapeGeometry(shape) : new THREE.CircleGeometry(r, 48), new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0, roughness: .03, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 })); m.rotation.y = P / 2; m.position.set(x, y, 0); return m; };
/** 管狀紅點（M68 型）：y 為瞄準線高度，base、bolts 為各槍自己的鏡座與固定螺絲 */
export function tubeDot(mats: GunMats, y: number, base: Geo[], bolts: Geo[]) {
  const ring = new THREE.Path(); ring.absarc(0, 0, 17.6, 0, P * 2, true);
  const ot = cut(lathe([[-142, 17.5], [-141, 19], [-128, 19], [-126.5, 17.6], [-74, 17.6], [-72, 20], [-52, 20], [-51, 18.6]], 56), rod(-160, -30, 15.6, .1, 56));
  const cap = () => lathe([[16.6, 8.8], [22, 8.8], [22.5, 8.2], [27, 8.2], [28.2, 7]], 32), knurl: Geo[] = []; for (let i = 0; i < 20; i++) knurl.push(rot(box(-103, -90, 7.6, 8.6, -.6, .6, .2), 'x', i * P / 10));
  const bat = (g: Geo) => move(g, 0, y - 14.5, 21);
  const g = new Part(mats).add('anodized', move(ot, 0, y, 0), move(rot(cap(), 'z', P / 2), -100, y, 0), move(rot(cap(), 'y', -P / 2), -100, y, 0), bat(rod(-118, -88, 7.6, .8, 32)), bat(merge(knurl)), bat(rod(-87, -79, 8.8, .8, 32)), ...base,
    move(alongX(holed(circle(21.4) as THREE.Shape, ring), -108, -92, 1, 2, 20), 0, y, 0))
    .add('dark', move(cut(rod(-140, -54, 15.75, .1, 56), rod(-160, -30, 15.45, .1, 56)), 0, y, 0))
    .add('steel', ...bolts, pin(-112, y - 19, 2.4, -12.5, 12.5), pin(-88, y - 19, 2.4, -12.5, 12.5)).done();
  g.add(lens(-55, y, 15.6, 0x7a4a5a, .13), lens(-139, y, 15.6, 0x20303a, .05), redDot(-60, y, 15.4)); return g;
}
/** 全像式瞄具（EOTech 型）：x 為視窗後緣，y 為導軌頂面；瞄準線在 y+36 */
export function holo(mats: GunMats, x: number, y: number) {
  const win = poly([[-15.5, -12.5, 4], [-15.5, 11, 5], [-11, 12.8, 4], [11, 12.8, 4], [15.5, 11, 5], [15.5, -12.5, 4]]), hole = new THREE.Path(poly([[-15.5, y + 23.5, 4], [-15.5, y + 47, 5], [-11, y + 48.8, 4], [11, y + 48.8, 4], [15.5, y + 47, 5], [15.5, y + 23.5, 4]]).getPoints(8));
  // 護罩：側面為梯形，後視為方窗
  let hood = alongX(holed(poly([[-22, y + 4, 2], [-22.5, y + 44, 5], [-15, y + 54, 7], [15, y + 54, 7], [22.5, y + 44, 5], [22, y + 4, 2]]), hole), x - 6, x + 42, 1.2, 3, 10);
  hood = cut(hood, plate(poly([[x - 20, y + 14], [x - 20, y + 60], [x + 3, y + 60], [x + 2, y + 34, 10], [x - 3, y + 18, 6], [x - 6, y + 14]]), 80, 0), plate(poly([[x + 60, y + 24], [x + 60, y + 60], [x + 37, y + 60], [x + 38, y + 34, 10], [x + 44, y + 24, 4]]), 80, 0));
  const base = merge([plate(poly([[x - 12, y + 3, 2], [x - 12, y + 18, 3], [x + 40, y + 19, 2], [x + 48, y + 27, 3], [x + 78, y + 25, 5], [x + 84, y + 16, 4], [x + 84, y + 3, 2]]), 34, 3, 0, 4), clamp(x - 8, x + 60, y, 6, 15)]);
  const g = new Part(mats).add('anodized', hood, base, ...[1, -1].map(s => pin(x + 70, y + 15, 7, s > 0 ? 16 : -18.6, s > 0 ? 18.6 : -16, .8, 28))).add('rubber', ...[-5, 5].map(z => box(x - 13.6, x - 11, y + 7, y + 13, z - 4, z + 4, 1.2)))
    .add('steel', pin(x + 30, y - 2, 6.4, 13, 21, 1, 24), ...[0, 1, 2, 3].map(i => rot(box(-6.6, 6.6, -.8, .8, 20, 21.6, .3), 'z', i * P / 4).translate(x + 30, y - 2, 0) as Geo), pin(x + 7, y + 11, 2.2, 21, 23, .5, 6), pin(x + 28, y + 11, 2.2, 21, 23, .5, 6)).done();
  g.add(lens(x + 30, y + 36, 0, 0x4a5a6a, .10, win), lens(x + 6, y + 36, 0, 0x6a4a5a, .07, win), redDot(x + 14, y + 36, 0, .0095, [1, .06, .03], win)); return g;
}
/** 只顯示目前裝上的瞄準鏡 */
export const showSight = (G: Record<string, THREE.Group>, on: string) => { for (const k of ['dot', 'holo']) if (G[k]) G[k].visible = on === k; };
/** 開放式鏡筒外殼：沒有內壁，從目鏡望進去能直接看到前方 */
export function tubeShell(m: THREE.Material, prof: [number, number][], y: number) { const g = new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(r, x)), 48); g.rotateZ(-P / 2); const h = new THREE.Mesh(g, m); h.position.y = y; h.castShadow = h.receiveShadow = true; return h; }
/** 直線或弧形彈匣的側面輪廓：front、rear 由上往下的點 */
export const magShape = (front: Pt[], rear: Pt[]) => poly([...front, ...[...rear].reverse()]);
/** 圓頭螺絲與鉚釘 */
export const screws = (list: [number, number, number?][], z: number) => list.flatMap(([x, y, r = 3]) => [1, -1].map(s => pin(x, y, r, s > 0 ? z - 1 : -z - .8, s > 0 ? z + .8 : -z + 1, .5, 20)));
export { rail, slot };
