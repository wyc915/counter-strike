import { gunPower } from '../data/monsters';
import { GUN_KINDS, type GunKind, type WeaponSpec } from '../data/weapons';
/** 槍架：依種類分組，組內由弱到強。展示間選單與試射場換槍共用同一順序 */
export class Rack {
  readonly groups: { kind: GunKind; guns: WeaponSpec[] }[]; readonly order: string[]; private last = new Map<number, string>();
  constructor(specs: WeaponSpec[]) { this.groups = GUN_KINDS.map(kind => ({ kind, guns: specs.filter(s => s.kind === kind).sort((a, b) => gunPower(a) - gunPower(b)) })).filter(g => g.guns.length); this.order = this.groups.flatMap(g => g.guns.map(s => s.id)); }
  group(id: string) { return this.groups.findIndex(g => g.guns.some(s => s.id === id)); }
  /** 滾輪：照整排順序往前或往後，頭尾相接 */
  step(id: string, d: number) { const n = this.order.length; return this.order[(this.order.indexOf(id) + d + n) % n]; }
  /** 數字鍵：換到該種類上次用的槍；已在該種類時換下一把 */
  key(id: string, i: number) { const g = this.groups[i]; if (!g) return id; const at = g.guns.findIndex(s => s.id === id); return at >= 0 ? g.guns[(at + 1) % g.guns.length].id : this.last.get(i) ?? g.guns[0].id; }
  use(id: string) { this.last.set(this.group(id), id); }
}
