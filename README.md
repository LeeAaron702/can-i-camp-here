# Can I Camp Here?

An offline-first geospatial web app that checks whether camping is legally allowed at any location in the United States. Drop a pin on the map and instantly get federal land ownership data, managing agency, and dispersed camping rules.

## Features

- **Offline-first architecture** -- works without internet using cached federal land GeoJSON data and local map tiles
- **USGS PAD-US integration** -- queries the official Protected Areas Database (PAD-US 3.0) for authoritative federal land ownership
- **Agency-specific camping rules** -- knows the dispersed camping policies for BLM, USFS, NPS, FWS, DOD/USACE, and special designations (Wilderness, NCA, WSA)
- **Point-in-polygon queries** -- ray-casting algorithm for offline GeoJSON lookups with bounding-box pre-filtering
- **Geolocation support** -- "Use My Location" button for mobile/field use
- **Local tile server** -- optional offline OpenStreetMap tiles for fully disconnected operation
- **iOS-ready** -- designed for mobile Safari with offline query param support
- **Western US coverage** -- 11 states: WA, OR, CA, NV, ID, MT, WY, UT, CO, AZ, NM

## Tech Stack

- **Leaflet.js** -- interactive map rendering (vendored locally)
- **USGS PAD-US ArcGIS REST API** -- online federal land ownership queries (no API key required)
- **Vanilla JavaScript** -- no build step, no framework
- **Python scripts** -- data download and optimization tooling

## Getting Started

### Online Mode

```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

Click anywhere on the map or use "Use My Location" to check camping legality.

### Offline Setup (Recommended for Field Use)

1. **Download federal land data** (~30-60 minutes, ~300 MB):

```bash
./setup_offline.sh
```

This downloads and optimizes GeoJSON data from the USGS PAD-US database into `data/federal_lands/`.

2. **(Optional) Download map tiles:**

```bash
python3 scripts/download_tiles.py
```

Downloads OpenStreetMap tiles into `data/tiles/` for fully offline map rendering.

3. **Use offline:**

```bash
python3 -m http.server 8000
# Append ?offline to force offline-only mode:
# http://localhost:8000?offline
```

## How It Works

When you drop a pin, the app:
1. Checks the local cached data first (instant, no network)
2. Loads the relevant state GeoJSON file
3. Performs a point-in-polygon check to identify the managing agency
4. Displays camping rules specific to that agency (BLM, USFS, NPS, etc.)
5. Falls back to the online USGS API if offline data is unavailable

## Project Structure

```
├── index.html              # Main app page
├── app.js                  # Map init, pin placement, land ownership checks
├── styles.css              # Responsive UI styles
├── lib/
│   ├── leaflet/            # Leaflet.js library (vendored)
│   └── federal_land_cache.js  # Offline point-in-polygon query engine
├── scripts/
│   ├── download_federal_lands.py  # USGS data downloader
│   ├── download_tiles.py          # OSM tile downloader
│   └── optimize_data.py           # GeoJSON optimization
├── data/                   # (gitignored) Downloaded GeoJSON + tiles
└── setup_offline.sh        # One-command offline data setup
```

## Data Source

**USGS PAD-US 3.0** (Protected Areas Database of the United States) -- the authoritative federal dataset for land ownership and management. No API key required.

## Legal Disclaimer

This application provides informational guidance only. Always verify camping regulations with official sources and local authorities. Land use rules change with season, fire danger, and local ordinances. Practice Leave No Trace.

## License

MIT
