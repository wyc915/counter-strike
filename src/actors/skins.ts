import * as THREE from 'three';
import { type Anatomy, anatomy, bakedMaterial, maps, bodyGeometry, hidden, type Kind, photo, type Sculpt, worn } from './body';
import { aged, buildModel, garment, geometry, type Model } from './imported';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), C = (h: number) => new THREE.Color(h);
/** 染色倍率：0x40 為 1 倍，可以比原色亮 */
export const tint = (h = 0x404040) => new THREE.Color((h >> 16 & 255) / 64, (h >> 8 & 255) / 64, (h & 255) / 64);
/** CPU 端雜訊，供幾何起伏使用 */
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = (a: number, b: number, t: number) => a + (b - a) * t;
  const q = (dz: number) => L(L(hash(i, j, k + dz), hash(i + 1, j, k + dz), u), L(hash(i, j + 1, k + dz), hash(i + 1, j + 1, k + dz), u), v); return L(q(0), q(1), w);
}
const ss = THREE.MathUtils.smoothstep;

export interface Look {
  kind: Kind; seed: number; /** 活人（隊員）：直接採用皮膚照片的顏色；beard 為鬍子濃密度，gain 為膚色倍率；衣服與護甲共用 soldier 的貼圖再染色 */ human?: { beard: number; /** 頭髮外擴（m） */ puff: number; gain: [number, number, number]; cloth: number; vest: number; under?: (p: THREE.Vector3, A: Anatomy) => boolean }; /** 改用外部模型 */ model?: Model;
  pale: number; sallow: number; livor: number; vein: number; veins: number;
  /** 0 光頭，1 全髮 */ hair: number; hairColor: number;
  blood: number; iris: number; eyeGlow?: number;
  /** 傷口：骨頭名、偏移、半徑（m） */ wounds: [string, V3, number][];
  /** 皮膚照片 */ skin: string;
  wear?: { /** 衣物照片與法線 */ tex: string; nrm: string; shoe?: string; /** 飽和度、亮度 */ sat: number; lum: number; /** 改染成單色（1）或迷彩（2） */ dye?: 0 | 1 | 2; color?: number; color2?: number; tear: number; tearPants?: number; /** 袖長 0–1、褲管底部高度（m） */ sleeve?: number; end?: number; /** 把素材上的圖案換成旁邊的布料：[x0,y0,x1,y1,位移x,位移y] */ patch?: number[]; rough?: number };
  hairTex?: string; brow?: string; /** 掉髮程度 0–1 */ bald?: number;
  sculpt?: Sculpt; /** 額外皮膚著色 */ extra?: string;
  /** 消瘦程度 0–1：凹陷的臉頰、眼窩、肋骨與脊椎 */ gaunt?: number;
  /** 撕開的臉頰：左右（1、-1，0 為無）與半徑（m） */ cheek?: [number, number];
  /** 護甲顏色 */ plate?: number; /** 護甲範圍：離邊緣的距離（m），≤0 為沒有護甲 */ armor?: (p: THREE.Vector3, arm: number, A: Anatomy) => number; attach?: (A: Anatomy, surf: Surf) => [string, THREE.Object3D][];
}
type V3 = [number, number, number];
/** 由某點朝某方向找到皮膚最外側的表面 */
export type Surf = (from: THREE.Vector3, dir: THREE.Vector3) => { p: THREE.Vector3; n: THREE.Vector3 } | null;
const SKIN = `
 vec3 ph=pow(texture(skinT,T).rgb,vec3(2.2)), av=pow(textureLod(skinT,vec2(.35,.78),7.).rgb,vec3(2.2)), loc=pow(textureLod(skinT,T,3.5).rgb,vec3(2.2)); float pl=dot(ph,vec3(.33)), ll=dot(loc,vec3(.33)), al=dot(av,vec3(.33));
 float big=fbm(P*6.+seed), mid=fbm(P*24.+seed*2.); vec3 tone=mix(pale,sallow,sm(.36,.64,big+(mid-.5)*.4)); tone=mix(tone,livor,sm(.46,.74,fbm(P*9.+seed+11.))*.6);
 float hd=sm(.17,.10,distance(P,head+vec3(0.,.02,.02)));
 vec3 rel=ph/av; col=tone*mix(vec3(pl/al),rel,.8)*.62*pow(max(pl/ll,.2),.9)*(.85+.3*fbm(P*70.+seed)); height+=clamp((pl-ll)/al,-.5,.5)*.0022;
 float ends=max(1.-sm(.05,.42,P.y),1.-sm(.06,.24,min(distance(P,handL),distance(P,handR)))); col=mix(col,livor*.62,ends*.6);
 float vr=ridge(P*13.+vec3(fbm(P*7.+seed)*1.7)); float ve=sm(.84,.93,vr)*sm(.45,.62,fbm(P*3.6+seed*3.))*veins; col=mix(col,vein*.7,ve*.5); height+=ve*.0006;
 height+=(vn(P*900.)-.5)*.00022+(fbm(P*150.+seed)-.5)*.0004; rough=.62-.12*mid+.1*vn(P*400.);
 // 細血管與屍斑
 float cap=sm(.80,.94,ridge(P*46.+fbm(P*30.)*2.))*sm(.42,.62,fbm(P*13.+seed*2.3)); col=mix(col,vec3(.16,.035,.05),cap*.35*min(1.,veins)); float mot=sm(.50,.68,fbm(P*30.+seed*6.)); col=mix(col,col*vec3(.62,.50,.58),mot*.55*min(1.,veins)); rough-=hd*.08;
 // 消瘦：肋骨、脊椎、頸部肌腱
 if(gaunt>0.){ float ax=abs(P.x), rb=(P.y+ax*.42-(P.z<spine.z?.02:0.))/.034; float rm=gaunt*sm(ribs.x,ribs.x+.05,P.y)*sm(ribs.y,ribs.y-.07,P.y)*sm(.02,.055,ax)*sm(ribs.z,ribs.z-.03,ax); float rw=.5+.5*cos(rb*6.2832); height+=rm*(rw-.5)*.0040; col*=1.-rm*.27*sm(.6,.0,rw);
  float sp=gaunt*sm(.022,.008,ax)*step(P.z,spine.z)*sm(ribs.x-.12,ribs.x,P.y)*sm(ribs.y+.16,ribs.y+.08,P.y), sw=.5+.5*cos(P.y/.036*6.2832); height+=sp*sw*.005; col*=1.-sp*.35*(1.-sw);
  float nk=gaunt*sm(ribs.y+.04,ribs.y+.07,P.y)*sm(head.y-.01,head.y-.04,P.y)*step(spine.z,P.z); float tn=sm(.010,.002,abs(ax-(.012+(P.y-ribs.y-.05)*.42))); height+=nk*tn*.004; col*=1.-nk*(1.-tn)*.25; }
 float de=min(distance(P,eyeL),distance(P,eyeR))+(mid-.5)*.012, so=1.-sm(.017,.036,de); col=mix(col,vec3(.075,.022,.028),so*.82*min(1.,veins+.1)); col=mix(col,vec3(.16,.02,.022),sm(.0185,.0155,de)*min(1.,veins)*.8);
 // 頭髮
 vec3 hr=P-head; float hm=sm(-.006,.012,hr.y*.75-hr.z*.62-.028+(fbm(P*55.)-.5)*.05)*sm(-.005,.03,hr.y+.0)*hairy; hm*=sm(.32,.5,fbm(P*16.+seed*5.)+hairy*.28);
 float st=vn(vec3(atan(hr.x,hr.z)*70.,hr.y*50.,1.)); col=mix(col,hairCol*(.10+.22*st),hm*.95); height+=hm*(st-.3)*.0008; rough=mix(rough,.55,hm);
 // 傷口：外圈瘀血、內部撕裂的肌肉
 for(int i=0;i<WN;i++){ vec4 w=wounds[i]; if(w.w<=0.)continue; float jag=(fbm(P*38.+seed)-.5)*1.1+(fbm(P*140.+seed)-.5)*.35; float d=distance(P,w.xyz)/w.w+jag; float br=1.-sm(.85,2.3,d+(fbm(P*60.)-.5)*.6), inn=1.-sm(.74,.80,d), deep=1.-sm(.25,.6,d);
  vec3 dv=(P-w.xyz)/w.w; float run=sm(.50,.60,vn(vec3(P.x*95.+seed,P.y*5.,P.z*95.)))*step(dv.y,.2)*sm(-5.5,-.4,dv.y+vn(P*40.)*1.5)*sm(1.05,.55,length(dv.xz)); col=mix(col,vec3(.040,.003,.003),run*.92); rough=mix(rough,.22,run); height+=run*.0005;
  col=mix(col,vec3(.13,.035,.055),br*.6); vec3 fl=mix(vec3(.075,.007,.005),vec3(.018,.002,.002),sm(.35,.7,fbm(P*vec3(60.,150.,60.)))); float fib=sm(.35,.75,vn(vec3(dot(P,vec3(420.,60.,240.)),dot(P,vec3(30.,55.,20.)),1.))); fl=mix(vec3(.022,.002,.002),mix(vec3(.082,.008,.006),vec3(.15,.030,.020),fbm(P*70.)),fib); fl=mix(fl,vec3(.012,.001,.001),deep*.7); float crust=sm(.80,.86,d)*(1.-sm(.98,1.25,d));
  col=mix(col,fl,inn); col=mix(col,mix(vec3(.035,.004,.004),vec3(.11,.035,.03),fbm(P*210.)),crust*.92); height+=-(1.-sm(.55,.92,d))*.0042-deep*.0012+inn*fib*.0022+crust*(.0008+.0014*fbm(P*180.)); rough=mix(rough,mix(.42,.20,fib),inn); rough=mix(rough,.62,max(crust,sm(.66,.78,d)*(1.-sm(1.,1.2,d)))); }
 // 口部血跡與滴流
 vec3 mr=P-mouth; float front=sm(-.05,.0,mr.z+.02+max(0.,-mr.y)*.25); float dm=length(mr*vec3(.85,1.,.7)); float bn=(fbm(P*42.+seed)-.5)*.075+(fbm(P*170.+seed)-.5)*.02, bR=.021+.020*blood; float bl=1.-sm(bR-.0035,bR+.0035,dm+bn), stain=(1.-sm(bR,bR+.045,dm+bn*.6))*sm(.35,.6,vn(vec3(P.x*260.,P.y*26.,seed))+.25*bl)*step(.01,blood);
 float dr=sm(.5,.62,vn(vec3(P.x*75.+seed,P.y*4.,seed))+.25*fbm(P*30.))*sm(.02,-.02,mr.y)*sm(-.12-.28*blood,-.03,mr.y)*(1.-sm(.03,.075,abs(mr.x)))*front; col=mix(col,vec3(.085,.018,.014),stain*front*.55); bl=max(bl*front,dr)*min(1.,blood*1.6);
 float splat=sm(.66,.7,fbm(P*17.+seed*7.))*sm(.45,.6,fbm(P*3.+seed))*blood; bl=max(bl,splat*.85);
 float th=sm(.34,.66,fbm(P*34.+4.)); vec3 bc=mix(vec3(.056,.003,.0025),vec3(.010,.001,.001),th); col=mix(col,bc,bl*.96); rough=mix(rough,mix(.24,.55,sm(.42,.66,fbm(P*60.+9.))),bl); height+=bl*(.0005+.0009*th);
 float grime=sm(.42,.72,fbm(P*11.+seed*4.))*.75; col=mix(col,vec3(.035,.027,.018),grime*.7);
 // 耳朵與耳後缺少遮蔽，手動壓暗
 float ear=sm(.064,.074,abs(P.x-head.x))*sm(.09,.05,distance(P.yz,vec2(eyeL.y-.012,head.z)))*step(head.y,P.y); col*=mix(vec3(1.),vec3(.52,.40,.38),ear);
 // 撕開的臉頰：破洞、殘留的筋膜與外圍血肉
 if(tear.w>0.){ float d=length((P-tear.xyz)*vec3(.8,1.15,.8))/tear.w+(fbm(P*75.+seed)-.5)*.75, str=sm(.60,.66,vn(vec3(P.y*40.,(P.z+P.x)*330.,seed))); float ring=1.-sm(1.,1.65,d); vec3 mt=mix(vec3(.030,.002,.002),vec3(.13,.016,.012),sm(.3,.7,vn(vec3(P.y*70.,(P.z+P.x)*420.,2.)))); col=mix(col,mt,ring); rough=mix(rough,.30+.3*sm(1.05,.88,d),ring); height+=ring*.0008*str-(1.-sm(.9,1.6,d))*.0014; if(d<.88&&str<.5)alpha=0.; }
 if(T.x>.759&&T.y<.145){col=vec3(.030,.004,.004)*(.6+.8*fbm(P*150.));rough=1.;height=0.;}
 EXTRA`;
