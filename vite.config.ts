import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { siteConfigPlugin } from './build/site-config.ts'

export default defineConfig(async ({ mode, isPreview }) => ({
  plugins: [vue(), ...(isPreview ? [] : [await siteConfigPlugin(loadEnv(mode, '.', 'WUJI_'))])],
  base: './',
}))
