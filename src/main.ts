import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sfx, unlock } from './audio';
import { climb, freeRecoil, recoilLevel } from './core/recoil';
import type { FireMode, WeaponSpec } from './data/weapons';
import { Range } from './range';
import { studioEnv } from './render/materials';
import { ARSENAL } from './weapons';
import type { Gun } from './weapons/kit';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
const store = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 無法儲存時仍可使用 */ } } };
const verdictOf = (id: string) => store.get(`verdict:${id}`) || ARSENAL.find(a => a.spec.id === id)!.verdict || '';

function specRows(S: WeaponSpec): [string, string][] {
  const rec = freeRecoil(S), auto = S.modes.includes('auto');
  return [
    ['口徑', S.caliber], ['彈匣容量', `${S.magSize} 發`], [auto ? '理論射速' : '動作方式', S.cyclic], ...(auto ? [['遊戲射速', `${S.rpm} 發/分`] as [string, string]] : []),
    ['槍口初速', `${S.muzzleVelocity} m/s`], ['有效射程', `${S.effectiveRange} m`], ['射擊模式', S.modes.map(m => ({ safe: '保險', semi: '單發', auto: '全自動' })[m]).join('、')], ['槍管長', `${S.barrel} mm`],
    ['全長', S.length[0] === S.length[1] ? `${S.length[0]} mm` : `${S.length[0]}–${S.length[1]} mm`], ['滿彈重', `約 ${S.weight < 1 ? `${Math.round(S.weight * 1000)} g` : `${S.weight} kg`}`],
    ['後座力', `${rec.energy.toFixed(1)} J（${recoilLevel(rec.energy)}）`], ['後座衝量', `${rec.impulse.toFixed(1)} N·s`], ['單發槍口上揚', `${climb(S).toFixed(2)}°`], ...(auto ? [['連射 5 發上揚', `${climb(S, 5).toFixed(2)}°`] as [string, string]] : []),
  ];
}

