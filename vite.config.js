import { defineConfig } from 'vite';

export default defineConfig({
  // Root is the project directory (index.html lives here)
  root: '.',

  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Single-file output — no code splitting for a game
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },

  server: {
    port: 3000,
    open: true,
  },

  preview: {
    port: 4000,
  },
});
