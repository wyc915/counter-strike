export type FireMode = 'safe' | 'semi' | 'auto';
/** 決定後座力的物理量 */
export interface RecoilInput {
  bulletMass: number;          // kg，霰彈為全部彈丸加彈杯
  powderMass: number;          // kg
  muzzleVelocity: number;      // m/s
  weight: number;              // kg，含滿彈匣
  gasFactor: number;           // 氣體速度／初速：步槍 1.75、手槍 1.5、霰彈槍 1.25
  brake: number;               // 制退器與緩衝機構吸收的能量比例（估計）
  stocked: boolean;            // 是否有槍托抵肩
}
export interface WeaponSpec extends RecoilInput {
  id: string; name: string; caliber: string;
  magSize: number; rpm: number; modes: FireMode[];
  bcG7: number;                // lb/in²
  effectiveRange: number;      // m（點目標）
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
  magSize: 30, rpm: 800, modes: ['semi', 'auto'],
  muzzleVelocity: 884, bulletMass: 0.00402, powderMass: 0.0017, bcG7: 0.151,
  gasFactor: 1.75, brake: 0, stocked: true,
  effectiveRange: 500, weight: 3.5, length: [757, 838], barrel: 368,
  sightHeight: 0.066, zero: 300, moa: 3,
  reloadTactical: 2.2, reloadEmpty: 2.8,
};

const r = (bullet: number, powder: number, muzzleVelocity: number, weight: number, gasFactor: number, stocked = true, brake = 0): RecoilInput =>
  ({ bulletMass: bullet / 1000, powderMass: powder / 1000, muzzleVelocity, weight, gasFactor, stocked, brake });
/** 全部槍枝的後座參數（彈頭 g、裝藥 g、初速、滿彈重）。其餘規格在各槍建模時補上。 */
export const RECOIL: Record<string, RecoilInput> = {
  'Glock 17': r(8, .4, 375, .905, 1.5, false),
  'Desert Eagle': r(19.4, 2, 470, 2.2, 1.5, false),
  'MP5A3': r(8, .4, 400, 3.1, 1.5),
  'Remington 870': r(35, 2, 400, 3.6, 1.25),
  'AKM': r(7.9, 1.6, 715, 3.9, 1.75),
  'M4A1': M4A1,
  'M249': r(4.02, 1.7, 915, 10, 1.75),
  'M82A1': r(42.8, 15, 853, 14, 1.75, true, .65),
};
