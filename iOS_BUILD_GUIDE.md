# Building iOS App - "Can I Camp Here?"

This guide walks you through converting the web app into a native iOS app using WKWebView.

## Overview

The app will be a **hybrid app** using WKWebView to display the HTML/CSS/JavaScript interface, with all data bundled locally for offline use. No server required!

## Architecture

```
iOS App (Swift/SwiftUI)
    └── WKWebView
        ├── index.html
        ├── app.js (offline-first logic)
        ├── styles.css
        ├── lib/ (Leaflet.js, federal_land_cache.js)
        └── data/ (GeoJSON files for western US)
```

## Prerequisites

- macOS with Xcode 14+ installed
- Apple Developer account (free or paid)
- Completed data download (see Data Preparation section)

---

## Part 1: Data Preparation

### Step 1: Download Federal Land Data

```bash
cd "/Users/lee/Documents/Projects/BLM Map/scripts"

# Download data for all western states (30-60 minutes)
python3 download_federal_lands.py

# Optimize for mobile (reduces file size)
python3 optimize_data.py
```

**Expected Result:**
- `data/federal_lands/` will contain:
  - `optimized_*.geojson.gz` files (one per state)
  - `index.json` (master index)
  - Total size: ~200-500 MB

### Step 2: (Optional) Download Map Tiles

⚠️ **WARNING**: Map tiles are VERY large (2-10 GB depending on zoom levels)

**Option A: Online Tiles** (Recommended for MVP)
- Keep using OpenStreetMap tiles (requires internet)
- Smaller app size
- Good for initial testing

**Option B: Offline Tiles** (Full Offline)
```bash
python3 download_tiles.py
```
- Choose lower zoom levels (4-10) for reasonable size
- ~1-2 GB for basic coverage
- True offline operation

**Option C: Hybrid Approach** (Best User Experience)
- Use online tiles when available
- Cache recently viewed areas
- Implement with WKWebView's `WKWebsiteDataStore`

---

## Part 2: Create Xcode Project

### Step 1: Create New iOS Project

1. Open Xcode
2. **File → New → Project**
3. Choose **iOS → App**
4. Configure:
   - **Product Name**: `Can I Camp Here`
   - **Organization ID**: `com.yourname` (or your domain)
   - **Interface**: `SwiftUI`
   - **Language**: `Swift`
   - **Storage**: `None`
5. Save in a location outside the current project

### Step 2: Add Web Resources to Project

1. In Finder, create this structure in your Xcode project folder:

```
CanICampHere/
├── CanICampHere.xcodeproj
├── CanICampHere/
│   ├── ContentView.swift
│   ├── Assets.xcassets/
│   └── WebApp/              ← CREATE THIS FOLDER
│       ├── index.html
│       ├── app.js
│       ├── styles.css
│       ├── lib/
│       │   ├── leaflet/
│       │   └── federal_land_cache.js
│       └── data/
│           └── federal_lands/
│               ├── index.json
│               ├── optimized_wa_federal_lands.geojson
│               ├── optimized_or_federal_lands.geojson
│               ├── optimized_ca_federal_lands.geojson
│               ├── optimized_nv_federal_lands.geojson
│               ├── optimized_id_federal_lands.geojson
│               ├── optimized_mt_federal_lands.geojson
│               ├── optimized_wy_federal_lands.geojson
│               ├── optimized_ut_federal_lands.geojson
│               ├── optimized_co_federal_lands.geojson
│               ├── optimized_az_federal_lands.geojson
│               └── optimized_nm_federal_lands.geojson
```

2. Copy your web app files:
```bash
# From your project root
cp index.html "/path/to/CanICampHere/CanICampHere/WebApp/"
cp app.js "/path/to/CanICampHere/CanICampHere/WebApp/"
cp styles.css "/path/to/CanICampHere/CanICampHere/WebApp/"
cp -r lib "/path/to/CanICampHere/CanICampHere/WebApp/"
cp -r data "/path/to/CanICampHere/CanICampHere/WebApp/"
```

