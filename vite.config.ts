import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';
/** 單檔版沒有其他檔案可連：分頁圖示內嵌，其餘圖示連結移除 */
const inlineIcon = { name: 'inline-icon', transformIndexHtml: { order: 'pre' as const, handler: (h: string) => h.replace(/<link rel="(?:apple-touch-icon|manifest)"[^>]*>|<link rel="icon" href="\/icon-48[^>]*>/g, '').replace('"/icon.svg"', `"data:image/svg+xml;base64,${readFileSync('public/icon.svg').toString('base64')}"`) } };
// `--mode single` 會輸出單一 HTML（給預覽頁用）；一般 build 直接部署到 Vercel
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [inlineIcon, viteSingleFile()] : [],
  publicDir: mode === 'single' ? false as const : 'public',
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1500 },
}));
