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
  // 警局與加油站
  bars: [.9, .06, 2.4, 'metal'], cellgate: [.62, .05, 2.3, 'metal'], jailbunk: [.98, .37, .5, 'metal'], gunrack: [.95, .24, 1.95, 'wood'], magrack: [.5, .28, 1.5, 'metal'], snacks: [.62, .42, 1.42, 'metal'], coffeebar: [.95, .34, 1.3, 'wood'],
  // 倉庫
  pallet: [.6, .5, 1.25, 'cloth'], pallets: [.6, .5, .75, 'wood'], drums: [.62, .62, 1.05, 'metal'], forklift: [1.45, .56, 2.1, 'metal'], partition: [1.25, .06, 2.4, 'wood'], coldwall: [1.25, .08, 2.8, 'metal'], carcass: [1.2, .3, 2.3, 'metal'], icebox: [.85, .4, .92, 'metal'], engine: [.55, .42, 1.2, 'metal'], carlift: [.34, .5, 3.1, 'metal'], tyrestack: [.36, .36, .95, 'cloth'], pipes: [2, .42, .72, 'metal'], bricks: [.6, .5, .85, 'stone'], cements: [.6, .5, .82, 'cloth'], drywall: [1.2, .45, 1.15, 'stone'], screen: [.95, .16, 1.75, 'cloth'], waterstack: [.6, .5, 1.0, 'cloth'],
  // 船庫
  boatstand: [2.3, .85, 1.55, 'wood'], outboard: [.34, .34, 1.32, 'metal'], crabpot: [.42, .32, .8, 'wood'],
  // 軍營
  litter: [1.05, .32, .82, 'cloth'], drip: [.22, .22, 1.85, 'metal'], maptable: [1.05, .6, .84, 'wood'], fieldradio: [.55, .32, 1.25, 'metal'], ammostack: [.82, .56, .86, 'wood'], fieldstove: [.5, .4, 1.0, 'metal'],
  // 屋外：廣場、墓園、水塔、貨運場與學校
  plinth: [1.25, .85, 1.5, 'stone'], plinth_s: [.8, .85, .7, 'stone'], flowerbed: [1.0, 1.0, .56, 'stone'], gazebopost: [.08, .08, 2.6, 'wood'], awningpole: [.04, .04, 2.2, 'metal'], queue: [1.04, .22, 1.08, 'metal'], noticeboard: [.92, .1, 2.0, 'wood'], tomb: [1.65, 1.35, 3.15, 'stone'], gatepost: [.3, .3, 2.3, 'stone'], mound: [.55, 1.1, .55, 'cloth'], coffin: [.36, 1.0, .5, 'wood'],
  ctrlbox: [.55, .42, 1.7, 'metal'], valves: [1.1, .3, 1.2, 'metal'], craneleg: [.3, 2.3, 8.9, 'metal'], reel: [.42, .62, 1.24, 'wood'], bikerack: [1.35, .4, .85, 'metal'], hoop: [.7, .62, 3.6, 'metal'], schoolsign: [1.35, .16, 1.9, 'wood'],
  // 洗衣店、理髮店、修車廠
  washers: [1.05, .37, 1.1, 'metal'], dryers: [.8, .4, 1.96, 'metal'], laundrycart: [.42, .3, 1.42, 'metal'], soapvend: [.42, .28, 1.8, 'metal'], vanity: [.8, .25, 2.12, 'wood'], hooddryer: [.36, .36, 1.74, 'metal'], enginehoist: [.46, .88, 1.78, 'metal'], tyrerack: [1.1, .34, 1.9, 'cloth'],
  // 學校與鎮公所
  lockers: [.92, .22, 1.9, 'metal'], labbench: [1.1, .4, .9, 'wood', [[.896, .3, -.3, -.02, up]]], lunch: [1.22, .78, .8, 'metal'], serving: [1.5, .4, 1.35, 'metal'], piano: [.75, .56, 1.26, 'wood'], trophies: [.93, .24, 2.0, 'wood'], stallwc: [.52, .76, 1.92, 'metal'],
  filecab: [.48, .34, 1.34, 'metal'], copier: [.55, .36, 1.1, 'metal'], dais: [2.7, .6, 1.12, 'wood'], booth: [.42, .32, 1.64, 'metal'], townmodel: [1.3, .86, 1.15, 'wood'], flagstand: [.24, .2, 2.42, 'metal'],
  // 獵屋與廣播站
  heater: [.3, .32, 1.1, 'metal'], bunk: [1.0, .42, 1.62, 'wood'], racks: [.31, .3, 1.96, 'metal'], mixer: [.95, .42, .8, 'metal'],
} satisfies Record<string, [number, number, number, Kind, Top[]?]>;
/** 模型器物：名稱與模型相同（assets/scene/venue.glb） */
export const MODEL = {
  barber: ['metal'], schooldesk: ['wood', [[.75, .28, -.2, .2, up]]],
  statue: ['stone'], handtruck: ['metal'], compressor: ['metal'], irongate: ['metal'], welder: ['metal'], shopcart: ['metal', [[1.36, .7, -.45, .45, 9]]], bedframe: ['metal', [[.42, .8, -.34, .34, up]]], stepladder: ['wood'], tub: ['wood'], spinwheel: ['wood'], chest_a: ['wood', [[.347, .36, -.17, .17, up]]], chest_b: ['wood', [[.463, .52, -.22, .22, up]]], drawers: ['wood', [[1.0, .5, -.2, .2, .4], [1.44, .5, -.2, .2, .34]]], foldtable: ['wood', [[.44, .22, -.23, .23, up]]], roundtable: ['wood', [[.78, .36, -.36, .36, up]]], daybed: ['cloth'], ammocase: ['wood', [[.28, .28, -.18, .18, up]]], cubby: ['wood', [[1.556, .48, -.15, .15, .5]]],
  console: ['wood', [[.94, .6, -.18, .18, up]]], coffeecart: ['metal'], buoy: ['metal'],
} satisfies Record<string, [Kind, Top[]?]>;
export type Fixture = keyof typeof MADE | keyof typeof MODEL;
/** 只看得到、沒有碰撞的裝飾：寬、高、深。掛牆的中心貼牆、鋪地的高度為 0 */
export const SHOW: Record<string, [number, number, number]> = {
  oars: [.5, 2.4, .1], wanted: [.95, .7, .02], cigs: [1.9, .85, .2], strip: [2.3, 2.7, .1], chiller: [1.5, .6, .55], floormark: [6, .01, 4], tarpfloor: [8, .02, 4.9], cable: [3, .02, .4],
  blackboard: [3.4, 1.35, .1], kidart: [2.3, .8, .02], elements: [1.5, 1.0, .02], globe: [.34, .46, .34], musicstand: [.5, 1.25, .45], barberpole: [.22, 1.05, .23], pricelist: [.74, 1.0, .03], wallflag: [1.6, .98, .05], townseal: [1.1, 1.1, .08], haircuts: [1.2, .02, 1.2], towels: [1.1, .5, .26], partsboard: [2.0, 1.1, .12], menuposter: [1.0, 1.0, .05],
  gazebo: [6, 4.4, 6], awning: [4.4, 1, 3.4], wreath: [.5, .1, .5], graveflowers: [.4, .3, .3], pit: [1.0, .02, 2.2], crane: [18, 9.6, 5], court: [10, .04, 7.4],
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
