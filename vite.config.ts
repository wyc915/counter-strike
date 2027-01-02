import { defineConfig, type Plugin, runnerImport } from 'vite';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
/** 首頁的版號：package.json 的版本加上這次打包的 commit（Vercel 提供環境變數，本機問 git），兩人連線前可核對版本是否相同 */
const commit = () => { try { return process.env.VERCEL_GIT_COMMIT_SHA || execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return ''; } };
const version = { name: 'version', transformIndexHtml: (h: string) => h.replace('%VERSION%', [JSON.parse(readFileSync('package.json', 'utf8')).version, commit().trim().slice(0, 7)].filter(Boolean).join('.')) };
/** 試玩頁沒有 public/ 裡的檔案：分頁圖示內嵌，其餘圖示連結移除 */
const inlineIcon = { name: 'inline-icon', transformIndexHtml: { order: 'pre' as const, handler: (h: string) => h.replace(/<link rel="(?:apple-touch-icon|manifest)"[^>]*>|<link rel="icon" href="\/icon-48[^>]*>/g, '').replace('"/icon.svg"', `"data:image/svg+xml;base64,${readFileSync('public/icon.svg').toString('base64')}"`) } };
/** 地圖每次產生的結果都相同，打包時先算好存成一個檔案，玩家直接讀取；開發與測試時仍當場產生 */
const townPlan = (): Plugin => { let build = false; return { name: 'town-plan', config(_, env) { build = env.command === 'build'; }, resolveId: id => id.startsWith('virtual:town') ? '\0' + id : undefined,
  async load(id) { if (id === '\0virtual:town') return build ? "export const plan = () => import('virtual:town-plan').then(m => m.default);" : 'export const plan = null;'; if (id !== '\0virtual:town-plan') return; const { module } = await runnerImport<typeof import('./src/core/city')>('./src/core/city.ts', { configFile: false, logLevel: 'error' }); return `export default JSON.parse(${JSON.stringify(JSON.stringify(module.makeCity()))});`; } }; };
// `--mode page` 輸出試玩頁（dist-page）：路徑為相對路徑，模型內嵌於 JS，圖檔與聲音為獨立檔案；一般 build 直接部署到 Vercel
export default defineConfig(({ mode }) => ({
  base: mode === 'page' ? './' : '/', plugins: mode === 'page' ? [version, inlineIcon, townPlan()] : [version, townPlan()], publicDir: mode === 'page' ? false as const : 'public',
  build: { outDir: mode === 'page' ? 'dist-page' : 'dist', chunkSizeWarningLimit: mode === 'page' ? 9000 : 1500, assetsInlineLimit: mode === 'page' ? (f: string) => /\.(bin|glb)$/.test(f) ? true : undefined : undefined,
    // 試玩頁檔名不加雜湊，更新時只需上傳有變動的檔案
    ...(mode === 'page' ? { rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } } : {}) },
}));
