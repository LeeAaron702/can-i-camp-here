# Quick Start Guide - Offline Setup

This guide gets you from web app to offline-ready in 3 steps.

## 🎯 Goal
Transform the web app into a fully offline-capable app with cached federal land data for the western US.

## ⚡ Quick Setup (30-60 minutes)

### Step 1: Download Dependencies ✅
Already done! Leaflet.js is now local in `lib/leaflet/`

### Step 2: Download Federal Land Data

```bash
cd "/Users/lee/Documents/Projects/BLM Map/scripts"

# Download all western US states data (~30-60 min)
python3 download_federal_lands.py

# This downloads data for: WA, OR, CA, NV, ID, MT, WY, UT, CO, AZ, NM
# Total: ~500 MB raw data
```

**What this does:**
- Queries USGS PAD-US API for each state
- Downloads federal land boundaries (BLM, USFS, NPS, etc.)
- Saves as GeoJSON files in `data/federal_lands/`

### Step 3: Optimize for Mobile

```bash
# Still in scripts directory
python3 optimize_data.py

# This optimizes the data for iOS:
# - Reduces file size (~300 MB compressed)
# - Creates spatial index for fast queries
# - Generates master index.json
```

### Step 4: Test Locally

```bash
# From project root
cd "/Users/lee/Documents/Projects/BLM Map"
python3 -m http.server 8000

# Open browser to: http://localhost:8000
```

**Test these locations:**
- ✅ Moab, UT: 38.5, -109.5 (BLM - should show "Camping Allowed")
- ✅ Yosemite: 37.8651, -119.5384 (NPS - should show "NOT Allowed")
- ✅ LA: 34.0522, -118.2437 (Not federal - should show "NOT Allowed")

Check browser console for:
```
✓ Offline mode enabled - using cached federal land data
```

## 📱 Ready for iOS?

See **iOS_BUILD_GUIDE.md** for complete instructions on:
- Creating Xcode project
- Adding files to app bundle
- Implementing WKWebView
- Building for iPhone

## 🗂️ Project Structure After Setup

```
BLM Map/
├── index.html              ← Updated to use local resources
├── app.js                  ← Updated with offline-first logic
├── styles.css
├── lib/
│   ├── leaflet/            ← ✅ Local Leaflet.js (144 KB)
│   │   ├── leaflet.js
│   │   ├── leaflet.css
│   │   └── images/
│   └── federal_land_cache.js  ← ✅ Offline query engine
├── data/
│   └── federal_lands/      ← ✅ Downloaded data (~300 MB)
│       ├── index.json
│       ├── optimized_wa_federal_lands.geojson
│       ├── optimized_or_federal_lands.geojson
│       ├── optimized_ca_federal_lands.geojson
│       ├── optimized_nv_federal_lands.geojson
│       ├── optimized_id_federal_lands.geojson
│       ├── optimized_mt_federal_lands.geojson
│       ├── optimized_wy_federal_lands.geojson
│       ├── optimized_ut_federal_lands.geojson
│       ├── optimized_co_federal_lands.geojson
│       ├── optimized_az_federal_lands.geojson
│       └── optimized_nm_federal_lands.geojson
└── scripts/
    ├── download_federal_lands.py
    ├── optimize_data.py
    └── download_tiles.py (optional)
```

## 🔍 How It Works

### Offline-First Architecture

1. **User drops pin on map**
2. **App checks offline cache first**
   - Determines which state(s) the point is in
   - Loads that state's GeoJSON data
   - Performs point-in-polygon check
3. **Fallback to online API** (if no local data)
4. **Display results** with camping rules

### Data Flow

```
User Pin → Check State Bounds → Load State Data → Point-in-Polygon → Results
                                       ↓
                              (if data missing)
                                       ↓
                                  Online API
```

## 📊 File Sizes

| Item | Size | Notes |
|------|------|-------|
| Original web app | ~10 KB | HTML/CSS/JS only |
| + Leaflet.js local | ~150 KB | Library files |
| + Federal land data | ~300 MB | 11 western states |
| **Total offline app** | **~300 MB** | Ready for iOS |
| + Map tiles (optional) | +1-2 GB | True offline maps |

## ⚠️ Important Notes

### Internet Connection
- **Required**: First load of map tiles (unless you download tiles separately)
- **Optional**: Federal land data queries (cached locally)
- **Recommended**: Keep online for map tiles, use offline data for land queries

### Data Coverage
- **Covered**: All 11 western US states
- **Not covered**: Eastern US, Alaska, Hawaii
- **To add more states**: Edit `WESTERN_STATES` in `download_federal_lands.py`

### Data Accuracy
- **Source**: USGS PAD-US 3.0 (2023)
- **Authority**: Official federal land ownership database
- **Update frequency**: USGS updates annually
- **Limitation**: Always verify with posted signs on-site

## 🐛 Troubleshooting

### "Offline mode not enabled"
```bash
# Check if data was downloaded
ls -lh data/federal_lands/

# Should see:
# - index.json
# - optimized_*.geojson files (11 files)
```

### "No data found for [state]"
```bash
# Re-run download for that state
python3 scripts/download_federal_lands.py

# Or delete the state file and re-download:
rm data/federal_lands/ca_federal_lands.geojson
python3 scripts/download_federal_lands.py
```

### "Point-in-polygon not working"
- Check browser console for JavaScript errors
- Verify the GeoJSON file has valid geometry
- Try a known location (Moab, UT: 38.5, -109.5)

## 🚀 Performance Tips

### For Web App
- Data loads on-demand (only downloads states when needed)
- First query per state takes ~2-3 seconds
- Subsequent queries are instant (cached in memory)

### For iOS App
- Bundle all data with app (no download needed)
- First launch loads index.json (~100 KB)
- State data loaded on-demand (~30 MB per state)
- Use `WKWebView` caching for best performance

## 📈 Next Steps

1. ✅ **Test thoroughly**: Try 20+ locations across western US
2. ✅ **Verify accuracy**: Compare results with known BLM/USFS areas
3. 🎨 **Customize UI**: Update colors, add branding
4. 📱 **Build iOS app**: Follow iOS_BUILD_GUIDE.md
5. 🚀 **Ship it**: App Store or TestFlight

## 💡 Optional Enhancements

### Add More States
Edit `scripts/download_federal_lands.py`:
```python
WESTERN_STATES = {
    'WA': 'Washington',
    # ... existing states ...
    'TX': 'Texas',  # Add this
    'OK': 'Oklahoma',  # Add this
}

STATE_BOUNDS = {
    # ... existing bounds ...
    'TX': [-106.6, 25.8, -93.5, 36.5],  # Add this
}
```

### Add Offline Map Tiles
```bash
python3 scripts/download_tiles.py
# WARNING: This is 1-2 GB of data!
```

### Compress Data Further
```bash
cd data/federal_lands
gzip -9 optimized_*.geojson
# Creates .geojson.gz files (~40% smaller)
# Update federal_land_cache.js to decompress
```

## 📚 Learn More

- **iOS Guide**: `iOS_BUILD_GUIDE.md` - Complete Xcode setup
- **Test Locations**: `TEST_LOCATIONS.md` - Known test cases
- **API Docs**: Check `README.md` for data source details

---

**Need help?** Check the browser console (F12) for detailed logs about what the app is doing.
