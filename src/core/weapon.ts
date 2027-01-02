import type { FireMode, WeaponSpec } from '../data/weapons';
export type WeaponEvent = 'fire' | 'dry' | 'boltLock' | 'reloadStart' | 'shell' | 'reloadEnd' | 'mode';
/** 換彈進度。逐發裝填時 n 為預定發數、loaded 為已裝入發數。 */
export interface Reload { t: number; dur: number; empty: boolean; n: number; loaded: number; /** 整排橋夾一次壓入 */ clip?: boolean }
/** 送給其他玩家的槍枝狀態。r 為 [已過秒數, 總秒數, 旗標（1 空倉、2 橋夾）, 預定發數, 已裝發數]，未換彈為 null；mag、ch 為彈匣內與膛內發數 */
export interface Load { r: [number, number, number, number, number] | null; mag: number; ch: number }
/** 平時膛內另有一發；開膛待擊與左輪沒有 */
export const chambers = (S: WeaponSpec) => !S.openBolt && !S.wheel;
/** 槍枝狀態機：閉膛、開膛、泵動與逐發裝填共用。時間由外部推進，結果只取決於輸入。 */
export class Weapon {
  mag: number; chambered: boolean; mode: FireMode;
  reserve: number; reload: Reload | null = null;
  private cool = 0; private held = false; private pulled = false;
  constructor(readonly spec: WeaponSpec, reserve = spec.reserve ?? spec.magSize * 5) { this.mag = spec.magSize; this.reserve = reserve; this.chambered = chambers(spec); this.mode = spec.modes[0]; }
  /** 彈匣加膛內 */
  get rounds() { return this.mag + (this.chambered ? 1 : 0); }
  get load(): Load { const r = this.reload, c = (v: number) => Math.round(v * 1000) / 1000; return { r: r && [c(r.t), c(r.dur), +r.empty + 2 * +!!r.clip, r.n, r.loaded], mag: this.mag, ch: +this.chambered }; }
  get boltLocked() { return this.rounds === 0; }
  trigger(down: boolean) { if (down && !this.held) this.pulled = true; this.held = down; }
  cycleMode(): WeaponEvent[] {
    const m = this.spec.modes; this.mode = m[(m.indexOf(this.mode) + 1) % m.length]; return ['mode'];
  }
  startReload(): WeaponEvent[] {
    const S = this.spec, q = S.shellReload; if (this.reload || this.reserve <= 0 || this.mag === S.magSize) return [];
    const empty = this.rounds === 0, n = Math.min(S.magSize - this.mag, this.reserve), clip = !!S.clipReload && n === S.magSize;
    this.reload = { t: 0, dur: q && !clip ? q.start + n * q.each + this.tail(empty) : empty || clip ? S.reloadEmpty : S.reloadTactical, empty, n, loaded: 0, clip };
    return ['reloadStart'];
  }
  /** 逐發裝填的收尾時間；空膛時要多推拉一次護木 */
  private tail(empty: boolean) { return this.spec.shellReload!.end + (empty && this.spec.pump ? .4 : 0); }
  update(dt: number): WeaponEvent[] {
    const ev: WeaponEvent[] = [], S = this.spec, r = this.reload;
    if (r) {
      const q = r.clip ? undefined : S.shellReload; r.t += dt;
      if (q) {
        while (r.loaded < r.n && r.t >= q.start + (r.loaded + 1) * q.each) { r.loaded++; this.mag++; this.reserve--; ev.push('shell'); }
        if (this.pulled && r.loaded > 0 && r.loaded < r.n) { r.n = r.loaded; r.dur = r.t + this.tail(r.empty); } // 扣扳機中止裝填
      }
      this.pulled = false;
      if (r.t < r.dur) return ev;
      if (!q) { this.mag += r.n; this.reserve -= r.n; }
      this.reload = null;
      if (!this.chambered && chambers(S)) { this.mag--; this.chambered = true; }
      this.cool = 0; ev.push('reloadEnd'); return ev;
    }
    this.cool -= dt;
    const interval = 60 / S.rpm;
    while (this.cool <= 1e-9 && (this.pulled || (this.held && this.mode === 'auto'))) {
      const fresh = this.pulled; this.pulled = false;
      if (this.mode === 'safe') break;
      if (S.melee) { ev.push('fire'); this.cool = Math.max(this.cool, -dt) + interval; continue; }
      if (this.rounds === 0) { if (fresh) ev.push('dry'); break; }
      ev.push('fire');
      this.cool = Math.max(this.cool, -dt) + interval;
      if (this.mag > 0) this.mag--; else this.chambered = false;
      if (this.rounds === 0) ev.push('boltLock');
    }
    if (this.cool < 0) this.cool = 0;
    return ev;
  }
}
