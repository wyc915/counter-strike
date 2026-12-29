import { describe, expect, it } from 'vitest';
import index from '../src/assets/snd/beasts.json';
import { LOOKS } from '../src/actors/monsters';
import { voiceOf } from '../src/data/monsters';
import type { Monster } from '../src/core/sim';
import { Creatures, type View } from '../src/world/creatures';

const clips = index as unknown as Record<string, [number, number][]>;
const VOICES = [...new Set(Object.keys(LOOKS).map(voiceOf))];
describe('怪物叫聲', () => {
  it('每種外觀的五種情緒都有兩段以上錄音，且各段不重疊', () => {
    for (const who of VOICES) for (const mood of ['idle', 'alert', 'attack', 'hurt', 'die']) { const v = clips[`${who}.${mood}`]; expect(v?.length, `${who}.${mood}`).toBeGreaterThanOrEqual(2); for (const [, l] of v) expect(l).toBeGreaterThan(.15); }
    const all = Object.values(clips).flat().sort((a, b) => a[0] - b[0]); for (let i = 1; i < all.length; i++) expect(all[i][0]).toBeGreaterThan(all[i - 1][0] + all[i - 1][1]);
  });
  it('中彈的叫聲比倒下短，體型越大叫聲越長', () => {
    const mean = (k: string) => clips[k].reduce((s, q) => s + q[1], 0) / clips[k].length;
    for (const who of VOICES) expect(mean(`${who}.hurt`), who).toBeLessThan(mean(`${who}.die`));
    expect(mean('tyrant.alert')).toBeGreaterThan(mean('brute.alert')); expect(mean('brute.alert')).toBeGreaterThan(mean('runner.alert'));
  });
  it('閒晃、出手、中彈、倒下各在對的時機出聲，一次動作只叫一次', () => {
    const said: string[] = [], me = { onVoice: (_: string, m: string) => said.push(m) }, v = { look: 'walker', said: 'idle', ouch: 9, quiet: 3, sore: 0, x: 0, z: 0 } as unknown as View, q = { type: 'walker', state: 'idle', hitT: 9, t: 0, gone: 0, style: 0 } as Monster;
    const speak = (Creatures.prototype as unknown as { speak: (v: View, q: Monster, dt: number, d: number) => void }).speak, run = (s: number, d = 5) => { said.length = 0; for (let i = 0; i < s * 60; i++) { q.t += 1 / 60; q.hitT += 1 / 60; speak.call(me, v, q, 1 / 60, d); } return said.join(); };
    expect(run(2.9)).toBe(''); expect(run(.3)).toBe('idle'); v.quiet = 1; expect(run(2, 50)).toBe('');
    q.state = 'attack'; q.t = 0; expect(run(1)).toBe('attack'); q.state = 'chase'; expect(run(1)).toBe('');
    q.hitT = 0; expect(run(.2)).toBe('hurt'); q.hitT = 0; expect(run(.2)).toBe(''); run(1); q.hitT = 0; expect(run(.2)).toBe('hurt');
    q.state = 'dead'; q.t = 0; expect(run(3)).toBe('die,fall');
  });
});
