import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { step, zeroAngle } from './core/ballistics';
import { ADS_CONTROL, freeRecoil, RecoilSpring } from './core/recoil';
import { Weapon, type Reload } from './core/weapon';
import type { FireMode, WeaponSpec } from './data/weapons';
import type { Gun } from './weapons/kit';
import { sfx } from './audio';
import { Arms } from './actors/arms';
import { loadBodies } from './actors/body';

const $ = (id: string) => document.getElementById(id)!;
const D2R = Math.PI / 180, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, smooth = THREE.MathUtils.smoothstep;
const EYE = 1.62;
interface Bullet { p: THREE.Vector3; v: THREE.Vector3; t: number; o: THREE.Vector3 }
interface Target { g: THREE.Group; plate: THREE.Mesh; d: number; w: number; h: number; swing: number; vel: number; cy: number }

export class Range {
  readonly world = new THREE.Scene(); readonly viewScene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(70, 1, .1, 4000); readonly viewCam = new THREE.PerspectiveCamera(55, 1, .01, 10);
  private gun!: Gun; private spec!: WeaponSpec; private weapon!: Weapon; private rig = new THREE.Group(); private sway = new THREE.Group();
  private yaw = 0; private pitch = 0; private kick!: RecoilSpring; private back = 0; private roll = 0;
  private ads = 0; private keys = new Set<string>(); private aim = false; private bullets: Bullet[] = []; private targets: Target[] = [];
  private zero = 0;
  private recoil = 0; // m/s，決定槍身後退量
  private boltT = 9; private ejectT = 0; private pumpT = 0; private flash: THREE.Mesh; private flashT = 0; private light = new THREE.PointLight(0xffb066, 0, 12); private wlight = new THREE.PointLight(0xffb066, 0, 25);
  private puffs: { m: THREE.Mesh; t: number; v: number }[] = []; private shells: { g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; t: number }[] = [];
  private marks: THREE.Mesh[] = []; private markI = 0; private puffI = 0; private shellI = 0; private time = 0; private look = new THREE.Vector2(); private wasOptic = true; private scoped = false;
  private arms: Arms | null = null;
  active = false; locked = false;