/** 活人的皮膚：照片本身的顏色，加上毛孔、髮根、鬍子與手套 */
const HUMAN = `
 vec3 ph=pow(texture(skinT,T).rgb,vec3(2.2)), loc=pow(textureLod(skinT,T,3.).rgb,vec3(2.2)); float pl=dot(ph,vec3(.33)), ll=dot(loc,vec3(.33)); col=ph*gain*(.92+.16*fbm(P*60.+seed)); height=clamp((pl-ll)/max(ll,.02),-.5,.5)*.0012+(vn(P*1100.)-.5)*.00016; rough=.52+.12*vn(P*500.);
 float ear=sm(.064,.074,abs(P.x))*sm(.05,.03,distance(P.yz,vec2(eyeL.y-.012,head.z))); col*=mix(vec3(1.),vec3(.72,.62,.60),ear);
 float de=min(distance(P,eyeL),distance(P,eyeR)); col*=mix(vec3(1.),vec3(.62,.54,.52),sm(.021,.013,de)*.7);
 vec3 hr=P-head; float hm=sm(-.006,.012,hr.y*.75-hr.z*.62-.028+(fbm(P*55.)-.5)*.03)*sm(-.005,.03,hr.y)*hairy, st=vn(P*vec3(900.,500.,900.)); col=mix(col,hairCol*(.25+.5*st),hm*.92); rough=mix(rough,.75,hm); height+=hm*st*.0005;
 vec3 m=P-mouth; float ax=abs(m.x), wob=(fbm(P*70.+seed)-.5)*.012, face=sm(eyeL.z-.100,eyeL.z-.070,P.z); float jaw=sm(.012+ax*.42,-.002+ax*.42,m.y+wob)*sm(-.088,-.072,m.y+wob)*face, lip=1.-sm(.80,1.12,length(m*vec3(1./.030,1./.0125,0.)+vec3(0.,.1,0.))); float mus=sm(.036,.028,ax+wob*.4)*sm(.026,.020,m.y+wob*.3)*sm(.002,.006,m.y)*face, neckEnd=sm(-.10,-.07,m.y); float bd=max(jaw*neckEnd,mus)*(1.-lip)*beard, bs=vn(P*vec3(1300.,420.,1300.)); float thick=sm(1.05,.25,beard); bd*=mix(1.,sm(.25,.6,bs),thick);
 col=mix(col,hairCol*(.22+.6*bs),bd*.93); height+=bd*bs*.0012; rough=mix(rough,.8,bd); col=mix(col,vec3(.050,.040,.028),sm(.52,.78,fbm(P*14.+seed*4.))*.22);
 float gd=min(distance(P,handL),distance(P,handR)), gl=1.-sm(.165,.17,gd); col=mix(col,vec3(.022,.021,.018)*(.7+.6*fbm(P*90.)),gl); rough=mix(rough,.75,gl); height+=gl*ridge(P*60.)*.0006;
 if(T.x>.759&&T.y<.145){col=vec3(.030,.004,.004);rough=1.;height=0.;}`;
