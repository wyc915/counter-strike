import { describe, expect, it } from 'vitest';
// @ts-expect-error 專案未安裝 Node 型別，只有這裡需要讀檔
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { MONSTERS } from '../src/data/monsters';
import { BONES, TAIL, tailed } from '../src/actors/body';
import { Rig, animate, newMotion } from '../src/actors/rig';
import { LOOKS } from '../src/actors/monsters';
import { unpack } from '../src/actors/unpack';
import type { ModelInfo } from '../src/actors/imported';
const JSONS = import.meta.glob('../src/assets/ext/*.json', { eager: true, import: 'default' }) as Record<string, ModelInfo>;
/** 由外部轉入的怪物模型 */
describe('外部模型', () => {
  it.each(Object.keys(LOOKS).filter(k => LOOKS[k].model))('%s 骨架、權重與作者標示正確', async name => {
    const I = JSONS[`../src/assets/ext/${name}.json`], b = await unpack(I, new Uint8Array(readFileSync(`src/assets/ext/${name}.bin`)).buffer);
    expect([BONES.length, BONES.length - TAIL.length]).toContain(I.rest.length); const S = MONSTERS[name.replace(/\d$/, '') as 'spitter']; expect(S.credit).toBeTruthy(); if (name !== 'crawler' && name !== 'walker2') expect(I.height).toBeCloseTo(S.height, 2);
    for (const p of Object.values(I.parts)) { const n = p.pos[1] / 3, w = new Uint8Array(b, ...p.weight as [number, number]), s = new Uint8Array(b, ...p.bone as [number, number]), x = new Uint16Array(b, ...p.index as [number, number]); for (let i = 0; i < n; i++) expect(w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3]).toBe(255); expect(s.reduce((a, c) => Math.max(a, c), 0)).toBeLessThan(BONES.length); expect(x.reduce((a, c) => Math.max(a, c), 0)).toBeLessThan(n); }
  });
  it('攻擊：擊中瞬間手在身前、咬合在擊中之後，結束時回到原姿勢', () => {
    const rest = Array.from({ length: BONES.length }, () => new Vector3()); JSONS['../src/assets/ext/brute.json'].rest.forEach((v, i) => rest[i].fromArray(v)); const tip = tailed(JSONS['../src/assets/ext/brute.json'].tip.map(v => new Vector3().fromArray(v))), at = (n: string) => rest[BONES.indexOf(n)].clone();
    const A = { height: 2.2, eye: new Vector3(), rest, tip, at, end: (n: string) => tip[BONES.indexOf(n)].clone(), bite: -.16, gape: .2 };
    const pose = (attack: number, style: number) => { const r = new Rig(A); animate(r, { ...newMotion('stomp', .3), attack, style }); r.root.updateMatrixWorld(true); const p = (n: string) => r.sk.getBoneByName(n)!.getWorldPosition(new Vector3()); return { L: p('handL'), R: p('handR'), chest: p('chest'), foot: p('footL'), jaw: r.sk.getBoneByName('jaw')!.quaternion.x }; };
    for (const style of [0, 1, 2]) { const idle = pose(0, style), up = pose(.3, style), hit = pose(.44, style), end = pose(1, style); for (const s of ['L', 'R'] as const) if (style === 2 || (style === 0) === (s === 'R')) { expect(up[s].y).toBeGreaterThan(idle[s].y + .4); expect(hit[s].z - hit.chest.z).toBeGreaterThan(.45); expect(end[s].distanceTo(idle[s])).toBeLessThan(.01); } expect(up.jaw).toBeGreaterThan(idle.jaw + .1); expect(pose(.6, style).jaw).toBeLessThan(up.jaw - .1); }
  });
});
describe('手指', () => {
  it('左右手都往掌心彎', () => {
    const I = JSONS['../src/assets/ext/walker.json'], rest = tailed(I.rest.map(v => new Vector3().fromArray(v))), tip = tailed(I.tip.map(v => new Vector3().fromArray(v))), id = (n: string) => BONES.indexOf(n), r = new Rig({ height: 1.75, eye: new Vector3(), rest, tip, at: n => rest[id(n)].clone(), end: n => tip[id(n)].clone() });
    for (const s of ['L', 'R'] as const) for (const bend of ['curl', 'claw'] as const) {
      const h = rest[id(`hand${s}`)], d = rest[id(`f31${s}`)].clone().sub(h), palm = d.clone().cross(rest[id(`f21${s}`)].clone().sub(rest[id(`f51${s}`)])).multiplyScalar(s === 'L' ? 1 : -1).normalize();
      r.reset(); r[bend](s, 1); r.apply(); r.root.updateMatrixWorld(true); const p = (n: string) => r.sk.getBoneByName(n + s)!.getWorldPosition(new Vector3()); expect(p('f33').sub(p('f31')).dot(palm), s + bend).toBeGreaterThan(.004);
    }
  });
});
