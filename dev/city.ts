import * as THREE from 'three';
import { TIER } from '../src/render/quality';
import { makeCity } from '../src/core/city';
import { CityView } from '../src/world/cityview';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .5; r.shadowMap.enabled = true;
const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, .1, 2000), t0 = performance.now(), v = new CityView(r, makeCity(), sc, new THREE.Scene(), TIER); v.setExit(27, 92);
const V = { v, r, sc, build: performance.now() - t0, shot(p: number[], t: number[], fov = 70) { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.fov = fov; cam.position.set(p[0], p[1], p[2]); cam.lookAt(t[0], t[1], t[2]); cam.updateProjectionMatrix(); /* 傳入視角方向，否則背後的門窗才會被畫出來；多跑一次讓分兩格更新的陰影都到位 */ const yaw = Math.atan2(p[0] - t[0], p[2] - t[2]); v.night.on = true; v.update(3, cam.position, yaw); v.update(0, cam.position, yaw); const a = performance.now(); r.render(sc, cam); return [performance.now() - a, r.info.render.triangles, r.info.render.calls]; } }; Object.assign(window, { V });
