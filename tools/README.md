# Tools

Set up once: `python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt`,
then `.venv/bin/playwright install chromium` (not needed in Claude's cloud machine).
Tests: `.venv/bin/pytest tools`.

## govmap_aerial.py: GovMap's aerial photo

    .venv/bin/python tools/govmap_aerial.py plan council_street
    .venv/bin/python tools/govmap_aerial.py fetch council_street --backup <private folder>
    .venv/bin/python tools/govmap_aerial.py picture council_street

- An area is a name from `govmap_areas.json`, or `south,west,north,east` in degrees.
- One request at a time, 2 seconds apart, 1,500 a day at most. The first error or slow
  answer stops it. Run the same command again to go on: nothing is fetched twice.
- It opens the old game's developer page, because the token was issued for that site
  and is built into that page. The page has to stay online. No token is needed here.
- Tiles go to `data/raw/govmap/`, which is not in git. Always give `--backup` on a cloud
  machine, whose disk is deleted. Tiles from the backup are used first.
- `picture` writes one JPEG, and a JSON file with its exact position beside it.
