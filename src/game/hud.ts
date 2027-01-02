import { tr } from '../lang';
import { DIFFICULTY, MONSTERS, type Difficulty, type MonsterId } from '../data/monsters';
import { ARMOR, MAX_HP, type Player, type Sim, type Tier } from '../core/sim';
import { outside } from '../core/zone';
import { COMPASS, RADIO, WAVES } from '../core/defend';
import { sfx } from '../audio';
const $ = (id: string) => document.getElementById(id)!, el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const put = (id: string, v: string) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
export interface HudState { me: Player; sim: Sim; yaw: number; boss: number; foe: MonsterId; inExit: boolean; prompt: string }
/** 遊戲中的資訊顯示 */
export const VEST_NAME: Record<Tier, string> = { 1: '初級護甲', 2: '高級護甲' };
export class Hud {
  private wounds: { e: HTMLElement; x: number; z: number; t: number }[] = []; private noteT = 0; private bannerT = 0; private beatT = 0; private red = 0; private bile = 0; private vest = 0; private drops: { e: HTMLCanvasElement; t: number; life: number; run: number; y: number }[] = [];
  begin(_s: Sim, d: Difficulty, code: string) { $('play').hidden = false; $('locker').hidden = $('shelf').hidden = true; $('log').hidden = true; $('feed').replaceChildren(); $('wounds').replaceChildren(); this.wounds = []; this.red = 0; this.bile = 0; this.vest = 0; this.drops = []; $('spatter').replaceChildren(); this.noteT = 0; put('note-line', ''); const duel = _s.rules === 'duel', siege = _s.siege; $('siege').hidden = !siege; $('foes').replaceChildren(); this.radio = RADIO.hp; $('play').classList.toggle('siege', !!siege); $('compass').classList.toggle('duel', duel || !!siege); put('room-tag', tr(duel ? tr('互相對戰') : DIFFICULTY[d].name) + (code ? '　' + tr('房號 {0}', code) : '')); if (duel) this.banner(tr('活到最後'), tr('身上只有球棒，槍都在屋內，警局、教堂、學校等重點建築一定有')); else if (siege) this.banner(tr('守住{0}', tr(siege.post.name)), tr('保護無線電撐過 {0} 波，先到武器箱選一把槍', WAVES)); else this.banner(tr('前往綠煙撤離'), tr('煙柱下方就是逃生點，待滿 {0} 秒即可離開', DIFFICULTY[d].exit)); $('keys').hidden = true; }
  end() { $('play').hidden = true; $('locker').hidden = $('shelf').hidden = false; $('keys').hidden = false; }
  private radio = 0; private hitT = 0;
  /** 據點防守：波次、剩餘怪物、無線電耐久，以及方位帶上的來向 */
  private watch(dt: number, sim: Sim, me: Player, mark: (x: number, z: number) => number) {
    const g = sim.siege!, from = g.dirs.map(d => tr(COMPASS[d])).join(tr('、')), calm = g.rest > 0; put('siege-wave', calm ? tr('{0} 秒後第 {1} 波：{2}', Math.ceil(g.rest), g.wave + 1, from) : tr('第 {0}／{1} 波　剩餘 {2}', g.wave, WAVES, g.left)); put('siege-hp', tr('無線電 {0}', Math.ceil(g.hp))); const e = $('siege'), u = g.hp / RADIO.hp; e.style.setProperty('--v', String(u)); e.classList.toggle('low', u < .35); if (g.hp < this.radio - .5) this.hitT = .5; this.radio = g.hp; this.hitT -= dt; e.classList.toggle('hit', this.hitT > 0);
    const F = $('foes'), n = calm || g.left > 3 ? g.dirs.length : 0; while (F.children.length > n) F.lastChild!.remove(); while (F.children.length < n) F.append(el('i')); for (let i = 0; i < n; i++) { const a = g.dirs[i] * Math.PI / 4; (F.children[i] as HTMLElement).style.transform = `translateX(${mark(g.x + Math.sin(a) * 60 - me.x, g.z - Math.cos(a) * 60 - me.z)}px)`; }
  }
  slots(list: { key: number; name: string; on: boolean }[]) { $('slots').replaceChildren(...list.map(q => { const e = el('li', q.on ? 'on' : ''); e.append(el('kbd', '', String(q.key)), el('span', '', tr(q.name))); return e; })); }
  feed(text: string, mine: boolean) { const f = $('feed'), e = el('li', mine ? 'mine' : '', text); f.append(e); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => e.remove(), 6000); }
  note(t: string) { put('note-line', t); this.noteT = 2.4; }
  banner(a: string, b: string) { put('banner-a', a); put('banner-b', b); this.bannerT = 5; }
  hurt(x: number, z: number, dmg: number) { this.red = Math.min(1, this.red + dmg * .022); if (dmg < 1) return; const e = el('i'); $('wounds').append(e); this.wounds.push({ e, x, z, t: 0 }); }
  /** 酸液濺到眼前：n 滴，會往下流並變淡 */
  acid(n: number) {
    if (n > 3) this.bile = 1; for (let i = 0; i < n && this.drops.length < 16; i++) { const big = Math.random() ** 2.4, r = 7 + big * 40, e = document.createElement('canvas'), w = e.width = Math.ceil(r * 5), h = e.height = Math.ceil(r * 6), c = e.getContext('2d')!, cx = w / 2, cy = h * .40, k = Math.random() * 9;
      // 主滴、手指狀濺痕與往下拖的水痕合成一塊，再整塊上色
      const m = document.createElement('canvas'); m.width = w; m.height = h; const q = m.getContext('2d')!, dot = (x: number, y: number, l: number, s = 1) => { q.beginPath(); q.ellipse(x, y, l, l * s, 0, 0, 7); q.fill(); }; q.fillStyle = '#000'; q.beginPath(); for (let a = 0; a <= 48; a++) { const t = a / 48 * 6.2832, l = r * (1 + .16 * Math.sin(t * 2 + k) + .12 * Math.sin(t * 5 + k * 2) + .07 * Math.sin(t * 9 + k)); q.lineTo(cx + Math.cos(t) * l, cy + Math.sin(t) * l); } q.fill();
      for (let a = 0; a < 9; a++) { const t = k + a * .7 + Math.random() * .4, l = r * (1.1 + Math.random() * 1.1); dot(cx + Math.cos(t) * l, cy + Math.sin(t) * l, r * (.05 + Math.random() * .16)); } for (let a = 0; a < 3; a++) { const x = cx + (a - 1) * r * .55 + Math.sin(k + a) * r * .2, l = r * (.9 + Math.random() * 1.7); q.fillRect(x - r * .07, cy, r * .14, l); dot(x, cy + l, r * .13, 1.5); }
      c.filter = `blur(${(.8 + big * 1.6).toFixed(1)}px)`; c.drawImage(m, 0, 0); c.filter = 'none'; c.globalCompositeOperation = 'source-in'; const g = c.createRadialGradient(cx - r * .15, cy - r * .3, r * .1, cx, cy, r * 1.25); g.addColorStop(0, 'rgba(118,112,30,.20)'); g.addColorStop(.6, 'rgba(92,86,14,.36)'); g.addColorStop(.85, 'rgba(46,43,5,.66)'); g.addColorStop(1, 'rgba(70,65,10,.50)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'source-atop'; c.filter = `blur(${(1 + r * .05).toFixed(1)}px)`; c.fillStyle = 'rgba(240,238,205,.42)'; c.beginPath(); c.ellipse(cx - r * .38, cy - r * .5, r * .3, r * .09, -.6, 0, 7); c.fill();
      const a = Math.random() * 6.2832, d = n > 3 ? .24 + Math.random() * .28 : .42 + Math.random() * .1, y = 50 + Math.sin(a) * d * 100; e.style.left = `${50 + Math.cos(a) * d * 100}%`; e.style.top = `${y}%`; $('spatter').append(e); this.drops.push({ e, t: 0, life: 1.3 + Math.random() * 1.7, run: 8 + big * 60, y: 0 }); }
  }
  /** 圈外失血：畫面邊緣持續泛紅 */ burn() { this.red = Math.max(this.red, .55); }
  sting(dt: number, on: boolean) {
    this.bile = Math.max(on ? .75 : 0, this.bile - dt * .5); $('bile').style.opacity = String(this.bile);
    for (const d of this.drops) { d.t += dt; const u = d.t / d.life; d.y += d.run * dt * (.25 + u); d.e.style.transform = `translate(-50%,-50%) translateY(${d.y.toFixed(1)}px) scale(${(1 - u * .12).toFixed(3)},${(1 + u * .3).toFixed(3)})`; d.e.style.opacity = String(Math.min(1, d.t * 14) * Math.min(1, (1 - u) * 2)); if (u >= 1) d.e.remove(); } this.drops = this.drops.filter(d => d.t < d.life);
  }
  update(dt: number, s: HudState) {
    const { me, sim } = s, Z = sim.zone?.at(sim.time), goal = Z ? Z.next : sim.exit, dx = goal.x - me.x, dz = goal.z - me.z, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rel = (x: number, z: number) => Math.atan2(x * Math.cos(s.yaw) - z * Math.sin(s.yaw), x * fx + z * fz);
    const hp = Math.max(0, Math.ceil(me.hp)); put('hp', String(hp)); $('life').style.setProperty('--v', String(hp / MAX_HP)); $('life').classList.toggle('low', hp < 35);
    const vest = me.vest, ar = Math.ceil(me.armor); $('armor').hidden = !vest; if (vest) { put('armor-n', String(ar)); put('armor-name', tr(VEST_NAME[vest])); $('armor').dataset.tier = String(vest); $('armor').style.setProperty('--v', String(ar / ARMOR[2])); } if (this.vest && !vest && !me.gone) this.note(tr('護甲已經損壞')); this.vest = vest;
    if (hp < 35 && hp > 0 && (this.beatT -= dt) <= 0) { this.beatT = .85; sfx.beat(); } this.red = Math.max(hp < 35 ? .32 : 0, this.red - dt * .9); $('blood').style.opacity = String(this.red);
    // 方位帶：正前方 ±75°
    const half = 200, at = (a: number) => a / 1.31 * half, a = rel(dx, dz), d = Math.hypot(dx, dz), x = Math.max(-half + 14, Math.min(half - 14, at(a))); const m = $('exit-mark'); m.style.transform = `translateX(${x}px)`; m.dataset.side = Math.abs(a) > 1.22 ? (a < 0 ? 'l' : 'r') : ''; const far = Z ? outside(me, Z.next) : 0, zone = !Z || Z.left <= 0 ? '' : '　' + (Z.shrinking ? tr('縮圈中') : tr('{0} 後縮圈', `${Math.floor(Math.ceil(Z.left) / 60)}:${String(Math.ceil(Z.left) % 60).padStart(2, '0')}`)) + (far > 0 && !me.gone ? '　' + tr('距離 {0} m', Math.ceil(far)) : ''); m.hidden = !!Z && (far <= 0 || me.gone); const duel = sim.rules === 'duel', all = [...sim.players.values()]; put('exit-dist', duel ? tr('存活 {0}／{1}', all.filter(p => !p.gone).length, all.length) + zone : `${tr(sim.exit.name)}　${Math.round(d)} m`); if (sim.siege) this.watch(dt, sim, me, (x, z) => Math.max(-half + 14, Math.min(half - 14, at(rel(x, z)))));
    put('med-n', String(me.med)); $('med').classList.toggle('none', !me.med);
    [...$('dirs').children].forEach((e, i) => { let q = i * Math.PI / 4 + s.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); const h = e as HTMLElement; h.style.transform = `translateX(${at(q)}px) translateX(-50%)`; h.style.opacity = Math.abs(at(q)) < half - 16 ? '' : '0'; });
    $('hold').hidden = !!sim.siege || !(sim.hold > 0 || s.inExit) || sim.phase !== 'play'; if (!$('hold').hidden) { put('hold-text', sim.hold > 0 ? tr('撤離倒數 {0} 秒', Math.ceil(DIFFICULTY[sim.difficulty].exit - sim.hold)) : tr('等待其他隊友進入撤離區')); $('hold').style.setProperty('--v', String(sim.hold / DIFFICULTY[sim.difficulty].exit)); }
    $('boss').hidden = s.boss < 0; if (s.boss >= 0) put('boss-name', tr(MONSTERS[s.foe].name)); if (s.boss >= 0) $('boss').style.setProperty('--v', String(Math.max(0, s.boss)));
    put('prompt', s.prompt); this.noteT -= dt; $('note-line').style.opacity = this.noteT > 0 ? '1' : '0'; this.bannerT -= dt; $('banner').style.opacity = this.bannerT > 0 ? '1' : '0';
    for (const w of this.wounds) { w.t += dt; w.e.style.transform = `rotate(${rel(w.x - me.x, w.z - me.z)}rad)`; w.e.style.opacity = String(1 - w.t / 1.4); if (w.t > 1.4) w.e.remove(); } this.wounds = this.wounds.filter(w => w.t <= 1.4);
    const mates = [...sim.players.values()].filter(p => p !== me), L = $('mates'); while (L.children.length > mates.length) L.lastChild!.remove(); while (L.children.length < mates.length) L.append(el('li')); mates.forEach((p, i) => { const t = `${p.name}　${duel ? p.gone ? tr('已淘汰') : tr('存活') : p.gone ? tr('已倒下') : p.down ? tr('倒地 {0} 秒', Math.ceil(p.down)) : Math.ceil(p.hp)}`, e = L.children[i] as HTMLElement; if (e.textContent !== t) e.textContent = t; e.className = p.down || p.gone ? 'down' : ''; });
  }
}
