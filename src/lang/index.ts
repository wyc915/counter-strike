import { store } from '../store';
import { EN } from './en';

/** 介面語言：原文為中文，英文查 en.ts 對照表（漏翻由 tests/lang.test.ts 擋下） */
export type Lang = 'zh' | 'en';
let now: Lang = store.get('lang') === 'en' ? 'en' : 'zh';
const subs: (() => void)[] = [];
/** 取目前語言的文字；{0}、{1} 依序代入後面的值 */
export function tr(s: string, ...v: (string | number)[]) { const q = now === 'en' ? EN[s] ?? s : s; return v.length ? q.replace(/\{(\d)\}/g, (_, i) => String(v[+i])) : q; }
export const lang = () => now;
/** 立刻執行一次，之後每次換語言再執行 */
export function onLang(f: () => void) { subs.push(f); f(); }
export function setLang(l: Lang) { now = l; store.set('lang', l); for (const f of subs) f(); }
/** 記住頁面上寫死的中文（文字、提示、朗讀標籤），換語言時整批替換 */
export function bindPage(root: Element) {
  const zh = /[\u4e00-\u9fff]/, put: (() => void)[] = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { const node = n, raw = n.nodeValue!, k = raw.trim(); if (zh.test(k) && node.parentElement!.tagName !== 'SCRIPT') put.push(() => { node.nodeValue = raw.replace(k, () => tr(k)); }); }
  for (const e of root.querySelectorAll('[aria-label],[placeholder],[alt]')) for (const a of ['aria-label', 'placeholder', 'alt']) { const k = e.getAttribute(a); if (k && zh.test(k)) put.push(() => e.setAttribute(a, tr(k))); }
  onLang(() => { for (const f of put) f(); document.documentElement.lang = now === 'en' ? 'en' : 'zh-Hant'; document.title = tr('廢城撤離'); });
}
