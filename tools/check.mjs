// npm run check: types, lint, unit tests, map data and budgets, all at once. --types: only the types.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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

/** Download before Play, from the files each device loads. */
function budgets() {
  const limit = JSON.parse(fs.readFileSync('data/config/budgets.json', 'utf8')), size = (f) => fs.statSync(f).size, all = files('public').filter((f) => !f.startsWith(path.join('public', 'map'))), bad = [], note = [];
  for (const [kind, phone] of [['phone', true], ['strong', false], ['desktop', false]]) {
    const mine = all.filter((f) => {
      const small = /_s\.\w+$/.test(f), pair = fs.existsSync(f.replace(/_s(\.\w+)$/, '$1')) && small, hasSmall = fs.existsSync(f.replace(/(\.\w+)$/, '_s$1'));
      if (/trees\/(near|mid)/.test(f)) return !phone;
      return phone ? !hasSmall : !pair;
    });
    const mb = mine.reduce((s, f) => s + size(f), 0) / 1e6;
    note.push(`${kind} ${mb.toFixed(1)} of ${limit[kind].downloadMB} MB`);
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
