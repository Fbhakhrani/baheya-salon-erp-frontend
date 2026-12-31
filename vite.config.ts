import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { brandOf } from './src/app/brands.ts'

/** Fills the brand's name, icons and key into index.html, before the app's own code loads. */
function brandHtml(env: Record<string, string>): Plugin {
  const brand = brandOf(env.VITE_BRAND, { en: env.VITE_BRAND_NAME_EN, ar: env.VITE_BRAND_NAME_AR })
  const values: Record<string, string> = {
    BRAND_KEY: brand.key,
    BRAND_NAME: brand.nameEn,
    BRAND_FAVICON: brand.assets.favicon,
    BRAND_TOUCH_ICON: brand.assets.touchIcon,
    BRAND_APP_ICON: brand.assets.appIcon,
  }
  return {
    name: 'brand-html',
    transformIndexHtml: (html) => html.replace(/%(BRAND_[A-Z_]+)%/g, (token, key: string) => values[key] ?? token),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_PROXY ?? 'http://127.0.0.1:8000'

  return {
    plugins: [vue(), tailwindcss(), brandHtml(env)],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      // Same-origin in development so the session and CSRF cookies just work.
      proxy: {
        '/api': { target: apiTarget, changeOrigin: false },
        '/sanctum': { target: apiTarget, changeOrigin: false },
      },
    },
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (/vue|pinia|vue-router|vue-i18n/.test(id)) return 'vendor-vue'
              return 'vendor'
            }
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: false,
    },
  }
})
