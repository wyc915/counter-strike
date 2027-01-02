import * as THREE from 'three';
import { by, picture } from '../render/quality';
import { base, type City, ground } from '../core/city';
import { cellsOf, coarseFirst, Horizon, type Wall as Screen } from './cull';
import { out } from '../core/town';
import { wallsOf } from '../core/wild';
import { building, FLOOR, type Mat, Panes } from './buildings';
import { greens, INDOOR, litter, props, type Yard } from './dressing';
import { DIM, STYLES } from '../core/furniture';
import { dawnDome, DISK, HILLS, type Hour, SUN, SUNLIGHT } from './daylight';
import { Forest } from './forest';
import { setClock } from './flow';
import { driftwood, water } from './water';
import { LINING } from './interior';
import { loadFlora, loadCars, loadHome, loadKit, loadVenue, loadWild } from './kit';
import { Mesher } from './mesh';
import { Night } from './night';
import { Outpost } from './outpost';
import { blinds, outskirts } from './outskirts';
import { fx, plume } from './smoke';
import { markings, sidewalks } from './paving';
import { paneMaterial, signMaterial } from './signs';
import { Stream } from './stream';
import { bridges, terrain } from './terrain';
import { Skin, type Skinned } from './skin';
import { CARS, weathered } from './vehicles';
import { makeTiles, NOISE2, sceneUrl, surface, strawTile, fabricTile } from './tiles';
/** 月光方向 */
export const MOON = new THREE.Vector3(-.50, .62, .46).normalize();
const FOG = 0x060709, zone = (x: number, z: number) => `${Math.floor((x + 110) / 74)},${Math.floor((z + 115) / 77)}`;

/** 浪板：貼圖上的黑鏽只留下一部分，每張板的位置都不同；加上板縫與牆腳的鏽，並去掉貼圖本身的粉紅 */
const CORRUG = `{ vec3 av=textureLod(map,vMapUv,8.).rgb; float da=sm(.03,.16,dot(av-tx.rgb,vec3(.333))),kp=sm(.50,.66,texture2D(nz,vec2(pl.x*.31+floor(pl.y/2.15)*.37,pl.y*.045)).g*.6+n2*.4); diffuseColor.rgb*=mix(tx.rgb,av*(.80+.3*n3),da*(1.-kp)*.88)/max(tx.rgb,vec3(.004)); diffuseColor.rgb*=mix(vec3(.92,1.02,.93),vec3(.92,1.,1.04),step(abs(wn.y),.5));
  float up=step(abs(wn.y),.5);
#ifndef USE_INSTANCING
  diffuseColor.rgb*=1.-.45*up*sm(.022,.006,fract(vW.y/2.15));
#endif
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.055,.028)*(.5+n3),up*sm(1.25,.1,vW.y-n2*1.1+n3*.3)*.72); }`;

