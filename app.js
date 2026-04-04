// Initialize map
let map;
let currentMarker = null;
let currentLocation = null;
let federalLandCache = null;
let offlineMode = false;

function isOfflineOnly() {
    // Offline-only when:
    // - browser reports no network, OR
    // - user explicitly requests it via query param (useful for testing/iOS)
    try {
        const params = new URLSearchParams(window.location.search);
        return params.has('offline') || navigator.onLine === false;
    } catch {
        return navigator.onLine === false;
    }
}

function latLngToTileXY(lat, lng, zoom) {
    const latRad = (lat * Math.PI) / 180;
    const n = 2 ** zoom;
    const x = Math.floor(((lng + 180) / 360) * n);
    const y = Math.floor(
        ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n
    );
    return { x, y };
}

async function canLoadLocalTiles() {
    // We probe one tile that should exist if tiles were downloaded.
    // Use a point in the western US bounds and the default lowest zoom.
    const probeZoom = 4;
    const { x, y } = latLngToTileXY(40, -115, probeZoom);
    const url = `data/tiles/${probeZoom}/${x}/${y}.png`;

    try {
        const res = await fetch(url, { method: 'GET', cache: 'no-store' });
        return res.ok;
    } catch {
        return false;
    }
}

function createBlankBaseLayer() {
    const layer = L.gridLayer({
        attribution: '',
        tileSize: 256,
        updateWhenIdle: true
    });

    layer.createTile = function () {
        const tile = document.createElement('div');
        tile.style.width = '256px';
        tile.style.height = '256px';
        tile.style.background = 'transparent';
        return tile;
    };

    return layer;
}

async function addBaseLayer() {
    const offlineOnly = isOfflineOnly();

    // Prefer local tiles if present.
    if (await canLoadLocalTiles()) {
        console.log('✓ Using local offline map tiles');
        L.tileLayer('data/tiles/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19,
            maxNativeZoom: 11
        }).addTo(map);
        return;
    }

    if (offlineOnly) {
        console.log('⚠ Offline-only mode: local tiles not found; using blank map background');
        createBlankBaseLayer().addTo(map);
        return;
    }

    // Online fallback: OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
}

// Initialize the map centered on the US
async function initMap() {
    map = L.map('map').setView([39.8283, -98.5795], 4); // Center of US

    // Add a base layer suitable for offline operation
    await addBaseLayer();
    
    // Add click event to map
    map.on('click', onMapClick);
    
    // Initialize offline cache
    initOfflineCache();
}

// Initialize offline federal land cache
async function initOfflineCache() {
    try {
        federalLandCache = new FederalLandCache();
        const loaded = await federalLandCache.loadIndex();
        
        if (loaded) {
            offlineMode = true;
            console.log('✓ Offline mode enabled - using cached federal land data');
        } else {
            console.log('⚠ Offline data not available - will use online API');
        }
    } catch (error) {
        console.log('⚠ Could not initialize offline cache:', error);
    }
}

// Handle map click
function onMapClick(e) {
    placePin(e.latlng.lat, e.latlng.lng);
}

// Place a pin on the map
function placePin(lat, lng) {
    // Remove existing marker if any
    if (currentMarker) {
        map.removeLayer(currentMarker);
    }
    
    // Add new marker
    currentMarker = L.marker([lat, lng], {
        icon: L.icon({
            iconUrl: 'lib/leaflet/images/marker-icon-red.png',
            shadowUrl: 'lib/leaflet/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
        })
    }).addTo(map);
    
    currentLocation = { lat, lng };
    
    // Center map on marker
    map.setView([lat, lng], 13);
    
    // Check camping legality
    checkCampingLegality(lat, lng);
}

