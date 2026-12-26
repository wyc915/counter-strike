import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// `--mode single` 會輸出單一 HTML（給預覽頁用）；一般 build 直接部署到 Vercel
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1500 },
}));
