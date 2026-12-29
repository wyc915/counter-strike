/** 烘焙人物貼圖 → src/assets/maps/*.webp 與 src/assets/maps.json
 *  修改 src/actors 的皮膚、衣服、護甲、手臂著色器或外觀參數後執行：node tools/bake_maps.mjs [角色…]
 *  需要 playwright（任一處安裝皆可）與 python3 + Pillow。 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const root = fileURLToPath(new URL('..', import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright'), dir = root + 'src/assets/maps', info = root + 'src/assets/maps.json';
mkdirSync(dir, { recursive: true });
const PY = `import sys;from PIL import Image
o,m,n,q,k=sys.argv[1:];n=int(n);k=int(k)
Image.frombytes(m,(n,n),sys.stdin.buffer.read()).transpose(Image.FLIP_TOP_BOTTOM).resize((n//k,n//k),Image.BOX).save(o,quality=int(q),method=6,exact=True)`;
const save = (file, mode, size, quality, raw, shrink = 1) => { const p = spawnSync('python3', ['-c', PY, file, mode, String(size), String(quality), String(shrink)], { input: raw }); if (p.status) throw new Error(String(p.stderr)); };
const pick = (raw, k) => { const o = Buffer.alloc(raw.length / 4 * k); for (let i = 0, j = 0; i < raw.length; i += 4) for (let c = 0; c < k; c++) o[j++] = raw[i + c]; return o; };
const server = await createServer({ root, server: { port: 0, watch: null, hmr: false }, logLevel: 'error' }); await server.listen();
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', e => console.error(e.message));
await p.goto(server.resolvedUrls.local[0] + 'dev/bake.html'); await p.waitForFunction('window.names', null, { timeout: 60000 });
const all = JSON.parse(readFileSync(info, 'utf8')), want = process.argv.slice(2);
for (const who of await p.evaluate('names')) {
  if (want.length && !want.includes(who)) continue;
  for (const { name, hash, size, span, layers } of await p.evaluate(n => window.bake(n), who)) {
    all[name] = { hash, span }; const f = l => `${dir}/${name}.${l}.webp`, L = Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, Buffer.from(v, 'base64')]));
    const solid = name !== 'crawler-skin' && !name.endsWith('cloth') && !name.endsWith('sleeve'); // 外部模型的細節主要在法線貼圖，粗糙度與高度用一半解析度以控制下載量
    const ext = L.n && /-(skin|head|axe)$/.test(name), k = ext ? 2 : 1; save(f('c'), solid ? 'RGB' : 'RGBA', size, ext ? 82 : 90, solid ? pick(L.c, 3) : L.c);
    save(f('r'), 'L', size, 80, L.r, k); save(f('h'), 'L', size, ext ? 86 : 92, L.h, k); if (L.n) save(f('n'), 'RGB', size, ext ? 68 : 90, pick(L.n, 3)); console.log(name, size);
  }
}
writeFileSync(info, JSON.stringify(all, null, 1) + '\n'); await b.close(); await server.close(); process.exit(0);
