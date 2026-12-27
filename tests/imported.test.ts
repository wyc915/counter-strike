import { describe, expect, it } from 'vitest';
// @ts-expect-error 專案未安裝 Node 型別，只有這裡需要讀檔
import { readFileSync } from 'node:fs';
import { MONSTERS } from '../src/data/monsters';
import { BONES } from '../src/actors/body';
import { LOOKS } from '../src/actors/monsters';
import { unpack } from '../src/actors/unpack';
import type { ModelInfo } from '../src/actors/imported';
const JSONS = import.meta.glob('../src/assets/ext/*.json', { eager: true, import: 'default' }) as Record<string, ModelInfo>;
/** 由外部轉入的怪物模型 */
describe('外部模型', () => {
  it.each(Object.keys(LOOKS).filter(k => LOOKS[k].model))('%s 骨架、權重與作者標示正確', async name => {
    const I = JSONS[`../src/assets/ext/${name}.json`], b = await unpack(I, new Uint8Array(readFileSync(`src/assets/ext/${name}.bin`)).buffer);
    expect(I.rest).toHaveLength(BONES.length); const S = MONSTERS[name.replace('2', '') as 'spitter']; expect(S.credit).toBeTruthy(); if (name !== 'crawler' && name !== 'walker2') expect(I.height).toBeCloseTo(S.height, 2);
    for (const p of Object.values(I.parts)) { const n = p.pos[1] / 3, w = new Uint8Array(b, ...p.weight as [number, number]), s = new Uint8Array(b, ...p.bone as [number, number]), x = new Uint16Array(b, ...p.index as [number, number]); for (let i = 0; i < n; i++) expect(w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3]).toBe(255); expect(Math.max(...s)).toBeLessThan(BONES.length); expect(x.reduce((a, c) => Math.max(a, c), 0)).toBeLessThan(n); }
  });
});
