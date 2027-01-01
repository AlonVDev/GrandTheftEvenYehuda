// Buying in a shop: the list of goods, what one has in his pocket, and what the one who serves says.
import type { Text } from './text.ts';
import { offers } from './wares.ts';

const KEY = 'gtey-money', START = 500, el = (id: string) => document.getElementById(id)!;

export class Till {
  private shop: { name: string; kind: string } | null = null;
  private at = 0;
  private stick = 0;
  private quiet = 0;
  /** Things bought since the game began. */
  bought = 0;
  money = Number(localStorage.getItem(KEY) ?? START);

  constructor(private readonly text: Text) { el('shop-close').onclick = () => this.close(); }

  get open() { return this.shop !== null; }
  /** Words of somebody in the shop, for a few seconds. */
  say(words: string) { el('say').textContent = words; el('say').hidden = false; this.quiet = performance.now() + 3500; }
  welcome(name: string) { this.say(`${this.text.get('shop_hello')} ${name}!`); }

  show(shop: { name: string; kind: string }) { this.shop = shop; this.at = 0; this.stick = 1; el('shop').hidden = false; el('shop-name').textContent = shop.name; document.exitPointerLock?.(); this.draw(); }
  close() { if (!this.shop) return; this.shop = null; el('shop').hidden = true; }

  /** Called every frame. `up`: the walking stick or keys; they choose while the list is open. */
  update(here: boolean, up: number, take: boolean) {
    if (this.quiet && performance.now() > this.quiet) { this.quiet = 0; el('say').hidden = true; }
    if (!this.shop) return;
    if (!here) { this.close(); return; }
    const way = Math.abs(up) > 0.5 ? Math.sign(up) : 0, n = offers(this.shop.kind, 'he').length;
    if (way && way !== this.stick) { this.at = (this.at - way + n) % n; this.draw(); }
    this.stick = way; if (take) this.buy(this.at);
  }

  private buy(i: number) {
    if (!this.shop) return; const o = offers(this.shop.kind, this.text.lang)[i]; this.at = i;
    if (o.price > this.money) this.say(this.text.get('shop_poor'));
    else { this.money -= o.price; localStorage.setItem(KEY, String(this.money)); if (o.price >= 0) this.bought++; this.say(this.text.get(o.price < 0 ? 'shop_cash' : 'shop_thanks')); }
    this.draw();
  }

  private draw() {
    if (!this.shop) return;
    el('shop-money').textContent = `${this.text.get('shop_money')}: ₪${this.money}`;
    el('shop-list').replaceChildren(...offers(this.shop.kind, this.text.lang).map((o, i) => {
      const b = document.createElement('button'), name = document.createElement('span'), price = document.createElement('b');
      name.textContent = o.name; price.textContent = o.price > 0 ? `₪${o.price}` : o.price ? '' : this.text.get('shop_free'); b.append(name, price); b.className = i === this.at ? 'picked' : ''; b.onclick = () => { b.blur(); this.buy(i); }; return b;
    }));
  }
}
