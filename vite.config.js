import { defineConfig } from 'vite'

// 5180 so it can run next to the main app on 5173.
export default defineConfig({
  base: './',
  server: { host: 'localhost', port: 5180, strictPort: true },
  build: { chunkSizeWarningLimit: 900 },
})
