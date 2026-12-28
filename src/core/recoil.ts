import type { RecoilInput } from '../data/weapons';
/** 自由後座：由動量守恆計算（SAAMI 的算法），火藥氣體速度 = 初速 × gasFactor。 */
export function freeRecoil(s: RecoilInput) {
  const impulse = s.bulletMass * s.muzzleVelocity + s.powderMass * s.muzzleVelocity * s.gasFactor; // N·s
  const raw = impulse / s.weight, energy = .5 * s.weight * raw * raw * (1 - s.brake);               // J
  return { impulse, energy, velocity: Math.sqrt(2 * energy / s.weight) };
}
export function recoilLevel(j: number) { return j < 3 ? '很輕' : j < 8 ? '輕' : j < 20 ? '中等' : j < 35 ? '重' : '很重'; }
const D2R = Math.PI / 180, STEP = 1 / 240;
/** 視角後座，分兩層：每發瞬間的彈跳（彈簧，很快回正），以及連射時逐發累積、不會自己停住的漂移。停火後漂移才慢慢回正。 */
export class RecoilSpring {
  heat = 0; private px = 0; private py = 0; private vx = 0; private vy = 0; private rest = 0; private readonly unit: number;
  /** 漂移的目前值與目標值 */ private ax = 0; private ay = 0; private tx = 0; private ty = 0; private quiet = 9; private phase = 0; private readonly hold: number;
  constructor(spec: RecoilInput & { rpm?: number }) { this.unit = freeRecoil(spec).velocity * D2R * spec.lift; this.hold = Math.max(.13, 90 / (spec.rpm ?? 600)); }
  get x() { return this.px + this.ax; }
  get y() { return this.py + this.ay; }
  /** control：1 為一般腰射，越小控槍越穩；rnd 為 0..1 亂數 */
  shot(control: number, rnd: number) {
    const k = this.unit * control; if (this.quiet > this.hold + .25) this.phase = rnd * Math.PI * 2; // 每次重新開火，先往哪邊偏都不同
    this.vy += k * 9 * (1 + this.heat * .5); this.vx += (rnd - .42) * k * 7;
    this.ty += k * CLIMB * (.8 + this.heat * .4); this.phase += .22 + rnd * .34; this.tx += k * CLIMB * (Math.sin(this.phase) * 1.4 + (rnd - .5) * 1.1);
    this.heat = Math.min(this.heat + .16, 1); this.quiet = 0;
  }
  /** 玩家移動視角時，先抵銷同方向的漂移（壓槍），停火後就不會再往下多壓一次。回傳剩餘的 [左右, 上下] */
  pull(dx: number, dy: number): [number, number] {
    const eat = (d: number, a: number) => d * a < 0 ? Math.sign(d) * Math.min(Math.abs(d), Math.abs(a)) : 0, ex = eat(dx, this.ax), ey = eat(dy, this.ay);
    this.ax += ex; this.tx += ex; this.ay += ey; this.ty += ey; return [dx - ex, dy - ey];
  }
  update(dt: number) {
    for (this.rest += dt; this.rest >= STEP; this.rest -= STEP) {
      const d = Math.exp(-13 * STEP); this.vx = (this.vx - 110 * this.px * STEP) * d; this.vy = (this.vy - 110 * this.py * STEP) * d;
      this.px += this.vx * STEP; this.py += this.vy * STEP; this.heat = Math.max(0, this.heat - STEP * 1.3);
      if ((this.quiet += STEP) > this.hold) { const r = Math.exp(-4.5 * STEP); this.tx *= r; this.ty *= r; }
      const f = 1 - Math.exp(-24 * STEP); this.ax += (this.tx - this.ax) * f; this.ay += (this.ty - this.ay) * f;
    }
  }
}
/** 每發留下的上飄占單發後座的比例 */
const CLIMB = .30;
export const ADS_CONTROL = .75;
/** 瞄準時連射 n 發的最大槍口上揚（度） */
export function climb(spec: RecoilInput & { rpm: number }, n = 1) {
  const r = new RecoilSpring(spec), gap = Math.round(60 / spec.rpm / STEP); let max = 0;
  for (let i = 0; i < gap * n + 240; i++) { if (i % gap === 0 && i / gap < n) r.shot(ADS_CONTROL, .42); r.update(STEP); max = Math.max(max, r.y); }
  return max / D2R;
}
