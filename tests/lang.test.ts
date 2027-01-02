import { describe, expect, it } from 'vitest';
import { EN } from '../src/lang/en';

const ZH = /[\u3001-\u9fff\uff00-\uffef]/, SRC = import.meta.glob('../src/**/*.ts', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>, PAGE = import.meta.glob('../index.html', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
/** 只給開發者看、或本身就是雙語的文字 */
const SKIP = new Set(['？', '燈光數量超過上限', '缺少場景模型', '中文', '語言：中文（English）', 'Language: English (中文)']);
function used() {
  const out = new Set<string>(), raw: string[] = [];
  for (const f in SRC) { if (f.includes('/lang/')) continue;
    const s = SRC[f].replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/[^\n]*/g, '$1');
    for (const m of s.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)) { const t = m[1] ?? m[2]; if (ZH.test(t) && !t.includes('`')) out.add(t); }
    for (const m of s.replace(/'[^'\n]*'/g, '').matchAll(/`[^`]*`/g)) if (ZH.test(m[0])) raw.push(`${f} ${m[0].slice(0, 80)}`);
  }
  const html = PAGE['../index.html'].replace(/<meta[^>]*>/g, '');
  for (const m of html.matchAll(/>([^<]+)<|(?:aria-label|placeholder|alt)="([^"]+)"/g)) { const t = (m[1] ?? m[2]).trim(); if (ZH.test(t)) out.add(t); }
  return { keys: [...out].filter(t => !SKIP.has(t)), raw };
}
describe('英文介面', () => {
  const { keys, raw } = used();
  it('每一句中文都有英文', () => { expect(keys.length).toBeGreaterThan(300); expect(keys.filter(k => !EN[k])).toEqual([]); });
  it('對照表沒有多餘項目，英文裡沒有夾中文', () => { const k = new Set(keys); expect(Object.keys(EN).filter(e => !k.has(e))).toEqual([]); expect(Object.values(EN).filter(e => /[\u3000-\u9fff\uff00-\uffef]/.test(e.replaceAll('　', '')))).toEqual([]); });
  it('代入的位置一致', () => { const n = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join(); expect(Object.entries(EN).filter(([a, b]) => n(a) !== n(b))).toEqual([]); });
  it('顯示用的中文不寫在樣板字串裡（無法翻譯）', () => { expect(raw.filter(r => !/bake_maps|讀取失敗/.test(r))).toEqual([]); });
});
