import * as THREE from 'three';
import { step, zeroAngle } from './core/ballistics';
import { ADS_CONTROL, freeRecoil, RecoilSpring } from './core/recoil';
import type { Reload, Weapon } from './core/weapon';
import type { FireMode, WeaponSpec } from './data/weapons';
import type { Gun } from './weapons/kit';
import { sfx } from './audio';
import { Arms } from './actors/arms';
import { loadBodies } from './actors/body';
import { act, curve, hand, impulse, reach, Spring6, track, type HandAt, type Sound, type V6 } from './viewmodel';

const $ = (id: string) => document.getElementById(id)!;
export const D2R = Math.PI / 180, clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, smooth = THREE.MathUtils.smoothstep;
export interface Bullet { p: THREE.Vector3; v: THREE.Vector3; t: number; o: THREE.Vector3; /** 開槍當時的彈頭資料 */ bc: number; mass: number; pellet: boolean; first?: boolean; hits?: Set<number> }

/** 動作聲：與畫面同一時刻觸發 */
const SOUND: Record<Sound, () => void> = {
  release: () => sfx.click(0, 2400), drag: () => { sfx.slide(); sfx.rustle(.02, .5); }, drop: () => sfx.slide(), index: () => sfx.click(0, 1500, .22), seat: () => { sfx.thunk(); sfx.clack(.012); }, slap: () => sfx.thunk(), bolt: () => { sfx.slide(); sfx.clack(.018); sfx.thunk(.02, .5); },
  rackBack: () => sfx.slide(0, .26), rackGo: () => { sfx.slide(); sfx.clack(.02); sfx.thunk(.024, .6); }, cloth: () => sfx.rustle(), lidOpen: () => { sfx.click(0, 1700, .4); sfx.slide(.03); }, lidShut: () => { sfx.thunk(0, 1.2); sfx.clack(.01); }, belt: () => { for (let i = 0; i < 4; i++) sfx.click(i * .035, 3600 + i * 260, .13); },
};
const NONE: V6 = [0, 0, 0, 0, 0, 0];
/** 試射場與正式遊戲共用同一雙手臂，不重複烘焙 */
let hands: Promise<Arms> | null = null;
/** 第一人稱射擊層：槍身、手臂、後座、彈道與特效。場景、移動與命中由子類別決定。 */
export abstract class Shooter {
  readonly world = new THREE.Scene(); readonly viewScene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(70, 1, .1, 4000); readonly viewCam = new THREE.PerspectiveCamera(55, 1, .01, 10);
  protected gun!: Gun; protected spec!: WeaponSpec; protected weapon!: Weapon; protected rig = new THREE.Group(); protected sway = new THREE.Group();
  protected yaw = 0; protected pitch = 0; protected kick!: RecoilSpring; 
  /** 槍身受力（後座、插匣、上膛）與跟隨視角的慣性 */ protected force = new Spring6(23, .5); protected drift = new Spring6(13, .52); private jolt = new Spring6(17, .42);
  private stride = 0; private lastT = 0; private tossed: { o: THREE.Object3D; v: THREE.Vector3; w: number; t: number } | null = null; /** 衝刺姿勢 0–1 */ protected sprint = 0;
  protected ads = 0; protected keys = new Set<string>(); protected aim = false; protected bullets: Bullet[] = [];
  protected zero = 0;
  protected recoil = 0; // m/s，決定槍身後退量
  protected boltT = 9; protected ejectT = 0; protected pumpT = 0; private pumpWas = 0; protected flash: THREE.Mesh; protected flashT = 0; protected light = new THREE.PointLight(0xffb066, 0, 12); protected wlight = new THREE.PointLight(0xffb066, 0, 25);
  protected puffs: { m: THREE.Mesh; t: number; v: number }[] = []; protected shells: { g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; t: number }[] = [];
  protected marks: THREE.Mesh[] = []; protected markI = 0; protected puffI = 0; protected shellI = 0; protected time = 0; protected look = new THREE.Vector2(); protected wasOptic = true; protected scoped = false;
  protected arms: Arms | null = null;
  active = false; locked = false; readonly ready: Promise<void>;
  /** 移動玩家並設定相機高度；回傳移動量 0–1 */
  protected abstract move(dt: number): number;
  /** 子彈由 p0 飛到 b.p；回傳 true 表示停止 */
  protected abstract collide(b: Bullet, p0: THREE.Vector3): boolean;
  protected onFire() { /* 由子類別回報槍聲 */ }
  protected casingFloor = .065;
  /** 槍身放低的程度：衝刺、換槍、倒地 */ protected lower = 0;
  protected viewSky = new THREE.HemisphereLight(0xe6e4dc, 0x7a6c50, 1.9); protected viewSun = new THREE.DirectionalLight(0xffdcb0, 4.2);
  /** 能否射擊、換彈與切換；換槍、倒地時為 false */ protected get armed() { return true; }
  protected exposure = 1; /** 槍口焰照亮周圍的強度 */ protected glare = 14; /** 煙塵受到的環境光 */ protected ambient = 1;

