import { defineConfig } from 'vite';

// Ścieżki względne: ten sam build działa lokalnie i pod /<repo>/ na GitHub Pages.
export default defineConfig({ base: './', worker: { format: 'es' }, build: { chunkSizeWarningLimit: 1500 } });
