import * as THREE from 'three';
import type { SQUAD_IDS } from '../core/squad';
import type { Anatomy, Kind } from './body';
import { ballCap, beanie, beret, boonie, fit, goggles, headband, headset } from './gear';
import { riotHelmet, SOLDIER } from './monsters';
import type { Look, Surf } from './skins';
type Bone = [string, THREE.Object3D][];
/** 帽緣以下的頭髮才保留；front、back 為相對眼睛的高度（m） */
const below = (front: number, back: number) => (p: THREE.Vector3, A: Anatomy) => p.z < A.at('head').z - .112 && p.y < A.eye.y + .075 || p.y < A.eye.y + THREE.MathUtils.mapLinear(p.z, A.eye.z, A.at('head').z - .09, front, back);
interface Person { kind: Kind; seed: number; skin: string; gain: [number, number, number]; beard?: number; puff?: number; /** 頭皮髮根 */ scalp?: number; hair: number; tex?: string; brow: string; iris: number; cloth: number; vest: number; under?: (p: THREE.Vector3, A: Anatomy) => boolean; gear: (A: Anatomy, s: Surf) => THREE.Object3D[] }
const person = (o: Person): Look => ({ ...SOLDIER, kind: o.kind, seed: o.seed, skin: o.skin, hair: o.scalp ?? .9, hairColor: o.hair, brow: o.brow, hairTex: o.tex, iris: o.iris, extra: undefined, human: { beard: o.beard ?? 0, puff: o.puff ?? .003, gain: o.gain, cloth: o.cloth, vest: o.vest, under: o.under }, attach: (A, s): Bone => o.gear(A, s).map(g => ['head', g]) });
/** 八位隊員：四種族裔各一男一女，頭飾、髮型與服裝色調都不同，遠看也分得出來 */
export const SQUAD: Record<typeof SQUAD_IDS[number], Look> = {
  eu_m: person({ kind: 'soldier', seed: 3.3, skin: 'skin_runner', gain: [.72, .66, .62], beard: .35, hair: 0x5a4028, brow: 'brow1', iris: 0x3f5a68, cloth: 0x404040, vest: 0x404040, gear: A => { const h = riotHelmet(A, 0x4a4b38, false); return [h, goggles(h.position.clone(), new THREE.Vector3(.1, .125, .125))]; } }),
  eu_f: person({ kind: 'eu_f', seed: 5.1, skin: 'skin_eu_f', gain: [.72, .66, .64], hair: 0xa07a48, tex: 'hair_ponytail01', brow: 'brow2', iris: 0x4a6048, cloth: 0x8c745a, vest: 0xa4866c, under: below(.030, .020), gear: (A, s) => [ballCap(fit(A, s), 0x7d6a48)] }),
  af_m: person({ kind: 'af_m', seed: 7.7, skin: 'skin_af_m', gain: [1.0, .92, .88], beard: .75, scalp: 1, hair: 0x14100d, brow: 'brow1', iris: 0x2a170c, cloth: 0x484a68, vest: 0x1c1b24, gear: (A, s) => [headset(fit(A, s), 0x3c4032)] }),
  af_f: person({ kind: 'af_f', seed: 9.4, skin: 'skin_af_f', gain: [.86, 1.12, 1.15], puff: .020, hair: 0x221813, tex: 'hair_afro01', brow: 'brow2', iris: 0x2a170c, cloth: 0x3c4c34, vest: 0x86684c, gear: (A, s) => [headband(fit(A, s), 0x7a2a1c)] }),
  as_m: person({ kind: 'as_m', seed: 11.2, skin: 'skin_as_m', gain: [.70, .64, .56], beard: .12, hair: 0x15120f, tex: 'hair_short04', brow: 'brow1', iris: 0x2c1a0e, cloth: 0x3a4a38, vest: 0x4a4636, under: below(.045, .040), gear: (A, s) => [boonie(fit(A, s), 0x4a4f36)] }),
  as_f: person({ kind: 'as_f', seed: 13.6, skin: 'skin_as_f', gain: [.72, .68, .62], hair: 0x17130f, tex: 'hair_toigo_blunt_bob_with_bangs', brow: 'brow3', iris: 0x2c1a0e, cloth: 0x262f4a, vest: 0x24232e, gear: (A, s) => [headset(fit(A, s), 0x7a7258, .016)] }),
  sa_m: person({ kind: 'sa_m', seed: 15.9, skin: 'skin_sa_m', gain: [.46, .36, .27], beard: 1.2, hair: 0x17110d, brow: 'brow4', iris: 0x2e1b0d, cloth: 0x6a5642, vest: 0x5a4c38, gear: (A, s) => [beanie(fit(A, s), 0x3a3630)] }),
  la_f: person({ kind: 'la_f', seed: 18.3, skin: 'skin_la_f', gain: [.58, .47, .37], hair: 0x2e1d12, tex: 'hair_braid01', brow: 'brow2', iris: 0x3a2412, cloth: 0x605f80, vest: 0x2c2a38, under: below(.050, .062), gear: (A, s) => [beret(fit(A, s), 0x5a1c1c)] }),
};
