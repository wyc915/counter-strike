import type { PropKind } from './city';
/** 各車款的碰撞半長、半寬與高度（m），照模型量得；開著的車門與後照鏡不算 */
export const CARS = {
  sedan: [2.38, .88, 1.34], wagon: [2.35, .86, 1.31], woody: [2.42, .88, 1.34], saloon: [2.4, .9, 1.31], burnt_a: [2.15, .88, 1.24], burnt_b: [2.12, .88, 1.18], police: [2.4, .92, 1.27], crashed: [2.15, .86, 1.55], pickup: [2.42, .95, 1.5], covered: [2.25, .9, 1.42],
  van: [2.5, 1.0, 2.05], stepvan: [2.6, 1.05, 2.68], bus: [5.8, 1.25, 3.1],
} satisfies Record<string, [number, number, number]>;
export type Car = keyof typeof CARS;
const LOT: Car[] = ['covered', 'covered', 'pickup', 'burnt_b', 'burnt_a', 'police', 'burnt_a', 'crashed', 'crashed', 'pickup', 'sedan', 'sedan', 'wagon', 'sedan', 'wagon', 'woody', 'saloon', 'saloon', 'woody', 'sedan'];
/** 這個障礙是哪款車；不是車輛則為 undefined */
export const carOf = (kind: PropKind | string, seed: number): Car | undefined => kind === 'car' ? LOT[seed % 20] : kind === 'van' ? seed % 3 ? 'van' : 'stepvan' : kind === 'bus' || kind === 'schoolbus' ? 'bus' : undefined;
