import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  oxc: { jsx: { runtime: 'automatic' } },
  build: {
    copyPublicDir: false,
    lib: {
      entry: { index: 'src/entry.ts', giphy: 'src/giphy.ts' },
      formats: ['es'],
      fileName: (_format, entryName) => entryName + '.js',
      cssFileName: 'style',
    },
    cssMinify: false,
    rollupOptions: {
      external: /^(react(?:-dom)?|lucide-react|motion)(\/|$)/,
      output: { banner: '\'use client\';' },
    },
  },
});
