import { AXE, MONSTERS, type MonsterId, type MonsterSpec } from '../data/monsters';
/** 斷肢。gone 以位元記錄：0 左手、1 右手、2 左腿、3 右腿 */
export const ARMS = 3, LEGS = 12;
export const lost = (gone: number, limb: number) => (gone >> limb & 1) === 1;
const arms = (gone: number) => (gone & 1) + (gone >> 1 & 1);
/** 只能在地上爬 */
export const low = (type: MonsterId, gone: number) => type === 'crawler' || !MONSTERS[type].quad && (gone & LEGS) > 0;
/** 這隻怪物還能不能再斷這一肢；Boss 最多斷一隻手，四足怪物最多斷兩條腿 */
export const canLose = (S: MonsterSpec, gone: number, limb: number) => Number.isInteger(limb) && limb >= 0 && limb < 4 && !lost(gone, limb) && S.limb[limb < 2 ? 0 : 1] > 0 && !(S.tier === 'Boss' && gone & ARMS) && !(S.quad && arms(gone) + arms(gone >> 2) > 1);
/** 自爆者的膿囊長在左手，手還在才能自爆 */
export const armed = (type: MonsterId, gone: number) => type === 'bloater' && !lost(gone, 0);
/** 持斧工人的斧頭在右手，手斷了斧頭也跟著掉 */
export const axed = (type: MonsterId, gone: number) => type === 'axeman' && !lost(gone, 1);
/** 斷肢後剩下的能力 */
export function able(S: MonsterSpec, gone: number) {
  if (S.quad) { const q = arms(gone) + arms(gone >> 2); return { speed: S.speed * [1, .55, .25, .1, 0][q], damage: S.damage, reach: S.reach }; }
  const n = arms(gone), legs = (gone & LEGS) > 0, down = low(S.id, gone);
  let speed = !legs ? S.speed : S.id === 'crawler' ? S.speed * .85 : Math.max(.7, S.speed * .3); if (down) speed *= [1, .5, 0][n];
  const [hit, far] = S.id === 'axeman' && lost(gone, 1) ? AXE.bare : [1, 1];
  return { speed, damage: hit * S.damage * (S.tier === 'Boss' ? [1, .75, .75] : [1, .65, .45])[n], reach: far * S.reach * [1, .85, .72][n] * (legs ? .92 : 1) };
}
/** 出手的動作：只用還在的那隻手。0 右手（感染者為雙手）、1 左手、2 雙手 */
export const swing = (style: number, gone: number) => (gone & ARMS) === 2 ? 1 : (gone & ARMS) === 1 ? 0 : style;
