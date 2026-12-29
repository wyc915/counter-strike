/** 瞄準鏡：空字串為機械瞄具 */
export type Sight = '' | 'dot' | 'holo';
/** 各槍能裝的瞄準鏡，第一個為主要配備；沒列出的槍不能裝 */
export const SIGHTS: Record<string, Sight[]> = { m4a1: ['dot', 'holo'], akm: ['dot', 'holo'], scarl: ['holo', 'dot'], vector: ['holo'] };
/** 沒有瞄準鏡的機率；SCAR-H 一定附瞄準鏡 */
const BARE: Record<string, number> = { scarl: 0 }, NONE = .3;
/** 掉落的槍裝什麼瞄準鏡：由場次種子與物品編號決定，不動用場地的亂數順序 */
export function rollSight(gun: string, seed: number, id: number): Sight {
  const list = SIGHTS[gun]; if (!list) return ''; let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(id + 1, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); h ^= h >>> 15;
  const u = (h >>> 0) / 4294967296, bare = BARE[gun] ?? NONE; return u < bare ? '' : list[Math.min(list.length - 1, Math.floor((u - bare) / (1 - bare) * list.length))];
}
/** 檢查連線傳來的值 */
export const sightOf = (gun: string, v: unknown): Sight => SIGHTS[gun]?.find(s => s === v) ?? '';
/** 介面上的名稱（中文原文） */
export const SIGHT_NAME: Record<Sight, string> = { '': '機械瞄具', dot: '紅點瞄準鏡', holo: '全像瞄準鏡' };
/** 依序輪替：各種瞄準鏡 → 機械瞄具 → 回到第一種 */
export const nextSight = (gun: string, s: Sight): Sight => { const l: Sight[] = [...SIGHTS[gun] ?? [], '']; return l[(l.indexOf(s) + 1) % l.length]; };
