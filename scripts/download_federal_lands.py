#!/usr/bin/env python3
"""
Download Federal Land Ownership Data for Western US
This script fetches data from USGS PAD-US for offline use in the camping app.
"""

import json
import urllib.request
import urllib.parse
import time
from pathlib import Path

# Western US States
WESTERN_STATES = {
    'WA': 'Washington',
    'OR': 'Oregon',
    'CA': 'California',
    'NV': 'Nevada',
    'ID': 'Idaho',
    'MT': 'Montana',
    'WY': 'Wyoming',
    'UT': 'Utah',
    'CO': 'Colorado',
    'AZ': 'Arizona',
    'NM': 'New Mexico'
}

# Bounding boxes for each state [minLon, minLat, maxLon, maxLat]
STATE_BOUNDS = {
    'WA': [-124.8, 45.5, -116.9, 49.0],
    'OR': [-124.6, 41.9, -116.5, 46.3],
    'CA': [-124.5, 32.5, -114.1, 42.0],
    'NV': [-120.0, 35.0, -114.0, 42.0],
    'ID': [-117.3, 41.9, -111.0, 49.0],
    'MT': [-116.1, 44.3, -104.0, 49.0],
    'WY': [-111.1, 40.9, -104.0, 45.0],
    'UT': [-114.1, 37.0, -109.0, 42.0],
    'CO': [-109.1, 36.9, -102.0, 41.0],
    'AZ': [-114.8, 31.3, -109.0, 37.0],
    'NM': [-109.1, 31.3, -103.0, 37.0]
}

# ArcGIS Feature Server endpoint
BASE_URL = "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Protected_Areas_Federal_Management_Agency/FeatureServer/0/query"

def download_state_data(state_code, state_name):
    """Download federal land data for a specific state"""
    print(f"\n{'='*60}")
    print(f"Downloading data for {state_name} ({state_code})...")
    print(f"{'='*60}")
    
    bounds = STATE_BOUNDS[state_code]
    
    # Build the query parameters
    params = {
        'where': f"State_Nm LIKE '%{state_code}%' OR State_Nm LIKE '%{state_name}%'",
        'outFields': 'Mang_Name,Unit_Nm,State_Nm,Des_Tp,Own_Name,Loc_Mang,FeatClass,Category',
        'returnGeometry': 'true',
        'geometryType': 'esriGeometryEnvelope',
        'spatialRel': 'esriSpatialRelIntersects',
        'outSR': '4326',
        'f': 'geojson',
        'resultRecordCount': '2000'
    }
    
    features = []
    offset = 0
    
    while True:
        params['resultOffset'] = str(offset)
        
        url = f"{BASE_URL}?{urllib.parse.urlencode(params)}"
        
        try:
            print(f"Fetching records {offset} to {offset + 2000}...")
            with urllib.request.urlopen(url, timeout=30) as response:
                data = json.loads(response.read().decode())
                
                if 'features' not in data or len(data['features']) == 0:
                    print(f"Retrieved {len(features)} total features for {state_name}")
                    break
                
                features.extend(data['features'])
                offset += 2000
                
                print(f"  → Got {len(data['features'])} features (total: {len(features)})")
                
                # Be nice to the API
                time.sleep(1)
                
        except Exception as e:
            print(f"Error fetching data: {e}")
            if offset == 0:
                return None
            break
    
    if not features:
        print(f"⚠️  No data found for {state_name}")
        return None
    
    # Create GeoJSON structure
    geojson = {
        'type': 'FeatureCollection',
        'metadata': {
            'state': state_name,
            'state_code': state_code,
            'feature_count': len(features),
            'download_date': time.strftime('%Y-%m-%d'),
            'source': 'USGS PAD-US 3.0',
            'bounds': bounds
        },
        'features': features
    }
    
    return geojson

def simplify_geometry(geojson, tolerance=0.001):
    """
    Simplify geometries to reduce file size.
    For iOS app, we want smaller files.
    """
    # This is a placeholder - in production you'd use a library like shapely
    # For now, just return the original
    return geojson

def main():
    """Download data for all western states"""
    print("="*60)
    print("FEDERAL LAND DATA DOWNLOADER FOR WESTERN US")
    print("="*60)
    print(f"Downloading data for {len(WESTERN_STATES)} states")
    print("This may take 30-60 minutes depending on your connection")
    print("="*60)
    
    # Create output directory
    data_dir = Path(__file__).parent.parent / 'data' / 'federal_lands'
    data_dir.mkdir(parents=True, exist_ok=True)
    
    success_count = 0
    failed_states = []
    
    for state_code, state_name in WESTERN_STATES.items():
        output_file = data_dir / f'{state_code.lower()}_federal_lands.geojson'
        
        # Skip if already downloaded (comment this out to re-download)
        if output_file.exists():
            print(f"\n✓ {state_name} already downloaded, skipping...")
            success_count += 1
            continue
        
        geojson = download_state_data(state_code, state_name)
        
        if geojson:
            # Save the data
            with open(output_file, 'w') as f:
                json.dump(geojson, f, separators=(',', ':'))
            
            file_size = output_file.stat().st_size / 1024 / 1024
            print(f"✓ Saved to {output_file.name} ({file_size:.2f} MB)")
            success_count += 1
        else:
            print(f"✗ Failed to download {state_name}")
            failed_states.append(state_name)
        
        # Pause between states
        time.sleep(2)
    
    print("\n" + "="*60)
    print("DOWNLOAD COMPLETE")
    print("="*60)
    print(f"Successfully downloaded: {success_count}/{len(WESTERN_STATES)} states")
    
    if failed_states:
        print(f"Failed states: {', '.join(failed_states)}")
    
    # Calculate total size
    total_size = sum(f.stat().st_size for f in data_dir.glob('*.geojson')) / 1024 / 1024
    print(f"Total data size: {total_size:.2f} MB")
    
    print("\nNext steps:")
    print("1. Review the downloaded data in the data/federal_lands/ directory")
    print("2. Run optimize_data.py to compress and optimize for mobile")
    print("3. Update app.js to use the local data files")

if __name__ == '__main__':
    main()
