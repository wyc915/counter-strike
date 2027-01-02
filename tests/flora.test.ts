import { expect, it } from 'vitest';
// @ts-expect-error 專案未安裝 Node 型別
import { readFileSync } from 'node:fs';
import { FLORA, grows, HERBS, type Site } from '../src/world/forest';
const names = (f: string) => { const b = readFileSync(`src/assets/scene/${f}.glb`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); return new Set<string>(j.nodes.map((n: { name: string }) => n.name)); };
const site = (s: Partial<Site>): Site => ({ w: 0, hill: false, town: false, field: false, road: 20, lot: 20, river: 99, ...s });
const PLACES: Record<string, Site> = { woods: site({ w: 1 }), bank: site({ w: .6, river: 13 }), meadow: site({}), hill: site({ hill: true }), verge: site({ road: .5 }), yard: site({ lot: 1 }), town: site({ town: true }), field: site({ field: true }) };
/** 某種環境下各種植物的平均機率 */
const mix = (s: Site) => { const m: Record<string, number> = {}; for (let i = 0; i < 900; i++) for (const [k, p] of grows(i * 3.7 % 380 - 190, i * 5.3 % 380 - 190, s)) m[k] = (m[k] ?? 0) + p / 900; return m; };
it('每種地被的每個造型都打包在素材裡，會搖的另有遠處用的簡化版', () => { const F = names('flora'), W = names('wild'); for (const n of HERBS) for (let i = 0; i < FLORA[n].v; i++) if (n === 'rock_a') expect(W.has(n)).toBe(true); else { expect(F.has(n + i), n + i).toBe(true); if (FLORA[n].sway !== undefined) expect(F.has(`${n}${i}_far`), n + i).toBe(true); } });
it('機率合計不超過 1，種類都有定義', () => { for (const s of Object.values(PLACES)) for (let i = 0; i < 900; i++) { const L = grows(i * 3.7 % 380 - 190, i * 5.3 % 380 - 190, s); expect(L.reduce((a, b) => a + b[1], 0)).toBeLessThanOrEqual(1.0001); for (const [k, p] of L) { expect(p).toBeGreaterThanOrEqual(0); expect(FLORA[k], k).toBeDefined(); } } });
it('不同環境長不同的植物', () => { const m = Object.fromEntries(Object.entries(PLACES).map(([k, s]) => [k, mix(s)])); expect(m.woods.fern).toBeGreaterThan(.15); expect(m.meadow.fern ?? 0).toBe(0); expect(m.bank.sedge).toBeGreaterThan(m.woods.sedge * 1.3); expect(m.yard.nettle).toBeGreaterThan(.05); expect(m.verge.dandelion).toBeGreaterThan(m.meadow.dandelion * 2); expect(m.hill.rock_a).toBeGreaterThan(.1); expect(Object.keys(m.field)).toEqual(['tuft']); });
