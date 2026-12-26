import type { RecoilInput } from '../data/weapons';
/** 自由後座：由動量守恆計算（SAAMI 的算法），火藥氣體速度 = 初速 × gasFactor。 */
export function freeRecoil(s: RecoilInput) {
  const impulse = s.bulletMass * s.muzzleVelocity + s.powderMass * s.muzzleVelocity * s.gasFactor; // N·s
  const raw = impulse / s.weight, energy = .5 * s.weight * raw * raw * (1 - s.brake);               // J
  return { impulse, energy, velocity: Math.sqrt(2 * energy / s.weight) };
}
export function recoilLevel(j: number) { return j < 3 ? '很輕' : j < 8 ? '輕' : j < 20 ? '中等' : j < 35 ? '重' : '很重'; }
const D2R = Math.PI / 180, STEP = 1 / 240;
/** 視角後座：每發給一個衝量，再由射手把槍壓回。連射時來不及回正，會逐發累積。 */
export class RecoilSpring {
  x = 0; y = 0; heat = 0; private vx = 0; private vy = 0; private rest = 0; private readonly unit: number;
  constructor(spec: RecoilInput) { this.unit = freeRecoil(spec).velocity * D2R * (spec.stocked ? 1 : 1.6); } // 無槍托，槍口上揚較大
  /** control：1 為一般腰射，越小控槍越穩；rnd 為 0..1 亂數 */
  shot(control: number, rnd: number) {
    const k = this.unit * control; this.vy += k * 9 * (1 + this.heat * .5); this.vx += (rnd - .42) * k * 7; this.heat = Math.min(this.heat + .16, 1);
  }
  update(dt: number) {
    for (this.rest += dt; this.rest >= STEP; this.rest -= STEP) {
      const d = Math.exp(-13 * STEP); this.vx = (this.vx - 110 * this.x * STEP) * d; this.vy = (this.vy - 110 * this.y * STEP) * d;
      this.x += this.vx * STEP; this.y += this.vy * STEP; this.heat = Math.max(0, this.heat - STEP * 1.3);
    }
  }
}
export const ADS_CONTROL = .75;
/** 瞄準時連射 n 發的最大槍口上揚（度） */
export function climb(spec: RecoilInput & { rpm: number }, n = 1) {
  const r = new RecoilSpring(spec), gap = Math.round(60 / spec.rpm / STEP); let max = 0;
  for (let i = 0; i < gap * n + 240; i++) { if (i % gap === 0 && i / gap < n) r.shot(ADS_CONTROL, .42); r.update(STEP); max = Math.max(max, r.y); }
  return max / D2R;
}
