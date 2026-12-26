import { AKM, GLOCK17, M4A1, MP5A3, type WeaponSpec } from '../data/weapons';
import { buildAKM } from './akm';
import { buildGlock17 } from './glock17';
import type { Gun } from './kit';
import { buildM4A1 } from './m4a1';
import { buildMP5A3 } from './mp5a3';
/** 展示間的槍枝清單；verdict 為使用者已確認的審核結果。 */
export const ARSENAL: { spec: WeaponSpec; build: () => Gun; verdict?: string }[] = [
  { spec: GLOCK17, build: buildGlock17, verdict: '加入' },
  { spec: M4A1, build: buildM4A1, verdict: '加入' },
  { spec: AKM, build: buildAKM, verdict: '加入' },
  { spec: MP5A3, build: buildMP5A3 },
];
