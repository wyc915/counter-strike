import { tool } from './render/lighten';
import { homeView, theCity } from './core/city';
import { plan } from 'virtual:town';
import { ahead } from './core/ahead';
import { BODIES } from './actors/body';
import { KITS } from './world/kit';
import { TILES } from './world/tiles';
import './style.css';
import * as THREE from 'three';
import { Armory } from './armory';
import { awake, fetchCries, fetchSounds, sfx, unlock } from './audio';
import { DIFFICULTY, type Difficulty } from './data/monsters';
import { Game } from './game/game';
import { Creatures } from './world/creatures';
import { createGallery } from './gallery';
import { type Link, newCode, open as connect, solo } from './net';
import titleEn from './assets/ui/title_en.webp';
import titleZh from './assets/ui/title.webp';
import { lang, onLang, setLang, tr } from './lang';
import { music } from './music';
import type { Rules } from './core/sim';
import { type Hour, hourOf } from './world/daylight';
import { by, level, LEVELS, nearFirst, span, TIER } from './render/quality';
import { skipIntro, store } from './store';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
type Mode = 'home' | 'gallery' | 'game';
/** 讓畫面先更新一次再繼續 */
const breathe = () => new Promise<void>(ok => requestAnimationFrame(() => setTimeout(ok, 0)));
const stage = (t: string, k: number) => { const l = $('loading'), p = `${Math.round(k * 100)}%`; l.textContent = `${t} ${p}`; l.hidden = false; l.classList.add('busy'); l.style.setProperty('--p', p); return breathe(); };
/** 啟動：下載交給背景執行緒，同時建地圖。首頁出現後若還沒下載完，左上角顯示下載進度 */
async function boot() {
  let shown = false, got = 0; const note = () => { if (shown && !$('loading').classList.contains('busy') && !$('loading').hidden) $('loading').textContent = got < 1 ? `${tr('正在載入場景…')} ${Math.round(got * 100)}%` : tr('正在佈置小鎮…'); };
  await stage(tr('正在載入遊戲…'), .1); /* 地圖檔很小，先拿到再開始下載模型，才不會互搶頻寬 */ theCity(await plan?.().catch(() => undefined)); await ahead([...KITS, ...BODIES], TILES, k => { got = k; note(); }); await stage(tr('正在佈置小鎮…'), .4);
  start(); $('loading').classList.remove('busy'); shown = true; note();
}

