import type * as THREE from 'three';
import type { Box } from '../core/city';
import { surfaceOf } from '../core/fixtures';
import { core, lot, tar } from '../core/land';
import type { Skinned, Surf } from '../world/skin';
export interface Struck { /** 佔這一步位移的比例，可能略大於 1 */ t: number; n: THREE.Vector3; surf: Surf; /** 打在看得見的網格上 */ real: boolean; kind: Box['kind'] }
/** 房屋、圍牆這類一定擋子彈的東西；其餘物件沒打到實際網格就穿過 */
export const STRUCTURE = new Set<Box['kind']>(['building', 'shed', 'roof', 'wall', 'rail', 'dock']);
/** 各表面的塵煙顏色與大小、碎屑數 */
export const FACE: Record<Surf, { dust: number; puff: number; chips: number }> = { stone: { dust: 0x9a9284, puff: .22, chips: 6 }, wood: { dust: 0x86694a, puff: .17, chips: 7 }, metal: { dust: 0xd8b070, puff: .10, chips: 16 }, glass: { dust: 0xaeb9bd, puff: .10, chips: 9 }, soft: { dust: 0x8a8070, puff: .16, chips: 2 }, soil: { dust: 0x5c4c38, puff: .24, chips: 5 } };
/** 主要是木頭的物件：上面的飾條也算木頭 */
const WOODEN = new Set<Box['kind']>(['shed', 'tree', 'table', 'wardrobe', 'dresser', 'cabinet', 'nightstand', 'bookcase', 'coffee', 'bed', 'counter', 'pew', 'bench', 'picnic', 'picket', 'crate', 'milcrate', 'pole', 'wagon', 'boat', 'logpile', 'log', 'stump', 'lumber', 'firewood', 'dock', 'scarecrow', 'mailbox', 'sawbench', 'hutch', 'rocker', 'desk', 'clock', 'barrel', 'patio', 'settle', 'flowerbox', 'tv']);
const STONY = new Set<Box['kind']>(['building', 'wall', 'barrier', 'rubble', 'planter', 'rock', 'stonewall', 'grave', 'firepit', 'rail', 'sink', 'toilet']);
/** 飾條依所在物件算木頭或鐵；樹幹的材質沒有名稱，直接當木頭；沙包與土堆算土，冰箱外殼用的是素面貼圖，算鐵 */
const own = (kind: Box['kind']): Surf | undefined => { const k = surfaceOf(kind); return k === 'cloth' ? 'soft' : k; };
export const resolve = (s: Skinned, kind: Box['kind']): Surf => s === 'trim' && own(kind) ? own(kind)! : kind === 'tree' ? 'wood' : kind === 'sandbag' || kind === 'hesco' || kind === 'sawdust' ? 'soil' : kind === 'fridge' && s === 'stone' ? 'metal' : kind === 'toilet' && s === 'metal' ? 'stone' : s === 'trim' ? WOODEN.has(kind) ? 'wood' : 'metal' : s;
/** 只有碰撞盒可參考時的材質 */
export const guess = (kind: Box['kind']): Surf => own(kind) ?? (WOODEN.has(kind) ? 'wood' : STONY.has(kind) ? 'stone' : 'metal');
/** 腳下的地面：柏油與人行道是硬的，其餘是泥土 */
export const footing = (x: number, z: number): Surf => tar(x, z) < .3 || core(x, z) > .5 && tar(x, z) < 4 || lot(x, z) < 0 ? 'stone' : 'soil';
