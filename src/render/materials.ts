import * as THREE from 'three';
/** 程序式槍械材質：以物件座標（mm）產生細顆粒、油漬與邊緣磨損，不需 UV 或貼圖下載。 */
interface Finish { color: number; rough: number; metal: number; wearColor?: number; wear?: number; grain?: number; bump?: number; stipple?: number; brushed?: number; wood?: number; /** 拋光銀：加強倒影的明暗對比 */ chrome?: number }
const GLSL = /* glsl */`
varying vec3 vO; varying vec3 vON;
uniform vec3 uWearColor; uniform float uWear, uGrain, uBump, uStipple, uBrushed, uWood, uChrome;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }
`;
function make(f: Finish) {
  const m = new THREE.MeshStandardMaterial({ color: f.color, roughness: f.rough, metalness: f.metal });
  const u = {
    uWearColor: { value: new THREE.Color(f.wearColor ?? 0x85878a) }, uWear: { value: f.wear ?? 0 }, uGrain: { value: f.grain ?? 0 },
    uBump: { value: f.bump ?? 0 }, uStipple: { value: f.stipple ?? 0 }, uBrushed: { value: f.brushed ?? 0 }, uWood: { value: f.wood ?? 0 }, uChrome: { value: f.chrome ?? 0 },
  };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float px = max(length(dFdx(vO)), length(dFdy(vO)));           // 每像素幾 mm
        float fine = 1. - smoothstep(.12, .5, px);
        vec3 oN = normalize(vON), dNx = dFdx(oN), dNy = dFdy(oN), dPx = dFdx(vO), dPy = dFdy(vO);
        float curv = max(dot(dNx,dPx)/(dot(dPx,dPx)+1e-5), dot(dNy,dPy)/(dot(dPy,dPy)+1e-5)); // 凸曲率 1/mm
        float blot = fbm(vO*.045+11.), mid = fbm(vO*.35);
        float wear = clamp(smoothstep(.45,1.5,curv) * (1.-smoothstep(4.,8.,curv)) * smoothstep(.36,.66,mix(blot,mid,.55)) * uWear, 0., 1.);
        float scr = smoothstep(.80,.86, vn(vec3(vO.x*.5+vO.y*1.4, vO.y*5.-vO.x*2.2, vO.z*2.))) * smoothstep(.55,.75,blot) * fine * uWear * .22;
        wear = max(wear, scr);
        float grain = (vn(vO*6.)-.5)*fine;
        if (uWood > .5) { // 樺木層板：沿 z 疊合的薄板，加上順著 x 的木紋
          float warp = fbm(vec3(vO.x*.012, vO.y*.05, vO.z*.05))*5., ply = sin(vO.z*2.0 + warp), line = smoothstep(.72, 1., ply);
          float fib = vn(vec3(vO.x*.05, vO.y*1.3, vO.z*1.3))*.6 + vn(vec3(vO.x*.16, vO.y*4., vO.z*4.))*.4;
          diffuseColor.rgb *= (.62 + fib*.85) * (1. - line*.42*step(uWood,1.5)*(1.-smoothstep(.25,.9,px))); diffuseColor.r *= 1. + (blot-.5)*.25; }
        diffuseColor.rgb *= 1. + (blot-.5)*.16 + grain*uGrain;
        diffuseColor.rgb = mix(diffuseColor.rgb, uWearColor, wear);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.125,.11), smoothstep(.55,.9,fbm(vO*.03+40.))*.12*(1.-uChrome));`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + ((mid-.5)*.22 + (blot-.5)*.18)*(1.-uChrome*.7) + grain*uGrain*.5 - wear*.2
          + uBrushed*fine*(vn(vec3(vO.x*7., vO.yz*.5))-.5)*.3, .08, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 1., wear);')
      // 夜空的倒影太均勻，拋光面看起來會像灰漆；依反射方向壓出「亮天、暗地平線、次亮地面」與直向亮帶，亮度仍隨環境光
      .replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
        if (uChrome > 0.) { vec3 rd = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix); float az = atan(rd.x, rd.z);
          float sky = smoothstep(.0, .16, rd.y) * (1. - .55*smoothstep(.35, .95, rd.y)), gnd = smoothstep(.04, .5, -rd.y) * .42, band = smoothstep(.35, .9, sin(az*3. + 1.) * .6 + sin(az*5. + 2.4) * .4);
          radiance *= mix(1., .62 + (sky + gnd) * (.55 + band * 1.5), uChrome); }
        #endif`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { float hgt = (vn(vO*5.)*uBump + vn(vO*1.6)*uStipple) * fine;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1); vec3 g = sign(det)*(dFdx(hgt)*.001*r1 + dFdy(hgt)*.001*r2);
          g /= max(abs(det), 1e-12); if (abs(det) > 1e-12 && dot(g, g) < .25) normal = normalize(normal - g); else { normal = normalize(vViewPosition); diffuseColor.rgb = diffuse * .5; metalnessFactor = 0.; roughnessFactor = 1.; } } // 三角面邊緣 det 趨近 0，算出的斜率不可信，不略過會閃白點
