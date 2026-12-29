import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodySwing, drive, swing } from '../src/batting';
import { STRIKE_AT, SWING } from '../src/core/melee';

const q = (v: readonly number[]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[3], v[4], v[5]));
const tip = (v: readonly number[]) => new THREE.Vector3(0, 0, -.7).applyQuaternion(q(v));

describe('揮棒動作', () => {
  for (const [name, f] of [['第一人稱', swing], ['隊友', bodySwing]] as const) {
    it(`${name}：頭尾是同一個預備姿勢`, () => { const a = f(0), b = f(1); a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6)); });
    it(`${name}：全程沒有瞬間翻轉`, () => { let most = 0; for (let i = 0; i < 400; i++) most = Math.max(most, q(f(i / 400)).angleTo(q(f((i + 1) / 400)))); expect(most).toBeLessThan(.12); });
    it(`${name}：由右往左揮，打中的瞬間棒頭在正前方`, () => { const at = STRIKE_AT / SWING; expect(tip(f(.24)).x).toBeGreaterThan(.4); expect(Math.abs(tip(f(at)).x)).toBeLessThan(.2); expect(tip(f(at)).z).toBeLessThan(-.6); expect(tip(f(.46)).x).toBeLessThan(-.5); });
  }
  it('髖部先轉、肩膀跟上，最後都轉到左邊', () => { const a = drive(0), m = drive(.22), e = drive(.5); expect((a.hip - m.hip) / (a.hip - e.hip)).toBeGreaterThan((a.twist - m.twist) / (a.twist - e.twist)); expect(e.twist).toBeLessThan(0); });
});
