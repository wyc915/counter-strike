import * as THREE from 'three';
import { ARSENAL } from './weapons';
import type { Gun } from './weapons/kit';
/** 槍枝只建模一次：展示間、試射場與遊戲共用；model 供掉落物與隊友顯示 */
export class Armory {
  readonly ids = ARSENAL.map(a => a.spec.id); private guns = new Map<string, Gun>(); private models = new Map<string, THREE.Object3D>();
  get(id: string): Gun {
    let g = this.guns.get(id); if (g) return g; g = ARSENAL.find(a => a.spec.id === id)!.build(); this.guns.set(id, g); g.update();
    const m = g.root.clone(); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); this.models.set(id, m); return g;
  }
  model(id: string) { if (!this.ids.includes(id)) return undefined; this.get(id); return this.models.get(id); }
  get full() { return this.guns.size === this.ids.length; }
  *build(): Generator<string> { for (const id of this.ids) { this.get(id); yield '正在組裝槍枝'; } }
}
