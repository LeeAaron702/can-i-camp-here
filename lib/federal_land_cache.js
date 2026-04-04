// Offline-capable Federal Land Query Library
// This library performs point-in-polygon checks against cached GeoJSON data

class FederalLandCache {
    constructor() {
        this.cache = new Map(); // state_code -> GeoJSON data
        this.index = null;
        this.loadStatus = new Map();
    }
    
    async loadIndex() {
        try {
            const response = await fetch('data/federal_lands/index.json');
            this.index = await response.json();
            console.log('Loaded federal lands index:', this.index);
            return true;
        } catch (error) {
            console.error('Failed to load index:', error);
            return false;
        }
    }
    
    async loadStateData(stateCode) {
        if (this.cache.has(stateCode)) {
            return this.cache.get(stateCode);
        }
        
        if (this.loadStatus.get(stateCode) === 'loading') {
            // Wait for existing load
            await new Promise(resolve => {
                const check = () => {
                    if (this.loadStatus.get(stateCode) !== 'loading') {
                        resolve();
                    } else {
                        setTimeout(check, 100);
                    }
                };
                check();
            });
            return this.cache.get(stateCode);
        }
        
        this.loadStatus.set(stateCode, 'loading');
        
        try {
            // Try gzipped version first (smaller)
            const filename = `optimized_${stateCode.toLowerCase()}_federal_lands.geojson`;
            const response = await fetch(`data/federal_lands/${filename}`);
            
            if (!response.ok) {
                throw new Error(`Failed to load ${stateCode}: ${response.status}`);
            }
            
            const data = await response.json();
            this.cache.set(stateCode, data);
            this.loadStatus.set(stateCode, 'loaded');
            
            console.log(`Loaded ${stateCode}: ${data.features.length} features`);
            return data;
            
        } catch (error) {
            console.error(`Error loading ${stateCode}:`, error);
            this.loadStatus.set(stateCode, 'error');
            return null;
        }
    }
    
    getStateForPoint(lat, lng) {
        if (!this.index) return null;
        
        // Find which state(s) contain this point
        const matchingStates = [];
        
        for (const [stateCode, stateInfo] of Object.entries(this.index.states)) {
            const [minLon, minLat, maxLon, maxLat] = stateInfo.bounds;
            
            if (lng >= minLon && lng <= maxLon && 
                lat >= minLat && lat <= maxLat) {
                matchingStates.push(stateCode);
            }
        }
        
        return matchingStates;
    }
    
    async queryPoint(lat, lng) {
        // Find relevant states
        const states = this.getStateForPoint(lat, lng);
        
        if (!states || states.length === 0) {
            return null;
        }
        
        console.log(`Checking point in states: ${states.join(', ')}`);
        
        // Load and check each state
        for (const stateCode of states) {
            const data = await this.loadStateData(stateCode);
            
            if (!data) continue;
            
            // Check each feature
            for (const feature of data.features) {
                // Quick bbox check first
                if (feature.bbox) {
                    const [minLon, minLat, maxLon, maxLat] = feature.bbox;
                    if (lng < minLon || lng > maxLon || 
                        lat < minLat || lat > maxLat) {
                        continue;
                    }
                }
                
                // Full point-in-polygon check
                if (this.pointInPolygon(lat, lng, feature.geometry)) {
                    return {
                        feature: feature,
                        state: stateCode,
                        source: 'offline_cache'
                    };
                }
            }
        }
        
        return null;
    }
    
    pointInPolygon(lat, lng, geometry) {
        if (!geometry) return false;
        
        if (geometry.type === 'Polygon') {
            return this.pointInPolygonRing(lat, lng, geometry.coordinates[0]);
        } 
        else if (geometry.type === 'MultiPolygon') {
            for (const polygon of geometry.coordinates) {
                if (this.pointInPolygonRing(lat, lng, polygon[0])) {
                    return true;
                }
            }
        }
        
        return false;
    }
    
    pointInPolygonRing(lat, lng, ring) {
        // Ray casting algorithm
        let inside = false;
        
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [xi, yi] = ring[i];
            const [xj, yj] = ring[j];
            
            const intersect = ((yi > lat) !== (yj > lat))
                && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi);
            
            if (intersect) inside = !inside;
        }
        
        return inside;
    }
}

// Export for use in app.js
window.FederalLandCache = FederalLandCache;
