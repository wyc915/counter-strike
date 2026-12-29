// 場景模型打包：Poly Haven（CC0）的 1K glTF → 挑節點、減面、縮貼圖、合併成 src/assets/scene/props.glb
// 用法：node tools/scene_assets.mjs <來源資料夾> [輸出]；輸出檔名含 wild 時打包城外的自然物；來源為 github.com/zuujis-cc0/polyhaven-models-* 的 <資產>/1k
// 需要（不列入專案相依）：npm i --no-save @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
import { Document, NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { clearNodeTransform, dedup, flatten, join, mergeDocuments, meshopt, prune, simplify, textureCompress, transformMesh, unpartition, weld } from '@gltf-transform/functions';
import { readdirSync, statSync } from 'node:fs'; import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp';
const [src, out = 'src/assets/scene/props.glb'] = process.argv.slice(2), W = '', F = 'modular_fire_escape_';
// [輸出名稱, 資產, 節點（空＝整個資產併成一件）, 目標三角形, 貼圖邊長, 丟棄的材質]
const WILD = [
  ['fern', 'fern_02', [], 500, 512], ['tuft', 'grass_medium_02', [], 210, 512], ['shrub', 'shrub_03', [], 900, 512], ['stump', 'tree_stump_01', [], 700, 512], ['log', 'dead_tree_trunk', [], 1300, 1024], ['rock_a', 'rock_09', [], 700, 1024], ['rock_b', 'rock_07', [], 800, 1024],
  ['firepit', 'stone_fire_pit', [], 700, 512], ['milcrate', 'wooden_military_crate', [], 900, 512], ['picnic', 'wooden_picnic_table', [], 900, 512], ['jerry', 'metal_jerrycan_green', [], 500, 256], ['shelf', 'steel_frame_shelves_02', [], 700, 256], ['generator', 'portable_generator', [], 1500, 512],
];
const L = out.includes('wild') ? WILD : [
  ['win_l', 'modular_urban_apartments_facade', ['window_centered_large_02'], 420, 1024, /glass/], ['win_s', 'modular_urban_apartments_facade', ['window_centered_small_02'], 300, 1024, /glass/], ['win_d', 'modular_urban_apartments_facade', ['window_centered_double_02'], 560, 1024, /glass/], ['win_p', 'modular_urban_apartments_facade', ['window_centered_large_01'], 460, 1024, /glass/],
  ['door_l', 'modular_urban_apartments_facade', ['door_centered_large_01'], 700, 1024, /glass/], ['door_s', 'modular_urban_apartments_facade', ['door_centered_small_02'], 420, 1024, /glass/], ['crown', 'modular_urban_apartments_facade', ['crown_standard_standard_01'], 260, 512], ['pedestal', 'modular_urban_apartments_facade', ['crown_pier_pedestal_01'], 200, 512],
  ['esc_floor', 'modular_fire_escape', ['platform_middle', 'railing_middle'], 1100, 512], ['esc_stairs', 'modular_fire_escape', ['stairs'], 1100, 512], ['esc_ladder', 'modular_fire_escape', ['ladder_bottom'], 300, 512],
  ['aircon', 'exterior_aircon_unit', ['exterior_aircon_unit_rusted'], 650, 512], ['shutter', 'rollershutter_door', ['rollershutter_door_graffiti'], 500, 1024], ['shutter_w', 'rollershutter_window_03', ['rollershutter_window_03_graffiti'], 500, 512],
  ['block', 'concrete_road_barrier', [], 900, 512], ['covered_car', 'covered_car', [], 5200, 1024], ['tyre', 'old_tyre', [], 600, 512], ['hydrant', 'fire_hydrant', ['aged'], 1500, 512], ['utility_a', 'utility_box_01', [], 900, 512], ['utility_b', 'utility_box_02', [], 900, 512], ['manhole', 'water_manhole_cover', ['water_manhole_cover'], 400, 512],
  ['drum_r', 'Barrel_01', [], 700, 512], ['drum_b', 'barrel_03', [], 600, 512], ['stove', 'barrel_stove', [], 1100, 512], ['carton', 'cardboard_box_01', [], 700, 512], ['bin', 'metal_trash_can', ['rust'], 1500, 512], ['bag', 'trashbag', [], 1500, 512], ['chest', 'wooden_crate_01', [], 900, 512], ['jug', 'plastic_bottle_gallon', [], 350, 256], ['tin', 'can_rusted', [], 260, 256],
  ['chair', 'plastic_monobloc_chair_01', [], 900, 256], ['sofa', 'sofa_02', [], 1400, 512], ['post_lamp', 'street_lamp_01', [], 2600, 512], ['wall_lamp', 'street_lamp_02', [], 1800, 512], ['bulkhead', 'industrial_wall_lamp', [], 700, 256], ['weed', 'weed_plant_02', [], 1600, 512], ['fence', 'modular_chainlink_fence', ['modular_chainlink_fence_double', 'modular_chainlink_fence_post'], 1300, 512],
];
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), all = new Document(), scene = all.createScene('props');
const tris = d => d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
for (const [name, asset, picks, target, px, drop] of L) {
  const dir = `${src}/${asset}/1k`, d = await io.read(`${dir}/${readdirSync(dir).find(f => f.endsWith('.gltf'))}`), root = d.getRoot(), nodes = root.listNodes().filter(n => n.getMesh()); let keep = nodes;
  if (picks.length) keep = asset.startsWith('modular_') && asset !== 'modular_chainlink_fence' ? picks.map(p => nodes.find(n => n.getName() === (asset === 'modular_fire_escape' ? F : W) + p)) : asset === 'metal_trash_can' || asset === 'fire_hydrant' || asset === 'exterior_aircon_unit' ? nodes.filter(n => n.getName().includes(picks[0])) : picks.map(p => nodes.find(n => n.getName() === p));
  if (!keep.length || keep.some(n => !n)) { console.log(name, '找不到', picks, nodes.map(n => n.getName()).slice(0, 12)); process.exit(1); }
  if (asset === 'weed_plant_02') keep = nodes.slice(0, 3);
  // 立面模組保留自身原點；其餘移到底面中心
  const m4 = n => n.getWorldMatrix(); const base = keep[0].getWorldTranslation();
  for (const n of nodes) if (!keep.includes(n)) n.dispose();
  for (const n of keep) { const m = [...m4(n)]; if (asset === 'modular_urban_apartments_facade') { m[12] = m[13] = m[14] = 0; } else if (asset === 'modular_fire_escape') { m[12] -= base[0]; m[13] -= base[1]; m[14] -= base[2]; } if (asset === 'modular_chainlink_fence') { m[12] = n === keep[0] ? 1 : -1; m[13] = m[14] = 0; } const g = n.getMesh(); transformMesh(g, m); n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); clearNodeTransform(n); }
  for (const g of root.listMeshes()) for (const p of g.listPrimitives()) if (drop && drop.test(p.getMaterial()?.getName() ?? '')) { g.removePrimitive(p); p.dispose(); }
  await d.transform(prune({ keepAttributes: false }), flatten(), join({ keepNamed: false }), weld(), prune());
  let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const g of root.listMeshes()) for (const p of g.listPrimitives()) { const a = p.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } } }
  if (!asset.startsWith('modular_') && !asset.startsWith('rollershutter') && asset !== 'street_lamp_02') for (const g of root.listMeshes()) transformMesh(g, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2, 1]);
  const t0 = tris(d); if (t0 > target) await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / t0, error: .02 }));
  const t1 = tris(d); if (t1 > target * 1.35) await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / t1, error: .06, lockBorder: false }));
  for (const t of root.listTextures()) { const im = sharp(t.getImage()), role = `${t.getURI()} ${t.getName()}`, s = /nor/.test(role) ? px : /arm|rough|metal/.test(role) ? px / 2 : px, alpha = (await sharp(t.getImage()).stats()).channels.length === 4; t.setImage(await im.resize(s, s).webp({ quality: /nor/.test(role) ? 76 : 74, alphaQuality: 80 }).toBuffer()).setMimeType('image/webp').setURI('').setName(`${asset}_${t.getName()}`); void alpha; }
  d.createExtension(ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  // 併進總檔：每件一個具名節點
  const ns = root.listNodes().filter(n => n.getMesh()), map = mergeDocuments(all, d), p = all.createNode(name); for (const n of ns) p.addChild(map.get(n)); scene.addChild(p);
  console.log(name.padEnd(12), `${t0 | 0} → ${tris(d) | 0}`, 'mats', root.listMaterials().length, 'size', hi.map((h, i) => (h - lo[i]).toFixed(2)).join('×'), 'lo', lo.map(v => v.toFixed(2)).join(','));
}
for (const s of all.getRoot().listScenes()) if (s !== scene) s.dispose(); all.getRoot().setDefaultScene(scene);
await all.transform(dedup(), prune({ keepLeaves: false }), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, all); console.log(out, (statSync(out).size / 1048576).toFixed(2), 'MB', '貼圖', all.getRoot().listTextures().length, tris(all) | 0, '三角形');
