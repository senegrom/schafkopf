import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { namedPackages, offlineBuild } from './scripts/offline-build.mjs';
import { pageWords } from './scripts/page-words.mjs';

// The site is served from a project page, so assets resolve relatively.
export default defineConfig({
  base: './',
  plugins: [svelte(), pageWords(), namedPackages(), offlineBuild()],
  worker: { plugins: () => [namedPackages()] },
  // The runtime of the network without its own binary, which the page loads by itself (src/lib/network.worker.js).
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', 'module', 'browser', 'development|production'] },
  build: {
    target: 'es2022',
    outDir: 'dist',
    // offlineBuild copies the files on its list, the manifest with its words.
    copyPublicDir: false,
  },
  server: {
    port: 5173,
    host: process.env.VITE_LAN ? '0.0.0.0' : '127.0.0.1',
  },
});
