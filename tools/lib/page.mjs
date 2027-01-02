// Shared by smoke, shot and perf: serves the game and opens it in the preinstalled Chromium.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build, createServer, preview } from 'vite';

const require = createRequire(import.meta.url);
function playwright() {
  try { return require('playwright'); } catch { return require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
}

/** built: test the files that would be published instead of the development server. */
export async function serve(built) {
  if (built) {
    await build({ logLevel: 'warn' });
    const s = await preview({ preview: { port: 0 }, logLevel: 'warn' });
    return { url: s.resolvedUrls.local[0], close: () => s.close() };
  }
  const s = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'warn' });
  await s.listen();
  return { url: s.resolvedUrls.local[0], close: () => s.close() };
}

export const SIZES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  strong: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
};

export async function browser() {
  return playwright().chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}

/** Open the game and wait until it can be played. Errors of the page are collected in `errors`; `bytes` is what was loaded before Play. */
export async function open(b, url, size, { query = '', scale } = {}) {
  const ctx = await b.newContext({ ...SIZES[size], ...(scale ? { deviceScaleFactor: scale } : {}) }), page = await ctx.newPage(), errors = [];
  let bytes = 0;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', async (r) => { bytes += Number(r.headers()['content-length'] ?? 0); });
  await page.goto(`${url}?test&quality=${size}${query}`);
  await page.waitForFunction(() => window.__test?.ready, null, { timeout: 150000 }).catch(() => { throw new Error('the game did not become ready: ' + errors.slice(0, 5).join(' | ')); });
  const start = bytes;
  // Without a graphics card drawing takes all the time that loading needs.
  await page.evaluate(() => { window.__test.paused = true; });
  await page.waitForFunction(() => window.__test.extras, null, { timeout: 180000 }).catch(() => { throw new Error('plants and poles did not arrive: ' + errors.slice(0, 5).join(' | ')); });
  return { page, errors, bytes: () => start, close: () => ctx.close() };
}

/** Put the camera at a place of data/config/places.json. Where the town is not loaded yet, the player goes there first. */
export const pose = (page, place) => page.evaluate(async (p) => {
  const t = window.__test, [x, y] = p.to;
  if (!t.tiles.under(x, y)) {
    t.me.place(x, 60, -y); t.tiles.around(x, y);
    for (let i = 0; i < 3000 && !t.tiles.complete; i++) { t.tiles.step(20); await new Promise((r) => setTimeout(r, 10)); }
    if (!t.tiles.complete) throw new Error(`the town round ${x}, ${y} did not load`);
  }
  const h = (a) => (p.onGround ? t.world.ground(a[0], 200, -a[1], 300) ?? 45 : 0);
  t.shot = { from: [p.from[0], h(p.from) + p.from[2], -p.from[1]], to: [p.to[0], h(p.to) + p.to[2], -p.to[1]], fov: p.fov };
  for (let i = 0; i < 3; i++) t.frame(1 / 60);
}, place);
