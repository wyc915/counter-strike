/** 介紹頁的槍枝與怪物圖片 → src/assets/intro/gun_*.webp、kin_*.webp（去背）
 *  改了模型外觀後執行：node tools/intro_shots.mjs [名稱…]，例如 node tools/intro_shots.mjs akm cow
 *  需要 playwright 與 python3 + Pillow。場景照 scene_*.webp 是遊戲內截圖，另外擷取。 */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const root = fileURLToPath(new URL('..', import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright'), dir = root + 'src/assets/intro', want = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const PY = `import sys,io;from PIL import Image
o,w,h=sys.argv[1:];i=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGBA');i=i.crop(i.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox());i.thumbnail((int(w),int(h)),Image.LANCZOS);i.save(o,quality=82,method=6);print(o.split('/')[-1],i.size)`;
const save = (name, url, w, h) => { const p = spawnSync('python3', ['-c', PY, `${dir}/${name}.webp`, String(w), String(h)], { input: Buffer.from(url.split(',')[1], 'base64') }); if (p.status) throw new Error(String(p.stderr)); process.stdout.write(p.stdout); };
const server = await createServer({ root, server: { port: 0, watch: null, hmr: false }, logLevel: 'error' }); await server.listen();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => console.error(e.message));
await p.addInitScript(() => sessionStorage.setItem('skip-intro', '1')); await p.goto(server.resolvedUrls.local[0] + '?medium'); await p.waitForFunction('window.dbg');
const names = await p.evaluate(async () => {
  await dbg.game.ready; document.getElementById('gate').click(); document.getElementById('to-gallery').click(); while (dbg.mode !== 'gallery' || !document.getElementById('loading').hidden) await new Promise(ok => setTimeout(ok, 100));
  const { THREE: T, r, armory, gallery } = dbg; r.setAnimationLoop(null); let scene; const draw = r.render.bind(r); r.render = s => { scene = s; }; gallery.frame(0); r.render = draw;
  for (const o of scene.children) if (o.material?.isShaderMaterial) o.visible = false; for (const o of [...scene.children]) if (o.isGroup) o.visible = false;
  /** 依模型在鏡頭裡的範圍取景：先擺方向，再調距離把頂點全部收進畫面 */
  const cam = new T.PerspectiveCamera(18, 1, .01, 50), snap = (o, yaw, pitch) => { scene.add(o); o.updateMatrixWorld(true); const q = new T.Vector3(), P = []; o.traverseVisible(m => { const a = m.isMesh && m.geometry.attributes.position; if (!a) return; for (let i = 0, k = Math.max(1, a.count >> 9); i < a.count; i += k) P.push((m.isSkinnedMesh ? m.getVertexPosition(i, q) : q.fromBufferAttribute(a, i)).applyMatrix4(m.matrixWorld).clone()); });
    const box = new T.Box3().setFromPoints(P), c = box.getCenter(new T.Vector3()), d = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); let R = 0; for (const v of P) R = Math.max(R, v.distanceTo(c)); cam.position.copy(c).addScaledVector(d, R / Math.sin(9 * Math.PI / 180) * .98); cam.lookAt(c); cam.updateMatrixWorld(); r.setPixelRatio(1); r.setSize(1400, 1400, false); r.toneMappingExposure = 1; draw(scene, cam); scene.remove(o); return r.domElement.toDataURL(); };
  window.gunShot = id => { const g = armory.get(id), o = new T.Group(); g.root.position.set(0, 0, 0); g.root.rotation.set(0, 0, 0); g.root.scale.setScalar(1); o.add(g.root); o.scale.setScalar(g.show.scale); return snap(o, -.16, .10); };
  window.kinShot = async (id, look) => { const C = dbg.game.creatures; await C.load(look); const v = C.exhibit(id, look), o = new T.Group(); v.m.time = 1.1; v.group.traverse(q => { if (q.name === 'thin-smoke') q.visible = false; }); o.add(v.group); o.scale.setScalar(.57 / Math.max(1.5, v.rig.A.height)); return snap(o, C.constructor && v.rig.A.body?.span ? .95 : .5, .06); };
  const { KIN, MONSTERS } = await import('/src/data/monsters.ts'), kin = KIN.flatMap(k => k.of.map(q => [q[0], q[1]])); return { guns: armory.ids, kin: [...kin, ...Object.keys(MONSTERS).filter(m => !kin.some(q => q[0] === m)).map(m => [m, m])] };
});
for (const id of names.guns) if (!want.length || want.includes(id)) save('gun_' + id, await p.evaluate(n => window.gunShot(n), id), 720, 420);
for (const [id, look] of names.kin) if (!want.length || want.includes(look)) save('kin_' + look, await p.evaluate(([a, c]) => window.kinShot(a, c), [id, look]), 620, 760);
await b.close(); await server.close(); process.exit(0);
