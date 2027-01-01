// npm run check: types, lint, unit tests, map data and budgets, all at once. --types: only the types.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const run = (name, cmd, args) => new Promise((done) => execFile(cmd, args, { maxBuffer: 1 << 26 }, (err, out, bad) => done({ name, ok: !err, text: (out + bad).trim() })));
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));

/** The rules of .claude/rules/game-code.md that a script can judge. */
function lint() {
  const bad = [];
  for (const f of files('src').filter((n) => n.endsWith('.ts'))) {
    const text = fs.readFileSync(f, 'utf8'), rel = f.split(path.sep).join('/'), test = rel.endsWith('.test.ts');
    const no = (re, why) => { const m = text.match(re); if (m) bad.push(`${rel}: ${why} (${m[0].trim()})`); };
    const lines = text.split('\n').length - 1;
    if (lines > 400) bad.push(`${rel}: ${lines} lines, the limit is 400`);
    no(/@ts-(ignore|nocheck)|(:|as|<)\s*any\b/, 'no any and no ts-ignore');
    if (!test) no(/window\.(?!__test)__?\w+/, 'no globals on window');
    if (!rel.startsWith('src/render/')) no(/onBeforeCompile|gl_FragColor/, 'shaders belong in src/render');
    if (/^src\/(ui|net|game|input)\//.test(rel)) no(/from '.*world\/(build|load|schema)/, 'ask the world through src/world/query.ts');
    if (/^src\/(ui|net)\//.test(rel)) no(/from 'three'/, 'ui and net never touch meshes');
    if (!rel.startsWith('src/ui/text') && !test) no(/^(?!\s*\/\/).*textContent = '[^']*[\u0590-\u05ff]/m, 'visible text belongs in src/ui/text.ts');
  }
  return { name: 'lint', ok: !bad.length, text: bad.join('\n') };
}

/** Megabytes of map that a device loads before Play: the distant copy and the tiles round the start, compressed as the server sends them. */
function world(phone) {
  const reach = Number(fs.readFileSync('src/render/quality.ts', 'utf8').match(phone ? /tier: 'phone'[^;]*?town: \{ reach: (\d+)/ : /tier: 'desktop'[^;]*?town: \{ reach: (\d+)/)[1]);
  const dir = 'public/world/', index = JSON.parse(fs.readFileSync(`${dir}index.json`, 'utf8')), S = index.size, [x, y] = index.spawn, gap = (p, i) => Math.max(0, i * S - p, p - (i + 1) * S);
  const tiles = index.tiles.filter(([i, j]) => Math.hypot(gap(x, i), gap(y, j)) <= reach).map(([i, j]) => `t_${i}_${j}.json`);
  return ['index.json', 'far.json', ...tiles].reduce((s, f) => s + gzipSync(fs.readFileSync(dir + f)).length, fs.statSync(`${dir}land${phone ? '_s' : ''}.webp`).size) / 1e6;
}

/** Download before Play, from the files each device loads. */
function budgets() {
  const limit = JSON.parse(fs.readFileSync('data/config/budgets.json', 'utf8')), size = (f) => (f.endsWith('.json') ? gzipSync(fs.readFileSync(f)).length : fs.statSync(f).size), all = files('public').filter((f) => !/public.(world|map)|[/\\](plants|extra|park|cracks)(_s)?\.|cars[/\\](?!leon(_s)?\.|spots)|people[/\\]walk_/.test(f)), bad = [], note = [];
  for (const [kind, phone] of [['phone', true], ['strong', false], ['desktop', false]]) {
    const mine = all.filter((f) => {
      // `_m`: a file for strong phones in place of the computer's.
      if (/_m\.glb$/.test(f)) return kind === 'strong'; if (kind === 'strong' && fs.existsSync(f.replace(/\.glb$/, '_m.glb'))) return false;
      const small = /_s\.\w+$/.test(f), pair = fs.existsSync(f.replace(/_s(\.\w+)$/, '$1')) && small, hasSmall = fs.existsSync(f.replace(/(\.\w+)$/, '_s$1'));
      if (/trees\/(near|mid)|leaves_n/.test(f)) return !phone && !/_s\./.test(f);
      return phone ? !hasSmall : !pair;
    });
    const mb = mine.reduce((s, f) => s + size(f), 0) / 1e6 + world(phone);
    note.push(`${kind} ${mb.toFixed(2)} of ${limit[kind].downloadMB} MB`);
    if (mb > limit[kind].downloadMB) bad.push(`${kind}: ${mb.toFixed(1)} MB in public/, the limit is ${limit[kind].downloadMB}`);
  }
  return { name: 'budgets', ok: !bad.length, text: bad.join('\n'), note: note.join(', ') };
}

const types = run('types', process.execPath, ['node_modules/typescript/bin/tsc', '-p', '.']);
const jobs = process.argv.includes('--types') ? [types] : [types, run('tests', process.execPath, ['--test', ...files('src').filter((f) => f.endsWith('.test.ts'))]), run('map data', process.execPath, ['tools/schema.mjs', '--check']), lint(), budgets()];
let ok = true;
for (const r of await Promise.all(jobs)) {
  ok &&= r.ok;
  const count = r.name === 'tests' ? r.text.match(/^\S+ pass (\d+)/m)?.[1] + ' passed' : r.note ?? '';
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}${count ? ': ' + count : ''}`);
  if (!r.ok) console.log(r.text.split('\n').filter((l) => r.name !== 'tests' || /not ok|✖|Error/.test(l)).slice(0, 20).join('\n'));
}
process.exit(ok ? 0 : 1);
