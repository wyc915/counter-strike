import * as THREE from 'three';
import { store } from '../store';
/** 畫質：0 低、1 中、2 高。換畫質要重新載入，所以整場固定；網址加 ?low、?medium、?high 可暫時指定 */
export const LEVELS = ['low', 'medium', 'high'] as const; export type Level = typeof LEVELS[number];
export const levelOf = (query: string, saved: string): Level => { const q = new URLSearchParams(query); return LEVELS.find(k => q.has(k)) ?? LEVELS.find(k => k === saved) ?? 'high'; };
export const level = levelOf(typeof location === 'undefined' ? '' : location.search, store.get('quality')), TIER = LEVELS.indexOf(level);
/** 依畫質取值：低、中、高 */
export const by = <T>(low: T, medium: T, high: T, q = TIER) => [low, medium, high][q];
/** 解析度倍率的上下限。低畫質從約 1280×720 的像素量起跳，介面是網頁文字，不受影響 */
export const span = (w: number, h: number, dpr: number, q = TIER): [number, number] => { const top = Math.min(dpr, by(Math.min(1, Math.sqrt(1280 * 720 / Math.max(1, w * h))), 1, 1.5, q)); return [Math.min(top, by(.45, .6, .6, q)), top]; };
/** 低畫質把 1024 以上的貼圖縮成一半，省下四分之三的顯示記憶體 */
async function shrink(t: THREE.Texture) {
  const i = t.image as HTMLImageElement | ImageBitmap | undefined; if (TIER || !i || Math.max(i.width, i.height) < 1024) return;
  const b = await createImageBitmap(i, { imageOrientation: t.flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: i.width >> 1, resizeHeight: i.height >> 1, resizeQuality: 'medium' }); t.dispose(); t.image = b; t.flipY = false; t.needsUpdate = true;
}
/** 載入貼圖；不論成功與否，完成後都呼叫 ok */
export function picture(u: string, ok: () => void = () => { /* 不必等 */ }) { const t: THREE.Texture = new THREE.TextureLoader().load(u, () => { shrink(t).then(ok, ok); }, undefined, ok); return t; }
/** 模型包裡的貼圖；同一張只縮一次 */
export const shrinkAll = (list: Iterable<THREE.Texture>) => Promise.all([...new Set(list)].map(t => shrink(t).catch(() => { /* 沿用原圖 */ })));
/** 不透明物件由近到遠分成幾圈來畫，同一圈再依材質排。預設只依材質排，被擋住的牆面也會先算完光照才被蓋掉 */
const RINGS = [4, 9, 16, 28, 48, 80], ring = (o: THREE.Object3D, z: number) => { const d = (o.userData.near as number | undefined) ?? z; let n = 0; while (n < RINGS.length && d > RINGS[n]) n++; return n; };
export const nearFirst = (a: THREE.RenderItem, b: THREE.RenderItem) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || ring(a.object, a.z) - ring(b.object, b.z) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
