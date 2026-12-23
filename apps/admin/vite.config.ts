import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Admin chạy dưới /admin/ cùng origin với website và API, để dùng chung cookie refresh (Path=/api/v1/auth).
 * Dev: Vite chuyển /api sang API (mặc định http://127.0.0.1:4000). Production: Nginx phục vụ dist/ ở /admin/.
 */
const API_ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy: { '/api': { target: API_ORIGIN, changeOrigin: false } } },
  preview: { port: 5173, strictPort: true, proxy: { '/api': { target: API_ORIGIN, changeOrigin: false } } },
  build: { outDir: 'dist', sourcemap: false },
});
