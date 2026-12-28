import { expect, it } from 'vitest';
import { Weapon } from '../src/core/weapon';
import { AKM } from '../src/data/weapons';

it('送給隊友與鏡子的換彈狀態：換彈時有進度，平時為 null', () => {
  const w = new Weapon(AKM); w.reserve = 90; expect(w.load).toEqual({ r: null, mag: w.mag, ch: +w.chambered });
  w.mag = 5; w.startReload(); w.update(.5); const r = w.load.r!; expect(r[0]).toBeCloseTo(.5, 2); expect(r[1]).toBeCloseTo(w.reload!.dur, 2); expect(r[2] & 1).toBe(+w.reload!.empty);
});
