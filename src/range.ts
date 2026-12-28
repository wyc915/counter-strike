import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import type { Armory } from './armory';
import { sfx } from './audio';
import type { Rack } from './core/rack';
import { Weapon } from './core/weapon';
import type { FireMode } from './data/weapons';
import { type Bullet, clamp, Shooter } from './shooter';
import type { Gun } from './weapons/kit';

const $ = (id: string) => document.getElementById(id)!, smooth = THREE.MathUtils.smoothstep, EYE = 1.62;
interface Target { g: THREE.Group; plate: THREE.Mesh; d: number; w: number; h: number; swing: number; vel: number; cy: number }

/** 試射場：25–500 m 鋼靶 */
export class Range extends Shooter {
  private targets: Target[] = [];
  /** 每把槍各自保留彈匣與射擊模式 */
  private mags = new Map<string, Weapon>(); private swapT = 0; private next = ''; private wheelT = -1e9;
  constructor(r: THREE.WebGLRenderer, private guns: Armory, private rack: Rack) {
    super(r); this.buildWorld(r);
    addEventListener('wheel', e => { if (!this.active || !this.locked || !e.deltaY || e.timeStamp - this.wheelT < 130) return; this.wheelT = e.timeStamp; this.pick(rack.step(this.next || this.id, Math.sign(e.deltaY))); }, { passive: true });
    addEventListener('keydown', e => { if (!this.active || !this.locked) return; if (e.code === 'Tab') { e.preventDefault(); document.exitPointerLock(); } const n = /^Digit([1-6])$/.exec(e.code); if (n && !e.repeat) this.pick(rack.key(this.next || this.id, +n[1] - 1)); });
  }
  get id() { return this.spec.id; }
  protected get armed() { return this.swapT <= 0; }
  /** 換槍：先放下手上的槍，放到底時換成新的再舉起 */
  pick(id: string) {
    if (id === (this.next || this.id)) return; this.weapon.trigger(false); this.weapon.reload = null; this.rack.use(id); this.next = id === this.id ? '' : id;
    if (this.next && this.swapT < .25) this.swapT = .5; sfx.rustle(0, 2); sfx.click(.05, 1700, .3); this.shelf(id);
  }
  private take(id: string) { let w = this.mags.get(id); if (!w) this.mags.set(id, w = new Weapon(this.guns.get(id).spec)); this.equip(this.guns.get(id), w); }
  /** 右側槍架：目前種類列出全部槍名，其餘只列種類 */
  private shelf(id: string) {
    const at = this.rack.group(id), el = (t: string, c: string, x = '') => { const e = document.createElement(t); e.className = c; e.textContent = x; return e; };
    $('shelf').replaceChildren(...this.rack.groups.map((g, i) => { const li = el('li', i === at ? 'on' : ''); li.append(...(i === at ? g.guns.map(s => el('span', s.id === id ? 'cur' : '', s.name)) : [el('span', '', g.kind)]), el('kbd', '', String(i + 1))); return li; }));
    for (const b of document.querySelectorAll<HTMLElement>('#locker [data-gun]')) b.setAttribute('aria-pressed', String(b.dataset.gun === id));
  }
  protected equip(gun: Gun, w: Weapon) { super.equip(gun, w); $('keys').textContent = `滾輪、1–6 換槍　Tab 選槍與離開　${$('keys').textContent}`; }
  protected hud() { this.weapon.reserve = 999; super.hud(); $('reserve').textContent = '備彈不限'; }
  enter(gun: Gun, mode: FireMode) { const w = new Weapon(gun.spec), id = gun.spec.id; if (gun.spec.modes.includes(mode)) w.mode = mode; this.mags.clear(); this.mags.set(id, w); this.swapT = this.lower = 0; this.next = ''; this.rack.use(id); this.shelf(id); this.bullets = []; $('log').hidden = true; this.yaw = this.pitch = 0; this.cam.position.set(0, EYE, 0); this.equip(gun, w); }
  protected move(dt: number) {
    if (this.swapT > 0) { this.swapT -= dt; if (this.next && this.swapT <= .25) { const n = this.next; this.next = ''; this.take(n); } }
    this.lower = THREE.MathUtils.damp(this.lower, this.swapT > 0 ? 1.8 : 0, 12, dt);
    const k = this.keys, sp = 2.2 * dt, f = +k.has('KeyW') - +k.has('KeyS'), s = +k.has('KeyD') - +k.has('KeyA'), mv = this.locked && (f || s) ? 1 : 0, p = this.cam.position;
    if (mv) { const c = Math.cos(this.yaw), n = Math.sin(this.yaw); p.x = clamp(p.x + (s * c - f * n) * sp, -4.5, 4.5); p.z = clamp(p.z + (-s * n - f * c) * sp, -1.7, 3); }
    p.y = EYE + Math.sin(this.time * 9) * .012 * mv; for (const t of this.targets) { t.vel += (-t.swing * 40 - t.vel * 1.6) * dt; t.swing += t.vel * dt; t.plate.rotation.x = t.swing; } return mv;
  }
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
  protected collide(b: Bullet, p0: THREE.Vector3) {
    for (const t of this.targets) { const z = -t.d + .012; if (p0.z > z && b.p.z <= z) { const k = (p0.z - z) / (p0.z - b.p.z), x = p0.x + (b.p.x - p0.x) * k - t.g.position.x, y = p0.y + (b.p.y - p0.y) * k, rel = y - (t.cy + t.h / 2);
        if (rel <= 0 && rel >= -t.h && Math.abs(x) <= (rel > -.18 ? .08 : t.w / 2)) { this.hitTarget(t, x, rel, y, b); return true; } } }
    const gy = b.p.z < -515 ? THREE.MathUtils.smoothstep(-b.p.z, 515, 600) * 34 : Math.abs(b.p.x) > 22 ? smooth(Math.abs(b.p.x), 22, 60) * 9 : 0;
    if (b.p.y <= gy) { this.puff(b.p, 0xa08f6c, .5 + b.p.distanceTo(b.o) * .006, 1.4); return true; }
    return b.p.z < -900;
  }
  private hitTarget(t: Target, x: number, rel: number, y: number, b: Bullet) {
    const v = b.v.length(), mass = b.mass; t.vel += (b.pellet ? .02 : .12) + mass * v * .28; sfx.ping(t.d);
    const m = this.marks[this.markI++ % this.marks.length]; t.plate.add(m); m.position.set(x, rel, .014); m.visible = true; m.scale.setScalar(1 + t.d / 150);
    this.puff(new THREE.Vector3(x + t.g.position.x, y, -t.d + .1), 0xc9c6ba, .25 + t.d * .003, .3); this.chip(new THREE.Vector3(x + t.g.position.x, y, -t.d + .03), b.v, new THREE.Vector3(0, 0, 1), 14, true);
    const h = $('hit'); h.style.transition = 'none'; h.style.opacity = '1'; requestAnimationFrame(() => { h.style.transition = 'opacity .35s'; h.style.opacity = '0'; });
    const rows = [['命中距離', `${t.d} m`], ['飛行時間', `${b.t.toFixed(3)} s`], ['命中速度', `${Math.round(v)} m/s`], ['動能', `${Math.round(.5 * mass * v * v)} J${b.pellet ? '（單顆）' : ''}`]];
    $('log').replaceChildren(...rows.flatMap(([a, c]) => { const d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = c; return [d, e]; })); $('log').hidden = false;
  }
}
