#!/usr/bin/env python3
"""
Optimize Federal Land Data for Mobile/iOS App
This script processes the downloaded GeoJSON files to:
1. Simplify geometries for faster loading
2. Create a spatial index for quick queries
3. Generate a consolidated index file
4. Compress data for smaller app size
"""

import json
import gzip
from pathlib import Path
from collections import defaultdict

def simplify_properties(feature):
    """Keep only essential properties for camping queries"""
    props = feature.get('properties', {})
    
    return {
        'agency': props.get('Mang_Name', 'Unknown'),
        'name': props.get('Unit_Nm', ''),
        'state': props.get('State_Nm', ''),
        'type': props.get('Des_Tp', ''),
        'category': props.get('Category', '')
    }

def create_bbox(geometry):
    """Create a bounding box for a geometry"""
    if geometry['type'] == 'Point':
        coords = geometry['coordinates']
        return [coords[0], coords[1], coords[0], coords[1]]
    
    elif geometry['type'] == 'Polygon':
        all_coords = []
        for ring in geometry['coordinates']:
            all_coords.extend(ring)
    
    elif geometry['type'] == 'MultiPolygon':
        all_coords = []
        for polygon in geometry['coordinates']:
            for ring in polygon:
                all_coords.extend(ring)
    
    else:
        return None
    
    if not all_coords:
        return None
    
    lons = [c[0] for c in all_coords]
    lats = [c[1] for c in all_coords]
    
    return [min(lons), min(lats), max(lons), max(lats)]

def optimize_state_file(input_file):
    """Optimize a single state's GeoJSON file"""
    print(f"\nOptimizing {input_file.name}...")
    
    with open(input_file) as f:
        data = json.load(f)
    
    original_size = input_file.stat().st_size / 1024 / 1024
    feature_count = len(data.get('features', []))
    
    print(f"  Original: {feature_count} features, {original_size:.2f} MB")
    
    # Create optimized structure
    optimized = {
        'type': 'FeatureCollection',
        'metadata': data.get('metadata', {}),
        'features': []
    }
    
    agency_stats = defaultdict(int)
    
    for feature in data['features']:
        # Simplify properties
        simple_props = simplify_properties(feature)
        agency_stats[simple_props['agency']] += 1
        
        # Keep geometry but could simplify it with shapely/etc
        geometry = feature.get('geometry')
        
        # Add bounding box for quick spatial checks
        bbox = create_bbox(geometry) if geometry else None
        
        optimized_feature = {
            'type': 'Feature',
            'properties': simple_props,
            'geometry': geometry,
            'bbox': bbox
        }
        
        optimized['features'].append(optimized_feature)
    
    # Add agency stats to metadata
    optimized['metadata']['agencies'] = dict(agency_stats)
    
    # Save optimized version
    output_file = input_file.parent / f"optimized_{input_file.name}"
    
    with open(output_file, 'w') as f:
        json.dump(optimized, f, separators=(',', ':'))
    
    optimized_size = output_file.stat().st_size / 1024 / 1024
    
    # Also create a gzipped version for even smaller size
    gzip_file = input_file.parent / f"optimized_{input_file.stem}.geojson.gz"
    with gzip.open(gzip_file, 'wt') as f:
        json.dump(optimized, f, separators=(',', ':'))
    
    gzip_size = gzip_file.stat().st_size / 1024 / 1024
    
    print(f"  Optimized: {optimized_size:.2f} MB ({optimized_size/original_size*100:.1f}%)")
    print(f"  Gzipped: {gzip_size:.2f} MB ({gzip_size/original_size*100:.1f}%)")
    print(f"  Agencies: {', '.join(f'{k}: {v}' for k, v in agency_stats.items())}")
    
    return {
        'state': data['metadata']['state_code'],
        'features': feature_count,
        'original_size_mb': original_size,
        'optimized_size_mb': optimized_size,
        'gzip_size_mb': gzip_size,
        'agencies': dict(agency_stats),
        'bounds': data['metadata'].get('bounds')
    }

def create_index(stats):
    """Create a master index file for quick state lookups"""
    index = {
        'version': '1.0',
        'generated': '',
        'total_features': sum(s['features'] for s in stats),
        'total_size_mb': sum(s['gzip_size_mb'] for s in stats),
        'states': {}
    }
    
    for stat in stats:
        state = stat['state']
        index['states'][state] = {
            'features': stat['features'],
            'size_mb': stat['gzip_size_mb'],
            'agencies': stat['agencies'],
            'bounds': stat['bounds'],
            'filename': f"optimized_{state.lower()}_federal_lands.geojson.gz"
        }
    
    return index

def main():
    """Process all downloaded state files"""
    print("="*60)
    print("DATA OPTIMIZER FOR iOS APP")
    print("="*60)
    
    data_dir = Path(__file__).parent.parent / 'data' / 'federal_lands'
    
    if not data_dir.exists():
        print("Error: No data directory found. Run download_federal_lands.py first.")
        return
    
    # Find all non-optimized GeoJSON files
    input_files = [f for f in data_dir.glob('*.geojson') 
                   if not f.name.startswith('optimized_') 
                   and not f.name.startswith('index')]
    
    if not input_files:
        print("Error: No data files found to optimize.")
        return
    
    print(f"Found {len(input_files)} files to optimize\n")
    
    stats = []
    for input_file in sorted(input_files):
        stat = optimize_state_file(input_file)
        stats.append(stat)
    
    # Create index
    print("\nCreating master index...")
    index = create_index(stats)
    
    index_file = data_dir / 'index.json'
    with open(index_file, 'w') as f:
        json.dump(index, f, indent=2)
    
    print(f"✓ Saved index to {index_file.name}")
    
    print("\n" + "="*60)
    print("OPTIMIZATION COMPLETE")
    print("="*60)
    print(f"Total features: {index['total_features']:,}")
    print(f"Total size (gzipped): {index['total_size_mb']:.2f} MB")
    print(f"States processed: {len(stats)}")
    
    print("\nFor iOS app:")
    print(f"  1. Copy optimized_*.geojson.gz files to Xcode project")
    print(f"  2. Copy index.json to Xcode project")
    print(f"  3. Total app bundle size: ~{index['total_size_mb']:.0f} MB for data")

if __name__ == '__main__':
    main()
