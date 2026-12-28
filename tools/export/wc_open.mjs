// Opens White City's page (served from its www/ folder on :8191) and answers scripts sent to :8192.
//   curl --data-binary @tools/export/wc_page.js localhost:8192
// The page is served with a few recorders added, so that finished lines, islands and signs can be read back as they were placed.
import http from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const PAGE = 'http://localhost:8191/index.html';

const REC = 'window.__REC=window.__REC||{mark:[],item:[],median:[],round:[],splitter:[],post:[],name:[],noise:[]};';
const WRAP = `const MKR=G=>{${REC}if(!G.__q){const q=G.quad;G.quad=function(...a){window.__REC.mark.push([a[0],a[1],a[2],a[3],a[7]&&a[7].getHexString()]);return q.apply(this,a)};G.__q=1}return G};`;
const EDITS = [
  ['const put=(i,j,x,z,dx,dz,w,l,col)=>{', `${REC}const put=(i,j,x,z,dx,dz,w,l,col)=>{window.__REC.item.push([i,j,x,z,dx,dz,w,l]);`],
  ['const K=S.slice(3,-3);', `const K=S.slice(3,-3);${REC}window.__REC.median.push(K.map(p=>p.slice(0,3)));`],
  ['window.__EYRBT.push([', `${REC}window.__REC.round.push({x:cx,z:cz,r:ri,bed:rb-(big?.2:.26),big,h:h_});window.__EYRBT.push([`],
  ['const k0=Gs.p.length/3;for(const p of Q)', `${REC}window.__REC.splitter.push(Q.map(p=>[p[0],p[1]]));const k0=Gs.p.length/3;for(const p of Q)`],
  ['if(ok){const yy=meshY(sx,sz)', `if(ok){${REC}window.__REC.post.push([sx,sz,dx,dz]);const yy=meshY(sx,sz)`],
  ['if(mask(x,z)&5)continue;const y=meshY(x,z)+.17,i=idx.get(q.R.n)', `if(mask(x,z)&5)continue;${REC}window.__REC.name.push([x,z,dx,dz,q.R.n]);const y=meshY(x,z)+.17,i=idx.get(q.R.n)`],
  ['q[1]+q[3]*sm_[i]]);let u=0;', `q[1]+q[3]*sm_[i]]);${REC}window.__REC.noise.push(Q);let u=0;`],
  // White City frees finished geometry to save memory; it is needed here
  ['function dropCPU(){try{', 'function dropCPU(){return;try{'],
  ["const G=tb(cx,cz,'mark'),W_=", "const G=MKR(tb(cx,cz,'mark')),W_="], ["const G=tb(kx,kz,'mark'),Y=", "const G=MKR(tb(kx,kz,'mark')),Y="],
  ["const G=tb(x,z,'mark'),y=meshY0", "const G=MKR(tb(x,z,'mark')),y=meshY0"], ["const Gm=tb(ex,ez,'mark'),QS=", "const Gm=MKR(tb(ex,ez,'mark')),QS="],
  ["const Gm=tb(ex,ez,'mark'),W2=", "const Gm=MKR(tb(ex,ez,'mark')),W2="], ["tb(mx,mz,'mark').quad(", "MKR(tb(mx,mz,'mark')).quad("],
];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8000'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
await page.route(/models\/(?!car_c_mini)|rb\/(M|F|C)\d|rb\/hd/, (r) => r.abort());
await page.route(/index\.html/, async (r) => {
  let s = await (await r.fetch()).text();
  for (const [from, to] of EDITS) { if (s.split(from).length !== 2) throw new Error('not found once: ' + from); s = s.replace(from, () => to); }
  if (!s.includes("'use strict'")) throw new Error('no start');
  s = s.replace("'use strict';", () => "'use strict';" + WRAP);
  await r.fulfill({ body: s, contentType: 'text/html; charset=utf-8' });
});
await page.goto(PAGE + '?ey&lite&noclouds&nogov#test', { waitUntil: 'commit', timeout: 600000 });
await page.waitForFunction(() => window.__go, null, { timeout: 900000 });
await page.evaluate(() => window.__go(11));
console.log('ready');
http.createServer((q, r) => {
  let s = '';
  q.on('data', (d) => (s += d)).on('end', async () => {
    try { const o = await page.evaluate(s); r.end(typeof o === 'string' ? o : JSON.stringify(o) ?? 'undefined'); } catch (e) { r.end('ERR ' + String(e).slice(0, 800)); }
  });
}).listen(8192);