  constructor(r: THREE.WebGLRenderer) {
    this.cam.rotation.order = 'YXZ'; this.ready = (hands ??= loadBodies().then(() => new Arms(r))).then(a => { this.arms = a; if (this.active) a.equip(this.gun); });
    this.viewScene.add(this.rig, this.viewSky); this.rig.add(this.sway);
    this.viewSun.position.set(-3, 4, 3.2); this.viewScene.add(this.viewSun);
    this.sway.add(this.light); this.world.add(this.wlight);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(.5, .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { a: { value: 0 }, s: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u; uniform float a,s; void main(){ float r=length(u), t=atan(u.y,u.x)+s; float k=.32+.22*pow(abs(cos(t*2.5)),6.)+.1*sin(t*9.+s*7.); float c=smoothstep(k,0.,r); vec3 q=mix(vec3(1.,.42,.12),vec3(1.,.93,.75),c)*c*3.5*a+vec3(1.,.4,.1)*exp(-r*5.)*.5*a*smoothstep(1.,.6,r); gl_FragColor=vec4(q,min(1.,max(q.r,q.b))); }' }));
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
    addEventListener('keydown', e => { if (!this.active) return; this.keys.add(e.code); if (!this.locked || e.repeat || !this.armed) return;
      if (e.code === 'KeyR') this.on(this.weapon.startReload()); if (e.code === 'KeyB') this.on(this.weapon.cycleMode()); if (e.code === 'KeyT' && this.gun.options.optic) this.gun.pose.optic = !this.gun.pose.optic; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.weapon?.trigger(false); });
    addEventListener('mousemove', e => { if (!this.active || !this.locked) return; const s = .0021 * this.cam.fov / 70; this.yaw -= e.movementX * s; this.pitch = clamp(this.pitch - e.movementY * s, -1.4, 1.4); this.look.x += e.movementX; this.look.y += e.movementY; });
    addEventListener('mousedown', e => { if (!this.active || !this.locked) return; if (e.button === 0 && this.armed) this.weapon.trigger(true); if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', e => { if (!this.active) return; if (e.button === 0) this.weapon?.trigger(false); if (e.button === 2) this.aim = false; });
    addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
  }
  /** 展示間與試射場共用的射擊模式 */
  get mode() { return this.weapon.mode; }
  setMode(m: FireMode) { if (this.spec.modes.includes(m)) this.weapon.mode = m; }
  protected equip(gun: Gun, weapon: Weapon) {
    if (this.active && this.gun) this.stow();
    const S = gun.spec; this.gun = gun; this.spec = S; this.zero = zeroAngle(S.zero, S.sightHeight, S.muzzleVelocity, S.bcG7); this.recoil = freeRecoil(S).velocity;
    for (const s of this.shells) { const c = gun.round(false); c.scale.setScalar(.001); c.position.x = -S.casing / 2000; s.g.clear(); s.g.add(c); s.g.visible = false; }
    this.ads = 0; for (const m of ['semi', 'auto'] as const) $(`hud-${m}`).hidden = !S.modes.includes(m); $('hud-key').hidden = S.modes.length < 2;
    $('keys').textContent = ['左鍵射擊', '右鍵瞄準', 'R 換彈', ...(S.modes.length > 1 ? ['B 切換單發／全自動'] : []), ...(gun.options.optic ? ['T 切換瞄具'] : []), 'Shift 屏息', 'WASD 移動'].join('　');
    this.active = true; this.weapon = weapon; this.ejectT = this.pumpT = 0; this.boltT = 9; this.lastT = 0; this.force.clear(); this.drift.clear(); this.force.kick([.1, .35, .1, 2.2, -.5, -1.6]); this.kick = new RecoilSpring(S); this.wasOptic = this.gun.pose.optic; this.sway.add(this.gun.root); this.gun.root.position.set(0, 0, 0); this.gun.root.rotation.set(0, Math.PI / 2, 0); this.arms?.equip(gun); Object.assign(this.gun.pose, { explode: 0, collapsed: 0, cover: 0, bolt: 0, lid: 0, fold: 1 }); this.hud(); }
  private stow() { this.tossed?.o.removeFromParent(); this.tossed = null; this.weapon.trigger(false); this.weapon.reload = null; this.gun.root.removeFromParent(); this.arms?.root.removeFromParent(); Object.assign(this.gun.pose, { bolt: 0, mag: 0, cover: 0, trigger: 0, lid: 0, fold: 0, magVisible: true, rounds: 2, charge: 0, optic: this.wasOptic }); }
  exit() { $('scope').toggleAttribute('hidden', true); this.active = false; this.locked = false; this.aim = false; this.stow(); }

  protected on(evs: string[]) { for (const e of evs) { if (e === 'fire') this.fire(); if (e === 'dry') sfx.click(0, 2600, .35); if (e === 'boltLock' && this.spec.holdOpen) sfx.click(.05, 1800, .4); if (e === 'mode') sfx.click(0, 4200, .35);
      if (e === 'shell') { sfx.click(0, 1500, .4); sfx.slide(.02); this.force.kick([0, .12, -.10, .7, .1, -.3]); }
      if (e === 'reloadStart') this.lastT = 0; } if (evs.length) this.hud(); }
  protected fire() {
    const S = this.spec;
    const hip = 1 - this.ads, still = this.keys.has('ShiftLeft') ? .8 : 1;
    const spread = S.moa / 60 / 2 * D2R + hip * .018 * (1 + this.kick.heat * .6), a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * spread;
    const dir = (a: number, q: number) => new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q + this.zero, -1).normalize().applyQuaternion(this.cam.quaternion).multiplyScalar(S.muzzleVelocity * (S.pellets ? .97 + Math.random() * .06 : 1));
    const from = new THREE.Vector3(0, -S.sightHeight, -.6).applyQuaternion(this.cam.quaternion).add(this.cam.position);
    for (let i = 0; i < (S.pellets?.n ?? 1); i++) this.bullets.push({ p: from.clone(), v: i ? dir(Math.random() * 6.283, Math.sqrt(Math.random()) * spread) : dir(a, q), t: 0, o: this.cam.position.clone(), bc: S.bcG7, mass: S.pellets?.mass ?? S.bulletMass, pellet: !!S.pellets }); this.onFire();
    this.kick.shot((ADS_CONTROL + hip * .25) * still, Math.random()); this.shove0(hip);
    this.boltT = 0; this.gun.pose.cover = 1; this.flashT = .035; (this.flash.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 6; this.flash.scale.setScalar((.6 + Math.random() * .5) * this.gun.view.flash);
    sfx.shot(S.boom ?? (S.stocked ? 1 : .55)); this.ejectT = S.pump ? .34 : 1e-6; if (S.pump) { sfx.slide(.24); sfx.clack(.32); sfx.slide(.42); sfx.clack(.52); }
  }
  /** 擊發瞬間推動槍身：後退為主，手槍另有槍口翻轉；瞄準時只保留沿槍管方向的力 */
  private shove0(hip: number) {
    const k = Math.min(this.recoil, 4.2) * (this.spec.stocked ? 1 : .8), f = this.gun.view.flip, q = () => Math.random() - .5, free = .12 + hip * .88;
    this.force.kick([q() * .16 * k * free, (.05 + .05 * q()) * k * free, .60 * k * (.55 + hip * .45), k * (.50 * free + f * .80), q() * .5 * k * free, q() * 1.5 * k * free]);
  }
  protected eject() {
    sfx.casing();
    const s = this.shells[this.shellI++ % this.shells.length]; this.gun.port.getWorldPosition(s.g.position); s.g.quaternion.copy(this.cam.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)); s.g.visible = true; s.t = 0;
    s.v.set(2.4 + Math.random() * .8, 1.3 + Math.random() * .7, .7 + Math.random() * .5).applyQuaternion(this.cam.quaternion); s.w.set(Math.random() * 14 - 7, 22 + Math.random() * 12, Math.random() * 14 - 7);
  }
  protected puff(p: THREE.Vector3, c: number, size: number, v = .6) { const f = this.puffs[this.puffI++ % this.puffs.length]; f.m.position.copy(p); f.t = 0; f.v = v; f.m.userData.s = size; ((f.m.material as THREE.ShaderMaterial).uniforms.c.value as THREE.Color).set(c).multiplyScalar(this.ambient); f.m.visible = true; }
  protected hud() { const w = this.weapon; $('rounds').textContent = w.chambered && w.mag === this.spec.magSize ? `${w.mag}+1` : String(w.rounds); $('reserve').textContent = `備彈 ${w.reserve}`; $('state').textContent = w.reload ? '換彈中' : ''; for (const m of ['semi', 'auto']) $(`hud-${m}`).classList.toggle('on', w.mode === m); }

  update(dt: number) {
    this.time += dt; const g = this.gun, pose = g.pose, w = this.weapon;
    const k = this.keys, mv = this.move(dt);
    this.ads = clamp(this.ads + (this.aim && !w.reload && this.lower < .3 && this.sprint < .35 ? 1 : -1.15) * dt / clamp(.15 + this.spec.weight * .014, .16, .34), 0, 1); const a = smooth(this.ads, 0, 1);
    // 後座：彈簧回復
    this.kick.update(dt); this.force.update(dt); this.jolt.update(dt);
    const hold = k.has('ShiftLeft') ? .15 : 1, br = .0011 * hold;
    this.cam.rotation.set(this.pitch + this.kick.y + Math.sin(this.time * 1.5) * br + this.jolt.x[3], this.yaw + this.kick.x + Math.cos(this.time * .9) * br * .8 + this.jolt.x[4], this.jolt.x[5]);
    const zoom = this.spec.scope && a > .92; this.cam.fov = zoom ? 2 * Math.atan(Math.tan(23 * D2R) / this.spec.scope!) / D2R : 70 - a * 24; $('scope').toggleAttribute('hidden', !zoom); this.scoped = !!zoom; this.cam.updateProjectionMatrix(); this.viewCam.fov = 58 - a * 20; this.viewCam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    this.rig.position.copy(this.cam.position); this.rig.quaternion.copy(this.cam.quaternion); this.viewCam.position.copy(this.cam.position); this.viewCam.quaternion.copy(this.cam.quaternion);
    this.on(w.update(this.locked ? dt : 0)); // 相機更新後才擊發，子彈才會朝這一幀的瞄準方向
    // 槍身位置：腰射與瞄準之間內插；瞄準時瞄線對齊畫面中心
    const eyeX = g.view.eye(pose), hip = g.view.hip, inv = 1 - a, S = this.spec; this.look.multiplyScalar(Math.exp(-12 * dt)); const lx = clamp(this.look.x * .0005, -.05, .05), ly = clamp(this.look.y * .0005, -.05, .05);
    if (this.ejectT > 0 && (this.ejectT -= dt) <= 0) this.eject();
    const r = w.reload, rt = r ? r.t / r.dur : 0, A = r && !S.shellReload ? act(S, r.empty) : null, load = r && S.shellReload ? reach(r.t / .34) * (1 - reach((r.t - r.dur + .34) / .3)) : 0;
    const m: V6 = A ? curve(A.gun, rt) : load ? [-.035 * load, .075 * load, -.07 * load, .20 * load, .20 * load, -.46 * load] : NONE;
    // 步伐：左右擺動與上下起伏成 8 字形，衝刺時幅度加大
    const spr = smooth(this.sprint, 0, 1), heavy = clamp(S.weight / 4, .45, 2); this.stride += dt * (mv > .05 ? 5.4 + 3.4 * Math.min(mv, 1.6) : 0); const ph = this.stride, bob = mv * (1 + spr * 2.1), bx = Math.cos(ph) * .0052 * bob, by = -Math.abs(Math.sin(ph)) * .0070 * bob + .0035 * bob, breathe = Math.sin(this.time * 1.35) * .0014, idle = Math.sin(this.time * .83 + 1) * .0011;
    // 視角慣性：槍身先落後、再稍微衝過頭
    this.drift.update(dt, [-lx * .22, ly * .20, 0, -ly * 1.0, -lx * 1.25, -lx * 1.7]); const D = this.drift.x, F = this.force.x, sw = inv + a * .10, trip = Math.sin(Math.PI * a) * (this.aim ? 1 : -.6);
    this.sway.position.set(inv * (hip[0] + bx) + m[0] + D[0] * sw + F[0] - spr * .045 + this.lower * .05 + idle * inv, -S.sightHeight - inv * hip[1] + by * (inv + a * .12) + m[1] + D[1] * sw + F[1] - trip * .010 + breathe * inv - spr * .055 - this.lower * .16, eyeX - inv * hip[2] + F[2] + m[2] + spr * .035);
    this.sway.rotation.set(m[3] + D[3] * sw + F[3] - this.lower * .45 - spr * (S.stocked ? .22 : -.10) + Math.sin(ph * 2) * .006 * bob * inv + breathe * 1.8 * inv, inv * .03 + m[4] + D[4] * sw + F[4] + this.lower * .5 + spr * (S.stocked ? .72 : .16) + Math.cos(ph) * .010 * bob * inv, m[5] + D[5] * sw + F[5] - inv * .035 - trip * .05 + this.lower * .25 + spr * (S.stocked ? .30 : .10) + Math.cos(ph) * .012 * bob * inv);
    // 零件動作
    this.boltT += dt; const cyc = this.boltT / .062; pose.bolt = w.boltLocked && this.spec.holdOpen && cyc > .45 ? .94 : cyc < 1 ? Math.sin(Math.PI * Math.min(cyc, 1)) : 0; // 換彈後手動上膛的槍，由下一行處理
    pose.trigger = (w as unknown as { held: boolean }).held && !r ? 1 : 0; pose.mode = { safe: 0, semi: 1, auto: 2 }[w.mode]; pose.charge = pose.mag = 0; pose.magVisible = true; pose.rounds = Math.min(w.mag, 2); let carry = 0;
    if (A) { // 分鏡：零件、聲音與衝擊
      if (A.bolt) pose.bolt = track(A.bolt, rt); if (A.charge) pose.charge = track(A.charge, rt); pose.mag = track(A.mag, rt); carry = track(A.carry, rt); pose.magVisible = rt < A.hide[0] || rt > A.hide[1]; if (rt > A.fresh) pose.rounds = 2;
      if (A.drop !== undefined && this.lastT < A.drop && rt >= A.drop) this.toss(r!.empty);
      for (const h of A.hits) if (this.lastT < h.t && rt >= h.t) { SOUND[h.s](); const v = impulse(h); this.force.kick(v, 1 / Math.sqrt(heavy)); this.jolt.kick([0, 0, 0, v[3] * .055 - v[1] * .12, v[4] * .05, v[5] * .05]); } this.lastT = rt;
    }
    this.special(dt, r, rt, cyc, A); if (g.parts.magazine) g.parts.magazine.rotation.z = 0; g.update();
    if (carry > 0) { const o = g.parts.magazine; o.position.x -= carry * 130; o.position.y -= carry * 170; o.position.z -= carry * 70; o.rotation.z += carry * .5; }
    this.fallMag(dt);
    if (this.arms) { this.rig.updateMatrixWorld(true); this.arms.update(g.root.worldToLocal(this.viewCam.position.clone()), g.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.viewCam.quaternion), ...this.hands(A, r, rt));
      if (load && pose.magVisible && S.shellReload) { const f = (r!.t - S.shellReload.start) / S.shellReload.each % 1, o = g.parts.shell; o.position.lerp(this.arms.held, 1 - reach((f - .36) / .12)); } } // 霰彈先握在掌中，到裝填口才送入
    // 槍口焰
    this.flashT -= dt; const fa = this.flashT > 0 ? 1 : 0; this.flash.visible = fa > 0; this.viewScene.updateMatrixWorld(); g.muzzle.getWorldPosition(this.flash.position); this.flash.quaternion.copy(this.cam.quaternion); (this.flash.material as THREE.ShaderMaterial).uniforms.a.value = fa * (1 - a * .45); this.light.position.copy(this.sway.worldToLocal(this.flash.position.clone())); this.light.intensity = fa * .7; this.wlight.position.copy(this.flash.position); this.wlight.intensity = fa * this.glare;
    const n = Math.max(1, Math.ceil(dt / .002)); this.bullets = this.bullets.filter(b => { for (let i = 0; i < n; i++) { const p0 = b.p.clone(); step(b.p, b.v, b.bc, dt / n); b.t += dt / n; if (this.collide(b, p0) || b.t > 5) return false; } return true; });
    for (const p of this.puffs) { p.t += dt; if (p.t > .9) { p.m.visible = false; continue; } p.m.quaternion.copy(this.cam.quaternion); p.m.position.y += p.v * dt * (1 - p.t); p.m.scale.setScalar(p.m.userData.s * (1 + p.t * 2.2)); (p.m.material as THREE.ShaderMaterial).uniforms.a.value = .7 * (1 - p.t / .9); }
    for (const c of this.shells) { if (!c.g.visible) continue; c.t += dt; if (c.t > 20) { c.g.visible = false; continue; } if (c.v.lengthSq() < .001) continue; c.v.y -= 9.81 * dt; c.g.position.addScaledVector(c.v, dt); const ang = c.w.length() * dt; c.g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(c.w.clone().normalize(), ang));
      const fl = this.casingFloor; if (c.g.position.y < fl) { c.g.position.y = fl; c.v.y *= -.32; c.v.x *= .5; c.v.z *= .5; c.w.multiplyScalar(.4); if (Math.abs(c.v.y) < .35) { c.v.set(0, 0, 0); c.g.rotation.set(0, Math.random() * 6, 0); } } }
    $('cross').style.opacity = String(1 - smooth(this.ads, .1, .5)); $('cross').style.setProperty('--g', `${14 + this.kick.heat * 12 + mv * 5}px`);
  }
  /** 左右手此刻的位置 */
  private hands(A: ReturnType<typeof act> | null, r: Reload | null, rt: number): [HandAt, HandAt] {
    const R: HandAt = { a: 'R', b: 'R', k: 0, arc: 0 }, L = (a: string, b = a, x = 0): HandAt => { const k = reach(x); return { a, b, k, arc: Math.sin(Math.PI * k) }; };
    if (A) return [hand(A.L, rt), hand(A.R, rt)];
    if (!r) return [L('support'), R];
    const q = this.spec.shellReload!, i = (r.t - q.start) / q.each, end = q.start + r.n * q.each; if (i < 0) return [L('support', 'dip', r.t / q.start), R]; if (r.t >= end) return [L('push', 'support', (r.t - end) / .26), R]; const f = i % 1; return [f < .48 ? { ...L('dip', 'load', f / .48), full: true } : f < .72 ? L('load', 'push', (f - .48) / .24) : i > r.n - 1 ? L('push') : L('push', 'dip', (f - .72) / .28), R];
  }
  /** 空彈匣脫離槍身後依重力落下 */
  private toss(empty: boolean) {
    this.tossed?.o.removeFromParent(); const m = this.gun.parts.magazine, o = m.clone(); m.updateWorldMatrix(true, false); m.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.visible = true; this.viewScene.add(o); void empty;
    const down = new THREE.Vector3(-.22, -1, 0).applyQuaternion(o.quaternion).normalize(); this.tossed = { o, v: down.multiplyScalar(.9), w: 1.5 + Math.random() * 2, t: 0 };
  }
  private fallMag(dt: number) { const q = this.tossed; if (!q) return; q.t += dt; q.v.y -= 9.81 * dt; q.o.position.addScaledVector(q.v, dt); q.o.rotateZ(q.w * dt); q.o.rotateX(q.w * .6 * dt); if (q.t > .55) { q.o.removeFromParent(); this.tossed = null; sfx.clatter(); } }
  /** 開膛待擊與泵動槍的動作，覆寫一般閉膛槍的槍機姿態 */
  protected special(dt: number, r: Reload | null, rt: number, cyc: number, A: ReturnType<typeof act> | null) {
    const S = this.spec, pose = this.gun.pose, w = this.weapon;
    if (S.openBolt) {
      const ready = w.mag > 0 ? 1 : 0;
      pose.bolt = cyc < 1 ? 1 - Math.sin(Math.PI * cyc) * (ready || cyc < .5 ? 1 : 0) : ready; if (!ready && cyc >= .5) pose.bolt = 0; pose.charge = 0;
      if (A) { pose.lid = track(A.lid!, rt); pose.rounds = r!.empty && rt < A.fresh ? 0 : rt < A.fresh ? w.mag : 200; if (r!.empty) { pose.charge = track(A.charge!, rt); pose.bolt = track(A.bolt!, rt); } else pose.bolt = 1; } else { pose.lid = 0; pose.rounds = w.mag; }
    }
    if (S.pump) {
      this.pumpT = r?.empty && r.t > r.dur - .5 ? r.t - (r.dur - .5) : this.boltT > .2 ? this.boltT - .2 : 0;
      if (r?.empty && r.t - dt <= r.dur - .5 && r.t > r.dur - .5) { sfx.slide(); sfx.clack(.1); sfx.slide(.2); sfx.clack(.32); }
      const was = this.pumpWas; this.pumpWas = this.pumpT; if (was < .02 && this.pumpT >= .02) this.force.kick([0, .05, .34, 1.5, -.2, -.5]); if (was < .21 && this.pumpT >= .21) this.force.kick([0, -.05, -.40, -1.7, .2, .5]);
      const p = this.pumpT; pose.bolt = smooth(p, 0, .15) * (1 - smooth(p, .2, .38)); pose.charge = 0;
      const q = S.shellReload!, i = r ? (r.t - q.start) / q.each : -1, f = i % 1; pose.magVisible = i > 0 && i < (r?.n ?? 0) && f > .02; pose.mag = pose.magVisible ? f < .5 ? Math.max(.12, .55 * reach((f - .1) / .38)) : .55 + .45 * reach((f - .5) / .24) : 0;
    }
  }
  protected drawWorld(r: THREE.WebGLRenderer) { r.render(this.world, this.cam); }
  render(r: THREE.WebGLRenderer) { r.autoClear = false; r.clear(); const e = r.toneMappingExposure; r.toneMappingExposure = e * this.exposure; this.drawWorld(r); r.toneMappingExposure = e; if (!this.scoped) { r.clearDepth(); r.render(this.viewScene, this.viewCam); } r.autoClear = true; }
  /** 展示間的握持檢視：沿用遊戲中的動作邏輯，由外部相機觀看 */
  demo(dt: number, act: { fire: boolean; aim: boolean }) { this.keys.clear(); this.locked = true; this.aim = act.aim; this.weapon.trigger(act.fire); this.update(dt); this.locked = false; $('scope').toggleAttribute('hidden', true); }
  demoReload(empty: boolean) { const w = this.weapon, S = this.spec; w.trigger(false); w.reload = null; w.reserve = 999; w.mag = empty ? 0 : Math.floor(S.magSize / 2); w.chambered = !empty && !S.openBolt; this.on(w.startReload()); }
  demoRefill() { const w = this.weapon; w.reload = null; w.mag = this.spec.magSize; w.chambered = !this.spec.openBolt; w.reserve = 999; }
  get reloading() { return this.weapon.reload; }
  /** 腰射時槍身的世界矩陣（不含晃動），供展示間相機環繞 */
  hipMatrix() { const h = this.gun.view.hip, m = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(h[0], -this.spec.sightHeight - h[1], this.gun.view.eye(this.gun.pose) - h[2]); return m.premultiply(this.rig.matrixWorld); }
  renderView(r: THREE.WebGLRenderer, c: THREE.Camera) { r.render(this.viewScene, c); }
  resize(a: number) { this.cam.aspect = this.viewCam.aspect = a; this.cam.updateProjectionMatrix(); this.viewCam.updateProjectionMatrix(); }
}
