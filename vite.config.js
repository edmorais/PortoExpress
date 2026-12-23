import { defineConfig } from 'vite';

// Relative paths, because itch.io serves games from a subfolder.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
