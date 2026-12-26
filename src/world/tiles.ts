import * as THREE from 'three';
/** 週期雜訊：所有貼圖都能無縫重複 */
const LIB = `
float h2(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);} vec2 h22(vec2 p){return vec2(h2(p),h2(p+17.7));}
float pn(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define C(o) h2(mod(i+o,n)+n*.37)
 return mix(mix(C(vec2(0,0)),C(vec2(1,0)),f.x),mix(C(vec2(0,1)),C(vec2(1,1)),f.x),f.y);}
float fb(vec2 u,float n){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*pn(u*n+float(i)*3.7*0.,n);n*=2.;a*=.5;}return s/.97;}
vec3 vor(vec2 u,float n){vec2 p=u*n,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n),o=g+h22(c+n)*.9+.05-f;float d=dot(o,o);if(d<a){b=a;a=d;id=h2(c+3.1);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float sm(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);} float bx(vec2 p,vec2 h){vec2 d=abs(p)-h;return max(d.x,d.y);}
float crack(vec2 u,float n,float w){vec2 q=u+(vec2(fb(u,8.),fb(u+.37,8.))-.5)*.12;vec3 v=vor(q,n);return 1.-sm(0.,w,v.y-v.x);}
`;
export interface Tile { map: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; size: number }
/** body 需寫入 col（線性）、rough、metal、hgt（m）、alpha；u 為 0–1，T 為邊長（m） */
export function bake(r: THREE.WebGLRenderer, body: string, T: number, px: number, T2 = T): Tile {
  const opt = { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: false } as const, a = new THREE.WebGLRenderTarget(px, px, { ...opt, count: 2 });
  a.textures.forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
  const b = new THREE.WebGLRenderTarget(px, px, { count: 3, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const vs = 'out vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera(), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q);
  const m1 = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: `precision highp float; in vec2 u; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; const float T=${T.toFixed(4)}; ${LIB} void main(){ vec3 col=vec3(.5); float rough=.9,metal=0.,hgt=0.,alpha=1.; ${body} o0=vec4(col,alpha); o1=vec4(rough,metal,hgt,1.); }` });
  const m2 = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, uniforms: { a: { value: a.textures[0] }, b: { value: a.textures[1] } }, fragmentShader: `precision highp float; in vec2 u; uniform sampler2D a,b; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
    float H(vec2 d){return texture(b,u+d).z;} void main(){ float e=1./${px}.; vec2 s=vec2(${T.toFixed(4)},${T2.toFixed(4)})*2.*e; vec4 c=texture(a,u),k=texture(b,u); vec3 n=normalize(vec3((H(vec2(-e,0))-H(vec2(e,0)))/s.x,(H(vec2(0,-e))-H(vec2(0,e)))/s.y,1.));
    float av=0.; for(int i=0;i<8;i++){float t=float(i)*.785;vec2 d=vec2(cos(t),sin(t))*e*6.;av+=max(0.,H(d)-k.z);} float ao=1.-clamp(av/8./s.x*.55,0.,.75);
    o0=vec4(pow(max(c.rgb,0.),vec3(1./2.2)),c.a); o1=vec4(n*.5+.5,1.); o2=vec4(ao,k.x,k.y,1.); }` });
  const old = r.getRenderTarget(); for (const [m, t] of [[m1, a], [m2, b]] as const) { q.material = m; r.setRenderTarget(t); r.render(sc, cam); } r.setRenderTarget(old); a.dispose(); m1.dispose(); m2.dispose();
  return { map: b.textures[0], normal: b.textures[1], orm: b.textures[2], size: T };
}
export const NOISE2 = { value: null as THREE.Texture | null };
/** 帶風化效果的標準材質：以世界座標疊上污漬、雨痕與青苔，避免重複感 */
export function surface(t: Tile, o: THREE.MeshStandardMaterialParameters & { wear?: number; moss?: number; streak?: number; glsl?: string; repeat?: number } = {}) {
  const { wear = 1, moss = .5, streak = 0, glsl = '', repeat = 1, ...rest } = o, m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1, ...rest });
  m.onBeforeCompile = s => {
    s.uniforms.nz = NOISE2; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ mat4 M=modelMatrix;\n#ifdef USE_INSTANCING\nM=modelMatrix*instanceMatrix;\n#endif\nvW=(M*vec4(position,1.)).xyz; vG=mat3(M)*normal; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vG; uniform sampler2D nz; float wet=0.; float sm(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}')
      .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv*${repeat.toFixed(3)}); tx.rgb=pow(tx.rgb,vec3(2.2)); diffuseColor*=tx; vec3 wn=normalize(vG); vec2 pl=abs(wn.y)>.6?vW.xz:vec2(vW.x+vW.z,vW.y);
        float n1=texture2D(nz,pl*.021).r,n2=texture2D(nz,pl*.13+.3).g,n3=texture2D(nz,pl*.6).b; float dirt=sm(.42,.75,n1*.6+n2*.4); diffuseColor.rgb*=1.-dirt*.5*${wear.toFixed(2)}; diffuseColor.rgb*=.86+.28*n3;
        float str=sm(.5,.8,texture2D(nz,vec2((vW.x+vW.z)*.23,vW.y*.012)).g*.7+texture2D(nz,vec2((vW.x+vW.z)*1.1,vW.y*.03)).b*.3)*${streak.toFixed(2)}*step(abs(wn.y),.5); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.30,.28,.25),str);
        float gm=${moss.toFixed(2)}*sm(1.6,0.,vW.y-n2*1.4)*step(abs(wn.y),.6)*sm(.35,.6,n3*.5+n2*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.052,.022)*(.6+n3),gm*.85); ${glsl}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness*texture2D(roughnessMap,vRoughnessMapUv*${repeat.toFixed(3)}).g; roughnessFactor=mix(roughnessFactor,.06,wet);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,wet));`);
    if (repeat !== 1) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '');
  }; m.customProgramCacheKey = () => `${wear}|${moss}|${streak}|${repeat}|${glsl}`; return m;
}
export function makeTiles(r: THREE.WebGLRenderer, q = 1024) {
  const n = bake(r, `col=vec3(fb(u,4.),fb(u+.3,8.),fb(u+.7,16.)); col=pow(col,vec3(2.2));`, 1, 512); NOISE2.value = n.map;
  const brick = `float R=24.,C=8.; vec2 g=vec2(u.x*C,u.y*R); g.x+=mod(floor(g.y),2.)*.5; vec2 c=mod(floor(g),vec2(C,R)),f=fract(g)-.5; vec2 sz=vec2(T/C,T/R); float jit=(fb(u,32.)-.5)*.006; float d=bx(f*sz,sz*.5-.0055)+jit; float m=sm(-.003,.002,d),k=h2(c+1.);`;
  return {
    brick: bake(r, `${brick} vec3 a=mix(vec3(.20,.068,.042),vec3(.30,.115,.070),k); a=mix(a,vec3(.10,.045,.036),step(.86,h2(c+9.))); a*=.72+.55*fb(u+.2,64.); float sal=sm(.55,.75,fb(u+.5,4.)); a=mix(a,vec3(.34,.29,.25),sal*.35); col=mix(a,vec3(.21,.19,.165)*(.7+.5*fb(u,64.)),m); rough=.92; hgt=-m*.007+fb(u,64.)*.0035+k*.0022; float ch=step(.90,h2(c+5.))*sm(.45,.6,fb(u,16.)); hgt-=ch*.01*(1.-m); col=mix(col,col*.6,ch);`, 2, q),
    plaster: bake(r, `float w=fb(u,8.),v=fb(u+.4,3.); col=vec3(.55,.54,.50)*(.80+.3*fb(u,32.)); hgt=fb(u,64.)*.0018+fb(u,8.)*.004; float cr=crack(u,3.,.018)*sm(.4,.6,fb(u+.1,4.)); hgt-=cr*.004; col*=1.-cr*.6; float hole=sm(.565,.58,v*.75+w*.25+.10*(fb(u,32.)-.5)); { ${brick} vec3 a=mix(vec3(.20,.075,.05),vec3(.28,.12,.08),k)*(.7+.5*fb(u,64.)); a=mix(a,vec3(.22,.2,.17),m); col=mix(col,a,hole); hgt=mix(hgt+.014,-m*.007+.002,hole);} float ed=sm(.545,.565,v*.75+w*.25+.10*(fb(u,32.)-.5))*(1.-hole); col=mix(col,vec3(.40,.37,.32),ed*.8); rough=.93;`, 3, q),
    concrete: bake(r, `float w=fb(u,6.); col=mix(vec3(.24,.235,.22),vec3(.36,.35,.33),w)*(.82+.36*fb(u,64.)); vec3 v=vor(u,40.); float pit=(1.-sm(.10,.16,v.x))*step(.72,v.z); hgt=fb(u,64.)*.0014+w*.003-pit*.004; col*=1.-pit*.45; float cr=crack(u,3.,.012)*sm(.45,.6,fb(u+.3,4.)); hgt-=cr*.006; col*=1.-cr*.65; float sp=sm(.62,.66,fb(u+.6,5.)); hgt-=sp*.008; col=mix(col,vec3(.30,.27,.235)*(.6+.7*fb(u,48.)),sp*.8); float rb=sp*(1.-sm(.004,.007,abs(fract(u.x*8.)-.5)*T/8.)); col=mix(col,vec3(.16,.06,.025),rb); hgt+=rb*.006; rough=.9;`, 3, q),
    asphalt: bake(r, `vec3 v=vor(u,170.); float w=fb(u,5.); col=mix(vec3(.030,.031,.033),vec3(.075,.074,.072),v.z)*(.75+.5*w); hgt=(.5-v.x)*.004; vec3 b=vor(u+(vec2(fb(u,12.),fb(u+.5,12.))-.5)*.05,7.); float al=(1.-sm(.0,.035,b.y-b.x))*sm(.46,.58,fb(u+.2,3.)); float cr=max(crack(u,3.,.016),al); hgt-=cr*.012; col=mix(col,vec3(.018,.017,.014),cr*.85); float pt=sm(.60,.62,fb(u+.8,3.)); col=mix(col,vec3(.030,.030,.031)*(.8+.5*v.z),pt*.8); rough=.9-.1*v.z;`, 4, q),
    paving: bake(r, `vec2 g=u*vec2(5.,5.),c=floor(g),f=fract(g)-.5; float d=bx(f,vec2(.488))*T/5.+(fb(u,32.)-.5)*.006,m=sm(-.004,.004,d),k=h2(mod(c,5.)+2.); col=mix(vec3(.21,.205,.19),vec3(.32,.31,.285),k)*(.75+.45*fb(u,48.)); hgt=-m*.012+k*.005+fb(u,64.)*.002; float cr=crack(u,4.,.014)*step(.55,h2(mod(c,5.)+7.)); hgt-=cr*.006; col*=1.-cr*.6; float gr=m*sm(.35,.55,fb(u+.3,8.)); col=mix(col,mix(vec3(.05,.045,.032),vec3(.055,.075,.022),fb(u,40.)),m*.85); hgt+=gr*.008; rough=.92;`, 3, q),
    soil: bake(r, `float w=fb(u,6.); vec3 v=vor(u,30.); col=mix(vec3(.095,.072,.046),vec3(.17,.135,.09),w)*(.6+.8*fb(u,64.)); float st=(1.-sm(.12,.3,v.x))*step(.78,v.z); col=mix(col,vec3(.27,.26,.24)*(.6+v.z*.5),st); hgt=w*.03+st*.014+fb(u,48.)*.012; float g=sm(.5,.62,fb(u+.4,5.)+.25*(fb(u,64.)-.5)); vec2 q=u*vec2(150.,90.); float bl=pn(q+vec2(fb(u,20.)*9.,0.),150.); col=mix(col,mix(vec3(.05,.058,.018),vec3(.15,.145,.055),bl),g*.9); hgt+=g*bl*.02; rough=.97;`, 3, q),
    metal: bake(r, `float w=fb(u,6.),v=fb(u+.35,24.); float ru=sm(.50,.60,w*.6+v*.4); col=vec3(.42)*(.85+.25*fb(u,64.)); vec3 rs=mix(vec3(.10,.034,.012),vec3(.26,.10,.035),fb(u,48.)); float ch=sm(.44,.5,w*.6+v*.4)*(1.-ru); col=mix(col,vec3(.28,.25,.22),ch); col=mix(col,rs,ru); rough=mix(.55,.95,ru); metal=mix(.25,.1,ru); hgt=-ru*.0012+ru*fb(u,64.)*.0024-ch*.0006; vec3 s=vor(u*vec2(1.),9.); float sc=1.-sm(.0,.006,abs(s.x-.42)); col=mix(col,rs*1.2,sc*.4*step(.6,s.z));`, 2, q),
    wood: bake(r, `float P=8.; float g=u.x*P,c=floor(g),f=fract(g); float k=h2(vec2(c,3.)); vec2 q=vec2(f*.5+k*7.,u.y); float gr=pn(vec2(u.x*220.,u.y*6.+k*0.),220.)*.6+pn(vec2(u.x*440.,u.y*12.),440.)*.4; float wv=sin((f-.5)*(9.+k*8.)+sin(u.y*6.2832+k*6.)*1.6+k*6.); col=mix(vec3(.085,.058,.036),vec3(.21,.165,.115),gr*.65+.35*k); col=mix(col,vec3(.21,.205,.19)*(.6+.5*gr),.45*sm(.3,.7,fb(u,4.))); col*=.85+.15*wv; float e=1.-sm(.0,.03,min(f,1.-f)); hgt=gr*.0014-e*.008+k*.003; col*=1.-e*.75; rough=.88;`, 1.4, q),
    windows: bake(r, WINDOWS, 6, q * 2),
    corrug: bake(r, `float s=sin(u.x*6.2832*12.); float p=sm(-.5,.5,s); hgt=p*.035; float w=fb(u,5.),v=fb(u+.35,24.),ru=sm(.52,.62,w*.6+v*.4+.05*(1.-p)); col=vec3(.42)*(.8+.3*fb(u,48.)); col=mix(col,mix(vec3(.10,.034,.012),vec3(.24,.09,.03),v),ru); rough=mix(.6,.95,ru); metal=.15;`, 3, q / 2),
  };
}
/** 4×4 圖集：完整、破裂、釘木板、窗簾、空洞、鐵捲門、店面等，每格對應約 1.5 m */
const WINDOWS = `
 vec2 G=u*4.,ci=floor(G),f=fract(G); float id=ci.x+ci.y*4.; vec2 p=f-.5; float sd=h2(ci+.5); vec2 uu=u; float nn=fb(u,24.),n2=fb(u+.3,96.);
 bool shop=ci.y>2.5; float fw=shop?.022:.045; float fr=max(sm(.5-fw-.004,.5-fw,max(abs(p.x),abs(p.y))),0.);
 if(!shop){ fr=max(fr,1.-sm(fw*.42,fw*.42+.004,abs(p.x))); if(mod(id,2.)<.5) fr=max(fr,(1.-sm(fw*.42,fw*.42+.004,abs(p.y-.17)))); }
 else fr=max(fr,max(1.-sm(.010,.013,abs(abs(p.x)-.17)),1.-sm(.010,.013,abs(p.y-.28))));
 float room=.012+.020*sm(.5,-.5,p.y)*fb(u+.1,5.); vec3 inn=vec3(room*1.05,room,room*.92); float dst=sm(.35,.75,nn*.6+.5*sm(.1,-.5,p.y)*.7+n2*.2); vec3 gl=mix(vec3(.016,.02,.021),vec3(.13,.125,.105),dst*.75); float gr=mix(.07,.6,dst);
 float brk=0.; { vec2 c=vec2(h2(ci+2.)-.5,h2(ci+4.)-.5)*.5; vec2 q=p-c; float a=atan(q.y,q.x),rr=length(q); float jag=.16+.20*h2(vec2(floor(a*2.6+sd*9.),id))+.10*abs(fract(a*2.6+sd*9.)-.5); float k=mod(id,5.); if(k==1.||k==3.||k==4.) brk=1.-sm(jag-.004,jag,rr*(k==4.?.55:1.)); float cr=(1.-sm(.0,.006,abs(fract(a*2.6+sd*9.)-.5)*rr*.5))*step(jag,rr)*sm(.6,.2,rr); if(k==1.||k==3.||k==4.){gl=mix(gl,vec3(.22),cr*.6);} }
 col=mix(gl,inn,brk); rough=mix(gr,.98,brk); hgt=mix(0.,-.03,brk);
 float cu=mod(id,7.); if(!shop&&(cu==2.||cu==5.)){ float fold=sin(p.x*70.+sin(p.y*9.)*1.5+sd*5.); float open=sm(.02,.05,abs(p.x+.02*sin(p.y*7.))-(cu==2.?.13:.02)); vec3 cc=mix(vec3(.12,.10,.08),vec3(.10,.035,.03),sd)*(.6+.35*fold); col=mix(col,mix(cc,col,.35),open*(1.-brk*.0)); }
 if(!shop&&(id==3.||id==8.||id==6.)){ for(int i=0;i<4;i++){ float y=-.37+float(i)*.25+(h2(vec2(id,i))-.5)*.05, an=(h2(vec2(i,id+3.))-.5)*.22; vec2 q=vec2(p.x,p.y-y-p.x*an); if(h2(vec2(id+9.,i))<.16)continue; float w=1.-sm(.088,.092,abs(q.y)); if(w>0.&&abs(p.x)<.49){ float gn=pn(vec2(q.x*8.+float(i)*5.,q.y*160.),256.); col=mix(vec3(.085,.06,.038),vec3(.20,.155,.105),gn*.7+.3*h2(vec2(i,id)))*(1.-.5*sm(.07,.09,abs(q.y))); float nl=1.-sm(.006,.009,length(vec2(abs(q.x)-.45,q.y-.03))); col=mix(col,vec3(.05,.025,.015),nl); rough=.9; hgt=.05+gn*.002; fr=0.; } } }
 if(shop&&ci.x<.5){ float s=fract(p.y*13.); col=vec3(.19,.195,.19)*(.55+.5*s)*(.7+.5*nn); float ru=sm(.5,.62,nn*.7+n2*.3+.18*sm(-.2,-.5,p.y)); col=mix(col,vec3(.17,.065,.025)*(.6+n2),ru); rough=.7; metal=.2; hgt=.04+s*.02; fr=0.; float gs=vor(u+(n2-.5)*.01,13.).x; float gm=sm(.02,.0,abs(gs-.35)-.02)*step(.45,fb(u+.6,8.))*sm(.4,.2,abs(p.y)); col=mix(col,mix(vec3(.32,.05,.04),vec3(.05,.16,.28),sd),gm*.75); }
 if(shop&&ci.x>2.5){ float pl=floor((p.x+.5)*4.); float gn=pn(vec2((p.x+.5)*300.,p.y*6.+pl*3.),256.); col=mix(vec3(.13,.10,.065),vec3(.25,.20,.14),gn*.4+.5*h2(vec2(pl,3.)))*(1.-.7*(1.-sm(.0,.012,abs(fract((p.x+.5)*4.)-.5+.5*sign(.5-fract((p.x+.5)*4.))-.0)))); rough=.92; hgt=.05; fr=0.; float gs=sm(.012,.004,abs(length(p-vec2(-.05,.05))-.18)); float x=sm(.018,.008,min(abs(p.x-p.y+.05),abs(p.x+p.y-.0)))*step(length(p-vec2(0.,.03)),.2); col=mix(col,vec3(.30,.035,.025),x*.7); gs*=0.; }
 vec3 fc=mix(vec3(.30,.29,.26),vec3(.16,.13,.10),step(.5,h2(vec2(ci.x,7.))))*(.6+.6*n2); fc=mix(fc,vec3(.13,.055,.025),sm(.55,.7,nn)); col=mix(col,fc,fr); rough=mix(rough,.8,fr); hgt=mix(hgt,.03,fr);`;
