import './style.css';
import titleEn from './assets/ui/title_en.webp';
import titleZh from './assets/ui/title.webp';
import { KIN, MONSTERS, type MonsterId, ready } from './data/monsters';
import * as GUNS from './data/weapons';
import { bindPage, lang, onLang, setLang, tr } from './lang';
import { skipped } from './store';

/** 介紹頁：只有文字與圖片，按下「進入遊戲」才下載並啟動遊戲（main.ts）。這裡不可以引用 three 或遊戲模組，否則手機一開頁就會載入 */
const $ = (id: string) => document.getElementById(id)!, el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const shots = import.meta.glob('./assets/intro/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>, shot = (n: string) => shots[`./assets/intro/${n}.webp`];
const photo = (n: string, alt: string) => { const i = new Image(); i.loading = 'lazy'; i.decoding = 'async'; i.src = shot(n); i.alt = alt; return i; };
const facts = (rows: [string, string][]) => { const d = el('dl'); d.append(...rows.flatMap(([a, b]) => [el('dt', a), el('dd', b)])); return d; };

/** 每張怪物卡目前選的外觀；換語言重畫時保留 */
const picked = new Map<MonsterId, number>();
function kins() {
  const groups = [...KIN, ...Object.values(MONSTERS).filter(m => ready(m.id) && !KIN.some(k => k.of.some(q => q[0] === m.id))).map(m => ({ id: m.id, label: m.name, of: [[m.id, m.id, '']] as [MonsterId, string, string][] }))], rank = ['一般', '菁英', 'Boss'];
  groups.sort((a, b) => rank.indexOf(MONSTERS[a.id].tier) - rank.indexOf(MONSTERS[b.id].tier));
  $('brief-kins').replaceChildren(...groups.map(k => {
    const card = el('article', '', 'sheet'), fig = el('figure'), body = el('div'), seg = el('div', '', 'seg');
    const show = (i: number) => { picked.set(k.id, i); const [id, look, name] = k.of[i], m = MONSTERS[id]; fig.replaceChildren(photo(`kin_${look}`, name ? `${tr(k.label)} ${tr(name)}` : tr(k.label)));
      body.replaceChildren(el('h3', tr(k.label)), el('p', tr(m.intro)), facts([[tr('等級'), tr(m.tier)], [tr('生命值'), String(m.hp)], [tr('弱點'), tr(m.weak)], ...(m.credit?.includes('CC BY') && !/^spitter\d$/.test(look) ? [[tr('模型作者'), tr(m.credit)]] as [string, string][] : [])])); };
    show(picked.get(k.id) ?? 0);
    if (k.of.length > 1) { seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', tr('{0}的種類', tr(k.label))); seg.append(...k.of.map(([, look, name], i) => { const l = el('label'), q = el('input'); q.type = 'radio'; q.name = `brief-${k.id}`; q.value = look; q.checked = i === picked.get(k.id); q.onchange = () => show(i); l.append(q, el('span', tr(name))); return l; })); }
    card.append(fig, body); if (k.of.length > 1) card.append(seg); return card;
  }));
}
function guns() {
  const all = Object.values(GUNS).filter((g): g is GUNS.WeaponSpec => typeof g === 'object' && 'caliber' in g);
  $('brief-guns').replaceChildren(...GUNS.GUN_KINDS.flatMap(kind => { const of = all.filter(g => g.kind === kind); if (!of.length) return []; const box = el('div', '', 'kind'), row = el('div');
    row.append(...of.map(g => { const a = el('article'), fig = el('figure'); fig.append(photo(`gun_${g.id}`, tr(g.name))); a.append(fig, el('h4', tr(g.name)), el('p', tr(g.intro)), facts([[tr('口徑'), tr(g.caliber)], [tr('彈匣容量'), tr('{0} 發', g.magSize)]])); return a; })); box.append(el('h3', tr(kind)), row); return [box]; }));
}

const brief = $('brief'), title = brief.querySelector<HTMLImageElement>('h1 img')!, doors = brief.querySelectorAll<HTMLButtonElement>('.go'), fail = brief.querySelector<HTMLElement>('.fail')!;
async function enter() {
  for (const b of doors) b.disabled = true; fail.hidden = true; $('loading').textContent = tr('正在載入遊戲…'); $('loading').hidden = false; brief.hidden = true;
  try { await import('./main'); } catch (e) { console.error(e); $('loading').hidden = true; brief.hidden = false; brief.scrollTop = 0; fail.textContent = tr('遊戲載入失敗，請確認網路後重新整理再試一次'); fail.hidden = false; for (const b of doors) b.disabled = false; }
}
bindPage(document.documentElement);
if (skipped()) void enter(); else {
  onLang(() => { if (brief.hidden) return; title.src = lang() === 'en' ? titleEn : titleZh; $('brief-lang').textContent = lang() === 'en' ? '中文' : 'English'; kins(); guns(); });
  $('brief-lang').onclick = () => setLang(lang() === 'en' ? 'zh' : 'en'); for (const b of doors) b.onclick = () => void enter();
}
