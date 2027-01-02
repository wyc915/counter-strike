import { expect, it } from 'vitest';
import { KIN, MONSTERS } from '../src/data/monsters';
import * as GUNS from '../src/data/weapons';
const SRC = import.meta.glob('../src/**/*.ts', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>, shots = new Set(Object.keys(import.meta.glob('../src/assets/intro/*.webp')).map(f => f.replace(/.*\/(.*)\.webp/, '$1')));
it('介紹頁不會連帶載入遊戲：一路引用到的檔案都沒有 three 與遊戲模組', () => {
  const seen = new Set<string>(), go = (f: string) => { if (seen.has(f)) return; seen.add(f); for (const m of SRC[f].matchAll(/^import (?!type )[^;]*?from '([^']+)'/gm)) { if (/\.webp$/.test(m[1])) continue; expect(m[1].startsWith('.'), `${f} 引用 ${m[1]}`).toBe(true); const p = new URL(m[1], `http://x/${f.slice(3)}`).pathname, t = [`..${p}.ts`, `..${p}/index.ts`].find(k => SRC[k]); expect(t, m[1]).toBeTruthy(); go(t!); } };
  go('../src/intro.ts'); expect([...seen].sort()).toEqual(['../src/data/monsters.ts', '../src/data/weapons.ts', '../src/intro.ts', '../src/lang/en.ts', '../src/lang/index.ts', '../src/store.ts']);
});
it('每把槍、每種怪物與外觀在介紹頁都有圖片，新增時執行 tools/intro_shots.mjs', () => {
  const looks = [...KIN.flatMap(k => k.of.map(q => q[1])), ...Object.keys(MONSTERS).filter(m => !KIN.some(k => k.of.some(q => q[0] === m)))], guns = Object.values(GUNS).filter((g): g is GUNS.WeaponSpec => typeof g === 'object' && 'caliber' in g).map(g => g.id);
  expect(guns.length).toBe(19); expect([...looks.map(l => `kin_${l}`), ...guns.map(g => `gun_${g}`)].filter(n => !shots.has(n))).toEqual([]);
});
