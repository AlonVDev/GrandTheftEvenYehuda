---
paths:
  - "tools/**"
  - "public/**"
---
# Models, textures and tools

- Never edit a generated file in public/. Change its script and run it again.
- Every model has a near, a phone and a far version, and real sizes in metres.
- Building models (public/landmarks/, tools/export/houses.py, karaso.py) keep the real
  building's size and shape. Making one lighter must not change its outline or height. Change
  one only to correct a proven mistake: see "Buildings stay as they are" in CLAUDE.md.
- One command per asset type. It checks sizes, triangles and file weight, and
  fails over the limit.
- Prefer our own models and free ones that allow reuse. Note the license.
- No real brand logos, faces or readable plates.
- Look at the result in a small test page before opening the whole game.
