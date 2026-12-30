import { AKM, AUG, AWM, DEAGLE, GROZA, KAR98K, MG3, SCARL, VECTOR, GLOCK17, M249, M4A1, M82A1, MP5A3, REM870, M10, P90, STAKEOUT, F2000, type WeaponSpec } from '../data/weapons';
import { buildAKM } from './akm';
import { buildDeagle } from './deagle';
import { buildGlock17 } from './glock17';
import type { Gun } from './kit';
import { buildM249 } from './m249';
import { buildM4A1 } from './m4a1';
import { buildM82A1 } from './m82a1';
import { buildMP5A3 } from './mp5a3';
import { buildRem870 } from './rem870';
import { buildSCARL } from './scarl';
import { buildAUG } from './aug';
import { buildAWM } from './awm';
import { buildGroza } from './groza';
import { buildKar98k } from './kar98k';
import { buildMG3 } from './mg3';
import { buildM10 } from './m10';
import { buildP90 } from './p90';
import { buildStakeout } from './stakeout';
import { buildF2000 } from './f2000';
import { buildVector } from './vector';
/** 展示間的槍枝清單。 */
export const ARSENAL: { spec: WeaponSpec; build: () => Gun }[] = [
  { spec: GLOCK17, build: buildGlock17 },
  { spec: M4A1, build: buildM4A1 },
  { spec: AKM, build: buildAKM },
  { spec: MP5A3, build: buildMP5A3 },
  { spec: DEAGLE, build: buildDeagle },
  { spec: REM870, build: buildRem870 },
  { spec: M249, build: buildM249 },
  { spec: M82A1, build: buildM82A1 },
  { spec: SCARL, build: buildSCARL },
  { spec: AUG, build: buildAUG },
  { spec: GROZA, build: buildGroza },
  { spec: VECTOR, build: buildVector },
  { spec: KAR98K, build: buildKar98k },
  { spec: AWM, build: buildAWM },
  { spec: MG3, build: buildMG3 },
  { spec: M10, build: buildM10 },
  { spec: P90, build: buildP90 },
  { spec: STAKEOUT, build: buildStakeout },
  { spec: F2000, build: buildF2000 },
];
