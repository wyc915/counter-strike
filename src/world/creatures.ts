import * as THREE from 'three';
import { flame } from '../fx';
import { knuckles, type Stance } from '../actors/arms';
import { loadBodies, loadMaps } from '../actors/body';
import { LOOKS, SOLDIER } from '../actors/monsters';
import { animate, type Gait, type Motion, newMotion, Rig, STRIDE } from '../actors/rig';
import { type Built, buildLook } from '../actors/skins';
import { ground } from '../core/city';
import type { Monster, Player } from '../core/sim';
import { MONSTERS, type MonsterId, type Part } from '../data/monsters';
/** 遠距模型：把鄰近頂點併到同一格的代表點，骨架權重與 UV 沿用原頂點 */
function coarse(g: THREE.BufferGeometry, cell: number) {
  const p = g.attributes.position, rep = new Map<number, number>(), to = new Uint32Array(p.count), I: number[] = [], src = g.index!.array; for (let i = 0; i < p.count; i++) { const k = (Math.round(p.getX(i) / cell) + 512) * 1048576 + (Math.round(p.getY(i) / cell) + 512) * 1024 + Math.round(p.getZ(i) / cell) + 512; const q = rep.get(k); if (q === undefined) { rep.set(k, i); to[i] = i; } else to[i] = q; }
  for (let i = 0; i < src.length; i += 3) { const a = to[src[i]], b = to[src[i + 1]], c = to[src[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } const o = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) o.setAttribute(k, v); o.setIndex(I); return o;
}
const GAIT: Record<MonsterId, Gait> = { walker: 'walk', runner: 'run', crawler: 'crawl', spitter: 'waddle', brute: 'stomp', tyrant: 'stomp' }, V = () => new THREE.Vector3(), damp = THREE.MathUtils.damp;
export interface Strike { id: number; part: Part; p: THREE.Vector3; t: number }
interface Bone { a: THREE.Object3D; b: THREE.Object3D; r: number; part: Part; ext: number }
export interface View { group: THREE.Group; rig: Rig; m: Motion; x: number; z: number; yaw: number; bones: Bone[]; heart?: THREE.Object3D; type: MonsterId; hitT: number; step: number; hair?: THREE.Object3D; near: THREE.Object3D[]; far: THREE.Object3D[]; pool?: THREE.Mesh; r: number }
/** 隊友舉槍：步槍以槍托抵住右肩，手槍雙手前伸。左手搆不到護木時，整把槍往後收 */
function aimAt(r: Rig, st: Stance, pitch: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch), c = r.at('chest').clone(); if (st.pistol) return st.pose(r, new THREE.Vector3(-.03, .07, .44).applyQuaternion(q).add(c).add(new THREE.Vector3(0, .15, 0)), q);
  const p = new THREE.Vector3(.095, .075, .070).applyQuaternion(r.quat(r.id('chest'))).add(r.at('armR')).add(new THREE.Vector3(0, 0, -st.butt).applyQuaternion(q)), sh = r.at('armL').clone(), back = new THREE.Vector3(0, 0, -.01).applyQuaternion(q), l = st.support.clone().applyQuaternion(q).add(p);
  for (let i = 0; i < 14 && l.distanceTo(sh) > .505; i++) { l.add(back); p.add(back); } const gap = sh.sub(l), far = gap.length() - .505; if (far > 0) p.addScaledVector(gap.normalize(), far); /* 大仰角的重槍：整把往左肩靠 */ st.pose(r, p, q);
}
/** 怪物與隊友的畫面表現，並提供命中部位查詢 */
export class Creatures {
  readonly root = new THREE.Group(); views = new Map<number, View>(); mates = new Map<string, View & { gun?: THREE.Object3D; id: string; tag: THREE.Sprite; pitch: number; crouch: number }>(); private lods = new Map<string, (THREE.BufferGeometry | null)[]>(); private built = new Map<string, Built>(); private free = new Map<string, View[]>(); private frustum = new THREE.Frustum(); private pm = new THREE.Matrix4(); private frame = 0;
  onStep: (x: number, z: number, heavy: number) => void = () => { /* 由遊戲設定 */ };
  constructor(private r: THREE.WebGLRenderer, private low: boolean, private guns: (id: string) => THREE.Object3D | undefined, private stance: (id: string) => Stance | undefined = () => undefined) {}
  static readonly names = [...Object.keys(LOOKS), 'soldier'];
  /** 下載貼圖並建好外觀 */
  async load(name: string) { await Promise.all([loadBodies(), loadMaps(name, this.low)]); if (!this.built.has(name)) { const B = buildLook(this.r, name === 'soldier' ? SOLDIER : LOOKS[name], 1024, name); if (name === 'soldier') knuckles(B.A); this.built.set(name, B); } }
  /** 先在背景下載，進場時就不必等 */
  prefetch() { for (const n of Creatures.names) loadMaps(n, this.low).catch(() => { /* 進場時會重試 */ }); }
  /** 展示間用的單獨一隻 */
  exhibit(type: MonsterId) { const v = this.shown.get(type) ?? this.make(type, type); this.shown.set(type, v); v.m = newMotion(GAIT[type], .82); v.group.visible = true; v.group.position.set(0, 0, 0); v.group.rotation.y = 0; this.detail(v, 0); animate(v.rig, v.m, 1); return v; }
  private shown = new Map<string, View>();
  private make(look: string, type: MonsterId): View {
    const pool = this.free.get(look); if (pool?.length) { const v = pool.pop()!; v.group.visible = true; if (v.pool) v.pool.visible = false; return v; }
    const B = this.built.get(look)!, rig = new Rig(B.A), group = new THREE.Group(), H = B.A.height, k = H / 1.75, sph = new THREE.Sphere(new THREE.Vector3(0, H * .45, 0), H * .95); group.add(rig.root); let hair: THREE.Object3D | undefined; const near: THREE.Object3D[] = [], far: THREE.Object3D[] = [];
    let L = this.lods.get(look); if (!L) this.lods.set(look, L = [B.skin, B.cloth, B.armor].map(q => q && coarse(q.geo, .024 * k)));
    const skin = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const s = new THREE.SkinnedMesh(g, m); s.bind(rig.sk, new THREE.Matrix4()); s.castShadow = cast; s.receiveShadow = true; s.boundingSphere = sph; group.add(s); return s; };
    [B.skin, B.cloth, B.armor].forEach((q, i) => { if (!q) return; near.push(skin(q.geo, q.mat, true)); const f = skin(L[i]!, q.mat, true); f.visible = false; far.push(f); }); if (B.hair) hair = skin(B.hair.geo, B.hair.mat, false);
    let heart: THREE.Object3D | undefined; const bone = (n: string) => rig.sk.getBoneByName(n)!; for (const [b, o] of B.attach) { const c = o.clone(); c.traverse(x => { x.castShadow = true; }); bone(b).add(c); if (c.name === 'heart') heart = c; }
    const thick = B.A.thick ?? 1, bones: Bone[] = [{ a: bone('hips'), b: bone('chest'), r: .155 * k * thick, part: 'torso', ext: 0 }, { a: bone('armL'), b: bone('armR'), r: .10 * k * Math.min(thick, 1.3), part: 'torso', ext: 0 }, { a: bone('neck'), b: bone('head'), r: .06 * k, part: 'head', ext: 0 }, { a: bone('head'), b: bone('head'), r: .118 * k * (type === 'brute' ? 1.1 : 1), part: 'head', ext: .085 * k }];
    for (const s of ['L', 'R']) { const big = type === 'tyrant' ? 1.9 : type === 'brute' ? 1.35 : 1; bones.push({ a: bone('arm' + s), b: bone('fore' + s), r: .062 * k * big, part: 'limb', ext: 0 }, { a: bone('fore' + s), b: bone('hand' + s), r: .05 * k * big, part: 'limb', ext: 0 }, { a: bone('thigh' + s), b: bone('shin' + s), r: .088 * k, part: 'limb', ext: 0 }); bones.push({ a: bone('shin' + s), b: bone('foot' + s), r: .062 * k, part: 'limb', ext: 0 }); }
    group.userData.look = look; return { group, rig, m: newMotion(GAIT[type], .5), x: 0, z: 0, yaw: 0, bones, heart, type, hitT: 9, step: 0, hair, near, far, r: H * .75 };
  }
  private drop(v: View) { v.group.visible = false; v.group.removeFromParent(); const k = v.group.userData.look as string; const l = this.free.get(k); if (l) l.push(v); else this.free.set(k, [v]); }
  private detail(v: View, d: number) { const n = d < 12; if (v.hair) v.hair.visible = n; for (const o of v.near) o.visible = n; for (const o of v.far) o.visible = !n; }
  clear() { for (const v of this.views.values()) this.drop(v); this.views.clear(); for (const v of this.mates.values()) v.group.removeFromParent(); this.mates.clear(); }
  update(dt: number, list: Monster[], cam: THREE.PerspectiveCamera) {
    this.frame++; this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const seen = new Set<number>(), sp = new THREE.Sphere();
    for (const q of list) {
      seen.add(q.id); let v = this.views.get(q.id); const S = MONSTERS[q.type], fresh = !v; if (!v) { v = this.make(q.type === 'walker' && q.id % 2 ? 'walker2' : q.type, q.type); this.views.set(q.id, v); this.root.add(v.group); v.m = newMotion(GAIT[q.type], q.seed); v.x = q.x; v.z = q.z; v.yaw = q.yaw; v.hitT = 9; v.group.scale.setScalar(S.tier === 'Boss' ? 1 : .95 + q.seed * .1); }
      v.x = damp(v.x, q.x, 14, dt); v.z = damp(v.z, q.z, 14, dt); let a = q.yaw - v.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); v.yaw += a * (1 - Math.exp(-10 * dt)); const m = v.m, H = v.rig.A.height, d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
      m.time += dt; m.speed = damp(m.speed, q.speed, 8, dt); const before = m.phase; m.phase += m.speed * dt / (STRIDE[m.gait] * H); if (Math.floor(before * 2) !== Math.floor(m.phase * 2) && d < 40 && q.state !== 'dead') this.onStep(v.x, v.z, S.tier === 'Boss' ? 1 : S.tier === '菁英' ? .35 : 0); m.attack = q.state === 'attack' ? Math.min(1, q.t / S.attack) : -1; m.style = q.style; m.dead = q.state === 'dead' ? q.t : -1; m.hit = q.hitT < .5 ? Math.exp(-q.hitT * 7) * (S.tier === '一般' ? 1 : .35) : 0; m.hitDir = q.hitDir; m.look = damp(m.look, q.look, 6, dt);
      v.group.position.set(v.x, ground(v.x, v.z) - (q.state === 'dead' ? Math.max(0, q.t - 26) * .12 : 0), v.z); v.group.rotation.y = v.yaw; sp.center.set(v.x, H / 2, v.z); sp.radius = H; const vis = this.frustum.intersectsSphere(sp) || d < 7; this.detail(v, d);
      if (fresh || vis && (d < 28 || (this.frame + q.id) % (d < 55 ? 2 : 3) === 0) && !(q.state === 'dead' && q.t > 4)) animate(v.rig, m, fresh ? 1 : 1 - Math.exp(-(q.state === 'dead' ? 26 : 18) * dt * (d < 28 ? 1 : 2.5)));
      if (q.state === 'dead' && q.t > .8) { if (!v.pool) { v.pool = new THREE.Mesh(POOL, POOLM); this.root.add(v.pool); } v.pool.visible = true; const g = Math.min(1, (q.t - .8) / 5); v.pool.position.set(v.x, v.group.position.y + .012, v.z); if (q.t > 26) v.pool.position.y = -.1; v.pool.scale.setScalar(.25 + g * (S.tier === '一般' ? .75 : 1.3)); v.pool.rotation.y = q.id; }
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { if (v.pool) v.pool.visible = false; this.drop(v); this.views.delete(id); }
  }
  /** 隊友開槍的槍口火光 */
  flash(id: string) { const v = this.mates.get(id); if (!v?.gun) return; let f = v.gun.getObjectByName('flash') as THREE.Mesh | undefined; if (!f) { f = flame(); f.name = 'flash'; { const q = (f.material as THREE.ShaderMaterial).uniforms; q.a.value = 5; q.dim.value.set(.30, .30); } const b = new THREE.Box3().setFromObject(v.gun.children[0]), inv = v.gun.matrixWorld.clone().invert(), c = [b.min, b.max].map(p => p.clone().applyMatrix4(inv)); f.position.z = Math.max(c[0].z, c[1].z) + .05; v.gun.add(f); } (f.material as THREE.ShaderMaterial).uniforms.s.value = Math.random() * 7; f.visible = true; clearTimeout(f.userData.t); f.userData.t = setTimeout(() => { f.visible = false; }, 45); }
  /** 隊友 */
  team(dt: number, list: Player[]) {
    const seen = new Set<string>(); for (const p of list) { seen.add(p.id); let v = this.mates.get(p.id); if (!v) { const base = this.make('soldier', 'walker'), c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d')!; x.font = '600 36px "Noto Sans TC",sans-serif'; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(p.name, 128, 44); x.fillStyle = '#e8efd8'; x.fillText(p.name, 128, 44); const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, fog: false })); tag.scale.set(.9, .225, 1); tag.position.y = 2.1; base.group.add(tag); base.m = newMotion('walk', .5); v = Object.assign(base, { id: p.id, tag, pitch: -p.pitch, crouch: +p.crouch }); v.x = p.x; v.z = p.z; this.mates.set(p.id, v); this.root.add(v.group); }
      const st = this.stance(p.gun); if (v.group.userData.gun !== p.gun) { v.gun?.removeFromParent(); v.gun = undefined; const g = this.guns(p.gun)?.clone(); if (g && st) { g.position.set(0, 0, 0); g.rotation.set(0, -Math.PI / 2, 0); g.scale.setScalar(1); const w = new THREE.Group(); w.add(g); w.position.copy(st.mount.p); w.quaternion.copy(st.mount.q); v.rig.sk.getBoneByName('handR')!.add(w); v.gun = w; v.group.userData.gun = p.gun; } } // 槍固定在右手上，走動或轉身時手不會離開握把
      const m = v.m, ox = v.x, oz = v.z; v.x = damp(v.x, p.x, 14, dt); v.z = damp(v.z, p.z, 14, dt); const back = (v.x - ox) * Math.sin(p.yaw + Math.PI) + (v.z - oz) * Math.cos(p.yaw + Math.PI) < -.0005 ? -1 : 1; m.gait = p.moving > 4.2 ? 'run' : 'walk'; m.speed = damp(m.speed, p.moving, 8, dt); m.time += dt; m.phase += back * m.speed * dt / (STRIDE[m.gait] * 1.5 * 1.75); if (m.phase < 0) m.phase += 100; m.dead = p.down || p.gone ? Math.max(m.dead, 0) + dt : -1; m.hitDir = 0;
      v.group.position.set(v.x, p.y + ground(v.x, v.z) * (p.y < .3 ? 1 : 0), v.z); v.yaw = p.yaw + Math.PI; v.group.rotation.y = v.yaw; v.pitch = damp(v.pitch, -p.pitch, 18, dt); v.crouch = damp(v.crouch, +p.crouch, 10, dt);
      animate(v.rig, m, 1 - Math.exp(-16 * dt), m.dead < 0 && st ? { pitch: v.pitch, crouch: v.crouch, blade: st.pistol ? .08 : .5, cheek: st.pistol ? 0 : .16, pose: r => aimAt(r, st, v!.pitch) } : undefined); if (v.gun) v.gun.visible = m.dead < 0; }
    for (const [id, v] of this.mates) if (!seen.has(id)) { v.group.removeFromParent(); this.mates.delete(id); }
  }
  /** 子彈線段與身體的最近命中；part 依骨頭而定 */
  trace(a: THREE.Vector3, b: THREE.Vector3, skip?: Set<number>): Strike | null {
    let best = null as Strike | null; const d = b.clone().sub(a), L = d.length(); if (L < 1e-6) return null; const dir = d.clone().divideScalar(L), P = V(), Q = V(), c = V();
    for (const [id, v] of this.views) { if (v.m.dead >= 0 && v.m.dead > .15 || skip?.has(id)) continue; c.set(v.x, v.r * .65, v.z).sub(a); const u = Math.max(0, Math.min(L, c.dot(dir))); if (c.addScaledVector(dir, -u).length() > v.r + .35) continue; v.group.updateMatrixWorld(true); let near = null as Strike | null;
      for (const o of v.bones) { o.a.getWorldPosition(P); if (o.a === o.b) { o.a.localToWorld(Q.set(0, o.ext, .01)); P.copy(Q); } else o.b.getWorldPosition(Q); const t = capsule(a, dir, L, P, Q, o.r); if (t !== null && (!near || t < near.t)) near = { id, part: o.part, p: a.clone().addScaledVector(dir, t), t }; }
      if (v.heart) { v.heart.getWorldPosition(P); const t = capsule(a, dir, L, P, P, .1); if (t !== null && (!near || t < near.t + .14)) near = { id, part: 'heart', p: a.clone().addScaledVector(dir, t), t }; }
      if (near && (!best || near.t < best.t)) best = near; } return best;
  }
}
export const POOL = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, r = .62 + .14 * Math.sin(a * 3 + 1) + .09 * Math.sin(a * 7 + 2) + .05 * Math.sin(a * 11); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ShapeGeometry(s, 1); g.rotateX(-Math.PI / 2); return g; })();
const POOLM = new THREE.MeshStandardMaterial({ color: 0x1c0202, roughness: .16, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, transparent: true, opacity: .92 });
/** 射線與膠囊的進入距離 */
export function capsule(o: THREE.Vector3, d: THREE.Vector3, L: number, a: THREE.Vector3, b: THREE.Vector3, r: number): number | null {
  const u = b.clone().sub(a), w = o.clone().sub(a), uu = u.dot(u), ud = u.dot(d), uw = u.dot(w), dw = d.dot(w), den = uu - ud * ud; let s = uu < 1e-9 ? 0 : den < 1e-9 ? 0 : (uw - ud * dw) / den; s = Math.max(0, Math.min(1, s)); let t = s * ud - dw; if (uu > 1e-9) { s = Math.max(0, Math.min(1, (uw + t * ud) / uu)); t = s * ud - dw; } const q = w.addScaledVector(d, t).addScaledVector(u, -s).lengthSq(); if (q > r * r) return null; const e = Math.max(0, t - Math.sqrt(r * r - q)); return t < 0 && w.length() > r || e > L ? null : e;
}
