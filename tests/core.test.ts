import { expect, test } from 'vitest';
import { AKM, GLOCK17, M4A1, MP5A3 } from '../src/data/weapons';
import { at, zeroAngle } from '../src/core/ballistics';
import { Weapon } from '../src/core/weapon';
import { RECOIL } from '../src/data/weapons';
import { climb, freeRecoil, RecoilSpring } from '../src/core/recoil';
const run = (w: Weapon, s: number, fps = 60) => { const e: string[] = []; for (let i = 0; i < Math.round(s * fps); i++) e.push(...w.update(1 / fps)); return e; };
const fires = (e: string[]) => e.filter(x => x === 'fire').length;

test('M855 存速落在合理範圍', () => {
  const v = (r: number) => at(r, M4A1.muzzleVelocity, M4A1.bcG7).speed;
  expect(v(100)).toBeGreaterThan(760); expect(v(100)).toBeLessThan(830);
  expect(v(300)).toBeGreaterThan(560); expect(v(300)).toBeLessThan(660);
  expect(v(500)).toBeGreaterThan(380); expect(v(500)).toBeLessThan(500);
});
test('300 m 歸零時約 25–50 m 首次穿過瞄準線', () => {
  const a = zeroAngle(300, .066, M4A1.muzzleVelocity, M4A1.bcG7);
  expect(at(300, M4A1.muzzleVelocity, M4A1.bcG7, a).y).toBeCloseTo(.066, 2);
  expect(at(15, M4A1.muzzleVelocity, M4A1.bcG7, a).y).toBeLessThan(.066);
  expect(at(50, M4A1.muzzleVelocity, M4A1.bcG7, a).y).toBeGreaterThan(.066);
});
test('半自動一扣一發；保險不擊發', () => {
  const w = new Weapon(M4A1); w.trigger(true); expect(fires(run(w, 1))).toBe(1);
  w.trigger(false); w.mode = 'safe'; w.trigger(true); expect(fires(run(w, 1))).toBe(0);
});
test.each([30, 60, 144])('全自動在 %i fps 下維持 800 rpm', fps => {
  const w = new Weapon(M4A1); w.mode = 'auto'; w.trigger(true);
  const n = fires(run(w, 1.5, fps)); expect(n).toBeGreaterThanOrEqual(20); expect(n).toBeLessThanOrEqual(21);
});
test('30+1 發打完後空倉掛機，空倉換彈 30，戰術換彈 30+1', () => {
  const w = new Weapon(M4A1); w.mode = 'auto'; w.trigger(true);
  const e = run(w, 5); expect(fires(e)).toBe(31); expect(e).toContain('boltLock'); expect(w.boltLocked).toBe(true);
  w.trigger(false); w.startReload(); run(w, 3); expect(w.rounds).toBe(30); expect(w.reserve).toBe(120);
  w.mode = 'semi'; w.trigger(true); run(w, .2); w.trigger(false); w.startReload(); run(w, 3); expect(w.rounds).toBe(31);
});
test('換彈中不能射擊，備彈用盡不能換彈', () => {
  const w = new Weapon(M4A1, 5); w.trigger(true); run(w, .1); w.trigger(false);
  w.startReload(); w.trigger(true); expect(fires(run(w, 1))).toBe(0);
  w.reserve = 0; w.trigger(false); run(w, 3); w.mag = 3; expect(w.startReload()).toEqual([]);
});
test('後座能量依性能區分，順序符合現實', () => {
  const e = (n: string) => freeRecoil(RECOIL[n]).energy;
  expect(e('M4A1')).toBeGreaterThan(4); expect(e('M4A1')).toBeLessThan(7);
  const order = ['MP5A3', 'M4A1', 'AKM', 'Desert Eagle', 'Remington 870', 'M82A1'];
  for (let i = 1; i < order.length; i++) expect(e(order[i])).toBeGreaterThan(e(order[i - 1]));
  expect(e('M249')).toBeLessThan(e('M4A1'));
});
test('連射累積上揚，停火後回正，且不受幀率影響', () => {
  expect(climb(M4A1, 5)).toBeGreaterThan(climb(M4A1, 1) * 1.3);
  const peak = (fps: number) => { const r = new RecoilSpring(M4A1); r.shot(1, .5); let m = 0; for (let i = 0; i < fps * 2; i++) { r.update(1 / fps); m = Math.max(m, r.y); } expect(Math.abs(r.y)).toBeLessThan(1e-4); return m; };
  expect(peak(30) / peak(144)).toBeGreaterThan(.93);
});
test('Glock 17：只有單發，17+1 發，50 m 存速合理', () => {
  const w = new Weapon(GLOCK17); w.trigger(true); expect(fires(run(w, 1))).toBe(1); w.cycleMode(); expect(w.mode).toBe('semi');
  const v = at(50, GLOCK17.muzzleVelocity, GLOCK17.bcG7).speed; expect(v).toBeGreaterThan(325); expect(v).toBeLessThan(355);
  expect(new Weapon(GLOCK17).rounds).toBe(18);
});
test('AKM：600 rpm，比 M4A1 上揚大、存速低', () => {
  const w = new Weapon(AKM); w.mode = 'auto'; w.trigger(true); const n = fires(run(w, .95)); expect(n).toBe(10);
  expect(climb(AKM, 1)).toBeGreaterThan(climb(M4A1, 1) * 1.3); expect(climb(AKM, 5)).toBeGreaterThan(climb(M4A1, 5));
  const v = at(300, AKM.muzzleVelocity, AKM.bcG7).speed; expect(v).toBeGreaterThan(410); expect(v).toBeLessThan(490);
});
test('MP5A3：打空不掛機，後座與上揚低於步槍', () => {
  const w = new Weapon(MP5A3); w.mode = 'auto'; w.trigger(true); expect(fires(run(w, 5))).toBe(31);
  expect(climb(MP5A3, 5)).toBeLessThan(climb(M4A1, 5)); expect(freeRecoil(MP5A3).energy).toBeLessThan(2.5);
  const v = at(100, MP5A3.muzzleVelocity, MP5A3.bcG7).speed; expect(v).toBeGreaterThan(300); expect(v).toBeLessThan(350);
});
