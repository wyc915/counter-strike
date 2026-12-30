import { expect, test } from 'vitest';
import { AKM, GLOCK17, M4A1, MP5A3, DEAGLE, REM870, M249, M82A1 } from '../src/data/weapons';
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
  const sway = (n: number, down = 0) => { const r = new RecoilSpring(M4A1), ys: number[] = [], xs: number[] = []; let s = 7, out = 0; for (let i = 0; i < n * 18; i++) { if (i % 18 === 0) { s = s * 16807 % 2147483647; r.shot(.75, s / 2147483647); } r.update(1 / 240); if (down) out += r.pull(0, -down / 240)[1]; if (i % 18 === 17) { ys.push(r.y * 57.3); xs.push(r.x * 57.3); } } return { r, ys, xs, out }; };
  { const { r, ys, xs } = sway(30); for (let i = 5; i < 30; i += 5) expect(ys[i] - ys[i - 5]).toBeGreaterThan(1); expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1); for (let i = 0; i < 480; i++) r.update(1 / 240); expect(Math.abs(r.y)).toBeLessThan(1e-3); } // 連發持續上飄並左右晃，停火後回正
  { const { r, ys } = sway(30, .09); expect(ys[29]).toBeLessThan(sway(30).ys[29] * .6); for (let i = 0; i < 480; i++) r.update(1 / 240); expect(r.y).toBeGreaterThan(-1e-3); } // 壓槍抵銷上飄，停火不會壓過頭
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
test('Desert Eagle：7+1 發，打空掛機', () => {
  const w = new Weapon(DEAGLE); let n = 0; const e: string[] = [];
  for (let i = 0; i < 12; i++) { w.trigger(true); const x = run(w, .3); n += fires(x); e.push(...x); w.trigger(false); }
  expect(n).toBe(8); expect(e).toContain('boltLock');
});
test('Remington 870：逐發裝填，可中途停止並射擊', () => {
  const w = new Weapon(REM870); expect(w.rounds).toBe(7); w.mag = 2; w.startReload();
  expect(run(w, 1.7).filter(e => e === 'shell').length).toBe(2); expect(w.mag).toBe(4);
  w.trigger(true); w.trigger(false); expect(fires(run(w, .5))).toBe(0); expect(w.reload).toBeNull(); expect(w.mag).toBe(4); expect(w.reserve).toBe(28);
  w.mag = 0; w.chambered = false; w.startReload(); run(w, 6); expect(w.rounds).toBe(6); expect(w.chambered).toBe(true);
});
test('M249：開膛待擊沒有 +1，只有全自動，200 發', () => {
  const w = new Weapon(M249); expect(w.rounds).toBe(200); expect(w.mode).toBe('auto'); w.trigger(true);
  expect(fires(run(w, 20))).toBe(200); w.trigger(false); w.startReload(); run(w, 8); expect(w.rounds).toBe(200); expect(w.reserve).toBe(200);
});
test('M82A1：10+1 發，1000 m 存速仍為超音速', () => {
  expect(new Weapon(M82A1).rounds).toBe(11);
  const v = at(1000, M82A1.muzzleVelocity, M82A1.bcG7).speed; expect(v).toBeGreaterThan(450); expect(v).toBeLessThan(620);
});
test('槍枝選單：同種類由弱到強', async () => {
  const { gunPower } = await import('../src/data/monsters'), W = await import('../src/data/weapons'), { ARSENAL_SPECS } = await import('./specs');
  const row = (k: string) => ARSENAL_SPECS.filter(s => s.kind === k).sort((a, b) => gunPower(a) - gunPower(b)).map(s => s.id);
  expect(W.GUN_KINDS.flatMap(row)).toHaveLength(ARSENAL_SPECS.length);
  expect(row('手槍')).toEqual(['m10', 'glock17', 'deagle']); expect(row('突擊步槍')).toEqual(['groza', 'm4a1', 'aug', 'f2000', 'akm', 'scarl']);
  expect(row('狙擊步槍')).toEqual(['kar98k', 'awm', 'm82a1']); expect(row('機槍')).toEqual(['m249', 'mg3']); expect(row('衝鋒槍')).toEqual(['p90', 'mp5a3', 'vector']);
});
