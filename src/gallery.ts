import { nextSight, SIGHT_NAME, SIGHTS } from './core/sights';
import { onLang, tr } from './lang';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { animate, cycle } from './actors/rig';
import type { Armory } from './armory';
import { type Mood, sfx, unlock } from './audio';
import { climb, freeRecoil, recoilLevel } from './core/recoil';
import { Rack } from './core/rack';
import { SQUAD_IDS, SQUAD_NAMES } from './core/squad';
import { MONSTERS, type MonsterId, ready, voiceOf } from './data/monsters';
import { type FireMode, type WeaponSpec } from './data/weapons';
import { Range } from './range';
import { studioEnv } from './render/materials';
import { store } from './store';
import { ARSENAL } from './weapons';
import { BAT_SPEC } from './weapons/bat';
import type { Gun } from './weapons/kit';
import { engine } from './actors/tools';
import { able, ARMS, axed, armed, canLose, swing } from './core/limbs';
import { Creatures, swell, type View } from './world/creatures';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };

function specRows(S: WeaponSpec): [string, string][] {
  const rec = freeRecoil(S), auto = S.modes.includes('auto');
  return [
    [tr('口徑'), tr(S.caliber)], [tr('彈匣容量'), tr('{0} 發', S.magSize)], auto ? [tr('射速'), tr('{0} 發/分', S.rpm)] : [tr('動作方式'), tr(S.cyclic)],
    [tr('槍口初速'), `${S.muzzleVelocity} m/s`], [tr('有效射程'), `${S.effectiveRange} m`], [tr('射擊模式'), S.modes.map(m => ({ safe: tr('保險'), semi: tr('單發'), auto: tr('全自動') })[m]).join(tr('、'))], [tr('槍管長'), `${S.barrel} mm`],
    [tr('全長'), S.length[0] === S.length[1] ? `${S.length[0]} mm` : `${S.length[0]}–${S.length[1]} mm`], [tr('滿彈重'), tr('約 {0}', S.weight < 1 ? `${Math.round(S.weight * 1000)} g` : `${S.weight} kg`)],
    [tr('後座力'), tr('{0} J（{1}）', rec.energy.toFixed(1), tr(recoilLevel(rec.energy)))], [tr('單發槍口上揚'), `${climb(S).toFixed(2)}°`], ...(auto ? [[tr('連射 10 發上揚'), `${climb(S, 10).toFixed(2)}°`] as [string, string]] : []),
  ];
}

