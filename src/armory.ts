import { tr } from './lang';
import { type Sight, SIGHTS } from './core/sights';
import * as THREE from 'three';
import { ARSENAL } from './weapons';
import { BAT_SPEC, buildBat } from './weapons/bat';
import { lightenAll } from './render/lighten';
import { TIER } from './render/quality';
import type { Gun } from './weapons/kit';
/** 掉在地上與隊友手上的槍、低畫質時自己手上的槍，形狀誤差容許 0.35 mm，面數約剩三分之一 */
const ROUGH = .35;
/** 槍枝只建模一次：展示間、試射場與遊戲共用；model 供掉落物與隊友顯示 */
export class Armory {
  /** 槍枝；all 另含人人都有的球棒 */ readonly ids = ARSENAL.map(a => a.spec.id); readonly all = [...this.ids, BAT_SPEC.id]; private guns = new Map<string, Gun>(); private models = new Map<string, THREE.Object3D>(); // 每種瞄準鏡各一份，形狀資料共用
  get(id: string): Gun {
    let g = this.guns.get(id); if (g) return g; g = id === BAT_SPEC.id ? buildBat() : ARSENAL.find(a => a.spec.id === id)!.build(); this.guns.set(id, g); if (!TIER) lightenAll(g.root, ROUGH); const own = g.pose.optic;
    for (const s of ['', ...SIGHTS[id] ?? []] as Sight[]) { g.pose.optic = s; g.update(); const m = g.root.clone(); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); for (const k of ['dot', 'holo']) if (k !== s) m.getObjectByName(k)?.removeFromParent(); lightenAll(m, ROUGH); this.models.set(id + s, m); }
    g.pose.optic = own; g.update(); return g;
  }
  /** mag 為透明彈匣內的剩餘彈數，-1 為滿 */
  model(id: string, sight: Sight = '', mag = -1) { if (!this.all.includes(id)) return undefined; const g = this.get(id), m = this.models.get(id + sight) ?? this.models.get(id); if (mag < 0 || !g.load || !m) return m; const c = m.clone(); g.load(c.getObjectByName('magazine')!, mag); return c; }
  get full() { return this.guns.size === this.all.length; }
  *build(): Generator<string> { for (const id of this.all) { this.get(id); yield tr('正在組裝槍枝'); } }
}
