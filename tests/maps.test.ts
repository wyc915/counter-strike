import { describe, expect, it } from 'vitest';
import { LOOKS, SOLDIER } from '../src/actors/monsters';
import { SQUAD } from '../src/actors/squad';
import info from '../src/assets/maps.json';
const FILES = Object.keys(import.meta.glob('../src/assets/maps/*.webp'));
/** 人物貼圖必須事先烘焙：在 Windows 上即時編譯那些著色器要數分鐘 */
describe('烘焙貼圖', () => {
  const need = [['arms-glove', 'crh'], ['arms-sleeve', 'crh'], ...Object.keys(SQUAD).map(n => [`${n}-skin`, 'crh']), ...Object.entries({ ...LOOKS, soldier: SOLDIER }).flatMap(([n, L]) => [...(n === 'soldier' ? [] : L.model?.face ? [[`${L.model.face.from}-skin`, 'crhn'], [`${n}-cloth`, 'crhn']] : [[`${n}-skin`, 'crh']]), ...(L.wear ? [[`${n}-cloth`, 'crhn']] : []), ...(L.armor ? [[`${n}-armor`, 'crh']] : [])])];
  it.each(need)('%s 齊全', (n, layers) => { expect((info as Record<string, { span: number }>)[n]?.span).toBeGreaterThan(0); for (const l of layers) expect(FILES).toContain(`../src/assets/maps/${n}.${l}.webp`); });
});
