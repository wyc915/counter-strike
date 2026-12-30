import * as THREE from 'three';
import { Rack } from '../core/rack';
import type { Player } from '../core/sim';
import { type Sight, SIGHT_NAME } from '../core/sights';
import type { Weapon } from '../core/weapon';
import { gunPower } from '../data/monsters';
import type { WeaponSpec } from '../data/weapons';
import { onLang, tr } from '../lang';
import { studioEnv } from '../render/materials';
import { Creatures } from '../world/creatures';

const $ = (id: string) => document.getElementById(id)!, el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
export interface Held { i: number; spec: WeaponSpec; w: Weapon; sight: Sight; on: boolean }
/** 強度條長度 0–1；各槍差距很大，開立方根後才看得出每一把的差別 */
export const strength = (S: WeaponSpec, all: WeaponSpec[]) => Math.cbrt(gunPower(S) / Math.max(...all.map(gunPower)));
/** 縮圖大小（CSS 像素） */
const TW = 148, TH = 54;

/** 遊戲中的選單：左邊是可拖曳旋轉的自己，右邊是身上的槍 */
export class Camp {
  private scene = new THREE.Scene(); private back = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(26, 1, .1, 30); private twin: Creatures | null = null; private self!: Player; private env: THREE.Texture | null = null;
  private yaw = 0; private aim = 0; private down = -1; private thumbs = new Map<string, HTMLCanvasElement>(); private held: Held[] = [];
  open = false; /** 點了某把槍 */ onPick: (i: number) => void = () => { /* 由遊戲設定 */ };
  constructor(private r: THREE.WebGLRenderer, private model: (id: string, sight: Sight) => THREE.Object3D | undefined, private specs: () => WeaponSpec[]) {
    const key = new THREE.DirectionalLight(0xfff0d8, 3.4); key.position.set(-1.6, 3.2, 2.6); key.castShadow = true; key.shadow.mapSize.setScalar(1024); key.shadow.bias = -.0004; key.shadow.normalBias = .01; Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -1, near: .5, far: 8 }); key.target.position.set(0, .9, 0);
    const rim = new THREE.DirectionalLight(0x9fc0ff, 3.2); rim.position.set(2.2, 2.6, -2.6); this.scene.add(key, key.target, rim, new THREE.HemisphereLight(0xbfc8d8, 0x54483a, .9));
    // 整片壓暗遊戲畫面，人物背後留一圈較亮的光；要先畫，人物才不會跟著變暗
    const dim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 p; void main(){ float d=length(vec2((p.x+.28)*1.1,(p.y-.05)*.85)); gl_FragColor=vec4(mix(vec3(.060,.052,.040),vec3(.010,.009,.007),smoothstep(.05,.95,d)),mix(.80,.93,smoothstep(.2,1.1,d))); }' })); dim.frustumCulled = false;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 p; void main(){ float d=length(p); gl_FragColor=vec4(vec3(.16,.14,.11),.55*smoothstep(1.15,.2,d)); }' })); floor.renderOrder = -9;
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .6 })); shade.position.y = .002; shade.receiveShadow = true; shade.renderOrder = -8; this.back.add(dim); this.scene.add(floor, shade);
    const d = $('doll'); d.addEventListener('pointerdown', e => { this.down = e.clientX; d.setPointerCapture(e.pointerId); d.classList.add('drag'); }); d.addEventListener('pointermove', e => { if (this.down < 0) return; this.aim += (e.clientX - this.down) * .011; this.down = e.clientX; });
    for (const k of ['pointerup', 'pointercancel']) d.addEventListener(k, () => { this.down = -1; d.classList.remove('drag'); }); onLang(() => { if (this.open) this.list(); });
  }
  /** 開局時呼叫：換成這一場的外觀，並先編譯著色器，第一次開選單才不會卡 */
  async begin(c: Creatures, me: Player) {
    this.open = false; this.env ??= studioEnv(this.r); this.scene.environment = this.env; this.scene.environmentIntensity = .55; if (!this.twin) { this.twin = c.twin(); this.twin.tags = false; this.scene.add(this.twin.root); } this.twin.clear(); this.self = this.pose(me);
    await c.load(Creatures.squad(me.look)); if (this.self.id !== me.id) return; this.twin.team(.016, [this.self]); await this.r.compileAsync(this.scene, this.cam); await this.r.compileAsync(this.back, this.cam);
  }
  private pose(me: Player): Player { return { ...me, x: 0, y: 0, z: 0, pitch: 0, down: 0, gone: false, crouch: false, moving: 0, yaw: this.yaw }; }
  /** 每次打開都從微側面開始，臉和槍都看得到 */
  show(held: Held[]) { this.open = true; this.yaw = this.aim = Math.PI + .62; this.down = -1; this.set(held); }
  hide() { this.open = false; }
  set(held: Held[]) { this.held = held; for (const h of held) this.thumb(h.spec.id, h.sight); this.list(); }
  /** 依種類分組，組內由弱到強 */
  private list() {
    const all = this.specs(), of = new Map(this.held.map(h => [h.spec.id, h]));
    $('bag').replaceChildren(...new Rack(this.held.map(h => h.spec)).groups.map(g => { const s = el('section'); s.append(el('h3', '', tr(g.kind)), ...g.guns.map(S => {
      const h = of.get(S.id)!, b = el('button') as HTMLButtonElement, t = el('span', 'what'), bar = el('i', 'power'); b.type = 'button'; b.setAttribute('aria-pressed', String(h.on)); b.onclick = () => this.onPick(h.i);
      bar.style.setProperty('--v', strength(S, all).toFixed(3)); bar.title = tr('強度'); t.append(el('b', '', tr(S.name)), el('small', '', S.melee ? tr('不需要子彈') : `${h.w.rounds} / ${h.w.reserve}${h.sight ? `　${tr(SIGHT_NAME[h.sight])}` : ''}`)); if (!S.melee) t.append(bar); b.append(this.thumbs.get(S.id + h.sight)!, t); return b;
    })); return s; }));
  }
  /** 槍的側面小圖：借主畫面左下角畫一次再複製出來，之後重複使用 */
  private thumb(id: string, sight: Sight) {
    const k = id + sight; if (this.thumbs.has(k)) return; const c = document.createElement('canvas'), r = this.r, pr = r.getPixelRatio(), w = Math.floor(TW * 2 / pr), h = Math.floor(TH * 2 / pr); c.width = Math.floor(w * pr); c.height = Math.floor(h * pr); this.thumbs.set(k, c); const m = this.model(id, sight)?.clone(); if (!m) return;
    const s = new THREE.Scene(), l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(.4, 1.4, 1.6); s.environment = this.env; s.add(l, m); const b = new THREE.Box3().setFromObject(m), o = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3());
    const fit = Math.max(z.x, z.y * w / h) * 1.06, wide = Math.max(fit, Math.min(fit * 1.7, Math.sqrt(fit) * 1.02)), cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, wide * h / w / 2, -wide * h / w / 2, .01, 10); cam.position.set(o.x, o.y, o.z + 4); // 短槍縮小一點，大小才有分別
    const old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear, e = r.toneMappingExposure, v = r.getViewport(new THREE.Vector4());
    r.setRenderTarget(null); r.setClearColor(0, 0); r.autoClear = true; r.toneMappingExposure = 1; r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true); r.render(s, cam);
    c.getContext('2d')!.drawImage(r.domElement, 0, r.domElement.height - c.height, c.width, c.height, 0, 0, c.width, c.height); r.setScissorTest(false); r.setViewport(v); r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = ac; r.toneMappingExposure = e;
  }
  /** 疊在遊戲畫面上 */
  draw(dt: number, me: Player, w: number, h: number) {
    if (!this.open || !this.twin) return; this.yaw = THREE.MathUtils.damp(this.yaw, this.aim, 18, dt);
    this.self = Object.assign(this.pose(me), { load: me.load && { ...me.load, r: null } }); this.twin.team(dt, [this.self]);
    const side = $('kit').offsetWidth, narrow = w <= 820, C = this.cam; C.aspect = w / h; C.position.set(0, 1.22, narrow ? 6 : 4.9); C.rotation.set(-.055, 0, 0); if (narrow) C.setViewOffset(w, h, 0, h * .24, w, h); else C.setViewOffset(w, h, side / 2, h * .03, w, h); C.updateProjectionMatrix();
    const r = this.r, ac = r.autoClear, e = r.toneMappingExposure; r.autoClear = false; r.toneMappingExposure = 1; r.render(this.back, C); r.clearDepth(); r.render(this.scene, C); r.autoClear = ac; r.toneMappingExposure = e;
  }
}
