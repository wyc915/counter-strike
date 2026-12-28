import type { MonsterSpec, Part } from '../data/monsters';
/** 球棒：人人都有、不會掉落的近戰武器。揮一下的秒數、打到東西的時刻與距離（m） */
export const BAT = 'bat', SWING = .66, STRIKE_AT = .23, REACH = 2.1, /** 打退一般怪物的距離（m） */ KNOCK = .55;
/** 一棒的傷害。不套用子彈動能公式，否則打頭必定一棒斃命 */
export function bash(part: Part, m?: MonsterSpec) { let d = { head: 72, torso: 38, limb: 27, heart: 72 }[part]; if (m?.id === 'tyrant' && part === 'head') d *= .5; if (m?.armor?.includes(part)) d *= .5; return d; }
