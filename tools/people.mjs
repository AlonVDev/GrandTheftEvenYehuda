// npm run people -- <out.jpg> [tier] [who,who] [what:person:hour[:turn[:mood[:lids]]] ...] [0|1|2: how finely] [wet] [shade] [walk|run] [12C: how warm]: people of public/people in one sheet of pictures, in the game's own
// light, without the town. A movement as a film strip: go=7/0.25:0:10:1.57 (7 m/s, a quarter through the round), duck=1/0.5, cross1/0.27, fall/1.2 (second of the move). what: face, head, eyes, chest, hand, body, group; for cars (car=r_corolla,leon in place of the people) front, rear, side, nose, tail, flank, and /0 to /2 behind it for the light models; person: place in the list.
import fs from 'node:fs';
import { browser, serve } from './lib/page.mjs';

const [out = 'out/people.jpg', tier = 'desktop', who = 'player,walk_M02,walk_F02', ...rest] = process.argv.slice(2), flags = rest.filter((a) => !a.includes(':')), asked = rest.filter((a) => a.includes(':'));
const shots = asked.length ? asked : ['face:0:10', 'face:1:10', 'face:2:10', 'body:0:10', 'hand:0:10', 'group:0:10'], [W, H] = asked.some((t) => t.includes('/')) && !who.startsWith('car=') ? flags.includes('near') ? [400, 400] : [300, 400] : [640, 640], COLS = Math.min(shots.some((t) => t.includes('/')) && !who.startsWith('car=') ? 8 : 3, shots.length);
const server = await serve(false), b = await browser(), errors = []; let code = 0;
try {
  const page = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${server.url}tools/studio/index.html?quality=${tier}&${who.startsWith('car=') ? `who=&${who}` : `who=${who}`}&level=${flags.find((f) => /^[012]$/.test(f)) ?? 0}&warm=${flags.find((f) => /^\d+C$/.test(f))?.slice(0, -1) ?? 22}`);
  await page.waitForFunction(() => window.__studio, null, { timeout: 60000 });
  const sheet = await page.evaluate(async ([shots, W, H, COLS, wet, walk, shade]) => {
    const s = window.__studio, c = Object.assign(document.createElement('canvas'), { width: W * COLS, height: H * Math.ceil(shots.length / COLS) }), g = c.getContext('2d');
    for (const [i, t] of shots.entries()) { const [what, k, hour, turn = 0, mood = 'calm', shut] = t.split(':'), im = new Image(); im.src = s.shoot(what, +k, +hour, { w: W, h: H, turn: +turn, mood, shut: shut === undefined ? undefined : +shut, wet, walk, shade }); await im.decode(); g.drawImage(im, (i % COLS) * W, Math.floor(i / COLS) * H); }
    return { url: c.toDataURL('image/jpeg', 0.93), ...s.info };
  }, [shots, W, H, COLS, flags.includes('wet') ? 1 : 0, flags.includes('run') ? 4.6 : flags.includes('walk') ? 1.4 : 0, flags.includes('shade')]);
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync(out, Buffer.from(sheet.url.split(',')[1], 'base64'));
  console.log(`${errors.length ? 'FAIL' : 'PASS'} ${out}: ${shots.length} pictures, last one ${sheet.calls} calls, ${sheet.tris} triangles`);
} catch (e) { console.log('FAIL', String(e).slice(0, 400)); code = 1; } finally { await b.close(); await server.close(); }
for (const e of errors.slice(0, 5)) console.log(' ', e.slice(0, 700));
process.exit(errors.length ? 1 : code);
