// Keeps the game on the device: starts are quick and work without a network. files.json (vite.config.ts) says which version of every file
// belongs to the published game; a file is kept only when it is exactly that version, so old and new never mix.
const BOX = 'gtey-app', ROOT = new URL('./', self.location).href, LIST = ROOT + 'files.json', PAGE = ROOT + 'index.html', PATIENCE = 6000;
let list = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const known = () => (list ??= caches.open(BOX).then((b) => b.match(LIST)).then((r) => (r ? r.json() : {})));
const key = (name, mark) => `${ROOT}${name}?v=${mark}`;
const markOf = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 8).map((n) => n.toString(16).padStart(2, '0')).join('');

/** The page and the list belong together: both new, or both as kept. */
async function page(request) {
  const box = await caches.open(BOX), old = await box.match(PAGE);
  const both = Promise.all([fetch(request), fetch(LIST, { cache: 'no-store' })]);
  try {
    const [html, files] = await (old ? Promise.race([both, new Promise((_, no) => setTimeout(no, PATIENCE, new Error('slow network')))]) : both);
    if (!html.ok || !files.ok) { if (old) return old; return html; }
    const now = await files.clone().json();
    await Promise.all([box.put(PAGE, html.clone()), box.put(LIST, files)]);
    list = Promise.resolve(now); return html;
  } catch (e) { if (old) return old; throw e; }
}

/** What no published file needs any more goes. */
async function tidy() {
  const box = await caches.open(BOX), now = await known(), good = new Set([PAGE, LIST, ...Object.entries(now).map(([n, m]) => key(n, m))]);
  for (const r of await box.keys()) if (!good.has(r.url)) await box.delete(r);
}

async function store(name, mark, answer) {
  const bytes = await answer.arrayBuffer();
  if ((await markOf(bytes)) !== mark) return;
  const type = answer.headers.get('content-type');
  await (await caches.open(BOX)).put(key(name, mark), new Response(bytes, { headers: type ? { 'content-type': type } : {} }));
}

async function file(name, request, event) {
  const mark = (await known())[name];
  if (!mark) return fetch(request);
  const kept = await (await caches.open(BOX)).match(key(name, mark));
  if (kept) return kept;
  const answer = await fetch(request);
  // A full device keeps nothing more, and the game goes on.
  if (answer.status === 200) event.waitUntil(store(name, mark, answer.clone()).catch(() => {}));
  return answer;
}

const nameOf = (url) => (url.startsWith(ROOT) ? decodeURI(url.slice(ROOT.length).split(/[?#]/)[0]) : null);

self.addEventListener('fetch', (e) => {
  const name = nameOf(e.request.url);
  // The data map is a tool: it is always the newest and never kept.
  if (name === null || e.request.method !== 'GET' || name.startsWith('map/') || name === 'sw.js' || name === 'files.json') return;
  if (e.request.mode === 'navigate') { if (name === '' || name === 'index.html') { const answer = page(e.request); e.respondWith(answer); e.waitUntil(answer.then(tidy, () => {})); } return; }
  e.respondWith(file(name, e.request, e));
});

/** The first visit loaded everything before this file was there: it is fetched from the browser's own store and kept. */
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.keep)) return;
  e.waitUntil((async () => {
    const box = await caches.open(BOX);
    if (!(await box.match(LIST))) await page(new Request(PAGE));
    const now = await known();
    for (const url of new Set(e.data.keep)) {
      const name = nameOf(url), mark = name && now[name];
      if (!mark || (await box.match(key(name, mark)))) continue;
      try { const r = await fetch(url, { cache: 'force-cache' }); if (r.status === 200) await store(name, mark, r); } catch { /* next time */ }
    }
    for (const c of await self.clients.matchAll()) c.postMessage({ kept: (await box.keys()).length });
  })());
});
