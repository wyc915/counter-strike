import { DIFFICULTY, type Difficulty } from '../data/monsters';
import { EXIT_TIME, MAX_HP, type Player, type Sim } from '../core/sim';
import { ARSENAL } from '../weapons';
import { sfx } from '../audio';
const $ = (id: string) => document.getElementById(id)!, el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const put = (id: string, v: string) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
export interface HudState { me: Player; sim: Sim; yaw: number; boss: number; inExit: boolean; prompt: string }
/** 遊戲中的資訊顯示 */
export class Hud {
  private wounds: { e: HTMLElement; x: number; z: number; t: number }[] = []; private noteT = 0; private bannerT = 0; private beatT = 0; private red = 0;
  begin(_s: Sim, d: Difficulty, code: string) { $('play').hidden = false; $('back').hidden = true; $('log').hidden = true; $('feed').replaceChildren(); $('wounds').replaceChildren(); this.wounds = []; this.red = 0; this.noteT = 0; put('note-line', ''); put('room-tag', `${DIFFICULTY[d].name}${code ? `　房號 ${code}` : ''}`); this.banner('前往綠煙撤離', '煙柱下方就是逃生點，待滿 12 秒即可離開'); $('keys').hidden = true; }
  end() { $('play').hidden = true; $('back').hidden = false; $('keys').hidden = false; }
  slots(ids: string[], cur: number) { $('slots').replaceChildren(...ids.map((id, i) => { const e = el('li', i === cur ? 'on' : ''); e.append(el('kbd', '', String(i + 1)), el('span', '', ARSENAL.find(a => a.spec.id === id)!.spec.name)); return e; })); }
  hit(crit: boolean, plate: boolean) { const h = $('hit'); h.className = crit ? 'crit' : plate ? 'plate' : ''; h.style.transition = 'none'; h.style.opacity = '1'; requestAnimationFrame(() => { h.style.transition = 'opacity .3s'; h.style.opacity = '0'; }); }
  kill() { $('hit').className = 'dead'; }
  feed(text: string, mine: boolean) { const f = $('feed'), e = el('li', mine ? 'mine' : '', text); f.append(e); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => e.remove(), 6000); }
  note(t: string) { put('note-line', t); this.noteT = 2.4; }
  banner(a: string, b: string) { put('banner-a', a); put('banner-b', b); this.bannerT = 5; }
  hurt(x: number, z: number, dmg: number) { this.red = Math.min(1, this.red + dmg * .022); if (dmg < 1) return; const e = el('i'); $('wounds').append(e); this.wounds.push({ e, x, z, t: 0 }); }
  update(dt: number, s: HudState) {
    const { me, sim } = s, dx = sim.exit.x - me.x, dz = sim.exit.z - me.z, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rel = (x: number, z: number) => Math.atan2(x * Math.cos(s.yaw) - z * Math.sin(s.yaw), x * fx + z * fz);
    const hp = Math.max(0, Math.ceil(me.hp)); put('hp', String(hp)); $('life').style.setProperty('--v', String(hp / MAX_HP)); $('life').classList.toggle('low', hp < 35);
    if (hp < 35 && hp > 0 && (this.beatT -= dt) <= 0) { this.beatT = .85; sfx.beat(); } this.red = Math.max(hp < 35 ? .32 : 0, this.red - dt * .9); $('blood').style.opacity = String(this.red);
    // 方位帶：正前方 ±75°
    const half = 200, at = (a: number) => a / 1.31 * half, a = rel(dx, dz), d = Math.hypot(dx, dz), x = Math.max(-half + 14, Math.min(half - 14, at(a))); const m = $('exit-mark'); m.style.transform = `translateX(${x}px)`; m.dataset.side = Math.abs(a) > 1.22 ? (a < 0 ? 'l' : 'r') : ''; put('exit-dist', `${sim.exit.name}　${Math.round(d)} m`);
    [...$('dirs').children].forEach((e, i) => { let q = i * Math.PI / 4 + s.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); const h = e as HTMLElement; h.style.transform = `translateX(${at(q)}px) translateX(-50%)`; h.style.opacity = Math.abs(at(q)) < half - 16 ? '' : '0'; });
    $('hold').hidden = !(sim.hold > 0 || s.inExit) || sim.phase !== 'play'; if (!$('hold').hidden) { put('hold-text', sim.hold > 0 ? `撤離倒數 ${Math.ceil(EXIT_TIME - sim.hold)} 秒` : '等待其他隊友進入撤離區'); $('hold').style.setProperty('--v', String(sim.hold / EXIT_TIME)); }
    $('boss').hidden = s.boss < 0; if (s.boss >= 0) $('boss').style.setProperty('--v', String(Math.max(0, s.boss)));
    put('prompt', s.prompt); this.noteT -= dt; $('note-line').style.opacity = this.noteT > 0 ? '1' : '0'; this.bannerT -= dt; $('banner').style.opacity = this.bannerT > 0 ? '1' : '0';
    for (const w of this.wounds) { w.t += dt; w.e.style.transform = `rotate(${rel(w.x - me.x, w.z - me.z)}rad)`; w.e.style.opacity = String(1 - w.t / 1.4); if (w.t > 1.4) w.e.remove(); } this.wounds = this.wounds.filter(w => w.t <= 1.4);
    const mates = [...sim.players.values()].filter(p => p !== me), L = $('mates'); while (L.children.length > mates.length) L.lastChild!.remove(); while (L.children.length < mates.length) L.append(el('li')); mates.forEach((p, i) => { const t = `${p.name}　${p.gone ? '已倒下' : p.down ? `倒地 ${Math.ceil(p.down)} 秒` : Math.ceil(p.hp)}`, e = L.children[i] as HTMLElement; if (e.textContent !== t) e.textContent = t; e.className = p.down || p.gone ? 'down' : ''; });
  }
}
