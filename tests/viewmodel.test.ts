import { expect, test } from 'vitest';
import { AKM, DEAGLE, GLOCK17, M249, M4A1, M82A1, MP5A3, REM870 } from '../src/data/weapons';
import { act, curve, track } from '../src/viewmodel';

test.each([AKM, DEAGLE, GLOCK17, M249, M4A1, M82A1, MP5A3, REM870].filter(S => !S.shellReload).flatMap(S => [[S.name, S, true], [S.name, S, false]] as const))('%s 換彈分鏡：首尾歸位、時間遞增、無跳動（空倉 %#）', (_n, S, empty) => {
  const A = act(S, empty); for (const t of [0, 1]) for (const v of curve(A.gun, t)) expect(Math.abs(v)).toBeLessThan(1e-6);
  for (const K of [A.gun, A.L, A.R]) for (let i = 1; i < K.length; i++) expect(K[i][0]).toBeGreaterThan(K[i - 1][0]);
  expect(track(A.mag, 0)).toBe(0); expect(track(A.mag, 1)).toBe(0);
  let p = curve(A.gun, 0); for (let t = .005; t <= 1; t += .005) { const q = curve(A.gun, t); q.forEach((v, i) => expect(Math.abs(v - p[i])).toBeLessThan(i < 3 ? .02 : .12)); p = q; }
  expect(A.L[0][1]).toBe('support'); expect(A.L[A.L.length - 1][1]).toBe('support');
});
