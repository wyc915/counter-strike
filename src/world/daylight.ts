import * as THREE from 'three';
/** 進場時間：半夜或清晨。進場前選好，之後不能換 */
export type Hour = 'night' | 'dawn';
export const hourOf = (v: unknown): Hour => v === 'dawn' ? 'dawn' : 'night';
/** 清晨太陽的方向：東方偏南、仰角約 20 度 */
export const SUN = new THREE.Vector3(.78, .335, .42).normalize();
const n = (x: number) => x.toFixed(4), V = `vec3(${n(SUN.x)},${n(SUN.y)},${n(SUN.z)})`;
/** 太陽光的顏色 */
export const SUNLIGHT = new THREE.Color(1, .74, .47);
/** 著色器共用：雲的破口投到地面的形狀（陽光只從破口灑下來）、地平線與天空的顏色。場景、天空、霧、水面倒影與光束都用同一份，彼此才對得起來 */
export const DAWN = /* glsl */`
#define SUN_DIR ${V}
float dwh(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
float dwn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(dwh(i),dwh(i+vec2(1,0)),f.x),mix(dwh(i+vec2(0,1)),dwh(i+vec2(1,1)),f.x),f.y);}
float breaks(vec3 p,float t){ vec2 q=(p.xz-SUN_DIR.xz/SUN_DIR.y*p.y)/38.+vec2(t*.010,t*.004); return smoothstep(.34,.60,dwn(q)*.68+dwn(q*2.6+7.3)*.32); }
vec3 dawnRim(vec3 v){ float m=max(dot(normalize(vec3(v.x,.0001,v.z)),normalize(vec3(SUN_DIR.x,0.,SUN_DIR.z))),0.); return mix(vec3(.215,.225,.275),vec3(.78,.46,.26),pow(m,2.4)); }
vec3 dawnSky(vec3 v){ float y=max(v.y,0.),mu=max(dot(v,SUN_DIR),0.); vec3 c=mix(dawnRim(v),mix(vec3(.24,.27,.37),vec3(.055,.125,.30),smoothstep(.05,.70,y)),smoothstep(0.,.34,y)); return c+vec3(1.0,.52,.20)*(pow(mu,7.)*.40+pow(mu,60.)*.8); }
`;
/** 清晨的天空：破碎的雲、雲縫透出的光束與太陽。env 為 1 時供環境貼圖使用，太陽壓暗以免反光出現亮斑 */
export const dawnDome = (time: { value: number }) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { env: { value: 0 }, tt: time }, vertexShader: 'varying vec3 d; void main(){d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d; uniform float env,tt; ${DAWN}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*dwn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
  float cloud(vec3 v){ vec2 q=v.xz/(max(v.y,0.)+.16)*1.25+vec2(tt*.004,tt*.0015); return fb(q*.8+vec2(fb(q*1.3)*.8,3.)); }
  void main(){ vec3 v=normalize(d); float y=max(v.y,0.),mu=max(dot(v,SUN_DIR),0.); vec3 c=dawnSky(v);
    float k=cloud(v),cl=smoothstep(.40,.56,k)*smoothstep(.015,.11,y),thick=smoothstep(.42,.80,k);
    /* 往太陽方向挪一點再取一次：迎光面亮、背光面暗，邊緣透光 */ float k2=cloud(normalize(v+SUN_DIR*.10)),lit=clamp((k-k2)*4.5+.36,0.,1.); vec3 under=mix(vec3(.125,.125,.170),vec3(.24,.155,.140),pow(mu,3.)),top=mix(vec3(.62,.44,.38),vec3(1.9,1.0,.44),pow(mu,4.)); vec3 cc=mix(under,top,lit*(1.-thick*.45)); cc+=vec3(2.2,1.15,.45)*pow(mu,16.)*(1.-thick)*.9;
    float md=acos(min(dot(v,SUN_DIR),1.)); c+=(vec3(60.,42.,24.)*smoothstep(.0200,.0165,md)*(1.-env)+vec3(5.,2.7,1.1)*exp(-md*24.)*mix(1.,.35,env));
    c=mix(c,cc,cl*mix(.93,.55,smoothstep(.06,.0,md)*(1.-thick)));
    /* 雲縫漏下的光束：以太陽為中心往外輻射 */ vec3 X=normalize(cross(vec3(0.,1.,0.),SUN_DIR)),Y=cross(SUN_DIR,X); float a=atan(dot(v,Y),dot(v,X)); float r=dwn(vec2(a*5.+9.,tt*.02))*.6+dwn(vec2(a*13.+3.,tt*.03))*.4; c+=vec3(1.1,.60,.27)*smoothstep(.48,.74,r)*exp(-md*2.6)*smoothstep(.02,.09,md)*.55;
    float A=atan(v.z,v.x)/6.2832+.5; for(int i=0;i<2;i++){ float f=i==0?9.:23.,x=A*f,g=fract(x),w=g*g*(3.-2.*g),h=mix(dwh(vec2(floor(x),f)),dwh(vec2(mod(floor(x)+1.,f),f)),w),s=i==0?420.:260.,t=fract(A*s),hh=(i==0?.045+.075*h:.018+.05*h)+(i==0?.006:.014)*(1.-abs(t-.5)*2.)*(.4+.6*dwh(vec2(floor(A*s),f))); if(v.y<hh&&v.y>-.05)c=mix(dawnRim(v),vec3(.065,.085,.105),(i==0?.22:.42)*smoothstep(-.02,hh,v.y)); } // 遠山浮在晨霧上
    if(v.y<0.)c=mix(dawnRim(v),vec3(.16,.14,.11),smoothstep(0.,-.12,v.y)); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` });
