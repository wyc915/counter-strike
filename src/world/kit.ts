import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import url from '../assets/scene/props.glb?url';
import wildUrl from '../assets/scene/wild.glb?url';
import floraUrl from '../assets/scene/flora.glb?url';
import carsUrl from '../assets/scene/cars.glb?url';
import homeUrl from '../assets/scene/home.glb?url';
import venueUrl from '../assets/scene/venue.glb?url';
import { shrinkAll } from '../render/quality';
import { bytes } from '../core/bytes';
export interface Part { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial }
export type Kit = Record<string, Part[]>;
/** 場景模型包（Poly Haven，CC0），由 tools/scene_assets.mjs 打包 */
let kit: Promise<Kit> | undefined;
/** 街景與室內靶場共用同一份模型 */
export const loadKit = () => kit ??= parse(url);
let wild: Promise<Kit> | undefined;
/** 城外的自然物與營地用品 */
export const loadWild = () => wild ??= parse(wildUrl);
let flora: Promise<Kit> | undefined;
/** 地被植物，由 tools/flora.mjs 打包；每個造型一件，名稱為種類加編號 */
export const loadFlora = () => flora ??= parse(floraUrl);
let cars: Promise<Kit> | undefined;
/** 車輛，由 tools/cars.mjs 打包；名稱加 _far 的是遠景版 */
export const loadCars = () => cars ??= parse(carsUrl);
let home: Promise<Kit> | undefined;
/** 家具與日用品，由 tools/home.mjs 打包；尺寸表在 home.json */
export const loadHome = () => home ??= parse(homeUrl);
let venue: Promise<Kit> | undefined;
/** 教堂、農場、倉庫、學校等場所的專用器物，同樣由 tools/home.mjs 打包 */
export const loadVenue = () => venue ??= parse(venueUrl);
/** 立面模組寬 3 m，原點在右緣；擺放時一律以中心對位 */
export const MODULE_X = 1.5, FACADE = /^(win_|door_|crown)/;
/** 原點不在中心或底面的幾件 */
const SHIFT: Record<string, [number, number, number]> = { shutter: [-2, 0, 0], shutter_w: [-2, 0, 0], pedestal: [0, .05, -.16] };
/** 原素材太白太新的幾件壓暗、偏黃，夜裡用手電筒照才不會一片死白 */
const AGED: Record<string, [number, number, number]> = { screen: [.34, .32, .27], lawnchair: [.42, .40, .34], bike: [.42, .38, .34], shutter: [.60, .58, .53], shutter_w: [.60, .58, .53], coffeecart: [.62, .60, .56], buoy: [.62, .56, .52], cat: [.62, .60, .55] };
/** 首頁背景就要用到的模型檔 */ export const KITS = [url, wildUrl, floraUrl, carsUrl, homeUrl, venueUrl];
async function parse(url: string): Promise<Kit> {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await bytes(url), ''), out: Kit = {}; scene.updateMatrixWorld(true);
  for (const n of scene.children) { const parts: Part[] = out[n.name] = []; n.traverse(o => { const q = o as THREE.Mesh; if (!q.isMesh) return; const aged = AGED[n.name], m = (aged ? (q.material as THREE.Material).clone() : q.material) as THREE.MeshStandardMaterial, g = plain(q.geometry).applyMatrix4(q.matrixWorld); for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4; const ph = m as THREE.MeshPhysicalMaterial; if (ph.transmission) { ph.transmission = 0; ph.thickness = 0; m.transparent = true; m.opacity = .45; } /* transmission 會讓 three 把整個場景多畫一次 */ m.side = m.alphaTest || /wire|weed/.test(m.name) ? THREE.DoubleSide : THREE.FrontSide; if (/wire|weed/.test(m.name)) { m.transparent = false; m.alphaTest = .4; } if (FACADE.test(n.name)) g.translate(MODULE_X, 0, 0); if (SHIFT[n.name]) g.translate(...SHIFT[n.name]); /* 壁燈的玻璃罩自己發亮 */ if (m.name === 'street_lamp_02_glass') { m.emissive.setHex(0xffb060); m.emissiveIntensity = 2.2; } m.vertexColors = false; if (aged) m.color.multiply(new THREE.Color(...aged)); if (m.name === 'rock_07') { m.roughnessMap = m.metalnessMap = null; m.roughness = .94; m.color.setRGB(.82, 1.02, 1.42); } /* 原素材是濕亮的紅褐石，改成乾燥無光澤 */ parts.push({ g, m }); }); }
  await shrinkAll(Object.values(out).flat().flatMap(({ m }) => Object.values(m).filter((v): v is THREE.Texture => v instanceof THREE.Texture))); return out;
}
/** 量化過的屬性還原成浮點，之後才能烘入變換、合併。頂點色不保留（顏色以貼圖為準），材質也要跟著關掉，否則整件會變全黑 */
function plain(g: THREE.BufferGeometry) { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = g.getAttribute(k); if (!a) continue; const v = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) v[i * a.itemSize + j] = a.getComponent(i, j); o.setAttribute(k, new THREE.BufferAttribute(v, a.itemSize)); } o.setIndex(g.index); return o; }