3. In Xcode, drag the `WebApp` folder into your project:
   - Right-click on `CanICampHere` folder in project navigator
   - **Add Files to "CanICampHere"...**
   - Select the `WebApp` folder
   - ✅ **Create folder references** (blue folder, not yellow group!)
   - ✅ **Copy items if needed**
   - ✅ **Add to targets: CanICampHere**

### Step 3: Update Info.plist

1. Click on your project in Xcode
2. Select your target → **Info** tab
3. Add these permissions (hover over a row, click `+`):

```xml
Key: Privacy - Location When In Use Usage Description
Value: This app needs your location to check camping legality at your current position.

Key: Privacy - Location Always and When In Use Usage Description  
Value: This app needs your location to check camping legality.
```

4. Add network exception for map tiles (if using online tiles):
```xml
Key: App Transport Security Settings (Dictionary)
    └── Allow Arbitrary Loads (Boolean): YES
```

---

## Part 3: Implement WKWebView

### Step 1: Create WebView Wrapper

Create a new Swift file: **WebView.swift**

```swift
import SwiftUI
import WebKit

struct WebView: UIViewRepresentable {
    let htmlFile: String
    
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        
        // Enable JavaScript
        config.preferences.javaScriptEnabled = true
        
        // Enable location services
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        
        // Enable debugging
        #if DEBUG
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        #endif
        
        return webView
    }
    
    func updateUIView(_ webView: WKWebView, context: Context) {
        guard let url = Bundle.main.url(forResource: htmlFile, withExtension: "html", subdirectory: "WebApp") else {
            print("❌ Could not find \(htmlFile).html in WebApp folder")
            return
        }
        
        // Load with read access to entire WebApp directory
        let webAppURL = Bundle.main.url(forResource: "WebApp", withExtension: nil)!
        webView.loadFileURL(url, allowingReadAccessTo: webAppURL)
    }
    
    func makeCoordinator() -> Coordinator {
        Coordinator()
    }
    
    class Coordinator: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            print("✓ Web view loaded successfully")
        }
        
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            print("❌ Web view failed to load: \(error.localizedDescription)")
        }
    }
}
```

### Step 2: Update ContentView

Replace **ContentView.swift** with:

```swift
import SwiftUI
import CoreLocation

struct ContentView: View {
    @StateObject private var locationManager = LocationManager()
    
    var body: some View {
        ZStack {
            WebView(htmlFile: "index")
                .edgesIgnoringSafeArea(.all)
        }
        .onAppear {
            locationManager.requestPermission()
        }
    }
}

// Location Manager for requesting permissions
class LocationManager: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    
    override init() {
        super.init()
        manager.delegate = self
    }
    
    func requestPermission() {
        manager.requestWhenInUseAuthorization()
    }
    
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways:
            print("✓ Location permission granted")
        case .denied, .restricted:
            print("⚠ Location permission denied")
        case .notDetermined:
            print("⏳ Location permission not determined")
        @unknown default:
            break
        }
    }
}

struct ContentView_Previews: PreviewProvider {
    static var previews: some View {
        ContentView()
    }
}
```

---

## Part 4: Build and Test

### Step 1: Build the App

1. Select a simulator (iPhone 14 Pro) or your physical device
2. Click **Product → Build** (⌘B)
3. Fix any errors (usually path issues)

### Step 2: Run on Simulator

1. Click **Product → Run** (⌘R)
2. Wait for simulator to launch
3. The app should load showing the map

### Step 3: Test Features

✅ **Map loads correctly**
- You should see the Leaflet map centered on the US

✅ **Offline data works**
- Open Safari Web Inspector: **Develop → Simulator → index.html**
- Check console for: `✓ Offline mode enabled - using cached federal land data`
- Drop a pin in Western US (e.g., Utah, Nevada)
- Should show results from offline cache

✅ **Location permission**
- Tap "Use My Location" button
- Simulator: **Features → Location → Custom Location...**
- Try: Moab, UT (38.5, -109.5)

### Step 4: Test on Physical Device

1. Connect iPhone via USB
2. Select your device in Xcode
3. **Product → Run**
4. You may need to trust your developer certificate:
   - Settings → General → VPN & Device Management
   - Trust your developer profile