// Check camping legality using authoritative federal land data
async function checkCampingLegality(lat, lng) {
    const resultsDiv = document.getElementById('results');
    const resultsContent = document.getElementById('resultsContent');

    const offlineOnly = isOfflineOnly();
    
    // Show results section with loading state
    resultsDiv.classList.remove('hidden');
    resultsContent.innerHTML = '<div class="loading">Checking land ownership and camping rules...</div>';
    
    // Try offline cache first
    if (offlineMode && federalLandCache) {
        console.log('Using offline cache...');
        
        try {
            const result = await federalLandCache.queryPoint(lat, lng);
            
            if (result) {
                // Found in offline data
                displayOfflineResults(lat, lng, result);
                return;
            } else {
                // Not on federal land according to offline data
                displayNotFederalLand(lat, lng, 'offline');
                return;
            }
        } catch (error) {
            console.error('Offline query failed, falling back to online:', error);
        }
    }
    
    // Fallback to online API
    if (offlineOnly) {
        console.log('Offline-only mode: skipping online API fallback');
        resultsContent.innerHTML = `
            <div class="result-card not-allowed">
                <div class="result-status not-allowed">⚠️ Offline</div>
                <div class="result-details">
                    Unable to check land ownership because offline data is not available for this location.
                    <br><br>
                    <strong>To enable offline checks:</strong>
                    <ul>
                        <li>Run <code>./setup_offline.sh</code> to download federal land data</li>
                        <li>(Optional) Download map tiles for offline maps: <code>python3 scripts/download_tiles.py</code></li>
                    </ul>
                </div>
            </div>
        `;
        return;
    }

    console.log('Using online API...');
    
    try {
        // Use USGS PAD-US (Protected Areas Database) - THE authoritative source for federal land ownership
        const padusUrl = `https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Protected_Areas_Federal_Management_Agency/FeatureServer/0/query?` +
            `geometry=${lng},${lat}&` +
            `geometryType=esriGeometryPoint&` +
            `inSR=4326&` +
            `spatialRel=esriSpatialRelIntersects&` +
            `outFields=Mang_Name,Unit_Nm,State_Nm,Des_Tp,Own_Name,Loc_Mang&` +
            `returnGeometry=false&` +
            `f=json`;
        
        const response = await fetch(padusUrl);
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error.message || 'API Error');
        }
        
        // Display results based on federal land ownership
        displayLandOwnershipResults(lat, lng, data.features || []);
        
    } catch (error) {
        console.error('Error checking land ownership:', error);
        resultsContent.innerHTML = `
            <div class="result-card not-allowed">
                <div class="result-status not-allowed">⚠️ Error</div>
                <div class="result-details">
                    Unable to check land ownership data. 
                    ${offlineMode ? 'Offline data may not cover this area.' : 'Please check your internet connection and try again.'}
                    <br><br>Error: ${error.message}
                </div>
            </div>
        `;
    }
}

