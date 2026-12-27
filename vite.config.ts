import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';

// GitHub Pages serves the project at https://alonvdev.github.io/GrandTheftEvenYehuda/
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/GrandTheftEvenYehuda/' : '/',
  plugins: [wasm()],
  worker: { format: 'es', plugins: () => [wasm()] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rolldownOptions: { input: ['index.html', 'map/index.html'] } },
}));
