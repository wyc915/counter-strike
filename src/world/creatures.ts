import * as THREE from 'three';
import { flame } from '../fx';
import { knuckles, type Stance } from '../actors/arms';
import { apply, cycling, type GunState, pose, pumpTime, shellInHand, single } from '../action';
import type { Reload } from '../core/weapon';
import { type Gun, newPose, type Pose } from '../weapons/kit';
import { act, type Sound } from '../viewmodel';
import { bodySwing, drive } from '../batting';
import { sfx } from '../audio';
import type { Sight } from '../core/sights';
import { boneId, loadBodies, loadMaps } from '../actors/body';
import { bulging } from '../actors/imported';
import { FAR } from '../actors/far';
import { LOOKS } from '../actors/monsters';
import { SQUAD } from '../actors/squad';
import { SQUAD_IDS } from '../core/squad';
import { animate, type Gait, type Motion, newMotion, Rig, cycle, STRIDE } from '../actors/rig';
import { Gore, SEAMS } from '../actors/gore';
import { engine, ignite } from '../actors/tools';
import { low, axed } from '../core/limbs';
import type { Mood } from '../audio';
import { type Built, buildLook } from '../actors/skins';
import { base, depth, ground } from '../core/city';
import { SWING } from '../core/melee';
import type { Monster, Player } from '../core/sim';
import { MONSTERS, lookOf, type MonsterId, type Part } from '../data/monsters';
/** 遠距模型：把鄰近頂點併到同一格的代表點，骨架權重與 UV 沿用原頂點 */
function coarse(g: THREE.BufferGeometry, cell: number) {
  const p = g.attributes.position, rep = new Map<number, number>(), to = new Uint32Array(p.count), I: number[] = [], src = g.index!.array; for (let i = 0; i < p.count; i++) { const k = (Math.round(p.getX(i) / cell) + 512) * 1048576 + (Math.round(p.getY(i) / cell) + 512) * 1024 + Math.round(p.getZ(i) / cell) + 512; const q = rep.get(k); if (q === undefined) { rep.set(k, i); to[i] = i; } else to[i] = q; }
  for (let i = 0; i < src.length; i += 3) { const a = to[src[i]], b = to[src[i + 1]], c = to[src[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } const o = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) o.setAttribute(k, v); o.setIndex(I); return o;
}
/** 掛件在遠處用的網格：有登記的照登記，其餘自動簡化；省不到三成就沿用原本的 */
function afar(g: THREE.BufferGeometry) {
  const k = FAR.get(g); if (k !== undefined) return k; const n = (g.index ?? g.attributes.position).count; let o = g;
  if (n > 900) { const c = coarse(g.index ? g : g.clone().setIndex(Array.from({ length: n }, (_, i) => i)), .014); if (c.index!.count < n * .7) o = c; } FAR.set(g, o); return o;
}
const GAIT: Record<MonsterId, Gait> = { walker: 'walk', runner: 'run', crawler: 'crawl', spitter: 'waddle', bloater: 'stomp', leaper: 'prowl', brute: 'stomp', axeman: 'stomp', tyrant: 'stomp', hound: 'quad', croc: 'quad', cow: 'quad', resident: 'walk', husk: 'walk', ravager: 'stomp' }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), damp = THREE.MathUtils.damp;
export interface Strike { id: number; part: Part; /** 打中哪一肢，-1 為其他部位 */ limb: number; p: THREE.Vector3; t: number }
interface Bone { a: THREE.Object3D; b: THREE.Object3D; r: number; part: Part; ext: number; /** 往前的偏移 */ fwd?: number; limb?: number; /** 切面以外的那一段 */ outer?: boolean }
export interface View { group: THREE.Group; rig: Rig; m: Motion; x: number; z: number; yaw: number; bones: Bone[]; heart?: THREE.Object3D; type: MonsterId; hitT: number; step: number; /** 發聲用：上一刻的狀態與 hitT、下次低吟與痛叫的倒數 */ said: string; ouch: number; quiet: number; sore: number; /** 電鋸是否在運轉 */ motor?: boolean; hair?: THREE.Object3D; /** 會鼓起的外觀：肚皮、喉囊的鼓脹程度 */ pump?: THREE.Vector2; near: THREE.Object3D[]; far: THREE.Object3D[]; /** 掛件的近、遠網格；遠的為 null 時不畫 */ extras: { m: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry | null }[]; pool?: THREE.Mesh; r: number; /** 已斷的手腳 */ gone: number; look: string; skins: { m: THREE.SkinnedMesh; g: THREE.BufferGeometry; far: boolean }[]; caps: THREE.Object3D[]; /** 長在手腳上的東西，斷了就跟著掉 */ grown: { o: THREE.Object3D; b: string; limb: number }[]; size: number; /** 離地高度，與貼在牆上的程度 */ y: number; cling: number; /** 剛斷腿時慢慢倒下；bleed 為滴血計時 */ flop: number; bleed: number }
/** 隊友舉槍時槍身的位置與朝向：步槍以槍托抵住右肩，手槍雙手前伸。左手搆不到護木時，整把槍往後收 */
function aimPlace(r: Rig, st: Stance, pitch: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch), c = r.at('chest').clone(); if (st.melee) return { p: new THREE.Vector3(-.12, .02, .34).applyQuaternion(q).add(c), q }; if (st.pistol) return { p: new THREE.Vector3(-.03, .07, .44).applyQuaternion(q).add(c).add(new THREE.Vector3(0, .15, 0)), q };
  const p = new THREE.Vector3(.095, .075, .070).applyQuaternion(r.quat(r.id('chest'))).add(r.at('armR')).add(new THREE.Vector3(0, 0, -st.butt).applyQuaternion(q)), sh = r.at('armL').clone(), back = new THREE.Vector3(0, 0, -.01).applyQuaternion(q), l = st.support.clone().applyQuaternion(q).add(p);
  for (let i = 0; i < 14 && l.distanceTo(sh) > .505; i++) { l.add(back); p.add(back); } const gap = sh.sub(l), far = gap.length() - .505; if (far > 0) p.addScaledVector(gap.normalize(), far); /* 大仰角的重槍：整把往左肩靠 */ return { p, q };
}
function aimAt(r: Rig, st: Stance, pitch: number) { const { p, q } = aimPlace(r, st, pitch); st.pose(r, p, q); }
/** 隊友手上那把槍的動作。零件與握點都借用第一人稱那把槍計算，算完就還原，所以兩邊看到的動作一定相同 */
class MateGun {
  readonly st: GunState; readonly rel = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; busy = false; on = false; rate = 16; /** 換彈時放低槍身、低頭的程度 */ low = 0; dropped: THREE.Object3D | null = null;
  private pairs: [THREE.Object3D, THREE.Object3D][] = []; private mag?: THREE.Object3D; private base: Pose; private src: unknown = null; private was: { r: Reload | null; t: number; boltT: number; n: number; pump: number } = { r: null, t: 0, boltT: 9, n: 0, pump: 0 };
  constructor(readonly gun: Gun, shown: THREE.Object3D, sight: Sight) {
    this.st = { S: gun.spec, r: null, boltT: 9, mag: gun.spec.magSize, reserve: 0, rounds: gun.spec.magSize + 1, held: false }; this.base = { ...newPose(), optic: sight };
    for (const [id, a] of Object.entries(gun.parts)) { const b = shown.getObjectByName(id); if (!b) continue; if (id === 'magazine') this.mag = b; const walk = (x: THREE.Object3D, y: THREE.Object3D) => { this.pairs.push([x, y]); x.children.forEach((c, i) => { if (y.children[i]) walk(c, y.children[i]); }); }; walk(a, b); }
  }
  step(dt: number, p: Player, alive: boolean, sound: (s: Sound) => void) {
    const st = this.st, L = p.load; st.boltT += dt; if (st.r) st.r.t = Math.min(st.r.t + dt, st.r.dur);
    if (L && L !== this.src) { this.src = L; st.mag = L.mag; st.rounds = L.mag + L.ch; const q = L.r;
      if (!q) st.r = null; else { const [t, dur, f, n, loaded] = q, o = st.r; st.r = { t: o && o.dur === dur && Math.abs(o.t - t) < .3 ? o.t + (t - o.t) * .15 : t, dur, empty: !!(f & 1), clip: !!(f & 2), n, loaded }; st.reserve = n - loaded; } } // 時間在本地推進，封包只做微調，動作才不會一格一格跳
    if (!alive) st.r = null; if (!st.r && this.mag) this.gun.load?.(this.mag, st.mag); // 透明彈匣沒在動作時也要對上剩餘彈數
    const S = st.S, r = st.r, tail = S.boltAction ?? (S.pump ? .62 : .12), now = !!S.melee || !!r || st.boltT < tail; this.on = now || this.busy; this.busy = now; this.rate = this.on ? THREE.MathUtils.damp(this.rate, 600, 12, dt) : 16; // 開始時由平滑漸漸變成緊跟，手才不會慢半拍而脫離彈匣；中斷時平滑收回
    this.low = r ? THREE.MathUtils.smoothstep(r.t, 0, .28) * (1 - THREE.MathUtils.smoothstep(r.t, r.dur - .3, r.dur)) : 0;
    // 聲音：與第一人稱同一時刻
    const w = this.was, fresh = r && (!w.r || r.t < w.t - .2), t0 = fresh ? r.t < .4 ? 0 : r.t : w.t;
    if (r) { const x = r.t / r.dur, x0 = t0 / r.dur; if (!S.shellReload || r.clip) { const A = act(S, r.empty); for (const h of A.hits) if (x0 < h.t && x >= h.t) sound(h.s); if (A.drop !== undefined && x0 < A.drop && x >= A.drop && this.mag) this.dropped = this.mag; }
      else { const q = S.shellReload, n = Math.min(r.n, Math.floor((r.t - q.start) / q.each)); if (!fresh && n > w.n && n > 0) sound('index'); w.n = n; if (S.boltAction) { const a = q.start * .42, b = r.dur - q.end * .58; if (t0 < a && r.t >= a) sound('rackBack'); if (single(S, r).c >= 0 && t0 < b && r.t >= b) sound('rackGo'); } } }
    if (cycling(st)) { const u = st.boltT / S.boltAction!, v = w.boltT / S.boltAction!; if (v < .36 && u >= .36) sound('rackBack'); if (v < .64 && u >= .64) sound('rackGo'); }
    if (S.pump) { const u = pumpTime(st); if (w.pump < .02 && u >= .02) sound('rackBack'); if (w.pump < .21 && u >= .21) sound('rackGo'); w.pump = u; }
    w.r = r; w.t = r?.t ?? 0; w.boltT = st.boltT;
  }
  /** 擺好槍、零件與雙手 */
  run(R: Rig, stance: Stance, pitch: number) {
    const g = this.gun, st = this.st, r = st.r, keep = { ...g.pose }, old = this.pairs.map(([a]) => [a.position.clone(), a.quaternion.clone(), a.visible] as const);
    Object.assign(g.pose, this.base, { mode: g.spec.openBolt ? 2 : 1 }); const T = pose(st, g.pose), far = g.pose.mag; if (!g.spec.shellReload) { if (far > .3) g.pose.mag = .5 - .2 * Math.exp(-(far - .3) / .2); T.carry *= .35; } apply(g, T.carry); // 第一人稱的彈匣會移到畫面外，隊友的手臂搆不到那麼遠
    // 槍身位移由鏡頭座標換成角色座標；肩射時槍在臉旁，換彈時整把放低才不會擋住臉
    const m = g.spec.melee ? bodySwing(st.boltT / SWING) : T.gun, e = new THREE.Quaternion().setFromEuler(new THREE.Euler(m[3], m[4], m[5])), low = this.low; e.set(-e.x, e.y, -e.z, e.w);
    const q = new THREE.Quaternion(), p = new THREE.Vector3(), aim = aimPlace(R, stance, pitch * (1 - low * .6)); q.copy(aim.q); p.copy(g.spec.melee ? R.at('chest') : aim.p).add((g.spec.melee ? new THREE.Vector3(-m[0], m[1], -m[2]) : new THREE.Vector3(-m[0] + LOW[0] * low, m[1] * .5 + LOW[1] * low, -m[2] * .4 + LOW[2] * low)).applyQuaternion(q)); q.multiply(e);
    const hq = R.quat(R.id('hips')), hp = R.at('hips'), at = (x: number) => new THREE.Vector3(x, .085, .125).applyQuaternion(hq).add(hp), shell = r && st.S.pump && g.pose.magVisible ? shellInHand(st.S, r) : 0;
    const rel = stance.act(R, p, q, g, T.L, T.R, { L: at(.125), R: at(-.135) }, shell); this.rel.p.copy(rel.p); this.rel.q.copy(rel.q);
    for (const [a, b] of this.pairs) { b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.visible = a.visible; } if (g.load && this.mag) g.load(this.mag, g.pose.rounds);
    Object.assign(g.pose, keep); g.load?.(g.parts.magazine, keep.rounds); this.pairs.forEach(([a], i) => { a.position.copy(old[i][0]); a.quaternion.copy(old[i][1]); a.visible = old[i][2]; });
  }
}
/** 換彈時槍身放低的位移（右、上、前，m） */
const LOW = [0, -.07, .03];
/** 爬行或倒地的人在深水裡浮著，背露出水面；死後慢慢沉下去 */
const afloat = (x: number, z: number, y: number, body: number, dead: number) => Math.max(0, depth(x, z, y) - body) * Math.max(0, 1 - dead * .4);
/** 怪物與隊友的畫面表現，並提供命中部位查詢 */
export class Creatures {
  readonly root = new THREE.Group(); views = new Map<number, View>(); mates = new Map<string, View & { gun?: THREE.Object3D; id: string; look: string; tag: THREE.Sprite; pitch: number; crouch: number; act?: MateGun }>(); private lods = new Map<string, (THREE.BufferGeometry | null)[]>(); private built = new Map<string, Built>(); private free = new Map<string, View[]>(); private frustum = new THREE.Frustum(); private pm = new THREE.Matrix4(); private frame = 0;
  /** 叫聲與倒地聲；look 為外觀（感染者有兩種） */ onVoice: (look: string, mood: Mood | 'fall', x: number, z: number) => void = () => { /* 由遊戲設定 */ };
  onStep: (x: number, z: number, who: string, pace: number, y: number) => void = () => { /* 由遊戲設定 */ };
  constructor(private r: THREE.WebGLRenderer, private tier: number, private guns: (id: string, sight: Sight) => THREE.Object3D | undefined, private stance: (id: string) => Stance | undefined = () => undefined, private real: (id: string) => Gun | undefined = () => undefined, private sound: (id: string, s: Sound) => void = () => { /* 由遊戲設定 */ }) {}
  static readonly names = Object.keys(LOOKS);
  /** 隊員外觀；不認得的名稱一律用第一位 */ static squad = (id: string) => (id in SQUAD ? id : SQUAD_IDS[0]) as keyof typeof SQUAD;
  /** 下載貼圖並建好外觀 */
  async load(name: string) { const mate = SQUAD[name as keyof typeof SQUAD]; await Promise.all([loadBodies(), loadMaps(name, this.tier < 2), LOOKS[name]?.model?.face && loadMaps(LOOKS[name].model!.face!.from, this.tier < 2), mate && loadMaps('soldier', this.tier < 2)]); if (!this.built.has(name)) { const B = buildLook(this.r, mate ?? LOOKS[name], 1024, name); if (mate) knuckles(B.A); this.built.set(name, B); if (!mate) this.slice(name, B); } }
  /** 先切好每一肢，打斷當下才不會卡頓 */
  private slice(name: string, B: Built) { const G = this.gore(name); for (const q of [B.skin, B.cloth, B.armor]) if (q) for (let l = 0; l < 4; l++) { G.body(q.geo, 1 << l); G.limb(q.geo, l); } for (let l = 0; l < 4; l++) { G.cap(l, false); const c = G.cap(l, true); if (!this.sample) { this.sample = c; c.visible = false; this.root.add(c); } } }
  /** 讓斷面材質隨場景一起編譯 */ private sample?: THREE.Object3D;
  private silent = false; private floor = ground;
  /** 鏡中的自己：沿用同一份外觀與動作，站在平地上、不出聲 */
  twin() { const c = new Creatures(this.r, this.tier, this.guns, this.stance, this.real); c.built = this.built; c.lods = this.lods; c.silent = true; c.floor = () => 0; return c; }
  /** 先在背景下載，進場時就不必等 */
  prefetch() { for (const n of [...Creatures.names, 'soldier']) loadMaps(n, this.tier < 2).catch(() => { /* 進場時會重試 */ }); }
  /** 展示間用的單獨一隻 */
  exhibit(type: MonsterId, look: string = type) { const v = this.shown.get(look) ?? this.make(look, type); this.shown.set(look, v); this.whole(v); v.m = newMotion(GAIT[type], .82); v.group.visible = true; v.group.position.set(0, 0, 0); v.group.rotation.y = 0; this.detail(v, 0); animate(v.rig, v.m, 1); return v; }
  /** 電鋸的引擎：斷了右手或倒下就熄火。回傳轉速 0–1，沒有在運轉時為 -1 */
  static motor(v: View) { if (v.look !== 'axeman2') return -1; const m = v.m, on = m.dead < 0 && axed(v.type, v.gone); if (v.motor !== on) { v.motor = on; for (const q of v.grown) ignite(q.o, on); } return !on ? -1 : m.attack > .05 && m.attack < .85 ? 1 : THREE.MathUtils.smoothstep(m.speed, 1.6, 3.2) * .75; }
  /** 每格回報附近運轉中的電鋸；bite 為正鋸進東西 */ onMotor: (id: number, x: number, z: number, rev: number, bite: boolean) => void = () => { /* 由遊戲設定 */ };
  private shown = new Map<string, View>();
  private make(look: string, type: MonsterId): View {
    const pool = this.free.get(look); if (pool?.length) { const v = pool.pop()!; this.whole(v); v.group.visible = true; if (v.pool) v.pool.visible = false; return v; }
    const B = this.built.get(look)!, rig = new Rig(B.A), group = new THREE.Group(), H = B.A.height, k = H / 1.75, sph = new THREE.Sphere(new THREE.Vector3(0, H * .45, 0), Math.max(H * .95, B.A.body?.span ?? 0)); group.add(rig.root); let hair: THREE.Object3D | undefined; const near: THREE.Object3D[] = [], far: THREE.Object3D[] = [], skins: View['skins'] = [];
    let L = this.lods.get(look); if (!L) this.lods.set(look, L = [B.skin, B.cloth, B.armor].map(q => q && coarse(q.geo, .024 * k)));
    const skin = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const s = new THREE.SkinnedMesh(g, m); s.bind(rig.sk, new THREE.Matrix4()); s.castShadow = cast; s.receiveShadow = true; s.boundingSphere = sph; group.add(s); return s; };
    const sac = B.bulge && bulging(B.skin.mat as THREE.Material, B.bulge);
    [B.skin, B.cloth, B.armor].forEach((q, i) => { if (!q) return; const mat = sac && !i ? sac.mat : q.mat, n = skin(q.geo, mat, true), f = skin(L[i]!, mat, true); near.push(n); f.visible = false; far.push(f); skins.push({ m: n, g: q.geo, far: false }, { m: f, g: L[i]!, far: true }); }); if (B.hair) hair = skin(B.hair.geo, B.hair.mat, false);
    let heart: THREE.Object3D | undefined; const extras: View['extras'] = [], grown: View['grown'] = [], bone = (n: string) => rig.sk.getBoneByName(n)!; for (const [b, o] of B.attach) { const c = o.clone(); c.traverse(x => { x.castShadow = !x.name.startsWith('thin'); const m = x as THREE.Mesh; if (!m.isMesh || m.name.startsWith('thin') || m.name === 'heart') return; const f = afar(m.geometry); if (f !== m.geometry) extras.push({ m, near: m.geometry, far: f }); }); bone(b).add(c); if (c.name === 'heart') heart = c; if (o.userData.limb !== undefined) grown.push({ o: c, b, limb: o.userData.limb }); }
    const thick = B.A.thick ?? 1, fat = !!B.bulge, bones: Bone[] = [{ a: bone('hips'), b: bone('chest'), r: .155 * k * thick, part: 'torso', ext: 0 }, { a: bone('armL'), b: bone('armR'), r: .10 * k * Math.min(thick, 1.3), part: 'torso', ext: 0 }, { a: bone('neck'), b: bone('head'), r: .06 * k, part: 'head', ext: 0 }, type === 'bloater' ? { a: bone('head'), b: bone('head'), r: .175, part: 'head', ext: -.02, fwd: .15 } : type === 'tyrant' ? { a: bone('head'), b: bone('head'), r: .19, part: 'head', ext: .02, fwd: .13 } : { a: bone('head'), b: bone('head'), r: .118 * k * (type === 'brute' || type === 'axeman' ? 1.1 : 1), part: 'head', ext: .085 * k }];
    for (const s of ['L', 'R']) { const l = +(s === 'R'), big = type === 'tyrant' ? 1.9 : fat ? 1.6 : type === 'brute' ? 1.35 : type === 'axeman' ? 1.25 : 1; bones.push({ a: bone('arm' + s), b: bone('fore' + s), r: .062 * k * big, part: 'limb', ext: 0, limb: l }, { a: bone('fore' + s), b: bone('hand' + s), r: .05 * k * big, part: 'limb', ext: 0, limb: l, outer: true }, { a: bone('thigh' + s), b: bone('shin' + s), r: .088 * k * (type === 'tyrant' ? 1.3 : fat ? 1.5 : 1), part: 'limb', ext: 0, limb: l + 2 }); bones.push({ a: bone('shin' + s), b: bone('foot' + s), r: .062 * k * (type === 'tyrant' ? 1.4 : fat ? 1.65 : 1), part: 'limb', ext: 0, limb: l + 2, outer: true }); }
    if (fat) { // 脹大的肚子、垂肉與厚肩膀
      bones.push({ a: bone('hips'), b: bone('hips'), r: .27, part: 'torso', ext: .05, fwd: .10 }, { a: bone('chest'), b: bone('chest'), r: .24, part: 'torso', ext: .05, fwd: .02 }, { a: bone('head'), b: bone('head'), r: .10, part: 'head', ext: .01, fwd: .05 });
      for (const s of ['L', 'R']) bones.push({ a: bone('arm' + s), b: bone('arm' + s), r: .125, part: 'torso', ext: .01 }, { a: bone('thigh' + s), b: bone('thigh' + s), r: .185, part: 'torso', ext: .04 }, { a: bone('foot' + s), b: bone('toe' + s), r: .065, part: 'limb', ext: 0, limb: +(s === 'R') + 2, outer: true });
    }
    if (type === 'tyrant') { // 駝背、肩膀、手掌與腳掌
      bones.push({ a: bone('chest'), b: bone('chest'), r: .34, part: 'torso', ext: .40, fwd: -.12 });
      for (const s of ['L', 'R']) { const l = +(s === 'R'); bones.push({ a: bone('arm' + s), b: bone('arm' + s), r: .20, part: 'torso', ext: .02 }, { a: bone('hand' + s), b: bone('f33' + s), r: .12, part: 'limb', ext: 0, limb: l, outer: true }, { a: bone('foot' + s), b: bone('toe' + s), r: .10, part: 'limb', ext: 0, limb: l + 2, outer: true }); }
    }
    if (B.A.body?.hits) bones.splice(0, bones.length, ...B.A.body.hits.map(q => ({ ...q, a: bone(q.a), b: bone(q.b), ext: q.ext ?? 0 })));
    group.userData.look = look; return { group, rig, pump: sac?.pump, m: newMotion(GAIT[type], .5), x: 0, z: 0, yaw: 0, bones, heart, type, hitT: 9, step: 0, hair, near, far, extras, r: Math.max(H * .75, B.A.body?.span ?? 0), gone: 0, look, skins, caps: [], grown, size: 1, y: 0, cling: 0, flop: 0, bleed: 0, said: '', ouch: 9, quiet: 0, sore: 0 };
  }
  private drop(v: View) { v.group.visible = false; v.group.removeFromParent(); const k = v.group.userData.look as string; const l = this.free.get(k); if (l) l.push(v); else this.free.set(k, [v]); }
  private detail(v: View, d: number) { const n = d < 12; if (v.hair) v.hair.visible = n || v.type === 'axeman' && d < 45; // 長髮遮著臉，太早消失看得出來
    for (const o of v.near) o.visible = n; for (const o of v.far) o.visible = !n; for (const q of v.extras) { if (q.far) q.m.geometry = n ? q.near : q.far; else q.m.visible = n; } }
  clear() { for (const v of this.views.values()) this.drop(v); this.views.clear(); for (const v of this.mates.values()) v.group.removeFromParent(); this.mates.clear(); for (const q of this.meat) this.discard(q); this.meat = []; for (const q of this.litter) q.o.removeFromParent(); this.litter = []; }
  // ── 斷肢 ──
  /** 斷肢當下、之後的滴血，由遊戲設定聲音與血跡 */
  onSever: (p: THREE.Vector3, dir: THREE.Vector3, torn: boolean) => void = () => { /* 由遊戲設定 */ }; onBleed: (p: THREE.Vector3) => void = () => { /* 由遊戲設定 */ };
  private gores = new Map<string, Gore>(); private meat: Meat[] = [];
  private gore(look: string) { let g = this.gores.get(look); if (!g) this.gores.set(look, g = new Gore(this.built.get(look)!)); return g; }
  /** 站著或倒地爬行時的步態 */ static gait = (type: MonsterId, gone: number): Gait => low(type, gone) ? 'crawl' : GAIT[type];
  private whole(v: View) { v.m.gone = 0; if (!v.gone) return; v.gone = 0; v.flop = 0; for (const s of v.skins) s.m.geometry = s.g; for (const c of v.caps) c.removeFromParent(); v.caps = []; for (const q of v.grown) q.o.visible = true; }
  /** 讓畫面上的身體少掉指定的手腳；fling 為斷肢飛出的方向，省略時不掉出斷肢 */
  sever(v: View, gone: number, fling?: THREE.Vector3) {
    if (!gone) { this.whole(v); return; } const G = this.gore(v.look), fresh = gone & ~v.gone; if (!fresh) return; if (fresh & 12 && !(v.gone & 12)) v.flop = 1.1; v.gone = v.m.gone = gone; v.bleed = 0; for (const s of v.skins) s.m.geometry = G.body(s.g, gone);
    const torn = fresh === 15; for (const q of v.grown) if (fresh >> q.limb & 1) q.o.visible = false; v.group.updateMatrixWorld(true);
    for (let l = 0; l < 4; l++) if (fresh >> l & 1) { const b = v.rig.sk.getBoneByName(SEAMS[l][0])!, c = G.cap(l, false); b.add(c); v.caps.push(c); if (fling) this.fling(v, l, torn ? b.getWorldPosition(V()).sub(v.group.position).setY(0).normalize().multiplyScalar(2.2) : fling, torn); }
  }
  /** 斷下的手腳：凍結當下的姿勢，拋出後平躺在地上 */
  private fling(v: View, l: number, dir: THREE.Vector3, torn = false) {
    const G = this.gore(v.look), B = this.built.get(v.look)!, rig = new Rig(B.A), inner = new THREE.Group(), o = new THREE.Group(), k = B.A.height / 1.75; v.rig.sk.bones.forEach((b, i) => { rig.sk.bones[i].position.copy(b.position); rig.sk.bones[i].quaternion.copy(b.quaternion); });
    const [a, b, c] = SEAMS[l], cap = G.cap(l, true); v.group.updateMatrixWorld(true); const at = v.rig.sk.getBoneByName(b)!.getWorldPosition(V()), end = v.rig.sk.getBoneByName(c)!.getWorldPosition(V()).sub(at), top = v.caps[v.caps.length - 1].getWorldPosition(V()).sub(at);
    inner.position.copy(v.group.position).sub(at); inner.quaternion.copy(v.group.quaternion); inner.scale.copy(v.group.scale); inner.add(rig.root); rig.sk.bones[boneId(a)].add(cap); const ball = new THREE.Sphere(at.clone().sub(v.group.position).applyQuaternion(v.group.quaternion.clone().invert()).divide(v.group.scale), .7 * k);
    if (!torn) for (const q of v.grown) if (q.limb === l) { const fine = new Map(v.extras.map(x => [x.far, x.near])), c = q.o.clone(); c.visible = true; /* 掉在地上的會被走近看，一律用近的網格 */ c.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; m.geometry = fine.get(m.geometry) ?? m.geometry; if (FAR.get(m.geometry) === null) m.visible = true; }); ignite(c, false); rig.sk.bones[boneId(q.b)].add(c); }
    for (const s of v.skins) if (!s.far) { const m = new THREE.SkinnedMesh(G.limb(s.g, l), s.m.material); m.bind(rig.sk, new THREE.Matrix4()); m.castShadow = true; m.receiveShadow = true; m.boundingSphere = ball; inner.add(m); }
    o.add(inner); o.position.copy(at); this.root.add(o); const side = V(dir.z, 0, -dir.x), u = Math.random() - .5;
    this.meat.push({ o, sk: rig.sk, v: dir.clone().multiplyScalar(1.1 + Math.random() * 1.3).addScaledVector(side, u * 1.6).setY(1.2 + Math.random() * 1.6), axis: side.clone().addScaledVector(dir, u).normalize(), w: 5 + Math.random() * 6, t: 0, pts: [top, V(), end], r: (l < 2 ? .042 : .062) * k * (B.A.thick ?? 1), floor: null, hops: 0 });
    while (this.meat.length > [6, 10, 14][this.tier]) this.discard(this.meat.shift()!); this.onSever(top.clone().add(at), dir, torn);
  }
  private discard(q: Meat) { q.o.removeFromParent(); q.sk.dispose(); }
  private tumble(dt: number) {
    const q1 = new THREE.Quaternion(), p = V();
    this.meat = this.meat.filter(q => {
      q.t += dt; const o = q.o, lowest = () => Math.min(...q.pts.map(e => p.copy(e).applyQuaternion(o.quaternion).y)) - q.r, g = this.floor(o.position.x, o.position.z);
      if (!q.floor) { q.v.y -= 9.81 * dt; o.position.addScaledVector(q.v, dt); o.quaternion.premultiply(q1.setFromAxisAngle(q.axis, q.w * dt)); if (o.position.y + lowest() <= g && q.v.y < 0) { if (!q.hops++) { q.v.multiplyScalar(.45); q.v.y = 1.1; q.w *= .4; this.onBleed(p.copy(o.position).setY(g)); } else { const d = q.pts[2].clone().sub(q.pts[0]).applyQuaternion(o.quaternion).normalize(), f = d.clone().setY(0); q.floor = q1.clone().setFromUnitVectors(d, f.lengthSq() > .01 ? f.normalize() : V(1)).multiply(o.quaternion); } } }
      else if (q.t < 20) { o.quaternion.slerp(q.floor, 1 - Math.exp(-14 * dt)); o.position.y = damp(o.position.y, g - lowest(), 18, dt); } else o.position.y -= dt * .08;
      if (q.t > 23) this.discard(q); return q.t <= 23;
    });
  }
  /** 由狀態變化決定何時出聲，連線的隊友也聽得到：閒晃低吟、出手、中彈、倒下。發現與追擊的叫聲由遊戲發出 */
  private speak(v: View, q: Monster, dt: number, d: number) {
    const was = v.said, hit = q.hitT < v.ouch - .05; v.said = q.state; v.ouch = q.hitT; v.quiet -= dt; if (d > 70) return;
    if (q.state === 'dead') { if (was !== 'dead') { if (q.gone !== 15) this.onVoice(v.look, 'die', v.x, v.z); v.quiet = q.gone === 15 ? 0 : .55; } else if (v.quiet <= 0 && v.quiet + dt > 0 && q.t < 2 && q.gone !== 15) this.onVoice(v.look, 'fall', v.x, v.z); return; }
    if (q.state === 'attack' && was !== 'attack') { if ((q.style < 3 || q.style === 5) && q.type !== 'spitter') this.onVoice(v.look, 'attack', v.x, v.z); v.quiet = Math.max(v.quiet, .8); return; }
    if (hit && q.hitT < .3 && v.sore <= 0) { v.sore = MONSTERS[q.type].tier === '一般' ? .45 : 1.4; this.onVoice(v.look, 'hurt', v.x, v.z); }
    v.sore -= dt; if (q.state === 'idle' && v.quiet <= 0) { v.quiet = 6 + Math.random() * 11; if (d < 32) this.onVoice(v.look, 'idle', v.x, v.z); }
  }
  update(dt: number, list: Monster[], cam: THREE.PerspectiveCamera) {
    this.tumble(dt); engine.value = (engine.value + dt) % 1000;
    this.frame++; this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const seen = new Set<number>(), sp = new THREE.Sphere();
    for (const q of list) {
      seen.add(q.id); let v = this.views.get(q.id); const S = MONSTERS[q.type], fresh = !v; if (!v) { v = this.make(lookOf(q.type, q.id), q.type); this.views.set(q.id, v); this.root.add(v.group); v.m = newMotion(GAIT[q.type], q.seed); v.x = q.x; v.z = q.z; v.yaw = q.yaw; v.y = q.y; v.cling = 0; v.m.air = v.m.down = v.m.hang = 0; v.hitT = 9; v.said = q.state; v.quiet = 2 + Math.random() * 9; v.ouch = 9; v.sore = 0; v.size = S.tier === 'Boss' ? 1 : .95 + q.seed * .1; v.group.scale.setScalar(v.size); }
      v.x = damp(v.x, q.x, 14, dt); v.z = damp(v.z, q.z, 14, dt); let a = q.yaw - v.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); v.yaw += a * (1 - Math.exp(-10 * dt)); if (q.gone !== v.gone) this.sever(v, q.gone, fresh ? undefined : V(Math.sin(q.hitDir + q.yaw), 0, Math.cos(q.hitDir + q.yaw))); if (q.state !== 'dead') v.m.gait = Creatures.gait(q.type, v.gone); v.flop = Math.max(0, v.flop - dt); const m = v.m, H = v.rig.A.height, d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
      this.speak(v, q, dt, d);
      m.time += dt; m.speed = damp(m.speed, q.speed, 8, dt); const before = m.phase; m.phase += m.speed * dt / cycle(v.rig.A, m); if (Math.floor(before * 2) !== Math.floor(m.phase * 2) && d < 40 && q.state !== 'dead') this.onStep(v.x, v.z, q.type === 'axeman' && (m.speed > 2 || !axed(q.type, v.gone)) ? 'axerush' : v.look === 'axeman2' ? 'plod' : q.type, 1, v.y); m.attack = q.state === 'attack' ? Math.min(1, q.t / S.attack) : -1; m.style = q.style; swell(v); if (q.type === 'leaper') { v.y = damp(v.y, q.y, 20, dt); m.air = damp(m.air ?? 0, q.act === 3 ? 1 : 0, 14, dt); m.down = q.act === 4 && q.state !== 'dead' ? (m.down ?? 0) + dt : 0; } m.dead = q.state === 'dead' ? q.t : -1; m.hit = q.hitT < .5 ? Math.exp(-q.hitT * 7) * (S.tier === '一般' ? 1 : .35) : 0; m.hitDir = q.hitDir; m.look = damp(m.look, q.look, 6, dt); { const rev = Creatures.motor(v); if (rev >= 0 && d < 80) this.onMotor(q.id, v.x, v.z, rev, m.style === 2 && m.attack > .44 && m.attack < .78); }
      v.group.position.set(v.x, (v.y < .3 ? ground(v.x, v.z) : base(v.x, v.z)) - (q.state === 'dead' ? Math.max(0, q.t - 26) * .12 : 0) + v.y + (low(q.type, v.gone) ? afloat(v.x, v.z, v.y, .30, q.state === 'dead' ? q.t : 0) : 0), v.z); if (q.type === 'leaper') perch(v, q, dt, fresh); else v.group.rotation.y = v.yaw; sp.center.set(v.x, v.y + H / 2, v.z); sp.radius = Math.max(H, v.r); const vis = this.frustum.intersectsSphere(sp) || d < 7; this.detail(v, d);
      if (fresh || vis && (d < 28 || (this.frame + q.id) % (d < 55 ? 2 : 3) === 0) && !(q.state === 'dead' && q.t > 4)) animate(v.rig, m, fresh ? 1 : 1 - Math.exp(-(q.state === 'dead' ? 26 : v.flop > 0 ? 5 + (1.1 - v.flop) * 6 : 18) * dt * (d < 28 ? 1 : 2.5)));
      if (v.gone && vis && d < 30 && (q.state !== 'dead' || q.t < 1.5) && Math.floor(drips(v.bleed)) !== Math.floor(drips(v.bleed += dt))) this.onBleed(v.caps[Math.floor(Math.random() * v.caps.length)].getWorldPosition(V()));
      if (q.state === 'dead' && q.t > .8) { if (!v.pool) { v.pool = new THREE.Mesh(POOL, POOLM); this.root.add(v.pool); } v.pool.visible = true; const g = Math.min(1, (q.t - .8) / 5); v.pool.position.set(v.x, v.group.position.y + .012, v.z); if (q.t > 26) v.pool.position.y = -.1; v.pool.scale.setScalar(.25 + g * (S.tier === '一般' ? .75 : 1.3)); v.pool.rotation.y = q.id; }
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { if (v.pool) v.pool.visible = false; this.drop(v); this.views.delete(id); }
  }
  /** 隊友開槍的槍口火光 */
  flash(id: string) { const v = this.mates.get(id); if (!v?.gun) return; if (v.act?.gun.spec.melee) { v.act.st.boltT = 0; return; } if (v.act) { v.act.st.boltT = 0; v.act.busy = true; } let f = v.gun.getObjectByName('flash') as THREE.Mesh | undefined; if (!f) { f = flame(); f.name = 'flash'; { const q = (f.material as THREE.ShaderMaterial).uniforms; q.a.value = 5; q.dim.value.set(.30, .30); } const b = new THREE.Box3().setFromObject(v.gun.children[0]), inv = v.gun.matrixWorld.clone().invert(), c = [b.min, b.max].map(p => p.clone().applyMatrix4(inv)); f.position.z = Math.max(c[0].z, c[1].z) + .05; v.gun.add(f); } (f.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 7; f.visible = true; clearTimeout(f.userData.t); f.userData.t = setTimeout(() => { f.visible = false; }, 45); }
  private litter: { o: THREE.Object3D; v: THREE.Vector3; w: number; t: number; floor: number }[] = [];
  /** 隊友的空彈匣脫手落地 */
  private toss(a: MateGun) {
    const m = a.dropped!, o = m.clone(); a.dropped = null; m.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.visible = true; const v = new THREE.Vector3(-.2, -1, 0).applyQuaternion(o.quaternion).normalize(); if (a.gun.spec.clipReload) { o.children[1].visible = false; v.set(0, 1.4, 0); }
    this.root.add(o); this.litter.push({ o, v, w: 1.5 + Math.random() * 2, t: 0, floor: 0 });
  }
  /** 隊友 */
  team(dt: number, list: Player[]) {
    const seen = new Set<string>(); for (const p of list) { seen.add(p.id); let v = this.mates.get(p.id); const look = Creatures.squad(p.look); if (v && v.look !== look) { v.group.removeFromParent(); this.mates.delete(p.id); v = undefined; } if (!v) { if (!this.built.has(look)) { this.load(look).catch(() => { /* 下一格再試 */ }); continue; } const base = this.make(look, 'walker'), c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d')!; x.font = '600 36px "Noto Sans TC",sans-serif'; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(p.name, 128, 44); x.fillStyle = '#e8efd8'; x.fillText(p.name, 128, 44); const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, fog: false })); tag.scale.set(.9, .225, 1); tag.position.y = 2.1; base.group.add(tag); base.m = newMotion('walk', .5); v = Object.assign(base, { id: p.id, look, tag, pitch: -p.pitch, crouch: +p.crouch }); v.x = p.x; v.z = p.z; this.mates.set(p.id, v); this.root.add(v.group); }
      v.tag.visible = this.tags; const st = this.stance(p.gun), held = p.gun + p.sight; if (v.group.userData.gun !== held) { v.gun?.removeFromParent(); v.gun = undefined; const g = this.guns(p.gun, p.sight)?.clone(); if (g && st) { g.position.set(0, 0, 0); g.rotation.set(0, -Math.PI / 2, 0); g.scale.setScalar(1); const w = new THREE.Group(); w.add(g); w.position.copy(st.mount.p); w.quaternion.copy(st.mount.q); v.rig.sk.getBoneByName('handR')!.add(w); v.gun = w; v.group.userData.gun = held; const real = this.real(p.gun); v.act = real && new MateGun(real, g, p.sight); } } // 槍固定在右手上，走動或轉身時手不會離開握把
      const m = v.m, ox = v.x, oz = v.z; v.x = damp(v.x, p.x, 14, dt); v.z = damp(v.z, p.z, 14, dt); const back = (v.x - ox) * Math.sin(p.yaw + Math.PI) + (v.z - oz) * Math.cos(p.yaw + Math.PI) < -.0005 ? -1 : 1; m.gait = p.moving > 4.2 ? 'run' : 'walk'; m.speed = damp(m.speed, p.moving, 8, dt); m.time += dt; const tread = m.phase; m.phase += back * m.speed * dt / (STRIDE[m.gait] * 1.5 * 1.75); if (Math.floor(tread * 2) !== Math.floor(m.phase * 2) && m.speed > .6 && p.moving > .4 && !p.down && !p.gone && !this.silent) this.onStep(v.x, v.z, 'boots', p.crouch ? .4 : m.gait === 'run' ? 1.6 : 1, p.y); if (m.phase < 0) m.phase += 100; m.dead = p.down || p.gone ? Math.max(m.dead, 0) + dt : -1; m.hitDir = 0;
      v.group.position.set(v.x, p.y + (p.y < .3 ? this.floor(v.x, v.z) : this.floor === ground ? base(v.x, v.z) : 0) + (p.down && this.floor === ground ? afloat(v.x, v.z, p.y, .22, p.gone ? m.dead : 0) : 0), v.z); v.yaw = p.yaw + Math.PI; v.group.rotation.y = v.yaw; v.pitch = damp(v.pitch, -p.pitch, 18, dt); v.crouch = damp(v.crouch, +p.crouch, 10, dt);
      const act = v.act; if (act) act.step(dt, p, m.dead < 0, s => this.silent || sfx.at(v!.x, v!.z, 5, () => this.sound(p.gun, s))); const k = 1 - Math.exp(-(act?.rate ?? 16) * dt); // 換彈時身體與手臂同步跟上，否則快速抬頭低頭時左手會偏離槍身
      const bat = st?.melee ? drive((act?.st.boltT ?? 9) / SWING) : undefined;
      animate(v.rig, m, act?.on ? k : 1 - Math.exp(-16 * dt), m.dead < 0 && st ? { pitch: v.pitch, crouch: v.crouch, drive: bat, blade: bat ? bat.twist : st.pistol ? .08 : .5, cheek: st.pistol || st.melee ? 0 : .16 * (1 - (act?.low ?? 0)), nod: act?.low, arm: k, pose: r => { if (act?.on) act.run(r, st, v!.pitch); else aimAt(r, st, v!.pitch); } } : undefined);
      if (act && v.gun && m.dead < 0) { if (act.on) { v.gun.position.lerp(act.rel.p, k); v.gun.quaternion.slerp(act.rel.q, k); } else { v.gun.position.lerp(st!.mount.p, k); v.gun.quaternion.slerp(st!.mount.q, k); } v.group.updateMatrixWorld(true); if (act.dropped) this.toss(act); }
      if (v.gun) v.gun.visible = m.dead < 0; }
    for (const [id, v] of this.mates) if (!seen.has(id)) { v.group.removeFromParent(); this.mates.delete(id); }
    this.litter = this.litter.filter(q => { q.t += dt; const g = this.floor(q.o.position.x, q.o.position.z) + q.floor + .02; if (q.o.position.y > g) { q.v.y -= 9.81 * dt; q.o.position.addScaledVector(q.v, dt); q.o.rotateZ(q.w * dt); if (q.o.position.y <= g) { q.o.position.y = g; q.o.rotation.set(Math.PI / 2, 0, q.w * 3); if (!this.silent) sfx.at(q.o.position.x, q.o.position.z, 3, () => sfx.clatter()); } } if (q.t > 8) q.o.removeFromParent(); return q.t <= 8; });
  }
  /** 子彈線段與身體的最近命中；part 依骨頭而定 */
  trace(a: THREE.Vector3, b: THREE.Vector3, skip?: Set<number>): Strike | null { let best: Strike | null = null; const R = ray(a, b); if (R) for (const [id, v] of this.views) { if (skip?.has(id)) continue; const q = touch(R, v); if (q && (!best || q.t < best.t)) best = { id, ...q }; } return best; }
  /** 對戰模式：打中其他玩家 */
  traceMate(a: THREE.Vector3, b: THREE.Vector3, skip?: Set<string>): (Touch & { id: string }) | null { let best: (Touch & { id: string }) | null = null; const R = ray(a, b); if (R) for (const [id, v] of this.mates) { if (skip?.has(id)) continue; const q = touch(R, v); if (q && (!best || q.t < best.t)) best = { id, ...q }; } return best; }
  /** 對戰模式不顯示頭上的名字，否則隔牆就看得到人 */ tags = true;
}
interface Meat { o: THREE.Group; sk: THREE.Skeleton; v: THREE.Vector3; axis: THREE.Vector3; w: number; t: number; /** 切口、肘或膝、末端 */ pts: THREE.Vector3[]; r: number; /** 落地後要躺平的姿勢 */ floor: THREE.Quaternion | null; hops: number }
const WALL = new THREE.Matrix4(), QT = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
/** 跳躍者的朝向：在牆上時背對牆外，往上爬、頭下腳上地停住；空中隨速度前傾 */
function perch(v: View, q: Monster, dt: number, now: boolean) {
  const wall = (q.act === 1 || q.act === 2) && q.state !== 'dead'; if (wall) { const n = V(Math.sin(q.yaw), 0, Math.cos(q.yaw)), f = V(0, q.act === 1 ? 1 : -1, 0); QT.setFromRotationMatrix(WALL.makeBasis(n.clone().cross(f), n, f)); v.yaw = q.yaw; } else QT.setFromAxisAngle(UP, v.yaw);
  v.group.quaternion.slerp(QT, now ? 1 : 1 - Math.exp(-(q.act === 3 ? 12 : 9) * dt)); v.cling = v.m.hang = damp(v.cling, wall ? 1 : 0, 10, dt); const r = (MONSTERS.leaper.radius + .02) * v.cling; v.group.position.x -= Math.sin(q.yaw) * r; v.group.position.z -= Math.cos(q.yaw) * r;
}
/** 自爆前全身鼓脹，膿囊脹大並急促閃動 */
/** 噴吐者：肚子先鼓起，再推到喉嚨，吐出後消下去；死後洩氣 */
export function retch(p: THREE.Vector2, m: Motion, seed = 0) {
  const S = THREE.MathUtils.smoothstep, a = m.attack; if (m.dead >= 0) { p.set(-.7 * S(m.dead, .1, 1.6), -.8 * S(m.dead, 0, .8)); return; }
  const calm = .10 * Math.sin(m.time * 1.7 + seed); p.set(calm, calm * .8); if (a >= 0) p.set(calm + S(a, 0, .26) * (1 - S(a, .34, .50)), calm + S(a, .16, .38) * 1.3 * (1 - S(a, .46, .60)));
}
interface Sway { p: THREE.Vector3; x: number; z: number; vx: number; vz: number; t: number }
const SWAY = new WeakMap<THREE.Object3D, Sway>(), CP = new THREE.Vector3(), CV = new THREE.Vector3(), CQ = new THREE.Quaternion(), CG = new THREE.Quaternion(), CE = new THREE.Euler();
/** 手銬上的鍊子：永遠往地面垂，跟著手臂的速度擺盪；手貼近地面時攤在地上 */
function dangle(v: View, o: THREE.Object3D, limb: number) {
  const c = o.getObjectByName('chain0'); if (!c || !o.visible) return; o.updateWorldMatrix(true, false); CP.copy(c.position).applyMatrix4(o.matrixWorld);
  let s = SWAY.get(o); if (!s) SWAY.set(o, s = { p: CP.clone(), x: 0, z: 0, vx: 0, vz: 0, t: v.m.time }); let dt = v.m.time - s.t; s.t = v.m.time; if (dt < 0 || dt > .25) { dt = 0; s.p.copy(CP); }
  v.group.getWorldQuaternion(CG); CV.copy(CP).sub(s.p).divideScalar(Math.max(dt, .004)).applyQuaternion(CQ.copy(CG).invert()); s.p.copy(CP); const lim = THREE.MathUtils.clamp, tx = lim(CV.z * .30, -1.1, 1.1), tz = lim(-CV.x * .30, -1.1, 1.1);
  for (let n = Math.ceil(dt / .016), h = n ? dt / n : 0; n > 0; n--) { s.vx += ((tx - s.x) * 46 - s.vx * 3.4) * h; s.vz += ((tz - s.z) * 46 - s.vz * 3.4) * h; s.x = lim(s.x + s.vx * h, -1.3, 1.3); s.z = lim(s.z + s.vz * h, -1.3, 1.3); }
  const L = c.userData.len * 3, lie = Math.acos(lim((CP.y - v.group.getWorldPosition(CV).y - .03) / L, 0, 1)) * (limb ? -1 : 1), k = 1 - Math.min(1, Math.abs(lie));
  o.getWorldQuaternion(CQ).invert(); c.quaternion.copy(CQ).multiply(CG).multiply(CG.setFromEuler(CE.set(s.x * k, 0, s.z * k + lie))); const c1 = c.getObjectByName('chain1'), c2 = c.getObjectByName('chain2'); if (c1) c1.rotation.set(s.x * .35 * k + s.vx * .03 * k, 0, s.z * .35 * k); if (c2) c2.rotation.set(s.x * .3 * k + s.vx * .05 * k, 0, s.z * .3 * k + s.vz * .04 * k);
}
export function swell(v: View) { if (v.type === 'tyrant') for (const q of v.grown) dangle(v, q.o, q.limb); if (v.pump) retch(v.pump, v.m, v.group.position.x); if (v.type !== 'bloater') return; const a = v.m.style === 3 && v.m.attack >= 0 ? v.m.attack : 0, k = v.size * (1 + a * .13), beat = Math.sin(v.m.time * (a ? 40 : 3.2)) * (a ? .06 : .025); v.group.scale.set(k, v.size, k); for (const q of v.grown) q.o.scale.setScalar(1 + a * .5 + beat); }
/** 斷肢後 t 秒時累計滴了幾次血：先急後緩 */
const drips = (t: number) => t < 2 ? t / .13 : 15.4 + (t - 2) / .8;
type Touch = Omit<Strike, 'id'>; interface Ray { a: THREE.Vector3; dir: THREE.Vector3; L: number }
const ray = (a: THREE.Vector3, b: THREE.Vector3): Ray | null => { const dir = b.clone().sub(a), L = dir.length(); return L < 1e-6 ? null : { a, dir: dir.divideScalar(L), L }; };
function touch({ a, dir, L }: Ray, v: View): Touch | null {
  if (v.m.dead > .15) return null; const P = V(), Q = V(), c = V(v.x, v.group.position.y + v.r * .65, v.z).sub(a), u = Math.max(0, Math.min(L, c.dot(dir))); if (c.addScaledVector(dir, -u).length() > v.r + .35) return null; v.group.updateMatrixWorld(true); let near = null as Touch | null;
  for (const o of v.bones) { const off = o.limb !== undefined && (v.gone >> o.limb & 1) === 1; if (off && o.outer) continue; o.a.getWorldPosition(P); if (o.a === o.b) { o.a.localToWorld(Q.set(0, o.ext, o.fwd ?? .01)); P.copy(Q); } else o.b.getWorldPosition(Q); if (off) Q.lerp(P, .45); const t = capsule(a, dir, L, P, Q, o.r); if (t !== null && (!near || t < near.t)) near = { part: o.part, limb: o.limb ?? -1, p: a.clone().addScaledVector(dir, t), t }; }
  if (v.heart?.visible) { v.heart.getWorldPosition(P); const t = capsule(a, dir, L, P, P, v.type === 'bloater' ? .15 : .1); if (t !== null && (!near || t < near.t + .14)) near = { part: 'heart', limb: -1, p: a.clone().addScaledVector(dir, t), t }; } return near;
}
export const POOL = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, r = .62 + .14 * Math.sin(a * 3 + 1) + .09 * Math.sin(a * 7 + 2) + .05 * Math.sin(a * 11); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ShapeGeometry(s, 1); g.rotateX(-Math.PI / 2); return g; })();
const POOLM = new THREE.MeshStandardMaterial({ color: 0x1c0202, roughness: .16, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, transparent: true, opacity: .92 });
/** 射線與膠囊的進入距離 */
export function capsule(o: THREE.Vector3, d: THREE.Vector3, L: number, a: THREE.Vector3, b: THREE.Vector3, r: number): number | null {
  const u = b.clone().sub(a), w = o.clone().sub(a), uu = u.dot(u), ud = u.dot(d), uw = u.dot(w), dw = d.dot(w), den = uu - ud * ud; let s = uu < 1e-9 ? 0 : den < 1e-9 ? 0 : (uw - ud * dw) / den; s = Math.max(0, Math.min(1, s)); let t = s * ud - dw; if (uu > 1e-9) { s = Math.max(0, Math.min(1, (uw + t * ud) / uu)); t = s * ud - dw; } const q = w.addScaledVector(d, t).addScaledVector(u, -s).lengthSq(); if (q > r * r) return null; const e = Math.max(0, t - Math.sqrt(r * r - q)); return t < 0 && w.length() > r || e > L ? null : e;
}
