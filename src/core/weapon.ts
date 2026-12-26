import type { FireMode, WeaponSpec } from '../data/weapons';
export type WeaponEvent = 'fire' | 'dry' | 'boltLock' | 'reloadStart' | 'reloadEnd' | 'mode';
/** 封閉式槍機、彈匣供彈步槍的狀態機。時間由外部推進，結果只取決於輸入。 */
export class Weapon {
  mag: number; chambered = true; mode: FireMode = 'semi';
  reserve: number; reload: { t: number; dur: number; empty: boolean } | null = null;
  private cool = 0; private held = false; private pulled = false;
  constructor(readonly spec: WeaponSpec, reserve = spec.magSize * 5) { this.mag = spec.magSize; this.reserve = reserve; }
  /** 彈匣加膛內 */
  get rounds() { return this.mag + (this.chambered ? 1 : 0); }
  get boltLocked() { return !this.chambered && this.mag === 0; }
  trigger(down: boolean) { if (down && !this.held) this.pulled = true; this.held = down; }
  cycleMode(): WeaponEvent[] {
    const m = this.spec.modes; this.mode = m[(m.indexOf(this.mode) + 1) % m.length]; return ['mode'];
  }
  startReload(): WeaponEvent[] {
    if (this.reload || this.reserve <= 0 || this.mag === this.spec.magSize) return [];
    const empty = !this.chambered;
    this.reload = { t: 0, dur: empty ? this.spec.reloadEmpty : this.spec.reloadTactical, empty };
    return ['reloadStart'];
  }
  update(dt: number): WeaponEvent[] {
    const ev: WeaponEvent[] = [];
    if (this.reload) {
      this.pulled = false; this.reload.t += dt;
      if (this.reload.t < this.reload.dur) return ev;
      const n = Math.min(this.spec.magSize - this.mag, this.reserve);
      this.mag += n; this.reserve -= n; this.reload = null;
      if (!this.chambered) { this.mag--; this.chambered = true; }
      this.cool = 0; ev.push('reloadEnd'); return ev;
    }
    this.cool -= dt;
    const interval = 60 / this.spec.rpm;
    while (this.cool <= 1e-9 && (this.pulled || (this.held && this.mode === 'auto'))) {
      const fresh = this.pulled; this.pulled = false;
      if (this.mode === 'safe') break;
      if (!this.chambered) { if (fresh) ev.push('dry'); break; }
      ev.push('fire');
      this.cool = Math.max(this.cool, -dt) + interval;
      if (this.mag > 0) this.mag--; else { this.chambered = false; ev.push('boltLock'); }
    }
    if (this.cool < 0) this.cool = 0;
    return ev;
  }
}
