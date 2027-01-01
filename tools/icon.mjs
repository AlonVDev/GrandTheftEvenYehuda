// node tools/icon.mjs: draws the app's icons into public/app/. Our own drawing: a white house with a red roof and blue shutters, and the road.
import { mkdir } from 'node:fs/promises';
import { browser } from './lib/page.mjs';

/** `room`: how much smaller the drawing is, because a phone may cut the edges off; `round`: corners. */
const draw = (room, round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7fc4"/><stop offset=".62" stop-color="#f6c27a"/></linearGradient><clipPath id="c"><rect width="512" height="512" rx="${round}"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#s)"/><g transform="translate(256 256) scale(${room}) translate(-256 -256)">
<circle cx="392" cy="132" r="44" fill="#fff3d6"/>
<path d="M-200 352h912v400h-912z" fill="#6f9b3f"/><path d="M196 352h120l190 400H6z" fill="#3c444b"/><path d="M250 372h12l5 34h-22zM242 424h28l8 56h-44zM232 502h48l10 80h-68z" fill="#fbf7ef"/>
<path d="M112 352V214h252v138z" fill="#fbf7ef"/><path d="M364 214v138h-62V214z" fill="#e4dccb"/><path d="M84 218l58-82h192l58 82z" fill="#b4492f"/><path d="M84 218h308v12H84z" fill="#8f3823"/>
<g fill="#22303a"><rect x="156" y="254" width="42" height="48" rx="3"/><rect x="278" y="254" width="42" height="48" rx="3"/><path d="M218 352v-76a8 8 0 0 1 8-8h24a8 8 0 0 1 8 8v76z"/></g>
<g fill="#2d63c8"><rect x="138" y="250" width="16" height="56" rx="2"/><rect x="200" y="250" width="16" height="56" rx="2"/><rect x="260" y="250" width="16" height="56" rx="2"/><rect x="322" y="250" width="16" height="56" rx="2"/></g>
<g stroke="#e8a33d" stroke-width="0"><path d="M164 470v-44l16-40a14 14 0 0 1 13-9h126a14 14 0 0 1 13 9l16 40v44a10 10 0 0 1-10 10h-22a10 10 0 0 1-10-10v-8H206v8a10 10 0 0 1-10 10h-22a10 10 0 0 1-10-10z" fill="#c8202b"/><path d="M186 420l12-28h116l12 28z" fill="#bfe0ee"/><rect x="176" y="432" width="36" height="14" rx="7" fill="#ffd9d2"/><rect x="300" y="432" width="36" height="14" rx="7" fill="#ffd9d2"/><rect x="230" y="432" width="52" height="15" rx="3" fill="#ffcf24"/></g>
</g></g></svg>`;

const b = await browser(), page = await b.newPage();
await mkdir('public/app', { recursive: true });
for (const [name, size, room, round] of [['icon-180', 180, 1, 0], ['icon-192', 192, 1, 96], ['icon-512', 512, 1, 110], ['icon-mask', 512, 0.8, 0]]) {
  await page.setViewportSize({ width: size, height: size }); await page.setContent(`<body style="margin:0;height:100vh">${draw(room, round)}</body>`);
  await page.screenshot({ path: `public/app/${name}.png`, omitBackground: true });
}
await b.close(); console.log('PASS 4 icons in public/app');