// Display results based on federal land ownership
function displayLandOwnershipResults(lat, lng, features, fromOffline = false) {
    const resultsContent = document.getElementById('resultsContent');
    
    if (features.length === 0) {
        // Not on federal land
        resultsContent.innerHTML = `
            <div class="result-card not-allowed">
                <div class="result-status not-allowed">❌ Camping NOT Allowed</div>
                <div class="result-details">
                    <div class="coordinates">
                        📍 Coordinates: ${lat.toFixed(6)}, ${lng.toFixed(6)}
                    </div>
                    <h3>Land Status: Not Federal Land</h3>
                    <p>This location is NOT on federal public land. It is likely:</p>
                    <ul>
                        <li>Private property (camping requires owner permission)</li>
                        <li>State or local government land (check local regulations)</li>
                        <li>Tribal land (check with tribal authorities)</li>
                    </ul>
                    <p style="margin-top: 15px;"><strong>⚠️ Do not camp here without explicit permission from the landowner.</strong></p>
                </div>
            </div>
        `;
        return;
    }
    
    // On federal land - determine camping rules by agency
    const feature = features[0].attributes;
    const managingAgency = feature.Mang_Name || 'Unknown';
    const unitName = feature.Unit_Nm || 'Federal Land';
    const state = feature.State_Nm || '';
    const designationType = feature.Des_Tp || '';
    
    let allowed, statusClass, statusIcon, details, rules;
    
    switch(managingAgency) {
        case 'BLM':
            // Bureau of Land Management - BUT check for special designations
            if (designationType === 'NCA' || designationType === 'NM' || designationType === 'WSA' || designationType === 'W') {
                // National Conservation Area, National Monument, Wilderness Study Area, or Wilderness
                allowed = false;
                statusClass = 'maybe';
                statusIcon = '⚠️';
                details = `This is <strong>Bureau of Land Management</strong> land with special designation${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. This is a <strong>${designationType === 'NCA' ? 'National Conservation Area' : designationType === 'NM' ? 'National Monument' : designationType === 'WSA' ? 'Wilderness Study Area' : 'Wilderness Area'}</strong> with restricted camping.`;
                rules = [
                    '⚠️ Camping rules are MORE RESTRICTIVE than regular BLM land',
                    '⚠️ Many areas prohibit camping entirely',
                    '✓ Camping may only be allowed in designated areas',
                    '✓ Check with local BLM office for specific rules',
                    '✓ Look for posted signs indicating camping areas',
                    '✓ Some areas require permits',
                    '✓ Respect all closures and restrictions'
                ];
            } else {
                // Regular BLM land - Generally allows dispersed camping
                allowed = true;
                statusClass = 'allowed';
                statusIcon = '✅';
                details = `This is <strong>Bureau of Land Management (BLM)</strong> land${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. Dispersed camping is generally ALLOWED.`;
                rules = [
                    '✓ Camp on existing sites when available',
                    '✓ Stay within 300 feet of roads',
                    '✓ Maximum stay: 14 days in any 28-day period',
                    '✓ Camp at least 200 feet from water sources',
                    '✓ Check for posted closures or restrictions',
                    '✓ No campfires during fire restrictions',
                    '✓ Pack out ALL trash - Leave No Trace'
                ];
            }
            break;
            
        case 'USFS':
            // US Forest Service - Generally allows dispersed camping
            allowed = true;
            statusClass = 'allowed';
            statusIcon = '✅';
            details = `This is <strong>US Forest Service</strong> land${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. Dispersed camping is generally ALLOWED.`;
            rules = [
                '✓ Use existing campsites when possible',
                '✓ Camp at least 200 feet from lakes, streams, and trails',
                '✓ Maximum stay: 14 days, then move at least 5 miles',
                '✓ No camping in day-use only areas',
                '✓ Check for seasonal closures',
                '✓ Follow all posted restrictions',
                '✓ Practice Leave No Trace principles'
            ];
            break;
            
        case 'NPS':
            // National Park Service - Usually NO dispersed camping
            allowed = false;
            statusClass = 'not-allowed';
            statusIcon = '❌';
            details = `This is <strong>National Park Service</strong> land${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. Dispersed camping is NOT allowed.`;
            rules = [
                '✗ NO dispersed camping allowed',
                '✓ Camping only in designated campgrounds',
                '✓ Reservations usually required (recreation.gov)',
                '✓ Backcountry camping may require special permit',
                '✓ Check park website for specific regulations'
            ];
            break;
            
        case 'FWS':
            // Fish & Wildlife Service - Usually restricted
            allowed = false;
            statusClass = 'maybe';
            statusIcon = '⚠️';
            details = `This is <strong>US Fish & Wildlife Service</strong> land${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. Camping rules vary by refuge.`;
            rules = [
                '⚠ Most refuges do NOT allow camping',
                '⚠ Some refuges have designated camping areas',
                '✓ Check with specific refuge headquarters',
                '✓ Many refuges are day-use only'
            ];
            break;
            
        case 'DOD':
        case 'USACE':
            // Department of Defense / Army Corps of Engineers
            allowed = false;
            statusClass = 'not-allowed';
            statusIcon = '❌';
            details = `This is <strong>military or Army Corps</strong> land${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. Camping generally NOT allowed.`;
            rules = [
                '✗ Most military land is closed to public',
                '✓ Some Army Corps areas have campgrounds',
                '✓ Check with local office for access'
            ];
            break;
            
        default:
            // Other federal agency
            allowed = null;
            statusClass = 'maybe';
            statusIcon = '⚠️';
            details = `This is federal land managed by <strong>${managingAgency}</strong>${unitName ? ': ' + unitName : ''}${state ? ' in ' + state : ''}. Camping rules unclear.`;
            rules = [
                '⚠ Contact the managing agency for camping rules',
                '⚠ Do not assume camping is allowed'
            ];
    }
    
    resultsContent.innerHTML = `
        <div class="result-card ${statusClass}">
            <div class="result-status ${statusClass}">${statusIcon} ${allowed === true ? 'Camping Allowed' : allowed === false ? 'Camping NOT Allowed' : 'Check Local Rules'}</div>
            <div class="result-details">
                <div class="coordinates">
                    📍 Coordinates: ${lat.toFixed(6)}, ${lng.toFixed(6)}
                </div>
                
                <h3>Land Ownership:</h3>
                <p>${details}</p>
                
                <h3>Camping Rules:</h3>
                <ul>
                    ${rules.map(rule => `<li>${rule}</li>`).join('')}
                </ul>
                
                ${allowed === true ? `
                <div style="margin-top: 20px; padding: 15px; background: #d4edda; border-radius: 5px; border-left: 4px solid #28a745;">
                    <strong>✅ You can legally camp here</strong> following the rules above. Always check for posted closures, fire restrictions, and seasonal limitations.
                </div>
                ` : ''}
                
                ${allowed === false ? `
                <div style="margin-top: 20px; padding: 15px; background: #f8d7da; border-radius: 5px; border-left: 4px solid #dc3545;">
                    <strong>❌ Do not camp here.</strong> Camping is not permitted on this land without special authorization.
                </div>
                ` : ''}
                
                ${allowed === null ? `
                <div style="margin-top: 20px; padding: 15px; background: #fff3cd; border-radius: 5px; border-left: 4px solid #ffc107;">
                    <strong>⚠️ Special restrictions apply.</strong> Check with the managing agency for current camping rules and look for posted signs on-site.
                </div>
                ` : ''}
            </div>
        </div>
        
        <div class="data-sources">
            <h3>📊 Data Source:</h3>
            <ul>
                <li>✅ <strong>USGS PAD-US</strong> (Protected Areas Database) - Official federal land ownership database</li>
                <li>✅ Updated: 2023 (PAD-US 3.0)</li>
                <li>✅ Authority: U.S. Geological Survey</li>
                ${fromOffline ? '<li>📱 <strong>Offline Mode</strong> - Using cached data</li>' : '<li>🌐 <strong>Online Mode</strong> - Live API data</li>'}
            </ul>
            <p style="margin-top: 10px; color: #555; font-size: 0.9rem;">
                This data shows official federal land ownership and management. Always observe posted signs and current closures on-site.
            </p>
        </div>
    `;
}

