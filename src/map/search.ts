// The search box: a list that follows what is typed, for mouse, touch and keyboard.
import type { Hit } from './find.ts';

const make = (tag: string, text = '') => Object.assign(document.createElement(tag), { textContent: text });

export interface SearchParts { box: HTMLInputElement; list: HTMLElement; clear: HTMLElement; find: (text: string) => Hit[]; none: () => string; note: () => string; pick: (h: Hit) => void; cleared: () => void }

export function searchBox({ box, list, clear, find, none, note, pick, cleared }: SearchParts) {
  let hits: Hit[] = [], at = -1;
  const mark = (i: number) => {
    at = i;
    list.querySelectorAll('[role=option]').forEach((o, k) => { o.ariaSelected = String(k === i); if (k === i) o.scrollIntoView({ block: 'nearest' }); });
    if (i < 0) box.removeAttribute('aria-activedescendant'); else box.setAttribute('aria-activedescendant', `hit${i}`);
  };
  const close = () => { list.hidden = true; box.ariaExpanded = 'false'; mark(-1); };
  const choose = (h: Hit) => { box.value = h.title; close(); box.blur(); pick(h); };
  const show = () => {
    clear.hidden = !box.value;
    if (!box.value.trim()) { close(); return; }
    hits = find(box.value);
    list.replaceChildren(...hits.map((h, i) => {
      const row = make('li'), text = make('span', h.title), sub = make('small', h.sub);
      row.id = `hit${i}`; row.role = 'option'; row.className = h.kind;
      text.dir = sub.dir = 'auto';
      row.append(make('i'), text, sub);
      row.onclick = () => choose(h);
      return row;
    }));
    if (!hits.length) list.append(make('li', none()));
    else if (hits.some((h) => h.kind === 'house')) list.append(Object.assign(make('li', note()), { className: 'note' }));
    list.hidden = false; box.ariaExpanded = 'true';
    mark(hits.length ? 0 : -1);
  };
  // The list must not take the focus away before a tap on it counts.
  list.onpointerdown = (e) => e.preventDefault();
  box.oninput = show;
  box.onfocus = () => { box.select(); show(); };
  box.onblur = close;
  box.onkeydown = (e) => {
    if (e.key === 'Escape') { close(); box.blur(); return; }
    if (e.isComposing || list.hidden || !hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length); }
    if (e.key === 'Enter') { e.preventDefault(); choose(hits[Math.max(0, at)]); }
  };
  clear.onclick = () => { box.value = ''; clear.hidden = true; close(); cleared(); box.focus(); };
}