  constructor(r: THREE.WebGLRenderer) {
    this.cam.rotation.order = 'YXZ'; this.buildWorld(r); loadBodies().then(() => { this.arms = new Arms(r, import.meta.env.DEV && location.search.includes('low') ? 512 : 2048); if (this.active) this.arms.equip(this.gun); });
    this.viewScene.add(this.rig, new THREE.HemisphereLight(0xe6e4dc, 0x7a6c50, 1.9)); this.rig.add(this.sway);
    const sun = new THREE.DirectionalLight(0xffdcb0, 4.2); sun.position.set(-3, 4, 3.2); this.viewScene.add(sun);
    this.sway.add(this.light); this.world.add(this.wlight);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(.5, .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, s: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u; uniform float a,s; void main(){ float r=length(u), t=atan(u.y,u.x)+s; float k=.32+.22*pow(abs(cos(t*2.5)),6.)+.1*sin(t*9.+s*7.); float c=smoothstep(k,0.,r); gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(1.,.93,.75),c)*c*3.5*a+vec3(1.,.4,.1)*exp(-r*5.)*.5*a,1.); }' }));
    this.viewScene.add(this.flash);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, c: { value: new THREE.Color(0xa08f6c) }, s: { value: Math.random() * 9 } },
        vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 u; uniform float a,s; uniform vec3 c; void main(){ float r=length(u)+.18*sin(u.x*5.+s)*cos(u.y*6.-s); gl_FragColor=vec4(c,smoothstep(.85,.1,r)*a); }' }));
      m.visible = false; this.world.add(m); this.puffs.push({ m, t: 9, v: 0 });
      const g = new THREE.Group(); g.visible = false; this.world.add(g); this.shells.push({ g, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 9 });
    }
    const mg = new THREE.CircleGeometry(.017, 12), mm = new THREE.MeshStandardMaterial({ color: 0x55575a, roughness: .4, metalness: .8, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(mg, mm); m.visible = false; this.marks.push(m); }
    addEventListener('keydown', e => { if (!this.active) return; this.keys.add(e.code); if (!this.locked || e.repeat) return;
      if (e.code === 'KeyR') this.on(this.weapon.startReload()); if (e.code === 'KeyB') this.on(this.weapon.cycleMode()); if (e.code === 'KeyT' && this.gun.options.optic) this.gun.pose.optic = !this.gun.pose.optic; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.weapon?.trigger(false); });
    addEventListener('mousemove', e => { if (!this.locked) return; const s = .0021 * this.cam.fov / 70; this.yaw -= e.movementX * s; this.pitch = clamp(this.pitch - e.movementY * s, -1.4, 1.4); this.look.x += e.movementX; this.look.y += e.movementY; });
    addEventListener('mousedown', e => { if (!this.locked) return; if (e.button === 0) this.weapon.trigger(true); if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', e => { if (e.button === 0) this.weapon?.trigger(false); if (e.button === 2) this.aim = false; });
    addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
  }
  /** 展示間與試射場共用的射擊模式 */
  get mode() { return this.weapon.mode; }
  enter(gun: Gun, mode: FireMode) {
    const S = gun.spec; this.gun = gun; this.spec = S; this.zero = zeroAngle(S.zero, S.sightHeight, S.muzzleVelocity, S.bcG7); this.recoil = freeRecoil(S).velocity;
    for (const s of this.shells) { const c = gun.round(false); c.scale.setScalar(.001); c.position.x = -S.casing / 2000; s.g.clear(); s.g.add(c); s.g.visible = false; }
    this.bullets = []; this.ads = 0; $('log').hidden = true; for (const m of ['semi', 'auto'] as const) $(`hud-${m}`).hidden = !S.modes.includes(m); $('hud-key').hidden = S.modes.length < 2;
    $('keys').textContent = ['左鍵射擊', '右鍵瞄準', 'R 換彈', ...(S.modes.length > 1 ? ['B 切換單發／全自動'] : []), ...(gun.options.optic ? ['T 切換瞄具'] : []), 'Shift 屏息', 'WASD 移動'].join('　');
    this.active = true; this.weapon = new Weapon(S); this.weapon.mode = S.modes.includes(mode) ? mode : S.modes[0]; this.ejectT = this.pumpT = 0; this.boltT = 9; this.kick = new RecoilSpring(S); this.wasOptic = this.gun.pose.optic; this.yaw = this.pitch = 0; this.cam.position.set(0, EYE, 0); this.sway.add(this.gun.root); this.gun.root.position.set(0, 0, 0); this.gun.root.rotation.set(0, Math.PI / 2, 0); this.arms?.equip(gun); Object.assign(this.gun.pose, { explode: 0, collapsed: 0, cover: 0, bolt: 0, lid: 0 }); this.hud(); }
  exit() { $('scope').toggleAttribute('hidden', true); this.active = false; this.locked = false; this.aim = false; this.weapon.trigger(false); this.gun.root.removeFromParent(); this.arms?.root.removeFromParent(); Object.assign(this.gun.pose, { bolt: 0, mag: 0, cover: 0, trigger: 0, lid: 0, magVisible: true, rounds: 2, charge: 0, optic: this.wasOptic }); }

  private buildWorld(r: THREE.WebGLRenderer) {
    const w = this.world, sunDir = new THREE.Vector3(-.55, .42, .5).normalize();
    const sky = new Sky(); sky.scale.setScalar(3500); const u = sky.material.uniforms; u.rayleigh.value = 1.6; u.mieCoefficient.value = .02; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(sunDir);
    const es = new THREE.Scene(); es.add(sky); const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(es, 0, 1, 5000).texture; pm.dispose();
    w.add(sky); w.environment = env; w.environmentIntensity = .3; this.viewScene.environment = env; this.viewScene.environmentIntensity = .2; w.fog = new THREE.FogExp2(0xb4b8b4, .0018);
    const sun = new THREE.DirectionalLight(0xffdcb0, 5); sun.position.copy(sunDir).multiplyScalar(60); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 40, bottom: -40, far: 160 }); sun.target.position.set(0, 0, -20); w.add(sun, sun.target);
    // 地形：射擊線平坦，兩側與後方為擋彈坡
    const g = new THREE.PlaneGeometry(700, 1000, 140, 200); g.rotateX(-Math.PI / 2); g.translate(0, 0, -400); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * .05 + z * .021) * Math.cos(z * .043 - x * .017) + .5 * Math.sin(x * .13) * Math.cos(z * .11);
      p.setY(i, smooth(Math.abs(x), 22, 60) * (9 + n * 5) + smooth(-z, 515, 600) * (34 + n * 9) + (n * .06) * smooth(-z, 8, 40)); } g.computeVertexNormals();
    const gm = new THREE.MeshStandardMaterial({ color: 0x7c7350, roughness: 1 });
    gm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.3);return fract((p.x+p.y)*p.x*7.);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\nfloat a=n(vW.xz*.06)*.6+n(vW.xz*.4)*.4, b=n(vW.xz*3.)*.6+n(vW.xz*14.)*.4; float k=smoothstep(.42,.62,a+(b-.5)*.3); diffuseColor.rgb=mix(vec3(.30,.235,.15),vec3(.17,.19,.075),k)*(.65+b*.7);`); };
    const ground = new THREE.Mesh(g, gm); ground.receiveShadow = true; w.add(ground);
    const conc = new THREE.MeshStandardMaterial({ color: 0x8b8a84, roughness: .92 }), wood = new THREE.MeshStandardMaterial({ color: 0x5b4630, roughness: .9 });
    const bx = (x: number, y: number, z: number, a: number, b: number, c: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; w.add(o); return o; };
    bx(0, .02, .5, 10, .08, 6, conc); bx(-3.3, .45, -2.2, 3, .9, .3, conc); bx(3.3, .45, -2.2, 3, .9, .3, conc);
    // 草叢
    const blade = new THREE.BufferGeometry(), bp: number[] = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, x = Math.cos(a) * .05, z = Math.sin(a) * .05, q = .3 + (i % 3) * .1; bp.push(x - .008, 0, z, x + .008, 0, z, x * 2.4, q, z * 2.4); } blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(bp.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const N = 6000, grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: 0x8a8450, roughness: 1, side: THREE.DoubleSide }), N), o3 = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < N; i++) { const z = -4 - Math.pow(Math.random(), 1.8) * 90; o3.position.set((Math.random() - .5) * 44, 0, z); o3.rotation.y = Math.random() * 6; o3.scale.setScalar(.5 + Math.random() * .7); o3.updateMatrix(); grass.setMatrixAt(i, o3.matrix); grass.setColorAt(i, col.setHSL(.13 + Math.random() * .06, .35, .45 + Math.random() * .3)); } w.add(grass);
    // 鋼靶
    const paint = () => new THREE.MeshStandardMaterial({ color: 0xe9e6da, roughness: .55, metalness: .2 });
    for (const [d, x] of [[25, -3.5], [50, 2.6], [100, -5], [200, 6], [300, -9], [500, 9]] as const) {
      const wd = .46, h = d >= 200 ? 1 : .76, s = new THREE.Shape([[-.23, 0], [.23, 0], [.23, h - .28], [.15, h - .18], [.08, h - .18], [.08, h], [-.08, h], [-.08, h - .18], [-.15, h - .18], [-.23, h - .28]].map(a => new THREE.Vector2(a[0], a[1] - h)));
      const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }), paint()); plate.castShadow = true;
      const grp = new THREE.Group(), top = 1.65; plate.position.y = top; grp.position.set(x, 0, -d); grp.add(plate); w.add(grp);
      for (const q of [-1, 1]) bx(x + q * .42, .95, -d - .06, .06, 1.9, .06, wood); bx(x, 1.86, -d - .06, .95, .06, .06, wood);
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d')!; q.fillStyle = '#c8321e'; q.fillRect(0, 0, 256, 128); q.fillStyle = '#fff'; q.font = '700 104px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(d), 128, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const k = 1 + d / 130, b = new THREE.Mesh(new THREE.PlaneGeometry(.8 * k, .4 * k), new THREE.MeshStandardMaterial({ map: t, roughness: .8 })); b.position.set(x + .8 + .4 * k, .1 + .2 * k, -d); w.add(b);
      this.targets.push({ g: grp, plate, d, w: wd, h, swing: 0, vel: 0, cy: top - h / 2 });
    }
  }
  private on(evs: string[]) { for (const e of evs) { if (e === 'fire') this.fire(); if (e === 'dry') sfx.click(0, 2600, .35); if (e === 'boltLock' && this.spec.holdOpen) sfx.click(.05, 1800, .4); if (e === 'mode') sfx.click(0, 4200, .35);
      if (e === 'shell') { sfx.click(0, 1500, .4); sfx.slide(.02); }
      if (e === 'reloadStart' && !this.spec.shellReload) { const r = this.weapon.reload!; if (this.spec.openBolt) { sfx.clack(r.dur * .13); sfx.clack(r.dur * .84); } sfx.click(r.dur * .16, 2400); sfx.slide(r.dur * .18); sfx.slide(r.dur * .5); sfx.clack(r.dur * .62); if (r.empty) { if (!this.spec.holdOpen) sfx.slide(r.dur * (this.spec.boltFirst ? .03 : .74)); sfx.clack(r.dur * .86); } } } if (evs.length) this.hud(); }
  private fire() {
    const S = this.spec;
    const hip = 1 - this.ads, still = this.keys.has('ShiftLeft') ? .8 : 1;
    const spread = S.moa / 60 / 2 * D2R + hip * .018 * (1 + this.kick.heat * .6), a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * spread;
    const dir = (a: number, q: number) => new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q + this.zero, -1).normalize().applyQuaternion(this.cam.quaternion).multiplyScalar(S.muzzleVelocity * (S.pellets ? .97 + Math.random() * .06 : 1));
    const from = new THREE.Vector3(0, -S.sightHeight, -.6).applyQuaternion(this.cam.quaternion).add(this.cam.position);
    for (let i = 0; i < (S.pellets?.n ?? 1); i++) this.bullets.push({ p: from.clone(), v: i ? dir(Math.random() * 6.283, Math.sqrt(Math.random()) * spread) : dir(a, q), t: 0, o: this.cam.position.clone() });
    this.kick.shot((ADS_CONTROL + hip * .25) * still, Math.random()); this.back = Math.min(this.back + .013 * this.recoil, .05); this.roll += (Math.random() - .5) * .035;
    this.boltT = 0; this.gun.pose.cover = 1; this.flashT = .035; (this.flash.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 6; this.flash.scale.setScalar((.6 + Math.random() * .5) * this.gun.view.flash);
    sfx.shot(S.boom ?? (S.stocked ? 1 : .55)); this.ejectT = S.pump ? .34 : 1e-6; if (S.pump) { sfx.slide(.24); sfx.clack(.32); sfx.slide(.42); sfx.clack(.52); }
  }
  private eject() {
    sfx.casing();
    const s = this.shells[this.shellI++ % this.shells.length]; this.gun.port.getWorldPosition(s.g.position); s.g.quaternion.copy(this.cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)); s.g.visible = true; s.t = 0;
    s.v.set(2.4 + Math.random() * .8, 1.3 + Math.random() * .7, .7 + Math.random() * .5).applyQuaternion(this.cam.quaternion); s.w.set(Math.random() * 14 - 7, 22 + Math.random() * 12, Math.random() * 14 - 7);
  }
  private puff(p: THREE.Vector3, c: number, size: number, v = .6) { const f = this.puffs[this.puffI++ % this.puffs.length]; f.m.position.copy(p); f.t = 0; f.v = v; f.m.userData.s = size; ((f.m.material as THREE.ShaderMaterial).uniforms.c.value as THREE.Color).set(c); f.m.visible = true; }
  private fly(b: Bullet, dt: number) {
    const p0 = b.p.clone(); step(b.p, b.v, this.spec.bcG7, dt); b.t += dt;
    for (const t of this.targets) { const z = -t.d + .012; if (p0.z > z && b.p.z <= z) { const k = (p0.z - z) / (p0.z - b.p.z), x = p0.x + (b.p.x - p0.x) * k - t.g.position.x, y = p0.y + (b.p.y - p0.y) * k, rel = y - (t.cy + t.h / 2);
        if (rel <= 0 && rel >= -t.h && Math.abs(x) <= (rel > -.18 ? .08 : t.w / 2)) { this.hitTarget(t, x, rel, y, b); return false; } } }
    const gy = b.p.z < -515 ? THREE.MathUtils.smoothstep(-b.p.z, 515, 600) * 34 : Math.abs(b.p.x) > 22 ? smooth(Math.abs(b.p.x), 22, 60) * 9 : 0;
    if (b.p.y <= gy) { this.puff(b.p, 0xa08f6c, .5 + b.p.distanceTo(b.o) * .006, 1.4); return false; }
    return b.t < 5 && b.p.z > -900;
  }
  private hitTarget(t: Target, x: number, rel: number, y: number, b: Bullet) {
    const S = this.spec;
    const v = b.v.length(), mass = S.pellets?.mass ?? S.bulletMass; t.vel += (S.pellets ? .02 : .12) + mass * v * .28; sfx.ping(t.d);
    const m = this.marks[this.markI++ % this.marks.length]; t.plate.add(m); m.position.set(x, rel, .014); m.visible = true; m.scale.setScalar(1 + t.d / 150);
    this.puff(new THREE.Vector3(x + t.g.position.x, y, -t.d + .1), 0xc9c6ba, .25 + t.d * .003, .3);
    const h = $('hit'); h.style.transition = 'none'; h.style.opacity = '1'; requestAnimationFrame(() => { h.style.transition = 'opacity .35s'; h.style.opacity = '0'; });
    const rows = [['命中距離', `${t.d} m`], ['飛行時間', `${b.t.toFixed(3)} s`], ['存速', `${Math.round(v)} m/s`], ['動能', `${Math.round(.5 * mass * v * v)} J${S.pellets ? '（單顆）' : ''}`]];
    $('log').replaceChildren(...rows.flatMap(([a, c]) => { const d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = c; return [d, e]; })); $('log').hidden = false;
  }
  private hud() { const w = this.weapon; $('rounds').textContent = w.chambered && w.mag === this.spec.magSize ? `${w.mag}+1` : String(w.rounds); $('reserve').textContent = `備彈 ${w.reserve}`; $('state').textContent = w.reload ? '換彈中' : ''; for (const m of ['semi', 'auto']) $(`hud-${m}`).classList.toggle('on', w.mode === m); }

  update(dt: number) {
    this.time += dt; const g = this.gun, pose = g.pose, w = this.weapon;
    const k = this.keys, sp = 2.2 * dt, f = +k.has('KeyW') - +k.has('KeyS'), s = +k.has('KeyD') - +k.has('KeyA'), mv = this.locked && (f || s) ? 1 : 0;
    if (mv) { const c = Math.cos(this.yaw), n = Math.sin(this.yaw); this.cam.position.x = clamp(this.cam.position.x + (s * c - f * n) * sp, -4.5, 4.5); this.cam.position.z = clamp(this.cam.position.z + (-s * n - f * c) * sp, -1.7, 3); }
    this.ads = clamp(this.ads + (this.aim && !w.reload ? 1 : -1) * dt / .22, 0, 1); const a = smooth(this.ads, 0, 1);
    // 後座：彈簧回復
    this.kick.update(dt); this.back = damp(this.back, 0, 13, dt); this.roll = damp(this.roll, 0, 9, dt);
    const hold = k.has('ShiftLeft') ? .15 : 1, br = .0011 * hold;
    this.cam.rotation.set(this.pitch + this.kick.y + Math.sin(this.time * 1.5) * br, this.yaw + this.kick.x + Math.cos(this.time * .9) * br * .8, 0);
    this.cam.position.y = EYE + Math.sin(this.time * 9) * .012 * mv; const zoom = this.spec.scope && a > .92; this.cam.fov = zoom ? 2 * Math.atan(Math.tan(23 * D2R) / this.spec.scope!) / D2R : 70 - a * 24; $('scope').toggleAttribute('hidden', !zoom); this.scoped = !!zoom; this.cam.updateProjectionMatrix(); this.viewCam.fov = 52 - a * 14; this.viewCam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    this.rig.position.copy(this.cam.position); this.rig.quaternion.copy(this.cam.quaternion); this.viewCam.position.copy(this.cam.position); this.viewCam.quaternion.copy(this.cam.quaternion);
    this.on(w.update(this.locked ? dt : 0)); // 相機更新後才擊發，子彈才會朝這一幀的瞄準方向
    // 槍身位置：腰射與瞄準之間內插；瞄準時瞄線對齊畫面中心
    const eyeX = g.view.eye(pose), hip = g.view.hip, inv = 1 - a; this.look.multiplyScalar(Math.exp(-12 * dt)); const lx = clamp(this.look.x * .0004, -.03, .03), ly = clamp(this.look.y * .0004, -.03, .03);
    if (this.ejectT > 0 && (this.ejectT -= dt) <= 0) this.eject();
    const r = w.reload, rt = r ? r.t / r.dur : 0, rl = r ? smooth(rt, 0, .14) * (1 - smooth(rt, .86, 1)) : 0;
    this.sway.position.set(inv * (hip[0] + Math.cos(this.time * 4.5) * .004 * mv) - rl * .02, -this.spec.sightHeight - inv * (hip[1] + Math.sin(this.time * 9) * .003 * mv) + rl * .03, eyeX - inv * hip[2] + this.back * (1 - a * .45) - rl * .02);
    this.sway.rotation.set(this.back * (inv * 1.1 + g.view.flip * 1.6) + rl * .28 - ly * inv, inv * .03 - lx * inv + rl * .18, this.roll * inv - rl * .42 - inv * .02);
    // 零件動作
    this.boltT += dt; const cyc = this.boltT / .062; pose.bolt = w.boltLocked && this.spec.holdOpen && cyc > .45 ? .94 : cyc < 1 ? Math.sin(Math.PI * Math.min(cyc, 1)) : 0; // 換彈後手動上膛的槍，由下一行處理
    if (r?.empty) pose.bolt = this.spec.boltFirst ? smooth(rt, .02, .12) * (1 - smooth(rt, .86, .875)) : this.spec.holdOpen ? .94 * (1 - smooth(rt, .855, .875)) : smooth(rt, .73, .82) * (1 - smooth(rt, .85, .875)); pose.charge = r?.empty && !this.spec.holdOpen ? pose.bolt : 0; pose.trigger = k && (w as unknown as { held: boolean }).held ? 1 : 0; pose.mode = { safe: 0, semi: 1, auto: 2 }[w.mode];
    pose.mag = r ? smooth(rt, .15, .32) * (1 - smooth(rt, .45, .64)) : 0; pose.magVisible = !(r && rt > .34 && rt < .44); pose.rounds = r && rt > .4 ? 2 : Math.min(w.mag, 2);
    this.special(dt, r, rt, cyc); g.update();
    if (this.arms) { this.rig.updateMatrixWorld(true); this.arms.update(g.root.worldToLocal(this.viewCam.position.clone()), r ? rt : -1, !!r?.empty); }
    // 槍口焰
    this.flashT -= dt; const fa = this.flashT > 0 ? 1 : 0; this.viewScene.updateMatrixWorld(); g.muzzle.getWorldPosition(this.flash.position); this.flash.quaternion.copy(this.cam.quaternion); (this.flash.material as THREE.ShaderMaterial).uniforms.a.value = fa * (1 - a * .45); this.light.position.copy(this.sway.worldToLocal(this.flash.position.clone())); this.light.intensity = fa * .7; this.wlight.position.copy(this.flash.position); this.wlight.intensity = fa * 14;
    const n = Math.max(1, Math.ceil(dt / .002)); this.bullets = this.bullets.filter(b => { for (let i = 0; i < n; i++) if (!this.fly(b, dt / n)) return false; return true; });
    for (const t of this.targets) { t.vel += (-t.swing * 40 - t.vel * 1.6) * dt; t.swing += t.vel * dt; t.plate.rotation.x = t.swing; }
    for (const p of this.puffs) { p.t += dt; if (p.t > .9) { p.m.visible = false; continue; } p.m.quaternion.copy(this.cam.quaternion); p.m.position.y += p.v * dt * (1 - p.t); p.m.scale.setScalar(p.m.userData.s * (1 + p.t * 2.2)); (p.m.material as THREE.ShaderMaterial).uniforms.a.value = .7 * (1 - p.t / .9); }
    for (const c of this.shells) { if (!c.g.visible) continue; c.t += dt; if (c.t > 20) { c.g.visible = false; continue; } if (c.v.lengthSq() < .001) continue; c.v.y -= 9.81 * dt; c.g.position.addScaledVector(c.v, dt); const ang = c.w.length() * dt; c.g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(c.w.clone().normalize(), ang));
      if (c.g.position.y < .065) { c.g.position.y = .065; c.v.y *= -.32; c.v.x *= .5; c.v.z *= .5; c.w.multiplyScalar(.4); if (Math.abs(c.v.y) < .35) { c.v.set(0, 0, 0); c.g.rotation.set(0, Math.random() * 6, 0); } } }
    $('cross').style.opacity = String(1 - smooth(this.ads, .1, .5)); $('cross').style.setProperty('--g', `${14 + this.kick.heat * 12 + mv * 5}px`);
  }
  /** 開膛待擊與泵動槍的動作，覆寫一般閉膛槍的槍機姿態 */
  private special(dt: number, r: Reload | null, rt: number, cyc: number) {
    const S = this.spec, pose = this.gun.pose, w = this.weapon;
    if (S.openBolt) {
      const ready = w.mag > 0 ? 1 : 0;
      pose.bolt = cyc < 1 ? 1 - Math.sin(Math.PI * cyc) * (ready || cyc < .5 ? 1 : 0) : ready; if (!ready && cyc >= .5) pose.bolt = 0; pose.charge = 0;
      if (r) { pose.lid = smooth(rt, .1, .17) * (1 - smooth(rt, .78, .85)); pose.mag = smooth(rt, .2, .34) * (1 - smooth(rt, .5, .66)); pose.magVisible = !(rt > .36 && rt < .48); pose.rounds = r.empty && rt < .45 ? 0 : 200;
        if (r.empty) { pose.charge = smooth(rt, .88, .93) * (1 - smooth(rt, .94, .98)); pose.bolt = smooth(rt, .88, .93); } } else { pose.lid = 0; pose.rounds = w.mag; }
    }
    if (S.pump) {
      this.pumpT = r?.empty && r.t > r.dur - .5 ? r.t - (r.dur - .5) : this.boltT > .2 ? this.boltT - .2 : 0;
      if (r?.empty && r.t - dt <= r.dur - .5 && r.t > r.dur - .5) { sfx.slide(); sfx.clack(.1); sfx.slide(.2); sfx.clack(.32); }
      const p = this.pumpT; pose.bolt = smooth(p, 0, .15) * (1 - smooth(p, .2, .38)); pose.charge = 0;
      const q = S.shellReload!, i = r ? (r.t - q.start) / q.each : -1; pose.magVisible = i > 0 && i < (r?.n ?? 0); pose.mag = pose.magVisible ? i % 1 : 0;
    }
  }
  render(r: THREE.WebGLRenderer) { r.autoClear = false; r.clear(); r.render(this.world, this.cam); if (!this.scoped) { r.clearDepth(); r.render(this.viewScene, this.viewCam); } r.autoClear = true; }
  resize(a: number) { this.cam.aspect = this.viewCam.aspect = a; this.cam.updateProjectionMatrix(); this.viewCam.updateProjectionMatrix(); }
}
