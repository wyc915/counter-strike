export type FireMode = 'safe' | 'semi' | 'auto';
export interface WeaponSpec {
  id: string; name: string; caliber: string;
  magSize: number; rpm: number; modes: FireMode[];
  muzzleVelocity: number;      // m/s
  bulletMass: number;          // kg
  powderMass: number;          // kg
  bcG7: number;                // lb/in²
  effectiveRange: number;      // m（點目標）
  weight: number;              // kg，含滿彈匣
  length: [number, number];    // mm，托收／托伸
  barrel: number;              // mm
  sightHeight: number;         // m，瞄準線高於槍管軸線
  zero: number;                // m，歸零距離
  moa: number;                 // 散布（全寬）
  reloadTactical: number; reloadEmpty: number; // s
}
/** 數值依美軍公開手冊等級的常見資料；散布與換彈時間為遊戲用估計值。 */
export const M4A1: WeaponSpec = {
  id: 'm4a1', name: 'M4A1', caliber: '5.56×45 mm M855',
  magSize: 30, rpm: 800, modes: ['safe', 'semi', 'auto'],
  muzzleVelocity: 884, bulletMass: 0.00402, powderMass: 0.0017, bcG7: 0.151,
  effectiveRange: 500, weight: 3.5, length: [757, 838], barrel: 368,
  sightHeight: 0.066, zero: 300, moa: 3,
  reloadTactical: 2.2, reloadEmpty: 2.8,
};
