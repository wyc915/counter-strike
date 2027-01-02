import { HALF_X, HALF_Z, rng } from './city';
export interface Circle { x: number; z: number; r: number }
/** 每一段：先等 wait 秒，再用 shrink 秒縮到半徑 r（m）；dps 為這一段在圈外每秒扣的生命 */
const STAGES = [{ wait: 180, shrink: 150, r: 170, dps: 1.5 }, { wait: 120, shrink: 110, r: 90, dps: 3 }, { wait: 90, shrink: 70, r: 42, dps: 5 }, { wait: 60, shrink: 50, r: 15, dps: 9 }, { wait: 50, shrink: 50, r: 0, dps: 14 }];
/** 縮完最後一圈的時間（秒） */ export const ZONE_END = STAGES.reduce((t, s) => t + s.wait + s.shrink, 0);
export interface ZoneNow { now: Circle; next: Circle; stage: number; shrinking: boolean; /** 距離開始縮小（或縮完）的秒數 */ left: number; dps: number }
/** 對戰模式的安全區：只由種子與時間決定，每個玩家各自計算也會一致。end 為最後縮到的地點 */
export class Zone {
  readonly rings: Circle[];
  constructor(seed: number, end: { x: number; z: number }) {
    const R = rng(seed ^ 0x5afe), L: Circle[] = [{ ...end, r: STAGES[STAGES.length - 1].r }];
    for (let i = STAGES.length - 2; i >= 0; i--) { const o = L[0], a = R() * Math.PI * 2, d = Math.sqrt(R()) * (STAGES[i].r - o.r) * .8; L.unshift({ x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d, r: STAGES[i].r }); } // 由內往外推，內圈一定完整落在外圈裡
    this.rings = [{ x: 0, z: 0, r: 0 }, ...L]; const f = L[0]; this.rings[0] = { x: f.x, z: f.z, r: Math.max(Math.hypot(Math.abs(f.x) + HALF_X, Math.abs(f.z) + HALF_Z), f.r) }; // 開場涵蓋整張地圖
  }
  at(t: number): ZoneNow {
    for (let i = 0; i < STAGES.length; i++) { const S = STAGES[i], a = this.rings[i], b = this.rings[i + 1]; if (t < S.wait) return { now: a, next: b, stage: i, shrinking: false, left: S.wait - t, dps: STAGES[Math.max(0, i - 1)].dps }; t -= S.wait;
      if (t < S.shrink) { const u = t / S.shrink, k = (p: number, q: number) => p + (q - p) * u; return { now: { x: k(a.x, b.x), z: k(a.z, b.z), r: k(a.r, b.r) }, next: b, stage: i, shrinking: true, left: S.shrink - t, dps: S.dps }; } t -= S.shrink; }
    const e = this.rings[STAGES.length]; return { now: e, next: e, stage: STAGES.length, shrinking: false, left: 0, dps: STAGES[STAGES.length - 1].dps };
  }
}
/** 到圓邊的距離，正值表示在圈外 */
export const outside = (p: { x: number; z: number }, c: Circle) => Math.hypot(p.x - c.x, p.z - c.z) - c.r;
