import * as THREE from 'three';
import type { Night } from '../world/night';
/** 夜景後製：場景先畫到 HDR 緩衝，再疊上環境遮蔽、燈光穿過薄霧的體積光、濕地反射與泛光，最後一次做色調映射 */
const VS = 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', POS = 'uniform sampler2D depth; uniform mat4 inv; vec3 wpos(vec2 q,float z){vec4 p=inv*vec4(vec3(q,z)*2.-1.,1.);return p.xyz/p.w;}';
export class Post {
  private main: THREE.WebGLRenderTarget; private half: THREE.WebGLRenderTarget; private half2: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private w = 0; private h = 0; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private sc = new THREE.Scene(); private vp = new THREE.Matrix4(); private inv = new THREE.Matrix4(); private t = 0;
  private fog: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private out: THREE.ShaderMaterial;
  /** 受傷、鏡頭等外部效果可調 */ readonly look = { vignette: 1 };
  constructor(private night: Night, high: boolean) {
    const rt = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.main = rt({ depthBuffer: true, samples: high ? 4 : 0, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.half = rt(); this.half2 = rt(); for (let i = 0; i < 5; i++) this.mips.push(rt());
    this.quad.frustumCulled = false; this.sc.add(this.quad); const m = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o }), D = { value: this.main.depthTexture }, I = { value: this.inv };
    this.fog = m(`varying vec2 u; ${POS} uniform vec3 eye; uniform vec2 px; uniform float proj; uniform vec4 L[10],K[10]; 
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){ float z=texture2D(depth,u).r; vec3 p=wpos(u,z),d=p-eye; float t=length(d); vec3 v=d/t; t=min(t,90.); vec3 s=vec3(0.);
        for(int i=0;i<10;i++){ if(K[i].w<=0.)continue; vec3 q=eye-L[i].xyz; float b=dot(q,v),c=dot(q,q),h=sqrt(max(c-b*b,.012)); float a=(atan((t+b)/h)-atan(b/h))/h; float n=clamp(-b,0.,t); float dy=L[i].y-(eye.y+v.y*n); a*=mix(.62,mix(.10,1.,smoothstep(-.35,.75,dy/max(h,.4)))*1.1,L[i].w); s+=K[i].rgb*a; }
        float ao=1.;
        ${high ? `if(z<1.){ vec3 n=normalize(cross(dFdx(p),dFdy(p))); if(dot(n,v)>0.)n=-n; float R=.75,r=ign(gl_FragCoord.xy)*6.2832,occ=0.; float sr=clamp(R*proj/max(length(p-eye),.2),.004,.16); for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.,a=float(i)*2.399+r; vec2 q=u+vec2(cos(a)*px.y/px.x,sin(a))*sr*sqrt(f); vec3 e=wpos(q,texture2D(depth,q).r)-p; float l=length(e); occ+=max(dot(n,e/max(l,1e-3))-.12,0.)*smoothstep(R*1.6,R*.3,l); } ao=clamp(1.-occ/10.*2.3,0.,1.); }` : ''}
        gl_FragColor=vec4(s,ao); }`, { depth: D, inv: I, eye: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() }, proj: { value: 1 }, L: { value: night.glow }, K: { value: night.glowC } });
    this.blur = m(`varying vec2 u; uniform sampler2D t,depth; uniform vec2 px; float lz(float z){return 1./(1.0001-z);} void main(){ float c=lz(texture2D(depth,u).r); vec4 s=vec4(0.); float w=0.; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ vec2 q=u+(vec2(x,y)+.5)*px; float k=max(.002,1.-abs(lz(texture2D(depth,q).r)-c)/c*14.); s+=texture2D(t,q)*k; w+=k; } gl_FragColor=s/w; }`, { t: { value: this.half.texture }, depth: D, px: { value: new THREE.Vector2() } });
    this.down = m('varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 g(vec2 o){vec3 c=max(texture2D(t,u+o*px).rgb,0.); if(first>.5){c=min(c,vec3(60.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,2.2,l)/(1.+l*.06);} return c;} void main(){gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(-1.))+g(vec2(1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.)))/8.,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = m('varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float k; vec3 g(float x,float y){return texture2D(t,u+vec2(x,y)*px).rgb;} void main(){gl_FragColor=vec4((g(-2.,0.)+g(2.,0.)+g(0.,2.)+g(0.,-2.)+2.*(g(-1.,1.)+g(1.,1.)+g(1.,-1.)+g(-1.,-1.)))/12.*k,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.out = m(`varying vec2 u; ${POS} uniform sampler2D t,f,b,b2; uniform mat4 vp; uniform vec3 eye; uniform float time,vig; float h1(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
      void main(){ vec4 s=texture2D(t,u); vec3 c=max(s.rgb,0.); vec4 g=texture2D(f,u);
        ${high ? `float wet=1.-s.a; if(wet>.02){ vec3 p=wpos(u,texture2D(depth,u).r),v=normalize(p-eye); vec2 q=p.xz*3.1; vec3 n=normalize(vec3((h1(floor(gl_FragCoord.xy))-.5)*.009*(2.-wet),1.,(h1(floor(gl_FragCoord.xy)+7.)-.5)*.009*(2.-wet))); vec3 r=reflect(v,n); float F=.04+.96*pow(1.-max(-v.y,0.),5.),l=.18,o=0.; vec3 hit=vec3(0.); float k=0.; 
          for(int i=0;i<26;i++){ l*=1.23; vec3 a=p+r*l; vec4 e=vp*vec4(a,1.); vec3 w=e.xyz/e.w*.5+.5; if(w.x<0.||w.x>1.||w.y>1.||w.y<0.||e.w<0.)break; float z=texture2D(depth,w.xy).r; if(z<w.z&&z<1.){ float d=distance(wpos(w.xy,z),eye),m=distance(a,eye); if(m-d<l*.3+.25){ vec3 lo=p+r*o,hi=a; for(int j=0;j<5;j++){ vec3 md=(lo+hi)*.5; vec4 y=vp*vec4(md,1.); vec3 x=y.xyz/y.w*.5+.5; if(texture2D(depth,x.xy).r<x.z)hi=md; else lo=md; w=x; } vec2 ed=smoothstep(vec2(0.),vec2(.08),w.xy)*smoothstep(vec2(1.),vec2(.92),w.xy); k=ed.x*ed.y; hit=mix(texture2D(b2,w.xy).rgb*1.6,min(texture2D(t,w.xy).rgb,vec3(5.)),.25+.35*wet); break; } } o=l; }
          c+=min(hit,vec3(12.))*k*F*wet; }
        c*=mix(1.,g.a,smoothstep(3.,.2,dot(c,vec3(.33)))*.92);` : ''}
        c+=g.rgb*.0012; c+=texture2D(b,u).rgb*.16;
        // 調色：暗部偏冷、亮部偏暖，稍微壓低飽和
        float y=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(y),c,.84); c*=mix(vec3(.84,.98,1.20),vec3(.99,1.,1.02),smoothstep(.0,.7,y)); vec2 q=u-.5; c*=mix(1.,1.-dot(q,q)*1.15,vig); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(h1(gl_FragCoord.xy+fract(time)*61.)-.5)*.022; }`, { t: { value: this.main.texture }, f: { value: this.half2.texture }, b: { value: this.mips[0].texture }, b2: { value: this.mips[1].texture }, depth: D, inv: I, vp: { value: this.vp }, eye: { value: new THREE.Vector3() }, time: { value: 0 }, vig: { value: 1 } }, { toneMapped: true });
  }
  private size(r: THREE.WebGLRenderer) { const s = r.getDrawingBufferSize(new THREE.Vector2()); if (s.x === this.w && s.y === this.h) return; const w = this.w = s.x, h = this.h = s.y, c = Math.ceil; this.main.setSize(w, h); this.half.setSize(c(w / 2), c(h / 2)); this.half2.setSize(c(w / 2), c(h / 2)); this.mips.forEach((m, i) => m.setSize(Math.max(2, c(w / 2 ** (i + 1))), Math.max(2, c(h / 2 ** (i + 1))))); this.fog.uniforms.px.value.set(w, h); this.blur.uniforms.px.value.set(2 / w, 2 / h); }
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); r.render(this.sc, this.cam); }
  /** 著色器變體取決於輸出目標，預先編譯時要用同一個 */
  async compile(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) { const o = r.getRenderTarget(); r.setRenderTarget(this.main); const p = r.compileAsync(scene, cam); r.setRenderTarget(o); await p; }
  /** 直接取代 r.render(scene, cam) */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.size(r); const ac = r.autoClear, shadow = r.shadowMap.autoUpdate; r.autoClear = false; this.night.on = true; r.setRenderTarget(this.main); r.setClearColor(0, 1); r.clear(); r.render(scene, cam); this.night.on = false; r.shadowMap.autoUpdate = false;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.inv.copy(this.vp).invert(); this.fog.uniforms.eye.value.setFromMatrixPosition(cam.matrixWorld); this.out.uniforms.eye.value.copy(this.fog.uniforms.eye.value); this.fog.uniforms.proj.value = cam.projectionMatrix.elements[5] * .5; this.t += .37; this.out.uniforms.time.value = this.t; this.out.uniforms.vig.value = this.look.vignette;
    this.pass(r, this.fog, this.half); this.pass(r, this.blur, this.half2); let src: THREE.Texture = this.main.texture, W = this.w, H = this.h; this.mips.forEach((m, i) => { this.down.uniforms.t.value = src; this.down.uniforms.px.value.set(.75 / W, .75 / H); this.down.uniforms.first.value = i ? 0 : 1; this.pass(r, this.down, m); src = m.texture; W = m.width; H = m.height; });
    for (let i = 4; i > 0; i--) { this.up.uniforms.t.value = this.mips[i].texture; this.up.uniforms.px.value.set(.75 / this.mips[i].width, .75 / this.mips[i].height); this.up.uniforms.k.value = .95; this.pass(r, this.up, this.mips[i - 1]); }
    this.pass(r, this.out, null); r.setClearColor(0, 0); r.autoClear = ac; r.shadowMap.autoUpdate = shadow;
  }
}
