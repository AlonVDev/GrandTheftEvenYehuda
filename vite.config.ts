import { readFile, readdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { deflateRaw } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import wasm from 'vite-plugin-wasm';
import { sorted } from './src/world/packed.ts';

/** Writes a packed copy beside every model, for the published game. Devices too old to unpack take the plain one. */
function pack(): Plugin {
  const deflate = promisify(deflateRaw); let to = 'dist';
  return {
    name: 'pack-models', apply: 'build', configResolved: (c) => { to = c.build.outDir; },
    async closeBundle() {
      const files = (await readdir(to, { recursive: true })).filter((f) => /\.glb$|cars[/\\]fleet\w*\.bin$/.test(f));
      for (let i = 0; i < files.length; i += 8) await Promise.all(files.slice(i, i + 8).map(async (f) => { const b = new Uint8Array(await readFile(`${to}/${f}`)); await writeFile(`${to}/${f}.z`, await deflate(f.endsWith('.glb') ? sorted(b) : b, { level: 9 })); }));
    },
  };
}

// GitHub Pages serves the project at https://alonvdev.github.io/GrandTheftEvenYehuda/
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/GrandTheftEvenYehuda/' : '/',
  plugins: [wasm(), pack()],
  worker: { format: 'es', plugins: () => [wasm()] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rolldownOptions: { input: ['index.html', 'map/index.html'] } },
}));
