import * as THREE from 'three';
import type { Circle } from '../core/zone';
/** 安全區邊界：半透明光牆，會被建築擋住 */
export class ZoneWall {
  readonly mesh: THREE.Mesh; private u = { t: { value: 0 }, r: { value: 1 } };
  constructor() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true).translate(0, .5, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'varying vec3 w; varying vec2 q; void main(){ q=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'uniform float t,r; varying vec3 w; varying vec2 q; void main(){ float a=q.x*6.2832*r, h=w.y; float base=exp(-h*.9)*.9, bars=smoothstep(.93,1.,sin(a*1.6+sin(h*.35+t)*.6)*.5+.5)*.16, wave=smoothstep(.90,1.,sin(h*1.1-t*2.2)*.5+.5)*.14, fade=1.-smoothstep(6.,38.,h), near=smoothstep(.4,3.,distance(w,cameraPosition)); gl_FragColor=vec4(vec3(.25,.62,1.)*2.2,(.10+base+bars+wave)*fade*mix(.35,1.,near)); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  update(dt: number, c: Circle | null) { this.mesh.visible = !!c && c.r > .05; if (!c) return; this.u.t.value += dt; this.u.r.value = c.r; this.mesh.position.set(c.x, 0, c.z); this.mesh.scale.set(c.r, 38, c.r); }
}
