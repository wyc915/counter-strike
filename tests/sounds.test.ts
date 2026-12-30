import { describe, expect, it } from 'vitest';
import index from '../src/assets/snd/guns.json';
import { take } from '../src/audio';
import { EJECT, MUZZLE } from '../src/fx';
import * as W from '../src/data/weapons';

const clips = index as unknown as Record<string, [number, number][]>;
const guns = Object.values(W).filter((v): v is W.WeaponSpec => typeof v === 'object' && 'caliber' in v);
describe('槍聲與開火特效', () => {
  it('每把槍都有槍聲、換彈動作聲、槍口焰與拋殼設定', () => {
    expect(guns.length).toBe(18);
    for (const g of guns) {
      expect(clips[take(g.id)?.[0] ?? '']?.length, g.id).toBeGreaterThan(1); expect(MUZZLE[g.id], g.id).toBeTruthy(); expect(clips[EJECT[g.id].snd], g.id).toBeTruthy();
      for (const a of ['seat', 'rackBack', 'rackGo', 'dry', 'mode', ...(g.shellReload && !g.clipReload ? ['index'] : ['release', 'drag', 'index', 'slap', 'bolt'])]) expect(take(`${g.id}.${a}`), `${g.id}.${a}`).toBeTruthy();
    }
  });
  it('音效片段依序排列、互不重疊，檔頭留給對齊脈衝', () => {
    let end = .09; for (const [k, l] of Object.entries(clips)) for (const [at, len] of l) { expect(at, k).toBeGreaterThan(end); end = at + len; }
  });
});
