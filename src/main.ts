import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildM4A1, cartridge, PARTS, type PartId } from './weapons/m4a1';
import { studioEnv } from './render/materials';
import { M4A1 as S, type FireMode } from './data/weapons';
import { climb, freeRecoil, recoilLevel } from './core/recoil';
import { Range } from './range';
import { sfx, unlock } from './audio';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const store = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 無法儲存時仍可使用 */ } } };

const rec = freeRecoil(S);
$('spec').replaceChildren(...([
  ['口徑', S.caliber], ['彈匣容量', `${S.magSize} 發`], ['理論射速', '700–950 發/分'], ['遊戲射速', `${S.rpm} 發/分`], ['槍口初速', `${S.muzzleVelocity} m/s`], ['有效射程', `${S.effectiveRange} m`],
  ['射擊模式', '單發、全自動'], ['槍管長', `${S.barrel} mm`], ['全長', `${S.length[0]}–${S.length[1]} mm`], ['滿彈重', `約 ${S.weight} kg`],
  ['後座力', `${rec.energy.toFixed(1)} J（${recoilLevel(rec.energy)}）`], ['後座衝量', `${rec.impulse.toFixed(1)} N·s`], ['單發槍口上揚', `${climb(S).toFixed(2)}°`], ['連射 5 發上揚', `${climb(S, 5).toFixed(2)}°`],
]).flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));

