import { SIGHT_NAME, type Sight, sightOf } from '../core/sights';
import { gap } from '../core/town';
import { tr } from '../lang';
import * as THREE from 'three';
import { type Mood, listen, sfx } from '../audio';
import { indoors } from '../core/rooms';
import { base, type Box, type City, depth, drag, ground, HALF_X, HALF_Z, makeCity, Nav, Solids, stand } from '../core/city';
import { EXIT_R, HEAL, MAX_HP, type Pickup, type Player, REVIVE, type Rules, Sim, type SimEvent, type Snapshot, ARMOR, wants } from '../core/sim';
import { BAT, REACH } from '../core/melee';
import { chambers, type Load, Weapon } from '../core/weapon';
import { able, axed } from '../core/limbs';
import { type Difficulty, MONSTERS, lookOf, type Part, voiceOf } from '../data/monsters';
import type { Link, Msg } from '../net';
import { type Bullet, clamp, Shooter, sound } from '../shooter';
import type { Gun } from '../weapons/kit';
import { CityView } from '../world/cityview';
import { type Hour, SUN } from '../world/daylight';
import { Blast, type Place } from '../fx';
import { Post } from '../render/post';
import { Creatures } from '../world/creatures';
import { AcidFx } from '../world/acid';
import { calm, ripple } from '../world/flow';
import { Splash } from '../world/water';
import { WATER } from '../core/land';
import { outside } from '../core/zone';
import { AMMO, COMPASS, RADIO, SOON, WAVES } from '../core/defend';
import { ZoneWall } from '../world/zonewall';
import { Decals, Items } from '../world/effects';
import { Hud, VEST_NAME } from './hud';
import { Camp } from './camp';
import { FACE, footing, guess, resolve, STRUCTURE, type Struck } from './impact';
import { MapView } from './map';

/** 這一步沒有打到東西 */ const FAR = 1e9;
const MOONLIT = new THREE.Color(.10, .13, .19), DAYLIT = new THREE.Color(.42, .42, .48), SUNLIT = new THREE.Color(2.6, 1.85, 1.15), damp = THREE.MathUtils.damp, STAND = 1.62, CROUCH = 1.02, /** 可帶的槍數，球棒另計 */ SLOTS = 4, TICK = 1 / 15, /** 使用急救箱的秒數 */ HEAL_T = 2, num = (v: unknown, a = -1e4, b = 1e4) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : 0, str = (v: unknown, n = 16) => typeof v === 'string' ? v.slice(0, n) : '';
/** 檢查其他玩家傳來的換彈狀態 */
function loadOf(v: unknown): Load { const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, r = Array.isArray(o.r) ? o.r : null, dur = r ? num(r[1], 0, 60) : 0; return { r: r && dur > .1 ? [num(r[0], 0, dur), dur, num(r[2], 0, 3), num(r[3], 0, 999), num(r[4], 0, 999)] : null, mag: num(o.mag, 0, 999), ch: num(o.ch, 0, 1) }; }
const partOf = (v: unknown) => (['head', 'torso', 'limb', 'heart'].includes(v as string) ? v : 'limb') as Part;
export interface GunSource { get(id: string): Gun; model(id: string, sight?: Sight, mag?: number): THREE.Object3D | undefined; ids: string[]; /** 含球棒 */ all: string[] }
interface Slot { id: string; w: Weapon; sight: Sight; /** 按 T 收起瞄準鏡 */ down: boolean }

