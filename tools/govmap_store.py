"""Files of the GovMap download: tiles, the page's own scripts, and the request log.

Everything lives in data/raw/govmap/, which is not in git. The tile layout
(ortho/<layer>/<zoom>/<x>/<y>.jpg) is the one Grand Even Yehuda used, so its old
tiles can be copied in as they are.
"""
import hashlib
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

from govmap_geo import Tile

TILE_URL = re.compile(
    r"basemaps\.govmap\.gov\.il/tms/(\w+)/(\d+)/(\d+)/(\d+)\.jpg", re.IGNORECASE
)
STATIC_URL = re.compile(r"/assets/|\.(js|css|woff2?|ttf|png|jpe?g|svg|gif)(\?|$)", re.IGNORECASE)
_TOKEN = re.compile(r"(token(?:=|%3D))[^&\s\"'#]+", re.IGNORECASE)
JPEG_START = b"\xff\xd8"


def hide_token(text: str) -> str:
    return _TOKEN.sub(r"\1hidden", text)


class Store:
    def __init__(self, root: Path):
        self.root = root
        self.log_path = root / "requests.jsonl"
        root.mkdir(parents=True, exist_ok=True)

    def tile_path(self, layer: str, zoom: int, tile: Tile) -> Path:
        return self.root / "ortho" / layer / str(zoom) / str(tile[0]) / f"{tile[1]}.jpg"

    def has_tile(self, layer: str, zoom: int, tile: Tile) -> bool:
        return self.tile_path(layer, zoom, tile).exists()

    def path_for(self, url: str) -> Path | None:
        """Where the answer to this address is kept, or None if it must not be kept."""
        tile = TILE_URL.search(url)
        if tile:
            layer, zoom, x, y = tile.groups()
            return self.tile_path(layer, int(zoom), (int(x), int(y)))
        if STATIC_URL.search(url) and hide_token(url) == url:
            return self.root / "page" / hashlib.sha256(url.encode()).hexdigest()[:24]
        return None

    def read(self, url: str) -> tuple[bytes, str] | None:
        path = self.path_for(url)
        if path is None or not path.exists():
            return None
        if TILE_URL.search(url):
            return path.read_bytes(), "image/jpeg"
        kind = path.with_suffix(".type")
        return (path.read_bytes(), kind.read_text()) if kind.exists() else None

    def write(self, url: str, body: bytes, content_type: str) -> bool:
        path = self.path_for(url)
        is_tile = bool(TILE_URL.search(url))
        if path is None or not body or (is_tile and not body.startswith(JPEG_START)):
            return False
        path.parent.mkdir(parents=True, exist_ok=True)
        # Written aside first, so that an interrupted run can't leave half a tile.
        partial = path.with_suffix(".part")
        partial.write_bytes(body)
        partial.replace(path)
        if not is_tile:
            path.with_suffix(".type").write_text(content_type)
        return True

    def log(self, url: str, status: int | str) -> None:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self.log_path.open("a") as log:
            log.write(json.dumps({"at": now, "status": status, "url": hide_token(url)[:200]}) + "\n")

    def requests_today(self) -> int:
        if not self.log_path.exists():
            return 0
        today = datetime.now(timezone.utc).date().isoformat()
        with self.log_path.open() as log:
            return sum(json.loads(line)["at"].startswith(today) for line in log)


def copy_new_files(source: Path, target: Path) -> int:
    """Copy what the target lacks, and the request log when the source's is longer."""
    copied = 0
    for path in sorted(source.rglob("*")):
        if not path.is_file() or path.suffix == ".part":
            continue
        goal = target / path.relative_to(source)
        grown_log = path.suffix == ".jsonl" and goal.exists() and path.stat().st_size > goal.stat().st_size
        if goal.exists() and not grown_log:
            continue
        goal.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, goal)
        copied += 1
    return copied
