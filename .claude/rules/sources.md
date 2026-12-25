---
paths:
  - "data/**"
  - "tools/**"
  - "docs/sources.md"
  - "docs/permits/**"
---
# Sources and permits

- Log every source in docs/sources.md before using it, and credit it in the game.
  Always credit OpenStreetMap and the Survey of Israel.
- Not used: Google Street View, Google Earth, Apple Look Around, Mapillary,
  scraped image search, anything paid.
- A photo or video describes a place. It never becomes a texture.

## GovMap
- Both permissions name the old games. Fetch nothing new for this game until the
  Survey of Israel confirms that it is covered. Data already derived is a
  separate question for the Survey; note its answer in docs/permits/.
- Each API token works only on the website it was issued for. White City's
  approval is for use in a browser page only, never from a server.
- When fetching is allowed: one request at a time, at least 2 seconds apart,
  small batches, stop on any error or slow answer, never fetch the same thing
  twice.
- Raw answers and imagery stay in data/raw/, which is not in git. Keep a private
  backup.