// Display results from offline cache
function displayOfflineResults(lat, lng, result) {
    const props = result.feature.properties;
    const managingAgency = props.agency || 'Unknown';
    const unitName = props.name || 'Federal Land';
    const state = props.state || '';
    const designationType = props.type || '';
    
    // Convert to format compatible with existing display logic
    const features = [{
        attributes: {
            Mang_Name: managingAgency,
            Unit_Nm: unitName,
            State_Nm: state,
            Des_Tp: designationType
        }
    }];
    
    displayLandOwnershipResults(lat, lng, features, true);
}

// Display not federal land result
function displayNotFederalLand(lat, lng, source) {
    const resultsContent = document.getElementById('resultsContent');
    
    resultsContent.innerHTML = `
        <div class="result-card not-allowed">
            <div class="result-status not-allowed">❌ Camping NOT Allowed</div>
            <div class="result-details">
                <div class="coordinates">
                    📍 Coordinates: ${lat.toFixed(6)}, ${lng.toFixed(6)}
                </div>
                <h3>Land Status: Not Federal Land</h3>
                <p>This location is NOT on federal public land. It is likely:</p>
                <ul>
                    <li>Private property (camping requires owner permission)</li>
                    <li>State or local government land (check local regulations)</li>
                    <li>Tribal land (check with tribal authorities)</li>
                </ul>
                <p style="margin-top: 15px;"><strong>⚠️ Do not camp here without explicit permission from the landowner.</strong></p>
                
                <div class="data-sources">
                    <p style="margin-top: 15px; color: #555; font-size: 0.9rem;">
                        ${source === 'offline' ? '📱 Data from offline cache' : '🌐 Data from online API'}
                    </p>
                </div>
            </div>
        </div>
    `;
}

// Use user's current location
function useMyLocation() {
    if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                placePin(lat, lng);
            },
            (error) => {
                alert('Unable to get your location. Please click on the map to place a pin manually.');
                console.error('Geolocation error:', error);
            }
        );
    } else {
        alert('Geolocation is not supported by your browser. Please click on the map to place a pin manually.');
    }
}

// Clear the current pin
function clearPin() {
    if (currentMarker) {
        map.removeLayer(currentMarker);
        currentMarker = null;
        currentLocation = null;
        document.getElementById('results').classList.add('hidden');
    }
}

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    
    // Set up event listeners
    document.getElementById('useMyLocation').addEventListener('click', useMyLocation);
    document.getElementById('clearPin').addEventListener('click', clearPin);
});
