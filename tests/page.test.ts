import { expect, it } from 'vitest';
const PAGE = Object.values(import.meta.glob('../index.html', { eager: true, query: '?raw', import: 'default' }))[0] as string;
it('頁面上的 id 不重複，否則樣式與按鈕動作會套錯對象', () => { const ids = [...PAGE.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]); expect(ids.length).toBeGreaterThan(20); expect(ids.filter((v, i) => ids.indexOf(v) !== i)).toEqual([]); });
