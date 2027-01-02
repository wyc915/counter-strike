import * as THREE from 'three';
import { type Car, CARS as SIZES } from '../core/cars';
import type { Kit } from './kit';
import { TIER } from '../render/quality';
export const CARS = (Object.keys(SIZES) as Car[]).filter(n => n !== 'covered');
/** 車漆顏色：多年日曬後的舊車色 */
export const COATS = [0x8d9092, 0x5e1a16, 0x27435f, 0xa39f92, 0x3a5442, 0x7d6c4a, 0x3c4045, 0x6f3a22, 0x50606e, 0xb0ada4].map(c => new THREE.Color(c));
/** 荒廢多年的車：車漆褪色與鏽斑、車頂積塵、車側下緣泥污、玻璃龜裂。顏色只染車漆；髒污位置依車身座標與每台的亂數決定 */
export function weathered(kit: Kit): Kit {
  const done = new Set<THREE.Material>();
  for (const ps of Object.values(kit)) for (const { m } of ps) { if (done.has(m)) continue; done.add(m); const own = !!m.userData.glass || m.name === 'veh_bus'; m.side = own ? THREE.FrontSide : THREE.DoubleSide; m.envMapIntensity = own ? 1.5 : 1.15; m.customProgramCacheKey = () => `veh${own}${m.name === 'veh_bus'}`;
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vF,vU; flat varying float vS;').replace('#include <begin_vertex>', `#include <begin_vertex>
vO=position; vF=normal; vS=0.; vU=normal;
#ifdef USE_INSTANCING
vS=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.2)))*437.5); vU=mat3(instanceMatrix)*normal;
#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO,vF,vU; flat varying float vS; float gk=0.,rs=0.,ds=0.; float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+vS*91.)*43758.5);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);} float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}`)
        .replace('#include <color_fragment>', `{ vec3 q=vO+vS*37.+9.,tint=vec3(1.);
#if defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)
tint=vColor.rgb;
#endif
 float a=n3(q*2.1),b=n3(q*7.3),c=n3(q*24.),up=smoothstep(.45,.9,normalize(vU).y);
${own ? `float mk=texture2D(roughnessMap,vRoughnessMapUv).r,pt=smoothstep(.66,.86,mk),gl=smoothstep(.3,.42,mk)*(1.-pt); diffuseColor.rgb*=mix(vec3(1.),tint,pt); float lum=dot(diffuseColor.rgb,vec3(.33));
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(lum),diffuseColor.rgb,.55)*1.12+.012,pt*up*smoothstep(.3,.7,a)); // 褪色
 rs=pt*smoothstep(.60,.68,a*.5+b*.32+c*.16+.13*(1.-smoothstep(.25,.75,vO.y))+.05*up+(vS-.5)*.10); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.115,.042,.018),vec3(.045,.022,.014),smoothstep(.3,.7,c)),rs);
 float run=pt*(1.-up)*smoothstep(.62,.80,n3(vec3(q.x*9.,q.y*.7,q.z*9.)))*.5; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.036,.02),run);
 if(gl>.5){ vec3 f=abs(vF); bool sd=f.z>f.x; vec2 p=sd?vO.xy:vO.zy; float id=sd?(vF.z>0.?1.:2.)+floor((vO.x+3.)/1.05)*4.:(vF.x>0.?31.:33.),st=hh(vec2(id,3.)); vec2 o=sd?vec2(floor((vO.x+3.)/1.05)*1.05-2.475+(hh(vec2(id,5.))-.5)*.4,1.12):vec2((hh(vec2(id,5.))-.5)*.8,1.1),d=p-o; float r=length(d),w=clamp(max(fwidth(p.x),fwidth(p.y))*.8,.0026,.01);
  if(st<.45){ float k=atan(d.y,d.x)*2.07+6.5,i=floor(k),g=(fract(k)-.2-.6*hh(vec2(i,id)))/2.07*r+(hh(vec2(floor(r*11.),i))-.5)*.01*step(.09,r),L=.12+.75*hh(vec2(i+.5,id)),ln=(1.-smoothstep(w*.4,w*1.6,abs(g)))*smoothstep(L,L*.55,r); for(int z=0;z<3;z++)ln=max(ln,(1.-smoothstep(w*.4,w*1.6,abs(r-(.055+.085*float(z))*(1.+.2*(hh(vec2(i,float(z)+id))-.5)))))*step(.72,hh(vec2(i+20.,float(z)+id)))*.5); ln=max(ln,smoothstep(.075,.02,r)*.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.16,.16),ln*.6); gk=ln; }
  else if(st<.62&&length(vec2(d.x*.8,d.y))<.20+.16*n3(vec3(d*7.,id))){ diffuseColor.rgb=vec3(.003); gk=1.; } }` : 'diffuseColor.rgb*=tint;'}
 float mud=smoothstep(.62,.12,vO.y+b*.22)*.75; ds=clamp(up*(.22+.5*a)*smoothstep(.15,.75,b)${own ? '+.10*smoothstep(.4,.8,a)' : ''},0.,.72); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.062,.056,.045)*(.7+.6*c),ds); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.060,.050,.037)*(.7+.6*c),mud); ds=max(ds,mud);${TIER ? `
 /* 湊近看才出現的細節：漆面顆粒與細刮痕${m.name === 'veh_bus' ? '、鈑金接縫與鉚釘' : ''} */ float nr=smoothstep(9.,2.5,length(vViewPosition)); if(nr>0.){ float g=n3(q*95.),sc=n3(vec3(q.x*5.,q.y*130.,q.z*5.)); diffuseColor.rgb*=1.+nr*((g-.5)*.26+(c-.5)*.26+(sc-.5)*.20); gk=max(gk,nr*.16*smoothstep(.45,.85,g)); ${m.name === 'veh_bus' ? 'float sx=abs(fract(vO.x/1.05+.5)-.5)*1.05,rv=length(vec2(sx-.035,(fract(vO.y/.11)-.5)*.11)); diffuseColor.rgb*=1.-nr*pt*(1.-up)*max(smoothstep(.010,.004,sx)*.65,smoothstep(.013,.008,rv)*.35);' : ''} }` : ''} }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.94,max(max(rs,ds),gk));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-max(max(rs,ds),gk);');
    }; }
  return kit;
}