const EYES = `
 if(part>1.5){ bool l=P.x>0.; vec3 ec=l?eyeL:eyeR; vec3 dir=normalize(vec3(l?-.05:.05,-.02,1.)), d=normalize(P-ec); float c=dot(d,dir), a=atan(d.y,d.x); col=mix(vec3(.50,.46,.42),vec3(.40,.17,.14),sm(.75,.95,ridge(vec3(a*3.,c*6.,seed)))*sm(.95,.6,c)*.5); col=mix(col,iris*(.5+.9*vn(vec3(a*22.,c*30.,1.)))*(1.-.7*sm(.915,.89,c)),sm(.885,.90,c)); col=mix(col,vec3(.006),sm(.972,.978,c)); col*=mix(.40,1.,sm(.55,-.1,d.y)); rough=.12; height=0.; }
 else { col=pow(texture(teethT,T).rgb,vec3(2.2))*.6; rough=.4; }`;
/** 隊員只畫看得到的頭頸與手，臉部佔去大半張貼圖：左邊是頭，右邊由下往上為手、領口、眼球、牙齒 */
const PLACE = (eye: number) => (n: string, u: number, v: number, y: number): [number, number] => n === 'eyes' ? [.6 + (u - .766) * 1.8, .72 + (v - .877) * 1.8] : n === 'teeth' ? [.6 + (u - .678) * 2, .90 + (v - .875) * 2] : u > .63 && v > .145 && v < .82 && y > eye - .14 ? [(u - .63) * 1.54, .01 + (v - .145) * 1.40] : v < .2 && u > .3 ? [.6 + (u - .3) * .54, .004 + v] : [.6 + u * .5, .22 + (v - .2) * .6];
const MISC = `
 if(part>2.5){ bool l=P.x>0.; vec3 ec=l?eyeL:eyeR; vec3 dir=normalize(vec3(l?-.05:.05,-.02,1.)), d=normalize(P-ec); float c=dot(d,dir); float a=atan(dot(d,vec3(0,1,0)),dot(d,vec3(1,0,0)));
   col=mix(vec3(.36,.31,.24),vec3(.30,.05,.035),sm(.55,.85,ridge(vec3(a*3.,c*6.,seed)))*sm(.97,.5,c)*.9+.12); col=mix(col,iris*(.35+.9*vn(vec3(a*22.,c*30.,1.)))*(1.-.75*sm(.915,.89,c)),sm(.885,.90,c)); col=mix(col,vec3(.006),sm(.977,.982,c)*.92); col=mix(col,vec3(.45,.46,.4),.04); col*=mix(.30,1.,sm(.55,-.1,d.y)); rough=.10; height=0.; }
 else if(part>1.5){ col=vec3(.20,.035,.035)*(.6+.8*fbm(P*120.)); rough=.9; col*=.4; }
 else if(part>.5){ vec3 tp=pow(texture(teethT,T).rgb,vec3(2.2)); float gum=sm(.06,.16,tp.r-tp.g); col=mix(tp*vec3(.62,.50,.27),tp*vec3(.42,.16,.15),gum); col*=.45+.7*fbm(P*160.); col=mix(col,vec3(.07,.006,.005),sm(.42,.6,fbm(P*110.+seed))*.85); rough=.35; }`;
