import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { deflateRaw } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import wasm from 'vite-plugin-wasm';
import { sorted } from './src/world/packed.ts';

/** Writes files.json for public/sw.js: the mark of every file the game may ask for. Plain models are left out: they have a packed copy. */
async function marks(to: string) {
  const all = await readdir(to, { recursive: true, withFileTypes: true }), names = all.filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.slice(to.length + 1).replaceAll('\\', '/')), there = new Set(names), out: Record<string, string> = {};
  for (const n of names.sort()) if (!n.startsWith('map/') && !/^(index\.html|sw\.js|files\.json)$/.test(n) && !there.has(`${n}.z`)) out[n] = createHash('sha256').update(await readFile(`${to}/${n}`)).digest('hex').slice(0, 16);
  await writeFile(`${to}/files.json`, JSON.stringify(out));
}

/** Writes a packed copy beside every model, for the published game. Devices too old to unpack take the plain one. */
function pack(): Plugin {
  const deflate = promisify(deflateRaw); let to = 'dist';
  return {
    name: 'pack-models', apply: 'build', configResolved: (c) => { to = c.build.outDir; },
    async closeBundle() {
      const files = (await readdir(to, { recursive: true })).filter((f) => /\.glb$|(cars[/\\]fleet\w*|people[/\\]moves)\.bin$/.test(f));
      for (let i = 0; i < files.length; i += 8) await Promise.all(files.slice(i, i + 8).map(async (f) => { const b = new Uint8Array(await readFile(`${to}/${f}`)); await writeFile(`${to}/${f}.z`, await deflate(f.endsWith('.glb') ? sorted(b) : b, { level: 9 })); }));
      await marks(to);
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
