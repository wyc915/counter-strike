import { expect, it } from 'vitest';
import src from '../src/world/terrain.ts?raw';

// 多數顯示卡一個材質最多用 16 張貼圖。地形的標準材質、路燈表與三張影子已佔 10 張，自訂的最多 6 張。
// 超過時不會報錯在畫面上，而是整片地面消失；測試用的瀏覽器上限是 32 張，看截圖也發現不了
it('地形材質的貼圖不超過 16 張', () => {
  const own = [...src.matchAll(/uniform sampler\w+ ([\w,]+);/g)].flatMap(m => m[1].split(','));
  expect(own).toEqual(['mask', 'leafy', 'soilT', 'roadT', 'nz', 'floorT']); // map、envMap、dfgLUT、lampGrid、lampData、lampWall、月光影子、兩個聚光燈影子、normalMap 共 10 張
  expect(own.length + 10).toBeLessThanOrEqual(16);
});
