import { tr } from './lang';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { Armory } from './armory';
import { listen, sfx } from './audio';
import type { Rack } from './core/rack';
import type { Player } from './core/sim';
import { store } from './store';
import { isSquad, SQUAD_IDS, type SquadId } from './core/squad';
import { REACH } from './core/melee';
import { Weapon } from './core/weapon';
import type { FireMode } from './data/weapons';
import { type Bullet, clamp, Shooter } from './shooter';
import type { Gun } from './weapons/kit';
import { Decals } from './world/effects';
import type { Creatures } from './world/creatures';
import { type Hard, Hall, HALL, LANE, MIRROR, RANGES, STAND } from './world/indoor';

const $ = (id: string) => document.getElementById(id)!, EYE = 1.62;
/** 鏡子前可以再走近的範圍（x），兩側是沙發與紙箱 */
const NOOK = [-.6, 2.5] as const;
/** 靶面高度、上緣離地、靶心離上緣（m） */
const PLATE = .76, TOP = 1.98, BULL = .47;
/** 各材質的彈痕：破口直徑（m）、邊緣顏色、揚塵與碎屑 */
const MARK: Record<Hard, { size: number; rim: [number, number, number]; dust: number; chips: number }> = {
  stone: { size: .15, rim: [1.9, 1.75, 1.5], dust: 0xa8a08c, chips: 8 }, wood: { size: .10, rim: [2.0, 1.35, .75], dust: 0x8a6a44, chips: 5 }, metal: { size: .075, rim: [2.0, 2.0, 2.05], dust: 0x77756e, chips: 14 }, soft: { size: .075, rim: [1.1, 1.05, .98], dust: 0x6e675a, chips: 2 },
};
/** 舊鏡面：略暗偏綠，邊緣水銀剝落、帶些灰塵 */
const GLASS = {
  name: 'mirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vP; void main() { vUv = textureMatrix * vec4(position, 1.); vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv; varying vec2 vP;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main() { vec2 e = vec2(${(MIRROR.w / 2).toFixed(3)}, ${(MIRROR.h / 2).toFixed(3)}) - abs(vP); float d = min(e.x, e.y), a = n(vP * 9.) * .6 + n(vP * 31.) * .4, rot = smoothstep(.05, -.02, d - a * .11 + .012), dust = n(vP * 3.) * n(vP * 60.) * .018;
      vec3 c = texture2DProj(tDiffuse, vUv).rgb * vec3(.90, .95, .91) + dust; gl_FragColor = vec4(mix(c, vec3(.020, .017, .012), rot * .9), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
interface Target { g: THREE.Group; plate: THREE.Mesh; d: number; w: number; h: number; swing: number; vel: number; cy: number }

/** 試射場：廢棄室內靶場，5–200 m 吊掛鋼靶排成一直線 */
export class Range extends Shooter {
  private targets: Target[] = []; readonly hall: Hall; private holes = new Decals(500, 2);
  /** 每把槍各自保留彈匣與射擊模式 */
  private mags = new Map<string, Weapon>(); private swapT = 0; private next = ''; private wheelT = -1e9;
  constructor(private renderer: THREE.WebGLRenderer, private guns: Armory, private rack: Rack) {
    super(renderer); this.hall = new Hall(renderer, this.world, this.viewScene); this.world.add(this.holes.root); this.ambient = .55; this.exposure = 1.35; this.casingFloor = .008;
    this.viewSun.position.set(.6, 5, 1.2); this.viewSun.color.set(0xffefd0); this.viewSun.intensity = 3.2; this.viewSky.color.set(0xe4dfce); this.viewSky.groundColor.set(0x6a6454); this.viewSky.intensity = 1.5; this.hang();
    addEventListener('wheel', e => { if (!this.active || !this.locked || !e.deltaY || e.timeStamp - this.wheelT < 130) return; this.wheelT = e.timeStamp; this.pick(rack.step(this.next || this.id, Math.sign(e.deltaY))); }, { passive: true });
    addEventListener('keydown', e => { if (!this.active || !this.locked) return; if (e.code === 'KeyC' && !e.repeat) this.nextLook(); if (e.code === 'KeyV' && !e.repeat) this.viewScene.visible = !this.viewScene.visible; if (e.code === 'Tab') { e.preventDefault(); document.exitPointerLock(); } const n = /^Digit([1-7])$/.exec(e.code); if (n && !e.repeat) this.pick(rack.key(this.next || this.id, +n[1] - 1)); });
  }
  // ── 身後的鏡子：鏡中的自己就是其他玩家看到的樣子 ──
  private mirror = new Reflector(new THREE.PlaneGeometry(MIRROR.w, MIRROR.h), { textureWidth: 1536, textureHeight: 864, multisample: 4, shader: GLASS }); private twin: Creatures | null = null; private shown = false; private tick = 0;
  private self: Player = { id: 'me', name: '', look: SQUAD_IDS[0], x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: 100, down: 0, help: 0, use: false, gun: '', sight: '', crouch: false, moving: 0, safe: 0, kills: 0, gone: false, med: 0 };
  /** 進場前決定外觀：沿用上次選的，沒選過就隨機 */
  cast() { const s = store.get('look'); this.want = ''; this.self.look = isSquad(s) ? s : SQUAD_IDS[Math.floor(Math.random() * SQUAD_IDS.length)]; this.worn(); }
  /** 外觀換好時通知選單 */
  worn = () => { /* 由選單設定 */ };
  protected get outfit() { return this.self.look; }
  /** 換成指定的外觀並記住；貼圖載好後鏡中才會換人 */
  wear(id: SquadId) { this.want = id; this.twin?.load(id).then(() => { if (this.want === id) { this.self.look = id; store.set('look', id); this.dress(); this.worn(); } }, () => { /* 載入失敗就維持原樣 */ }); }
  private nextLook() { const at = this.want || this.self.look; this.wear(SQUAD_IDS[(SQUAD_IDS.indexOf(at as SquadId) + 1) % SQUAD_IDS.length]); }
  private want = ''; get wearing() { return this.self.look; }
  /** 進場時呼叫；目前的外觀須已載入 */
  reflect(c: Creatures) {
    const m = this.mirror; if (!this.twin) {
      const t = this.twin = c.twin(), draw = m.onBeforeRender; t.root.visible = false; this.world.add(t.root, m); m.position.set(MIRROR.x, MIRROR.y + MIRROR.h / 2, MIRROR.z); m.rotation.y = Math.PI;
      m.onBeforeRender = (...a) => { t.root.visible = true; draw.apply(m, a); t.root.visible = false; }; // 自己只出現在鏡中，不會擋住第一人稱畫面
      // 影子在挑選要畫的物件之後才計算，這時才讓身體現身，畫面上就只有影子
      for (const l of this.hall.lamps) { const s = l.shadow, f = s.updateMatrices; s.updateMatrices = (...a: Parameters<typeof f>) => { t.root.visible = true; f.apply(s, a); }; }
    }
    this.twin.clear(); this.shown = true; this.tick = 1; this.pose(.016); const r = this.renderer, old = r.getRenderTarget(); r.setRenderTarget(m.getRenderTarget()); r.compile(this.world, this.cam); r.setRenderTarget(old); // 先編譯好，轉身時才不會卡
  }
  /** 槍枝狀態照連線的頻率更新，動作才與隊友畫面一致 */
  private pose(dt: number) {
    if (!this.shown || !this.twin) return; const q = this.self, p = this.cam.position; Object.assign(q, { x: p.x, z: p.z, yaw: this.yaw, pitch: this.pitch, gun: this.id, sight: this.gun.pose.optic }); if ((this.tick += dt) >= 1 / 15) { this.tick %= 1 / 15; q.load = this.weapon.load; } this.twin.team(dt, [q]);
  }
  protected onFire() { this.twin?.flash('me'); }
  update(dt: number) { super.update(dt); this.pose(dt); }
  render(r: THREE.WebGLRenderer) { if (this.twin) this.twin.root.visible = false; super.render(r); }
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
    $('shelf').replaceChildren(...this.rack.groups.map((g, i) => { const li = el('li', i === at ? 'on' : ''); li.append(...(i === at ? g.guns.map(s => el('span', s.id === id ? 'cur' : '', tr(s.name))) : [el('span', '', tr(g.kind))]), el('kbd', '', String(i + 1))); return li; }));
    for (const b of document.querySelectorAll<HTMLElement>('#locker [data-gun]')) b.setAttribute('aria-pressed', String(b.dataset.gun === id));
  }
  protected equip(gun: Gun, w: Weapon) { super.equip(gun, w); $('keys').textContent = `${tr('滾輪、1–7 換槍　Tab 選槍、選角色與離開　身後有鏡子：V 隱藏手上的槍、C 換角色')}　${$('keys').textContent}`; }
  protected hud() { this.weapon.reserve = 999; super.hud(); if (!this.spec.melee) $('reserve').textContent = tr('備彈不限'); }
  /** 球棒打到鋼靶以外的東西：悶響與一點塵土，不留彈孔 */
  protected smash() { const o = this.cam.position, d = new THREE.Vector3(0, 0, -REACH).applyQuaternion(this.cam.quaternion), i = this.hall.hit(o, o.clone().add(d)); if (!i) return; const at = o.clone().addScaledVector(d, i.k), M = MARK[i.kind]; sfx.thwack(at.x, at.z, i.kind !== 'soft'); this.puff(at.clone().addScaledVector(i.n, .05), M.dust, .14, .3); if (i.kind === 'metal') this.chip(at, d, i.n, 5, true); this.force.kick([.15, .05, .5, 1.0, -1.6, .8]); }
  enter(gun: Gun, mode: FireMode) { const w = new Weapon(gun.spec), id = gun.spec.id; if (gun.spec.modes.includes(mode)) w.mode = mode; this.mags.clear(); this.mags.set(id, w); this.swapT = this.lower = 0; this.next = ''; this.rack.use(id); this.shelf(id); this.bullets = []; $('log').hidden = true; this.yaw = this.pitch = 0; this.cam.position.set(STAND, EYE, 0); this.holes.clear(); sfx.room(true); this.equip(gun, w); }
  exit() { this.shown = false; this.viewScene.visible = true; super.exit(); sfx.room(false); }
  private walked = 0;
  protected move(dt: number) {
    listen(this.cam.position.x, this.cam.position.z, this.yaw); this.hall.update(dt);
    if (this.swapT > 0) { this.swapT -= dt; if (this.next && this.swapT <= .25) { const n = this.next; this.next = ''; this.take(n); } }
    this.lower = THREE.MathUtils.damp(this.lower, this.swapT > 0 ? 1.8 : 0, 12, dt);
    const k = this.keys, sp = 2.2 * dt, f = +k.has('KeyW') - +k.has('KeyS'), s = +k.has('KeyD') - +k.has('KeyA'), mv = this.locked && (f || s) ? 1 : 0, p = this.cam.position; this.self.moving = mv * 2.2;
    if (mv) { const c = Math.cos(this.yaw), n = Math.sin(this.yaw); const deep = p.z > 3.4, x = p.x + (s * c - f * n) * sp; p.x = deep ? clamp(x, NOOK[0], NOOK[1]) : clamp(x, -3.3, 3.3); p.z = clamp(p.z + (-s * n - f * c) * sp, -.35, p.x >= NOOK[0] && p.x <= NOOK[1] ? 4.2 : 3.4); }
    if (mv && (this.walked += sp) > 1.2) { this.walked = 0; sfx.step(p.x, p.z, 'boots', .8); }
    p.y = EYE + Math.sin(this.time * 9) * .012 * mv; for (const t of this.targets) { t.vel += (-t.swing * 40 - t.vel * 1.6) * dt; t.swing += t.vel * dt; t.plate.rotation.x = t.swing; } return mv;
  }
  /** 吊掛鋼靶：掛在天花板的靶軌上，全部位於同一條直線 */
  private hang() {
    const w = this.world, c = document.createElement('canvas'), K = 512 / .46; c.width = 512; c.height = Math.round(PLATE * K); const q = c.getContext('2d')!, by = BULL * K, rnd = Math.random;
    q.fillStyle = '#d9d4c2'; q.fillRect(0, 0, 512, c.height); for (const [r, f] of [[.17, '#24241f'], [.128, '#d9d4c2'], [.086, '#24241f'], [.044, '#b3281a']] as const) { q.fillStyle = f; q.beginPath(); q.arc(256, by, r * K, 0, 7); q.fill(); }
    for (let i = 0; i < 90; i++) { q.fillStyle = ['#6b3a1f', '#4a4844', '#8a5a34', '#55534e'][i % 4]; q.globalAlpha = .25 + rnd() * .5; q.beginPath(); q.ellipse(rnd() * 512, rnd() * c.height, 2 + rnd() * 9, 2 + rnd() * 7, rnd() * 3, 0, 7); q.fill(); } for (let i = 0; i < 16; i++) { const g = q.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, 'rgba(96,52,26,.5)'); g.addColorStop(rnd(), 'rgba(96,52,26,0)'); q.fillStyle = g; q.globalAlpha = .5; q.fillRect(rnd() * 512, 0, 4 + rnd() * 22, c.height); } q.globalAlpha = 1;
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1 / .46, 1 / PLATE); map.offset.set(.5, 1);
    const s = new THREE.Shape(([[-.23, 0], [.23, 0], [.23, PLATE - .28], [.15, PLATE - .18], [.08, PLATE - .18], [.08, PLATE], [-.08, PLATE], [-.08, PLATE - .18], [-.15, PLATE - .18], [-.23, PLATE - .28]]).map(a => new THREE.Vector2(a[0], a[1] - PLATE)));
    const face = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }), steel = new THREE.MeshStandardMaterial({ color: 0x5a5650, roughness: .6, metalness: .6 }), chain = new THREE.CylinderGeometry(.007, .007, HALL.h - .36 - TOP + .06, 6);
    for (const d of RANGES) {
      const l = Math.max(.75, this.hall.lit([LANE, 1.5, -d], [0, 0, 0])[0]), plate = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map, color: new THREE.Color(l, l * .97, l * .9), emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .12 + Math.min(.55, d * .005), roughness: .6, metalness: .1 })); plate.castShadow = plate.receiveShadow = true;
      const grp = new THREE.Group(); plate.position.y = TOP; grp.position.set(LANE, 0, -d); grp.add(plate); for (const k of [-1, 1]) { const o = new THREE.Mesh(chain, steel); o.position.set(k * .06, (TOP - .03 + HALL.h - .36) / 2, .006); grp.add(o); } const bar = new THREE.Mesh(new THREE.BoxGeometry(.46, .05, .10), steel); bar.position.set(0, HALL.h - .37, 0); grp.add(bar); w.add(grp); this.hall.solid(LANE, HALL.h - .37, -d, .46, .05, .10, 'metal'); for (const k of [-1, 1]) this.hall.solid(LANE + k * .06, (TOP + HALL.h - .36) / 2, -d + .006, .014, HALL.h - .36 - TOP, .014, 'metal');
      // 距離牌：吊在右側，愈遠愈大
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const p = cv.getContext('2d')!; p.fillStyle = '#d2a53a'; p.fillRect(0, 0, 256, 128); p.strokeStyle = '#1d1a12'; p.lineWidth = 8; p.strokeRect(8, 8, 240, 112); p.fillStyle = '#1d1a12'; p.font = '700 92px Arial'; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(String(d), 128, 69); p.fillStyle = '#6b3a1f'; for (let i = 0; i < 26; i++) { p.globalAlpha = .3 + rnd() * .4; p.fillRect(rnd() * 256, rnd() * 128, 2 + rnd() * 12, 2 + rnd() * 6); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const W = Math.min(1.5, .42 + d * .0075), b = new THREE.Mesh(new THREE.PlaneGeometry(W, W / 2), new THREE.MeshStandardMaterial({ map: t, color: new THREE.Color().setScalar(l), emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .14 + Math.min(.4, d * .004), roughness: .7 })); b.position.set(2.75, 2.62 - W / 4, -d); w.add(b); this.hall.solid(2.75, 2.62 - W / 4, -d, W, W / 2, .01, 'metal');
      for (const k of [-1, 1]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, HALL.h - 2.6, 5), steel); o.position.set(2.75 + k * W * .4, (HALL.h + 2.6) / 2, -d - .01); w.add(o); }
      this.targets.push({ g: grp, plate, d, w: .46, h: PLATE, swing: 0, vel: 0, cy: TOP - PLATE / 2 });
    }
  }
  protected collide(b: Bullet, p0: THREE.Vector3) {
    // 槍口可能已伸過桌面，第一步改從眼睛算起，貼著物件開槍才不會漏掉
    const from = p0.distanceTo(b.o) < .7 ? b.o : p0, i = this.hall.hit(from, b.p), lim = i?.k ?? 1;
    for (const t of this.targets) { const z = -t.d + .012; if (from.z > z && b.p.z <= z) { const k = (from.z - z) / (from.z - b.p.z), x = from.x + (b.p.x - from.x) * k - t.g.position.x, y = from.y + (b.p.y - from.y) * k, rel = y - (t.cy + t.h / 2);
        if (k <= lim && rel <= 0 && rel >= -t.h && Math.abs(x) <= (rel > -.18 ? .08 : t.w / 2)) { this.hitTarget(t, x, rel, y, b); return true; } } }
    if (!i) return false; const M = MARK[i.kind], at = from.clone().lerp(b.p, i.k), far = at.distanceTo(b.o), l = this.hall.lit(at.toArray(), [0, 0, 0])[0];
    this.puff(at.clone().addScaledVector(i.n, .05), M.dust, .3 + far * .004, .5); this.chip(at, b.v, i.n, M.chips, i.kind === 'metal'); if (i.kind === 'metal') sfx.ping(far);
    this.holes.hole(at, i.n, Math.min(i.thin * .95, M.size * (b.pellet ? .7 : b.mass > .03 ? 1.8 : 1) * (.85 + Math.random() * .3)), new THREE.Color(...M.rim).multiplyScalar(.45 + l * .55)); return true;
  }
  private hitTarget(t: Target, x: number, rel: number, y: number, b: Bullet) {
    const v = b.v.length(), mass = b.mass; t.vel += (b.pellet ? .02 : .12) + mass * v * .28; sfx.ping(t.d);
    const m = this.marks[this.markI++ % this.marks.length]; t.plate.add(m); m.position.set(x, rel, .014); m.visible = true; m.scale.setScalar(1 + t.d / 150);
    this.puff(new THREE.Vector3(x + t.g.position.x, y, -t.d + .1), 0xc9c6ba, .25 + t.d * .003, .3); this.chip(new THREE.Vector3(x + t.g.position.x, y, -t.d + .03), b.v, new THREE.Vector3(0, 0, 1), 14, true);
    const rows = [[tr('命中距離'), `${t.d} m`], [tr('偏離靶心'), `${(Math.hypot(x, rel + BULL) * 100).toFixed(1)} cm`], [tr('飛行時間'), `${b.t.toFixed(3)} s`], [tr('命中速度'), `${Math.round(v)} m/s`], [tr('動能'), `${Math.round(.5 * mass * v * v)} J${b.pellet ? tr('（單顆）') : ''}`]];
    $('log').replaceChildren(...rows.flatMap(([a, c]) => { const d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = c; return [d, e]; })); $('log').hidden = false;
  }
}
