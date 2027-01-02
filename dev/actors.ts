import * as THREE from 'three';
import { baker, loadBodies, loadMaps, setPhoto } from '../src/actors/body';
import { bulging } from '../src/actors/imported';
import * as M from '../src/actors/monsters';
import { retch } from '../src/world/creatures';
import { SQUAD } from '../src/actors/squad';
import { buildLook } from '../src/actors/skins';
import { Rig, animate, newMotion } from '../src/actors/rig';
import { engine } from '../src/actors/tools';
import { studioEnv } from '../src/render/materials';
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
const s = new THREE.Scene(); s.background = new THREE.Color(0x73766c); s.environment = studioEnv(r); s.environmentIntensity = .5;
const k = new THREE.DirectionalLight(0xfff0dc, 3); k.position.set(1.5, 3, 2.5); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.normalBias = .01; s.add(k); const b = new THREE.DirectionalLight(0xc8d8ff, 2); b.position.set(-2, 2, -2); s.add(b);
const f = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshStandardMaterial({ color: 0x77756c })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, .01, 50); let cur = new THREE.Group(); s.add(cur);
await loadBodies();
// ?live：不用烘焙好的圖檔，直接計算，方便調整外觀
const live = location.search.includes('live'); if (live) { baker.on = () => { /* 只需要計算 */ }; const src = import.meta.glob('../tools/tex/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>; await Promise.all(Object.entries(src).map(async ([k, u]) => { const t = await new THREE.TextureLoader().loadAsync(u); t.anisotropy = 4; setPhoto(k.split('/').pop()!.replace('.webp', ''), t); })); }
const show = async (name: string) => { if (!live) await Promise.all([loadMaps(name), M.LOOKS[name]?.model?.face && loadMaps(M.LOOKS[name].model!.face!.from), loadMaps('soldier')]); cur.removeFromParent(); cur = new THREE.Group(); s.add(cur); const t = performance.now(), B = buildLook(r, ((M.LOOKS[name] ?? SQUAD[name as keyof typeof SQUAD]) ?? M.SOLDIER), 1024, name), rig = new Rig(B.A), sk = rig.sk; cur.add(rig.root); (window as any).rig = rig;
  const sac = B.bulge && bulging(B.skin.mat as THREE.Material, B.bulge); (window as any).pump = sac?.pump; for (const q of [B.skin, B.cloth, B.hair, B.armor]) if (q) { const m = new THREE.SkinnedMesh(q.geo, sac && q === B.skin ? sac.mat : q.mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; cur.add(m); } for (const [b, o] of B.attach) sk.getBoneByName(b)!.add(o); return performance.now() - t; };
const shot = (p: number[], t: number[], fov = 30) => { cam.fov = fov; cam.position.set(p[0], p[1], p[2]); cam.lookAt(t[0], t[1], t[2]); cam.updateProjectionMatrix(); r.render(s, cam); };
Object.assign(window, { V: { engine, animate, retch, newMotion, show, shot, THREE, s, r, get cur() { return cur; } } });
