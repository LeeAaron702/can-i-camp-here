#!/bin/bash

# Master setup script for offline camping app
# This script downloads and prepares all data for offline use

set -e  # Exit on error

PROJECT_ROOT="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$PROJECT_ROOT"

echo "========================================="
echo "Can I Camp Here? - Offline Setup"
echo "========================================="
echo ""
echo "This will:"
echo "  1. Download federal land data for western US"
echo "  2. Optimize data for mobile use"
echo "  3. (Optional) Download offline map tiles (large)"
echo "  4. Prepare project for iOS build"
echo ""
echo "⚠️  Requirements:"
echo "  - Python 3"
echo "  - Internet connection (setup only)"
echo "  - ~500 MB disk space"
echo "  - 30-60 minutes"
echo ""
read -p "Continue? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]
then
    echo "Cancelled."
    exit 1
fi

echo ""
echo "========================================="
echo "Step 1: Checking Dependencies"
echo "========================================="

# Check Python
if ! command -v python3 &> /dev/null
then
    echo "❌ Python 3 is required but not found"
    exit 1
fi

echo "✓ Python 3: $(python3 --version)"

# Check required directories exist
if [ ! -d "scripts" ]; then
    echo "❌ Scripts directory not found"
    exit 1
fi

if [ ! -d "lib/leaflet" ]; then
    echo "❌ Leaflet library not found in lib/leaflet"
    exit 1
fi

echo "✓ Project structure verified"

echo ""
echo "========================================="
echo "Step 2: Downloading Federal Land Data"
echo "========================================="
echo "This will take 30-60 minutes..."
echo ""

python3 scripts/download_federal_lands.py

if [ $? -ne 0 ]; then
    echo ""
    echo "❌ Download failed. Check your internet connection."
    exit 1
fi

echo ""
echo "========================================="
echo "Step 3: Optimizing Data"
echo "========================================="
echo ""

python3 scripts/optimize_data.py

if [ $? -ne 0 ]; then
    echo ""
    echo "❌ Optimization failed."
    exit 1
fi


echo ""
echo "========================================="
echo "Step 3b (Optional): Downloading Offline Map Tiles"
echo "========================================="
echo ""
echo "Offline tiles enable a fully offline basemap (no internet required for maps)."
echo "⚠️  This can be 1-2+ GB and may take a long time."
read -p "Download offline map tiles now? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]
then
    python3 scripts/download_tiles.py
else
    echo "Skipping tile download. (You can run: python3 scripts/download_tiles.py)"
fi

echo ""
echo "========================================="
echo "Step 4: Verifying Installation"
echo "========================================="
echo ""

# Check that data was created
DATA_DIR="$PROJECT_ROOT/data/federal_lands"
if [ ! -d "$DATA_DIR" ]; then
    echo "❌ Data directory not created"
    exit 1
fi

# Count optimized files
OPTIMIZED_COUNT=$(ls -1 "$DATA_DIR"/optimized_*.geojson 2>/dev/null | wc -l | tr -d ' ')
echo "✓ Found $OPTIMIZED_COUNT optimized state files"

# Check for index
if [ ! -f "$DATA_DIR/index.json" ]; then
    echo "⚠️  Warning: index.json not found"
else
    echo "✓ Index file created"
fi

# Calculate total size
TOTAL_SIZE=$(du -sh "$DATA_DIR" | cut -f1)
echo "✓ Total data size: $TOTAL_SIZE"

# Check tiles (optional)
TILES_DIR="$PROJECT_ROOT/data/tiles"
if [ -d "$TILES_DIR" ]; then
    TILE_COUNT=$(find "$TILES_DIR" -type f -name '*.png' 2>/dev/null | wc -l | tr -d ' ')
    if [ "$TILE_COUNT" -gt 0 ]; then
        TILES_SIZE=$(du -sh "$TILES_DIR" | cut -f1)
        echo "✓ Offline tiles: $TILE_COUNT files ($TILES_SIZE)"
    else
        echo "ℹ Offline tiles: not downloaded"
    fi
else
    echo "ℹ Offline tiles: not downloaded"
fi

echo ""
echo "========================================="
echo "✅ SETUP COMPLETE!"
echo "========================================="
echo ""
echo "Your app is now ready for offline use!"
echo ""
echo "📊 Summary:"
echo "  - States covered: 11 (WA, OR, CA, NV, ID, MT, WY, UT, CO, AZ, NM)"
echo "  - Data size: $TOTAL_SIZE"
echo "  - Mode: Offline-first (and offline-only when your device is offline)"
echo ""
echo "🧪 Test locally:"
echo "  python3 -m http.server 8000"
echo "  Open: http://localhost:8000"
echo ""
echo "📱 Build iOS app:"
echo "  See iOS_BUILD_GUIDE.md for complete instructions"
echo ""
echo "📖 Documentation:"
echo "  - OFFLINE_SETUP.md - Setup guide"
echo "  - iOS_BUILD_GUIDE.md - iOS build instructions"
echo "  - TEST_LOCATIONS.md - Test coordinates"
echo ""
echo "Happy camping! 🏕️"