const CLOTH = `
 float arm=max(dot(P-armL,normalize(handL-armL)),dot(P-armR,normalize(handR-armR)))/distance(armL,handL); bool shoe=part>.5; float rag=fbm(P*42.+seed)-.5, fine=fbm(P*160.+seed)-.5; vec2 t0=T;
 if(!shoe&&T.x>patchA.x&&T.y>patchA.y&&T.x<patchB.x&&T.y<patchB.y)t0+=vec2(patchA.z,patchB.z);
 vec3 ph=pow(shoe?texture(shoeT,t0).rgb:texture(clothT,t0).rgb,vec3(2.2)); float L=dot(ph,vec3(.3,.5,.2)); if(shoe){ ph*=mix(1.,.12,sm(.18,.4,L)); L=min(L,.3); } nm=shoe?vec3(0.,0.,1.):texture(clothN,t0).xyz*2.-1.; nm.xy*=1.35; nm=normalize(nm); height=(shoe?L*.0016:0.)+(fbm(P*24.+seed)-.5)*.0008;
 col=mix(vec3(L),ph,sat)*lum; rough=shoe?.5+.3*fbm(P*30.):roughC; float wv=vn(P*1000.);
 if(!shoe&&dye>.5){ float tw=.5+.5*sin((P.x+P.y+P.z)*2400.); col=(dye>1.5?camo(P,dyeA,dyeB):dyeA*(.8+.4*fbm(P*18.)))*(.75+.35*wv+.15*tw); height+=(tw-.5)*.0002; }
 if(!shoe){ height+=(wv-.5)*.0003; bool up=P.y>waist; float tears=up?tearS:tearP; float t=vn(P*vec3(6.5,5.,6.5)+seed*9.)*.68+vn(P*vec3(15.,9.,15.)+seed*3.)*.32+rag*.10+fine*.04, cut=1.-tears; float e1=(sleeve-arm)*distance(armL,handL)+rag*.09+fine*.03, e2=up?1.:(P.y-pantEnd)+rag*.10+fine*.03, e3=(cut-t)*.16, e=min(min(up?e1:1.,e2),e3);
  alpha=step(0.,e); float fr=1.-sm(.0,.010,e); col=mix(col,mix(col,vec3(dot(col,vec3(.33)))*1.7+.02,.6)*(.5+vn(P*vec3(1500.,300.,1500.))),fr*.8); height+=fr*.0012; }
 float grime=sm(.30,.66,fbm(P*6.+seed)+fine*.25), g2=sm(.5,.7,fbm(P*vec3(17.,7.,17.)+seed*5.)); col*=vec3(1.,.95,.86); col=mix(col,vec3(.058,.045,.030)*(.7+.6*wv)*(.6+.8*fbm(P*40.)),clamp(grime*.62+g2*.35+.4*(1.-sm(.03,.45,P.y)),0.,.88));
 vec3 mr=P-mouth; float bib=sm(.55,.02,-mr.y)*(1.-sm(.0,.19,abs(mr.x)+(fbm(P*vec3(20.,6.,20.)+seed)-.5)*.16))*sm(-.02,.05,P.z), bb=sm(.50,.60,fbm(P*vec3(13.,6.,13.)+seed*2.)+.40*blood*bib-.10+rag*.2); col=mix(col,mix(vec3(.050,.005,.004),vec3(.016,.003,.002),sm(.35,.65,fbm(P*24.))),bb*min(1.,blood*1.4)*.9); rough=mix(rough,.5,bb*.7);`;



