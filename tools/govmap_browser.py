"""Opens GovMap's official map in a headless browser and keeps the aerial tiles it loads.

GovMap answers its API only on the website the token was issued for, so the map is the
hidden developer page on that site. The token stays in that page: this code never
reads it, and hides it in everything it logs.

Every request to GovMap goes through one queue: one at a time, with a pause after each
answer. The first error or slow answer stops the run.
"""
import asyncio
import os
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import Request, Route, async_playwright

from govmap_geo import TILE_PIXELS, Tile, best_view, tile_to_itm
from govmap_store import TILE_URL, Store, hide_token

MAP_PAGE = "https://alonvdev.github.io/GrandEvenYehuda/dev/govmap.html"
OTHER_HOSTS = ("alonvdev.github.io", "code.jquery.com")
LAYER = "orto2026me"
BACKGROUND_ID = 45  # GovMap's number for the 2026 aerial photo
LEVEL_BELOW_ZOOM = 7  # GovMap's level 13 shows zoom 20 tiles

PAUSE_SECONDS = 2.0
SLOW_SECONDS = 10.0
QUIET_SECONDS = 5.0
VIEW_TILES = 5
VIEW_PIXELS = VIEW_TILES * TILE_PIXELS - 8  # a little smaller, so no sixth row is asked for
MAX_EMPTY_MOVES = 3
# The map reads its size when it is created, so this has to be in place before that.
MAP_SIZE_SCRIPT = f"""
document.addEventListener("DOMContentLoaded", () => {{
  const style = document.createElement("style");
  style.textContent = "#map{{width:{VIEW_PIXELS}px!important;height:{VIEW_PIXELS}px!important}}";
  document.head.append(style);
}});
"""
# The map asks who is signed in. Nobody is, so these two always answer 401.
EXPECTED_401 = ("/api/users-management/", "/api/personal-workspace/")


def is_govmap(url: str) -> bool:
    host = urlparse(url).hostname or ""
    return host == "govmap.gov.il" or host.endswith(".govmap.gov.il")


class PoliteQueue:
    def __init__(self, store: Store, max_requests: int):
        self.store = store
        self.max_requests = max_requests
        self.sent = 0
        self.saved_tiles = 0
        self.pending = 0
        self.stop_reason: str | None = None
        self.is_error = False
        self.last_activity = time.monotonic()
        self._lock = asyncio.Lock()
        self._last_answer = 0.0

    def fail(self, reason: str) -> None:
        if self.stop_reason is None:
            self.stop_reason, self.is_error = hide_token(reason), True

    async def handle(self, route: Route) -> None:
        url = route.request.url
        if not is_govmap(url):
            allowed = urlparse(url).hostname in OTHER_HOSTS or url.startswith(("data:", "blob:"))
            await (route.continue_() if allowed else route.abort())
            return
        kept = self.store.read(url)
        if kept:
            body, content_type = kept
            headers = {"content-type": content_type, "access-control-allow-origin": "*"}
            await route.fulfill(status=200, headers=headers, body=body)
            return
        self.pending += 1
        try:
            async with self._lock:
                await self._send(route)
        finally:
            self.pending -= 1
            self.last_activity = time.monotonic()

    async def _send(self, route: Route) -> None:
        if self.stop_reason is None and self.sent >= self.max_requests:
            self.stop_reason = "request limit reached"
        if self.stop_reason is not None:
            await route.abort()
            return
        await asyncio.sleep(max(0.0, self._last_answer + PAUSE_SECONDS - time.monotonic()))
        self.sent += 1
        request = route.request
        try:
            await asyncio.wait_for(self._answer(route, request), SLOW_SECONDS)
        except asyncio.TimeoutError:
            self.store.log(request.url, "slow")
            self.fail(f"no answer in {SLOW_SECONDS:.0f} s: {request.url}")
        finally:
            self._last_answer = time.monotonic()

    async def _answer(self, route: Route, request: Request) -> None:
        await route.continue_()
        response = await request.response()
        if response is None:
            self.store.log(request.url, "failed")
            # The map cancels tiles it no longer shows. That is not GovMap's fault.
            if "ERR_ABORTED" not in (request.failure or ""):
                self.fail(f"request failed ({request.failure}): {request.url}")
            return
        self.store.log(request.url, response.status)
        if response.status >= 400:
            if not (response.status == 401 and any(part in request.url for part in EXPECTED_401)):
                self.fail(f"HTTP {response.status}: {request.url}")
            return
        await response.finished()
        if response.status == 200 and self.store.path_for(request.url):
            content_type = response.headers.get("content-type", "")
            saved = self.store.write(request.url, await response.body(), content_type)
            self.saved_tiles += bool(saved and TILE_URL.search(request.url))

    async def quiet(self) -> None:
        """Wait until the map has asked for nothing for a while."""
        self.last_activity = time.monotonic()
        while self.stop_reason is None:
            if not self.pending and time.monotonic() - self.last_activity > QUIET_SECONDS:
                return
            await asyncio.sleep(0.25)


