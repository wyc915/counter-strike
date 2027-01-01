/** 家具的款式：同一種家具有好幾件模型，依擺放時的亂數決定用哪一件。畫面、碰撞與桌上物品共用這份表。純資料 */
import { DIM } from './dims';
import type { Prop, PropKind } from './city';
import { fixtureStyles } from './fixtures';
export { DIM };
/** 可以放東西的平面：高度、左右各多寬、前後範圍、上方淨空 */
export type Top = [y: number, w: number, z0: number, z1: number, room: number];
export interface Style { /** 名稱與相對位置 */ parts: [n: string, x?: number, y?: number, z?: number, turn?: number][]; /** 半長、半寬、高 */ size: [number, number, number]; tops: Top[] }
const one = (n: string, tops: Top[] = [], h?: number): Style => { const d = DIM[n]; return { parts: [[n]], size: [d[0] / 2, d[2] / 2, h ?? d[1]], tops }; };
const up = 9, DRESSER_A = one('dresser_a', [[.78, .56, -.22, .20, up]]), STAND = one('stand', [[.333, .27, -.2, .2, .16], [.05, .27, -.2, .2, .25]]);
/** 電視機擺在矮櫃上 */
const set = (tv: string, base: Style, y: number): Style => ({ parts: [...base.parts, [tv, 0, y]], size: [Math.max(base.size[0], DIM[tv][0] / 2), Math.max(base.size[1], DIM[tv][2] / 2), y + DIM[tv][1]], tops: base === STAND ? base.tops : [] });
const shelves = (ys: number[], w: number, z0: number, z1: number, last = up): Top[] => ys.map((y, i) => [y, w, z0, z1, i < ys.length - 1 ? ys[i + 1] - y - .035 : last]);
export const STYLES: Partial<Record<PropKind, Style[]>> = { ...fixtureStyles(),
  bed: [one('bed_a', [], .62), one('bed_b', [], .62), one('bed_c', [], .5)],
  wardrobe: [one('wardrobe_a', [[2, .5, -.26, .18, .6]]), one('wardrobe_b', [[1.7, .5, -.28, .18, .8]])],
  dresser: [DRESSER_A, one('dresser_b', [[1, .5, -.22, .21, up]]), one('dresser_c', [[1.05, .53, -.25, .18, up]])],
  tv: [set('tv_a', STAND, .52), set('tv_b', STAND, .52), set('tv_a', DRESSER_A, .78), set('tv_b', DRESSER_A, .78)],
  fridge: [one('fridge_a', [[1.7, .29, -.24, .23, .8]]), one('fridge_b', [[1.62, .29, -.24, .23, .8]])],
  cabinet: [one('base', [[.92, .55, -.27, .19, up]])],
  range: [one('range_a', [[.893, .24, -.27, .23, up]]), one('range_b', [[.909, .25, -.2, .24, up]])],
  hutch: [one('hutch_a', [[.954, .42, 0, .2, .3], ...shelves([1.292, 1.549, 1.79], .41, -.24, -.05, .2)]), one('hutch_b', [[1.9, .3, -.2, .1, .3]])],
  armchair: [one('arm_a'), one('arm_b'), one('arm_c'), one('arm_d')],
  rocker: [one('arm_c')],
  nightstand: [one('night_a', [[.58, .2, -.2, .19, up]]), one('night_b', [[.597, .2, -.16, .15, up], [.18, .18, -.15, .1, .34]])],
  bookcase: [one('book_a', shelves([.134, .365, .635, .906, 1.176, 1.447, 1.718, 2], .42, -.1, .115, 0)), one('book_b', shelves([.101, .369, .634, .907, 1.206, 1.571, 1.949], .44, -.16, .16, .4))],
  coffee: [one('coffee_a', [[.418, .5, -.25, .25, up]]), one('coffee_b', [[.455, .47, -.22, .22, up]]), one('coffee_c', [[.42, .54, -.22, .22, up], [.094, .5, -.15, .15, .25]])],
  table: [one('table_a', [[.757, .7, -.36, .33, up]]), one('table_b', [[.76, .74, -.38, .38, up]]), one('table_c', [[.76, .7, -.38, .38, up]])],
  sofa: [one('sofa_a'), one('sofa_b'), one('sofa_c')],
  counter: [{ parts: [['oak', -.745], ['oak', .745]], size: [1.49, .34, 1.02], tops: [[1.013, 1.42, -.3, .24, up]] }],
  desk: [one('desk', [[.769, .74, -.34, .32, up]])],
  sink: [one('sink')], bath: [one('bath')], toilet: [one('toilet')], clock: [one('clock')], cooler: [one('cooler', [...shelves([.391, .672, 1.014, 1.349], .32, -.12, .28, .45)])],
  chairlift: [one('chairlift')], toolcart: [one('toolcart', [[.862, .45, -.26, .24, up], [.189, .45, -.26, .24, .55]])], drill: [one('drill')], barrel: [one('barrel', [[.83, .17, -.17, .17, up]])], patio: [one('patio', [[.735, .32, -.3, .3, up]])], bike: [one('bike')], settle: [one('seatbench', [[.632, .5, -.15, .18, up], [.201, .5, -.17, .2, .3]])], flowerbox: [one('planterbox')],
  /* 放映機的推車（放映機另外擺，才能對準布幕）、展示臺上的雕像 */ avcart: [{ parts: [['toolcart']], size: [DIM.toolcart[0] / 2, DIM.toolcart[2] / 2, .87], tops: [] }], bust: [{ parts: [['pedestal'], ['bust', 0, .83]], size: [.36, .26, 1.34], tops: [] }], horsehead: [{ parts: [['pedestal'], ['horsehead', 0, .83]], size: [.36, .26, 1.25], tops: [] }],
  shelfs: [one('rackshelf', [...shelves([.442, .944, 1.447, 1.95], .54, -.22, .22, .5)]), { parts: [], size: [.6, .28, 2.1], tops: shelves([.12, .635, 1.14, 1.645], .52, -.2, .2, .42) }],
};
/** 這件家具是哪一款；不是家具則為 undefined */
export const styleOf = (p: { kind: PropKind | string; seed: number }): Style | undefined => { const l = STYLES[p.kind as PropKind]; return l?.[p.seed % l.length]; };
/** 靠牆的家具：模型比預留的空間小時往牆邊靠，不留縫 */
const FREE = new Set<PropKind>(['table', 'coffee', 'counter', 'barrel', 'patio', 'shelfs', 'cooler']);
/** 依款式得到的實際碰撞尺寸，與往背後（床是床頭）靠的距離 */
export function settleIn(p: Prop, room: readonly [number, number, number, number?]): { size: Style['size']; x: number; z: number } | undefined { const s = styleOf(p); if (!s) return; const bed = p.kind === 'bed', d = FREE.has(p.kind) ? 0 : bed ? room[0] - s.size[0] : room[1] - s.size[1], c = Math.cos(p.yaw), n = Math.sin(p.yaw), u = bed ? -d : 0, v = bed ? 0 : -d; return { size: s.size, x: p.x + u * c + v * n, z: p.z - u * n + v * c }; }