`);
  };
  m.customProgramCacheKey = () => 'gun';
  return m;
}
export const gunMaterials = () => ({
  anodized: make({ color: 0x292a2d, rough: .42, metal: .55, wear: .75, wearColor: 0x77797c, grain: .25, bump: .014 }),
  steel: make({ color: 0x222224, rough: .42, metal: .75, wear: .8, wearColor: 0x8f8d89, grain: .3, bump: .016 }),
  bolt: make({ color: 0x4b4b4c, rough: .36, metal: .95, wear: .9, wearColor: 0xa9a7a2, grain: .15, brushed: 1 }),
  blued: make({ color: 0x1b1f2a, rough: .27, metal: .84, wear: .45, wearColor: 0x8f9399, grain: .06, bump: .003 }),
  polymer: make({ color: 0x1a1b1c, rough: .56, metal: 0, wear: .18, wearColor: 0x45464a, bump: .03, stipple: .1 }),
  rubber: make({ color: 0x101011, rough: .88, metal: 0, bump: .05, stipple: .08 }),
  magazine: make({ color: 0x3c3f41, rough: .47, metal: .6, wear: 1, wearColor: 0x9b9d9e, grain: .3, bump: .016 }),
  brass: make({ color: 0xc08a3e, rough: .27, metal: 1, grain: .1, brushed: .6 }),
  copper: make({ color: 0xb06a42, rough: .3, metal: 1, brushed: .6 }),
  lead: make({ color: 0x5a5b5d, rough: .5, metal: .7, grain: .1 }),
  tip: make({ color: 0x2f5a34, rough: .5, metal: .1 }),
  wood: make({ color: 0x532a14, rough: .4, metal: 0, wear: .5, wearColor: 0x9a6438, grain: .1, wood: 1 }),
  walnut: make({ color: 0x4a2817, rough: .38, metal: 0, wear: .35, wearColor: 0x8a5a38, grain: .1, wood: 2 }),
  bakelite: make({ color: 0x35140c, rough: .3, metal: 0, wear: .25, wearColor: 0x8a4a2c, bump: .01 }),
  olive: make({ color: 0x2f3a28, rough: .6, metal: 0, wear: .25, wearColor: 0x5a6350, bump: .02, stipple: .06 }),
  tan: make({ color: 0x5c4c34, rough: .58, metal: 0, wear: .3, wearColor: 0x9a835e, bump: .02, stipple: .08 }),
  sand: make({ color: 0x58493a, rough: .46, metal: .35, wear: .6, wearColor: 0x8f8a80, grain: .22, bump: .012 }),
  chrome: make({ color: 0xb4b7ba, rough: .18, metal: .9, wear: .25, wearColor: 0xf0f0ee, grain: .04, bump: .002, brushed: .35, chrome: 1 }),
  parker: make({ color: 0x2c2e2e, rough: .55, metal: .6, wear: .7, wearColor: 0x7d7d7a, grain: .35, bump: .02 }),
  hull: make({ color: 0x6e1410, rough: .42, metal: 0, bump: .01 }),
  lacquer: make({ color: 0x5b5538, rough: .36, metal: .75, grain: .1 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .95 }),
});
export type GunMats = ReturnType<typeof gunMaterials>;
/** 反射用攝影棚：長條柔光箱在黑色槍身上拉出高光線。 */
export function studioEnv(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x4a4d42);
  const add = (w: number, h: number, x: number, y: number, z: number, i: number, c = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  add(9, 2.2, 0, 6, 2.5, 14); add(8, 1.4, 1, 3, 6, 13, 0xfff1dc); add(8, 1.4, -1, 3, -6, 13, 0xe2ecff); add(6, .5, 0, -1.6, 6, 5); add(6, .5, 0, -1.6, -6, 5);
  add(1.2, 5, 7, 1.5, 0, 7, 0xe2ecff); add(1.2, 5, -7, 1.5, 1, 4, 0xfff1dc); add(14, 14, 0, -4, 0, .35, 0xb9b6a2);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, .02).texture; p.dispose(); return t;
}
