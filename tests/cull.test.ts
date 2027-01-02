/** 遮擋與遠處簡化：只能略過真的看不到的東西 */
import { describe, expect, it } from 'vitest';
import { makeCity } from '../src/core/city';
import { CELL, coarseFirst, Horizon, type Wall } from '../src/world/cull';
import { screens } from '../src/world/cityview';
const city = makeCity(), wall = { x: 20, z: 0, hx: .2, hz: 15, yaw: 0, y0: 0, y1: 6 }, at = (x: number, z: number) => [Math.floor(x / CELL), Math.floor(z / CELL)] as const;
/** 線段有沒有碰到牆 */
const crosses = (w: Wall, x0: number, z0: number, x1: number, z1: number) => { const c = Math.cos(w.yaw), s = Math.sin(w.yaw), L = (x: number, z: number) => [(x - w.x) * c - (z - w.z) * s, (x - w.x) * s + (z - w.z) * c], a = L(x0, z0), b = L(x1, z1); let t0 = 0, t1 = 1; for (const [k, h] of [w.hx, w.hz].entries()) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (Math.abs(a[k]) > h) return false; continue; } const p = (-h - a[k]) / d, q = (h - a[k]) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } return t0 <= t1; };
describe('遮擋', () => {
  it('牆後面又比牆矮的看不到，前面、旁邊或更高的都看得到', () => {
    const h = new Horizon([wall]); h.move(0, 1.7, 0);
    expect(h.see(...at(42, 2), 5)).toBe(Infinity); expect(h.see(...at(42, 2), 30)).toBeLessThan(50); expect(h.see(...at(10, 2), 3)).toBeLessThan(15); expect(h.see(...at(42, 60), 3)).toBeLessThan(90); expect(h.see(...at(-42, 2), 3)).toBeLessThan(50);
  });
  it('移動很少不重算，換位置後結果跟著變', () => { const h = new Horizon([wall]); expect(h.move(0, 1.7, 0)).toBe(true); expect(h.move(.2, 1.7, 0)).toBe(false); expect(h.spot(42, 0, 1, 3)).toBe(false); expect(h.move(30, 1.7, 0)).toBe(true); expect(h.spot(42, 0, 1, 3)).toBe(true); });
  it('站在樓房裡或屋頂上方時，那棟樓不擋視線', () => { const b = { x: 0, z: 0, hx: 6, hz: 6, yaw: .3, y0: 0, y1: 7 }, h = new Horizon([b]); h.move(1, 1.7, 1); expect(h.spot(30, 0, 1, 2)).toBe(true); h.move(-20, 9, 0); expect(h.spot(30, 0, 1, 2)).toBe(true); h.move(-20, 1.7, 0); expect(h.spot(30, 0, 1, 2)).toBe(false); });
  it('小鎮的牆：視線直接穿過空地的兩點不會被判成擋住', () => {
    const W = screens(city), h = new Horizon(W); let hidden = 0, wrong = 0;
    for (let n = 0; n < 30; n++) { const x = -90 + (n * 37) % 190, z = -100 + (n * 53) % 200; if (W.some(w => crosses(w, x, z, x, z))) continue; h.move(x, 1.7, z); for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, X = x + Math.cos(a) * 45, Z = z + Math.sin(a) * 45; if (h.spot(X, Z, .5, 1.7)) continue; hidden++; if (!W.some(w => w.y1 > 1.7 && crosses(w, x, z, X, Z))) wrong++; } }
    expect(hidden).toBeGreaterThan(40); expect(wrong).toBe(0);
  });
});
describe('遠處簡化', () => {
  it('細零件排在後面，三角形一個不少；指定保留的排在前面', () => {
    const q = (y: number, w: number) => [0, y, 0, 1, y, 0, 1, y + w, 0], p = [...q(0, .02), ...q(1, 1), ...q(3, .1), ...q(5, .02)], r = coarseFirst(p, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [[9, 12]]);
    expect(r.i).toEqual([3, 4, 5, 9, 10, 11, 6, 7, 8, 0, 1, 2]); expect(r.lod).toEqual([6, 9, 12]);
  });
});
