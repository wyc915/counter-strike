import paperUrl from '../assets/ui/paper.webp';
import { type City, CITY_X, CITY_Z, HALF_X, HALF_Z, ROAD, ROADS_X, ROADS_Z, rng } from '../core/city';
import { HILL, river, WAYS } from '../core/land';
import type { ZoneNow } from '../core/zone';
/** 手繪地圖每公尺的像素與紙張留白 */
const K = 4, PAD = 74, W = Math.round(HALF_X * 2 * K + PAD * 2), H = Math.round(HALF_Z * 2 * K + PAD * 2), INK = '#2a2117', RED = '#b0210f', BLUE = '#1f3f86';
const X = (x: number) => (x + HALF_X) * K + PAD, Y = (z: number) => (z + HALF_Z) * K + PAD, $ = (id: string) => document.getElementById(id)!;
export interface Mark { x: number; z: number; name: string; down: boolean }
export interface MapState { me: { x: number; z: number; yaw: number }; mates: Mark[]; zone: ZoneNow | null }

/** 破舊的手繪地圖：只憑印象畫出部分街道與房屋，還有污漬蓋住，刻意看不出完整布局。逃生點不會出現在上面 */
function sketch(c: CanvasRenderingContext2D, city: City, paper: HTMLImageElement | null) {
  const R = rng(90210), j = (a: number) => (R() - .5) * 2 * a; c.clearRect(0, 0, W, H); if (paper) c.drawImage(paper, 0, 0, W, H); else { c.fillStyle = '#b8a67d'; c.fillRect(20, 20, W - 40, H - 40); }
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = INK;
  /** 炭筆線：抖動、深淺不一，偶爾重描一次 */
  const line = (x0: number, y0: number, x1: number, y1: number, w = 2.4, a = .7) => { for (let n = R() < .35 ? 2 : 1; n--;) { c.globalAlpha = a * (.55 + R() * .45); c.lineWidth = w * (.6 + R() * .7); c.beginPath(); c.moveTo(x0 + j(4), y0 + j(4)); c.quadraticCurveTo((x0 + x1) / 2 + j(7), (y0 + y1) / 2 + j(7), x1 + j(5), y1 + j(5)); c.stroke(); } };
  for (const [list, half, v] of [[ROADS_X, CITY_Z + 14, true], [ROADS_Z, CITY_X + 14, false]] as const) for (const r of list) for (const s of [-1, 1]) for (let t = -half; t < half; t += 13) { if (R() < .52) continue; const o = r + s * ROAD, e = Math.min(half, t + 9 + R() * 7); if (v) line(X(o), Y(t), X(o), Y(e)); else line(X(t), Y(o), X(e), Y(o)); }
  for (const b of city.buildings) { if (R() < .5) continue; const q: [number, number][] = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]].map(([x, z]) => [X(x + j(1)), Y(z + j(1))]), skip = Math.floor(R() * 6); for (let i = 0; i < 4; i++) if (i !== skip) line(...q[i], ...q[(i + 1) % 4], 2.8, .75);
    if (R() < .4) for (let y = q[0][1] + 8; y < q[2][1] - 4; y += 11 + R() * 6) line(q[0][0] + 5, y + 7, q[1][0] - 5, y - 7, 1.4, .3); }
  // 城外：道路、河、山、林地與零星房舍，一樣只記得大概
  for (const w of WAYS) for (let k = 1; k < w.pts.length; k++) { const [ax, az] = w.pts[k - 1], [bx, bz] = w.pts[k], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 13)), ox = -(bz - az) / l * w.w, oz = (bx - ax) / l * w.w; for (let i = 0; i < n; i++) { const p = (u: number, s: number): [number, number] => [X(ax + (bx - ax) * u / n + ox * s), Y(az + (bz - az) * u / n + oz * s)]; if (w.dirt) { if (R() < .72) line(...p(i, 0), ...p(i + .7, 0), 2.6, .6); } else for (const s of [-1, 1]) if (R() < .55) line(...p(i, s), ...p(i + .85, s)); } }
  c.strokeStyle = '#33465e'; for (const s of [-10, 10]) for (let z = -HALF_Z; z < HALF_Z - 6; z += 11) if (R() < .84) line(X(river(z) + s), Y(z), X(river(z + 11) + s), Y(z + 11), 3.4, .8); for (let z = -HALF_Z + 8; z < HALF_Z - 8; z += 17) { const x = river(z) + j(4); line(X(x - 4), Y(z), X(x + 4), Y(z + 1), 1.8, .5); } c.strokeStyle = INK;
  for (const r of [17, 30, 43]) for (let a = 0; a < 6.28; a += .5) if (R() < .7) line(X(HILL.x + Math.cos(a) * r), Y(HILL.z + Math.sin(a) * r), X(HILL.x + Math.cos(a + .42) * r), Y(HILL.z + Math.sin(a + .42) * r), 2, .5); line(X(HILL.x), Y(HILL.z) + 14, X(HILL.x), Y(HILL.z) - 22, 3.4, .9); line(X(HILL.x) - 12, Y(HILL.z) + 14, X(HILL.x), Y(HILL.z) - 16, 2.4, .8); line(X(HILL.x) + 12, Y(HILL.z) + 14, X(HILL.x), Y(HILL.z) - 16, 2.4, .8);
  city.trees.forEach((t, i) => { if (i % 6) return; const x = X(t.x), y = Y(t.z), s = 9 + R() * 5; if (t.kind === 'pine') { line(x, y - s, x - s * .6, y + s * .5, 1.8, .55); line(x, y - s, x + s * .6, y + s * .5, 1.8, .55); } else line(x - s * .5, y, x + s * .5, y - 3, 3.4, .4); });
  for (const s of city.sheds) { if (R() < .3) continue; const x = X(s.x), y = Y(s.z), w = s.w * K / 2, d = s.d * K / 2; line(x - w, y - d, x + w, y - d, 2.6, .7); line(x + w, y - d, x + w, y + d, 2.6, .7); line(x + w, y + d, x - w, y + d, 2.6, .7); line(x - w, y + d, x - w, y - d, 2.6, .7); }
  for (const [x0, x1, z0, z1] of city.fields) for (let z = z0 + 4; z < z1; z += 9) if (R() < .75) line(X(x0 + 2), Y(z), X(x1 - 2), Y(z + 2), 1.6, .4);
  c.globalAlpha = .7; c.font = '700 44px Iansui,"Noto Sans TC",sans-serif'; for (const [x, z] of [[-54, 58], [52, -62], [6, 4], [177, 160], [-60, -190], [176, 40]]) { c.save(); c.translate(X(x), Y(z)); c.rotate(j(.4)); c.fillText('？', -20, 16); c.restore(); }
  for (const [x, z] of [[-56, -8], [30, 66], [128, 20], [-150, 60]]) { line(X(x - 9), Y(z - 8), X(x + 9), Y(z + 8), 4, .6); line(X(x + 9), Y(z - 9), X(x - 8), Y(z + 9), 4, .6); }
  // 水漬與磨掉的地方蓋住部分線條
  for (let i = 0; i < 34; i++) { const x = PAD + R() * (W - PAD * 2), y = PAD + R() * (H - PAD * 2), r = 50 + R() * 100, wear = i % 2, k = wear ? '184,166,125' : '92,62,28'; c.globalAlpha = 1; c.globalCompositeOperation = 'source-atop';
    for (let n = 0; n < 6; n++) { const q = r * (.35 + R() * .45), g = c.createRadialGradient(0, 0, 0, 0, 0, q); g.addColorStop(0, `rgba(${k},${wear ? .72 : .17})`); g.addColorStop(.7, `rgba(${k},${wear ? .42 : .13})`); g.addColorStop(1, `rgba(${k},0)`); c.save(); c.translate(x + j(r * .6), y + j(r * .6)); c.rotate(R() * 3); c.scale(1, .45 + R() * .5); c.fillStyle = g; c.fillRect(-q, -q, q * 2, q * 2); c.restore(); } } // 幾片大小不一的痕跡疊在一起，輪廓才不會是正圓
  for (const u of [.34, .67]) { c.globalAlpha = .28; c.fillStyle = '#1d150b'; c.fillRect(W * u, 0, 2, H); c.fillRect(0, H * u, W, 2); c.globalAlpha = .3; c.fillStyle = '#efe3c0'; c.fillRect(W * u + 2, 0, 3, H); c.fillRect(0, H * u + 2, W, 3); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
/** 左上角小地圖，以及按 M 展開的大地圖；上方一律為北 */
export class MapView {
  private base = document.createElement('canvas'); private mini = $('mini') as HTMLCanvasElement; private big = $('bigmap') as HTMLCanvasElement; private t = 0; open = false;
  constructor(city: City) { this.base.width = this.big.width = W; this.base.height = this.big.height = H; const c = this.base.getContext('2d')!; sketch(c, city, null); const p = new Image(); p.onload = () => { sketch(c, city, p); }; p.src = paperUrl; }
  toggle(on = !this.open) { this.open = on; this.big.hidden = !on; this.t = 0; }
  update(dt: number, s: MapState) { if ((this.t -= dt) > 0) return; this.t = 1 / 20;
    { const n = this.mini.width, k = 1.08, c = this.mini.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#15110b'; c.fillRect(0, 0, n, n); c.setTransform(k, 0, 0, k, n / 2 - X(s.me.x) * k, n / 2 - Y(s.me.z) * k); c.drawImage(this.base, 0, 0); this.marks(c, s, 1.5, false); }
    if (this.open) { const c = this.big.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.drawImage(this.base, 0, 0); this.marks(c, s, 1.25, true); }
  }
  private marks(c: CanvasRenderingContext2D, s: MapState, k: number, names: boolean) {
    const Z = s.zone; c.save(); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = BLUE; if (Z) { c.globalAlpha = .9; c.lineWidth = 5 * k; if (Z.now.r > 0) { c.beginPath(); c.arc(X(Z.now.x), Y(Z.now.z), Z.now.r * K, 0, 7); c.stroke(); } c.lineWidth = 3 * k; c.setLineDash([12 * k, 9 * k]); c.beginPath(); c.arc(X(Z.next.x), Y(Z.next.z), Math.max(Z.next.r * K, 7), 0, 7); c.stroke(); } c.restore();
    c.font = `700 ${27 * k}px Iansui,"Noto Sans TC",sans-serif`; c.textAlign = 'center'; for (const m of s.mates) { c.strokeStyle = c.fillStyle = m.down ? RED : BLUE; c.lineWidth = 3.4 * k; const x = X(m.x), y = Y(m.z), r = 6 * k; c.beginPath(); if (m.down) { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); } else { c.arc(x, y, r, 0, 7); c.fill(); } if (names) c.fillText(m.name, x, y - 12 * k); }
    c.save(); c.translate(X(s.me.x), Y(s.me.z)); c.rotate(-s.me.yaw); c.scale(k, k); c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.fillStyle = RED; c.strokeStyle = '#f0e4c4'; c.lineWidth = 2.5; c.stroke(); c.fill(); c.restore();
  }
}
