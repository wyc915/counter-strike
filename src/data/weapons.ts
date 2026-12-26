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
  lift: number;                // 上揚倍率（估計）：直托步槍為 1，後座線越高於抵肩點或握點越大
}
export interface WeaponSpec extends RecoilInput {
  id: string; name: string; caliber: string; intro: string;
  cyclic: string;              // 真實射速或動作方式，顯示用
  magSize: number; rpm: number; modes: FireMode[];
  bcG7: number;                // lb/in²
  effectiveRange: number;      // m（點目標）
  holdOpen: boolean;           // 打空後槍機是否停在後方
  boltFirst?: boolean;         // 空倉換彈時先把拉柄鎖在後方，裝上彈匣再放開
  casing: number;              // mm，彈殼長
  length: [number, number];    // mm，托收／托伸；固定長度則兩值相同
  barrel: number;              // mm
  sightHeight: number;         // m，瞄準線高於槍管軸線
  zero: number;                // m，歸零距離
  moa: number;                 // 散布（全寬）
  reloadTactical: number; reloadEmpty: number; // s
}
/** M855 由 14.5 吋槍管射出約 2887 ft/s（880 m/s）；重量為含 30 發的公開值，不含瞄準鏡。
 * 三把槍的資料來源與核對結果見設計文件；散布、換彈時間與 lift 皆為遊戲用估計值。 */
export const M4A1: WeaponSpec = {
  id: 'm4a1', name: 'M4A1', caliber: '5.56×45 mm M855', intro: '美軍制式卡賓槍，遊戲中由菁英怪掉落', cyclic: '700–970 發/分',
  magSize: 30, rpm: 800, modes: ['semi', 'auto'],
  muzzleVelocity: 880, bulletMass: 0.00402, powderMass: 0.0017, bcG7: 0.151,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1, holdOpen: true,
  effectiveRange: 500, weight: 3.5, casing: 45, length: [757, 838], barrel: 368,
  sightHeight: 0.066, zero: 300, moa: 3,
  reloadTactical: 2.2, reloadEmpty: 2.8,
};

/** 9 mm 124 gr FMJ。BC 以公開的 G1 0.15 在 375→335 m/s 區間擬合。初速取自 114 mm 槍管常見值；半自動的 rpm 只是槍機能跟上的上限。 */
export const GLOCK17: WeaponSpec = {
  id: 'glock17', name: 'Glock 17', caliber: '9×19 mm FMJ', intro: '每位玩家的初始手槍', cyclic: '半自動',
  magSize: 17, rpm: 600, modes: ['semi'],
  muzzleVelocity: 375, bulletMass: .008, powderMass: .0004, bcG7: .11,
  gasFactor: 1.5, brake: 0, stocked: false, lift: 1.6, holdOpen: true,
  effectiveRange: 50, weight: .915, casing: 19, length: [204, 204], barrel: 114,
  sightHeight: .0157, zero: 25, moa: 8,
  reloadTactical: 1.7, reloadEmpty: 2.1,
};
/** 7.62×39 M43（57-N-231）。槍托低於槍管軸線，上揚比直托的 M4A1 明顯；打空後槍機不會掛機。
 * 重量：含空彈匣約 3.1 kg，加 30 發（每發 16.3 g）約 3.6 kg。 */
export const AKM: WeaponSpec = {
  id: 'akm', name: 'AKM', caliber: '7.62×39 mm M43', intro: '蘇聯制式突擊步槍，遊戲中由菁英怪掉落', cyclic: '約 600 發/分',
  magSize: 30, rpm: 600, modes: ['semi', 'auto'],
  muzzleVelocity: 715, bulletMass: .0079, powderMass: .0016, bcG7: .14,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1.35, holdOpen: false,
  effectiveRange: 350, weight: 3.6, casing: 39, length: [880, 880], barrel: 415,
  sightHeight: .047, zero: 200, moa: 4,
  reloadTactical: 2.5, reloadEmpty: 3.4,
};
/** 重量：不含彈匣 2.93 kg，加空彈匣 0.17 kg 與 30 發（每發約 12 g）。打空後不掛機。 */
export const MP5A3: WeaponSpec = {
  id: 'mp5a3', name: 'MP5A3', caliber: '9×19 mm FMJ', intro: '德製衝鋒槍，遊戲中由菁英怪掉落', cyclic: '約 800 發/分',
  magSize: 30, rpm: 800, modes: ['semi', 'auto'],
  muzzleVelocity: 400, bulletMass: .008, powderMass: .0004, bcG7: .11,
  gasFactor: 1.5, brake: 0, stocked: true, lift: 1, holdOpen: false, boltFirst: true,
  effectiveRange: 200, weight: 3.46, casing: 19, length: [551, 700], barrel: 225,
  sightHeight: .05, zero: 25, moa: 5,
  reloadTactical: 2.2, reloadEmpty: 3,
};
const r = (bullet: number, powder: number, muzzleVelocity: number, weight: number, gasFactor: number, stocked = true, brake = 0, lift = stocked ? 1 : 1.6): RecoilInput =>
  ({ bulletMass: bullet / 1000, powderMass: powder / 1000, muzzleVelocity, weight, gasFactor, stocked, brake, lift });
/** 全部槍枝的後座參數（彈頭 g、裝藥 g、初速、滿彈重）。其餘規格在各槍建模時補上。 */
export const RECOIL: Record<string, RecoilInput> = {
  'Glock 17': GLOCK17,
  'Desert Eagle': r(19.4, 2, 470, 2.2, 1.5, false),
  'MP5A3': MP5A3,
  'Remington 870': r(35, 2, 400, 3.6, 1.25),
  'AKM': AKM,
  'M4A1': M4A1,
  'M249': r(4.02, 1.7, 915, 10, 1.75),
  'M82A1': r(42.8, 15, 853, 14, 1.75, true, .65),
};
