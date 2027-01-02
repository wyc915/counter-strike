export type FireMode = 'safe' | 'semi' | 'auto';
/** 槍種，順序即選單由左到右 */
export const GUN_KINDS = ['手槍', '衝鋒槍', '霰彈槍', '突擊步槍', '狙擊步槍', '機槍', '近戰'] as const;
export type GunKind = typeof GUN_KINDS[number];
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
  id: string; name: string; kind: GunKind; caliber: string; intro: string;
  cyclic: string;              // 真實射速或動作方式，顯示用
  magSize: number; rpm: number; modes: FireMode[];
  bcG7: number;                // lb/in²
  effectiveRange: number;      // m（點目標）
  holdOpen: boolean;           // 打空後槍機是否停在後方
  boltFirst?: boolean;         // 空倉換彈時先把拉柄鎖在後方，裝上彈匣再放開
  melee?: boolean;             // 近戰武器：不吃子彈，揮到指定時刻才判定命中
  openBolt?: boolean;          // 開膛待擊：膛內平時沒有子彈
  pump?: boolean;              // 每發之後手動推拉護木
  shellReload?: { start: number; each: number; end: number }; // 逐發裝填，可中途停下射擊
  wheel?: boolean;             // 左輪：子彈都在彈巢裡，沒有膛內多一發；不自動拋殼
  boltAction?: number;         // 手動槍機：每發之後拉一次栓的秒數
  clipReload?: boolean; /** 透明彈匣：顯示剩餘子彈 */ clearMag?: boolean;        // 空槍時以五發橋夾一次壓入（其餘情況逐發裝填）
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
  id: 'm4a1', kind: '突擊步槍', name: 'M4A1', caliber: '5.56×45 mm M855', intro: '美軍制式卡賓槍，由菁英怪掉落', cyclic: '700–970 發/分',
  magSize: 30, rpm: 800, modes: ['semi', 'auto'],
  muzzleVelocity: 880, bulletMass: 0.00402, powderMass: 0.0017, bcG7: 0.151,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1, holdOpen: true,
  effectiveRange: 500, weight: 3.5, casing: 45, length: [757, 838], barrel: 368,
  sightHeight: 0.066, zero: 300, moa: 3,
  reloadTactical: 2.2, reloadEmpty: 2.8,
};