const arms = (A: Anatomy) => { const arm = A.at('armL'), ad = A.at('handL').sub(arm), al = ad.length(); ad.normalize(); return (p: THREE.Vector3) => (Math.abs(p.x) - arm.x) * ad.x / al + (p.y - arm.y) * ad.y / al + (p.z - arm.z) * ad.z / al; };
/** 髮片與眉毛合成一張貼圖，只需一次繪製 */
function hairOf(L: Look) {
  if (!L.hairTex && !L.brow) return null; const h = L.hairTex ? worn(L.kind, 'hair') : [], w = worn(L.kind, 'brow'), c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true })!, K = .84;
  if (L.hairTex) { // 加強髮絲明暗並沿著髮絲挖出稀疏處，看得到頭皮
    const n = Math.round(1024 * K), y0 = 1024 - n; x.drawImage(photo(L.hairTex).image as CanvasImageSource, 0, y0, n, n); const im = x.getImageData(0, y0, n, n), d = im.data, l = new Float32Array(n * n), m = new Float32Array(n * n), R = 9;
    for (let i = 0; i < n * n; i++) l[i] = d[i * 4 + 3] > 40 ? d[i * 4] * .3 + d[i * 4 + 1] * .5 + d[i * 4 + 2] * .2 + 4 : 0;
    const blur = (src: Float32Array, dst: Float32Array, st: number, ot: number) => { for (let q = 0; q < n; q++) { let sum = 0, c = 0; for (let k = -R; k < n; k++) { const e = k + R, o = k - R - 1; if (e < n && src[q * ot + e * st]) { sum += src[q * ot + e * st]; c++; } if (o >= 0 && src[q * ot + o * st]) { sum -= src[q * ot + o * st]; c--; } if (k >= 0) dst[q * ot + k * st] = c ? sum / c : 0; } } }; const t = new Float32Array(n * n); blur(l, t, 1, n); blur(t, m, n, 1);
    for (let i = 0; i < n * n; i++) if (l[i]) { const u = i % n, v = (i / n) | 0, r = l[i] / (m[i] || 1), k = Math.min(1.9, Math.pow(r, 3.2)), thin = noise3(u / 90, v / 90, L.seed) * .75 + noise3(u / 26, v / 26, L.seed + 5) * .25; for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, 105 * k); d[i * 4 + 3] *= 1 - ss((thin - (1 - (L.bald ?? .3))) * 2.2 + (1.02 - r) * .9, .12, .3); }
    x.putImageData(im, 0, y0); }
  if (L.brow) x.drawImage(photo(L.brow).image as CanvasImageSource, 1024 * (K + .01), 0, 1024 * (.99 - K), 1024 * (.99 - K));
  if (L.human && h.length) { // 染色用的灰階髮絲：亮度拉到平均約一半，再乘上髮色
    const n = Math.round(1024 * K), y0 = 1024 - n; x.clearRect(0, 0, 1024, 1024); x.drawImage(photo(L.hairTex!).image as CanvasImageSource, 0, y0, n, n); const im = x.getImageData(0, y0, n, n), d = im.data; let s = 0, m = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { s += d[i]; m++; } const g = 150 / (s / m); for (let i = 0; i < d.length; i += 4) { const v = Math.min(255, 150 * Math.pow(d[i] * g / 150, 1.5)); d[i] = d[i + 1] = d[i + 2] = v; } x.putImageData(im, 0, y0); if (L.brow) x.drawImage(photo(L.brow).image as CanvasImageSource, 1024 * (K + .01), 0, 1024 * (.99 - K), 1024 * (.99 - K)); }
  if (L.human && L.brow) { const b0 = Math.round(1024 * (K + .01)), bn = 1024 - b0, im = x.getImageData(b0, 0, bn, bn), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 120 + d[i] * .4; d[i + 3] *= .80; } x.putImageData(im, b0, 0); }
  const eyeY = anatomy(L.kind).eye.y, under = L.human?.under, HA = under && anatomy(L.kind);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const geo = bodyGeometry(L.kind, [...h, ...w], (p, _n, part) => part.startsWith('hair') ? L.human ? ((L.human.puff > .01 ? .008 : .003) + Math.max(0, L.human.puff - .008) * ss(p.y, eyeY + .055, eyeY + .095)) * (.8 + .4 * noise3(p.x * 40, p.y * 40, p.z * 40)) : .002 + noise3(p.x * 46, p.y * 16, p.z * 46 + L.seed) * .013 + noise3(p.x * 120, p.y * 30, p.z * 120) * .004 : 0, under && ((p, part) => !part.startsWith('hair') || under(p, HA!)), (n, u, v) => n.startsWith('hair') ? [u * K, v * K] : [K + .01 + u * (.99 - K), K + .01 + v * (.99 - K)]);
  const mat = new THREE.MeshStandardMaterial({ map, color: L.hairColor, roughness: L.human ? .82 : .64, bumpMap: map, bumpScale: L.human ? .7 : 1.4, alphaTest: L.human ? .22 : .32, side: THREE.DoubleSide }); mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '{ vec2 q=vMapUv*vec2(textureSize(map,0)); float lod=.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))); diffuseColor.a*=1.+max(0.,lod)*.3; }\n#include <alphatest_fragment>'); };
  return { geo, mat };
}
/** 衣物貼圖；geo 的 part 為 1 的是鞋子 */
function dress(r: THREE.WebGLRenderer, L: Look, A: Anatomy, mouth: THREE.Vector3, waist: number, geo: THREE.BufferGeometry, name: string, size: number): Mesh {
  const w = L.wear!, pt = w.patch ?? [9, 9, 9, 9, 0, 0];
  const cu: Record<string, THREE.IUniform> = { seed: { value: L.seed }, blood: { value: L.blood }, mouth: { value: mouth }, waist: { value: waist }, armL: { value: A.at('armL') }, armR: { value: A.at('armR') }, handL: { value: A.at('handL') }, handR: { value: A.at('handR') }, clothT: { value: photo(w.tex) }, clothN: { value: photo(w.nrm) }, shoeT: { value: photo(w.shoe ?? 'shoe4') }, sat: { value: w.sat }, lum: { value: w.lum }, dye: { value: w.dye ?? 0 }, dyeA: { value: C(w.color ?? 0) }, dyeB: { value: C(w.color2 ?? 0) },
    tearS: { value: w.tear }, tearP: { value: w.tearPants ?? w.tear }, sleeve: { value: w.sleeve ?? 9 }, pantEnd: { value: w.end ?? -1 }, roughC: { value: w.rough ?? .88 }, patchA: { value: V(pt[0], pt[1], pt[4]) }, patchB: { value: V(pt[2], pt[3], pt[5]) } };
  return { geo, mat: bakedMaterial(maps(`${L.human ? 'soldier' : name}-cloth`, r, geo, L.model ? CLOTH + aged(A, { ...L.model.age, mud: .95 }, '0.') : CLOTH, cu, size, true, !!L.human), { alphaTest: .5, side: THREE.DoubleSide, color: tint(L.human?.cloth) }) };
}
/** 硬殼護具：板子各佔圖集一格，格內座標用來畫邊緣磨損、鉚釘與織帶 */
const PLATE = `vec2 cg=vec2(6.,4.), lc=(fract(T*cg)-.06)/.88, id=floor(T*cg); float k=id.x+id.y*6., inner=step(min(min(lc.x,1.-lc.x),min(lc.y,1.-lc.y)),-.008), e=min(min(lc.x,1.-lc.x),min(lc.y,1.-lc.y)); bool strap=k==5.||k==6.||k==11.||k==12.||k==14.||k==16.||k==18.||k==20.||k==22.;
 float n1=fbm(P*9.+seed+k),n2=fbm(P*34.+k),n3=fbm(P*120.); 
 if(strap){ float wv=sin((lc.x*260.+lc.y*8.))*.5+.5; col=vec3(.040,.038,.032)*(.55+.6*n2)*(.75+.35*wv); rough=.92; height=wv*.0004-sm(.10,.06,abs(e-.14))*.0008; nm=vec3(0.,0.,1.); }
 else {
  col=mix(vec3(.030,.036,.043),vec3(.050,.054,.056),n1)*(.7+.6*n2); rough=.50+.25*n1; height=(n3-.5)*.0004+(n1-.5)*.0012; nm=vec3(0.,0.,1.);
  float rib=sm(.030,.018,abs(lc.y-.5+.5*0.)-.0)*step(.5,mod(k,2.)); height-=rib*.0020; col*=1.-rib*.4;
  float lip=sm(.075,.055,e)*sm(.045,.060,e); height-=lip*.0016; col*=1.-lip*.45;
  vec2 rv=abs(lc-.5)-vec2(.40,.36); float rd=length(rv*vec2(1.6,1.)); float bolt=sm(.030,.024,rd); height+=bolt*.0026; col=mix(col,vec3(.13,.125,.115)*(.5+n2),bolt); col*=1.-sm(.046,.034,rd)*sm(.026,.034,rd)*.7;
  float wear=sm(.52,.64,n2*.55+n1*.35+sm(.05,.0,e)*.34); col=mix(col,vec3(.24,.235,.22)*(.55+.6*n3),wear*.8); rough=mix(rough,.36,wear);
  float scr=sm(.86,.93,ridge(vec3(P.x*17.+P.y*31.,P.y*11.,P.z*23.)))*sm(.44,.6,fbm(P*8.+2.+k)); col=mix(col,vec3(.27,.26,.245),scr*.75); height-=scr*.0010; rough=mix(rough,.4,scr);
  float rust=sm(.52,.70,fbm(P*15.+7.+k))*(.45+.55*sm(.12,.0,e)); col=mix(col,mix(vec3(.085,.030,.012),vec3(.16,.070,.028),n2),rust*.62); rough=mix(rough,.9,rust*.7);
  if(k==0.){ vec2 q=lc-vec2(.36,.70); float band=step(abs(q.y),.045)*step(abs(q.x),.26); float ch=step(.30,fract(q.x*13.))*band*step(.42,n2+.12*n1); col=mix(col,vec3(.36,.35,.31),ch*.75); }
 }
 float bl=sm(.55,.65,fbm(P*vec3(12.,5.,12.)+seed*2.+k)+.05*blood); col=mix(col,mix(vec3(.060,.006,.005),vec3(.016,.003,.002),n2),bl*.88); rough=mix(rough,.36,bl*sm(.5,.6,n2)); col=mix(col,vec3(.060,.048,.032),sm(.42,.74,fbm(P*7.+seed))*.5); col*=.58*(1.-inner*.7); rough=min(1.,rough+.10);`;