---

## Part 5: Optimization for Production

### Reduce App Size

```bash
# Compress GeoJSON files
cd data/federal_lands
gzip -9 optimized_*.geojson

# Update file loading in federal_land_cache.js to handle .gz files
```

### Implement Caching Strategy

In **app.js**, update to cache tiles:

```javascript
// Use WKWebView caching
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
    useCache: true,
    crossOrigin: true
}).addTo(map);
```

### Add App Icon

1. Create icons (1024x1024 PNG)
2. Use [AppIcon Generator](https://appicon.co/) to create all sizes
3. Drag to **Assets.xcassets → AppIcon**

### Add Launch Screen

1. Click **Assets.xcassets**
2. Right-click → **App Icons & Launch Images → New iOS Launch Screen**
3. Design a simple splash screen

---

## Part 6: App Store Submission (Optional)

### Prerequisites

- Paid Apple Developer account ($99/year)
- App Store Connect account

### Steps

1. **Archive the app**: Product → Archive
2. **Validate**: Window → Organizer → Validate
3. **Upload**: Distribute App → App Store Connect
4. **Create app listing** in App Store Connect
5. **Submit for review**

### App Store Metadata

**Name**: Can I Camp Here?

**Subtitle**: Check Camping Legality on Federal Land

**Description**:
```
Can I Camp Here? helps outdoor enthusiasts find legal camping locations on federal land across the western United States.

Features:
• Offline database of BLM, National Forest, and other federal lands
• Works without internet connection in remote areas
• Accurate camping rules for each land management agency
• Uses official USGS PAD-US data
• Covers 11 western states

Perfect for:
- Dispersed camping
- Overlanding
- Road trips
- Outdoor adventures

Note: Always verify regulations with local authorities and observe posted signs.
```

**Keywords**: camping, BLM, federal land, dispersed camping, outdoor, hiking, overlanding

**Category**: Navigation, Travel

---

## Troubleshooting

### "Could not find WebApp folder"
- Ensure you added the folder as a **folder reference** (blue), not a **group** (yellow)
- Right-click folder in Xcode → Show in Finder to verify it exists

### "Failed to load resources"
- Check that all files have correct paths in HTML
- Use relative paths only (no `/` at start)
- Check console for specific missing files

### "Offline data not loading"
- Verify `data/federal_lands/index.json` exists in bundle
- Check Safari Web Inspector console for errors
- Try hardcoding a path to debug: `const url = Bundle.main.path(forResource: "index", ofType: "json", inDirectory: "WebApp/data/federal_lands")`

### "Map tiles not loading"
- Check internet connection (unless using offline tiles)
- Verify App Transport Security settings in Info.plist
- Use Safari Web Inspector to see network requests

### "Location not working"
- Check Info.plist has location usage descriptions
- Request permission explicitly in Swift code
- Test on real device (simulator location is limited)

---

## File Size Estimates

| Component | Size | Required |
|-----------|------|----------|
| App binary | ~2 MB | ✅ Yes |
| Leaflet.js + HTML/CSS | ~1 MB | ✅ Yes |
| Federal lands data (11 states, optimized) | ~300 MB | ✅ Yes |
| Map tiles (zoom 4-10) | ~1-2 GB | ❌ Optional |
| **Total (without tiles)** | **~303 MB** | Recommended |
| **Total (with tiles)** | **~2.3 GB** | Full offline |

**Recommendation**: Ship without offline tiles for App Store. Total size ~300 MB is reasonable for a navigation app.

---

## Next Steps

1. ✅ Run `download_federal_lands.py` to get data
2. ✅ Run `optimize_data.py` to compress data
3. ✅ Create Xcode project
4. ✅ Copy files and add to project
5. ✅ Implement WebView wrapper
6. ✅ Build and test
7. 🚀 Ship to App Store!

## Support

For issues or questions:
- Check Xcode console logs
- Use Safari Web Inspector for JavaScript debugging
- Review Apple's WKWebView documentation

Good luck! 🏕️
