import { AREAS, gap, GREEN, LOTS, type Rect, type Street, STREETS, TRACKS, type V2, within } from './town';
/** 整張地圖的地形：鎮上是平的，鎮外有起伏、一座山丘與一條河。純函式，判定與畫面共用。單位 m */
/** 鎮上平地的半長，以及整張地圖半長 */
export const HALF_X = 200, HALF_Z = 220, EDGE_X = 105, EDGE_Z = 114, ROAD = 5, WALK = 3, KERB = .14;
/** 所有道路：柏油街道與土路 */
export const WAYS: Street[] = [...STREETS, ...TRACKS];
/** 整平的基地：中心、半長 */
export const PADS: [number, number, number, number][] = [[152, 2, 46, 104], [0, 165, 106, 50], [152, 164, 46, 54], [-122, 168, 15, 48], [-117, 2, 12, 17], [72, -186, 25, 20], [-176, -176, 13, 13], [-62, -148, 9, 8], [-186, 100, 8, 8], [-182, 2, 9, 10]];
export const HILL = { x: 152, z: -168, h: 13.5 }, FORDS = [-150, 110], BRIDGES = [-30, 30], WATER = -.55;
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number) => { let a = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; a = Math.imul(a ^ a >>> 13, 1274126177); return ((a ^ a >>> 16) >>> 0) / 4294967296; };
/** 平滑雜訊 0–1 */
export function noise(x: number, z: number) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; }
/** 河道中心線 */
export const river = (z: number) => -148 + 8 * Math.sin(z / 34) - 30 * ss(60, 130, z);
const inCity = (x: number, z: number) => Math.abs(x) < EDGE_X && Math.abs(z) < EDGE_Z;
/** 鎮公所街廓：廣場草皮一路鋪到四周街邊的人行道 */
export const PLAZA: V2[] = [[9, -26], [70, -18], [64, 32], [5, 42]];
/** 距離表，1 m 一格：道路表記到路緣的距離（負值在路面上），最遠 12 m */
const GW = HALF_X * 2 + 1, GH = HALF_Z * 2 + 1, FAR = 12;
const span = (t: Float32Array, x0: number, x1: number, z0: number, z1: number, f: (x: number, z: number) => number) => { for (let j = Math.max(0, Math.floor(z0 + HALF_Z)); j <= Math.min(GH - 1, z1 + HALF_Z); j++) for (let i = Math.max(0, Math.floor(x0 + HALF_X)); i <= Math.min(GW - 1, x1 + HALF_X); i++) { const d = f(i - HALF_X, j - HALF_Z); if (d < t[j * GW + i]) t[j * GW + i] = d; } };
const roads = (dirt: boolean) => { const t = new Float32Array(GW * GH).fill(FAR); for (const w of WAYS) if (w.dirt === dirt) for (let k = 0; k < w.pts.length - 1; k++) { const [ax, az] = w.pts[k], [bx, bz] = w.pts[k + 1], r = w.w + FAR, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1; span(t, Math.min(ax, bx) - r, Math.max(ax, bx) + r, Math.min(az, bz) - r, Math.max(az, bz) + r, (x, z) => { const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * u, z - az - dz * u) - w.w; }); } return t; };
const rects = (q: Rect[], far: number, t = new Float32Array(GW * GH).fill(far)) => { for (const a of q) { const r = Math.hypot(a.w, a.d) / 2 + far; span(t, a.x - r, a.x + r, a.z - r, a.z + r, (x, z) => gap(a, x, z)); } return t; };
const TAR = rects(AREAS.filter(a => a.kind !== 'waste'), FAR, roads(false)), DIRT = roads(true), LOT = rects([...LOTS, ...AREAS], 14), MAIN = rects(LOTS.filter(l => l.kind === 'shop' || l.kind === 'hall' || l.kind === 'sheriff'), 20); span(MAIN, 2, 74, -28, 42, (x, z) => within(PLAZA, x, z) ? 0 : 20);
const look = (t: Float32Array, x: number, z: number) => { const u = Math.max(0, Math.min(GW - 1.001, x + HALF_X)), v = Math.max(0, Math.min(GH - 1.001, z + HALF_Z)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * GW + i; return (t[k] * (1 - a) + t[k + 1] * a) * (1 - b) + (t[k + GW] * (1 - a) + t[k + GW + 1] * a) * b; };
/** 到最近柏油路（含停車場）、土路邊緣的距離，以及到最近房舍或場地的距離（最遠 14） */
export const tar = (x: number, z: number) => look(TAR, x, z), dirt = (x: number, z: number) => look(DIRT, x, z), lot = (x: number, z: number) => look(LOT, x, z);
/** 鎮中心程度 0–1：有路緣與人行道的範圍 */
export const core = (x: number, z: number) => Math.abs(x) > EDGE_X + 14 || Math.abs(z) > EDGE_Z ? 0 : 1 - ss(10, 16, look(MAIN, x, z));
const onBridge = (x: number, z: number) => BRIDGES.some(b => Math.abs(z - b) < ROAD + .4) && Math.abs(x - river(z)) < 15;
// 熱路徑只用常數：很少執行到的物件欄位會讓 V8 反覆退回未最佳化的版本，慢上好幾倍
const HX = HILL.x, HZ = HILL.z, HH = HILL.h;
const len = (a: number, b: number) => Math.sqrt(a * a + b * b), out0 = (v: number) => v > 0 ? v : 0;
const pads = (x: number, z: number) => { let m = 1; for (let i = 0; i < PADS.length && m > 0; i++) { const p = PADS[i]; m *= ss(0, 9, len(out0(Math.abs(x - p[0]) - p[2]), out0(Math.abs(z - p[1]) - p[3]))); } return m; };
const rolling = (x: number, z: number, t: number) => { const m = ss(0, 14, len(out0(Math.abs(x) - EDGE_X), out0(Math.abs(z) - EDGE_Z))) * ss(0, 7, tar(x, z)) * ss(11, 24, t) * pads(x, z); return m > 0 ? ((noise(x / 27, z / 27) - .5) * 2.6 + (noise(x / 9 + 40, z / 9) - .5) * .55) * (m * ss(1, 9, lot(x, z))) : 0; };
const mound = (x: number, z: number, r: number) => HH * (1 - ss(9, 50, r + (noise(x / 14, z / 14) - .5) * 7 * ss(10, 20, r)));
/** 河床：由岸邊緩緩加深，河心水深 0.88 m（及腰），兩處淺灘 0.24 m；岸線有凹有凸 */
const channel = (z: number, t: number, right: boolean) => { let k = 1; const bay = t > 5.6 ? 2.2 * noise(z / 7.3, right ? 5.3 : 41.7) + .7 * noise(z / 2.7, right ? 77.1 : 12.9) : 0; for (let i = 0; i < FORDS.length; i++) k -= .448 * Math.exp(-(((z - FORDS[i]) / 8) ** 2)); return 1.43 * k * (1 - ss(5.6, 13.2 - bay, t)); };
/** 城外地面起伏；bed 為真時連橋下的河床也算進去（畫地形用） */
export function relief(x: number, z: number, bed = false) {
  if (inCity(x, z)) return 0; const t = Math.abs(x - river(z)); if (!bed && t < 15 && onBridge(x, z)) return 0;
  const r = len(x - HX, z - HZ); return rolling(x, z, t) + (r < 56 ? mound(x, z, r) : 0) - (t < 13.2 ? channel(z, t, x > river(z)) : 0);
}
/** 不含路緣的地形高度 */
export const base = (x: number, z: number) => relief(x, z);
/** 河心一帶：不擺東西、不長植物 */
export const deep = (x: number, z: number) => x < -EDGE_X && Math.abs(x - river(z)) < 9 && relief(x, z) < WATER - .79;
/** 腳底在水面下多深；y 為離地形的高度，站在橋上或碼頭上為 0 */
export const depth = (x: number, z: number, y = 0) => x < -EDGE_X && Math.abs(x - river(z)) < 13 ? Math.max(0, WATER - relief(x, z) - y) : 0;
/** 涉水的速度倍率：腳踝以下不受影響，水過膝後減半 */
export const drag = (d: number) => 1 - .5 * ss(.08, .42, d);
/** 地面或水面，取高的 */
export const surface = (x: number, z: number) => depth(x, z) > 0 ? WATER : ground(x, z);
/** 地面高度：依地形起伏；鎮中心的車道以外高一個路緣 */
export function ground(x: number, z: number) { const h = relief(x, z), k = core(x, z); return k ? h + KERB * k * Math.max(0, Math.min(1, tar(x, z) / .25 + .5)) : h; }
/** 腳底的世界高度；y 為離地形的相對高度，貼地時加上路緣 */
export const stand = (x: number, z: number, y = 0) => y < .3 ? ground(x, z) + y : base(x, z) + y;
