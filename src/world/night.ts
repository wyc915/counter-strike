import * as THREE from 'three';
import { gap, type Rect } from '../core/town';
import { DAWN } from './daylight';
/** 夜間光照：上百盞路燈、霓虹與火桶以「格子查表」計算，每個像素最多算 4 盞；建物遮擋預先算成每盞燈一列的極座標距離圖 */
export interface Lamp { x: number; y: number; z: number; color: number; power: number; range: number; /** 1 只往下照（路燈），0 四面八方 */ down?: number; /** 0 穩定、1 接觸不良、2 火光、3 霓虹、4 警示閃燈 */ flick?: number }
/** 會擋光的牆或樓房：中心、半長與方向 */
export interface Blind { x: number; z: number; hx: number; hz: number; yaw: number; /** 門窗：這間屋子裡的燈照得出去 */ room?: Rect }
const SPAN = 456, CELLS = 256, RAYS = 512, MAX = 1200;
/** three 會複製 uniform；讓複製回傳自己，所有材質就共用同一份 */
const share = <T extends { clone(): unknown }>(o: T) => { o.clone = () => o; return o; };
const dt = (d: Uint8Array | Uint16Array | Float32Array, w: number, h: number, f: THREE.PixelFormat, t: THREE.TextureDataType, lin = false) => { const x = share(new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h, f, t)); x.minFilter = x.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; x.needsUpdate = true; return x; };
/** 有屋頂的地方：清晨時屋內照不到天光。編號與燈的編號併在同一張格子圖，不多佔貼圖 */
export interface Roof extends Rect { y: number; h: number }
const PACK = 2048, grid = new Float32Array(CELLS * CELLS * 4), data = new Float32Array((MAX + 1) * 4 * 4), wall = new Uint16Array(RAYS * (MAX + 1));
const U = {
  lampGrid: { value: dt(grid, CELLS, CELLS, THREE.RGBAFormat, THREE.FloatType) }, lampData: { value: dt(data, MAX + 1, 4, THREE.RGBAFormat, THREE.FloatType) }, lampWall: { value: dt(wall, RAYS, MAX + 1, THREE.RedFormat, THREE.HalfFloatType, true) },
  /** x 開關；y、z 兩盞投影燈的編號；w 清晨 */ night: { value: share(new THREE.Vector4(0, -1, -1, 0)) }, /** 投影燈的陰影濃度 */ shadeW: { value: share(new THREE.Vector2()) }, /** 手電筒：xy 晃動、z 亮度 */ torch: { value: share(new THREE.Vector3()) }, /** 雲飄移的時間 */ drift: { value: 0 },
};
U.lampWall.value.wrapS = THREE.RepeatWrapping;
for (const s of [THREE.ShaderLib.standard, THREE.ShaderLib.physical]) Object.assign(s.uniforms, U);
const C = THREE.ShaderChunk as Record<string, string>;
C.lights_physical_pars_fragment += /* glsl */`
uniform sampler2D lampGrid,lampData,lampWall; uniform vec4 night; uniform vec2 shadeW; uniform vec3 torch; uniform float drift;
${DAWN}
/** 在屋內離外牆多深；屋外為 0。eave 為離天花板多遠。deepIn 是清晨算陽光時已經算好的，後面直接沿用 */ float eave=9.,deepIn=-1.; vec4 cellIds; float indoor(vec3 p,vec4 hs){ for(int i=0;i<2;i++){ int j=int(hs[i])-1; if(j<0)continue; vec4 a=texelFetch(lampData,ivec2(j,2),0),b=texelFetch(lampData,ivec2(j,3),0); if(p.y>b.z+b.w+.03)continue; vec2 d=p.xz-a.xy,q=vec2(d.x*b.x-d.y*b.y,d.x*b.y+d.y*b.x); float e=min(a.z-abs(q.x),a.w-abs(q.y)); if(e>0.){ eave=b.z+b.w-p.y; return e; } } return 0.; }`;
// 清晨的陽光：只從雲的破口灑下來；影子圖範圍外的屋內不會被照到
C.lights_fragment_begin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
#ifdef STANDARD
if(night.x>.5&&night.w>.5){ vec3 sp=cameraPosition+(-vViewPosition)*mat3(viewMatrix); directLight.color*=.10+.90*breaks(sp,drift); cellIds=floor(texture2D(lampGrid,sp.xz/${SPAN.toFixed(1)}+.5)+.5); deepIn=indoor(sp,floor(cellIds/${PACK}.)); float e=smoothstep(.06,.2,deepIn); /* 牆與天花板的接縫比影子圖的一格還窄，會漏光 */ directLight.color*=1.-e*(length(vViewPosition)>44.?1.:1.-smoothstep(.06,.24,eave)); }
#endif`);
// 霧色跟著方向變：朝太陽是暖的
C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', '#ifdef STANDARD\nvec3 fogTint=night.w>.5?dawnRim((-vViewPosition)*mat3(viewMatrix)):fogColor;\n#else\nvec3 fogTint=fogColor;\n#endif\ngl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );');
C.lights_fragment_end += /* glsl */`
#ifdef STANDARD
if(night.x>.5){
  vec3 wp=cameraPosition+(-vViewPosition)*mat3(viewMatrix); vec4 ids=deepIn<0.?floor(texture2D(lampGrid,wp.xz/${SPAN.toFixed(1)}+.5)+.5):cellIds,hs=floor(ids/${PACK}.); ids-=hs*${PACK}.; if(night.w>.5){ float e=deepIn<0.?indoor(wp,hs):deepIn,k=mix(1.,mix(.46,.17,smoothstep(.3,3.,e)),smoothstep(.06,.2,e)); reflectedLight.indirectDiffuse*=k; reflectedLight.indirectSpecular*=k; } IncidentLight nl; nl.visible=true; vec3 bounce=vec3(0.);
  vec2 sh=vec2(1.);
  #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 1
  if(receiveShadow)sh=mix(vec2(1.),vec2(getShadow(spotShadowMap[0],spotLightShadows[0].shadowMapSize,1.,spotLightShadows[0].shadowBias,spotLightShadows[0].shadowRadius,vSpotLightCoord[0]),getShadow(spotShadowMap[1],spotLightShadows[1].shadowMapSize,1.,spotLightShadows[1].shadowBias,spotLightShadows[1].shadowRadius,vSpotLightCoord[1])),shadeW);
  #endif
  for(int i=0;i<4;i++){ int id=int(ids[i])-1; if(id<0)break; vec4 a=texelFetch(lampData,ivec2(id,0),0),b=texelFetch(lampData,ivec2(id,1),0); vec3 d=a.xyz-wp; float r2=dot(d,d); if(r2>a.w*a.w)continue; float r=sqrt(r2),w=1.-r2*r2/(a.w*a.w*a.w*a.w); vec3 L=d/r;
    float at=w*w/(r2+.9); at*=mix(1.,mix(.015,1.,smoothstep(.12,.74,L.y)),b.w); float h=length(d.xz),D=textureLod(lampWall,vec2(atan(-d.z,-d.x)/6.283185+.5,(float(id)+.5)/${(MAX + 1).toFixed(1)}),0.).r; at*=1.-smoothstep(D+.3,D+1.1,h); bounce+=b.rgb*at;
    at*=id==int(night.y)?sh.x:id==int(night.z)?sh.y:1.;
    nl.color=b.rgb*at; nl.direction=mat3(viewMatrix)*L; RE_Direct(nl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
  reflectedLight.indirectDiffuse+=bounce*material.diffuseColor*.013;
  if(torch.z>0.){ vec3 d=-vViewPosition-vec3(.2,-.18,.1); float r2=dot(d,d),r=sqrt(r2),c=dot(d/r,normalize(vec3(torch.xy,-1.))); float k=smoothstep(.885,.985,c)*.55+smoothstep(.955,.998,c)*.75+smoothstep(.72,.93,c)*.13; k*=.98+.02*sin(acos(min(c,1.))*90.);
    nl.color=vec3(1.,.93,.80)*torch.z*k/(r2+30.)*smoothstep(46.,14.,r); nl.direction=-d/r; RE_Direct(nl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
}
#endif`;
const half = THREE.DataUtils.toHalfFloat, col = new THREE.Color();
export class Night {
  readonly lamps: Lamp[] = []; private rgb: number[][] = []; private near: number[] = []; private vis: Float32Array[] = []; readonly torch = U.torch.value; time = 0;
  readonly spots = [0, 1].map(() => { const s = new THREE.SpotLight(0xffffff, 0, 24, 1.12); s.castShadow = true; s.shadow.mapSize.setScalar(1024); s.shadow.camera.near = .8; s.shadow.camera.far = 17; s.shadow.bias = -.0012; s.shadow.normalBias = .05; s.shadow.radius = 3; s.shadow.autoUpdate = false; return s; }); private held = [-1, -1]; private w = [0, 0];
  /** 體積光與鏡頭後製用：離相機最近的幾盞 */ readonly glow = Array.from({ length: 10 }, () => new THREE.Vector4()); readonly glowC = Array.from({ length: 10 }, () => new THREE.Vector4());
  add(l: Lamp) { if (this.lamps.length >= MAX) throw new Error('燈光數量超過上限'); return this.lamps.push(l) - 1; }
  set on(v: boolean) { U.night.value.x = +v; }
  /** 清晨：路燈多半快熄了，屋裡的燈還看得出來 */ set day(v: boolean) { U.night.value.w = +v; } get day() { return U.night.value.w > 0; }
  drift(t: number) { U.drift.value = t; }
  /** 算出每盞燈看得到多遠，再把影響最大的 4 盞寫進每一格 */
  build(walls: Blind[], roofs: Roof[] = []) {
    const B = walls.map(b => ({ ...b, c: Math.cos(b.yaw), s: Math.sin(b.yaw) }));
    this.lamps.forEach((l, i) => { data.set([l.x, l.y, l.z, l.range], i * 4); col.setHex(l.color); this.rgb[i] = [col.r * l.power, col.g * l.power, col.b * l.power]; const near = B.map(b => { const x = l.x - b.x, z = l.z - b.z; return { b, u: x * b.c - z * b.s, v: x * b.s + z * b.c }; }).filter(({ b, u, v }) => { const p = Math.abs(u) - b.hx, q = Math.abs(v) - b.hz; return Math.hypot(Math.max(0, p), Math.max(0, q)) < l.range && (p >= 0 || q >= 0) && !(b.room && gap(b.room, l.x, l.z) < 0); }), v = this.vis[i] = new Float32Array(RAYS);
      for (let k = 0; k < RAYS; k++) { const a = ((k + .5) / RAYS - .5) * Math.PI * 2, dx = Math.cos(a) || 1e-6, dz = Math.sin(a) || 1e-6; let t = 60; for (const { b, u, v } of near) { const du = dx * b.c - dz * b.s || 1e-6, dv = dx * b.s + dz * b.c || 1e-6, p0 = (-b.hx - u) / du, p1 = (b.hx - u) / du, q0 = (-b.hz - v) / dv, q1 = (b.hz - v) / dv, lo = Math.max(Math.min(p0, p1), Math.min(q0, q1)), hi = Math.min(Math.max(p0, p1), Math.max(q0, q1)); if (hi > lo && hi > 0) t = Math.min(t, Math.max(lo, 0)); } v[k] = t; wall[i * RAYS + k] = half(t); } });
    // 每格最多 4 盞：格內與邊緣取 9 點，依各燈在某一點佔的亮度比例挑選。牆邊的格子才不會被屋外的強光佔滿、把屋內的燈擠掉
    const S = SPAN / CELLS, id = (v: number) => Math.floor((v / SPAN + .5) * CELLS), cells = new Map<number, number[]>(); grid.fill(0);
    this.lamps.forEach((q, n) => { const r = q.range + 1.4; for (let j = Math.max(0, id(q.z - r)); j <= Math.min(CELLS - 1, id(q.z + r)); j++) for (let i = Math.max(0, id(q.x - r)); i <= Math.min(CELLS - 1, id(q.x + r)); i++) { const o = j * CELLS + i, l = cells.get(o); if (l) l.push(n); else cells.set(o, [n]); } });
    for (const [o, l] of cells) { const share = new Float32Array(l.length), at = new Float32Array(l.length); for (let k = 0; k < 9; k++) { const x = (o % CELLS + .5 + (k % 3 - 1) * .66) * S - SPAN / 2, z = (Math.floor(o / CELLS) + .5 + (Math.floor(k / 3) - 1) * .66) * S - SPAN / 2; let sum = 0; l.forEach((n, i) => { const q = this.lamps[n]; sum += at[i] = this.reach(n, x, q.y > 9 ? q.y - 6 : 1, z, .3); }); if (sum > 0) at.forEach((v, i) => { share[i] = Math.max(share[i], v / sum); }); }
      [...l.keys()].filter(i => share[i] > 0).sort((a, b) => share[b] - share[a]).slice(0, 4).forEach((i, k) => { grid[o * 4 + k] = l[i] + 1; }); }
    roofs.forEach((q, i) => { data.set([q.x, q.z, q.w / 2, q.d / 2], (2 * (MAX + 1) + i) * 4); data.set([Math.cos(q.yaw), Math.sin(q.yaw), q.y, q.h], (3 * (MAX + 1) + i) * 4); const r = Math.hypot(q.w, q.d) / 2 + S; for (let j = Math.max(0, id(q.z - r)); j <= Math.min(CELLS - 1, id(q.z + r)); j++) for (let n = Math.max(0, id(q.x - r)); n <= Math.min(CELLS - 1, id(q.x + r)); n++) { const o = (j * CELLS + n) * 4; if (gap(q, (n + .5) * S - SPAN / 2, (j + .5) * S - SPAN / 2) > S * .75) continue; for (const k of [0, 1]) if (grid[o + k] < PACK) { grid[o + k] += (i + 1) * PACK; break; } } });
    U.lampGrid.value.needsUpdate = U.lampWall.value.needsUpdate = true; this.flicker();
  }
  /** 某盞燈到某點的照度（不含顏色） */
  private reach(n: number, x: number, y: number, z: number, slack = .4) { const l = this.lamps[n], dx = x - l.x, dz = z - l.z, h = Math.hypot(dx, dz); if (h > l.range + slack) return 0; const k = Math.floor((Math.atan2(dz, dx) / Math.PI / 2 + .5) * RAYS) % RAYS; if (h > this.vis[n][k] + slack) return 0; const r2 = h * h + (l.y - y) ** 2, w = Math.max(.001, 1 - (r2 / l.range ** 2) ** 2), up = (l.y - y) / Math.sqrt(r2); return l.power * w * w / (r2 + .9) * (l.down ? .015 + .985 * THREE.MathUtils.smoothstep(up, .12, .74) : 1); }
  private flicker() { const t = this.time; this.lamps.forEach((l, i) => { const s = i * 7.31; let f = l.flick === 1 ? (Math.sin(t * 1.3 + s) + Math.sin(t * .47 + s * 2) > .55 ? (Math.sin(t * 47 + s) * Math.sin(t * 31 + s) > 0 ? .15 : .9) : 1) : l.flick === 2 ? .8 + .16 * Math.sin(t * 9 + s) + .12 * Math.sin(t * 17.3 + s * 3) : l.flick === 3 ? (Math.sin(t * .9 + s) > .965 ? .25 : 1) : l.flick === 4 ? (Math.sin(t * 3.4 + s) > .1 ? 1 : .04) : 1; const c = this.rgb[i]; if (this.day) f *= l.down ? .22 : l.flick === 2 ? .8 : .5; this.level[i] = f; data.set([c[0] * f, c[1] * f, c[2] * f, l.down ?? 0], (MAX + 1 + i) * 4); }); U.lampData.value.needsUpdate = true; }
  readonly level: number[] = [];
  /** 玩家所在位置的光：給第一人稱模型用。回傳主光方向（世界座標）與顏色 */
  sample(p: THREE.Vector3, dir: THREE.Vector3, c: THREE.Color) { dir.set(0, 0, 0); c.setRGB(0, 0, 0); this.lamps.forEach((l, i) => { const e = this.reach(i, p.x, p.y, p.z) * (this.level[i] ?? 1); if (e <= 0) return; const k = this.rgb[i], q = e / l.power; c.r += k[0] * q; c.g += k[1] * q; c.b += k[2] * q; const r = Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z); dir.x += (l.x - p.x) / r * e; dir.y += (l.y - p.y) / r * e; dir.z += (l.z - p.z) / r * e; }); }
  update(delta: number, at: THREE.Vector3, fwd: THREE.Vector3) {
    this.time += delta; this.flicker(); const d = this.lamps.map((l, i) => { const dx = l.x - at.x, dz = l.z - at.z, r = Math.hypot(dx, dz); return [r - Math.min(6, (dx * fwd.x + dz * fwd.z) * .25) + (l.power < 60 ? 8 : 0), i] as [number, number]; }).sort((a, b) => a[0] - b[0]); this.near = d.slice(0, 10).map(q => q[1]);
    // 最近兩盞路燈投射真正的陰影；換燈時先淡出再淡入
    const road = d.filter(q => this.lamps[q[1]].down).slice(0, 2).map(q => q[1]); for (const k of [0, 1]) { const want = road.includes(this.held[k]); if (!want) { this.w[k] = Math.max(0, this.w[k] - delta * 4); if (this.w[k] <= 0) { const n = road.find(i => !this.held.includes(i)); if (n !== undefined) { this.held[k] = n; const l = this.lamps[n], s = this.spots[k]; s.position.set(l.x, l.y - .1, l.z); s.target.position.set(l.x, 0, l.z + .01); s.updateMatrixWorld(); s.target.updateMatrixWorld(); } } } else this.w[k] = Math.min(1, this.w[k] + delta * 4); }
    U.night.value.y = this.held[0]; U.night.value.z = this.held[1]; U.shadeW.value.set(this.w[0], this.w[1]);
    for (let k = 0; k < 10; k++) { const n = this.near[k], l = this.lamps[n], g = this.glow[k], c = this.glowC[k]; if (!l) { c.set(0, 0, 0, 0); continue; } const f = this.level[n] * THREE.MathUtils.smoothstep(95 - d[k][0], 0, 25); g.set(l.x, l.y, l.z, l.down ?? 0); c.set(this.rgb[n][0] * f, this.rgb[n][1] * f, this.rgb[n][2] * f, l.range); }
  }
}
