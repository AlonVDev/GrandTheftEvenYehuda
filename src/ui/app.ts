// The game as an app: on the home screen, over the whole screen, lying on its side, awake, and started from the device's own copy (public/sw.js).
import type { Text } from './text.ts';

interface InstallEvent extends Event { prompt(): Promise<unknown> }
const el = (id: string) => document.getElementById(id)!;
const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const RELOADED = 'gtey-lost';

export class App {
  /** Started from its own icon. */
  readonly installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  private ask: InstallEvent | null = null;
  private awake = false;

  constructor(text: Text) {
    const buttons = [el('install'), el('menu-install')], show = (on: boolean) => { for (const b of buttons) b.hidden = !on; };
    // Apple asks nobody: there people add it by hand, and the game says how.
    show(!this.installed && APPLE);
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.ask = e as InstallEvent; show(!this.installed); });
    addEventListener('appinstalled', () => { this.ask = null; show(false); });
    for (const b of buttons) b.onclick = () => { if (this.ask) void this.ask.prompt(); else { el('how-app').hidden = false; text.fill(el('how-app')); } };
    el('how-app-close').onclick = () => (el('how-app').hidden = true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.awake) void this.stayAwake(); });
    // Two quick taps or two fingers must not zoom the page under the game.
    for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  }

  /** From now on starts are quick, and work without a network. `scope` is where the game lives, `more` what the page can't know it loaded. */
  async keep(scope: string, more: string[]) {
    if (!('serviceWorker' in navigator)) return;
    await navigator.serviceWorker.register(`${scope}sw.js`, { scope, updateViaCache: 'none' });
    const r = await navigator.serviceWorker.ready;
    // What came before the keeper was there is kept too.
    r.active?.postMessage({ keep: [...performance.getEntriesByType('resource').map((e) => e.name), ...more] });
  }

  /** Only from a tap. Whoever's browser can't do it plays as before. */
  async fill(on: boolean) {
    this.awake = true; void this.stayAwake();
    const d = document.documentElement;
    if (!on) { if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); return; }
    if (!document.fullscreenElement && !this.installed && d.requestFullscreen) await d.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> } | undefined)?.lock?.('landscape').catch(() => {});
  }
  private async stayAwake() { await navigator.wakeLock?.request('screen').catch(() => {}); }

  /** Phones take the picture away from a game that was long in the background: then it starts again, but never twice a minute. */
  watch(canvas: HTMLCanvasElement) {
    let lost = false; const again = () => { if (!lost || document.hidden || Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 60000) return; sessionStorage.setItem(RELOADED, String(Date.now())); location.reload(); };
    canvas.addEventListener('webglcontextlost', () => { lost = true; setTimeout(again, 1500); }); canvas.addEventListener('webglcontextrestored', () => { lost = false; });
    document.addEventListener('visibilitychange', () => setTimeout(again, 1500));
  }
}
