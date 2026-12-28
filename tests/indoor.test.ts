import { expect, it } from 'vitest';
import { at, zeroAngle } from '../src/core/ballistics';
import { AKM } from '../src/data/weapons';
import { HALL, LANE, RANGES, STAND } from '../src/world/indoor';

it('靶由近到遠排成一直線，從站位看去互不遮擋', () => {
  expect(RANGES[0]).toBe(5); expect(HALL.end).toBeLessThan(-RANGES[RANGES.length - 1]);
  const edge = RANGES.map(d => [Math.atan2(LANE - .23 - STAND, d), Math.atan2(LANE + .23 - STAND, d)]);
  for (let i = 1; i < edge.length; i++) { expect(RANGES[i]).toBeGreaterThan(RANGES[i - 1]); expect(edge[i][0]).toBeGreaterThan(edge[i - 1][1]); }
});
it('AKM 換上紅點後瞄準線變高，歸零距離仍對準', () => {
  for (const h of [AKM.sightHeight, .070]) expect(at(AKM.zero, AKM.muzzleVelocity, AKM.bcG7, zeroAngle(AKM.zero, h, AKM.muzzleVelocity, AKM.bcG7)).y).toBeCloseTo(h, 2);
});
