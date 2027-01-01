/** 模型的寬、高、深（m），由 tools/home.mjs 量得 */
import sizes from '../assets/scene/home.json';
import venue from '../assets/scene/venue.json';
/** 街景模型包裡也拿來當擺設的幾件 */
const street = { win_p: [2.12, 2.3, .39], pedestal: [.72, .83, .52], shutter: [1.08, 2.4, .3], shutter_w: [.98, 1.55, .15], manhole: [.61, .02, .6], wall_lamp: [.38, 1.67, .81] };
export const DIM = { ...sizes, ...venue, ...street } as unknown as Record<string, [number, number, number]>;
