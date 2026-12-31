import { describe, expect, it } from 'vitest';
import { makeCity, type PropKind } from '../src/core/city';
import { DIM } from '../src/core/dims';
import { MADE, SHOW } from '../src/core/fixtures';
import { gap } from '../src/core/town';
import { fixtures, shown } from '../src/world/fixtures';
const city = makeCity(), inside = (use: string) => city.sheds.filter(s => s.use === use).map(s => ({ s, props: city.props.filter(p => gap(s, p.x, p.z) < 0).map(p => p.kind), things: s.decor.map(d => d.n) }));
const span = (parts: [{ p: number[] }, string][]) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const [m] of parts) m.p.forEach((v, i) => { a[i % 3] = Math.min(a[i % 3], v); b[i % 3] = Math.max(b[i % 3], v); }); return { a, b }; };
describe('各場所的陳設', () => {
  const has = (use: string, kinds: PropKind[], things: string[] = []) => { const l = inside(use); expect(l.length, use).toBeGreaterThan(0); for (const q of l) { for (const k of kinds) expect(q.props, `${use} 少了 ${k}`).toContain(k); for (const t of things) expect(q.things, `${use} 少了 ${t}`).toContain(t); } return l; };
  it('教堂有祭壇、講臺、管風琴、長椅與避難鋪位', () => { const [c] = has('chapel', ['altar', 'pulpit', 'organ', 'font', 'statue', 'votive', 'cot', 'pewflip'], ['cross', 'banner', 'runner', 'candelabra', 'corkboard']); expect(c.props.filter(k => k === 'pew').length).toBeGreaterThanOrEqual(10); expect(c.props.filter(k => k === 'cot').length).toBeGreaterThanOrEqual(2); });
  it('穀倉有馬廄與乾草閣樓', () => { const [b] = has('barn', ['stall', 'loft', 'strut', 'bales', 'saddle', 'workbench'], ['ladderwall', 'straw', 'toolwall']); expect(b.props.filter(k => k === 'stall').length).toBeGreaterThanOrEqual(3); });
  it('鋸木廠有大鋸與原木', () => { has('mill', ['headrig', 'bandsaw', 'logs', 'workbench'], ['hoist', 'chips']); });
  it('四間獵屋各有床、火爐與桌子，陳設不同', () => { const l = has('cabin', ['roundtable', 'heater']); expect(l.length).toBe(4); for (const q of l) expect(q.props.some(k => k === 'bunk' || k === 'bedframe')).toBe(true); const own = ['bearskin', 'rods', 'mattress', 'wallmap']; expect(new Set(l.map(q => own.filter(n => q.things.includes(n)).join())).size).toBe(4); });
  it('廣播站有控制臺與機櫃', () => { has('hut', ['mixer', 'racks'], ['wallmap', 'transceiver']); });
  it('擺出來的東西都有模型', () => { for (const s of city.sheds) for (const d of s.decor) if (d.k === 'thing') expect(DIM[d.n!], d.n).toBeDefined(); else if (d.k === 'made') expect(SHOW[d.n!], d.n).toBeDefined(); });
  it('自建器物的外形與碰撞尺寸相符', () => { const G = fixtures(), over = new Set(['heater', 'mixer', 'loft', 'cot']); delete (G as Partial<typeof G>).strut; for (const [k, [hx, hz, h]] of Object.entries(MADE)) { if (!G[k as keyof typeof MADE]) continue; const { a, b } = span(G[k as keyof typeof MADE]); expect(Math.max(-a[0], b[0]), k).toBeLessThan(hx + .12); expect(Math.max(-a[2], b[2]), k).toBeLessThan(hz + .14); expect(a[1], k).toBeGreaterThan(-.6); if (!over.has(k)) { expect(b[1], k).toBeLessThan(h + .2); expect(b[1], k).toBeGreaterThan(h - .2); } } });
  it('裝飾都有外形，掛牆的不會插進牆裡', () => { const G = shown(); for (const [k, [w, , d]] of Object.entries(SHOW)) { expect(G[k], k).toBeDefined(); const { a, b } = span(G[k]); expect(b[0] - a[0], k).toBeLessThan(w + .35); if (d < .3) expect(a[2], k).toBeGreaterThan(-d / 2 - .06); } });
});