/** 不投影子的材質 */
const FLAT = new Set<Mat>(['decal', 'sign', 'rubble', 'paving', 'paint', 'lining']);
/** 磨損的路面漆：依世界座標雜訊剝落 */
function paint() { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.onBeforeCompile = s => { s.uniforms.nz = NOISE2; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=(modelMatrix*vec4(position,1.)).xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; uniform sampler2D nz;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float a=texture2D(nz,vQ*.6).b,b=texture2D(nz,vQ*.13+.3).g,c=texture2D(nz,vQ*2.7).r; if(a*.45+b*.35+c*.2<.46)discard; diffuseColor.rgb*=.55+.6*a; }'); }; return m; }

/** 各材質被子彈打到時算哪一種；沒列的（貼花、標線）子彈直接穿過 */
const SURF: Partial<Record<Mat, Skinned>> = { brick: 'stone', plaster: 'stone', concrete: 'stone', panel: 'stone', lining: 'stone', rubble: 'stone', asphalt: 'stone', paving: 'stone', metal: 'metal', corrug: 'metal', shutter: 'metal', sign: 'metal', trim: 'trim', wood: 'wood', siding: 'wood', cloth: 'soft', straw: 'soft', fabric: 'soft', soil: 'soil', dark: 'soft' };
/** 場景模型與其他材質，由名稱判斷 */
export function surfOf(m: THREE.Material): Skinned | undefined { const s = m as THREE.MeshStandardMaterial; if (m instanceof THREE.ShaderMaterial || m.alphaTest > 0 || m.transparent && !m.depthWrite) return; if (m.transparent && !/utility|aircon/.test(m.name) || /pane|glass/i.test(m.name) || m instanceof THREE.MeshBasicMaterial) return 'glass'; if (!s.isMeshStandardMaterial) return; /* 木紋旅行車也是鐵皮 */ if (m.name.startsWith('veh_')) return 'metal'; const n = m.name, h = /^home_(cloth|wood|metal|stone|glass)_/.exec(n)?.[1]; if (h) return h === 'cloth' ? 'soft' : h as Skinned;
  return /sofa|trashbag|cardboard|tyre|cloth|covered|plastic/i.test(n) ? 'soft' : /wood|crate|stump|trunk/i.test(n) ? 'wood' : /rock|stone|barrier|concrete|facade/i.test(n) ? 'stone' : /veh_|metal|steel|barrel|hydrant|utility|lamp|fence|jerry|generator|aircon|shutter|escape|can_/i.test(n) ? 'metal' : 'stone'; }
/** 擋得住視線的牆：沒有破損的樓房整棟算，可以進出的房舍只算沒有開口的牆段 */
export function screens(city: City): Screen[] {
  const list: Screen[] = []; for (const b of city.buildings) if (!b.open && !b.ruin) { const y = base(b.x, b.z); list.push({ x: b.x, z: b.z, hx: b.w / 2, hz: b.d / 2, yaw: b.yaw, y0: y, y1: y + b.floors * FLOOR }); }
  for (const s of city.sheds) { const up = city.buildings.find(b => b.open && !b.ruin && Math.hypot(b.x - s.x, b.z - s.z) < .1), y = base(s.x, s.z); for (const w of wallsOf(s)) if (w.y0 === 0 && w.y1 >= s.h - .01) { const [x, z] = out(s, w.x, w.z); list.push({ x, z, hx: w.hx, hz: w.hz, yaw: s.yaw, y0: y, y1: y + (up && w.side < 4 ? up.floors * FLOOR : w.y1) }); } }
  return list;
}
/** 雨後的深夜小鎮：幾何分區合併，重複模型交給 Stream，光源交給 Night */
export class CityView {
  readonly root = new THREE.Group(); /** 子彈打到的實際表面 */ readonly skin: Skin; /** 半夜是月光，清晨是陽光 */ readonly moon = new THREE.DirectionalLight(0x9db8e8, .62); /** 主光的方向 */ readonly aim = MOON.clone(); hour: Hour = 'night'; private domes!: Record<Hour, THREE.Mesh>; private envs: Partial<Record<Hour, THREE.Texture>> = {}; readonly night = new Night(); readonly juts: { x: number; z: number; r: number }[] = []; readonly ready: Promise<void>;
  private mats: Record<Mat, THREE.Material>; private tiles: ReturnType<typeof makeTiles>; private flare = new THREE.Group(); /** 一直留在場景裡，避免燈數改變而重編所有著色器 */ private glow = new THREE.PointLight(0x58ff7a, 0, 18); private time = { value: 0 }; private near: Stream; private far: Stream; private forest: Forest; /** 會依距離隱藏的大塊網格 */ private big: { o: THREE.Mesh; box: THREE.Box3; x: number; z: number; r: number; /** 占到的格子 */ c?: Float32Array; lod?: [number, number, number] }[] = []; private veil!: Horizon; /** 被擋住而沒畫的；算影子時要放回來 */ private hid: THREE.Mesh[] = []; private tick: ((at: THREE.Vector3) => void)[] = []; private fwd = new THREE.Vector3(0, 0, 1); private frame = 0;
  constructor(private r: THREE.WebGLRenderer, readonly city: City, private world: THREE.Scene, private view: THREE.Scene, private quality = 2) {
    const scene = world;
    const wait: Promise<unknown>[] = [], t = this.tiles = makeTiles(r, wait), v = { vertexColors: true }, ds = { side: THREE.DoubleSide }; let ok = () => { /* 載入完成 */ }; wait.push(new Promise<void>(q => { ok = q; })); const dm = picture(sceneUrl('decals'), () => ok()); dm.colorSpace = THREE.SRGBColorSpace; dm.anisotropy = 8;
    this.mats = {
      brick: surface(t.brick, { ...v, wear: .5, streak: .35 }), plaster: surface(t.plaster, { ...v, wear: .45, streak: .45 }), concrete: surface(t.concrete, { ...v, wear: .5, streak: .4 }), panel: surface(t.panel, { ...v, wear: .5, streak: .45 }), dark: new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 1, ...ds }),
      metal: surface(t.metal, { ...v, moss: .2, metalness: .4, glsl: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.6)*.8;' }), wood: surface(t.wood, { ...v, moss: .2 }), corrug: surface(t.corrug, { ...v, moss: .3, streak: .35, metalness: .45, glsl: CORRUG }), shutter: surface(t.shutter, { ...v, moss: .1, streak: .5, metalness: .5, ...ds }), paving: surface(t.paving, { ...v, moss: 0, glsl: 'wet=.55*sm(.63,.71,n1*.5+n2*.5); diffuseColor.rgb*=1.-.4*wet;' }), soil: surface(t.soil, { ...v, moss: 0, glsl: 'wet=.6*sm(.67,.73,n1*.6+n2*.4); diffuseColor.rgb*=.75-.3*wet;' }), trim: surface(t.metal, { ...v, moss: .1, metalness: .35, glsl: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.45);' }), rubble: surface(t.rubble, { ...v, moss: .15 }),
      fabric: surface(fabricTile(r), { ...v, moss: 0, wear: .5, ...ds }), straw: surface(strawTile(r), { ...v, moss: 0, wear: .35, ...ds }), cloth: surface(t.concrete, { ...v, moss: 0, wear: .8, ...ds }), sign: signMaterial(this.time), decal: new THREE.MeshStandardMaterial({ map: dm, vertexColors: true, roughness: .85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      asphalt: surface(t.asphalt, { ...v, moss: 0, glsl: 'wet=.88*sm(.585,.65,n1*.55+n2*.45); diffuseColor.rgb*=1.-.5*wet;' }), paint: paint(),
      lining: surface(t.concrete, { ...v, wear: 0, moss: 0, streak: .12, glsl: LINING }),
      siding: surface(t.wood, { ...v, normalScale: new THREE.Vector2(.25, .25), aoMapIntensity: .2, wear: .7, moss: .5, streak: .45, glsl: 'if(abs(wn.y)<.5){ float b=fract(vW.y/.19); /* 遠到一片板子剩不到幾個像素時換成平均亮度，板縫才不會斷成波紋 */ diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb*.30,.88)*mix(mix(.34,1.,sm(.0,.16,b))*(1.12-.22*b),.955,sm(.07,.24,fwidth(vW.y/.19))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.17,.135)*(.5+n3),sm(.60,.72,n2*.6+n3*.4)*.8); }' }),
    };
    const kinds = new Map<THREE.Material, Skinned | undefined>((Object.entries(this.mats) as [Mat, THREE.Material][]).map(([k, m]) => [m, SURF[k]])); this.skin = new Skin(this.root, m => { if (!kinds.has(m)) kinds.set(m, surfOf(m)); return kinds.get(m); });
    this.near = new Stream(this.root, by(.55, .8, 1, quality)); this.far = new Stream(this.root, by(.65, .85, 1, quality));
    this.near.kinds(['win_l', 'win_s', 'win_d'], 46, 260, false); this.near.kinds(['door_l', 'door_s'], 60, 60); this.near.kinds(['aircon', 'bulkhead'], 50, 60); this.near.kinds(['bag'], 34, 70, true); this.near.kinds(['carton', 'tyre', 'chair'], 34, 50, true); this.near.kinds(['tin', 'jug'], 20, 50); this.near.kinds(['weed'], 30, 110);
    this.far.kinds(['crown'], 75, 220); this.far.kinds(['esc_floor', 'esc_stairs', 'esc_ladder'], 85, 60, true); this.far.kinds(['block', 'covered_car', 'fence', 'post_lamp', 'chest'], 95, 70, true); this.far.kinds(['drum_r', 'drum_b', 'bin', 'utility_a', 'utility_b', 'hydrant', 'sofa', 'stove', 'carton', 'tyre'], 62, 50, true);
    this.near.kinds(CARS, 44, 14, true); this.far.kinds(CARS.map(n => `${n}_far`), 165, 34, true, by(21.5, 32, 41, quality));
    this.far.kinds(['milcrate', 'jerry', 'generator', 'picnic', 'log', 'stump', 'rock_b', 'firepit'], 80, 60, true); this.far.kinds(['shelf'], 32, 44);
    { /* 家具看得遠一點，小東西走近才畫；放在屋外的會投影 */ const big = new Set(Object.values(STYLES).flatMap(l => l.flatMap(s => s.parts.map(q => q[0])))), OPEN = /^(arm_c|patio|bike|seatbench|planterbox|gas|gnome|chalk|pot|compost|bucket|hose|lawnchair|cat)$/; for (const n of Object.keys(DIM)) { const l = Math.max(...DIM[n]); (big.has(n) ? this.far : this.near).kinds([n], big.has(n) ? 38 : l > .5 ? 26 : 15, big.has(n) ? 48 : 90, OPEN.test(n)); } /* 牆上的鐵捲門與壁燈 */ this.near.kinds(['wall_lamp'], 46, 8); this.far.kinds(['shutter', 'shutter_w'], 46, 40); this.far.kinds(['buoy'], 90, 4, true); }
    this.sky(scene, view); terrain(this.city, this.root, t, wait, scene.environment); water(this.root, this.time, quality); this.forest = new Forest(r, city, this.root, t.soil, wait, this.time, quality, scene.environment); this.dress(); this.makeFlare(); scene.userData.fx = true; scene.add(this.root); /* 低畫質不投路燈的影子，也就不必放進場景讓每個像素多算兩盞 */ if (quality) scene.add(...this.night.spots, ...this.night.spots.map(s => s.target));
    this.ready = Promise.all([Promise.all([loadKit(), loadWild(), loadFlora(), loadCars(), loadHome(), loadVenue()]).then(([a, b, c, d, e, v]) => { const k = { ...a, ...b, ...c, ...weathered(d), ...e, ...v }; this.near.attach(k); this.far.attach(k); this.forest.attach(k); driftwood(this.root, k, quality); }), ...wait]).then(() => { const go = () => { if (this.skin.warm()) setTimeout(go, 4); }; go(); });
  }
  private dress() {
    const inside = new Map<string, Partial<Record<Mat, Mesher>>>(), zones = new Map<string, { m: Partial<Record<Mat, Mesher>>; p: Panes }>(), at = (x: number, z: number) => { const k = zone(x, z); let q = zones.get(k); if (!q) zones.set(k, q = { m: {}, p: new Panes() }); return q; }, M = (x: number, z: number, m: Mat) => at(x, z).m[m] ??= new Mesher();
    const Y: Yard = { city: this.city, night: this.night, near: this.near, far: this.far, root: this.root, mats: this.mats, tiles: this.tiles, time: this.time, M, tick: this.tick, pane: (x, z) => at(x, z).p, fine: (x, z, m) => { const k = `${Math.floor(x / 40)},${Math.floor(z / 40)}`; let q = inside.get(k); if (!q) inside.set(k, q = {}); return q[m] ??= new Mesher(); } };
    for (const b of this.city.buildings) building(b, { ...Y, juts: this.juts, }); props(Y); outskirts(Y); bridges(M); sidewalks(M); markings(M); litter(Y); greens(this.city, this.root);
    for (const q of inside.values()) for (const [m, g] of Object.entries(q)) this.put(g, m as Mat, false, by(26, 34, INDOOR, this.quality));
    const pm = paneMaterial(this.time); pm.name = 'pane'; for (const q of zones.values()) { for (const [m, g] of Object.entries(q.m)) this.put(g, m as Mat, !FLAT.has(m as Mat)); if (q.p.i.length) { const o = new THREE.Mesh(q.p.geo(), pm); o.receiveShadow = true; this.root.add(o); } } this.night.build([...this.city.buildings.filter(b => !b.open).map(b => ({ x: b.x, z: b.z, hx: b.w / 2, hz: b.d / 2, yaw: b.yaw })), ...blinds(this.city.sheds)], this.city.sheds.map(s => ({ x: s.x, z: s.z, w: s.w, d: s.d, yaw: s.yaw, y: s.y, h: s.h }))); this.root.updateMatrixWorld(true); const s = new THREE.Sphere(); this.root.traverse(q => { const o = q as THREE.Mesh, im = q as THREE.InstancedMesh; if (!o.isMesh || !o.frustumCulled && o.name !== 'river' || o.material instanceof THREE.ShaderMaterial) return; if (im.isInstancedMesh) { if (!im.boundingSphere) im.computeBoundingSphere(); s.copy(im.boundingSphere!); } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s.copy(o.geometry.boundingSphere!); } s.applyMatrix4(o.matrixWorld); if (s.radius < 90) this.big.push({ o, box: new THREE.Box3().setFromObject(o), x: s.center.x, z: s.center.z, r: s.radius + (o.userData.reach ?? 165), c: im.isInstancedMesh ? undefined : cellsOf(o), lod: o.userData.lod }); else if (o.name === 'river') this.big.push({ o, box: new THREE.Box3().setFromObject(o), x: 0, z: 0, r: Infinity, c: cellsOf(o) }); });
    this.veil = new Horizon(screens(this.city)); this.near.veil = this.far.veil = this.veil; this.shade();
  }
  /** 影子由燈的角度畫：被擋住的牆照樣要投影，但細零件的影子看不出來 */
  private shade() { const m = this.r.shadowMap, f = m.render.bind(m), low = by(0, 1, 2, this.quality); m.render = (l, s, c) => { if (!l.length || !l.some(q => (q as THREE.SpotLight).shadow.autoUpdate || (q as THREE.SpotLight).shadow.needsUpdate)) return f(l, s, c); for (const o of this.hid) o.visible = true; const was = this.big.map(b => b.lod && b.o.geometry.drawRange.count); for (const b of this.big) if (b.lod) b.o.geometry.drawRange.count = b.lod[low]; f(l, s, c); this.big.forEach((b, i) => { if (b.lod) b.o.geometry.drawRange.count = was[i]!; }); for (const o of this.hid) o.visible = false; }; }
  /** 決定每一塊要不要畫、畫到多細 */
  private cull(at: THREE.Vector3) {
    const [f1, f2] = by([28, 70], [40, 95], [60, 130], this.quality); this.hid.length = 0;
    for (const b of this.big) { let on = Math.hypot(b.x - at.x, b.z - at.z) < b.r, near = b.box.distanceToPoint(at); if (on && b.c) { let d = Infinity; /* 已經近到要畫全部細節就不必再找 */ const stop = Math.max(near + 1, f1); for (let k = 0; k < b.c.length && d > stop; k += 3) d = Math.min(d, this.veil.see(b.c[k], b.c[k + 1], b.c[k + 2])); if (d === Infinity) { on = false; this.hid.push(b.o); } else if (b.lod) { near = Math.max(near, d); b.o.geometry.drawRange.count = b.lod[d > f2 ? 0 : d > f1 ? 1 : 2]; } if (b.o.name === 'river') { if (d > 190) on = false; near = d; } } b.o.visible = on; b.o.userData.hid = !on; b.o.userData.near = near; }
    const r = this.big.find(b => b.o.name === 'river'); if (r) for (const o of this.root.children) if (o.name === 'driftwood') o.visible = r.o.visible && (r.o.userData.near as number) < 110;
  }
  private sky(w: THREE.Scene, view: THREE.Scene) {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { moon: { value: DISK }, env: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d; uniform vec3 moon; uniform float env; ${HILLS} float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.),mu=max(dot(v,moon),0.); vec3 hz=vec3(.040,.034,.032),zn=vec3(.0055,.0085,.016); vec3 c=mix(hz,zn,pow(y,.42)); vec2 q=v.xz/(y+.18)*1.4; float k=fb(q*.7+vec2(fb(q*1.2)*.9,0.)),cl=smoothstep(.34,.70,k)*smoothstep(0.,.14,y);
        vec2 g=vec2(atan(v.z,v.x)*150.,v.y*190.),gi=floor(g); float st=step(.985,h(gi+3.)),sd=length(fract(g)-.5); c+=vec3(.8,.9,1.)*st*smoothstep(.28,.0,sd)*h(gi)*.5*(1.-cl)*smoothstep(.05,.35,y);
        float md=acos(min(dot(v,moon),1.)),disk=smoothstep(.0262,.0248,md); vec3 mc=vec3(0.); if(md<.027){ /* 月面：大片暗色的月海、零星亮隕坑與輻射紋，邊緣略暗 */ vec3 mx=normalize(cross(vec3(0.,1.,0.),moon)),my=cross(moon,mx); vec2 m=vec2(dot(v,mx),dot(v,my))/.0255; float r2=min(dot(m,m),1.); vec2 s=m*(1.+.35*r2); float sea=smoothstep(.40,.60,n(s*1.5+vec2(4.2,8.1))*.60+n(s*3.4+17.)*.28+n(s*8.+5.)*.12)*smoothstep(1.02,.55,length(m-vec2(-.14,.16))),fine=n(s*13.+3.)*.6+n(s*27.)*.4; vec2 ty=m-vec2(.16,-.66); float ray=exp(-length(ty)*9.)+.30*exp(-length(ty)*2.4)*smoothstep(.55,.8,n(vec2(atan(ty.y,ty.x)*4.+9.,1.))); vec2 co=m-vec2(-.34,.05); ray+=.5*exp(-dot(co,co)*130.);
          mc=mix(vec3(1.,.97,.90),vec3(.27,.29,.34),sea*.9)*(.80+.34*fine)+vec3(.55,.54,.50)*ray; mc*=mix(1.,.62,r2*r2)*mix(1.05,7.,env); } vec3 cc=mix(vec3(.020,.021,.026),vec3(.052,.045,.042),smoothstep(.5,.0,y)); cc+=vec3(.30,.36,.48)*pow(mu,26.)*(.25+1.2*smoothstep(.7,.38,k))*.5; c=mix(c,cc,cl*.9); c+=mc*disk*(1.-cl*.72)*(1.-env*.8)+vec3(.40,.50,.72)*(pow(mu,380.)*.40+pow(mu,30.)*.045);
        if(v.y<.2)c=hills(v,c,hz*.62,vec3(.010,.011,.012),vec3(.35,.62,.90)); // 遠方的山稜與樹林
        if(v.y<0.)c=mix(hz*.7,vec3(.008),smoothstep(0.,-.10,v.y)); c*=mix(.5,1.,env); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; /* 最後才畫，被擋住的地方不必算雲 */ sky.renderOrder = 50; sky.onBeforeRender = (_r, _s, c) => { sky.position.setFromMatrixPosition(c.matrixWorld); sky.updateMatrixWorld(); };
    const dawn = new THREE.Mesh(sky.geometry, dawnDome(this.time)); dawn.frustumCulled = false; dawn.renderOrder = 50; dawn.onBeforeRender = (_r, _s, c) => { dawn.position.setFromMatrixPosition(c.matrixWorld); dawn.updateMatrixWorld(); }; dawn.visible = false; this.domes = { night: sky, dawn }; const env = this.probe('night'); w.add(sky, dawn); w.environment = env; w.environmentIntensity = 1.4; view.environment = env; view.environmentIntensity = 1.1; w.fog = new THREE.FogExp2(FOG, .011);
    const s = this.moon; s.castShadow = true; s.shadow.autoUpdate = false; s.shadow.mapSize.setScalar(this.quality ? 2048 : 1024); Object.assign(s.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 }); s.shadow.bias = -.0005; s.shadow.normalBias = .10; w.add(s, s.target);
  }
  /** 某個時段的環境貼圖，第一次用到才算 */
  private probe(h: Hour) { return this.envs[h] ??= (() => { const es = new THREE.Scene(), d = this.domes[h], m = (d.material as THREE.ShaderMaterial).clone(), em = new THREE.Mesh(d.geometry, m); m.uniforms.env.value = 1; es.add(em); const pm = new THREE.PMREMGenerator(this.r), t = pm.fromScene(es, 0, 1, 2000).texture; pm.dispose(); m.dispose(); return t; })(); }
  /** 切換時段：天空、主光、環境光、霧與燈的亮度。只在進場前呼叫 */
  setHour(h: Hour) {
    if (h === this.hour) return; const old = this.envs[this.hour]!, env = this.probe(h), day = h === 'dawn', s = this.moon, w = this.world; this.hour = h; this.domes.night.visible = !day; this.domes.dawn.visible = day; w.environment = this.view.environment = env; w.environmentIntensity = day ? .85 : 1.4; this.view.environmentIntensity = day ? .8 : 1.1; const f = w.fog as THREE.FogExp2; f.color.set(day ? 0x7b7f8c : FOG); f.density = day ? .0080 : .011;
    s.color.set(day ? SUNLIGHT : 0x9db8e8); s.intensity = day ? 6.8 : .62; this.aim.copy(day ? SUN : MOON); /* 太陽低，影子長，框要大一些 */ const r = day ? 56 : 42; Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); s.shadow.camera.updateProjectionMatrix(); s.shadow.normalBias = day ? .07 : .10; this.night.day = day; fx.day.value = day ? 5 : 1; this.span = r * 2; this.frame = 0;
    /* 地面與樹葉的環境光掛在材質上，要另外換 */ const seen = new Set<THREE.Material>(); this.root.traverse(o => { for (const q of [(o as THREE.Mesh).material].flat()) { const m = q as THREE.MeshStandardMaterial | undefined; if (!m || seen.has(m)) continue; seen.add(m); if (m.envMap !== old) continue; m.envMap = env; m.userData.glow ??= m.envMapIntensity; m.envMapIntensity = day ? .5 + m.userData.glow * .09 : m.userData.glow; } });
  }
  private span = 84;
  private put(m: Mesher, mat: Mat, cast = true, reach = 165) { if (!m.i.length) return; const q = coarseFirst(m.p, m.i, m.keep); m.i = q.i; const o = new THREE.Mesh(m.geo(), this.mats[mat]); o.geometry.setDrawRange(0, q.lod[2]); o.userData.lod = q.lod; o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; if (mat === 'decal') o.renderOrder = 1; o.userData.reach = reach; this.root.add(o); }
  /** 逃生點：綠色信號煙與火光 */
  private makeFlare() {
    this.flare.add(plume([[0, .1, 0, 1]], this.time, { n: 84, life: 15, rise: 36, r: [.22, 4.6], lean: .16, alpha: .62, tint: [.13, .50, .20], glow: [.42, 1.5, .55], reach: 34, sky: [.085, .105, .12] })); const c = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .22, 10).rotateZ(1.5), new THREE.MeshStandardMaterial({ color: 0x3b7d42, emissive: 0x3cff60, emissiveIntensity: 14 })); c.position.y = .05; this.root.add(this.glow); const ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x58d070, transparent: true, opacity: .35, depthWrite: false })); ring.position.y = .03; this.flare.add(c, ring); this.root.add(this.flare); this.flare.visible = false; this.outpost = new Outpost(this.mats, this.time, this.glow); this.root.add(this.outpost.root);
  }
  /** 據點防守的無線電與武器箱 */ outpost!: Outpost;
  /** 對戰與據點防守沒有逃生點 */ hideExit() { this.flare.visible = false; this.glow.intensity = 0; }
  setExit(x: number, z: number) { this.flare.position.set(x, ground(x, z), z); this.flare.visible = true; this.glow.color.set(0x58ff7a); this.glow.position.set(x, .6, z); this.glow.intensity = 60; }
  /** 月光陰影框跟著玩家並對齊紋素；月光幾乎不動，每 6 次（低畫質 10 次）才重畫一次 */
  update(dt: number, at: THREE.Vector3, yaw = 0) {
    this.time.value += dt; setClock(this.time.value); this.night.drift(this.time.value); const k = this.span / 2048 * 8; const n = this.frame++; if (n % by(10, 6, 6, this.quality) === 1 || !n) { const x = Math.round(at.x / k) * k, z = Math.round(at.z / k) * k; const y = Math.round(base(at.x, at.z)); this.moon.target.position.set(x, y, z); this.moon.position.set(x, y, z).addScaledVector(this.aim, 95); this.moon.shadow.needsUpdate = true; }
    this.fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)); this.near.update(at, this.fwd); this.far.update(at, this.fwd); this.forest.update(at, this.fwd); if (this.veil.move(at.x, at.y, at.z)) this.cull(at); // 霧裡或牆後看不見的整塊不畫
    if (n % 2 === 0) this.night.spots[n >> 1 & 1].shadow.needsUpdate = true; this.night.update(dt, at, this.fwd); for (const f of this.tick) f(at);
  }
}
