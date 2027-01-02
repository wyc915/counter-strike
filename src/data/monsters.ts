import type { WeaponSpec } from './weapons';
/** 同一種怪物的不同外觀（LOOKS 的名稱），依編號輪流出現 */
export const VARIANTS: Partial<Record<MonsterId, string[]>> = { walker: ['walker', 'walker2'], spitter: ['spitter', 'spitter2', 'spitter3'], resident: ['resident', 'resident2'], axeman: ['axeman', 'axeman2', 'axeman3'] };
export const lookOf = (type: MonsterId, id: number) => { const v = VARIANTS[type]; return v ? v[id % v.length] : type; };
/** 同一種怪物的不同外觀沿用同一組叫聲 */ export const voiceOf = (look: string) => look.replace(/^(spitter|axeman)\d$/, '$1');
export type MonsterId = 'walker' | 'runner' | 'crawler' | 'spitter' | 'bloater' | 'leaper' | 'brute' | 'axeman' | 'hound' | 'husk' | 'resident' | 'cow' | 'croc' | 'tyrant' | 'ravager';
export type Part = 'head' | 'torso' | 'limb' | 'heart';
/** 模型尚未完成的怪物：不生成、不預載，也不列在怪物資料裡；完成後從這裡移除 */
export const PENDING: readonly MonsterId[] = [];
export const ready = (type: MonsterId) => !PENDING.includes(type);
/** 一般怪物與特殊怪物的出現比例 */
const only = (w: [MonsterId, number][]) => w.filter(q => ready(q[0])), COMMON = only([['walker', .5576], ['crawler', .1224], ['resident', .32]]), SPECIAL = only([['runner', .24], ['spitter', .132], ['bloater', .108], ['leaper', .12], ['hound', .16], ['husk', .12], ['cow', .07], ['croc', .05]]);
/** u 為 0–1 的亂數 */
export function draw(special: boolean, u: number): MonsterId { const w = special ? SPECIAL : COMMON; u *= w.reduce((n, q) => n + q[1], 0); return (w.find(q => (u -= q[1]) < 0) ?? w[0])[0]; }
/** 每場隨機一隻 */ export const BOSSES: MonsterId[] = (['tyrant', 'ravager'] as MonsterId[]).filter(ready);
export interface MonsterSpec { /** 四足：斷腿後跛行而不是爬行 */ quad?: boolean; /** 突進：距離範圍（m）、速度（m/s）、間隔秒數 */ rush?: { min: number; max: number; speed: number; wait: number }; /** 揮擊後立刻再接一下的機率 */ combo?: number; id: MonsterId; name: string; intro: string; hp: number; speed: number; damage: number; reach: number; /** 攻擊動作秒數 */ attack: number; cooldown: number; radius: number; height: number; /** 護甲部位 */ armor?: Part[]; /** 外部模型作者（CC BY 必須標示） */ credit?: string; tier: '一般' | '菁英' | 'Boss'; weak: string; /** 打斷一隻手、一條腿所需的傷害（佔總生命的比例），0 為不會斷 */ limb: [number, number] }
export const MONSTERS: Record<MonsterId, MonsterSpec> = {
  walker: { id: 'walker', limb: [.32, .38], name: '感染者', intro: '數量最多，走得慢但會成群包圍', hp: 100, speed: 1.35, damage: 14, reach: 1.25, attack: 1.1, cooldown: .5, radius: .34, height: 1.75, tier: '一般', weak: '頭部', credit: 'Aiden Studios、Sho 80（CC BY 4.0，經修改）' },
  runner: { id: 'runner', limb: [.35, .40], name: '奔跑者', intro: '發現目標後全速衝刺，血量低', hp: 70, speed: 5.4, damage: 11, reach: 1.3, attack: .7, cooldown: .35, radius: .34, height: 1.90, tier: '一般', weak: '頭部', credit: 'shedmon（CC BY 4.0，經修改）' },
  crawler: { id: 'crawler', limb: [.40, .45], name: '爬行者', intro: '貼地爬行，容易在車輛旁漏看', hp: 60, speed: 1.3, damage: 12, reach: 1.35, attack: .9, cooldown: .5, radius: .4, height: .75, tier: '一般', weak: '頭部', credit: 'LasquetiSpice（CC BY 4.0，經修改）' },
  spitter: { id: 'spitter', limb: [.28, .34], name: '噴吐者', intro: '從遠處吐出酸液，落地後會持續腐蝕', hp: 170, speed: 1.15, damage: 18, reach: 1.4, attack: 1.4, cooldown: 2.6, radius: .42, height: 1.78, tier: '一般', weak: '頭部', credit: 'LxNazarov（CC BY 4.0，經修改）' },
  bloater: { id: 'bloater', limb: [.26, .34], name: '自爆者', intro: '快步逼近後引爆膿囊，連其他怪物一起炸', hp: 150, speed: 2.7, damage: 13, reach: 1.5, attack: .8, cooldown: .8, radius: .46, height: 1.92, tier: '一般', weak: '左手膿囊一打就爆；打斷左手可解除', credit: 'Deko（CC BY 4.0，經修改）' },
  leaper: { id: 'leaper', limb: [.30, .30], name: '跳躍者', intro: '四肢著地，爬上牆面後凌空撲下', hp: 110, speed: 4.3, damage: 15, reach: 1.45, attack: .85, cooldown: .7, radius: .42, height: 2.0, tier: '一般', weak: '頭部；空中打中會摔落，斷腿就跳不起來', credit: 'Fridge（CC BY 4.0，經修改）' },
  brute: { id: 'brute', limb: [.26, .32], name: '裝甲巨漢', intro: '穿著鎮暴護甲，小口徑子彈很難打穿', hp: 2080, speed: 2.1, damage: 34, reach: 1.9, attack: 1.3, cooldown: .8, radius: .55, height: 2.2, armor: ['head', 'torso'], tier: '菁英', weak: '四肢沒有護甲；步槍彈可穿甲', credit: 'ItsKrish7（CC BY 4.0，經修改）' },
  axeman: { id: 'axeman', limb: [.28, .34], name: '伐木巨漢', intro: '拿著長斧、電鋸或鋸木刀緩緩逼近，靠近後突然加速揮砍', hp: 1080, speed: 1.25, damage: 45, reach: 2.25, attack: 1.5, cooldown: .9, radius: .5, height: 2.10, tier: '菁英', weak: '頭部；打斷右手會掉武器', credit: '本專案自行雕塑' },
  resident: { id: 'resident', limb: [.30, .36], name: '感染者', intro: '小鎮原本的居民，滿嘴是血，看到人就撲上來啃咬', hp: 90, speed: 1.6, damage: 13, reach: 1.25, attack: 1.0, cooldown: .5, radius: .34, height: 1.74, tier: '一般', weak: '頭部', credit: '本專案自行雕塑' },
  hound: { id: 'hound', quad: true, rush: { min: 2.4, max: 6.5, speed: 8.5, wait: 2.5 }, limb: [.40, .40], name: '殭屍犬', intro: '跑得最快，會突然撲咬；身形矮小不好瞄準', hp: 60, speed: 6.2, damage: 12, reach: 1.35, attack: .75, cooldown: .5, radius: .34, height: .82, tier: '一般', weak: '頭部；打斷腿就跑不快', credit: '本專案自行雕塑' },
  husk: { id: 'husk', rush: { min: 2.2, max: 5, speed: 5.5, wait: 4 }, limb: [.30, .36], name: '奔跑者', intro: '全身潰爛發白，發現目標後全速衝來，靠近時猛然前撲抓人', hp: 110, speed: 5.4, damage: 19, reach: 1.45, attack: 1.0, cooldown: .6, radius: .36, height: 1.88, tier: '一般', weak: '頭部', credit: '本專案自行雕塑' },
  cow: { id: 'cow', quad: true, rush: { min: 4, max: 11, speed: 9, wait: 5 }, limb: [.30, .30], name: '殭屍牛', intro: '平時緩步遊蕩，激怒後低頭直線衝撞', hp: 320, speed: 1.7, damage: 30, reach: 2.0, attack: 1.5, cooldown: 1.2, radius: .62, height: 1.62, tier: '一般', weak: '頭部；衝撞時往旁邊閃', credit: '本專案自行雕塑' },
  croc: { id: 'croc', quad: true, rush: { min: 2.6, max: 5.5, speed: 7, wait: 4 }, limb: [.32, .32], name: '殭屍鱷', intro: '貼地潛伏，鱗甲很厚，會突然竄出咬合', hp: 380, speed: 1.5, damage: 34, reach: 2.1, attack: 1.2, cooldown: 1, radius: .60, height: .95, armor: ['torso'], tier: '一般', weak: '頭部；背上鱗甲會擋掉小口徑子彈', credit: '本專案自行雕塑' },
  ravager: { id: 'ravager', rush: { min: 4, max: 13, speed: 8, wait: 6 }, combo: .55, limb: [.12, 0], name: '裂爪', intro: '守在逃生點附近，會高速突進並以巨爪連續揮砍', hp: 7600, speed: 3.0, damage: 44, reach: 2.8, attack: 1.15, cooldown: .8, radius: .6, height: 2.50, tier: 'Boss', weak: '頭部；打斷右手巨爪可減弱攻擊', credit: '本專案自行雕塑' },
  tyrant: { id: 'tyrant', limb: [.10, 0], name: '暴君', intro: '守在逃生點附近，會蓄力衝撞，遠處則吐出三團酸液', hp: 8400, speed: 2.6, damage: 48, reach: 2.6, attack: 1.35, cooldown: .9, radius: .7, height: 2.40, tier: 'Boss', weak: '腹部裂口中的核心', credit: '本專案自行雕塑' },
};
/** 展示間與介紹頁合成一項的怪物，以及可切換的外觀：[怪物, 外觀, 按鈕文字]；每次點進去都從第一種開始 */
export const KIN: { id: MonsterId; label: string; of: [MonsterId, string, string][] }[] = [
  { id: 'walker', label: '感染者', of: [['walker', 'walker2', '上班族'], ['walker', 'walker', '光頭'], ['resident', 'resident', '男居民'], ['resident', 'resident2', '女居民']] },
  { id: 'runner', label: '奔跑者', of: [['runner', 'runner', '枯瘦'], ['husk', 'husk', '蒼白']] },
  { id: 'spitter', label: '噴吐者', of: [['spitter', 'spitter', '防護衣'], ['spitter', 'spitter2', '赤膊胖子'], ['spitter', 'spitter3', '吊帶胖子']] },
  { id: 'axeman', label: '伐木巨漢', of: [['axeman', 'axeman', '長斧'], ['axeman', 'axeman2', '電鋸'], ['axeman', 'axeman3', '鋸木刀']] },
  { id: 'hound', label: '殭屍動物', of: [['hound', 'hound', '狗'], ['cow', 'cow', '牛'], ['croc', 'croc', '鱷魚']] },
];
/** 傷害只取決於著彈動能，因此遠距離與小口徑自然較弱 */
export function damage(energy: number, part: Part, m: MonsterSpec) {
  let d = .9 * Math.pow(energy, .55) * { head: 4, torso: 1, limb: .6, heart: 3 }[part]; if (m.id === 'tyrant' && part === 'head') d *= .5; if (m.armor?.includes(part)) d *= Math.min(1, energy / 2500); return d;
}
/** 自爆：半徑（公尺）、對玩家與對怪物的最大傷害，隨距離遞減 */
export const BLAST = { r: 4.2, player: 72, monster: 190, near: 2.1 };
/** 撲擊：起跳前的停頓（秒）、距離範圍（公尺）、傷害 */
export const LEAP = { wind: .6, min: 5.5, max: 12.5, damage: 26, down: 1.4 };
/** 伐木巨漢：加速的距離範圍（公尺）、倍率、秒數；橫掃的傷害比例；沒有武器時的傷害與距離比例 */
export const AXE = { min: 2.6, max: 8.5, rush: 3.6, time: 2.4, sweep: .68, bare: [.6, .7] };
/** 暴君吐酸：距離範圍（公尺）、間隔秒數、三團的偏轉角與距離比例 */
export const SPEW = { min: 6, max: 18, wait: 6, fan: [[0, 1], [.22, .92], [-.22, .92]] as const };
/** 槍枝強度：單發傷害與每秒傷害並重，供選單由弱到強排序 */
export function gunPower(S: WeaponSpec) {
  const shot = damage(.5 * (S.pellets?.mass ?? S.bulletMass) * S.muzzleVelocity ** 2, 'torso', MONSTERS.walker) * (S.pellets?.n ?? 1);
  return shot * Math.sqrt(shot * S.rpm / 60);
}
export type Difficulty = 'easy' | 'normal' | 'hard' | 'hell';
export const DIFFICULTY: Record<Difficulty, { name: string; note: string; hp: number; dmg: number; count: number; speed: number; elite: number; special: number; /** 撤離倒數秒數 */ exit: number }> = {
  easy: { name: '簡單', note: '怪物少且血量低', hp: .75, dmg: .6, count: 10, speed: .9, elite: 2, special: .15, exit: 30 }, normal: { name: '普通', note: '標準強度', hp: 1, dmg: 1, count: 15, speed: 1, elite: 3, special: .28, exit: 30 },
  hard: { name: '困難', note: '怪物更強壯，特殊怪變多', hp: 1.35, dmg: 1.4, count: 20, speed: 1.08, elite: 5, special: .42, exit: 60 }, hell: { name: '地獄', note: '菁英成群出沒', hp: 1.8, dmg: 1.9, count: 25, speed: 1.15, elite: 8, special: .55, exit: 60 },
};
/** Boss 只掉一把：狙擊槍或機槍，機率各半 */
export const ELITE_DROPS = ['deagle', 'mp5a3', 'rem870', 'akm', 'm4a1', 'scarl', 'aug', 'groza', 'vector', 'kar98k', 'm10', 'p90', 'stakeout', 'f2000'], BOSS_DROPS = ['m249', 'm82a1', 'mg3', 'awm'];
/** 單人遊玩時手槍與霰彈槍改由一般怪掉落，菁英不再掉這幾把 */
export const COMMON_DROPS = ['deagle', 'm10', 'rem870', 'stakeout'], SOLO_ELITE_DROPS = ELITE_DROPS.filter(g => !COMMON_DROPS.includes(g));
/** 單人遊玩：一般怪每隻掉槍的機率，以及最多連續幾隻必出一把 */
export const COMMON_GUN = { chance: .1, within: 10 };
