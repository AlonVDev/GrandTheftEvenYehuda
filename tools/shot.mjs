// npm run shot -- <place> [desktop|phone]: the game beside the reference picture, as one image in out/shots/.
// Places are in data/config/places.json. Reference pictures (White City at the same spot) are kept in out/reference/, not in git.
import fs from 'node:fs';
import { browser, open, pose, serve } from './lib/page.mjs';

const places = JSON.parse(fs.readFileSync('data/config/places.json', 'utf8')), names = Object.keys(places).filter((k) => k !== 'note');
const args = process.argv.slice(2), size = args.find((a) => a === 'phone' || a === 'desktop') ?? 'desktop', want = args.filter((a) => names.includes(a) || a === 'all');
if (!want.length) { console.log(`FAIL which place? ${names.join(', ')} or all`); process.exit(1); }
fs.mkdirSync('out/shots', { recursive: true });
const server = await serve(false), b = await browser();
let ok = true;
try {
  const g = await open(b, server.url, size, { scale: 2 });
  for (const n of want.includes('all') ? names : want) {
    await pose(g.page, places[n]);
    const file = `out/reference/${n}.jpg`, ref = fs.existsSync(file) ? 'data:image/jpeg;base64,' + fs.readFileSync(file).toString('base64') : null;
    const url = await g.page.evaluate(async (ref) => {
      const t = window.__test; t.frame(1 / 60);
      const game = t.renderer.domElement, c = document.createElement('canvas'), d = c.getContext('2d'), pic = ref && Object.assign(new Image(), { src: ref });
      if (pic) await pic.decode();
      const w = 1280, h = Math.round((w * game.height) / game.width), rh = pic ? Math.round((w * pic.height) / pic.width) : 0;
      c.width = w; c.height = h + rh; if (pic) d.drawImage(pic, 0, 0, w, rh); d.drawImage(game, 0, rh, w, h);
      return c.toDataURL('image/jpeg', 0.9);
    }, ref);
    fs.writeFileSync(`out/shots/${n}_${size}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`PASS out/shots/${n}_${size}.jpg${ref ? ', White City on top' : ', no reference picture'}`);
  }
  if (g.errors.length) { ok = false; console.log('FAIL ' + g.errors.slice(0, 3).join('\n').slice(0, 1500)); }
} catch (e) { ok = false; console.log('FAIL ' + String(e).slice(0, 1500)); } finally { await b.close(); await server.close(); }
process.exit(ok ? 0 : 1);
