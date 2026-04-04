# Test Locations for Can I Camp Here?

Use these coordinates to test the app and verify it's working correctly:

## ✅ Should Show "Camping Allowed" (BLM Land)

### Moab, Utah - BLM Land
- **Coordinates**: 38.5, -109.5
- **Expected**: BLM - Moab Field Office
- **Camping**: ALLOWED

### Nevada Desert - BLM Land  
- **Coordinates**: 37.5, -117.5
- **Expected**: BLM land
- **Camping**: ALLOWED

## ✅ Should Show "Camping Allowed" (National Forest)

### Tahoe National Forest, California
- **Coordinates**: 39.3, -120.1
- **Expected**: USFS - Tahoe National Forest
- **Camping**: ALLOWED

### Pike National Forest, Colorado
- **Coordinates**: 38.85, -105.15
- **Expected**: USFS - Pike National Forest
- **Camping**: ALLOWED

## ❌ Should Show "Camping NOT Allowed" (National Parks)

### Yosemite National Park
- **Coordinates**: 37.8651, -119.5384
- **Expected**: NPS - Yosemite National Park
- **Camping**: NOT ALLOWED (designated campgrounds only)

### Grand Canyon National Park
- **Coordinates**: 36.1069, -112.1129
- **Expected**: NPS - Grand Canyon National Park  
- **Camping**: NOT ALLOWED (designated campgrounds only)

## ❌ Should Show "NOT on Federal Land" (Private/State Land)

### Los Angeles, CA (Urban Area)
- **Coordinates**: 34.0522, -118.2437
- **Expected**: Not on federal land
- **Camping**: NOT ALLOWED

### Phoenix, AZ (Urban Area)
- **Coordinates**: 33.4484, -112.0740
- **Expected**: Not on federal land
- **Camping**: NOT ALLOWED

## How to Test:

1. Open `index.html` in your browser
2. Click on the map at the approximate location listed above
3. Or manually enter coordinates by modifying the URL or using browser console:
   ```javascript
   placePin(38.5, -109.5)  // Moab BLM land
   ```
4. Verify the results match the expected outcomes

## Troubleshooting:

If the app isn't working:
- Check browser console for errors (F12 > Console tab)
- Verify internet connection (API requires online access)
- Check if the USGS PAD-US service is online: https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Protected_Areas_Federal_Management_Agency/FeatureServer
