import { defineConfig, type Plugin } from 'vitest/config';
import preact from '@preact/preset-vite';
import { resolve } from 'node:path';

/**
 * Cloudflare Web Analytics (sin cookies). Inyecta el beacon solo en el build y solo si existe
 * VITE_CF_BEACON_TOKEN (en CI viene de la variable del repo CF_BEACON_TOKEN). Sin token, el HTML queda igual.
 */
export function cloudflareAnalytics(token = process.env.VITE_CF_BEACON_TOKEN?.trim()): Plugin {
  return {
    name: 'cloudflare-web-analytics',
    apply: 'build',
    transformIndexHtml() {
      if (!token) return [];
      if (!/^[0-9a-f]{32}$/i.test(token)) throw new Error('VITE_CF_BEACON_TOKEN no tiene el formato de token de Cloudflare (32 caracteres hex).');
      return [{
        tag: 'script',
        attrs: {
          defer: true,
          src: 'https://static.cloudflareinsights.com/beacon.min.js',
          'data-cf-beacon': JSON.stringify({ token }),
        },
        injectTo: 'body',
      }];
    },
  };
}

export default defineConfig({
  base: '/solteros-rosario/',
  plugins: [preact(), cloudflareAnalytics()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        metodologia: resolve(import.meta.dirname, 'metodologia.html'),
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
