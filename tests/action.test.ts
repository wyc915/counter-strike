import { describe, expect, it } from 'vitest';
import { cycling, type GunState, pose } from '../src/action';
import { newPose } from '../src/weapons/kit';
import { ARSENAL } from '../src/weapons';

const state = (S: GunState['S'], t: number, empty: boolean): GunState => { const dur = empty ? S.reloadEmpty : S.reloadTactical, q = S.shellReload; return { S, r: { t: t * dur, dur, empty, n: q ? 2 : S.magSize, loaded: 0 }, boltT: 9, mag: empty ? 0 : 3, reserve: 99, rounds: empty ? 0 : 4, held: false }; };
describe('換彈動作', () => {
  for (const { spec: S } of ARSENAL) it(`${S.id} 開始與結束都回到握槍位置`, () => {
    for (const empty of [true, false]) for (const t of [0, 1]) { const a = pose(state(S, t, empty), newPose()); expect(a.gun.every(v => Math.abs(v) < 1e-6)).toBe(true); if (!S.shellReload) { expect([a.L.k < 1 ? a.L.a : a.L.b, a.R.k < 1 ? a.R.a : a.R.b]).toEqual(['support', 'R']); expect(a.carry).toBe(0); } }
  });
  it('沒換彈也沒拉栓時雙手握槍', () => { for (const { spec: S } of ARSENAL) { const s = { ...state(S, 0, false), r: null }; expect(cycling(s)).toBe(false); const a = pose(s, newPose()); expect([a.L.a, a.R.a]).toEqual(['support', 'R']); } });
});