def _browser_path() -> str | None:
    """The browser already on the machine, if there is one; otherwise Playwright's own."""
    path = os.environ.get("CHROMIUM_PATH", "/opt/pw-browsers/chromium")
    return path if Path(path).exists() else None


async def fetch_tiles(store: Store, tiles: list[Tile], zoom: int, max_requests: int, report) -> PoliteQueue:
    """Move the map over the missing tiles until all are kept or the run has to stop."""
    queue = PoliteQueue(store, max_requests)
    proxy = os.environ.get("HTTPS_PROXY")
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(
            executable_path=_browser_path(),
            proxy={"server": proxy} if proxy else None,
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        context = await browser.new_context(
            viewport={"width": VIEW_PIXELS + 40, "height": VIEW_PIXELS + 80},
            device_scale_factor=1,
            service_workers="block",
        )
        await context.route("**/*", queue.handle)
        try:
            page = await context.new_page()
            await _open_map(page, queue)
            await _visit(page, queue, store, tiles, zoom, report)
        except Exception as error:  # any surprise ends the run, reported without the token
            queue.fail(f"{type(error).__name__}: {error}")
        finally:
            queue.stop_reason = queue.stop_reason or "finished"
            await context.unroute_all(behavior="ignoreErrors")
            await browser.close()
    return queue


async def _call(page, name: str, *args) -> None:
    # Some calls never report back, so the page waits 8 seconds at most.
    await page.evaluate(
        """([name, args]) => Promise.race([
            window.gm.call(name, ...args),
            new Promise((done) => setTimeout(done, 8000)),
        ]).then(() => null)""",
        [name, list(args)],
    )


async def _open_map(page, queue: PoliteQueue) -> None:
    # The first visit loads about 180 files one at a time, hence the long limit.
    await page.add_init_script(MAP_SIZE_SCRIPT)
    await page.goto(MAP_PAGE, wait_until="commit", timeout=60_000)
    await page.wait_for_function("() => window.gm", timeout=600_000)
    await page.evaluate("() => window.gm.ready()")
    await queue.quiet()
    if queue.stop_reason is None:
        await _call(page, "setBackground", BACKGROUND_ID)
        await queue.quiet()


async def _visit(page, queue: PoliteQueue, store: Store, tiles: list[Tile], zoom: int, report) -> None:
    unavailable: set[Tile] = set()
    empty_moves = 0
    while queue.stop_reason is None:
        missing = [t for t in tiles if t not in unavailable and not store.has_tile(LAYER, zoom, t)]
        report(len(tiles) - len(missing) - len(unavailable), queue)
        if not missing:
            break
        left, top = best_view(set(missing), missing[0], VIEW_TILES)
        x, y = tile_to_itm(left + VIEW_TILES / 2, top + VIEW_TILES / 2, zoom)
        saved_before = queue.saved_tiles
        target = {"x": round(x, 2), "y": round(y, 2), "level": zoom - LEVEL_BELOW_ZOOM, "marker": False}
        await _call(page, "zoomToXY", target)
        await queue.quiet()
        if store.has_tile(LAYER, zoom, missing[0]):
            empty_moves = 0
            continue
        unavailable.add(missing[0])
        empty_moves = 0 if queue.saved_tiles > saved_before else empty_moves + 1
        if empty_moves >= MAX_EMPTY_MOVES:
            queue.fail(f"no {LAYER} zoom {zoom} tiles after {MAX_EMPTY_MOVES} map moves")
    if unavailable:
        queue.fail(f"GovMap did not show {len(unavailable)} tiles, first {min(unavailable)}")
