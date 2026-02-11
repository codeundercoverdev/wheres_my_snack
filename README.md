# Where's My Snack?

A small web app to find vending machines near you. Uses your location or a search address and shows results on a dark map with a list of nearby machines (from OpenStreetMap).

## How to run

1. **Option A — Simple server (recommended)**  
   From this folder run:
   ```bash
   npx serve .
   ```
   Then open http://localhost:3000 (or the URL shown). Serving over HTTP is required for the browser to use geolocation.

2. **Option B — Open the file**  
   Open `index.html` in your browser. “Use my location” may be blocked when the page is loaded from `file://`; search by address will still work.

## Features

- **Use my location** — Find vending machines around your current position.
- **Search** — Enter an address or city to search there.
- **Radius** — Choose 500 m, 1 km, 2 km, or 5 km.
- **Map** — Click a result to zoom to it and open its popup.
- **Data** — Vending machine data comes from OpenStreetMap (amenity=vending_machine).

## Tech

- Leaflet.js + CARTO dark basemap
- Overpass API (OpenStreetMap) for vending machine POIs
- Nominatim for geocoding search queries
- No API keys required
