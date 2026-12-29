import type { Look } from '../skins';
import type { Model } from '../imported';

/** 本專案自行雕塑的怪物，一種一檔：外觀、動作與命中範圍 */
export interface Beast { seed: number; model: Model; extra?: Partial<Look> }
const FILES = import.meta.glob('./*.beast.ts', { eager: true, import: 'default' }) as Record<string, Record<string, Beast>>;
export const BEASTS: Record<string, Beast> = Object.assign({}, ...Object.values(FILES));
