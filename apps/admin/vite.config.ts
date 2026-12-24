import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Admin chạy dưới /admin/ cùng origin với website và API, để dùng chung cookie refresh (Path=/api/v1/auth).
 * Dev: Vite chuyển /api sang API (mặc định http://127.0.0.1:4000). Vercel: website chuyển /admin/* sang project Admin.
 * Bản Preview của Vercel (VERCEL_ENV=preview) build ở chế độ chỉ đọc, trừ khi PREVIEW_ALLOW_WRITES=true (xem src/lib/api.ts).
 */
const API_ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:4000';
const PREVIEW_READ_ONLY = process.env.VERCEL_ENV === 'preview' && process.env.PREVIEW_ALLOW_WRITES !== 'true';

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  define: { __PREVIEW_READ_ONLY__: JSON.stringify(PREVIEW_READ_ONLY) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy: { '/api': { target: API_ORIGIN, changeOrigin: false } } },
  preview: { port: 5173, strictPort: true, proxy: { '/api': { target: API_ORIGIN, changeOrigin: false } } },
  build: { outDir: 'dist', sourcemap: false },
});
