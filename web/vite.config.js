import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { pageWords } from './scripts/page-words.mjs';

// The site is served from a project page, so assets resolve relatively.
export default defineConfig({
  base: './',
  plugins: [svelte(), pageWords()],
  build: { target: 'es2022', outDir: 'dist' },
  server: {
    port: 5173,
    host: process.env.VITE_LAN ? '0.0.0.0' : '127.0.0.1',
  },
});