/** 9 mm 124 gr FMJ。BC 以公開的 G1 0.15 在 375→335 m/s 區間擬合。初速取自 114 mm 槍管常見值；半自動的 rpm 只是槍機能跟上的上限。 */
export const GLOCK17: WeaponSpec = {
  id: 'glock17', kind: '手槍', name: 'Glock 17', caliber: '9×19 mm FMJ', intro: '每位玩家的初始手槍', cyclic: '半自動',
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
  id: 'akm', kind: '突擊步槍', name: 'AKM', caliber: '7.62×39 mm M43', intro: '蘇聯制式突擊步槍，由菁英怪掉落', cyclic: '約 600 發/分',
  magSize: 30, rpm: 600, modes: ['semi', 'auto'],
  muzzleVelocity: 715, bulletMass: .0079, powderMass: .0016, bcG7: .14,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1.35, holdOpen: false,
  effectiveRange: 350, weight: 3.6, casing: 39, length: [880, 880], barrel: 415,
  sightHeight: .0455, zero: 200, moa: 4,
  reloadTactical: 2.5, reloadEmpty: 3.4,
};
/** 重量：不含彈匣 2.93 kg，加空彈匣 0.17 kg 與 30 發（每發約 12 g）。打空後不掛機。 */
export const MP5A3: WeaponSpec = {
  id: 'mp5a3', kind: '衝鋒槍', name: 'MP5A3', caliber: '9×19 mm FMJ', intro: '德製衝鋒槍，由菁英怪掉落', cyclic: '約 800 發/分',
  magSize: 30, rpm: 800, modes: ['semi', 'auto'],
  muzzleVelocity: 400, bulletMass: .008, powderMass: .0004, bcG7: .11,
  gasFactor: 1.5, brake: 0, stocked: true, lift: 1, holdOpen: false, boltFirst: true, boom: .65,
  effectiveRange: 200, weight: 3.46, casing: 19, length: [551, 700], barrel: 225,
  sightHeight: .0555, zero: 25, moa: 5,
  reloadTactical: 2.2, reloadEmpty: 3,
};
/** .50 AE 300 gr。重量：含空彈匣 1.99 kg，加 7 發約 2.21 kg。有效射程沒有可靠來源，為遊戲用值。 */
export const DEAGLE: WeaponSpec = {
  id: 'deagle', kind: '手槍', name: 'Desert Eagle', caliber: '.50 AE 300 gr', intro: '導氣式大口徑手槍，單人時由一般怪掉落，多人時由菁英怪掉落', cyclic: '半自動',
  magSize: 7, rpm: 300, modes: ['semi'], muzzleVelocity: 450, bulletMass: .01944, powderMass: .002, bcG7: .07,
  gasFactor: 1.5, brake: 0, stocked: false, lift: 1.6, holdOpen: true, boom: .95,
  effectiveRange: 50, weight: 2.21, casing: 33, length: [273, 273], barrel: 152,
  sightHeight: .02, zero: 25, moa: 7, reloadTactical: 1.9, reloadEmpty: 2.4,
};
/** 12 號 00 鹿彈，9 顆、1325 ft/s。bulletMass 為彈丸加彈杯；重量為空槍 3.4 kg 加 6 發。BC 為球形彈丸的估計。 */
export const REM870: WeaponSpec = {
  id: 'rem870', kind: '霰彈槍', name: 'Remington 870', caliber: '12 號 00 鹿彈（9 顆）', intro: '泵動霰彈槍，單人時由一般怪掉落，多人時由菁英怪掉落', cyclic: '泵動',
  magSize: 6, rpm: 75, modes: ['semi'], muzzleVelocity: 404, bulletMass: .0345, powderMass: .0022, bcG7: .028,
  gasFactor: 1.25, brake: 0, stocked: true, lift: 1, holdOpen: false, boom: 1.25,
  pump: true, pellets: { n: 9, mass: .00349 }, shellReload: { start: .45, each: .55, end: .35 }, reserve: 30,
  effectiveRange: 40, weight: 3.72, casing: 70, length: [978, 978], barrel: 457,
  sightHeight: .0185, zero: 25, moa: 70, reloadTactical: 1.35, reloadEmpty: 1.75,
};
/** 200 發彈箱，開膛待擊，只有全自動。滿彈重 10 kg 為公開值。 */
export const M249: WeaponSpec = {
  id: 'm249', kind: '機槍', name: 'M249', caliber: '5.56×45 mm M855', intro: '彈鏈供彈輕機槍，由 Boss 掉落', cyclic: '約 850 發/分',
  magSize: 200, rpm: 850, modes: ['auto'], muzzleVelocity: 915, bulletMass: .00402, powderMass: .0017, bcG7: .151,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1, holdOpen: false, openBolt: true, reserve: 400,
  effectiveRange: 800, weight: 10, casing: 45, length: [1035, 1035], barrel: 465,
  sightHeight: .050, zero: 300, moa: 6, reloadTactical: 6.5, reloadEmpty: 7.5,
};
/** .50 BMG。Barrett 稱制退器約減少 70% 後座；槍重 14.8 kg 加滿彈匣約 16 kg。 */
export const M82A1: WeaponSpec = {
  id: 'm82a1', kind: '狙擊步槍', name: 'M82A1', caliber: '.50 BMG（12.7×99 mm）', intro: '反器材狙擊步槍，由 Boss 掉落', cyclic: '半自動',
  magSize: 10, rpm: 100, modes: ['semi'], muzzleVelocity: 853, bulletMass: .0428, powderMass: .015, bcG7: .34,
  gasFactor: 1.75, brake: .7, stocked: true, lift: 1, holdOpen: true, boom: 1.7, scope: 10, reserve: 30,
  effectiveRange: 1800, weight: 16, casing: 99, length: [1448, 1448], barrel: 737,
  sightHeight: .082, zero: 300, moa: 2, reloadTactical: 3.8, reloadEmpty: 4.8,
};
/** 短行程活塞。M80 由 413 mm 槍管射出；空槍 3.63 kg 加前握把與 20 發彈匣。brake 為兩室制退器與重槍機的估計。民用 17S 只能單發，遊戲中保留軍用型的全自動。 */
export const SCARL: WeaponSpec = {
  id: 'scarl', kind: '突擊步槍', name: 'SCAR 17S', caliber: '7.62×51 mm M80', intro: 'FN 戰鬥步槍，單發威力大、射速適中，由菁英怪掉落', cyclic: '550–650 發/分',
  magSize: 20, rpm: 600, modes: ['semi', 'auto'], muzzleVelocity: 800, bulletMass: .0095, powderMass: .003, bcG7: .2,
  gasFactor: 1.75, brake: .4, stocked: true, lift: 1, holdOpen: true,
  effectiveRange: 600, weight: 4.5, casing: 51, length: [954, 980], barrel: 413, boom: 1.1,
  sightHeight: .085, zero: 300, moa: 2.5, reloadTactical: 2.3, reloadEmpty: 2.9,
};
/** 無托步槍，508 mm 槍管加可摺前握把。空槍約 3.8 kg 加滿彈匣；初速為同長槍管發射 M855 的約略值；導軌上為機械瞄具。原廠以扳機深淺切換單發與連發，遊戲中改用快慢機鍵。 */
export const AUG: WeaponSpec = {
  id: 'aug', kind: '突擊步槍', name: 'AUG A3', caliber: '5.56×45 mm M855', intro: '奧地利無托步槍，槍管長但全槍短、上揚小，由菁英怪掉落', cyclic: '680–750 發/分',
  magSize: 30, rpm: 715, modes: ['semi', 'auto'], muzzleVelocity: 940, bulletMass: .00402, powderMass: .0017, bcG7: .151,
  gasFactor: 1.75, brake: .05, stocked: true, lift: .9, holdOpen: true, boltFirst: true, clearMag: true,
  effectiveRange: 500, weight: 4.3, casing: 45, length: [790, 790], barrel: 508,
  sightHeight: .055, zero: 300, moa: 2.5, reloadTactical: 2.5, reloadEmpty: 3.4,
};
/** OTs-14-4A：以 AKS-74U 機匣改成的無托步槍，使用 AKM 彈匣。240 mm 短槍管初速低、火焰大；打空後不掛機。 */
export const GROZA: WeaponSpec = {
  id: 'groza', kind: '突擊步槍', name: 'OTs-14 Groza', caliber: '7.62×39 mm M43', intro: '俄製短無托步槍，近距離火力強，由菁英怪掉落', cyclic: '約 700 發/分',
  magSize: 30, rpm: 700, modes: ['semi', 'auto'], muzzleVelocity: 640, bulletMass: .0079, powderMass: .0016, bcG7: .14,
  gasFactor: 1.75, brake: .1, stocked: true, lift: 1.05, holdOpen: false, boom: 1.1,
  effectiveRange: 300, weight: 3.6, casing: 39, length: [610, 610], barrel: 240,
  sightHeight: .0945, zero: 200, moa: 4.5, reloadTactical: 2.7, reloadEmpty: 3.6,
};
/** Super V 機構把槍機往下導，減少上揚；lift 與 brake 為估計。CRB 長槍管型，空槍約 3.6 kg 加 30 發彈匣；民用 CRB 只能單發，遊戲中保留 SMG 型的全自動。 */
export const VECTOR: WeaponSpec = {
  id: 'vector', kind: '衝鋒槍', name: 'KRISS Vector', caliber: '.45 ACP 230 gr', intro: '射速極高的衝鋒槍，上揚很小，由菁英怪掉落', cyclic: '約 1200 發/分',
  magSize: 30, rpm: 1150, modes: ['semi', 'auto'], muzzleVelocity: 290, bulletMass: .0149, powderMass: .00036, bcG7: .098,
  gasFactor: 1.5, brake: .3, stocked: true, lift: .45, holdOpen: true, boom: .7,
  effectiveRange: 100, weight: 4.3, casing: 23, length: [825, 825], barrel: 406,
  sightHeight: .0838, zero: 25, moa: 6, reloadTactical: 2, reloadEmpty: 2.6,
};
/** s.S. 重尖彈 12.8 g。空槍才能用五發橋夾，其餘逐發壓入。 */
export const KAR98K: WeaponSpec = {
  id: 'kar98k', kind: '狙擊步槍', name: 'Karabiner 98k', caliber: '7.92×57 mm s.S.', intro: '毛瑟旋轉後拉式步槍，機械照門，由菁英怪掉落', cyclic: '手動槍機',
  magSize: 5, rpm: 48, modes: ['semi'], muzzleVelocity: 760, bulletMass: .0128, powderMass: .003, bcG7: .295,
  gasFactor: 1.75, brake: 0, stocked: true, lift: 1.25, holdOpen: false, boom: 1.2,
  boltAction: 1.05, clipReload: true, shellReload: { start: .75, each: .62, end: .6 }, reserve: 40,
  effectiveRange: 500, weight: 4, casing: 57, length: [1110, 1110], barrel: 600,
  sightHeight: .031, zero: 100, moa: 2, reloadTactical: 1.97, reloadEmpty: 3.6,
};
/** .338 Lapua Magnum 250 gr。空槍 6.5 kg 加瞄準鏡與滿彈匣；brake 為制退器估計。 */
export const AWM: WeaponSpec = {
  id: 'awm', kind: '狙擊步槍', name: 'AWM', caliber: '.338 Lapua Magnum', intro: '旋轉後拉式狙擊步槍，單發威力大，由 Boss 掉落', cyclic: '手動槍機',
  magSize: 5, rpm: 44, modes: ['semi'], muzzleVelocity: 936, bulletMass: .0162, powderMass: .0061, bcG7: .322,
  gasFactor: 1.75, brake: .5, stocked: true, lift: 1, holdOpen: false, boom: 1.45, scope: 8, reserve: 25,
  boltAction: 1.2, effectiveRange: 1500, weight: 7.6, casing: 69, length: [1195, 1195], barrel: 686,
  sightHeight: .075, zero: 300, moa: .8, reloadTactical: 3, reloadEmpty: 4.1,
};
/** 槍管短後座、滾柱閉鎖。空槍含腳架約 11.5 kg，加 120 發彈鏈與彈鼓約 15 kg（真實彈鼓裝 50 發，容量為遊戲設定）。 */
export const MG3: WeaponSpec = {
  id: 'mg3', kind: '機槍', name: 'MG3', caliber: '7.62×51 mm NATO', intro: '射速最高的通用機槍，由 Boss 掉落', cyclic: '約 1200 發/分',
  magSize: 120, rpm: 1200, modes: ['auto'], muzzleVelocity: 820, bulletMass: .0095, powderMass: .003, bcG7: .2,
  gasFactor: 1.75, brake: .2, stocked: true, lift: 1, holdOpen: false, openBolt: true, boom: 1.15, reserve: 240,
  effectiveRange: 1000, weight: 15, casing: 51, length: [1225, 1225], barrel: 565,
  sightHeight: .0682, zero: 200, moa: 7, reloadTactical: 6.4, reloadEmpty: 7.4,
};
/** .38 Special 158 gr 圓頭鉛彈，4 吋槍管約 800 ft/s。重量為空槍約 0.96 kg 加 6 發；換彈以快速裝彈器估計。 */
export const M10: WeaponSpec = {
  id: 'm10', kind: '手槍', name: 'S&W Model 10', caliber: '.38 Special 158 gr', intro: '經典六發左輪手槍，單人時由一般怪掉落，多人時由菁英怪掉落', cyclic: '雙動',
  magSize: 6, rpm: 210, modes: ['semi'], muzzleVelocity: 245, bulletMass: .01024, powderMass: .0003, bcG7: .075,
  gasFactor: 1.5, brake: 0, stocked: false, lift: 1.7, holdOpen: false, wheel: true, clearMag: true, boom: .6, reserve: 36,
  effectiveRange: 50, weight: 1.05, casing: 29.3, length: [231, 231], barrel: 102,
  sightHeight: .0152, zero: 25, moa: 7, reloadTactical: 3.1, reloadEmpty: 3.1,
};
/** SS190 31 gr、初速 715 m/s、射速 850–1100 發/分，空槍 2.54 kg、滿彈約 3.0 kg 為公開值。打空後槍機不會停在後方。 */
export const P90: WeaponSpec = {
  id: 'p90', kind: '衝鋒槍', name: 'FN P90', caliber: '5.7×28 mm SS190', intro: '50 發頂置彈匣的無托衝鋒槍，由菁英怪掉落', cyclic: '約 900 發/分',
  magSize: 50, rpm: 900, modes: ['semi', 'auto'], muzzleVelocity: 715, bulletMass: .00201, powderMass: .0004, bcG7: .089,
  gasFactor: 1.6, brake: 0, stocked: true, lift: .8, holdOpen: false, clearMag: true, boom: .7, reserve: 200,
  effectiveRange: 150, weight: 3, casing: 28.8, length: [505, 505], barrel: 264,
  sightHeight: .0965, zero: 100, moa: 5, reloadTactical: 2.7, reloadEmpty: 3.4,
};
/** 初速、射速為公開值；重量為空槍 3.6 kg 加裝滿的 30 發彈匣約 0.5 kg；lift 為估計。打空後不掛機。實槍的彈殼會先存在管道裡、幾發後才從右前方掉出，遊戲中簡化為每發都拋。內建瞄具不用狙擊鏡的全黑鏡筒：一般瞄準的視角 70°→46° 就是約 1.6 倍，周圍保持看得見。 */
export const F2000: WeaponSpec = {
  id: 'f2000', kind: '突擊步槍', name: 'FN F2000', caliber: '5.56×45 mm M855', intro: '比利時無托步槍，內建 1.6 倍瞄具，彈殼由右前方拋出，由菁英怪掉落', cyclic: '約 850 發/分',
  magSize: 30, rpm: 850, modes: ['semi', 'auto'], muzzleVelocity: 900, bulletMass: .00402, powderMass: .0017, bcG7: .151,
  gasFactor: 1.75, brake: 0, stocked: true, lift: .95, holdOpen: false,
  effectiveRange: 500, weight: 4.1, casing: 45, length: [688, 688], barrel: 400,
  sightHeight: .0826, zero: 300, moa: 3, reloadTactical: 2.5, reloadEmpty: 3.3,
};
/** 沒有槍托的短管型。槍管只有 13.3 吋，初速比 REM870 低、散布更大；重量查無公開值，以一般型約 3 kg 扣掉槍托與較短的槍管估計。 */
export const STAKEOUT: WeaponSpec = {
  id: 'stakeout', kind: '霰彈槍', name: 'Ithaca 37 Stakeout', caliber: '12 號 00 鹿彈（9 顆）', intro: '手槍握把短管霰彈槍，近距離散布很大，單人時由一般怪掉落，多人時由菁英怪掉落', cyclic: '泵動',
  magSize: 4, rpm: 80, modes: ['semi'], muzzleVelocity: 375, bulletMass: .0345, powderMass: .0022, bcG7: .028,
  gasFactor: 1.25, brake: 0, stocked: false, lift: 1.25, holdOpen: false, boom: 1.25,
  pump: true, pellets: { n: 9, mass: .00349 }, shellReload: { start: .45, each: .55, end: .35 }, reserve: 24,
  effectiveRange: 25, weight: 2.6, casing: 70, length: [550, 550], barrel: 338,
  sightHeight: .0195, zero: 20, moa: 110, reloadTactical: 1.35, reloadEmpty: 1.75,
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
  'SCAR 17S': SCARL,
  'AUG A3': AUG,
  'OTs-14 Groza': GROZA,
  'KRISS Vector': VECTOR,
  'Karabiner 98k': KAR98K,
  'AWM': AWM,
  'MG3': MG3,
  'S&W Model 10': M10,
  'FN P90': P90,
  'Ithaca 37 Stakeout': STAKEOUT,
  'FN F2000': F2000,
};
