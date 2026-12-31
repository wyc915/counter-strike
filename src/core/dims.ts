/** 模型的寬、高、深（m），由 tools/home.mjs 量得 */
import sizes from '../assets/scene/home.json';
import venue from '../assets/scene/venue.json';
export const DIM = { ...sizes, ...venue } as unknown as Record<string, [number, number, number]>;
