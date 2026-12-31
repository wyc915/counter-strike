/** 各場所的專用器物：尺寸與表面。畫面（world/fixtures.ts）與碰撞共用。純資料 */
import type { Style, Top } from './furniture';
import { DIM } from './dims';
type Kind = 'wood' | 'metal' | 'stone' | 'cloth';
const up = 9;
/** 程式建模的器物：半長、半寬、高、表面、能放東西的平面 */
export const MADE = {
  // 教堂
  altar: [1.15, .42, .98, 'wood', [[.985, 1.05, -.34, .34, up]]], pulpit: [.46, .44, 1.32, 'wood'], organ: [1.35, .56, 3.7, 'wood'], font: [.36, .36, 1.02, 'stone'], votive: [.55, .24, 1, 'metal'], pewflip: [1.7, .5, .62, 'wood'], cot: [.98, .38, .45, 'cloth'],
  // 農場
  stall: [1.55, .07, 1.5, 'wood'], stallgate: [.72, .06, 1.3, 'wood'], loft: [2.4, 1.35, .22, 'wood'], strut: [.08, .08, 2.75, 'wood'], bales: [.98, .5, 1.24, 'cloth'], sacks: [.62, .42, .62, 'cloth'], saddle: [.5, .3, 1.16, 'wood'], workbench: [1.0, .36, .92, 'wood', [[.925, .9, -.28, .3, up], [.24, .85, -.26, .28, .5]]], anvil: [.34, .22, .84, 'metal'],
  // 鋸木廠
  headrig: [3.3, .72, 1.55, 'wood'], bandsaw: [.72, .5, 2.7, 'metal'], logs: [1.7, .55, .95, 'wood'],
  // 獵屋與廣播站
  heater: [.3, .32, 1.1, 'metal'], bunk: [1.0, .42, 1.62, 'wood'], racks: [.31, .3, 1.96, 'metal'], mixer: [.95, .42, .8, 'metal'],
} satisfies Record<string, [number, number, number, Kind, Top[]?]>;
/** 模型器物：名稱與模型相同（assets/scene/venue.glb） */
export const MODEL = {
  statue: ['stone'], handtruck: ['metal'], compressor: ['metal'], bedframe: ['metal', [[.42, .8, -.34, .34, up]]], stepladder: ['wood'], tub: ['wood'], spinwheel: ['wood'], chest_a: ['wood', [[.347, .36, -.17, .17, up]]], chest_b: ['wood', [[.463, .52, -.22, .22, up]]], drawers: ['wood', [[1.0, .5, -.2, .2, .4], [1.44, .5, -.2, .2, .34]]], foldtable: ['wood', [[.44, .22, -.23, .23, up]]], roundtable: ['wood', [[.78, .36, -.36, .36, up]]], daybed: ['cloth'], ammocase: ['wood', [[.28, .28, -.18, .18, up]]], cubby: ['wood', [[1.556, .48, -.15, .15, .5]]],
} satisfies Record<string, [Kind, Top[]?]>;
export type Fixture = keyof typeof MADE | keyof typeof MODEL;
/** 只看得到、沒有碰撞的裝飾：寬、高、深。掛牆的中心貼牆、鋪地的高度為 0 */
export const SHOW: Record<string, [number, number, number]> = {
  smallcross: [.3, .5, .05], cross: [1.25, 2.3, .09], banner: [.62, 1.9, .03], hymns: [.5, .74, .04], corkboard: [1.3, .92, .05], runner: [1.4, .02, 11.6], straw: [2.6, .04, 2.2], chips: [1.6, .03, 1.3], toolwall: [1.9, .95, .1], antlers: [.72, .62, .3], hide: [.95, 1.15, .03], bearskin: [1.5, .06, 1.9], rods: [.9, 1.9, .12], net: [1.7, 1.1, .1], wallmap: [1.2, .88, .02], hoist: [.5, 1.7, .5], tack: [.95, .9, .2], mattress: [1.84, .16, .8], ladderwall: [.55, 2.9, .5],
};
const box = (k: keyof typeof MADE): readonly [number, number, number, Kind, Top[]?] => MADE[k];
/** 給 STYLES 用的款式 */
export const fixtureStyles = (): Record<string, Style[]> => Object.fromEntries([
  ...(Object.keys(MADE) as (keyof typeof MADE)[]).map(k => { const [a, b, h, , tops = []] = box(k); return [k, [{ parts: [], size: [a, b, h], tops }]]; }),
  ...Object.entries(MODEL).map(([k, m]) => { const d = DIM[k]; return [k, [{ parts: [[k]], size: [d[0] / 2, d[2] / 2, d[1]], tops: (m as [Kind, Top[]?])[1] ?? [] }]]; })]);
/** 半長、半寬、高 */
export const fixtureSizes = () => Object.fromEntries(Object.entries(fixtureStyles()).map(([k, [s]]) => [k, s.size])) as Record<Fixture, [number, number, number]>;
/** 器物的主要表面，彈孔與音效用 */
export const surfaceOf = (k: string): Kind | undefined => (MADE as Record<string, readonly unknown[]>)[k]?.[3] as Kind ?? (MODEL as Record<string, readonly unknown[]>)[k]?.[0];
