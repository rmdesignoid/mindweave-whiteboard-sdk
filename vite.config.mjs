import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  oxc: { jsx: { runtime: 'automatic' } },
  build: {
    lib: {
      entry: 'src/entry.ts',
      formats: ['es'],
      fileName: 'index',
      cssFileName: 'style',
    },
    cssMinify: false,
    rollupOptions: {
      external: /^(react(?:-dom)?|lucide-react|motion)(\/|$)/,
      output: { banner: '\'use client\';' },
    },
  },
});
