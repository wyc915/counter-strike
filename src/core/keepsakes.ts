/** 各處後來補上的擺設：吊燈、雕花邊桌、雕像、投影布幕、咖啡推車等。自成一組亂數，排在原本的陳設之後，不影響既有擺設 */
import type { PropKind } from './city';
import { DIM } from './dims';
import type { Tools } from './venues';
import { depot } from './venues';
import type { Shed } from './wild';
const H = Math.PI / 2;
/** 屋外貼著外牆放；kind 為 null 時只放小東西（名稱為 n） */
export type Outer = (kind: PropKind | null, n: string, side: number, t: number, off?: number, on?: boolean, reach?: number) => boolean;
/** 吊在天花板的燈：掛在原本燈泡的位置，畫面那邊會換掉原來的燈罩 */
export const CHANDELIER = 'chandelier';
export function keepsakes(s: Shed, { f, hw, hd, F, B, side, at, wall, stand, thing, bare }: Tools, outer: Outer, size: Record<PropKind, [number, number, number, number?]>, E: () => number) {
  /** 新家具底下原本散落的紙箱、瓶罐收掉 */
  const tidy = (kind: PropKind, p: readonly [number, number], turned: boolean) => { const [a, b] = size[kind], x = (turned ? b : a) + .25, z = (turned ? a : b) + .25; s.decor = s.decor.filter(d => !(['carton', 'tin', 'jug', 'bag'].includes(d.k) && Math.abs(d.u - p[0]) < x && Math.abs(d.v - p[1]) < z)); };
  /** 會碰到已經放好的小東西或牆上的畫 */ const clash = (kind: PropKind, u: number, v: number, turned: boolean) => { const [a, b, h] = size[kind], x = turned ? b : a, z = turned ? a : b; return s.decor.some(d => { const q = d.k === 'thing' && DIM[d.n!]; if (!q || (d.y ?? 0) > h) return false; const r = Math.max(q[0], q[2]) / 2 + .03; return Math.abs(d.u - u) < x + r && Math.abs(d.v - v) < z + r; }); };
  const lean = (kind: PropKind, e: number, t: number, reach = 2, line?: number) => { const p = wall(kind, e, t, line, reach); if (p) tidy(kind, p, e % 2 === 1); return p; }, spot = (kind: PropKind, yaw: number, l: readonly (readonly [number, number])[]) => { const p = l.find(([u, v]) => !clash(kind, u, v, Math.abs(Math.sin(yaw)) > .5) && at(kind, u, v, yaw)); if (p) tidy(kind, p, Math.abs(Math.sin(yaw)) > .5); return p; };
  /** 在一塊範圍裡找得到空位就放，從遠離中央的地方找起 */ const seek = (kind: PropKind, u0: number, u1: number, v0: number, v1: number) => { const l: [number, number][] = []; for (let u = u0; u <= u1; u += .3) for (let v = v0; v <= v1; v += .3) l.push([u, v]); const c = [(u0 + u1) / 2, (v0 + v1) / 2]; l.sort((a, b) => Math.hypot(b[0] - c[0], b[1] - c[1]) - Math.hypot(a[0] - c[0], a[1] - c[1])); return spot(kind, 0, l) ?? spot(kind, H, l); };
  const lamp = (u: number, v: number, w: number) => s.decor.push({ k: 'thing', n: CHANDELIER, u, v, yaw: E() * H, w, d: 1, y: s.h - .06 - DIM[CHANDELIER][1] * w, lean: 0 });
  // 掃把旁邊的畚箕
  for (const d of s.decor.filter(q => q.n === 'broom')) { const gaps = [hd - d.v, hw - d.u, hd + d.v, hw + d.u], e = gaps.indexOf(Math.min(...gaps)); if (gaps[e] < .6 && E() < .75) stand('dustpan', e, (e % 2 ? d.v : d.u) + .38, undefined, .6); }
  if (s.kind === 'house') {
    if (E() < .3) lamp(0, f * hd * .42, .8); if (E() < .3) { const S = side(E() < .5 ? 1 : -1); void (lean('console', F, (E() * 2 - 1) * hw * .6, 2.4) ?? lean('console', S, f * hd * .5, 1.6)); }
    if (E() < .24) outer(null, 'cat', F, (E() * 2 - 1) * hw * .8); for (let k = 0; k < 2; k++) if (E() < .3) outer(null, 'lawnchair', B, (E() * 2 - 1) * hw * .8, .25);
    /* 水槽邊修到一半的管鉗 */ if (E() < .2) stand('wrench', B, (E() * 2 - 1) * hw * .7, undefined, 2);
  } else if (s.kind === 'motel') { for (let k = 0; k < 6; k++) if (E() < .65) outer(null, 'lawnchair', F, (k - 2.5) * s.w / 6 - .9, .12, false, 2.4); }
  else if (s.use === 'chapel') for (const e of [-1, 1]) thing('candle', e * .58, -f * 7.6, 0, .985);
  else if (s.use === 'farm') outer(null, 'lawnchair', F, hw * .5, .25);
  else if (s.use === 'dock') stand('wrench', 1, 1.6, undefined, 2);
  else if (s.use === 'hut') { const p = lean('foldtable', 0, .4, 1.6) ?? lean('foldtable', 3, .6, 1.6) ?? lean('foldtable', 2, 1.4, 1.6); if (p) thing('scope', p[0], p[1], p[0] < -hw + .7 ? H : p[1] > 0 ? Math.PI : 0, .44); }
  else if (s.use === 'mill') stand('win_p', 0, 2.6, undefined, 3);
  else if (s.use === 'ware') { const u = depot(s);
    if (u === 'shelter') spot('coffeecart', 0, [[2.4, f * 11.6], [-2.6, f * 11.4], [2.6, f * 9], [-2.6, f * 9], [0, f * 11], [2.6, 0], [-2.6, 0]]);
    else if (u === 'yard') for (let k = 0; k < 4; k++) stand('win_p', k % 2 ? 1 : 3, (E() * 2 - 1) * hd * .7, undefined, 5); }
  else if (s.trade === 'hardware') { for (const e of [1, 3]) stand('win_p', e, -f * hd * .6, undefined, 5); stand('wrench', side(1), f * 1, undefined, 4); }
  else if (s.trade === 'garage') { for (const e of [1, 3]) stand('wrench', e, f * 2, undefined, 4); }
  else if (s.trade === 'laundry') stand('wrench', B, 2, undefined, 3);
  else if (s.trade === 'hall') { // 大廳：兩盞吊燈、展示臺上的雕像、邊桌與咖啡推車
    lamp(-4.4, 3.4, 1); lamp(4.6, 3.6, 1); lean('bust', 3, 4.6, 1.2) ?? lean('bust', 3, 2, 1.2); lean('horsehead', 1, 4.6, 1.6) ?? lean('horsehead', 1, 2, 1.2); lean('console', 2, 2.2, 1.2, hd + .2 < 0 ? 0 : -.71) ?? lean('console', 0, 4.8, 3) ?? lean('console', 0, -5, 3); seek('coffeecart', -hw + 1, hw - 1, 1.3, hd - .8); }
  else if (s.trade === 'school') { // 教室後排架著布幕與放映機；圖書室有雕像，實驗室有舊儀器
    const rooms = [[-13.1, -4.4, 1.7, 7.0], [-22.3, -13.9, 1.7, 7.0], [-22.3, -9.5, -6.9, -1.6], [-4.1, 4.6, -6.9, -1.6]] as const; /* 先試放映機在教室後半、布幕在黑板這一側，擠不下才反過來 */ for (const r of [...rooms.map(q => [(q[0] + q[1]) / 2, ...q.slice(1), q[0]]), ...rooms.map(q => [...q, q[0]])]) { const cart = seek('avcart', r[0], r[1], r[2], r[3]); if (!cart) continue; /* 布幕離放映機 1.8 到 4.5 m，周圍要空 */ let best: [number, number] | null = null, far = 0; for (let u = r[4] + .5; u < r[1] - .4; u += .25) for (let v = r[2] + .3; v < r[3] - .4; v += .25) { const d = Math.hypot(u - cart[0], v - cart[1]); if (d > 1.8 && d < 4.5 && d > far && bare(u, v, .42) && !s.decor.some(q => q.k === 'thing' && (q.y ?? 0) < 1.9 && Math.hypot(q.u - u, q.v - v) < .75)) { best = [u, v]; far = d; } } if (best) { const a = Math.atan2(cart[0] - best[0], cart[1] - best[1]); thing('screen', best[0], best[1], a); thing('film', cart[0], cart[1], a + Math.PI, .862); } break; }
    lean('bust', 2, 13.6, 2, -1.29) ?? seek('bust', 10.9, 20.4, 1.7, 7.0); lean('horsehead', 0, 12.2, 2.4) ?? seek('horsehead', 10.9, 20.4, 1.7, 7.0) ?? seek('horsehead', -3.5, 3.5, 1.7, 7);
    const q = s.decor.find(d => d.n === 'microscope' && d.u > 9) ?? s.decor.find(d => d.n === 'microscope'); if (q) thing('scope', q.u + .62, q.v, .3, .9); }
}
