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
  openBolt?: boolean;          // 開膛待擊：膛內平時沒有子彈
  pump?: boolean;              // 每發之後手動推拉護木
  shellReload?: { start: number; each: number; end: number }; // 逐發裝填，可中途停下射擊
  pellets?: { n: number; mass: number }; // 霰彈：彈丸數與單顆重量
  scope?: number;              // 瞄準鏡倍率
  reserve?: number;            // 備彈，預設五個彈匣
  boom?: number;               // 槍聲大小，1 為步槍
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
  sightHeight: .0455, zero: 200, moa: 4,
  reloadTactical: 2.5, reloadEmpty: 3.4,
};
/** 重量：不含彈匣 2.93 kg，加空彈匣 0.17 kg 與 30 發（每發約 12 g）。打空後不掛機。 */
export const MP5A3: WeaponSpec = {
  id: 'mp5a3', name: 'MP5A3', caliber: '9×19 mm FMJ', intro: '德製衝鋒槍，遊戲中由菁英怪掉落', cyclic: '約 800 發/分',
  magSize: 30, rpm: 800, modes: ['semi', 'auto'],
  muzzleVelocity: 400, bulletMass: .008, powderMass: .0004, bcG7: .11,
  gasFactor: 1.5, brake: 0, stocked: true, lift: 1, holdOpen: false, boltFirst: true, boom: .65,
  effectiveRange: 200, weight: 3.46, casing: 19, length: [551, 700], barrel: 225,
  sightHeight: .0555, zero: 25, moa: 5,
  reloadTactical: 2.2, reloadEmpty: 3,
};
/** .50 AE 300 gr。重量：含空彈匣 1.99 kg，加 7 發約 2.21 kg。有效射程沒有可靠來源，為遊戲用值。 */
export const DEAGLE: WeaponSpec = {
  id: 'deagle', name: 'Desert Eagle', caliber: '.50 AE 300 gr', intro: '導氣式大口徑手槍，遊戲中由菁英怪掉落', cyclic: '半自動',
  magSize: 7, rpm: 300, modes: ['semi'], muzzleVelocity: 450, bulletMass: .01944, powderMass: .002, bcG7: .07,
  gasFactor: 1.5, brake: 0, stocked: false, lift: 1.6, holdOpen: true, boom: .95,
  effectiveRange: 50, weight: 2.21, casing: 33, length: [273, 273], barrel: 152,
  sightHeight: .02, zero: 25, moa: 7, reloadTactical: 1.9, reloadEmpty: 2.4,
};
/** 12 號 00 鹿彈，9 顆、1325 ft/s。bulletMass 為彈丸加彈杯；重量為空槍 3.4 kg 加 6 發。BC 為球形彈丸的估計。 */
export const REM870: WeaponSpec = {
  id: 'rem870', name: 'Remington 870', caliber: '12 號 00 鹿彈（9 顆）', intro: '泵動霰彈槍，遊戲中由菁英怪掉落', cyclic: '泵動',
  magSize: 6, rpm: 75, modes: ['semi'], muzzleVelocity: 404, bulletMass: .0345, powderMass: .0022, bcG7: .028,
  gasFactor: 1.25, brake: 0, stocked: true, lift: 1, holdOpen: false, boom: 1.25,
  pump: true, pellets: { n: 9, mass: .00349 }, shellReload: { start: .45, each: .55, end: .35 }, reserve: 30,
  effectiveRange: 40, weight: 3.72, casing: 70, length: [978, 978], barrel: 457,
  sightHeight: .0155, zero: 25, moa: 70, reloadTactical: 1.35, reloadEmpty: 1.75,
};
/** 200 發彈箱，開膛待擊，只有全自動。滿彈重 10 kg 為公開值。 */
export const M249: WeaponSpec = {
  id: 'm249', name: 'M249', caliber: '5.56×45 mm M855', intro: '彈鏈供彈輕機槍，遊戲中由 Boss 掉落', cyclic: '約 850 發/分',
  magSize: 200, rpm: 850, modes: ['auto'], muzzleVelocity: 915, bulletMass: .00402, powderMass: .0017, bcG7: .151,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1, holdOpen: false, openBolt: true, reserve: 400,
  effectiveRange: 800, weight: 10, casing: 45, length: [1035, 1035], barrel: 465,
  sightHeight: .050, zero: 300, moa: 6, reloadTactical: 6.5, reloadEmpty: 7.5,
};
/** .50 BMG。Barrett 稱制退器約減少 70% 後座；槍重 14.8 kg 加滿彈匣約 16 kg。 */
export const M82A1: WeaponSpec = {
  id: 'm82a1', name: 'M82A1', caliber: '.50 BMG（12.7×99 mm）', intro: '反器材狙擊步槍，遊戲中由 Boss 掉落', cyclic: '半自動',
  magSize: 10, rpm: 100, modes: ['semi'], muzzleVelocity: 853, bulletMass: .0428, powderMass: .015, bcG7: .34,
  gasFactor: 1.75, brake: .7, stocked: true, lift: 1, holdOpen: true, boom: 1.7, scope: 10, reserve: 30,
  effectiveRange: 1800, weight: 16, casing: 99, length: [1448, 1448], barrel: 737,
  sightHeight: .082, zero: 300, moa: 2, reloadTactical: 3.8, reloadEmpty: 4.8,
};
/** 全部槍枝的後座參數，供平衡比較 */
export const RECOIL: Record<string, RecoilInput> = {
  'Glock 17': GLOCK17,
  'Desert Eagle': DEAGLE,
  'MP5A3': MP5A3,
  'Remington 870': REM870,
  'AKM': AKM,
  'M4A1': M4A1,
  'M249': M249,
  'M82A1': M82A1,
};
