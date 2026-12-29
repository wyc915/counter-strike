import * as THREE from 'three';
import { base, type City, CITY_X, CITY_Z, KERB, ROAD, ROADS_X, ROADS_Z } from '../core/city';
import { building, type Mat, Panes } from './buildings';
import { greens, litter, props, type Yard } from './dressing';
import { Forest } from './forest';
import { loadKit, loadWild } from './kit';
import { Mesher } from './mesh';
import { Night } from './night';
import { blinds, outskirts } from './outskirts';
import { plume } from './smoke';
import { paneMaterial, signMaterial } from './signs';
import { Stream } from './stream';
import { bridges, terrain } from './terrain';
import { barkTile, makeTiles, sceneUrl, surface } from './tiles';
/** 月光方向 */
export const MOON = new THREE.Vector3(-.50, .62, .46).normalize();
const FOG = 0x060709, zone = (x: number, z: number) => `${Math.floor((x + 110) / 74)},${Math.floor((z + 115) / 77)}`;

/** 雨後的深夜廢城：幾何分區合併，重複模型交給 Stream，光源交給 Night */
export class CityView {
  readonly root = new THREE.Group(); readonly moon = new THREE.DirectionalLight(0x9db8e8, .62); readonly night = new Night(); readonly juts: { x: number; z: number; r: number }[] = []; readonly ready: Promise<void>;
  private mats: Record<Mat, THREE.Material>; private tiles: ReturnType<typeof makeTiles>; private flare = new THREE.Group(); /** 一直留在場景裡，避免燈數改變而重編所有著色器 */ private glow = new THREE.PointLight(0x58ff7a, 0, 18); private time = { value: 0 }; private near: Stream; private far: Stream; private forest: Forest; /** 上次整理遠近時的位置 */ private seen = new THREE.Vector3(1e6, 0, 0); /** 會依距離隱藏的大塊網格 */ private big: { o: THREE.Object3D; x: number; z: number; r: number }[] = []; private tick: ((at: THREE.Vector3) => void)[] = []; private fwd = new THREE.Vector3(0, 0, 1); private frame = 0;
  constructor(private r: THREE.WebGLRenderer, readonly city: City, scene: THREE.Scene, view: THREE.Scene, private quality = 1) {
    const wait: Promise<unknown>[] = [], t = this.tiles = makeTiles(r, wait), v = { vertexColors: true }, ds = { side: THREE.DoubleSide }, L = new THREE.TextureLoader(); let ok = () => { /* 載入完成 */ }; wait.push(new Promise<void>(q => { ok = q; })); const dm = L.load(sceneUrl('decals'), () => ok(), undefined, () => ok()); dm.colorSpace = THREE.SRGBColorSpace; dm.anisotropy = 8;
    this.mats = {
      brick: surface(t.brick, { ...v, wear: .5, streak: .35 }), plaster: surface(t.plaster, { ...v, wear: .45, streak: .45 }), concrete: surface(t.concrete, { ...v, wear: .5, streak: .4 }), panel: surface(t.panel, { ...v, wear: .5, streak: .45 }), dark: new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 1, ...ds }),
      metal: surface(t.metal, { ...v, moss: .2, metalness: .4, glsl: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.6)*.8;' }), wood: surface(t.wood, { ...v, moss: .2 }), corrug: surface(t.corrug, { ...v, moss: .3, streak: .5 }), shutter: surface(t.shutter, { ...v, moss: .1, streak: .5, metalness: .5, ...ds }), paving: surface(t.paving, { ...v, moss: 0, glsl: 'wet=.55*sm(.63,.71,n1*.5+n2*.5); diffuseColor.rgb*=1.-.4*wet;' }), soil: surface(t.soil, { ...v, moss: 0, glsl: 'wet=.6*sm(.67,.73,n1*.6+n2*.4); diffuseColor.rgb*=.75-.3*wet;' }), trim: surface(t.metal, { ...v, moss: .1, metalness: .35, glsl: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.45);' }), rubble: surface(t.rubble, { ...v, moss: .15 }),
      cloth: surface(t.concrete, { ...v, moss: 0, wear: .8, ...ds }), sign: signMaterial(this.time), decal: new THREE.MeshStandardMaterial({ map: dm, vertexColors: true, roughness: .85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      asphalt: surface(t.asphalt, { ...v, moss: 0, glsl: `{ vec2 q=vW.xz; float dx=min(abs(abs(q.x)-27.),abs(abs(q.x)-81.)),dz=min(abs(abs(q.y)-30.),abs(abs(q.y)-90.)); bool ax=dx<5.,az=dz<5.; float ln=0.; if(ax&&dz>8.5)ln=(1.-sm(.055,.075,dx))*step(.45,fract(q.y/5.)); if(az&&dx>8.5)ln=(1.-sm(.055,.075,dz))*step(.45,fract(q.x/5.)); if(ax&&dz>5.6&&dz<8.)ln=max(ln,step(.5,fract(q.x/1.1+.27))); if(az&&dx>5.6&&dx<8.)ln=max(ln,step(.5,fract(q.y/1.1)));
        ln*=sm(.36,.56,n3*.55+n2*.45); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.32,.28)*(.7+.4*n3),ln*.75); float edge=sm(3.4,5.,max(ax?dx:0.,az?dz:0.))*float(!(ax&&az)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.06,.04)*(.6+n3),edge*sm(.35,.6,n2+.15*n3)*.85); float pd=sm(.585,.65,n1*.55+n2*.45+.10*edge); wet=.88*pd; diffuseColor.rgb*=1.-.5*wet; }` }),
    };
    this.near = new Stream(this.root, quality ? 1 : .6); this.far = new Stream(this.root, quality ? 1 : .7);
    this.near.kinds(['win_l', 'win_s', 'win_d'], 46, 260, false); this.near.kinds(['door_l', 'door_s'], 60, 60); this.near.kinds(['aircon', 'bulkhead'], 50, 60); this.near.kinds(['bag'], 34, 70, true); this.near.kinds(['carton', 'tyre', 'chair'], 34, 50, true); this.near.kinds(['tin', 'jug'], 20, 50); this.near.kinds(['weed'], 30, 110);
    this.far.kinds(['crown'], 75, 220); this.far.kinds(['esc_floor', 'esc_stairs', 'esc_ladder'], 85, 60, true); this.far.kinds(['block', 'covered_car', 'fence', 'post_lamp', 'chest'], 95, 70, true); this.far.kinds(['drum_r', 'drum_b', 'bin', 'utility_a', 'utility_b', 'hydrant', 'sofa', 'stove', 'carton', 'tyre'], 62, 50, true);
    this.far.kinds(['milcrate', 'jerry', 'shelf', 'generator', 'picnic', 'log', 'stump', 'rock_b', 'firepit'], 80, 60, true);
    this.sky(scene, view); this.ground(); terrain(this.city, this.root, t, wait, this.time, scene.environment); this.forest = new Forest(r, city, this.root, barkTile(t.soil, wait), wait, this.time, quality, scene.environment); this.dress(); this.makeFlare(); if (!quality) this.night.spots.forEach(q => { q.castShadow = false; }); scene.userData.fx = true; scene.add(this.root, ...this.night.spots, ...this.night.spots.map(s => s.target));
    this.ready = Promise.all([Promise.all([loadKit(), loadWild()]).then(([a, b]) => { const k = { ...a, ...b }; this.near.attach(k); this.far.attach(k); this.forest.attach(k); }), ...wait]).then(() => undefined);
  }
  private dress() {
    const zones = new Map<string, { m: Partial<Record<Mat, Mesher>>; p: Panes }>(), at = (x: number, z: number) => { const k = zone(x, z); let q = zones.get(k); if (!q) zones.set(k, q = { m: {}, p: new Panes() }); return q; }, M = (x: number, z: number, m: Mat) => at(x, z).m[m] ??= new Mesher();
    const Y: Yard = { city: this.city, night: this.night, near: this.near, far: this.far, root: this.root, mats: this.mats, tiles: this.tiles, time: this.time, M, tick: this.tick };
    for (const b of this.city.buildings) building(b, { ...Y, juts: this.juts, pane: (x, z) => at(x, z).p }); props(Y); outskirts(Y); bridges(M); litter(Y); greens(this.city, this.root);
    const pm = paneMaterial(this.time); for (const q of zones.values()) { for (const [m, g] of Object.entries(q.m)) this.put(g, m as Mat, m !== 'decal' && m !== 'sign' && m !== 'rubble'); if (q.p.i.length) { const o = new THREE.Mesh(q.p.geo(), pm); o.receiveShadow = true; this.root.add(o); } } this.night.build([...this.city.buildings, ...blinds(this.city.sheds)]); this.root.updateMatrixWorld(true); const s = new THREE.Sphere(); this.root.traverse(q => { const o = q as THREE.Mesh, im = q as THREE.InstancedMesh; if (!o.isMesh || !o.frustumCulled || o.material instanceof THREE.ShaderMaterial) return; if (im.isInstancedMesh) { if (!im.boundingSphere) im.computeBoundingSphere(); s.copy(im.boundingSphere!); } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s.copy(o.geometry.boundingSphere!); } s.applyMatrix4(o.matrixWorld); if (s.radius < 90) this.big.push({ o, x: s.center.x, z: s.center.z, r: s.radius }); });
  }
  private sky(w: THREE.Scene, view: THREE.Scene) {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { moon: { value: MOON }, env: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d; uniform vec3 moon; uniform float env; float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.),mu=max(dot(v,moon),0.); vec3 hz=vec3(.040,.034,.032),zn=vec3(.0055,.0085,.016); vec3 c=mix(hz,zn,pow(y,.42)); vec2 q=v.xz/(y+.18)*1.4; float k=fb(q*.7+vec2(fb(q*1.2)*.9,0.)),cl=smoothstep(.34,.70,k)*smoothstep(0.,.14,y);
        vec2 g=vec2(atan(v.z,v.x)*150.,v.y*190.),gi=floor(g); float st=step(.985,h(gi+3.)),sd=length(fract(g)-.5); c+=vec3(.8,.9,1.)*st*smoothstep(.28,.0,sd)*h(gi)*.5*(1.-cl)*smoothstep(.05,.35,y);
        float md=acos(min(dot(v,moon),1.)),disk=smoothstep(.0262,.0248,md); vec3 mc=vec3(1.,.95,.86)*(.72+.45*n(v.xy*70.)*n(v.yz*46.)+.1); vec3 cc=mix(vec3(.020,.021,.026),vec3(.052,.045,.042),smoothstep(.5,.0,y)); cc+=vec3(.30,.36,.48)*pow(mu,26.)*(.25+1.2*smoothstep(.7,.38,k))*.5; c=mix(c,cc,cl*.9); c+=mc*disk*7.*(1.-cl*.72)*(1.-env*.8)+vec3(.40,.50,.72)*(pow(mu,380.)*.40+pow(mu,30.)*.045);
        float a=atan(v.z,v.x)/6.2832+.5; for(int i=0;i<2;i++){ float f=i==0?150.:96.,x=a*f,ix=floor(x),hh=(.035+.10*pow(h(vec2(ix,f)),2.))*(i==0?1.25:.9); if(v.y<hh&&v.y>-.05){ c=mix(hz*.62,vec3(.010,.010,.012),i==0?.45:.85); vec2 wq=vec2(fract(x)*7.,v.y*240.); float on=step(.955,h(floor(wq)+ix*13.))*step(.25,fract(wq.x))*step(.35,fract(wq.y)); c+=on*vec3(1.,.66,.32)*.22; if(h(vec2(ix,9.))>.86&&abs(fract(x)-.5)<.05&&abs(v.y-hh+.002)<.0022)c+=vec3(2.,.10,.05); } }
        if(v.y<0.)c=mix(hz*.7,vec3(.008),smoothstep(0.,-.10,v.y)); c*=mix(.5,1.,env); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = -1; sky.onBeforeRender = (_r, _s, c) => { sky.position.setFromMatrixPosition(c.matrixWorld); sky.updateMatrixWorld(); };
    const es = new THREE.Scene(), em = sky.clone(); em.material = sky.material.clone(); (em.material as THREE.ShaderMaterial).uniforms.env.value = 1; es.add(em); const pm = new THREE.PMREMGenerator(this.r), env = pm.fromScene(es, 0, 1, 2000).texture; pm.dispose(); w.add(sky); w.environment = env; w.environmentIntensity = 1.4; view.environment = env; view.environmentIntensity = 1.1; w.fog = new THREE.FogExp2(FOG, .011);
    const s = this.moon; s.castShadow = true; s.shadow.autoUpdate = false; s.shadow.mapSize.setScalar(this.quality ? 2048 : 1024); Object.assign(s.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 }); s.shadow.bias = -.0005; s.shadow.normalBias = .10; w.add(s, s.target);
  }
  private put(m: Mesher, mat: Mat, cast = true) { if (!m.i.length) return; const o = new THREE.Mesh(m.geo(), this.mats[mat]); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; if (mat === 'decal') o.renderOrder = 1; this.root.add(o); }
  private ground() {
    const X = CITY_X + 16, Z = CITY_Z + 16, a = new Mesher(), n = 24; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x0 = -X + i * 2 * X / n, x1 = x0 + 2 * X / n, z0 = -Z + j * 2 * Z / n, z1 = z0 + 2 * Z / n; a.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0],  5); } this.put(a, 'asphalt', false);
    const p = new Mesher(), k = new Mesher(), s = new Mesher(), slab = (x0: number, x1: number, z0: number, z1: number, inner: Mat | null) => { const y = KERB, e = .16; k.quad([x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1], 3); k.quad([x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0], 3); k.quad([x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1], 3); k.quad([x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0], 3);
      const ring = (m: Mesher, a0: number, a1: number, b0: number, b1: number, w: number, h: number, uv: number) => { m.quad([a0, h, b1], [a1, h, b1], [a1, h, b1 - w], [a0, h, b1 - w], uv); m.quad([a0, h, b0 + w], [a1, h, b0 + w], [a1, h, b0], [a0, h, b0], uv); m.quad([a0, h, b1 - w], [a0 + w, h, b1 - w], [a0 + w, h, b0 + w], [a0, h, b0 + w], uv); m.quad([a1 - w, h, b1 - w], [a1, h, b1 - w], [a1, h, b0 + w], [a1 - w, h, b0 + w], uv); };
      ring(k, x0, x1, z0, z1, e, y, 3); const w = inner ? 3 : Math.min(x1 - x0, z1 - z0) / 2 - e - .001; ring(p, x0 + e, x1 - e, z0 + e, z1 - e, w, y, 3); if (inner) { const q = [x0 + e + w, x1 - e - w, z0 + e + w, z1 - e - w]; (inner === 'soil' ? s : p).quad([q[0], y, q[3]], [q[1], y, q[3]], [q[1], y, q[2]], [q[0], y, q[2]], inner === 'soil' ? 3 : 3); } };
    const R = ROAD, xs = ROADS_X, zs = ROADS_Z; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) slab(xs[i] + R, xs[i + 1] - R, zs[j] + R, zs[j + 1] - R, i === 1 && j === 1 || (i + j) % 2 ? 'paving' : 'soil');
    for (const e of [-1, 1]) { const xa = e < 0 ? -X : xs[3] + R, xb = e < 0 ? xs[0] - R : X, za = e < 0 ? -Z : zs[3] + R, zb = e < 0 ? zs[0] - R : Z; for (let j = 0; j < 3; j++) slab(xa, xb, zs[j] + R, zs[j + 1] - R, null); for (let i = 0; i < 3; i++) slab(xs[i] + R, xs[i + 1] - R, za, zb, null); }
    this.put(p, 'paving', false); this.put(k, 'concrete', false); this.put(s, 'soil', false);
  }
  private y(x: number, z: number) { return Math.abs(x) > CITY_X || Math.abs(z) > CITY_Z ? base(x, z) : ROADS_X.some(r => Math.abs(x - r) < ROAD) || ROADS_Z.some(r => Math.abs(z - r) < ROAD) ? 0 : KERB; }
  /** 逃生點：綠色信號煙與火光 */
  private makeFlare() {
    this.flare.add(plume([[0, .1, 0, 1]], this.time, { n: 84, life: 15, rise: 36, r: [.22, 4.6], lean: .16, alpha: .62, tint: [.13, .50, .20], glow: [.42, 1.5, .55], reach: 34, sky: [.085, .105, .12] })); const c = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .22, 10).rotateZ(1.5), new THREE.MeshStandardMaterial({ color: 0x3b7d42, emissive: 0x3cff60, emissiveIntensity: 14 })); c.position.y = .05; this.root.add(this.glow); const ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x58d070, transparent: true, opacity: .35, depthWrite: false })); ring.position.y = .03; this.flare.add(c, ring); this.root.add(this.flare); this.flare.visible = false;
  }
  /** 對戰模式沒有逃生點 */ hideExit() { this.flare.visible = false; this.glow.intensity = 0; }
  setExit(x: number, z: number) { this.flare.position.set(x, this.y(x, z), z); this.flare.visible = true; this.glow.position.set(x, .6, z); this.glow.intensity = 60; }
  /** 月光陰影框跟著玩家並對齊紋素；月光幾乎不動，每 6 次才重畫一次 */
  update(dt: number, at: THREE.Vector3, yaw = 0) {
    this.time.value += dt; const k = 84 / 2048 * 8; const n = this.frame++; if (n % 6 === 1 || !n) { const x = Math.round(at.x / k) * k, z = Math.round(at.z / k) * k; const y = Math.round(base(at.x, at.z)); this.moon.target.position.set(x, y, z); this.moon.position.set(x, y, z).addScaledVector(MOON, 95); this.moon.shadow.needsUpdate = true; }
    this.fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)); this.near.update(at, this.fwd); this.far.update(at, this.fwd); this.forest.update(at, this.fwd); if (n % 10 === 0 || Math.hypot(at.x - this.seen.x, at.z - this.seen.z) > 8) for (const b of (this.seen.copy(at), this.big)) b.o.visible = Math.hypot(b.x - at.x, b.z - at.z) < b.r + 165; // 霧裡早就看不見的整塊不畫
    if (n % 2 === 0) this.night.spots[n >> 1 & 1].shadow.needsUpdate = true; this.night.update(dt, at, this.fwd); for (const f of this.tick) f(at);
  }
}
