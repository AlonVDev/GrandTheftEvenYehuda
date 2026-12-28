// Map files against data/schema: writes the TypeScript types and checks every tile. --check: only checks.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const schemas = ['world', 'tile', 'far', 'plan', 'photos'].map((n) => JSON.parse(readFileSync(`data/schema/${n}.schema.json`, 'utf8')));
const OUT = 'src/world/schema.gen.ts';

function type(s) {
  if (s.$ref) return s.$ref.split('/').pop();
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(' | ');
  if (Array.isArray(s.type)) return `(${s.type.join(' | ')})`;
  if (s.type === 'array') { const t = type(s.items); return /[ |]/.test(t) && !t.startsWith('(') ? `(${t})[]` : `${t}[]`; }
  if (s.type === 'object') {
    if (!s.properties) return `Record<string, ${type(s.additionalProperties)}>`;
    return `{\n${Object.entries(s.properties).map(([k, v]) => `${v.description ? `  /** ${v.description} */\n` : ''}  ${k}${s.required?.includes(k) ? '' : '?'}: ${type(v)};`).join('\n')}\n}`;
  }
  return s.type;
}

export function typesText() {
  const seen = new Set(), out = ['// Written by tools/schema.mjs from data/schema. Do not edit.'];
  for (const s of schemas) {
    for (const [n, d] of [...Object.entries(s.$defs ?? {}), [s.title, s]]) {
      if (seen.has(n)) continue;
      seen.add(n);
      if (d.description) out.push(`/** ${d.description} */`);
      const t = type(d);
      out.push(t.startsWith('{') ? `export interface ${n} ${t}` : `export type ${n} = ${t};`);
    }
  }
  return out.join('\n') + '\n';
}

/** Problems of a value against a schema, as text lines. */
export function problems(v, s, root, at = '') {
  if (s.$ref) return problems(v, root.$defs[s.$ref.split('/').pop()], root, at);
  if (s.enum) return s.enum.includes(v) ? [] : [`${at}: ${JSON.stringify(v)} is not one of ${s.enum.join(', ')}`];
  const kinds = [s.type].flat(), is = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
  if (!kinds.includes(is) || (is === 'number' && !Number.isFinite(v))) return [`${at}: ${is}, expected ${kinds.join(' or ')}`];
  const out = [];
  if (is === 'array') for (let i = 0; i < v.length && out.length < 20; i++) out.push(...problems(v[i], s.items, root, `${at}[${i}]`));
  if (is === 'object') {
    for (const k of s.required ?? []) if (!(k in v)) out.push(`${at}.${k}: missing`);
    for (const [k, x] of Object.entries(v)) {
      const d = s.properties?.[k] ?? s.additionalProperties;
      if (d) out.push(...problems(x, d, root, `${at}.${k}`)); else out.push(`${at}.${k}: unknown field`);
    }
  }
  return out;
}

/** The list of ground photos: what the schema can't say about it. */
export function checkPhotos(list = JSON.parse(readFileSync('data/photos.json', 'utf8'))) {
  const s = schemas[4], out = problems(list, s, s, 'photos.json'), ids = new Set();
  if (out.length) return out;
  for (const p of list.photos) {
    const no = (bad, why) => { if (bad) out.push(`photos.json ${p.id}: ${why}`); };
    no(ids.has(p.id), 'this id is used twice');
    ids.add(p.id);
    no(p.from === 'web' && !p.page?.startsWith('https://'), 'a photo from the web needs the https address of its page');
    no(p.at.length !== 2, 'at is x, y');
    no(!/^\d{4}-\d\d-\d\d$/.test(p.found) || (p.taken !== null && !/^\d{4}(-\d\d){0,2}$/.test(p.taken)), 'dates are YYYY-MM-DD');
    no(!p.used.length, 'say what it was used for');
    no(p.copy && p.from === 'web' && p.licence === 'unknown', 'no copy without a known licence');
    no(p.copy && p.from === 'web' && !p.licenceLink?.startsWith('https://'), 'a copy needs licenceLink');
    no(p.copy && /google|goo\.gl/.test(p.page ?? ''), 'no copy of a Google Street View picture');
    no(p.copy && !existsSync(`public/map/found/${p.copy}`), `public/map/found/${p.copy} is missing`);
  }
  return out;
}

export function checkWorld() {
  const out = checkPhotos();
  if (readFileSync(OUT, 'utf8') !== typesText()) out.push(`${OUT} is out of date: run npm run map`);
  for (const f of readdirSync('public/world')) {
    if (!f.endsWith('.json')) continue;
    const s = schemas[{ 'index.json': 0, 'far.json': 2, 'plan.json': 3 }[f] ?? 1];
    out.push(...problems(JSON.parse(readFileSync(`public/world/${f}`, 'utf8')), s, s, f).slice(0, 5));
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.argv.includes('--check')) writeFileSync(OUT, typesText());
  const bad = checkWorld();
  console.log(bad.length ? `FAIL map files\n${bad.slice(0, 20).join('\n')}` : `PASS ${readdirSync('public/world').length} map files match data/schema`);
  process.exit(bad.length ? 1 : 0);
}
