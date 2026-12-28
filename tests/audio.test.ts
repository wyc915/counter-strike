import { describe, expect, it } from 'vitest';
import { distant } from '../src/audio';

describe('槍聲隨距離變化', () => {
  it('越遠越悶、回音越重，並由近距離錄音漸變到遠距離錄音', () => {
    const D = [0, 10, 20, 35, 55, 90, 150].map(d => distant(d));
    for (let i = 1; i < D.length; i++) { expect(D[i].cut).toBeLessThan(D[i - 1].cut); expect(D[i].wet).toBeGreaterThanOrEqual(D[i - 1].wet); expect(D[i].close).toBeLessThanOrEqual(D[i - 1].close); expect(D[i].away).toBeGreaterThanOrEqual(D[i - 1].away); }
    expect(D[0].close).toBe(1); expect(D[0].away).toBe(0); expect(D[5].close).toBeCloseTo(0); expect(D[5].away).toBeCloseTo(1);
  });
  it('隔著建築時更悶、更小聲', () => { const a = distant(30), b = distant(30, true); expect(b.cut).toBeLessThan(a.cut * .5); expect(b.vol).toBeLessThan(a.vol); });
});
