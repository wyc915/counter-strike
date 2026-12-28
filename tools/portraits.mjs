/** 拍攝隊員大頭照 → src/assets/squad/*.webp，供靶場的角色選單使用
 *  修改隊員外觀並重新烘焙貼圖後執行：node tools/portraits.mjs（需求同 bake_maps.mjs） */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const root = fileURLToPath(new URL('..', import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright'), dir = root + 'src/assets/squad'; mkdirSync(dir, { recursive: true });
const server = await createServer({ root, server: { port: 0, watch: null, hmr: false }, logLevel: 'error' }); await server.listen();
const { SQUAD_IDS } = await server.ssrLoadModule('/src/core/squad.ts');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 576, height: 576 }, deviceScaleFactor: 1 }); p.on('pageerror', e => console.error(e.message));
await p.goto(server.resolvedUrls.local[0] + 'dev/actors.html'); await p.waitForFunction('window.V', null, { timeout: 60000 });
for (const id of SQUAD_IDS) {
  const u = await p.evaluate(async id => { await V.show(id); V.s.background.set(0x2e2a22); V.r.toneMappingExposure = .8; const y = V.cur.getObjectByName('head').getWorldPosition(new V.THREE.Vector3()).y + .055; V.shot([.34, y + .05, 1.1], [0, y, 0], 23); return V.r.domElement.toDataURL('image/png'); }, id);
  const q = spawnSync('python3', ['-c', 'import sys,io;from PIL import Image;Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB").resize((192,192),Image.LANCZOS).save(sys.argv[1],quality=84,method=6)', `${dir}/${id}.webp`], { input: Buffer.from(u.split(',')[1], 'base64') }); if (q.status) throw new Error(String(q.stderr)); console.log(id);
}
await b.close(); await server.close(); process.exit(0);