/** 展示間：槍枝與怪物逐一檢視，並可進入試射場 */
export function createGallery(r: THREE.WebGLRenderer, canvas: HTMLCanvasElement, armory: Armory, creatures: () => Creatures, lock: () => void, resize: () => void, prep: () => Promise<void>) {
  const scene = new THREE.Scene(); scene.environment = studioEnv(r);
  const cam = new THREE.PerspectiveCamera(24, 1, .05, 20); cam.position.set(.62, .22, 1.78);
  const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.minDistance = .35; orbit.maxDistance = 4.5; orbit.enablePan = false; orbit.autoRotateSpeed = .5; orbit.enabled = false; orbit.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.addEventListener('pointerdown', () => { orbit.autoRotate = false; });
  const key = new THREE.DirectionalLight(0xfff2dd, 2.8); key.position.set(.5, 1.6, 1.1); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -.0002; key.shadow.normalBias = .0012; key.shadow.radius = 3; Object.assign(key.shadow.camera, { left: -.75, right: .75, top: .6, bottom: -.6, near: .3, far: 4 });
  const rim = new THREE.DirectionalLight(0xdde8ff, 3); rim.position.set(-.8, .9, -1.4); scene.add(key, rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p; void main(){p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p; void main(){ float d=length(vec2(p.x/.52,p.y/.13)); gl_FragColor=vec4(.05,.06,.04,.42*exp(-d*d*1.4)); }' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.33; scene.add(floor);
  const stage = new THREE.Group(), rack = new Rack(ARSENAL.map(a => a.spec)), all = new Rack([...ARSENAL.map(a => a.spec), BAT_SPEC]), range = new Range(r, armory, all); let open = false; scene.add(stage);

  // ── 選槍 ──
  const demos = new Map<string, THREE.Group>(); let beast: View | null = null, act = -1; let gun!: Gun, demo!: THREE.Group, explode = 0, collapse = 0, cyc = 9, labels: { id: string; s: HTMLElement }[] = [];
  const modes = [...document.querySelectorAll<HTMLInputElement>('input[name=mode]')];
  const mode = () => modes.find(m => m.checked)!.value as FireMode, showMode = () => { gun.pose.mode = mode() === 'auto' || !gun.spec.modes.includes('semi') ? 2 : 1; };
  /** 瞄具按鈕寫出目前裝的是哪一種，每按一次換一種 */
  const showSight = () => { const o = gun.pose.optic; $('optic').hidden = !SIGHTS[gun.spec.id]; $('optic').textContent = tr(SIGHT_NAME[o]); press('optic', !!o); };
  const press = (id: string, on: boolean) => $(id).setAttribute('aria-pressed', String(on));
  const seat = () => { const { scale, center } = gun.show; gun.root.rotation.set(0, 0, 0); gun.root.scale.setScalar(1); gun.root.position.set(-center[0] / 1000, -center[1] / 1000, 0); stage.add(gun.root); return scale; };
  const tools = (g: boolean, k = g ? 'gun' : 'beast') => { for (const q of document.querySelectorAll<HTMLElement>('nav [data-for]')) q.hidden = !q.dataset.for!.split(' ').includes(k); $('labels').hidden = !g; $('show').classList.toggle('beast', !g); floor.position.y = g ? -.33 : -.2; };
  // ── 握持檢視 ──
  let held = false, fire = 0, paused = false; const holdCam = new THREE.PerspectiveCamera(), M = new THREE.Matrix4(), S3 = new THREE.Vector3();
  const isOn = (id: string) => $(id).getAttribute('aria-pressed') === 'true', scrub = $<HTMLInputElement>('scrub');
  function hold(on: boolean) {
    if (on === held) return; held = on; press('grip', on); fire = 0; paused = false; scrub.value = '0'; $('tip').hidden = true;
    if (on) { stage.remove(gun.root); range.enter(gun, mode()); range.demoRefill(); $('labels').hidden = true; tools(true, 'hold'); $('labels').hidden = true; orbit.autoRotate = false; cam.position.set(-.85, .34, -1.75); }
    else { range.exit(); showMode(); seat(); tools(true); $('stock').hidden = !gun.options.stock; press('do-aim', false); press('fp', false); }
    showSight(); $('modes').hidden = gun.spec.modes.length < 2;
  }
  $('grip').onclick = () => { unlock(); sfx.click(); hold(!held); };
  $('do-fire').onclick = () => { unlock(); paused = false; fire = range.demoFire() ? mode() === 'auto' ? .5 : .05 : 0; };
  for (const [id, e] of [['do-reload', false], ['do-empty', true]] as const) $(id).onclick = () => { unlock(); paused = false; fire = 0; range.demoReload(e); };
  scrub.oninput = () => { if (!range.reloading) range.demoReload(true); paused = true; const q = range.reloading!; q.t = Math.min(.995, +scrub.value / 100) * q.dur; };
  function holdFrame(dt: number) {
    const pull = fire > 0; fire = Math.max(0, fire - dt); range.demo(paused ? 1e-5 : dt, { fire: pull, aim: isOn('do-aim') }); const q = range.reloading; if (!paused) scrub.value = String(q ? q.t / q.dur * 100 : 0);
    r.autoClear = true; r.toneMappingExposure = 1;
    if (isOn('fp')) range.renderView(r, range.viewCam);
    else { orbit.update(); const k = 1 / Math.min(1.25, gun.show.scale * .85); holdCam.copy(cam, false); holdCam.near = .01; holdCam.updateProjectionMatrix(); cam.updateMatrixWorld(); M.copy(cam.matrixWorld); S3.setFromMatrixPosition(M).multiplyScalar(k); S3.x += (gun.show.center[0] - 40) / 1000; S3.y += gun.show.center[1] / 1000 - .02; M.setPosition(S3).premultiply(range.hipMatrix()); M.decompose(holdCam.position, holdCam.quaternion, holdCam.scale); holdCam.scale.setScalar(1); holdCam.updateMatrixWorld(true); range.renderView(r, holdCam); }
    r.toneMappingExposure = 1;
  }

  let want = '';
  /** 清單上合成一項的怪物，以及下方可切換的外觀：[怪物, 外觀, 按鈕文字]；每次點進去都從第一種開始 */
  const KIN: { id: MonsterId; label: string; of: [MonsterId, string, string][] }[] = [
    { id: 'walker', label: '感染者', of: [['walker', 'walker2', '上班族'], ['walker', 'walker', '光頭'], ['resident', 'resident', '男居民'], ['resident', 'resident2', '女居民']] },
    { id: 'runner', label: '奔跑者', of: [['runner', 'runner', '枯瘦'], ['husk', 'husk', '蒼白']] },
    { id: 'spitter', label: '噴吐者', of: [['spitter', 'spitter', '防護衣'], ['spitter', 'spitter2', '赤膊胖子'], ['spitter', 'spitter3', '吊帶胖子']] },
    { id: 'axeman', label: '伐木巨漢', of: [['axeman', 'axeman', '長斧'], ['axeman', 'axeman2', '電鋸'], ['axeman', 'axeman3', '鋸木刀']] },
    { id: 'hound', label: '殭屍動物', of: [['hound', 'hound', '狗'], ['cow', 'cow', '牛'], ['croc', 'croc', '鱷魚']] },
  ], kinOf = (id: MonsterId) => KIN.find(k => k.of.some(q => q[0] === id));
  const showKin = (id: MonsterId, look: string) => { const k = kinOf(id), box = $('kin'); box.hidden = !k; if (!k) { box.replaceChildren(); return; } const seg = document.createElement('div'); seg.className = 'seg'; seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', tr('{0}的種類', tr(k.label))); seg.append(...k.of.map(([t, l, name]) => { const q = document.createElement('label'), i = document.createElement('input'); i.type = 'radio'; i.name = 'kin'; i.value = l; i.checked = l === look; i.onchange = () => { unlock(); sfx.click(); selectBeast(t, l); }; q.append(i, el('span', tr(name))); return q; })); box.replaceChildren(seg); };
  function selectBeast(id: MonsterId, look: string = id) { hold(false); want = look; /* 換種類時按鈕不重建，焦點才不會跑掉 */ const mark = document.querySelector<HTMLInputElement>(`input[name=kin][value=${look}]`); if (mark) mark.checked = true;
    const S = MONSTERS[id], C = creatures(); $('loading').hidden = false; $('loading').textContent = tr('正在載入模型…'); C.load(look).then(() => { if (want !== look) return; beast = C.exhibit(id, look); act = -1; tools(false); if (!document.querySelector(`input[name=kin][value=${look}]`)) showKin(id, look); else $('kin').hidden = false; stage.clear(); stage.add(beast.group); stage.position.set(-.06, -.2, 0); stage.rotation.y = .35; stage.scale.setScalar(.57 / Math.max(1.5, beast.rig.A.height * (id === 'bloater' ? 1.25 : 1), (beast.rig.A.body?.span ?? 0) * 1.35)); $('loading').hidden = true;
      $('name').textContent = tr(S.name); $('name').classList.remove('long'); $('intro').textContent = tr(S.intro); $('spec').replaceChildren(...([[tr('等級'), tr(S.tier)], [tr('生命值'), `${S.hp}`], [tr('移動速度'), `${S.speed} m/s`], [tr('近戰傷害'), `${S.damage}`], [tr('身高'), `${S.height.toFixed(2)} m`], [tr('弱點'), tr(S.weak)], [tr('掉落物'), S.tier === '一般' ? tr('彈藥、醫療包') : S.tier === '菁英' ? tr('步槍、衝鋒槍、手槍等十三種槍') : tr('M249、M82A1、MG3、AWM')], ...(S.credit ? [[tr('模型作者'), tr(/^spitter\d$/.test(look) ? '本專案自行雕塑' : S.credit)]] : [])] as [string, string][]).flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
      }).catch(() => { $('loading').textContent = tr('模型載入失敗，請重新整理後再試一次'); });
  }
  function select(id: string) {
    const was = held; hold(false); want = id; $('loading').hidden = true;
    const g = armory.get(id); if (!demos.has(id)) { const d = g.round(true); d.scale.setScalar(.001); d.position.set((g.show.round[0] - g.show.center[0]) / 1000, (g.show.round[1] - g.show.center[1]) / 1000, 0); demos.set(id, d); }
    gun = g; demo = demos.get(id)!; beast = null; tools(true); stage.clear(); stage.rotation.y = 0; seat(); stage.add(demo); store.set('gun', id);
    const S = gun.spec; $('name').textContent = tr(S.name); $('name').classList.toggle('long', S.name.length > 14); $('intro').textContent = tr(S.intro); $('spec').replaceChildren(...specRows(S).flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
    explode = 0; $<HTMLInputElement>('explode').value = '0'; gun.pose.explode = 0; collapse = 0; gun.pose.collapsed = 0; press('stock', false); showSight(); $('stock').hidden = !gun.options.stock;
    $('cycle').textContent = 'slide' in gun.info ? tr('拉動滑套') : S.pump ? tr('推拉護木') : S.wheel ? tr('扳動擊錘') : tr('拉動槍機'); $('modes').hidden = S.modes.length < 2; modes[0].checked = true; showMode();
    if (was) queueMicrotask(() => hold(true));
    $('labels').replaceChildren(); labels = Object.entries(gun.info).map(([pid, p]) => { const s = el('span', tr(p.name)); $('labels').append(s); return { id: pid, s }; });
  }
  const option = (id: string, name: string, pick: () => void) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'radio'; i.name = 'gun'; i.value = id; i.id = `gun-${id}`; i.onchange = () => { unlock(); sfx.click(); pick(); }; l.append(i, el('span', name)); return l; };
  /** 槍枝依種類分直行，行內由弱到強；怪物排成一列 */
  const fill = (guns: boolean) => { $('guns').classList.toggle('kinds', guns); $('guns').replaceChildren(...(guns
    ? rack.groups.map(({ kind: k, guns: list }) => { const c = document.createElement('div'); c.setAttribute('role', 'group'); c.setAttribute('aria-label', tr(k)); c.append(el('b', tr(k)), ...list.map(S => option(S.id, S.name, () => select(S.id)))); return c; })
    : Object.values(MONSTERS).filter(m => ready(m.id) && (kinOf(m.id)?.id ?? m.id) === m.id).map(m => option(m.id, tr(kinOf(m.id)?.label ?? m.name), () => selectBeast(m.id, kinOf(m.id)?.of[0][1]))))); fit(); };
  const section = (guns: boolean) => { fill(guns); const id = guns ? (ARSENAL.find(a => a.spec.id === store.get('gun')) ?? ARSENAL[0]).spec.id : 'walker'; $<HTMLInputElement>(`gun-${id}`).checked = true; if (guns) select(id); else selectBeast('walker', 'walker2'); };
  for (const q of document.querySelectorAll<HTMLInputElement>('input[name=sect]')) q.onchange = () => { unlock(); sfx.click(); section(q.value === 'gun'); };
  const cry = (m: Mood) => { if (!beast) return; unlock(); sfx.voice(voiceOf(beast.look), m, 0, 0); };
  $('do-walk').onclick = () => { act = -1; if (beast) { beast.m.dead = -1; cry('idle'); } }; $('do-attack').onclick = () => { if (beast) { act = 0; beast.m.dead = -1; const bomb = armed(beast.type, beast.gone); const hop = beast.type === 'leaper' && beast.m.style !== 4 && Creatures.gait(beast.type, beast.gone) === 'prowl'; beast.m.style = bomb ? 3 : hop ? 4 : axed(beast.type, beast.gone) ? beast.m.style || beast.gone & ARMS || beast.m.gait === 'crawl' ? 0 : 2 : beast.type === 'tyrant' && beast.m.style === 2 ? 5 : beast.type === 'tyrant' && beast.m.style === 0 && !(beast.gone & ARMS) ? 2 : swing(beast.m.style ? 0 : 1, beast.gone); if (bomb) sfx.fuse(0, 0); else if (hop) sfx.shriek(0, 0); else cry('attack'); } }; $('do-die').onclick = () => { act = -1; if (beast) { beast.m.dead = 0; cry('die'); } };

  /** 依序打斷手腳，全部斷過後復原 */
  $('do-cut').onclick = () => { if (!beast) return; unlock(); const S = MONSTERS[beast.type], C = creatures(), l = [1, 2, 0, 3].find(q => canLose(S, beast!.gone, q)); if (l === undefined) C.sever(beast, 0); else { C.sever(beast, beast.gone | 1 << l); sfx.sever(0, 0); } beast.m.gait = Creatures.gait(beast.type, beast.gone); beast.m.dead = -1; act = -1; };
  // ── 展示間操作 ──
  $<HTMLInputElement>('explode').oninput = e => { explode = +(e.target as HTMLInputElement).value / 100; };
  const toggle = (id: string, f: (on: boolean) => void) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; press(id, on); unlock(); sfx.click(); f(on); }; };
  toggle('do-aim', () => {}); toggle('fp', () => {}); toggle('slowmo', () => {}); toggle('stock', on => collapse = +on);
  $('optic').onclick = () => { gun.pose.optic = nextSight(gun.spec.id, gun.pose.optic); showSight(); unlock(); sfx.click(); };
  modes.forEach(m => m.onchange = () => { unlock(); sfx.click(0, 4200, .35); if (held) range.setMode(mode()); else showMode(); });
  $('cycle').onclick = () => { unlock(); if (!sfx.mech(gun.spec.id, 'rackBack')) sfx.slide(); if (!sfx.mech(gun.spec.id, 'rackGo', 1, .4)) sfx.clack(.42); cyc = 0; };
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9); let moved = false;
  canvas.addEventListener('pointermove', e => { mouse.set(e.offsetX / canvas.clientWidth * 2 - 1, 1 - e.offsetY / canvas.clientHeight * 2); moved = true; $('tip').style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 260)}px,${e.clientY + 18}px)`; });
  canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
  const pick = () => {
    moved = false; ray.setFromCamera(mouse, cam); const h = ray.intersectObject(gun.root, true).find(x => { for (let o: THREE.Object3D | null = x.object; o; o = o.parent) if (!o.visible) return false; return true; });
    let id = ''; for (let o = h?.object ?? null; o; o = o.parent) if (o.name in gun.info) { id = o.name; break; }
    $('tip').hidden = !id; if (id) $('tip').replaceChildren(el('b', tr(gun.info[id].name)), tr(gun.info[id].note));
  };

  // ── 試射場 ──
  $('enter').onclick = async () => { hold(false); await Promise.all([prep(), range.hall.ready, (range.cast(), creatures().load(range.wearing))]); if (range.active || !open) return; stage.remove(gun.root); range.enter(gun, mode()); range.reflect(creatures()); orbit.enabled = false; $('show').hidden = true; $('range').hidden = false; $('tip').hidden = true; $('labels').hidden = true; document.body.classList.add('firing'); resize(); lock(); };
    $('back').onclick = () => { $('pause').hidden = true; const id = range.id; range.exit(); $<HTMLInputElement>(`gun-${id}`).checked = true; select(id); modes.forEach(m => m.checked = m.value === range.mode); showMode(); orbit.enabled = true; $('show').hidden = false; $('range').hidden = true; $('labels').hidden = false; document.body.classList.remove('firing'); resize(); };

  // 暫停時的角色選單：點一位就換上並繼續射擊
  const faces = import.meta.glob('./assets/squad/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
  const people = SQUAD_IDS.map(id => { const b = el('button', '') as HTMLButtonElement, i = new Image(88, 88); b.type = 'button'; i.src = faces[`./assets/squad/${id}.webp`]; i.alt = ''; const s = el('span', ''); onLang(() => { s.textContent = tr(SQUAD_NAMES[id]); }); b.append(i, s); b.onclick = () => { range.wear(id); lock(); }; return { id, b }; });
  $('people').replaceChildren(...people.map(q => q.b)); range.worn = () => people.forEach(({ id, b }) => b.setAttribute('aria-pressed', String(id === range.wearing)));
  // 暫停時的選槍畫面：點任一把就換上並繼續射擊
  onLang(() => $('racks').replaceChildren(...all.groups.map(({ kind, guns: list }) => { const c = document.createElement('div'); c.setAttribute('role', 'group'); c.setAttribute('aria-label', tr(kind)); c.append(el('b', tr(kind)), ...list.map(S => { const b = el('button', tr(S.name)) as HTMLButtonElement; b.type = 'button'; b.dataset.gun = S.id; b.onclick = () => { range.pick(S.id); lock(); }; return b; })); return c; })));

  let W = 1, H = 1;
  /** 槍枝選單較高：把畫面中心移到選單上方的空間，並在空間不足時拉遠 */
  function fit() {
    const wide = W > 820; cam.aspect = W / H; cam.fov = wide ? 24 : 34; let up = 0;
    if (wide && $('guns').classList.contains('kinds') && !$('show').hidden) { const top = $('guns').getBoundingClientRect().top, room = Math.max(160, top - 104); up = Math.max(0, H / 2 - (100 + top) / 2); cam.fov = Math.min(40, 24 * Math.max(1, .54 * H / room)); }
    if (wide) cam.setViewOffset(W, H, W > 1000 ? 150 : 90, up, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix();
  }
  function size(w: number, h: number) { W = w; H = h; fit(); range.resize(w / h); }

  const v = new THREE.Vector3(), box = new THREE.Box3(), damp = THREE.MathUtils.damp, c = THREE.MathUtils.smoothstep;
  function frame(dt: number) {
    if ((held || beast) && isOn('slowmo')) dt *= .2;
    if (held) { holdFrame(dt); return; }
    if (range.active) { range.update(dt); r.toneMappingExposure = .5; range.render(r); r.toneMappingExposure = 1; return; }
    if (beast) { const m = beast.m, S = MONSTERS[beast.type]; m.time += dt; engine.value = (engine.value + dt) % 1000; m.speed = act >= 0 || m.dead >= 0 ? 0 : able(S, beast.gone).speed * .75; m.phase += m.speed * dt / cycle(beast.rig.A, m); if (act >= 0) { act += dt / S.attack; if (act >= 1) act = -1; } m.attack = act; swell(beast); if (beast.type === 'leaper') { const fly = m.style === 4 && act > .55 && act < .92; m.air = THREE.MathUtils.damp(m.air ?? 0, fly ? 1 : 0, 14, dt); } if (m.dead >= 0) m.dead += dt; { const rev = Creatures.motor(beast); if (rev >= 0) sfx.motor(-1, 0, 0, rev, m.style === 2 && act > .44 && act < .78); } animate(beast.rig, m, 1 - Math.exp(-16 * dt)); orbit.update(); r.render(scene, cam); return; }
    const p = gun.pose; p.explode = Math.abs(p.explode - explode) < .0005 ? explode : damp(p.explode, explode, 8, dt); p.collapsed = damp(p.collapsed, collapse, 10, dt);
    cyc += dt; p.charge = c(cyc, 0, .3) * (1 - c(cyc, .4, .46)); p.bolt = p.charge; if (gun.spec.boltAction) { p.turn = c(cyc, 0, .16) * (1 - c(cyc, .52, .66)); p.bolt = c(cyc, .15, .32) * (1 - c(cyc, .38, .52)); } if (cyc < 1) p.cover = Math.max(p.cover, c(cyc, .02, .1)); else p.cover = damp(p.cover, 0, cyc > 3 ? 6 : 0, dt);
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
  return { frame, size, range, get open() { return open; }, get firing() { return range.active && !held; }, show() { open = orbit.enabled = true; $('show').hidden = false; $('labels').hidden = false; $<HTMLInputElement>('sect-gun').checked = true; section(true); }, hide() { hold(false); open = orbit.enabled = false; $('show').hidden = true; $('labels').hidden = true; $('tip').hidden = true; } };
}
