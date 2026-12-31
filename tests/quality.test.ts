import { describe, expect, it } from 'vitest';
import { LEVELS, levelOf, nearFirst, span } from '../src/render/quality';
describe('畫質', () => {
  it('網址指定優先於儲存的選擇，沒選過或值不對就用高', () => { expect(levelOf('?low', 'high')).toBe('low'); expect(levelOf('?medium', '')).toBe('medium'); for (const k of LEVELS) expect(levelOf('', k)).toBe(k); expect(levelOf('', '')).toBe('high'); expect(levelOf('', 'x')).toBe('high'); });
  it('低畫質在 1080p 只算約 1280×720 的像素，小視窗不縮；中、高不受影響', () => { const [a, b] = span(1920, 1080, 1, 0); expect(b * b * 1920 * 1080).toBeCloseTo(1280 * 720, -1); expect(a).toBeLessThan(b); expect(span(1000, 600, 1, 0)[1]).toBe(1); expect(span(1920, 1080, 2, 1)).toEqual([.6, 1]); expect(span(1920, 1080, 2, 2)).toEqual([.6, 1.5]); expect(span(3840, 2160, 1, 0)[0]).toBeLessThanOrEqual(span(3840, 2160, 1, 0)[1]); });
  it('不透明物件先畫近的，天空最後', () => { const q = (id: number, z: number, renderOrder = 0, near?: number) => ({ id, z, renderOrder, groupOrder: 0, materialVariant: 0, group: null, geometry: null, material: { id: 9 - id }, object: { userData: { near } } }) as unknown as Parameters<typeof nearFirst>[0]; expect([q(1, 60), q(2, 1, 50), q(3, 2), q(4, 90, 0, 3), q(5, 20)].sort(nearFirst).map(o => o.id)).toEqual([4, 3, 5, 1, 2]); });
});