function start() {
  const canvas = $<HTMLCanvasElement>('gl');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = studioEnv(r); scene.environmentIntensity = 1;
  const cam = new THREE.PerspectiveCamera(24, 1, .05, 20); cam.position.set(.62, .22, 1.78);
  const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.minDistance = .35; orbit.maxDistance = 4.5; orbit.enablePan = false; orbit.autoRotateSpeed = .5; orbit.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.addEventListener('pointerdown', () => { orbit.autoRotate = false; });
  const key = new THREE.DirectionalLight(0xfff2dd, 2.8); key.position.set(.5, 1.6, 1.1); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -.0002; key.shadow.normalBias = .0012; key.shadow.radius = 3; Object.assign(key.shadow.camera, { left: -.75, right: .75, top: .6, bottom: -.6, near: .3, far: 4 });
  const rim = new THREE.DirectionalLight(0xdde8ff, 3); rim.position.set(-.8, .9, -1.4); scene.add(key, rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 p; void main(){p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p; void main(){ float d=length(vec2(p.x/.52,p.y/.13)); gl_FragColor=vec4(.05,.06,.04,.42*exp(-d*d*1.4)); }' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.33; scene.add(floor);

  const gun = buildM4A1(), stage = new THREE.Group(); scene.add(stage);
  const demo = cartridge(gun.mats); demo.scale.setScalar(.001); demo.visible = false; demo.position.set(.1, -.2, 0); stage.add(demo);
  const seat = () => { stage.add(gun.root); gun.root.rotation.set(0, 0, 0); gun.root.position.set(.03, .03, 0); }; seat();
  const range = new Range(gun, r);

  // ── 展示間操作 ──
  let explode = 0, cyc = 9;
  $<HTMLInputElement>('explode').oninput = e => { explode = +(e.target as HTMLInputElement).value / 100; };
  const toggle = (id: string, f: (on: boolean) => void) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', String(on)); unlock(); sfx.click(); f(on); }; };
  toggle('optic', on => gun.pose.optic = on); let collapse = 0; toggle('stock', on => collapse = +on);
  const modes = [...document.querySelectorAll<HTMLInputElement>('input[name=mode]')], mode = () => modes.find(m => m.checked)!.value as FireMode;
  const showMode = () => { gun.pose.mode = mode() === 'auto' ? 2 : 1; }; modes.forEach(m => m.onchange = () => { unlock(); sfx.click(0, 4200, .35); showMode(); });
  $('cycle').onclick = () => { unlock(); sfx.slide(); sfx.clack(.42); cyc = 0; };
  const names = Object.entries(PARTS) as [PartId, typeof PARTS[PartId]][];
  const labels = names.map(([id, p]) => { const s = document.createElement('span'); s.textContent = p.name; $('labels').append(s); return { id, s }; });
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9); let hover: PartId | null = null, moved = false;
  canvas.addEventListener('pointermove', e => { mouse.set(e.offsetX / canvas.clientWidth * 2 - 1, 1 - e.offsetY / canvas.clientHeight * 2); moved = true; $('tip').style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 260)}px,${e.clientY + 18}px)`; });
  canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
  const pick = () => { moved = false; ray.setFromCamera(mouse, cam); const h = ray.intersectObject(gun.root, true).find(x => { for (let o: THREE.Object3D | null = x.object; o; o = o.parent) if (!o.visible) return false; return true; }); hover = null; for (let o = h?.object ?? null; o; o = o.parent) if (o.name in PARTS) { hover = o.name as PartId; break; }
    $('tip').hidden = !hover; if (hover) { const b = document.createElement('b'); b.textContent = PARTS[hover].name; $('tip').replaceChildren(b, PARTS[hover].note); } };

  // ── 審核 ──
  const note = $<HTMLTextAreaElement>('note'), radios = [...document.querySelectorAll<HTMLInputElement>('input[name=v]')];
  const paint = () => { const v = radios.find(x => x.checked)?.value; $('fix').hidden = v !== '修改'; $('copy').hidden = !v; };
  radios.forEach(x => { x.checked = store.get('verdict:m4a1') === x.value; x.onchange = () => { store.set('verdict:m4a1', x.value); $('saved').textContent = `已記下：${x.value}`; paint(); }; });
  note.value = store.get('note:m4a1'); note.oninput = () => store.set('note:m4a1', note.value); paint();
  $('copy').onclick = async () => { const v = radios.find(x => x.checked)!.value, t = `M4A1：${v}${v === '修改' && note.value.trim() ? `。${note.value.trim()}` : ''}`; try { await navigator.clipboard.writeText(t); $('saved').textContent = '已複製，貼到對話中即可'; } catch { $('saved').textContent = t; } };

  // ── 試射場 ──
  const lock = async () => { unlock(); try { await canvas.requestPointerLock(); } catch { $('resume').textContent = '無法鎖定滑鼠，請再點一次'; } };
  document.addEventListener('pointerlockchange', () => { range.locked = document.pointerLockElement === canvas; $('pause').hidden = range.locked; $('resume').textContent = '點一下繼續射擊'; });
  $('enter').onclick = () => { range.enter(mode()); orbit.enabled = false; $('show').hidden = true; $('range').hidden = false; $('pause').hidden = false; $('tip').hidden = true; $('labels').hidden = true; document.body.classList.add('firing'); size(); lock(); };
  $('resume').onclick = lock;
  $('back').onclick = () => { document.exitPointerLock?.(); range.exit(); modes.forEach(m => m.checked = m.value === range.mode); showMode(); seat(); orbit.enabled = true; $('show').hidden = false; $('range').hidden = true; $('labels').hidden = false; document.body.classList.remove('firing'); size(); };

  function size() { const full = range.active; canvas.style.height = full ? '100%' : ''; const w = canvas.clientWidth, h = canvas.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; const wide = w > 820;
    cam.fov = wide ? 24 : 34; if (wide) cam.setViewOffset(w, h, w > 1000 ? 150 : 90, 0, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); range.resize(w / h); }
  addEventListener('resize', size); size(); $('loading').hidden = true;

  const v = new THREE.Vector3(), box = new THREE.Box3(), damp = THREE.MathUtils.damp; let last = performance.now();
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (range.active) { range.update(dt); r.toneMappingExposure = .5; range.render(r); r.toneMappingExposure = 1; return; }
    const p = gun.pose; p.explode = Math.abs(p.explode - explode) < .0005 ? explode : damp(p.explode, explode, 8, dt); p.collapsed = damp(p.collapsed, collapse, 10, dt);
    cyc += dt; const c = THREE.MathUtils.smoothstep; p.charge = c(cyc, 0, .3) * (1 - c(cyc, .4, .46)); p.bolt = p.charge; if (cyc < 1) p.cover = Math.max(p.cover, c(cyc, .02, .1)); else p.cover = damp(p.cover, 0, cyc > 3 ? 6 : 0, dt);
    gun.update(); demo.visible = p.explode > .5; stage.scale.setScalar(1 - p.explode * .28); stage.position.x = p.explode * -.03; stage.position.y = p.explode * .03;
    if (moved) pick(); orbit.update(); r.render(scene, cam);
    const lo = Math.max(0, (p.explode - .6) / .4); $('labels').style.opacity = String(innerWidth > 820 ? lo : 0);
    const used: [number, number, number][] = [];
    if (lo > 0) for (const { id, s } of labels) { s.hidden = !gun.parts[id].visible; box.setFromObject(gun.parts[id]); box.getCenter(v); v.y = box.min.y; v.project(cam); const x = (v.x * .5 + .5) * canvas.clientWidth, hw = s.textContent!.length * 7.5; let y = (-v.y * .5 + .5) * canvas.clientHeight + 4;
      for (let k = 0; k < 6; k++) { const hit = used.find(u => Math.abs(u[0] - x) < u[2] + hw && Math.abs(u[1] - y) < 19); if (!hit) break; y = hit[1] + 19; } used.push([x, y, hw]);
      s.style.transform = `translate(${x}px,${y}px) translateX(-50%)`; }
  }
  r.setAnimationLoop(frame);
  if (import.meta.env.DEV) Object.assign(window, { dbg: { gun, cam, orbit, range, scene, THREE, r } });
}
requestAnimationFrame(() => setTimeout(() => { try { start(); } catch (e) { console.error(e); $('loading').textContent = '無法建立 3D 畫面，請確認瀏覽器已啟用 WebGL 2 後重新整理'; } }, 30));