/** 正式遊戲：房主執行 Sim，成員套用快照；每個人各自計算自己的移動與彈道。 */
export class Game extends Shooter {
  readonly city: City = makeCity(); private solids = new Solids(this.city.boxes); private nav = new Nav(this.solids); readonly view: CityView; readonly creatures: Creatures; private burst = new Blast(); private items: Items; private decals = new Decals(420, 2); private acid = new AcidFx(); private spray = new Splash(); private sprayC = new THREE.Color(); private stingT = 0; private hudx = new Hud();
  sim!: Sim; private link!: Link; private me!: Player; /** 第 0 格固定是球棒，其餘為槍 */ private slots: Slot[] = []; /** 還沒有槍時撿到的子彈份數 */ private spare = 0; private last = 1; private slot = 0; private stash = new Map<string, number>();
  private feet = 0; private vy = 0; private vel = new THREE.Vector2(); private eye = STAND; private crouch = false; private walked = 0; private swapT = 0; private next = -1; private net = 0; private growlT = 3; private lit = new THREE.Color(); private litTo = new THREE.Color(); private litDir = new THREE.Vector3(); private torch = true; private deathCam = 0; private asked = new Map<number, number>(); private hurtKick = 0; private lastSnap = -1; private shotN = 0; private hitN = 0; /** >0 為使用急救箱的剩餘秒數 */ private healT = 0; private sentRev = -1; private sentT = 0; private winner = ''; private wall = new ZoneWall(); private map = new MapView(this.city); private stage = -1; private burnT = 0;
  private camp: Camp; private frameT = 0;
  private post: Post; /** 手臂、場景模型與貼圖都到齊 */ readonly loaded: Promise<void>;
  private use = false; private near: Pickup | null = null; private started = 0; over = false;
  /** 對局結束、房主離線時通知選單 */
  onOver: (won: boolean) => void = () => { /* 由選單設定 */ };
  constructor(r: THREE.WebGLRenderer, private guns: GunSource, quality: number) {
    super(r); this.view = new CityView(r, this.city, this.world, this.viewScene, quality); this.creatures = new Creatures(r, quality, (id, s) => guns.model(id, s), id => guns.all.includes(id) ? this.arms?.stance(guns.get(id)) : undefined, id => guns.get(id), sound); this.items = new Items((id, s, n) => guns.model(id, s, n), (x, z) => { const h = this.city.sheds.find(q => gap(q, x, z) < 0); return h ? h.y + .016 : -Infinity; }); this.world.add(this.creatures.root, this.items.root, this.decals.root, this.acid.root, this.spray.root, this.wall.mesh, this.burst.root); this.exposure = 2.7; this.glare = 260; this.cam.far = 1000; this.post = new Post(this.view.night, quality, this.view.moon); this.loaded = Promise.all([this.ready, this.view.ready]).then(() => undefined);
    this.camp = new Camp(r, (id, s) => guns.model(id, s), () => guns.all.map(id => guns.get(id).spec)); this.camp.onPick = i => this.swap(i);
    this.creatures.onStep = (x, z, who, pace, y) => this.tread(x, z, who, pace, y); this.creatures.onVoice = (who, mood, x, z) => { if (mood === 'fall') sfx.thud(voiceOf(who), x, z); else this.cry(who, mood, x, z); }; this.creatures.onMotor = (id, x, z, rev, bite) => sfx.motor(id, x, z, rev, bite);
    this.creatures.onSever = (p, d, torn) => { if (torn) return; sfx.sever(p.x, p.z); for (let i = 0; i < 6; i++) this.puff(p.clone().addScaledVector(d, i * .05), 0x4a0606, .13 + i * .02, .5); for (let i = 0; i < 5; i++) { const r = .2 + Math.random() * 1.5, a = (Math.random() - .5) * 1.2; this.decals.splat(p.x + (d.x + d.z * a) * r, p.z + (d.z - d.x * a) * r, .1 + Math.random() * .28); } };
    this.creatures.onBleed = p => { this.decals.splat(p.x + (Math.random() - .5) * .2, p.z + (Math.random() - .5) * .2, .06 + Math.random() * .1); if (p.y > .3) this.puff(p.clone(), 0x4a0606, .06, -.3); };
    addEventListener('wheel', e => { if (!this.playing || !e.deltaY || e.timeStamp - this.wheelT < 160) return; this.wheelT = e.timeStamp; this.cycle(Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keydown', e => { if (!this.playing || e.repeat) return; const n = +e.code.replace('Digit', ''); if (n >= 1 && n <= SLOTS) this.pick(n); else if (n === SLOTS + 1) this.pick(0); if (e.code === 'KeyQ') this.heal(); if (e.code === 'KeyM') { this.map.toggle(); sfx.rustle(0, 2.4); } if (e.code === 'KeyF') { this.torch = !this.torch; sfx.click(); } if (e.code === 'KeyC') this.crouch = !this.crouch; if (e.code === 'KeyE' && this.near?.kind === 'gun' && !this.mateDown()) this.grab(this.near); if (e.code === 'Space') { e.preventDefault(); if (this.grounded) { this.vy = 4.7; this.crouch = false; } } });
  }
  protected place: Place = { floor: (x, z, y) => { const b = base(x, z), f = this.solids.floor(x, z, y - b, .02); return f ? b + f : ground(x, z); }, wall: (p, d) => { const h = this.solids.ray(p, d); return h && h.t <= 1 ? new THREE.Vector3(...h.n) : null; }, land: (id, p, v) => sfx.drop(id, p.x, p.z, .4 + v * .6) };
  private get playing() { return this.active && this.locked && !!this.me && !this.me.down && !this.me.gone && !this.over; }
  protected get armed() { return this.playing && this.swapT <= 0 && this.healT <= 0; }
  /** 清晨時玩家是否站在陽光下 */ private shine = { t: 0, on: 0, sky: 1 };
  private get grounded() { return this.feet <= this.solids.floor(this.me.x, this.me.z, this.feet) + .02 && this.vy <= 0; }
  get backdrop() { return { cam: this.cam, view: this.view, render: (r: THREE.WebGLRenderer) => this.post.render(r, this.world, this.cam) }; }
  /** 平行編譯著色器；完成前不畫，避免整頁凍住 */ warming = false;
  async compile(r: THREE.WebGLRenderer) { this.warming = true; try { await this.post.compile(r, this.world, this.cam); await this.suited; } finally { this.warming = false; } }
  protected drawWorld(r: THREE.WebGLRenderer) { this.post.render(r, this.world, this.cam); }
  /** 截圖工具用：以目前相機畫一張場景 */
  shot(r: THREE.WebGLRenderer) { this.view.update(.016, this.cam.position, this.cam.rotation.y); r.toneMappingExposure = 1; this.view.night.spots.forEach(q => { q.shadow.needsUpdate = true; }); this.view.moon.shadow.needsUpdate = true; this.post.render(r, this.world, this.cam); }
  /** 第一人稱模型沿用所在位置的燈光；手電筒的反光也照亮手邊 */
  private relight(dt: number, p: THREE.Vector3) {
    const N = this.view.night, c = this.litTo, d = this.litDir; N.sample(p, d, c); const y = c.r * .3 + c.g * .6 + c.b * .1; if (this.view.hour === 'dawn') { /* 站在陽光下，手上的槍也要被照亮；屋裡或牆影中只剩天光 */ if ((this.shine.t -= dt) <= 0) { this.shine.t = .15; this.shine.on = this.solids.ray(p, { x: SUN.x * 60, y: SUN.y * 60, z: SUN.z * 60 }) ? 0 : 1; this.shine.sky = this.city.sheds.some(s => Math.abs(s.x - p.x) < 30 && indoors(s, p.x, p.z)) ? .3 : 1; } const k = this.shine.on; d.multiplyScalar(k ? .02 : .4).addScaledVector(SUN, k ? 1 : .3).normalize(); c.multiplyScalar(1.3).add(DAYLIT.clone().multiplyScalar(this.shine.sky)); if (k) c.add(SUNLIT); } else { d.addScaledVector(this.view.aim, .25).normalize(); /* 近燈時壓低亮度與彩度，手上的槍才不會比四周的景物搶眼 */ const e = Math.max(c.r, c.g, c.b) * 1.3, g = (c.r * .3 + c.g * .59 + c.b * .11) * .35; c.multiplyScalar(.65).addScalar(g).multiplyScalar(1.3 / (1 + .16 * e)).add(MOONLIT); } this.lit.lerp(c, 1 - Math.exp(-7 * dt)); const m = Math.max(this.lit.r, this.lit.g, this.lit.b, .001); this.viewSun.color.copy(this.lit).multiplyScalar(1 / m); this.viewSun.intensity = m * 2; this.viewSun.position.lerp(d.multiplyScalar(5), 1 - Math.exp(-7 * dt));
    this.viewSky.color.setRGB(.55 + this.lit.r * .5, .62 + this.lit.g * .5, .8 + this.lit.b * .5); this.viewSky.groundColor.setRGB(.30, .24, .18); this.viewSky.intensity = .55 + (this.torch ? .45 : 0) + Math.min(1, y * .12); this.ambient = this.view.hour === 'dawn' ? .45 + .4 * this.shine.on * this.shine.sky : Math.min(1, .05 + y * .05); N.torch.set(clamp(this.look.x * .0012, -.09, .09), clamp(-this.look.y * .0012, -.09, .09), this.torch && !this.me.down ? 150 : 0);
  }
  /** 預先建好怪物外觀，避免進場後才卡頓 */
  async *preload(): AsyncGenerator<string> { for (const n of Creatures.names) { await this.creatures.load(n); yield tr('正在準備怪物'); } await this.ready; for (const id of this.guns.all) { this.arms?.stance(this.guns.get(id)); yield tr('正在準備隊友'); } }

  begin(link: Link, me: string, difficulty: Difficulty, seed: number, names: [string, string][], rules: Rules = 'escape', hour: Hour = 'night') {
    this.view.setHour(hour); this.shine.t = 0;     this.link = link; this.sim = new Sim(difficulty, seed, this.city, this.solids, this.nav, rules); this.sim.juts = this.view.juts; this.creatures.tags = rules !== 'duel'; this.healT = this.sentT = 0; this.sentRev = -1; this.winner = ''; this.stage = -1; this.burnT = this.bossT = 0; this.map.toggle(false); this.wall.update(0, null); if (!link.host) { this.sim.monsters = []; this.sim.pickups = []; } for (const [id, n] of names) this.sim.join(id, n);
    this.me = this.sim.players.get(me)!; this.creatures.clear(); this.items.clear(); this.decals.clear(); this.acid.clear(); calm(); this.bullets = []; this.asked.clear(); this.stash.clear(); this.alarmT = 0; this.radio = RADIO.hp; if (rules !== 'escape') this.view.hideExit(); this.view.outpost.place(this.sim.siege, hour === 'dawn'); if (rules === 'escape') this.view.setExit(this.sim.exit.x, this.sim.exit.z);
    this.yaw = this.me.yaw; this.pitch = 0; this.feet = this.vy = this.walked = this.deathCam = this.shotN = this.hitN = 0; this.vel.set(0, 0); this.eye = STAND; this.crouch = false; this.over = false; this.lastSnap = -1; this.started = performance.now(); this.issue(rules === 'duel' ? [BAT] : [BAT, 'glock17']); this.cam.position.set(this.me.x, STAND, this.me.z);
    for (const p of this.sim.players.values()) if (p !== this.me) this.creatures.load(Creatures.squad(p.look)).catch(() => { /* 出現在畫面時會再試 */ });
    this.show(this.slots.length - 1); this.hudx.begin(this.sim, difficulty, link.code); this.creatures.update(.016, this.sim.monsters, this.cam); sfx.wind(true);
    this.suited = this.camp.begin(this.creatures, this.me).catch(() => { /* 外觀載入失敗時選單只少了人物 */ });
  }
  private suited: Promise<void> = Promise.resolve();
  // ── 選單 ──
  /** 打開或關上選單；單人時遊戲會暫停 */
  menu(on: boolean) { if (!on) { this.camp.hide(); return; } this.rest(); this.map.toggle(false); this.camp.show(this.bag()); }
  private bag() { return this.slots.map((s, i) => ({ i, spec: this.guns.get(s.id).spec, w: s.w, sight: s.sight, on: i === this.slot })); }
  /** 在選單裡點槍：立刻換到手上（單人暫停時沒有換槍動作可等） */
  private swap(i: number) { if (i === this.slot || !this.slots[i] || this.me.down || this.me.gone) return; this.healT = 0; this.next = -1; this.swapT = .25; this.show(i); sfx.rustle(0, 2); sfx.click(.05, 1700, .3); this.camp.set(this.bag()); }
  render(r: THREE.WebGLRenderer) { this.viewScene.visible = !this.camp.open; super.render(r); if (this.camp.open) { const s = r.getSize(new THREE.Vector2()); this.camp.draw(this.frameT, this.me, s.x, s.y); } }
  protected get outfit() { return this.me.look; }
  private wheelT = -1e9;
  exit() { this.wall.update(0, null); sfx.wind(false); super.exit(); this.hudx.end(); }
  /** 房主處理成員訊息、成員處理房主訊息 */
  receive(from: string, m: Msg) {
    if (!this.sim) return; const S = this.sim;
    if (this.link.host) { const p = S.players.get(from); if (!p) return;
      if (m.t === 'me') { Object.assign(p, { x: num(m.x, -HALF_X, HALF_X), y: num(m.y, 0, 9), z: num(m.z, -HALF_Z, HALF_Z), yaw: num(m.yaw), pitch: num(m.pitch, -1.5, 1.5), gun: str(m.gun), sight: sightOf(str(m.gun), m.sight), crouch: !!m.crouch, moving: num(m.moving, 0, 8), use: !!m.use, load: loadOf(m.load) }); }
      else if (m.t === 'hit' && !p.down) S.hit(from, num(m.id, 0, 1e9), num(m.energy, 0, 2e4), partOf(m.part), num(m.dx), num(m.dz), !!m.bat, num(m.limb, -1, 3));
      else if (m.t === 'shoot') S.shoot(from, str(m.id, 64), num(m.energy, 0, 2e4), partOf(m.part), !!m.bat); else if (m.t === 'heal') S.heal(from);
      else if (m.t === 'shot') { S.noise(p.x, p.z, num(m.r, 0, 120), from); this.heard(p, num(m.boom, 0, 3)); for (const id of S.players.keys()) if (id !== from && id !== this.me.id) this.link.send({ t: 'shot', id: from, boom: num(m.boom, 0, 3) }, id, true); }
      else if (m.t === 'take') S.take(from, num(m.pid, 0, 1e9)); else if (m.t === 'drop' && this.guns.ids.includes(str(m.gun))) S.put(from, str(m.gun), num(m.mag, 0, 999), sightOf(str(m.gun), m.sight)); return; }
    if (m.t === 'snap') { const s = m.s as Snapshot; if (s.time < this.lastSnap && s.phase === 'play') return; this.lastSnap = s.time; S.apply(s, this.me.id); this.dress(); } else if (m.t === 'ev') this.events(m.list as SimEvent[]); else if (m.t === 'shot') { const p = S.players.get(str(m.id, 64)); if (p) this.heard(p, num(m.boom, 0, 3)); }
  }
  private heard(p: Player, boom: number) { if (!boom) { sfx.whooshAt(p.x, p.z); this.creatures.flash(p.id); return; } const a = new THREE.Vector3(this.cam.position.x, base(this.cam.position.x, this.cam.position.z) + 2.4, this.cam.position.z), h = this.solids.ray(a, new THREE.Vector3(p.x, base(p.x, p.z) + 2.4, p.z).sub(a)); sfx.far(p.x, p.z, boom, p.gun, !!h && h.t <= 1 && h.box.kind === 'building'); this.creatures.flash(p.id); }
  private send(m: Msg, fast = false) { this.link.send(m, undefined, fast); }

  // ── 裝備 ──
  /** 發開場裝備，第 0 格一定是球棒 */
  private issue(ids: string[]) { this.slots = ids.map(id => ({ id, w: new Weapon(this.guns.get(id).spec), sight: '' as Sight, down: false })); this.slot = this.spare = 0; this.last = 1; this.next = -1; this.swapT = 0; }
  /** 每把槍補 n 份子彈 */
  private refill(n: number) { for (const s of this.slots.slice(1)) { const q = this.supply(s.w); s.w.reserve = Math.min(s.w.reserve + q * n, Math.max(q * 8, s.w.reserve)); } this.hud(); }
  /** 畫面右側的清單：槍在前（1–4），球棒固定 5 */
  private list(i: number) { this.hudx.slots([...this.slots.slice(1).map((q, k) => ({ key: k + 1, name: this.guns.get(q.id).spec.name, on: i === k + 1 })), { key: SLOTS + 1, name: this.guns.get(BAT).spec.name, on: i === 0 }]); }
  private show(i: number) { this.slot = i; if (i) this.last = i; const s = this.slots[i]; this.equip(this.guns.get(s.id), s.w); this.mount(); this.me.gun = s.id; this.list(i); this.hud(); }
  /** 把撿到的瞄準鏡裝上手中的槍；down 為玩家按 T 改用機械瞄具 */
  private mount() { const s = this.slots[this.slot]; this.me.sight = this.gun.pose.optic = s.down ? '' : s.sight; }
  protected turnSight() { const s = this.slots[this.slot]; if (!s.sight) { this.hudx.note(tr('這把槍沒有瞄準鏡')); return; } s.down = !s.down; this.mount(); sfx.click(0, 2600, .35); }
  /** 槍名，附上瞄準鏡 */
  private label(id: string, sight: Sight = '') { const n = this.guns.get(id).spec.name; return sight ? tr('{0}（{1}）', n, tr(SIGHT_NAME[sight])) : n; }
  private cycle(d: number) { if (this.slots.length < 2) return; const from = this.next >= 0 ? this.next : this.slot; this.pick((from + d + this.slots.length) % this.slots.length); }
  private pick(i: number) { if (i >= this.slots.length || i === this.slot && this.next < 0) return; this.healT = 0; this.weapon.trigger(false); this.weapon.reload = null; if (i === this.slot) { this.next = -1; return; } this.next = i; if (this.swapT < .25) this.swapT = .5; sfx.rustle(0, 2); sfx.click(.05, 1700, .3); this.list(i); }
  private grab(p: Pickup) { if (performance.now() - (this.asked.get(p.id) ?? -1e9) < 700) return; this.asked.set(p.id, performance.now()); if (this.link.host) this.sim.take(this.me.id, p.id); else this.send({ t: 'take', pid: p.id }); }
  /** 按一下開始使用急救箱，再按一次取消；使用中不能開槍 */
  private heal() { const me = this.me; if (this.healT > 0) { this.healT = 0; this.hudx.note(tr('取消使用急救箱')); return; } if (!me.med) { this.hudx.note(tr('身上沒有急救箱')); return; } if (me.hp >= MAX_HP) { this.hudx.note(tr('生命值已滿，不需要急救箱')); return; } this.healT = HEAL_T; this.weapon.trigger(false); this.weapon.reload = null; sfx.rustle(0, 2.4); sfx.rustle(.7, 2); sfx.click(.35, 1500, .3); }
  /** 剛走過卻沒換上的護甲，只提示一次 */ private spurned = -1;
  private got(p: Pickup) {
    sfx.pick(); if (p.kind === 'vest') { sfx.rustle(0, 1.6); this.hudx.note(tr('穿上{0}，護甲值 {1}', tr(VEST_NAME[p.tier!]), ARMOR[p.tier!])); return; } if (p.kind === 'med') { this.hudx.note(tr('收下急救箱，按 Q 使用')); return; }
    if (p.kind === 'ammo') { if (this.slots.length < 2) { this.spare = Math.min(8, this.spare + 1); this.hudx.note(tr('收下子彈，拿到槍就能用')); return; } this.refill(1); this.hudx.note(tr('各槍彈藥 +1 個彈匣')); return; }
    const id = p.gun!, sight = p.sight ?? '', S = this.guns.get(id).spec, own = this.slots.find(s => s.id === id), left = p.mag < 0 ? S.magSize : p.mag; if (own) { own.w.reserve += left + this.supply(own.w); const add = !own.sight && !!p.sight; if (add) { own.sight = p.sight!; own.down = false; if (own === this.slots[this.slot]) this.mount(); } this.hudx.note(add ? tr('{0} 彈藥補充，裝上{1}', S.name, tr(SIGHT_NAME[own.sight])) : tr('{0} 彈藥補充', S.name)); this.hud(); return; }
    const w = new Weapon(S, this.stash.get(id) ?? this.supply({ spec: S } as Weapon) * (3 + this.spare)); this.spare = 0; if (p.mag >= 0) { w.chambered = chambers(S) && p.mag > 0; w.mag = Math.min(S.magSize, p.mag - (w.chambered ? 1 : 0)); }
    if (this.slots.length <= SLOTS) this.slots.push({ id, w, sight, down: false }); else { const k = this.slot || this.last, o = this.slots[k]; this.stash.set(o.id, o.w.reserve); if (this.link.host) this.sim.put(this.me.id, o.id, o.w.rounds, o.sight); else this.send({ t: 'drop', gun: o.id, mag: o.w.rounds, sight: o.sight }); this.slots[k] = { id, w, sight, down: false }; this.hudx.note(tr('換上 {0}', this.label(id, sight))); this.next = -1; this.swapT = .25; this.show(k); return; }
    this.hudx.note(tr('撿到 {0}', this.label(id, sight))); this.pick(this.slots.length - 1);
  }
  /** 一次補給的彈數；彈鏈與霰彈槍另計 */
  private supply(w: Weapon) { const n = w.spec.magSize; return n > 100 ? 100 : w.spec.shellReload ? n + 2 : n; }

  // ── 移動 ──
  private mateDown() { return [...this.sim.players.values()].find(p => p !== this.me && p.down && !p.gone && Math.hypot(p.x - this.me.x, p.z - this.me.z) < 1.8); }
  protected move(dt: number) {
    const me = this.me, k = this.keys, live = this.playing, p = this.cam.position;
    if (this.swapT > 0) { this.swapT -= dt; if (this.next >= 0 && this.swapT <= .25) { const n = this.next; this.next = -1; this.show(n); } }
    if (this.healT > 0) { if (me.down || me.gone || this.over) this.healT = 0; else if ((this.healT -= dt) <= 0) { if (this.link.host) this.sim.heal(me.id); else this.send({ t: 'heal' }); } }
    if (me.gone) { const q = this.watched; this.lower = 1; if (q) { const b = 2.6; p.set(damp(p.x, q.x + Math.sin(this.yaw) * b, 9, dt), damp(p.y, stand(q.x, q.z, q.y) + 1.9, 9, dt), damp(p.z, q.z + Math.cos(this.yaw) * b, 9, dt)); } return 0; }
    const f = live ? +k.has('KeyW') - +k.has('KeyS') : 0, s = live ? +k.has('KeyD') - +k.has('KeyA') : 0, firing = (this.weapon as unknown as { held: boolean }).held, run = live && f > 0 && k.has('ShiftLeft') && !this.aim && !firing && !this.weapon.reload && !this.crouch;
    const weight = clamp(1.04 - this.spec.weight * .018, .78, 1), sp = (this.crouch ? 1.7 : run ? 5.9 : this.aim ? 1.9 : 3.5) * weight * drag(depth(me.x, me.z, this.feet)) * (f < 0 ? .8 : 1), l = Math.hypot(f, s) || 1, c = Math.cos(this.yaw), n = Math.sin(this.yaw), tx = (s * c - f * n) / l * sp, tz = (-s * n - f * c) / l * sp, floor = this.solids.floor(me.x, me.z, this.feet), air = this.feet > floor + .03, a = air ? 1.5 : 11;
    this.vel.set(damp(this.vel.x, tx, a, dt), damp(this.vel.y, tz, a, dt)); const ox = me.x, oz = me.z, q = { x: me.x + this.vel.x * dt, z: me.z + this.vel.y * dt }; if (!me.down) { this.solids.push(q, .3, this.feet, this.feet + (this.crouch ? 1.2 : 1.75)); this.shove(q); this.solids.push(q, .3, this.feet, this.feet + 1.75); me.x = clamp(q.x, .5 - HALF_X, HALF_X - .5); me.z = clamp(q.z, .5 - HALF_Z, HALF_Z - .5); }
    this.vy -= 14 * dt; this.feet += this.vy * dt; const fl = this.solids.floor(me.x, me.z, Math.max(this.feet, 0) + .02); if (this.feet <= fl) { if (this.vy < -4) this.tread(me.x, me.z, 'boots', Math.min(2.2, -this.vy * .3)); this.feet = fl; this.vy = 0; }
    const real = Math.hypot(me.x - ox, me.z - oz) / Math.max(dt, 1e-4), mv = clamp(real / 3.5, 0, 1.6); if (!air) this.walked += real * dt; if (this.walked > (run ? 2.1 : 1.5)) { this.walked = 0; this.tread(me.x, me.z, 'boots', this.crouch ? .4 : run ? 1.6 : this.aim ? .6 : 1); }
    this.eye = damp(this.eye, me.down ? .42 : this.crouch ? CROUCH : STAND, me.down ? 5 : 11, dt); this.lower = damp(this.lower, me.down ? 1.6 : this.swapT > 0 || this.healT > 0 ? 1.8 : 0, 12, dt); this.sprint = damp(this.sprint, run && real > 3.8 ? 1 : 0, 9, dt); this.deathCam = damp(this.deathCam, me.down ? 1 : 0, 4, dt); this.hurtKick = damp(this.hurtKick, 0, 9, dt);
    const sole = stand(me.x, me.z, this.feet); p.set(me.x, sole + this.eye + Math.sin(this.time * 9) * .012 * mv, me.z); this.casingFloor = sole + .008; if (depth(me.x, me.z, this.feet) > 0) p.y = Math.max(p.y, WATER + .16);
    Object.assign(me, { y: this.feet, yaw: this.yaw, pitch: this.pitch, crouch: this.crouch, moving: real, use: live && k.has('KeyE') }); this.use = me.use; return mv;
  }
  /** 淘汰後跟著看的人 */
  private get watched() { return [...this.sim.players.values()].find(o => o !== this.me && !o.gone); }
  /** 不能穿過怪物 */
  private shove(q: { x: number; z: number }) { this.sim.siege?.block(q, .3); for (const m of this.sim.monsters) { if (m.state === 'dead') continue; const r = able(MONSTERS[m.type], m.gone).reach * .8, dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4 && this.feet < MONSTERS[m.type].height * .8) { q.x += dx / d * (r - d); q.z += dz / d * (r - d); } } }

  // ── 射擊 ──
  /** 槍打空又沒有備彈時提醒還有球棒 */
  protected on(evs: string[]) { super.on(evs); const w = this.weapon; if (evs.includes('dry') && !w.reserve && !w.rounds) this.hudx.note(tr('沒有子彈了，按 {0} 換球棒', SLOTS + 1)); }
  /** 揮棒命中：由準星往兩側掃出多條短射線，越靠近準星越優先，一棒最多打到兩個 */
  protected smash() {
    if (!this.playing) return; const o = this.cam.position, S = this.sim, duel = S.rules === 'duel', seen = new Set<number | string>(), b = (v: THREE.Vector3): Bullet => ({ p: o.clone(), v, t: 0, o, bc: .1, mass: .9, pellet: false, first: true }) as Bullet; let wall = null as { p: THREE.Vector3; n: THREE.Vector3; d: THREE.Vector3; k: Struck } | null, first = true;
    for (const yaw of [0, .15, -.15, .3, -.3, .48, -.48]) for (const pitch of [0, -.2, .15, -.42, -.68]) {
      const d = new THREE.Vector3(0, 0, -REACH).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).applyQuaternion(this.cam.quaternion), w = this.solids.ray(o, d), t = w && w.t <= 1 ? w.t : 1, end = o.clone().addScaledVector(d, t), v = d.clone().normalize().multiplyScalar(12);
      if (first) { first = false; const q = this.strikes(o, d, 1); if (q && q.t < 1.1) wall = { p: o.clone().addScaledVector(d, q.t), n: q.n, d: v, k: q }; } if (seen.size > 1) break;
      const h = this.creatures.trace(o, end, seen as Set<number>), m = h && S.monsters.find(q => q.id === h.id); if (h) seen.add(h.id); if (h && m && m.state !== 'dead') { sfx.thwack(h.p.x, h.p.z, MONSTERS[m.type].armor?.includes(h.part)); this.strike(h, 1, b(v), m.type, true); }
      const q = duel && this.creatures.traceMate(o, end, seen as Set<string>); if (q) { seen.add(q.id); sfx.thwack(q.p.x, q.p.z); this.wound(q, 1, b(v), true); }
    }
    if (seen.size) this.force.kick([.1, .04, .30, .6, -.9, .4]); else if (wall) { const { surf } = wall.k, F = FACE[surf]; sfx.thwack(wall.p.x, wall.p.z, surf !== 'soft' && surf !== 'soil'); sfx.impact(surf, wall.p.x, wall.p.z, .5); this.puff(wall.p.clone().addScaledVector(wall.n, .05), F.dust, .12, .3); if (surf === 'metal' || surf === 'wood') this.chip(wall.p, wall.d, wall.n, 5, surf === 'metal'); this.force.kick([.15, .05, .5, 1.0, -1.6, .8]); }
  }
  protected onFire() { if (this.spec.melee) { if (this.link.host) { this.sim.noise(this.me.x, this.me.z, 5, this.me.id); this.send({ t: 'shot', id: this.me.id, boom: 0 }, true); } else this.send({ t: 'shot', r: 5, boom: 0 }, true); return; } this.shotN++; const boom = this.spec.boom ?? (this.spec.stocked ? 1 : .55), r = 26 + 34 * boom; if (this.link.host) { this.sim.noise(this.me.x, this.me.z, r, this.me.id); this.send({ t: 'shot', id: this.me.id, boom }, true); } else this.send({ t: 'shot', r, boom }, true); }
  /** 子彈這一步打到的表面。先用碰撞盒找到物件，再對它看得見的網格求落點與材質；桌腳之間、引擎蓋上方這類空隙會穿過去。real 為 false 時只知道打在碰撞盒上（例如太遠沒畫出模型），不留彈孔 */
  private strikes(p: THREE.Vector3, d: THREE.Vector3, limit: number): Struck | null {
    const L = d.length(); if (L < 1e-6) return null; const u = d.clone().divideScalar(L), skip = new Set<Box>();
    for (let k = 0; k < 6; k++) { const w = this.solids.ray(p, d, 0, skip); if (!w || w.t >= limit) return null; const firm = STRUCTURE.has(w.box.kind), at = w.t * L, back = Math.min(at, .45), q = this.view.skin.touch(p.clone().addScaledVector(u, at - back), u, back + (firm ? .5 : 2 * Math.hypot(w.box.hx, w.box.hz) + .2));
      if (q) return { t: (at - back + q.t) / L, n: q.n, surf: resolve(q.surf, w.box.kind), real: true, kind: w.box.kind }; if (firm) return { t: w.t, n: new THREE.Vector3(...w.n), surf: guess(w.box.kind), real: false, kind: w.box.kind }; skip.add(w.box); }
    return null;
  }
  protected collide(b: Bullet, p0: THREE.Vector3) {
    const d = b.p.clone().sub(p0), g = ground(b.p.x, b.p.z), tg = b.p.y <= g && d.y < 0 ? clamp((p0.y - g) / -d.y, 0, 1) : FAR, w = this.strikes(p0, d, tg), tw = Math.min(w?.t ?? FAR, tg), end = tw < FAR ? p0.clone().addScaledVector(d, tw) : b.p;
    if (p0.y > WATER && end.y < WATER) { const u = (p0.y - WATER) / (p0.y - end.y), x = p0.x + (end.x - p0.x) * u, z = p0.z + (end.z - p0.z) * u; if (depth(x, z) > 0) { const v = b.pellet ? .5 : b.mass > .03 ? 1.5 : 1; ripple(x, z, .7 + v * .5); this.wet(x, z, Math.round(16 * v), 2.4 + 1.4 * v, .55); if (!b.pellet || Math.random() < .3) sfx.plop(x, z, v); } }
    const h = this.creatures.trace(p0, end, b.hits); if (h) { const v = b.v.length(), e = .5 * b.mass * v * v, m = this.sim.monsters.find(q => q.id === h.id); (b.hits ??= new Set()).add(h.id); if (m && m.state !== 'dead') this.strike(h, e, b, m.type);
      const hard = m && MONSTERS[m.type].armor?.includes(h.part); if (e < 900 || hard && e < 6000 || b.pellet) return true; b.v.multiplyScalar(.7); }
    if (this.sim.rules === 'duel') { const q = this.creatures.traceMate(p0, end, b.struck); if (q) { const v = b.v.length(), e = .5 * b.mass * v * v; (b.struck ??= new Set()).add(q.id); this.wound(q, e, b); if (e < 900 || b.pellet) return true; b.v.multiplyScalar(.7); } }
    if (tw === FAR) return Math.abs(b.p.x) > 400 || Math.abs(b.p.z) > 400 || b.p.y > 300; if (end.y < WATER - .04 && depth(end.x, end.z) > 0) return true; const u = d.clone().normalize(), land = tg <= (w?.t ?? FAR), /* 屋內地板與人行道有自己的網格，比地形略高 */ flr = land && this.view.skin.touch(end.clone().addScaledVector(u, -.6), u, 1), far = end.distanceTo(this.cam.position), n = !land ? w!.n : flr ? flr.n : new THREE.Vector3(0, 1, 0), surf = !land ? w!.surf : flr ? resolve(flr.surf, 'shed') : footing(end.x, end.z); if (flr) end.addScaledVector(u, flr.t - .6); const F = FACE[surf], cal = (b.pellet ? .7 : 1) * (b.mass > .03 ? 1.9 : 1);
    if (land || w!.real) this.decals.mark(end, n, surf, cal); this.puff(end.clone().addScaledVector(n, .06), F.dust, F.puff + Math.min(far * .004, .3), surf === 'metal' ? .2 : .7); this.chip(end, b.v, n, Math.ceil(F.chips * (b.pellet ? .4 : 1)), surf === 'metal'); if (far < 45 && Math.random() < (b.pellet ? .3 : 1)) sfx.impact(surf, end.x, end.z, b.pellet ? .6 : 1); return true;
  }
  /** 對戰模式打中其他玩家 */
  private wound(h: { id: string; part: Part; p: THREE.Vector3 }, energy: number, b: Bullet, bat = false) {
    if (!b.first) { b.first = true; this.hitN++; } const dir = b.v.clone().normalize(); if (this.link.host) this.sim.shoot(this.me.id, h.id, energy, h.part, bat); else this.send({ t: 'shoot', id: h.id, energy, part: h.part, bat });
    if (h.part === 'head') sfx.head(); sfx.flesh(h.p.x, h.p.z); this.puff(h.p.clone().addScaledVector(dir, -.05), 0x4a0606, .16, .1); if (!b.pellet || Math.random() < .3) this.decals.splat(h.p.x + dir.x * (.5 + Math.random()), h.p.z + dir.z * (.5 + Math.random()), .12 + Math.random() * .3);
  }
  private strike(h: { id: number; part: Part; limb: number; p: THREE.Vector3 }, energy: number, b: Bullet, type: keyof typeof MONSTERS, bat = false) {
    if (!b.first) { b.first = true; this.hitN++; } const dir = b.v.clone().normalize(); if (this.link.host) this.sim.hit(this.me.id, h.id, energy, h.part, dir.x, dir.z, bat, h.limb); else this.send({ t: 'hit', id: h.id, energy, part: h.part, dx: dir.x, dz: dir.z, bat, limb: h.limb });
    if (h.part === 'head') sfx.head(MONSTERS[type].armor?.includes('head'));
    const plate = MONSTERS[type].armor?.includes(h.part) && energy < 2000; this.puff(h.p.clone().addScaledVector(dir, -.05), plate ? 0xd8b070 : 0x4a0606, plate ? .1 : .16, .1); if (plate) { this.chip(h.p, b.v, dir.clone().negate(), 14, true); sfx.impact('metal', h.p.x, h.p.z); } else { sfx.flesh(h.p.x, h.p.z); if (!b.pellet || Math.random() < .3) this.decals.splat(h.p.x + dir.x * (.5 + Math.random()), h.p.z + dir.z * (.5 + Math.random()), .12 + Math.random() * .3); } 
  }

  /** 目前該放的配樂：首領追上來時換成戰鬥曲，倒下或甩開 10 秒後恢復；分出勝負後安靜 */
  get song(): 'calm' | 'boss' | null { return this.over ? null : this.bossT > 0 ? 'boss' : 'calm'; }
  private bossT = 0;
  private hunted(dt: number) { const p = this.watched && this.me.gone ? this.watched : this.me, l = this.sim.monsters.filter(m => MONSTERS[m.type].tier === 'Boss' && m.state !== 'dead' && m.state !== 'idle'); if (l.some(m => Math.hypot(m.x - p.x, m.z - p.z) < (this.bossT > 0 ? 60 : 42))) this.bossT = 10; else if (this.bossT > 0) this.bossT = l.length ? this.bossT - dt : Math.min(this.bossT, 2.5) - dt; }

  // ── 每幀 ──
  update(dt: number) {
    this.frameT = dt; const S = this.sim, me = this.me, run = this.locked || !!this.link.code || this.over;
    if (this.link.host) { if (run) { S.update(dt); if (S.events.length) { const list = S.events; S.events = []; this.send({ t: 'ev', list }); this.events(list); } } } else S.coast(dt);
    super.update(run ? dt : 0); const p = this.cam.position; this.cam.rotation.z = this.deathCam * .9 + this.hurtKick; this.cam.rotation.x += Math.abs(this.hurtKick) * .4; this.cam.updateMatrixWorld();
    if (run) { this.creatures.update(dt, S.monsters, this.cam); this.creatures.team(dt, [...S.players.values()].filter(q => q !== me)); this.items.update(dt, S.pickups, this.cam); this.acid.view(innerHeight * devicePixelRatio, this.cam.fov); this.acid.update(dt, S.acids, this.creatures.views.values(), p); this.sting(dt); this.hunted(dt); this.spray.update(dt); const f = this.burst.update(dt); if (f > 0) { this.wlight.position.copy(this.burst.at); this.wlight.intensity = f * this.glare * 1.5; } } this.view.update(dt, p, this.yaw); listen(p.x, p.z, this.yaw);
    if (S.zone) this.edge(run ? dt : 0); if (S.siege) { this.view.outpost.update(run ? dt : 0, S.siege); this.ring(run ? dt : 0); }
    if (this.map.open && (me.down || me.gone || this.over)) this.map.toggle(false); // 對戰時不標其他玩家；撤離時只標隊友，逃生點不上圖
    this.map.update(dt, { me: { x: me.x, z: me.z, yaw: this.yaw }, mates: S.rules === 'duel' ? [] : [...S.players.values()].filter(q => q !== me && !q.gone).map(q => ({ x: q.x, z: q.z, name: q.name, down: q.down > 0 })), zone: S.zone?.at(S.time) ?? null, post: S.siege, foes: S.siege && !S.siege.rest && S.siege.left <= 3 ? S.monsters.filter(m => m.state !== 'dead') : [] });
    me.load = this.weapon.load;
    if ((this.net += dt) >= TICK) { this.net %= TICK; const S = this.sim, items = this.link.host && (S.rev !== this.sentRev || ++this.sentT > 15); if (items) { this.sentRev = S.rev; this.sentT = 0; } if (this.link.code) this.send(this.link.host ? { t: 'snap', s: S.snapshot(items) as unknown } : { t: 'me', x: me.x, y: me.y, z: me.z, yaw: me.yaw, pitch: me.pitch, gun: me.gun, sight: me.sight, crouch: me.crouch, moving: me.moving, use: me.use, load: me.load }, true); }
    // 走近自動撿補給，槍要按 E
    this.near = null; if (!me.down && !me.gone && !this.over) { let bd = 2.1; for (const q of S.pickups) { if (q.crate && me.chose) continue; const d = Math.hypot(q.x - me.x, q.z - me.z); if (q.kind !== 'gun') { if (d < 1.25) { if (q.kind !== 'vest' || wants(me, q.tier!)) this.grab(q); else if (this.spurned !== q.id) { this.spurned = q.id; this.hudx.note(tr('身上的護甲比較好，不換')); } } } else if (d < bd) { bd = d; this.near = q; } } }
    if ((this.growlT -= dt) <= 0) { const near = S.monsters.filter(m => m.state === 'chase' && Math.hypot(m.x - me.x, m.z - me.z) < 22); this.growlT = 1.2 + Math.random() * 3 / (1 + near.length * .3); const m = near[Math.floor(Math.random() * near.length)]; if (m) this.cry(lookOf(m.type, m.id), Math.random() < .4 ? 'alert' : 'idle', m.x, m.z); }
    this.relight(dt, p);
    const down = this.mateDown(), boss = S.monsters.find(m => MONSTERS[m.type].tier === 'Boss' && m.state !== 'idle' && m.state !== 'dead' && Math.hypot(m.x - me.x, m.z - me.z) < 45);
    this.hudx.update(dt, { me, sim: S, yaw: this.yaw, boss: boss ? boss.hp / boss.max : -1, foe: boss?.type ?? 'tyrant', inExit: !S.siege && Math.hypot(me.x - S.exit.x, me.z - S.exit.z) < EXIT_R, prompt: me.gone ? S.rules === 'duel' ? tr('你已淘汰，正在觀看 {0}', this.watched?.name ?? '') : S.siege ? tr('你已倒下，下一波開始時回到據點') : tr('你已倒下，正在觀看隊友') : this.healT > 0 ? tr('使用急救箱 {0} 秒（按 Q 取消）', Math.ceil(this.healT * 10) / 10) : me.down ? tr('倒地，等待隊友救援（{0} 秒）', Math.ceil(me.down)) : down ? (this.use ? tr('救援中 {0}%', Math.round(down.help * 100)) : tr('按住 E 救援 {0}（{1} 秒）', down.name, REVIVE)) : S.zone && outside(me, S.zone.at(S.time).now) > 0 ? tr('你在安全區外，正在失血') : this.near?.crate ? tr('按 E 選 {0}（三選一）', this.label(this.near.gun!, this.near.sight)) : this.near ? tr(this.slots.some(s => s.id === this.near!.gun) ? tr('按 E 補充 {0}') : this.slots.length > SLOTS ? tr('按 E 換上 {0}') : tr('按 E 撿起 {0}'), this.label(this.near.gun!, this.near.sight)) : this.duty() });
  }
  /** 安全區：光牆、開始縮小的提示，以及圈外失血的警告 */
  private edge(dt: number) {
    const Z = this.sim.zone!.at(this.sim.time), me = this.me; this.wall.update(dt, Z.now); if (Z.shrinking && Z.stage !== this.stage) { this.stage = Z.stage; this.hudx.banner(tr('安全區開始縮小'), Z.next.r > 0 ? tr('跟著羅盤上的藍色箭頭走') : tr('這是最後一次縮圈')); sfx.click(0, 900, .5); }
    const out = !me.gone && !this.over && outside(me, Z.now) > 0; if (out) { this.hudx.burn(); if ((this.burnT -= dt) <= 0) { this.burnT = .9; sfx.sizzle(me.x, me.z, .8); } } else this.burnT = 0;
  }
  private alarmT = 0; private radio = 0;
  /** 站在無線電旁能做的事 */
  private duty() {
    const g = this.sim.siege, me = this.me; if (!g || this.over) return ''; const t = g.task(me); if (t === 'fix') return this.use ? tr('修理中 {0}%', Math.floor(g.hp / RADIO.hp * 100)) : tr('按住 E 修理無線電'); if (t === 'ready') return tr('按 E 提前開始第 {0} 波', g.wave + 1);
    const n = [...this.sim.players.values()].filter(p => !p.gone && !p.down).length; return g.rest > SOON && g.ready.includes(me.id) ? tr('等待隊友按 E（{0}／{1}）', g.ready.length, n) : '';
  }
  /** 無線電挨打時響警報 */
  private ring(dt: number) { const g = this.sim.siege!; this.alarmT -= dt; if (g.hp < this.radio - .5 && !this.over && this.alarmT <= 0) { this.alarmT = 1.8; sfx.alarm(); this.hudx.note(tr('無線電遭到攻擊')); } this.radio = g.hp; }
  /** 沒被救起來的人在下一波開始時回到據點，只剩開場裝備 */
  private back(x: number, z: number, yaw: number) { Object.assign(this.me, { x, z, gone: false, down: 0, hp: MAX_HP }); this.yaw = yaw; this.pitch = 0; this.feet = Math.max(0, this.solids.floor(x, z, 0)); this.vy = 0; this.vel.set(0, 0); this.crouch = false; this.issue([BAT, 'glock17']); this.show(1); }
  /** 站在酸池裡：畫面邊緣發黃、腳下嘶嘶作響 */
  private sting(dt: number) { const me = this.me; let on = false; if (!me.gone && this.feet < .4) for (const a of this.sim.acids) if (a.pool > 0 && Math.hypot(a.x - me.x, a.z - me.z) < 1.25) on = true; this.hudx.sting(dt, on); if (on && (this.stingT -= dt) <= 0) { this.stingT = .38; sfx.sizzle(me.x, me.z, .7); this.hudx.acid(1); this.hurtKick += (Math.random() - .5) * .02; } }
  /** 自爆：火光、血霧、濃煙、四濺的血肉，越近畫面晃得越大 */
  private boom(x: number, z: number) {
    const y = ground(x, z), c = new THREE.Vector3(x, Math.max(y + 1.05, depth(x, z) > .05 ? WATER + .5 : -99), z), d = this.cam.position.distanceTo(c), up = new THREE.Vector3(0, 1, 0); sfx.boom(x, z); if (depth(x, z) > .05) { ripple(x, z, 2.4); this.wet(x, z, 90, 6.5, 3.2); } this.sparks.burst(c, up, 46, 15, 1.6, .7, .010, 1.3, 2.6); this.sparks.burst(c, up, 30, 6, 2.5, .28, .045, 1.6, 6);
    this.burst.go(c, this.ambient);
    this.decals.splat(x, z, 1.9); for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, r = .7 + Math.random() * 3.2; this.decals.splat(x + Math.cos(a) * r, z + Math.sin(a) * r, .12 + Math.random() * .55 / (1 + r * .3)); }
    if (d < 16) { const k = 1 - d / 16; this.hurtKick += (Math.random() < .5 ? -1 : 1) * .22 * k * k; if (d < 4.5) this.hudx.hurt(x, z, 1); }
  }
  /** 踩一步：陸上是腳步聲，水裡是涉水聲、漣漪與水花。y 為離地形的高度，未給時用自己的 */
  private tread(x: number, z: number, who: string, pace: number, y = this.feet) {
    const d = depth(x, z, y); if (d < .04) { sfx.step(x, z, who, pace); return; } const big = who === 'tyrant' || who === 'brute' ? 1.7 : who === 'boots' || who === 'walker' ? 1 : 1.2, k = Math.min(1, d / .8), p = Math.min(2, pace * big);
    sfx.wade(x, z, p, k); ripple(x, z, .55 + .4 * p); this.wet(x, z, Math.round((4 + 9 * (1 - k * .5)) * p), .9 + .7 * p, .5 + .5 * p);
  }
  /** 濺起水花 */
  private wet(x: number, z: number, n: number, up: number, out: number) { if (Math.hypot(x - this.cam.position.x, z - this.cam.position.z) < 60) this.spray.burst(x, z, Math.round(n * 2.4), up, out, this.sprayC.set(0xa8b4c0).multiplyScalar(.10 + this.ambient * .6)); }
  /** 怪物出聲；隔著建築時較悶 */
  /** 伐木巨漢手上的武器（外觀名稱）；武器掉了就沒有 */
  private held(id?: number) { const m = this.sim.monsters.find(q => q.id === id); return m ? axed(m.type, m.gone) && lookOf(m.type, m.id) : 'axeman'; }
  private cry(who: string, mood: Mood, x: number, z: number) { const c = this.cam.position; sfx.voice(voiceOf(who), mood, x, z, !this.sim.solids.sees(x, z, c.x, c.z)); }
  private events(list: SimEvent[]) {
    const me = this.me; for (const e of list) {
      if (e.e === 'hurt') { if (e.id === me.id) { this.hudx.hurt(e.x, e.z, e.dmg); if (e.dmg > 2) { sfx.hurt(); this.hurtKick = (Math.random() < .5 ? -1 : 1) * Math.min(.12, e.dmg * .004); } } }
      else if (e.e === 'kill') { if (e.by === me.id) { sfx.kill(); } const who = this.sim.players.get(e.by)?.name ?? tr('隊友'); this.hudx.feed(tr('{0} 擊倒 {1}', e.by === me.id ? tr('你') : who, tr(MONSTERS[e.type].name)) + (e.head ? tr('（爆頭）') : ''), e.by === me.id); this.decals.splat(e.x, e.z, .6); if (e.type === 'tyrant') this.hudx.banner(tr('暴君已倒下'), tr('重武器掉在地上，拿了就走')); }
      else if (e.e === 'growl') this.cry(e.type ?? 'walker', 'alert', e.x, e.z); else if (e.e === 'swing') { if (e.type === 'axeman') sfx.cleave(e.x, e.z); else sfx.swing(e.x, e.z); } else if (e.e === 'spit') { if (e.type === 'tyrant') sfx.spew(e.x, e.z); else sfx.spit(e.x, e.z); } else if (e.e === 'splash') { sfx.splash(e.x, e.z); if (!me.gone && this.feet < 1.8 && Math.hypot(e.x - me.x, e.z - me.z) < 1.5) this.hudx.acid(11); }
      else if (e.e === 'fuse') sfx.fuse(e.x, e.z); else if (e.e === 'boom') this.boom(e.x, e.z); else if (e.e === 'shriek') sfx.shriek(e.x, e.z); else if (e.e === 'land') sfx.land(e.x, e.z);
      else if (e.e === 'slam') { const held = e.type === 'axeman' && this.held(e.id); if (held === 'axeman2') { /* 引擎聲已在 onMotor */ } else if (held === 'axeman3') sfx.rasp(e.x, e.z); else if (held) sfx.hack(e.x, e.z); else sfx.slam(e.x, e.z); const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < 9) this.hurtKick += (Math.random() - .5) * .08 * (1 - d / 9); }
      else if (e.e === 'healed') { if (e.id === me.id) { this.hudx.note(tr('生命值 +{0}', HEAL)); sfx.pick(); } }
      else if (e.e === 'frag') { const nm = (id: string) => id === me.id ? tr('你') : this.sim.players.get(id)?.name ?? tr('玩家'), v = this.sim.players.get(e.id); if (e.by === me.id) sfx.kill(); this.hudx.feed(!e.by ? tr('{0} 倒在安全區外', nm(e.id)) : tr('{0} 用 {1} 擊倒 {2}', nm(e.by), tr(this.guns.all.includes(e.gun) ? this.guns.get(e.gun).spec.name : tr('槍')), e.id === me.id ? tr('你').toLowerCase() : nm(e.id)) + (e.head ? tr('（爆頭）') : ''), e.by === me.id || e.id === me.id); if (v) this.decals.splat(v.x, v.z, .6); if (e.id === me.id) { this.weapon.trigger(false); this.weapon.reload = null; } }
      else if (e.e === 'got') { if (e.id === me.id) this.got(e.p); } else if (e.e === 'boss') { const b = MONSTERS[e.type]; this.cry(b.id, 'alert', e.x, e.z); this.hudx.banner(tr('{0}發現你了', tr(b.name)), b.id === 'tyrant' ? tr('瞄準腹部裂口中的核心') : tr('牠會連續揮爪，保持距離')); }
      else if (e.e === 'down') { const p = this.sim.players.get(e.id); if (e.id === me.id) { this.weapon.trigger(false); this.weapon.reload = null; } else if (p) this.hudx.feed(tr('{0} 倒地，需要救援', p.name), false); } else if (e.e === 'up') { if (e.id === me.id) this.hudx.note(tr('你被救起來了')); else this.hudx.feed(tr('{0} 站起來了', this.sim.players.get(e.id)?.name ?? tr('隊友')), false); }
      else if (e.e === 'wave') { sfx.click(0, 900, .5); const from = this.sim.siege!.dirs.map(d => tr(COMPASS[d])).join(tr('、')); this.hudx.banner(e.n === WAVES ? tr('最後一波') : tr('第 {0} 波', e.n), e.boss ? tr('{0}來了，怪物從{1}過來', tr(MONSTERS[e.boss].name), from) : tr('怪物從{0}過來', from)); if (e.boss) this.cry(e.boss, 'alert', this.sim.siege!.x, this.sim.siege!.z); }
      else if (e.e === 'clear') { if (e.ids.includes(me.id)) { this.refill(AMMO); sfx.pick(); } this.hudx.banner(tr('第 {0} 波守住了', e.n), [tr('補給：{0} 份彈藥、1 個急救箱', AMMO), ...(e.vest ? [tr('高級護甲')] : []), ...(e.gun ? [tr('武器箱旁多了一把槍')] : [])].join(tr('、'))); }
      else if (e.e === 'back') { if (e.id === me.id) this.back(e.x, e.z, e.yaw); else this.hudx.feed(tr('{0} 回到據點', this.sim.players.get(e.id)?.name ?? tr('隊友')), false); }
      else if (e.e === 'over') { this.over = true; this.weapon.trigger(false); this.winner = e.winner ?? ''; this.onOver(this.sim.rules === 'duel' ? this.winner === me.id : e.won); }
    }
  }
  /** 結算 */
  get result() { const s = Math.round((performance.now() - this.started) / 1000); return { duel: this.sim.rules === 'duel', /** 據點防守守到第幾波 */ siege: this.sim.siege && { wave: this.sim.siege.wave, broke: this.sim.siege.hp <= 0, post: this.sim.siege.post.name }, winner: this.sim.players.get(this.winner)?.name ?? '', time: tr('{0} 分 {1} 秒', Math.floor(this.sim.time / 60), Math.round(this.sim.time % 60)), wall: s, kills: this.me.kills, accuracy: this.shotN ? Math.min(100, Math.round(this.hitN / this.shotN * 100)) : 0, team: [...this.sim.players.values()].map(p => ({ name: p.name, kills: p.kills, me: p === this.me })) }; }
}
