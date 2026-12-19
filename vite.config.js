import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    open: true,
    watch: {
      ignored: [
        '**/posts/**',
        '**/*.crdownload',
        '**/*.tmp',
        '**/dist/**',
      ],
    },
  },
});
