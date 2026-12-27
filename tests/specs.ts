import * as W from '../src/data/weapons';
/** 資料檔中的所有槍枝 */
export const ARSENAL_SPECS = Object.values(W).filter((v): v is W.WeaponSpec => typeof v === 'object' && 'caliber' in v);