export function buildLook(r: THREE.WebGLRenderer, L: Look, size = 2048, name = ''): Built {
  if (L.model) {
    const B = buildModel(r, L, L.model, size, name);
    if (L.wear) B.cloth = dress(r, L, B.A, B.mouth, B.A.at('spine1').y + .05, garment(name, 'cloth', .8), name, size);
    if (L.model.plates) { const geo = geometry(name, 'plates'); B.armor = { geo, mat: bakedMaterial(maps(`${name}-armor`, r, geo, PLATE + aged(B.A, { fade: .2, mold: .15, mud: 1.1, grime: .8, gore: .7 }, '0.'), { seed: { value: L.seed }, blood: { value: L.blood }, mouth: { value: B.mouth } }, size * 2), { metalness: .35 }) }; }
    if (L.attach) B.attach = L.attach(B.A, surface((L.model.head ? B.cloth! : B.skin).geo)); return B;
  }
  const A = anatomy(L.kind), armT = arms(A), waist = A.at('spine1').y + .05, hide = hidden(L.kind), W = L.wounds.map(([b, o, s]) => new THREE.Vector4(...A.at(b).add(V(...o)).toArray(), s)); while (W.length < 8) W.push(new THREE.Vector4(0, -9, 0, 0));
  const eyeL = A.eye, jaw = A.at('jaw'), jt = A.end('jaw'), mouth = V(0, THREE.MathUtils.lerp(jaw.y, jt.y, .42) - .004, A.eye.z + .005);
  const G = L.gaunt ?? 0, spineZ = A.at('chest').z + .01, ribs = V(A.at('spine2').y + .02, A.at('armL').y - .02, A.at('armL').x * .80), tear = new THREE.Vector4((L.cheek?.[0] ?? 0) * .034, mouth.y + .004, eyeL.z - .010, L.cheek?.[1] ?? 0);
  /** 臉與軀幹的消瘦造形，以左半邊座標描述 */
  const gauntAt = (p: THREE.Vector3) => { const q = V(Math.abs(p.x), p.y, p.z), g = (x: number, y: number, z: number, r: number) => Math.exp(-((q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2) / (r * r)), e = eyeL, my = mouth.y;
    let d = -.0095 * g(.047, my + .014, e.z - .028, .023) + .0032 * g(.053, e.y - .030, e.z - .020, .015) - .0060 * g(.064, e.y + .028, e.z - .045, .024) + .0030 * g(e.x, e.y + .021, e.z + .006, .012) - .0042 * g(e.x + .004, e.y - .019, e.z - .001, .010) - .004 * g(.012, e.y - .004, e.z + .006, .009);
    if (p.y < A.at('neck').y + .03 && Math.abs(p.x) < A.at('armL').x * 1.02) { const f = ss(p.z, spineZ - .04, spineZ + .06); d -= .030 * f * Math.exp(-(((p.y - A.at('spine2').y + .02) / .085) ** 2)) * (1 - ss(q.x, .08, .14)); d -= .010 * g(.075, A.at('clavL').y + .035, A.at('clavL').z + .01, .035); d += .004 * f * g(.09, A.at('clavL').y, A.at('clavL').z + .05, .05); }
    if (p.y > A.at('neck').y - .02 && p.y < my - .02) d -= .006 * (1 - ss(p.y, my - .05, my - .02)); const t = armT(p); if (t > .1 && t < .92) d -= .007 * ss(t, .1, .2) * (1 - ss(t, .82, .92)) * (1 - .6 * Math.exp(-(((t - .5) / .07) ** 2))); return d * G; };
  const skinSculpt: Sculpt = (p, n, part, i) => {
    if (part !== 'body') return; let d = G ? gauntAt(p) : 0;
    if (L.wear && hide[i]) d -= .009; if (L.human && p.y < eyeL.y - .125 && p.z < A.at('head').z + .02) d -= .012; // 領口下的背部收進衣服裡 for (const w of W) if (w.w > 0) { const q = p.distanceTo(V(w.x, w.y, w.z)) / w.w; d -= (1 - ss(q, .4, 1)) * Math.min(.015, w.w * .26); }
    return d + (L.sculpt?.(p, n, part, i) || 0);
  };
  const hum: Record<string, THREE.IUniform> = L.human ? { beard: { value: L.human.beard }, gain: { value: V(...L.human.gain) } } : {};
  const u: Record<string, THREE.IUniform> = { ...hum, skinT: { value: photo(L.skin) }, teethT: { value: photo('teeth') }, seed: { value: L.seed }, pale: { value: C(L.pale) }, sallow: { value: C(L.sallow) }, livor: { value: C(L.livor) }, vein: { value: C(L.vein) }, veins: { value: L.veins }, hairy: { value: L.hair }, hairCol: { value: C(L.hairColor) }, blood: { value: L.blood }, iris: { value: C(L.iris) }, gaunt: { value: G }, spine: { value: V(0, 0, spineZ) }, ribs: { value: ribs }, tear: { value: tear },
    wounds: { value: W }, mouth: { value: mouth }, head: { value: A.at('head') }, eyeL: { value: eyeL }, eyeR: { value: V(-eyeL.x, eyeL.y, eyeL.z) }, handL: { value: A.end('handL') }, handR: { value: A.end('handR') } };
  const skin = bodyGeometry(L.kind, L.human ? ['body', 'teeth', 'eyes'] : ['body', worn(L.kind, 'teeth')[0] ?? 'teeth', 'tongue', 'eyes'], skinSculpt, L.human ? (p, n) => n !== 'body' || p.y > eyeL.y - (p.z > A.at('head').z + .02 ? .30 : .17) && Math.abs(p.x) < .2 || Math.min(p.distanceTo(A.end('handL')), p.distanceTo(A.end('handR'))) < .22 : undefined, L.human ? PLACE(eyeL.y) : (n, x, y) => n.startsWith('teeth') ? [.004 + x * .085, .2 + y * .085] : [x, y]), baked = maps(`${name}-skin`, r, skin, `if(part<.5){${L.human ? HUMAN : SKIN.replace('WN', '8').replace('EXTRA', L.extra ?? '')}}else{${L.human ? EYES : MISC}}`, u, L.human ? size : size * 2);
  const out = { A, armor: null as null | { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }, attach: [] as [string, THREE.Object3D][], hair: hairOf(L), skin: { geo: skin, mat: bakedMaterial(baked, { ...(L.cheek ? { alphaTest: .5, side: THREE.DoubleSide } : {}), skin: true }) }, cloth: null as null | { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }, mouth };
  if (L.wear) {
    const w = L.wear, shoes = w.shoe ? worn(L.kind, 'shoes') : [], K = .8;
    const geo = bodyGeometry(L.kind, [...worn(L.kind, 'cloth'), ...shoes], (p, n, part, i) => L.sculpt?.(p, n, part, i) || 0, undefined, (n, x, y) => n.startsWith('shoes') ? [K + .004 + x * (.992 - K), .004 + y * (.992 - K)] : [x * K, y * K]);
    const t = geo.attributes.part, all = worn(L.kind, 'cloth').length; for (let i = 0; i < t.count; i++) t.setX(i, t.getX(i) >= all ? 1 : 0); out.cloth = dress(r, L, A, mouth, waist, geo, name, size);
  }
  if (L.armor) { // 外推的模壓護甲：邊緣收回貼身，形成厚度
    const keep = L.armor, h = (p: THREE.Vector3) => keep(p, armT(p), A), geo = bodyGeometry(L.kind, ['cloth'], (p, n, part, i) => { const q = h(p); return .004 + .020 * ss(q, .001, .013) + .006 * ss(q, .02, .08) + (L.sculpt?.(p, n, part, i) || 0); }, p => h(p) > 0), uv = geo.attributes.uv;
    const lo = [9, 9], hi = [-9, -9]; for (let i = 0; i < uv.count; i++) { lo[0] = Math.min(lo[0], uv.getX(i)); hi[0] = Math.max(hi[0], uv.getX(i)); lo[1] = Math.min(lo[1], uv.getY(i)); hi[1] = Math.max(hi[1], uv.getY(i)); }
    for (let i = 0; i < uv.count; i++) uv.setXY(i, .004 + (uv.getX(i) - lo[0]) / (hi[0] - lo[0]) * .992, .004 + (uv.getY(i) - lo[1]) / (hi[1] - lo[1]) * .992);
    out.armor = { geo, mat: bakedMaterial(maps(`${L.human ? 'soldier' : name}-armor`, r, geo, ARMOR, { seed: { value: L.seed }, blood: { value: L.blood }, waist: { value: waist }, vestX: { value: A.at('armL').x * .95 }, plateC: { value: L.plate === undefined ? new THREE.Color(.030, .033, .038) : C(L.plate) } }, size, false, !!L.human), { metalness: .05, side: THREE.DoubleSide, color: tint(L.human?.vest) }) };
  }
  if (L.attach) out.attach = L.attach(A, surface(skin));
  return out;
}
const ARMOR = `
 float sc=fbm(P*vec3(30.,9.,30.)+seed), ay=abs(P.x); bool torso=P.y>waist; col=plateC*(.75+.5*fbm(P*50.)); rough=.55+.25*sc; height=(vn(P*700.)-.5)*.0002;
 if(torso&&ay<vestX){ // 防彈背心：織帶與縫線
   float r=fract(P.y/.036), web=sm(.08,.14,r)*sm(.78,.72,r); float st=sm(.44,.47,abs(fract(P.x/.038)-.5)); col*=.8+.5*web; height+=web*.0022-web*st*.0016; rough=.9; col*=.8+.4*vn(P*vec3(900.,1500.,900.)); }
 else { float rib=sm(.06,.03,abs(fract(P.y*11.)-.5)); height-=rib*.0032; col*=1.-.6*rib; rough-=.12; }
 float scr=sm(.82,.88,ridge(vec3(P.x*13.+P.y*40.,P.y*9.,P.z*21.)))*sm(.5,.62,fbm(P*7.+2.)); col=mix(col,vec3(.17,.165,.155),scr*.55); height-=scr*.0005;
 float bl=sm(.57,.66,fbm(P*vec3(14.,6.,14.)+seed*2.)+.06*blood)*step(.01,blood); col=mix(col,mix(vec3(.050,.005,.004),vec3(.014,.003,.002),fbm(P*30.)),bl*.85); rough=mix(rough,.4,bl); col=mix(col,vec3(.055,.044,.030),sm(.40,.72,fbm(P*8.+seed))*.6);`;
/** 沿射線找皮膚表面：取最遠的交點 */
function surface(g: THREE.BufferGeometry): Surf {
  const P = g.attributes.position, I = g.index!, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), h = V(0, 0, 0), body = g.attributes.part;
  return (from, dir) => { const ray = new THREE.Ray(from, dir.clone().normalize()); let best = 0, out: { p: THREE.Vector3; n: THREE.Vector3 } | null = null; for (let i = 0; i < I.count; i += 3) { if (body.getX(I.getX(i)) > .5) continue; a.fromBufferAttribute(P, I.getX(i)); if (a.distanceToSquared(from) > .5) continue; b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); if (!ray.intersectTriangle(a, b, c, false, h)) continue; const t = h.distanceTo(from); if (t > best && t < .45) { best = t; out = { p: h.clone(), n: b.clone().sub(a).cross(c.clone().sub(a)).normalize() }; } } return out; };
}
export interface Mesh { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }
export interface Built { A: Anatomy; armor: Mesh | null; cloth: Mesh | null; hair: Mesh | null; skin: Mesh; attach: [string, THREE.Object3D][]; mouth: THREE.Vector3; /** 會鼓起的部位，見 imported.ts 的 bulging */ bulge?: Model['bulge'] }
