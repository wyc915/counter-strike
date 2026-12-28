import { rng } from './city';
/** 隊員外觀，四種族裔各一男一女；房間上限 8 人，同一場不會重複 */
export const SQUAD_IDS = ['eu_m', 'eu_f', 'af_m', 'af_f', 'as_m', 'as_f', 'sa_m', 'la_f'] as const;
export type SquadId = typeof SQUAD_IDS[number];
export const SQUAD_NAMES: Record<SquadId, string> = { eu_m: '歐裔男', eu_f: '歐裔女', af_m: '非裔男', af_f: '非裔女', as_m: '東亞男', as_f: '東亞女', sa_m: '南亞男', la_f: '拉丁裔女' };
export const isSquad = (x: string): x is SquadId => (SQUAD_IDS as readonly string[]).includes(x);
/** 由場次種子決定順序，每台電腦算出來都一樣 */
export function shuffled(seed: number): string[] { const R = rng((seed ^ 0x5f3759df) >>> 0), a: string[] = [...SQUAD_IDS]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** 第一個還沒有人使用的外觀；有人離開後，外觀會空出來給下一位 */
export const vacant = (order: string[], used: Iterable<string>) => { const u = new Set(used); return order.find(x => !u.has(x)) ?? order[0]; };
