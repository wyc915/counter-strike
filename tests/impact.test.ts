import * as THREE from 'three';
// @ts-expect-error 專案未安裝 Node 型別
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeCity, Solids } from '../src/core/city';
import { CARS as SIZE, carOf } from '../src/core/cars';
import { guess, resolve } from '../src/game/impact';
import { surfOf } from '../src/world/cityview';
import { Skin } from '../src/world/skin';
import { CARS } from '../src/world/vehicles';
const city = makeCity();
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), mat = (name: string, o = {}) => Object.assign(new THREE.MeshStandardMaterial(o), { name });
const glb = (f: string) => { const b = readFileSync(`src/assets/scene/${f}.glb`); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name?: string }[]; materials: { name: string }[] }; };
describe('命中表面', () => {
  const root = new THREE.Group(), wood = mat('wooden_crate_01'), iron = mat('Barrel_01'), leaf = mat('leaf', { alphaTest: .4 }), skin = new Skin(root, surfOf);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), wood); box.position.set(0, .5, -5); box.rotation.y = .3; root.add(box);
  const many = new THREE.InstancedMesh(new THREE.CylinderGeometry(.3, .3, .9, 24), iron, 2); many.setMatrixAt(0, new THREE.Matrix4().makeTranslation(3, .45, -5)); many.setMatrixAt(1, new THREE.Matrix4().makeScale(2, 2, 2).setPosition(6, .9, -5)); root.add(many);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), leaf); veil.position.z = -2; root.add(veil); root.updateMatrixWorld(true);
  it('落點在實際網格上，圓桶的法線朝向射手，枝葉會穿過', () => {
    const a = skin.touch(V(0, .5, 0), V(0, 0, -1), 20)!; expect(a.surf).toBe('wood'); expect(a.t).toBeGreaterThan(4.2); expect(a.t).toBeLessThan(4.6); expect(a.n.z).toBeGreaterThan(.9);
    const b = skin.touch(V(3, .45, 0), V(0, 0, -1), 20)!; expect(b.surf).toBe('metal'); expect(b.t).toBeCloseTo(4.7, 1); expect(b.n.z).toBeGreaterThan(.98); const c = skin.touch(V(6.4, .9, 0), V(0, 0, -1), 20)!; expect(c.t).toBeCloseTo(5 - Math.sqrt(.36 - .16), 1); expect(c.n.x).toBeGreaterThan(.5);
    expect(skin.touch(V(0, .5, 0), V(0, 0, -1), 3)).toBeNull(); expect(skin.touch(V(1.5, .5, 0), V(0, 0, -1), 20)).toBeNull();
  });
  it('大網格用格子索引，結果與逐一檢查相同；看不見的物件不算', () => {
    const r = new THREE.Group(), g = new THREE.TorusKnotGeometry(4, 1.2, 160, 16), m = mat('metal_x'), o = new THREE.Mesh(g, m), s = new Skin(r, surfOf), ray = new THREE.Raycaster(); r.add(o); r.updateMatrixWorld(true); let hits = 0;
    for (let i = 0; i < 120; i++) { const p = V(Math.sin(i) * 9, Math.cos(i * 1.7) * 9, Math.sin(i * 2.3) * 9), d = V(Math.sin(i * 3.1) * 2, Math.cos(i * .7) * 2, Math.sin(i * .9)).sub(p).normalize(); ray.set(p, d); const e = ray.intersectObject(o)[0], q = s.touch(p, d, 60); if (e) { hits++; expect(q!.t).toBeCloseTo(e.distance, 3); } else expect(q).toBeNull(); }
    expect(hits).toBeGreaterThan(30); o.visible = false; expect(s.touch(V(0, 0, 20), V(0, 0, -1), 60)).toBeNull();
  });
  it('場景模型的材質都分得出種類', () => {
    const kind = (n: string) => surfOf(mat(n)); expect([kind('Barrel_01'), kind('sofa_02'), kind('concrete_road_barrier'), kind('wooden_picnic_table_table'), kind('veh_sedan'), kind('street_lamp_01_glass'), kind('wood_bark')]).toEqual(['metal', 'soft', 'stone', 'wood', 'metal', 'glass', 'wood']);
    for (const f of ['props', 'wild', 'cars', 'home']) for (const m of glb(f).materials) expect(kind(m.name), m.name).toBeTruthy();
    for (const f of ['props', 'wild']) for (const m of glb(f).materials) if (kind(m.name) === 'stone') expect(m.name).toMatch(/facade|barrier|rock|stone|manhole|weed/);
  });
  it('飾條與沙包依所在物件決定', () => { expect(resolve('trim', 'table')).toBe('wood'); expect(resolve('trim', 'pump')).toBe('metal'); expect(resolve('soft', 'sandbag')).toBe('soil'); expect(resolve('stone', 'fridge')).toBe('metal'); expect(guess('wall')).toBe('stone'); expect(guess('drum')).toBe('metal'); });
  it('射線可略過指定的盒子', () => { const c = city, S = new Solids(c.boxes), b = c.boxes.find(q => q.kind === 'container')!, y = (b.base ?? 0) + 1, o = { x: b.x, y: (b.base ?? 0) + b.y1 + 2, z: b.z }, d = { x: 0, y: y - o.y, z: 0 }, w = S.ray(o, d)!; expect(w.box).toBe(b); expect(S.ray(o, d, 0, new Set([b]))?.box).not.toBe(b); });
});
describe('車輛', () => {
  it('每款都有近景、遠景與碰撞尺寸，地圖上都用得到', () => {
    const n = new Set(glb('cars').nodes.map(q => q.name)), used = new Set(city.props.map(p => carOf(p.kind, p.seed)).filter(Boolean)); for (const k of CARS) { expect(n.has(k), k).toBe(true); expect(n.has(`${k}_far`), k).toBe(true); expect(SIZE[k as keyof typeof SIZE], k).toBeTruthy(); expect(used.has(k as never), k).toBe(true); }
  });
});
