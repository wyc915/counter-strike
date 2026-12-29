import { describe, expect, it } from 'vitest';
import { homeView, makeCity, Solids } from '../src/core/city';

describe('主選單背景', () => {
  const C = makeCity(), S = new Solids(C.boxes);
  it('鏡頭沿路擺動時不會卡進東西裡，前方也沒有被擋住', () => {
    for (let t = 0; t < 700; t += 7) {
      const q = homeView(t); expect(S.push({ x: q.x, z: q.z }, .5, 0, 2.4), `t=${t}`).toBe(false);
      for (const a of [-.5, -.25, 0, .25, .5]) { const h = S.ray({ x: q.x, y: q.y, z: q.z }, { x: Math.sin(q.yaw + a) * 12, y: 0, z: Math.cos(q.yaw + a) * 12 }); expect(h, `t=${t} 角度 ${a}`).toBeFalsy(); }
    }
  });
});
