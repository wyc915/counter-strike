import type * as THREE from 'three';
/** 掛在骨頭上的零件（毛髮、工具、帽子）在遠處改用的網格；null 表示遠處不畫。沒登記的由 Creatures 自動簡化 */
export const FAR = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