function start() {
  const canvas = $<HTMLCanvasElement>('gl');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = studioEnv(r);
  const cam = new THREE.PerspectiveCamera(24, 1, .05, 20); cam.position.set(.62, .22, 1.78);
  const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.minDistance = .35; orbit.maxDistance = 4.5; orbit.enablePan = false; orbit.autoRotateSpeed = .5; orbit.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.addEventListener('pointerdown', () => { orbit.autoRotate = false; });
  const key = new THREE.DirectionalLight(0xfff2dd, 2.8); key.position.set(.5, 1.6, 1.1); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -.0002; key.shadow.normalBias = .0012; key.shadow.radius = 3; Object.assign(key.shadow.camera, { left: -.75, right: .75, top: .6, bottom: -.6, near: .3, far: 4 });
  const rim = new THREE.DirectionalLight(0xdde8ff, 3); rim.position.set(-.8, .9, -1.4); scene.add(key, rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p; void main(){p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p; void main(){ float d=length(vec2(p.x/.52,p.y/.13)); gl_FragColor=vec4(.05,.06,.04,.42*exp(-d*d*1.4)); }' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.33; scene.add(floor);
  const stage = new THREE.Group(), range = new Range(r); scene.add(stage);

  // ── 選槍 ──
  const built = new Map<string, { gun: Gun; demo: THREE.Group }>(); let gun!: Gun, demo!: THREE.Group, explode = 0, collapse = 0, cyc = 9, labels: { id: string; s: HTMLElement }[] = [];
  const radios = [...document.querySelectorAll<HTMLInputElement>('input[name=v]')], modes = [...document.querySelectorAll<HTMLInputElement>('input[name=mode]')], note = $<HTMLTextAreaElement>('note');
  const mode = () => modes.find(m => m.checked)!.value as FireMode, showMode = () => { gun.pose.mode = mode() === 'auto' || !gun.spec.modes.includes('semi') ? 2 : 1; };
  const press = (id: string, on: boolean) => $(id).setAttribute('aria-pressed', String(on));
  const seat = () => { const { scale, center } = gun.show; gun.root.rotation.set(0, 0, 0); gun.root.scale.setScalar(1); gun.root.position.set(-center[0] / 1000, -center[1] / 1000, 0); stage.add(gun.root); return scale; };
  const paintVerdict = () => { const id = gun.spec.id, v = verdictOf(id); radios.forEach(x => x.checked = x.value === v); $('fix').hidden = v !== '修改'; $('copy').hidden = !v; $(`state-${id}`).textContent = v || '待審'; };
  function select(id: string) {
    if (!built.has(id)) { const g = ARSENAL.find(a => a.spec.id === id)!.build(), d = g.round(true); d.scale.setScalar(.001); d.position.set((g.show.round[0] - g.show.center[0]) / 1000, (g.show.round[1] - g.show.center[1]) / 1000, 0); built.set(id, { gun: g, demo: d }); }
    ({ gun, demo } = built.get(id)!); stage.clear(); seat(); stage.add(demo); store.set('gun', id);
    const S = gun.spec; $('name').textContent = S.name; $('intro').textContent = S.intro; $('spec').replaceChildren(...specRows(S).flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
    explode = 0; $<HTMLInputElement>('explode').value = '0'; gun.pose.explode = 0; collapse = 0; gun.pose.collapsed = 0; press('stock', false); press('optic', gun.pose.optic); $('optic').hidden = !gun.options.optic; $('stock').hidden = !gun.options.stock;
    $('cycle').textContent = 'slide' in gun.info ? '拉動滑套' : S.pump ? '推拉護木' : '拉動槍機'; $('modes').hidden = S.modes.length < 2; modes[0].checked = true; showMode(); note.value = store.get(`note:${id}`); $('saved').textContent = ''; paintVerdict();
    $('labels').replaceChildren(); labels = Object.entries(gun.info).map(([pid, p]) => { const s = el('span', p.name); $('labels').append(s); return { id: pid, s }; });
  }
  $('guns').replaceChildren(...ARSENAL.map(({ spec }) => { const l = document.createElement('label'), i = document.createElement('input'), s = el('span', spec.name), st = el('small', verdictOf(spec.id) || '待審'); st.id = `state-${spec.id}`; i.type = 'radio'; i.name = 'gun'; i.value = spec.id; i.id = `gun-${spec.id}`; i.onchange = () => { unlock(); sfx.click(); select(spec.id); }; s.append(st); l.append(i, s); return l; }));
  const first = ARSENAL.find(a => a.spec.id === store.get('gun')) ?? ARSENAL[0]; $<HTMLInputElement>(`gun-${first.spec.id}`).checked = true; select(first.spec.id);

  // ── 展示間操作 ──
  $<HTMLInputElement>('explode').oninput = e => { explode = +(e.target as HTMLInputElement).value / 100; };
  const toggle = (id: string, f: (on: boolean) => void) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; press(id, on); unlock(); sfx.click(); f(on); }; };
  toggle('optic', on => gun.pose.optic = on); toggle('stock', on => collapse = +on);
  modes.forEach(m => m.onchange = () => { unlock(); sfx.click(0, 4200, .35); showMode(); });
  $('cycle').onclick = () => { unlock(); sfx.slide(); sfx.clack(.42); cyc = 0; };
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9); let moved = false;
  canvas.addEventListener('pointermove', e => { mouse.set(e.offsetX / canvas.clientWidth * 2 - 1, 1 - e.offsetY / canvas.clientHeight * 2); moved = true; $('tip').style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 260)}px,${e.clientY + 18}px)`; });
  canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
  const pick = () => {
    moved = false; ray.setFromCamera(mouse, cam); const h = ray.intersectObject(gun.root, true).find(x => { for (let o: THREE.Object3D | null = x.object; o; o = o.parent) if (!o.visible) return false; return true; });
    let id = ''; for (let o = h?.object ?? null; o; o = o.parent) if (o.name in gun.info) { id = o.name; break; }
    $('tip').hidden = !id; if (id) $('tip').replaceChildren(el('b', gun.info[id].name), gun.info[id].note);
  };

  // ── 審核 ──
  radios.forEach(x => { x.onchange = () => { store.set(`verdict:${gun.spec.id}`, x.value); $('saved').textContent = `已記下：${x.value}`; paintVerdict(); }; });
  note.oninput = () => store.set(`note:${gun.spec.id}`, note.value);
  $('copy').onclick = async () => { const v = verdictOf(gun.spec.id), t = `${gun.spec.name}：${v}${v === '修改' && note.value.trim() ? `。${note.value.trim()}` : ''}`; try { await navigator.clipboard.writeText(t); $('saved').textContent = '已複製，貼到對話中即可'; } catch { $('saved').textContent = t; } };

  // ── 試射場 ──
  { // 密位點瞄準鏡：座標單位為 mil，10 倍時畫面高 84.8 mil
    const dots = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map(i => `<circle cx="${i}" cy="0" r=".13"/><circle cx="0" cy="${i}" r=".13"/>`).join('');
    $('scope').innerHTML = `<path fill-rule="evenodd" d="M-400-400H400V400H-400ZM39 0A39 39 0 1 0-39 0A39 39 0 1 0 39 0Z"/><path d="M-39 0H-6M6 0H39M0-39V-6M0 6V39" stroke="#000" stroke-width=".55"/><path d="M-6 0H6M0-6V6" stroke="#000" stroke-width=".07"/>${dots}`;
  }
  const lock = async () => { unlock(); try { await canvas.requestPointerLock(); } catch { $('resume').textContent = '無法鎖定滑鼠，請再點一次'; } };
  document.addEventListener('pointerlockchange', () => { range.locked = document.pointerLockElement === canvas; $('pause').hidden = range.locked; $('resume').textContent = '點一下繼續射擊'; });
  $('enter').onclick = () => { stage.remove(gun.root); range.enter(gun, mode()); orbit.enabled = false; $('show').hidden = true; $('range').hidden = false; $('pause').hidden = false; $('tip').hidden = true; $('labels').hidden = true; document.body.classList.add('firing'); size(); lock(); };
  $('resume').onclick = lock;
  $('back').onclick = () => { document.exitPointerLock?.(); range.exit(); modes.forEach(m => m.checked = m.value === range.mode); showMode(); seat(); orbit.enabled = true; $('show').hidden = false; $('range').hidden = true; $('labels').hidden = false; document.body.classList.remove('firing'); size(); };

  function size() { const full = range.active; canvas.style.height = full ? '100%' : ''; const w = canvas.clientWidth, h = canvas.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; const wide = w > 820;
    cam.fov = wide ? 24 : 34; if (wide) cam.setViewOffset(w, h, w > 1000 ? 150 : 90, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); range.resize(w / h); }
  addEventListener('resize', size); size(); $('loading').hidden = true;

  const v = new THREE.Vector3(), box = new THREE.Box3(), damp = THREE.MathUtils.damp, c = THREE.MathUtils.smoothstep; let last = performance.now();
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (range.active) { range.update(dt); r.toneMappingExposure = .5; range.render(r); r.toneMappingExposure = 1; return; }
    const p = gun.pose; p.explode = Math.abs(p.explode - explode) < .0005 ? explode : damp(p.explode, explode, 8, dt); p.collapsed = damp(p.collapsed, collapse, 10, dt);
    cyc += dt; p.charge = c(cyc, 0, .3) * (1 - c(cyc, .4, .46)); p.bolt = p.charge; if (cyc < 1) p.cover = Math.max(p.cover, c(cyc, .02, .1)); else p.cover = damp(p.cover, 0, cyc > 3 ? 6 : 0, dt);
    gun.update(); demo.visible = p.explode > .5; stage.scale.setScalar(gun.show.scale * (1 - p.explode * .28)); stage.position.set(p.explode * -.03, p.explode * .03, 0);
    if (moved) pick(); orbit.update(); r.render(scene, cam);
    const lo = Math.max(0, (p.explode - .6) / .4), used: [number, number, number][] = []; $('labels').style.opacity = String(innerWidth > 820 ? lo : 0);
    if (lo > 0) for (const { id, s } of labels) {
      s.hidden = !gun.parts[id].visible; box.setFromObject(gun.parts[id]); box.getCenter(v); v.y = box.min.y; v.project(cam);
      const x = (v.x * .5 + .5) * canvas.clientWidth, hw = s.textContent!.length * 7.5; let y = (-v.y * .5 + .5) * canvas.clientHeight + 4;
      for (let k = 0; k < 6; k++) { const hit = used.find(q => Math.abs(q[0] - x) < q[2] + hw && Math.abs(q[1] - y) < 19); if (!hit) break; y = hit[1] + 19; } used.push([x, y, hw]);
      s.style.transform = `translate(${x}px,${y}px) translateX(-50%)`;
    }
  }
  r.setAnimationLoop(frame);
  if (import.meta.env.DEV) Object.assign(window, { dbg: { get gun() { return gun; }, cam, orbit, range, scene, THREE, r } });
}
requestAnimationFrame(() => setTimeout(() => { try { start(); } catch (e) { console.error(e); $('loading').textContent = '無法建立 3D 畫面，請確認瀏覽器已啟用 WebGL 2 後重新整理'; } }, 30));
