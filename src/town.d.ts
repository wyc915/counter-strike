/** 打包時先算好的地圖（vite.config.ts 的 townPlan）；開發時為 null */
declare module 'virtual:town' { export const plan: (() => Promise<import('./core/city').City>) | null; }
