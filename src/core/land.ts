/** 整張地圖的地形：城區是平的，城外有起伏、一座山丘與一條河。純函式，判定與畫面共用。單位 m */
/** 舊城區半長（樓房內緣）與整張地圖半長 */
export const CITY_X = 89, CITY_Z = 98, HALF_X = 200, HALF_Z = 220, EDGE_X = CITY_X + 16, EDGE_Z = CITY_Z + 16;
export const ROADS_X = [-81, -27, 27, 81], ROADS_Z = [-90, -30, 30, 90], ROAD = 5, WALK = 3, KERB = .14;
type V2 = [number, number];
export interface Way { pts: V2[]; w: number; dirt: boolean }
const curve = (p: V2[]): V2[] => { const o: V2[] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 6; k++) { const t = k / 6, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (n: 0 | 1) => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); o.push([f(0), f(1)]); } o.push(p[p.length - 1]); return o; };
/** 城外道路：柏油路接到八個關口與外環，其餘是土路 */
export const WAYS: Way[] = [
  ...[-27, 27].flatMap(x => [-1, 1].map(s => ({ pts: [[x, s * (EDGE_Z - 2)], [x, s * 217]] as V2[], w: ROAD, dirt: false }))),
  ...[-30, 30].flatMap(z => [-1, 1].map(s => ({ pts: [[s * (EDGE_X - 2), z], [s * 197, z]] as V2[], w: ROAD, dirt: false }))),
  { pts: [[150, -104], [150, 165]], w: 4, dirt: false }, { pts: [[-108, 165], [157, 165]], w: 4, dirt: false },
  { pts: curve([[-121, -158], [-92, -164], [-60, -171], [-27, -165], [2, -170], [27, -160], [58, -152], [86, -150], [118, -132], [150, -104]]), w: 1.9, dirt: true },
  { pts: curve([[-121, -158], [-117, -120], [-121, -76], [-116, -30], [-122, 8], [-117, 30], [-119, 74], [-134, 112], [-135, 140], [-130, 162], [-108, 165]]), w: 1.9, dirt: true },
  { pts: curve([[-121, -158], [-140, -150], [-158, -155], [-176, -172]]), w: 1.7, dirt: true }, { pts: curve([[-134, 112], [-156, 108], [-176, 110], [-189, 104]]), w: 1.5, dirt: true },
  { pts: curve([[150, -104], [165, -122], [180, -146], [172, -166], [154, -168]]), w: 1.9, dirt: true }, { pts: curve([[58, -152], [66, -164], [70, -176]]), w: 2.2, dirt: true }, { pts: curve([[-130, 162], [-132, 178], [-133, 196], [-126, 207], [-117, 208]]), w: 1.8, dirt: true },
];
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
/** 到路緣的距離表，1 m 一格，最遠記到 12 m（負值在路面上） */
const GW = HALF_X * 2 + 1, GH = HALF_Z * 2 + 1, FAR = 12;
const table = (dirt: boolean) => { const t = new Float32Array(GW * GH).fill(FAR); for (const w of WAYS) if (w.dirt === dirt) for (let k = 0; k < w.pts.length - 1; k++) { const [ax, az] = w.pts[k], [bx, bz] = w.pts[k + 1], r = w.w + FAR, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1; for (let j = Math.max(0, Math.floor(Math.min(az, bz) - r + HALF_Z)); j <= Math.min(GH - 1, Math.max(az, bz) + r + HALF_Z); j++) for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - r + HALF_X)); i <= Math.min(GW - 1, Math.max(ax, bx) + r + HALF_X); i++) { const x = i - HALF_X, z = j - HALF_Z, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), d = Math.hypot(x - ax - dx * u, z - az - dz * u) - w.w; if (d < t[j * GW + i]) t[j * GW + i] = d; } } return t; };
const TAR = table(false), DIRT = table(true);
const look = (t: Float32Array, x: number, z: number) => { const u = Math.max(0, Math.min(GW - 1.001, x + HALF_X)), v = Math.max(0, Math.min(GH - 1.001, z + HALF_Z)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * GW + i; return (t[k] * (1 - a) + t[k + 1] * a) * (1 - b) + (t[k + GW] * (1 - a) + t[k + GW + 1] * a) * b; };
/** 城外到最近柏油路、土路邊緣的距離 */
export const tar = (x: number, z: number) => look(TAR, x, z), dirt = (x: number, z: number) => look(DIRT, x, z);
const onBridge = (x: number, z: number) => BRIDGES.some(b => Math.abs(z - b) < ROAD + .4) && Math.abs(x - river(z)) < 15;
/** 城外地面起伏；bed 為真時連橋下的河床也算進去（畫地形用） */
export function relief(x: number, z: number, bed = false) {
  if (inCity(x, z)) return 0; const t = Math.abs(x - river(z)); if (!bed && t < 15 && onBridge(x, z)) return 0;
  let m = ss(0, 14, Math.hypot(Math.max(0, Math.abs(x) - EDGE_X), Math.max(0, Math.abs(z) - EDGE_Z))) * ss(0, 7, tar(x, z)) * ss(11, 24, t); for (const [px, pz, hx, hz] of PADS) m *= ss(0, 9, Math.hypot(Math.max(0, Math.abs(x - px) - hx), Math.max(0, Math.abs(z - pz) - hz)));
  let h = m ? ((noise(x / 27, z / 27) - .5) * 2.6 + (noise(x / 9 + 40, z / 9) - .5) * .55) * m : 0;
  const r = Math.hypot(x - HILL.x, z - HILL.z); if (r < 56) h += HILL.h * (1 - ss(9, 50, r + (noise(x / 14, z / 14) - .5) * 7 * ss(10, 20, r)));
  if (t < 13) { let k = 1; for (const f of FORDS) k -= .64 * Math.exp(-(((z - f) / 8) ** 2)); h -= 2.2 * k * (1 - ss(3, 12.5, t)); }
  return h;
}
/** 不含路緣的地形高度 */
export const base = (x: number, z: number) => relief(x, z);
/** 水深超過 1 m 就過不去 */
export const deep = (x: number, z: number) => x < -EDGE_X && Math.abs(x - river(z)) < 9 && relief(x, z) < WATER - 1;
/** 地面高度：車道為 0，人行道與街區高一個路緣；城外依地形起伏 */
export function ground(x: number, z: number) { if (!inCity(x, z)) return relief(x, z); let d = Math.min(9, EDGE_X - Math.abs(x), EDGE_Z - Math.abs(z)); for (const r of ROADS_X) d = Math.min(d, Math.abs(x - r) - ROAD); for (const r of ROADS_Z) d = Math.min(d, Math.abs(z - r) - ROAD); return KERB * Math.max(0, Math.min(1, d / .25 + .5)); }
/** 腳底的世界高度；y 為離地形的相對高度，貼地時加上路緣 */
export const stand = (x: number, z: number, y = 0) => y < .3 ? ground(x, z) + y : base(x, z) + y;
