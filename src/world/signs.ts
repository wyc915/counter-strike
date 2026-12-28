import { onLang, tr } from '../lang';
import * as THREE from 'three';
/** 招牌圖集：4×8 格；前半為燈箱、後半為霓虹管 */
const BOX: [string, string, string][] = [['PHARMACY', '#e9efe9', '#1d7a43'], ['LIQUOR', '#f0d9a0', '#8a1c14'], ['大安藥局', '#eef1ea', '#1e6b3a'], ['24H DINER', '#b32a1c', '#f7ead0'], ['PAWN SHOP', '#f2c230', '#1c1a18'], ['永和豆漿', '#f3e6c4', '#a3221a'], ['LAUNDRY', '#dfe9f0', '#1d4f86'], ['牛肉麵', '#b8261a', '#f8dfa0'], ['CLINIC', '#eef2f2', '#a02424'], ['便利商店', '#1f6d4c', '#f4f4ea'], ['CITY BANK', '#1d2f4d', '#d9d2ba'], ['五金行', '#e8dfc8', '#2c4a7a'], ['BAKERY', '#e7d3ac', '#6b3416'], ['當舖', '#c9982a', '#1d120a'], ['BOOKS', '#2b3d34', '#e2d8b8'], ['眼鏡行', '#e9ecec', '#22467c']];
const NEON: [string, string][] = [['HOTEL', '#ff3b30'], ['BAR', '#ff4fa0'], ['OPEN', '#ff5a2a'], ['旅社', '#ff3a50'], ['網咖', '#38d6ff'], ['CINEMA', '#ffb43a'], ['TATTOO', '#b06bff'], ['NOODLES', '#ff7a2a'], ['卡拉OK', '#ff48c0'], ['MOTEL', '#46e0c0'], ['酒吧', '#ff3f7a'], ['GAMES', '#5a8bff'], ['CAFE', '#ffce6a'], ['理髮廳', '#5ad0ff'], ['PIZZA', '#ff4a3a'], ['夜市', '#ffb030']];
export const NEON_COLORS = NEON.map(n => new THREE.Color(n[1]).getHex());
export function signMaterial(time: { value: number }) {
  let m: THREE.CanvasTexture | null = null; const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d')!, font = (n: number, w = 800) => `${w} ${n}px "Arial Narrow","Microsoft JhengHei","PingFang TC","Noto Sans TC",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const fit = (t: string, w: number, h: number) => { let n = h; do { x.font = font(n); n -= 2; } while (x.measureText(t).width > w); };
  onLang(() => { // 換語言時重畫
  BOX.forEach(([zh, bg, fg], i) => { const t = tr(zh); const X = i % 4 * 256, Y = Math.floor(i / 4) * 128; x.fillStyle = bg; x.fillRect(X, Y, 256, 128); x.strokeStyle = fg; x.lineWidth = 3; x.strokeRect(X + 7, Y + 7, 242, 114); x.fillStyle = fg; fit(t, 216, 78); x.fillText(t, X + 128, Y + 68); for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(30,20,12,${Math.random() * .22})`; const w = Math.random() * 26; x.fillRect(X + Math.random() * 256, Y + Math.random() * 128, Math.random() * 3 + .5, w); } });
  NEON.forEach(([zh, col], i) => { const t = tr(zh); const X = i % 4 * 256, Y = 512 + Math.floor(i / 4) * 128; x.fillStyle = '#0b0a0c'; x.fillRect(X, Y, 256, 128); x.save(); x.beginPath(); x.rect(X, Y, 256, 128); x.clip(); fit(t, 200, 76); x.lineJoin = 'round'; x.strokeStyle = col; x.shadowColor = col; x.shadowBlur = 16; x.globalAlpha = .55; x.lineWidth = 7; x.strokeText(t, X + 128, Y + 68); x.globalAlpha = 1; x.shadowBlur = 5; x.lineWidth = 3.2; x.strokeText(t, X + 128, Y + 68); x.shadowBlur = 0; x.strokeStyle = '#fff'; x.lineWidth = 1; x.strokeText(t, X + 128, Y + 68); x.strokeStyle = col; x.lineWidth = 2.5; x.shadowBlur = 8; x.strokeRect(X + 14, Y + 14, 228, 100); x.restore(); });
  if (m) m.needsUpdate = true; });
  m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8;
  // 頂點色 r＝亮度、g＝閃爍種子
  const s = new THREE.MeshStandardMaterial({ map: m, vertexColors: true, roughness: .45 }); s.onBeforeCompile = q => { q.uniforms.tt = time; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float tt;').replace('#include <color_fragment>', 'float glow=vColor.r*(sin(tt*.9+vColor.g*7.31)>.965?.25:1.); diffuseColor.rgb*=.55;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=texture2D(map,vMapUv).rgb*glow;'); }; return s;
}
/** 第 i 格的四角 uv（左下起、逆時針） */
export const signUv = (i: number): [number, number][] => { const x = i % 4 / 4, y = 1 - Math.floor(i / 4) / 8, e = .001; return [[x + e, y - .125 + e], [x + .25 - e, y - .125 + e], [x + .25 - e, y - e], [x + e, y - e]]; };
/** 窗後的房間：以視差假造室內深度，少數房間還亮著 */
export function paneMaterial(time: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1.6 });
  m.onBeforeCompile = s => { s.uniforms.tt = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 room; attribute vec2 at2; flat varying vec4 vR; varying vec2 vA; varying vec3 vP,vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=room; vA=at2; vP=(modelMatrix*vec4(position,1.)).xyz; vN2=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec4 vR; varying vec2 vA; varying vec3 vP,vN2; uniform float tt; float gl0=0.; vec3 em=vec3(0.); float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+vR.x*91.7)*43758.5);}
      vec2 vr(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=g+vec2(hh(i+g),hh(i+g+7.))-f;float d=length(o);if(d<a){b=a;a=d;}else b=min(b,d);}return vec2(a,b);}`)
      .replace('#include <map_fragment>', `vec3 V=normalize(vP-cameraPosition),N0=normalize(vN2),T0=normalize(cross(vec3(0.,1.,0.),N0)); vec3 rd=vec3(dot(V,T0),V.y,-dot(V,N0)); bool shop=vR.z>.5&&vR.z<1.5; float W=vR.w*.5+(shop?1.4:.8),Y0=shop?-.35:-.85,Y1=shop?2.75:2.2,Z=shop?7.:3.6;
        vec3 ro=vec3(vA,0.); float tx=((rd.x>0.?W:-W)-ro.x)/(abs(rd.x)<1e-4?(rd.x>0.?1e-4:-1e-4):rd.x),ty=((rd.y>0.?Y1:Y0)-ro.y)/(abs(rd.y)<1e-4?(rd.y>0.?1e-4:-1e-4):rd.y),tz=Z/max(rd.z,1e-4),t=min(tx,min(ty,tz)); vec3 h=ro+rd*t; float k1=hh(vec2(1.,2.)),k2=hh(vec2(3.,5.)),k3=hh(vec2(7.,1.));
        vec3 c=mix(vec3(.34,.29,.22),mix(vec3(.20,.26,.24),vec3(.36,.22,.18),k2),k1); if(t==ty)c=rd.y>0.?vec3(.38,.36,.33):vec3(.13,.09,.06); else if(t==tz){ if(k3>.35&&abs(h.x-k2*W+.4)<.45&&h.y<1.25)c*=.12; else if(h.y<Y0+.95+.5*step(.5,k2)&&abs(h.x+k1*W*.5)<.9)c*=.35; } else if(shop){ float sh=step(.12,fract(h.y*2.1)); c*=mix(.4,1.,sh)*(.5+.6*hh(floor(vec2(h.z*5.,h.y*2.1)))); }
        c*=.75+.25*hh(floor(h.xy*vec2(3.,2.))+floor(h.z*2.)); vec3 lp=vec3(0.,Y1-.35,Z*.5); float ld=distance(h,lp); float fl=vR.y>.5?(k2>.82?.55+.45*sin(tt*(6.+k1*9.))*sin(tt*3.1):1.):0.; vec3 lc=k2>.82?vec3(.35,.55,1.):mix(vec3(1.,.62,.28),vec3(1.,.82,.58),k1); em=c*lc*fl*(2.6/(1.+ld*ld*.5));
        diffuseColor.rgb=c*exp(-t*.55)*.55; float cu=vR.z<.5&&k3<.42?smoothstep(.0,.03,abs(vA.x+(k1-.5)*.5)-vR.w*(.10+.30*k2)):0.; vec3 cc=mix(vec3(.30,.26,.20),mix(vec3(.24,.10,.08),vec3(.12,.17,.20),k1),step(.5,k2))*(.55+.45*sin(vA.x*46.+sin(vA.y*3.)*1.2)); diffuseColor.rgb=mix(diffuseColor.rgb,cc,cu); em=mix(em,cc*lc*fl*.55,cu);
        vec2 cr=vr(vA*(shop?2.6:4.2)); float holeR=k1*.9+.15,hd=length((vA-vec2((k2-.5)*vR.w*.5,.5+k3*.9))*vec2(1.,.8)); float gone=vR.z>1.5?1.:step(.45,k1)*step(hd+(hh(floor(vA*5.))-.5)*.35+cr.x*.18,holeR*(shop?1.25:.62)); float ln=(1.-smoothstep(0.,.035,cr.y-cr.x))*step(.45,k1)*smoothstep(holeR+1.1,holeR*.4,hd)*(1.-gone);
        gl0=1.-gone; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35),ln*.35); float dust=(.5+.5*sin(vA.x*3.+k1*9.)*sin(vA.y*2.3+k2*9.)); diffuseColor.rgb+=gl0*vec3(.030,.028,.024)*dust;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(1.,.10+.12*vR.x,gl0);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=em;');
  }; return m;
}