function start() {
  music.ready('menu');
  const canvas = $<HTMLCanvasElement>('gl'), r = new THREE.WebGLRenderer({ canvas, antialias: TIER > 0, alpha: true, powerPreference: 'high-performance' });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setOpaqueSort(nearFirst); if (TIER < 2) { const most = Math.min(by(2, 4, 16), r.capabilities.getMaxAnisotropy()); r.capabilities.getMaxAnisotropy = () => most; }
  const armory = new Armory(), game = new Game(r, armory, TIER); /** 單人的任務；rules 為房間的玩法 */ let job: Rules = store.get('job') === 'defend' ? 'defend' : 'escape', rules: Rules = job, mode: Mode = 'home', gallery: ReturnType<typeof createGallery> | null = null, link: Link | null = null, difficulty = (store.get('difficulty') || 'normal') as Difficulty; if (!(difficulty in DIFFICULTY)) difficulty = 'normal'; /** 進場時間：自己選的，與這一局實際用的（多人時由房主決定） */ let hour = hourOf(store.get('hour')), today = hour;
  const warm = async (t: string) => { $('loading').textContent = t; $('loading').hidden = false; $('loading').classList.remove('busy'); await game.compile(r); $('loading').hidden = true; };
  const shown = game.loaded.then(() => warm(tr('正在點亮城市…'))); shown.then(() => { game.creatures.prefetch(); void fetchSounds().catch(() => 0); void fetchCries().catch(() => 0); });
  const roster = new Map<string, string>(); const nick = () => $<HTMLInputElement>('nick').value.trim().slice(0, 10) || tr('玩家'), state = (t: string) => { $('net-state').textContent = t; };

  // ── 畫面大小與動態解析度 ──
  let [least, top] = span(innerWidth, innerHeight, devicePixelRatio), ratio = top, slow = 0, fast = 0, drag = 0;
  function size() { const full = mode !== 'gallery' || !!gallery?.firing; canvas.style.height = full ? '100%' : ''; r.setPixelRatio(mode === 'game' ? ratio : Math.min(devicePixelRatio, mode === 'home' ? 1.5 : 2)); const w = canvas.clientWidth, h = canvas.clientHeight; r.setSize(w, h, false); game.resize(w / h); gallery?.size(w, h); }
  addEventListener('resize', () => { const was = top; [least, top] = span(innerWidth, innerHeight, devicePixelRatio); ratio = Math.min(top, Math.max(least, ratio * top / was)); size(); });

  // ── 滑鼠鎖定 ──
  // 「正在玩」與「滑鼠已鎖定」分開記：瀏覽器規定按 Esc 解鎖後要隔 1.3 秒、而且要再按別的鍵或點一下才准鎖回去，
  // 所以關上選單就直接開始玩，之後的第一次按鍵或點擊再把滑鼠鎖住；沒鎖住的空檔仍讀得到滑鼠移動。
  // 用 Esc 關選單時要等 Esc 放開才鎖：按著的時候鎖住，瀏覽器會在放開那一刻又解除鎖定，選單就跳回來。
  let live = false, asking = false, esc = false, lost = -1e9, tried = 0; const pane = () => $(mode === 'game' ? 'menu' : 'pause'), playing = () => mode === 'game' ? game.active && !game.over : mode === 'gallery' && !!gallery?.firing;
  const free = () => { live = false; document.body.classList.remove('live'); document.exitPointerLock?.(); };
  const grab = async () => { if (!live || asking || esc || document.pointerLockElement) return; asking = true; tried = performance.now(); try { await canvas.requestPointerLock(); } catch { /* 還不准鎖，下次按鍵再試 */ } asking = false; };
  const menu = (on: boolean) => { if (!playing()) return; const s = mode === 'game' ? game : gallery!.range; if (on) { free(); s.rest(); } else { live = true; document.body.classList.add('live'); unlock(); } s.locked = live; pane().hidden = !on; if (mode === 'game') game.menu(on); if (live) void grab(); };
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { if (!live) document.exitPointerLock(); return; } lost = performance.now(); esc = false; if (live) menu(true); });
  addEventListener('keydown', e => { if (e.code === 'Escape') esc = true; if (!playing()) return; if (e.code !== 'Escape' && (e.code !== 'Tab' || e.altKey)) { void grab(); return; } e.preventDefault(); if (e.repeat || e.code === 'Escape' && performance.now() - lost < 250) return; sfx.click(); menu(live); }); // 有的瀏覽器在解鎖時也會送出 Esc，不可當成再按一次
  addEventListener('keyup', e => { if (e.code === 'Escape') { esc = false; void grab(); } });
  addEventListener('mousedown', () => { void grab(); }); addEventListener('mousemove', () => { if (live && performance.now() - tried > 400) void grab(); }); addEventListener('blur', () => { esc = false; if (live && !document.pointerLockElement) menu(true); });

  // ── 切換畫面 ──
  function home() { free(); $('menu').hidden = true; if (game.active) { game.exit(); game.view.setHour(hour); } gallery?.hide(); mode = 'home'; $('home').hidden = false; $('range').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('setup').hidden = !!link?.code; $('lobby').hidden = !link?.code; document.body.classList.add('firing'); size(); }
  const wait = (t: string) => new Promise<void>(ok => { const n = /(\d+)%/.exec(t); $('loading').textContent = t; $('loading').hidden = !t; $('loading').classList.toggle('busy', !!t); $('loading').style.setProperty('--p', n ? n[1] + '%' : '0%'); requestAnimationFrame(() => setTimeout(ok, 0)); });
  let ready: Promise<void> | null = null;
  /** 槍枝與怪物只在第一次進場時建模 */
  const load = () => ready ??= (async () => { await wait(tr('正在載入模型…')); await shown; await tool(); const steps = armory.all.length * 2 + Creatures.names.length; let n = 0; for (const it of [armory.build(), game.preload()]) for await (const t of it) await wait(`${t} ${Math.min(99, Math.round(++n / steps * 100))}%`); await wait(''); })().catch(e => { ready = null; throw e; });
  $('to-gallery').onclick = async () => { unlock(); await wait(tr('正在佈置展示間…')); await game.ready; await tool(); gallery ??= createGallery(r, canvas, armory, () => game.creatures, () => menu(false), size, async () => { if (armory.full) return; let n = 0; for (const t of armory.build()) await wait(`${t} ${Math.round(++n / armory.all.length * 100)}%`); await wait(''); }); $('home').hidden = true; mode = 'gallery'; document.body.classList.remove('firing'); gallery.show(); size(); $('loading').hidden = true; };
  $('to-home').onclick = home;
  function play(d: Difficulty, seed: number, names: [string, string][], how: Rules = 'escape', when: Hour = 'night') {
    if (game.active) game.exit(); today = when; mode = 'game'; music.prefetch('calm', 'boss'); game.begin(link!, link!.me, d, seed, names, how, when); $('home').hidden = $('end').hidden = true; $('range').hidden = false; document.body.classList.add('firing'); size(); void warm(tr('正在準備畫面…'));
    $('pause').hidden = true; $('who').textContent = names.find(([id]) => id === link!.me)?.[1] ?? ''; menu(!document.hasFocus());
  }

  // ── 單人與房間 ──
  const lobby = () => { const names = [...roster.values()]; $('lobby-code').textContent = link!.code; $('lobby-list').replaceChildren(...names.map((n, i) => { const e = document.createElement('li'); e.textContent = n + (i ? '' : tr('（房主）')); return e; })); const host = link!.host, duel = rules === 'duel', alone = duel && names.length < 2; $('lobby-start').hidden = !host; $<HTMLButtonElement>('lobby-start').disabled = alone; $('lobby-hint').textContent = !host ? tr('等待房主開始遊戲') : alone ? tr('把房號傳給朋友，至少 2 人才能對戰') : duel ? tr('把房號傳給朋友') : tr('把房號傳給朋友。難度：{0}', tr(DIFFICULTY[difficulty].name));
    $<HTMLFieldSetElement>('rules').disabled = !host; for (const i of document.querySelectorAll<HTMLInputElement>('#rules input')) i.checked = i.value === rules; $('lobby-hour').textContent = tr('時間：{0}', tr((host ? hour : today) === 'dawn' ? '清晨' : '半夜')); $('rules-note').textContent = duel ? tr('沒有怪物，各自在遠處出生，活到最後的人獲勝。開場只有球棒，長槍每種只有一把，手槍各兩把，安全區會越縮越小。') : rules === 'defend' ? tr('一起守住無線電撐過十波。倒下沒被救起的人，下一波開始時回到據點。') : tr('一起對抗怪物，抵達逃生點撤離。'); };
  const tell = () => { link!.send({ t: 'lobby', names: [...roster], rules, hour }); lobby(); };
  for (const i of document.querySelectorAll<HTMLInputElement>('#rules input')) i.onchange = () => { unlock(); sfx.click(); rules = i.value as Rules; if (link?.host) tell(); };
  const rulesOf = (v: unknown): Rules => v === 'duel' || v === 'defend' ? v : 'escape';
  function leave(msg = '') { link?.close(); link = null; roster.clear(); home(); state(msg); }
  async function launch() { const host = link!; try { await load(); } catch { state(tr('模型載入失敗，請重新整理後再試一次')); return; } if (link !== host) return; const seed = Math.floor(Math.random() * 1e9), names = [...roster] as [string, string][], how: Rules = host.code ? rules : job; if (how === 'duel' && names.length < 2) { home(); lobby(); return; } host.send({ t: 'start', d: difficulty, seed, names, rules: how, hour }); play(difficulty, seed, names, how, hour); }
  $('solo').onclick = () => { unlock(); state(''); link = solo(); roster.clear(); roster.set('me', nick()); launch(); };
  const busy = (on: boolean) => { for (const id of ['make', 'join', 'solo']) $<HTMLButtonElement>(id).disabled = on; };
  async function room(code: string, host: boolean) {
    unlock(); busy(true); state(host ? tr('正在建立房間…') : tr('正在加入房間…')); let k: Link; try { k = await connect(code, host); } catch (e) { state((e as Error).message); busy(false); return; } busy(false); state(''); link = k; roster.clear();
    if (host) { roster.set(k.me, nick()); k.onmsg = (from, m) => { if (m.t !== 'hello') { if (mode === 'game') game.receive(from, m); return; } if (roster.size >= 8 && !roster.has(from)) { k.send({ t: 'full' }, from); return; } roster.set(from, typeof m.name === 'string' ? m.name.slice(0, 10) : tr('玩家')); tell(); if (mode === 'game' && !game.over) { game.sim.join(from, roster.get(from)!, true).safe = 20; k.send({ t: 'start', d: difficulty, seed: game.sim.seed, names: [...roster], rules: game.sim.rules, hour: today }, from); } }; k.onleave = id => { roster.delete(id); if (mode === 'game') game.sim.leave(id); tell(); }; tell(); }
    else { k.onmsg = async (_f, m) => { if (m.t === 'lobby') { roster.clear(); for (const [a, b] of m.names as [string, string][]) roster.set(a, b); rules = rulesOf(m.rules); today = hourOf(m.hour); lobby(); } else if (m.t === 'full') leave(tr('房間已滿（最多 8 人）')); else if (m.t === 'start') { await load(); if (link !== k) return; if (m.d as string in DIFFICULTY) play(m.d as Difficulty, m.seed as number, m.names as [string, string][], rulesOf(m.rules), hourOf(m.hour)); } else if (mode === 'game') game.receive('host', m); }; k.onleave = () => leave(tr('房主已離線')); k.send({ t: 'hello', name: nick() }); lobby(); load(); }
    home();
  }
  $('make').onclick = () => room(newCode(), true);
  $('join').onclick = () => { const c = $<HTMLInputElement>('code').value.trim().toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(c)) { state(tr('房號是 5 個英文字母或數字')); $('code').focus(); return; } room(c, false); };
  $('code').onkeydown = e => { if (e.key === 'Enter') $('join').click(); };
  $('lobby-start').onclick = () => { unlock(); launch(); }; $('lobby-leave').onclick = $('end-home').onclick = $('quit').onclick = () => leave();
  game.onOver = won => { free(); $('menu').hidden = true; game.menu(false); setTimeout(() => { if (mode !== 'game' || !game.over) return; const q = game.result, g = q.siege, D = game.sim.difficulty, held = g?.wave ?? 0, best = Math.max(held, +store.get(`best-${D}`) || 0); if (g) store.set(`best-${D}`, String(best)); $('pause').hidden = $('play').hidden = $('range').hidden = true; $('end').hidden = false; $('end').classList.toggle('won', won); $('end-title').textContent = q.duel ? won ? tr('你贏了') : tr('你輸了') : g ? won ? tr('守住了') : tr('據點失守') : won ? tr('成功撤離') : q.team.length > 1 ? tr('全員陣亡') : tr('你死了'); $('end-text').textContent = q.duel ? won ? tr('你活到了最後') : q.winner ? tr('{0}活到了最後', q.winner) : tr('沒有人活下來') : g ? won ? tr('{0}撐過了十波攻擊', tr(g.post)) : g.broke ? tr('無線電被摧毀了') : q.team.length > 1 ? tr('所有人都倒下了') : tr('你倒下了') : won ? tr(q.team.length > 1 ? '你們從{0}離開了廢城' : '你從{0}離開了廢城', tr(game.sim.exit.name)) : tr('首領守在逃生點旁，先收集重武器再靠近'); const rows: [string, string][] = [...(g ? [[tr('守到'), tr('第 {0} 波', held)], [tr('最佳紀錄（{0}）', tr(DIFFICULTY[D].name)), tr('第 {0} 波', best)]] as [string, string][] : []), [tr('存活時間'), q.time], [tr('你的擊殺'), String(q.kills)], [tr('命中率'), `${q.accuracy}%`], ...(q.team.length > 1 ? q.team.filter(p => !p.me).map(p => [tr('{0} 的擊殺', p.name), String(p.kills)] as [string, string]) : [])];
    $('end-stats').replaceChildren(...rows.flatMap(([a, b]) => { const d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = b; return [d, e]; })); $('again').hidden = !link?.host; $('end-lobby').hidden = !link?.host || !link.code; $('again').textContent = tr('再玩一次'); if (!link?.host) $('end-text').textContent += tr('。等待房主再開一局'); }, won ? 900 : 2200); };
  $('end-lobby').onclick = () => { home(); lobby(); };
  $('again').onclick = () => { unlock(); launch(); };

  // ── 選單 ──
  $<HTMLInputElement>('nick').value = store.get('nick'); $('nick').oninput = () => store.set('nick', $<HTMLInputElement>('nick').value.trim().slice(0, 10));
  for (const i of document.querySelectorAll<HTMLInputElement>('#jobs input')) { i.checked = i.value === job; i.onchange = () => { unlock(); sfx.click(); rules = job = rulesOf(i.value); store.set('job', job); }; }
  const showLevel = () => { $('level-note').textContent = tr(DIFFICULTY[difficulty].note); };
  onLang(() => { $('levels').replaceChildren(...Object.entries(DIFFICULTY).map(([id, d]) => { const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'); i.type = 'radio'; i.name = 'level'; i.value = id; i.checked = id === difficulty; s.textContent = tr(d.name); i.onchange = () => { unlock(); sfx.click(); difficulty = id as Difficulty; store.set('difficulty', id); showLevel(); }; l.append(i, s); return l; })); showLevel(); });
  /* 首頁背景跟著換，先看得到效果；進場後不能再改 */ for (const i of document.querySelectorAll<HTMLInputElement>('#hours input')) { i.checked = i.value === hour; i.onchange = () => { unlock(); sfx.click(); hour = hourOf(i.value); store.set('hour', hour); game.view.setHour(hour); }; } void shown.then(() => { if (mode !== 'game') game.view.setHour(hour); });
  for (const i of document.querySelectorAll<HTMLInputElement>('#quality input')) { i.checked = i.value === level; i.onchange = () => { unlock(); sfx.click(); store.set('quality', LEVELS.find(k => k === i.value) ?? 'high'); skipIntro(); /* 去掉網址上的暫時指定，否則會蓋過剛選的 */ const u = new URL(location.href); for (const k of LEVELS) u.searchParams.delete(k); if (u.href === location.href) location.reload(); else location.replace(u); }; }
  // ── 語言 ──
  const title = document.querySelector<HTMLImageElement>('#home h1 img')!; onLang(() => { title.src = lang() === 'en' ? titleEn : titleZh; $('lang').textContent = lang() === 'en' ? 'Language: English (中文)' : '語言：中文（English）'; state(''); });
  $('lang').onclick = () => { unlock(); sfx.click(); setLang(lang() === 'en' ? 'zh' : 'en'); };
  $('setup').onsubmit = e => e.preventDefault();

  // ── 配樂 ──
  const songs = document.querySelectorAll<HTMLButtonElement>('.music'), showSong = () => { for (const b of songs) b.textContent = music.label; }; for (const b of songs) b.onclick = () => { unlock(); sfx.click(); music.next(); showSong(); }; onLang(showSong);
  const score = () => music.play(mode === 'home' || mode === 'game' && !$('end').hidden ? 'menu' : mode === 'game' ? game.song : gallery?.range.active ? null : 'menu');
  /** 瀏覽器規定點過頁面才能出聲，所以先請玩家點一下再進首頁；已放行或音樂關閉時略過 */
  const gate = $('gate'), open = () => { if (gate.hidden) return; gate.hidden = true; unlock(); score(); };
  if (!music.on || navigator.userActivation?.hasBeenActive) gate.hidden = true; else { gate.hidden = false; const probe = new AudioContext(), test = () => { if (probe.state === 'running') open(); if (gate.hidden && probe.state !== 'closed') void probe.close(); }; probe.onstatechange = test; test(); gate.focus(); gate.onclick = () => { open(); test(); }; }
  shown.then(() => { unlock(); score(); }); const wake = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'], poke = () => { unlock(); if (awake()) for (const e of wake) removeEventListener(e, poke, true); }; for (const e of wake) addEventListener(e, poke, true);

  // ── 主迴圈 ──
  let last = performance.now(), pan = 0, lit = false; void shown.then(() => { lit = true; }); const bg = game.backdrop, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  r.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, .05); last = now; score();
    if (mode === 'game') { r.toneMappingExposure = .5; game.update(dt); if (!game.warming) game.render(r); r.toneMappingExposure = 1;
      if (dt > .024) { slow++; drag += dt; fast = 0; } else if (dt < .0175) fast++; /* 掉得越多，一次降得越多 */ if (slow > 30 && ratio > least) { ratio = Math.max(least, ratio * (drag / slow > .038 ? .74 : .86)); slow = drag = 0; size(); } if (fast > 900 && ratio < top) { ratio = Math.min(top, ratio * 1.1); fast = slow = drag = 0; size(); } return; }
    if (mode === 'gallery') { gallery!.frame(dt); return; }
    if (!lit || game.warming || !$('loading').hidden) return; // 載入時停畫背景，把時間留給載入
    if (!still) pan += dt; const q = homeView(pan); bg.cam.fov = 58; bg.cam.position.set(q.x, q.y, q.z); bg.cam.rotation.set(q.pitch, Math.PI + q.yaw, 0); bg.cam.updateProjectionMatrix(); bg.cam.updateMatrixWorld(); bg.view.update(dt, bg.cam.position); r.toneMappingExposure = bg.view.hour === 'dawn' ? .95 : 1.35; bg.render(r); r.toneMappingExposure = 1;
  });
  home();
  if (import.meta.env.DEV) Object.assign(window, { dbg: { game, armory, THREE, r, play, load, get gallery() { return gallery; }, get mode() { return mode; } } });
}
void boot().catch(e => { console.error(e); $('loading').classList.remove('busy'); $('loading').textContent = tr('無法建立 3D 畫面，請確認瀏覽器已啟用 WebGL 2 後重新整理'); });
