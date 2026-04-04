#!/usr/bin/env python3
"""
Download map tiles for offline use
This downloads OpenStreetMap tiles for the western US at various zoom levels.

WARNING: This will download many GB of data and takes a long time.
For iOS app, consider using lower zoom levels or smaller regions.
"""

import urllib.request
import os
import time
from pathlib import Path
import math

# Zoom levels to download (lower = less detail but smaller size)
# For Western US:
# - Zoom 4-6: Overview (small)
# - Zoom 7-9: State level (medium)
# - Zoom 10-13: Detailed areas (large)
# Recommendation for iOS: 4-11 is reasonable (~500MB-2GB)
ZOOM_LEVELS = [4, 5, 6, 7, 8, 9, 10, 11]

# Bounding box for Western US
# [minLat, minLon, maxLat, maxLon]
WESTERN_US_BOUNDS = [31.3, -124.8, 49.0, -102.0]

def deg2num(lat, lon, zoom):
    """Convert lat/lon to tile numbers"""
    lat_rad = math.radians(lat)
    n = 2.0 ** zoom
    xtile = int((lon + 180.0) / 360.0 * n)
    ytile = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return (xtile, ytile)

def get_tile_range(bounds, zoom):
    """Get range of tiles for a bounding box at a zoom level"""
    minLat, minLon, maxLat, maxLon = bounds
    
    min_tile = deg2num(maxLat, minLon, zoom)  # NW corner
    max_tile = deg2num(minLat, maxLon, zoom)  # SE corner
    
    return (min_tile, max_tile)

def download_tile(zoom, x, y, output_dir):
    """Download a single tile"""
    url = f"https://tile.openstreetmap.org/{zoom}/{x}/{y}.png"
    
    tile_dir = output_dir / str(zoom) / str(x)
    tile_dir.mkdir(parents=True, exist_ok=True)
    
    tile_path = tile_dir / f"{y}.png"
    
    # Skip if already downloaded
    if tile_path.exists():
        return False
    
    try:
        # OpenStreetMap requires User-Agent and respectful downloading
        req = urllib.request.Request(
            url,
            headers={
                'User-Agent': 'CampingApp/1.0 (Offline tile caching for personal use)'
            }
        )
        
        with urllib.request.urlopen(req, timeout=10) as response:
            with open(tile_path, 'wb') as f:
                f.write(response.read())
        
        return True
        
    except Exception as e:
        print(f"  Error downloading {zoom}/{x}/{y}: {e}")
        return False

def estimate_tiles(bounds, zoom_levels):
    """Estimate total number of tiles"""
    total = 0
    for zoom in zoom_levels:
        min_tile, max_tile = get_tile_range(bounds, zoom)
        x_range = max_tile[0] - min_tile[0] + 1
        y_range = max_tile[1] - min_tile[1] + 1
        tiles_at_zoom = x_range * y_range
        total += tiles_at_zoom
        print(f"  Zoom {zoom}: {tiles_at_zoom:,} tiles ({x_range} x {y_range})")
    
    return total

def main():
    print("="*60)
    print("MAP TILE DOWNLOADER FOR OFFLINE USE")
    print("="*60)
    print("\n⚠️  WARNING: This downloads data from OpenStreetMap")
    print("⚠️  Please respect their tile usage policy")
    print("⚠️  Consider using lower zoom levels or smaller areas")
    print("⚠️  For production apps, consider using commercial tile services\n")
    
    tiles_dir = Path(__file__).parent.parent / 'data' / 'tiles'
    tiles_dir.mkdir(parents=True, exist_ok=True)
    
    print(f"Downloading tiles for Western US")
    print(f"Bounds: {WESTERN_US_BOUNDS}")
    print(f"Zoom levels: {ZOOM_LEVELS}")
    print(f"Output: {tiles_dir}\n")
    
    print("Estimating tile count...")
    total_tiles = estimate_tiles(WESTERN_US_BOUNDS, ZOOM_LEVELS)
    estimated_size_gb = total_tiles * 15 / 1024 / 1024  # ~15KB per tile average
    
    print(f"\n📊 Total tiles to download: {total_tiles:,}")
    print(f"📊 Estimated size: {estimated_size_gb:.2f} GB")
    print(f"📊 Estimated time: {total_tiles * 0.5 / 60:.1f} minutes (at 2 tiles/sec)\n")
    
    response = input("Continue? (yes/no): ")
    if response.lower() not in ['yes', 'y']:
        print("Cancelled.")
        return
    
    print("\nStarting download...\n")
    
    downloaded = 0
    skipped = 0
    start_time = time.time()
    
    for zoom in ZOOM_LEVELS:
        print(f"Zoom level {zoom}:")
        min_tile, max_tile = get_tile_range(WESTERN_US_BOUNDS, zoom)
        
        for x in range(min_tile[0], max_tile[0] + 1):
            for y in range(min_tile[1], max_tile[1] + 1):
                if download_tile(zoom, x, y, tiles_dir):
                    downloaded += 1
                    if downloaded % 100 == 0:
                        elapsed = time.time() - start_time
                        rate = downloaded / elapsed
                        remaining = (total_tiles - downloaded - skipped) / rate / 60
                        print(f"  Downloaded: {downloaded:,} tiles ({rate:.1f}/sec, ~{remaining:.1f} min remaining)")
                    
                    # Be respectful - don't hammer the server
                    time.sleep(0.5)
                else:
                    skipped += 1
        
        print(f"  ✓ Completed zoom {zoom}\n")
    
    elapsed = time.time() - start_time
    actual_size = sum(f.stat().st_size for f in tiles_dir.rglob('*.png')) / 1024 / 1024 / 1024
    
    print("="*60)
    print("DOWNLOAD COMPLETE")
    print("="*60)
    print(f"Downloaded: {downloaded:,} tiles")
    print(f"Skipped (existing): {skipped:,} tiles")
    print(f"Total size: {actual_size:.2f} GB")
    print(f"Time: {elapsed/60:.1f} minutes")
    print(f"\nTiles saved to: {tiles_dir}")
    
    print("\nNext steps:")
    print("1. For iOS app, copy the tiles directory to your Xcode project")
    print("2. Update app.js to use local tiles instead of online tiles")
    print("3. Consider using MBTiles format for better compression and performance")

if __name__ == '__main__':
    main()
