import * as THREE from 'three';
import { makeCity } from '../src/core/city';
import { CityView } from '../src/world/cityview';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .5; r.shadowMap.enabled = true;
const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, .1, 2000), t0 = performance.now(), v = new CityView(r, makeCity(), sc, new THREE.Scene(), location.search.includes('low') ? 0 : 1); v.setExit(27, 92);
const V = { v, r, sc, build: performance.now() - t0, shot(p: number[], t: number[], fov = 70) { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.fov = fov; cam.position.set(p[0], p[1], p[2]); cam.lookAt(t[0], t[1], t[2]); cam.updateProjectionMatrix(); v.update(3, cam.position); const a = performance.now(); r.render(sc, cam); return [performance.now() - a, r.info.render.triangles, r.info.render.calls]; } }; Object.assign(window, { V });
