// Opens White City's page (served from its www/ folder on :8191) and answers scripts sent to :8192.
//   curl --data-binary @tools/export/wc_page.js localhost:8192
// The page is served with a few recorders added, so that finished lines, islands and signs can be read back as they were placed.
import { writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const PAGE = 'http://localhost:8191/index.html';

const REC = 'window.__REC=window.__REC||{mark:[],item:[],median:[],round:[],splitter:[],post:[],name:[],noise:[],box:[],face:[],tri:[],floor:[],push:[],sign:[],other:[],board:[],flag:[]};window.__SITE=()=>{Error.stackTraceLimit=4;const m=(new Error().stack.split("\\n")[3]||"").match(/:(\\d+:\\d+)\\)?$/);return m?m[1]:"?"};';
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
  // Everything built while a tag is set is kept: boxes, faces and floors, with the name of the batch they went into (__REC.box, .face, .tri, .floor, .push)
  ['const tb=(x,z,name)=>{', 'const tb=(x,z,name)=>{const G=tb_(x,z,name);G.nm=name;return G};const tb_=(x,z,name)=>{'],
  ['class GB{constructor(){this.p=[];', `class GB{
    box(...a){const t=window.__T;if(t){window.__REC.box.push([t,this.nm||'?',...a.slice(0,7),a[7]&&a[7].getHexString(),a[8]?a[8].getHexString():0]);window.__T=null}else if(this.nm)window.__REC.other.push([__SITE(),this.nm,...a.slice(0,7),a[7]&&a[7].getHexString(),a[8]?a[8].getHexString():0]);this.box_(...a);window.__T=t}
    quad(...a){if(window.__T)window.__REC.face.push([window.__T,this.nm||'?',a[0],a[1],a[2],a[3],[a[4],a[5],a[6]],a[7].getHexString()]);this.quad_(...a)}
    tri(...a){if(window.__T){const p=this.p,c=this.c,k=a[0]*3;window.__REC.tri.push([window.__T,this.nm||'?',...a.map(i=>[p[i*3],p[i*3+1],p[i*3+2]]),[c[k],c[k+1],c[k+2]]])}this.tri_(...a)}
    constructor(){${REC}this.p=[];`],
  ['    quad(a,b,c_,d,nx,ny,nz,col,uv){const k=this.p.length/3;', '    quad_(a,b,c_,d,nx,ny,nz,col,uv){const k=this.p.length/3;'],
  ['    tri(k0,k1,k2){const p=this.p,ax=', '    tri_(k0,k1,k2){const p=this.p,ax='],
  ['    box(x,y,z,w,h,d,ry,col,top){const ca=', '    box_(x,y,z,w,h,d,ry,col,top){const ca='],
  ['function drape(G,P,yf,col,st,nrm){', `function drape(...a){const t=window.__T;if(t&&a[5]!==true){const q=a[1][0];window.__REC.floor.push([t,a[0].nm||'?',a[1],typeof a[3]==='function'?0:a[3].getHexString(),a[2](q[0],q[1]),meshY(q[0],q[1])]);window.__T=null}drape_(...a);window.__T=t}function drape_(G,P,yf,col,st,nrm){`],
  ['{const signMesh=(lines,w,h,x,y,z,ry,bg,fg)=>{', '{const signMesh=(lines,w,h,x,y,z,ry,bg,fg)=>{__REC.board.push([lines,w,h,x,y,z,ry,bg,fg]);'],
  ['const flagAt=(x,y,z,dx,dz,w,h,tex)=>{', `const flagAt=(x,y,z,dx,dz,w,h,tex)=>{${REC}__REC.flag.push([x,y,z,dx,dz,w,h]);`],
  ['const push=(M,k,v)=>{', `const push=(M,k,v)=>{if(window.__T)window.__REC.push.push([window.__T,M===UB?'box':M===UBM?'metal':M===KL?'kit'+(k%128):M===PVL?'solar':M===RDG?'ridge':M===RGL?'glass':'?',v]);`],
  ['HX(b,WL);try{', "window.__T='h'+b.i;HX(b,WL);window.__T=null;try{"],
  ['const PK=(()=>{const PL=[]', "window.__T='park';const PK=(()=>{const PL=[]"], ['return PK})();', 'return PK})();window.__T=null;'],
  ['SLD.text(S.n,', '__REC.sign.push([S.n,x,y+1.45,z,nx,nz]);SLD.text(S.n,'],
  ["console.log('EY door steps',nS)}", "console.log('EY door steps',nS)}window.__T=null;"], ['for(let d=.25;d<Dp+.1;d+=.32)', "window.__T='g'+b.i;for(let d=.25;d<Dp+.1;d+=.32)"],
  ["if(!ok)continue;nP++;", "if(!ok)continue;nP++;window.__T='g'+b.i;"], ["console.log('EY pergolas',nP)}", "console.log('EY pergolas',nP)}window.__T=null;"],
  ["window.__HAD={GATE", "__REC.had=HG;__REC.hadPaved=PAVED;window.__HAD={GATE"],
  ["console.warn('EY irus',e)}}", "console.warn('EY irus',e)}}window.__T=null;"], ["window.__MALLST=String(e)}", "window.__MALLST=String(e)}window.__T=null;"], ["console.warn('mall outside',e)}}", "console.warn('mall outside',e)}}window.__T=null;"], ["console.error('Hadassim',e)}", "console.error('Hadassim',e)}window.__T=null;"],
  ['// ---------------------------------------------------------------- v86: כפר הנוער הדסים — the walk', "window.__T='had';// v86: כפר"],
  ['// ---------------------------------------------------------------- v130: רחוב אירוס הארגמן street furniture', "window.__T='irus';// v130: רחוב"],
  ['// ---------------------------------------------------------------- v147: קניון ההדרים (B1267) from the street', "window.__T='mall';// v147: קניון"],
  ['// ---------------------------------------------------------------- v147: the street furniture', "window.__T='mallstreet';// v147: the street furniture"],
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
  for (const [from, to] of EDITS) { if (s.split(from).length !== 2) throw new Error(`found ${s.split(from).length - 1} times: ${from}`); s = s.replace(from, () => to); }
  if (!s.includes("'use strict'")) throw new Error('no start');
  s = s.replace("'use strict';", () => "'use strict';" + WRAP);
  writeFileSync('out/export/wc_page.html', s); // the numbers in __REC.other are lines of this file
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
