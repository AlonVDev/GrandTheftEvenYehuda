// The menu: the game stands still behind it, and everything one may want to change is a tap away.
import type { Text, TextKey } from './text.ts';
import { CHOICES, type Choice, type Settings } from './settings.ts';

const el = (id: string) => document.getElementById(id)!;
/** In this order; the last word says whom it concerns. */
const ROWS: readonly [Choice, 'all' | 'touch'][] = [['steer', 'touch'], ['hand', 'touch'], ['look', 'touch'], ['sound', 'all'], ['buzz', 'touch'], ['screen', 'touch'], ['graphics', 'all']];

export class Menu {
  onClose: () => void = () => {};
  onOpen: () => void = () => {};
  private readonly root = el('menu');

  constructor(private readonly text: Text, private readonly settings: Settings) {
    el('menu-open').onclick = () => this.show(true); el('settings-open').onclick = () => this.show(false);
    el('menu-close').onclick = () => this.close(); el('menu-lang').onclick = () => text.toggle();
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    el('menu-rows').replaceChildren(...ROWS.map(([c, who]) => this.row(c, who)));
    text.fill(this.root);
  }

  get open() { return !this.root.hidden; }
  show(playing: boolean) {
    if (this.open) return;
    el('menu-map').hidden = !playing; el('menu-close').dataset.text = playing ? 'go_on' : 'close'; el('menu-close').textContent = this.text.get(playing ? 'go_on' : 'close');
    this.root.classList.toggle('touch', matchMedia('(pointer: coarse)').matches); this.mark(); this.root.hidden = false; this.onOpen();
  }
  close() { if (this.open) { this.root.hidden = true; this.onClose(); } }

  private row(c: Choice, who: string) {
    const row = document.createElement('div'), name = document.createElement('span'), set = document.createElement('div'); row.className = `row-${who}`; name.dataset.text = c; set.className = 'set'; set.role = 'group';
    for (const v of CHOICES[c]) { const b = document.createElement('button'); b.dataset.text = `${c}_${v}` satisfies string as TextKey; b.dataset.pick = `${c}:${v}`; b.onclick = () => { this.settings.pick(c, v); this.mark(); }; set.append(b); }
    row.append(name, set); return row;
  }
  private mark() { for (const b of this.root.querySelectorAll<HTMLElement>('[data-pick]')) { const [c, v] = b.dataset.pick!.split(':'); b.ariaPressed = String(this.settings.choice(c as Choice) === v); } }
}
