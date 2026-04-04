# iOS App Development Checklist

Track your progress building the "Can I Camp Here?" iOS app.

---

## Phase 1: Offline Data Setup

- [ ] **Run setup script**
  ```bash
  cd "/Users/lee/Documents/Projects/BLM Map"
  ./setup_offline.sh
  ```
  - [ ] Script completes without errors
  - [ ] ~300 MB data downloaded
  - [ ] 11 state files created
  - [ ] index.json exists

- [ ] **Test locally in browser**
  ```bash
  python3 -m http.server 8000
  # Open http://localhost:8000
  ```
  - [ ] Map loads correctly
  - [ ] Console shows: `✓ Offline mode enabled`
  - [ ] Drop pin in Utah → shows camping allowed
  - [ ] Drop pin in LA → shows not federal land
  - [ ] Results show "📱 Offline Mode" badge

- [ ] **Verify file structure**
  ```
  ✓ lib/leaflet/ exists
  ✓ lib/federal_land_cache.js exists
  ✓ data/federal_lands/index.json exists
  ✓ data/federal_lands/optimized_*.geojson (11 files)
  ```

---

## Phase 2: Xcode Project Setup

- [ ] **Create Xcode project**
  - [ ] Open Xcode
  - [ ] File → New → Project
  - [ ] iOS → App
  - [ ] Name: "Can I Camp Here"
  - [ ] Interface: SwiftUI
  - [ ] Language: Swift
  - [ ] Save location chosen

- [ ] **Organize files for iOS**
  - [ ] Create `WebApp` folder in project directory
  - [ ] Copy files to WebApp:
    - [ ] index.html
    - [ ] app.js
    - [ ] styles.css
    - [ ] lib/ directory
    - [ ] data/ directory

- [ ] **Add to Xcode**
  - [ ] Drag `WebApp` folder into Xcode
  - [ ] ✅ "Create folder references" (blue folder)
  - [ ] ✅ "Copy items if needed"
  - [ ] ✅ "Add to targets: Can I Camp Here"
  - [ ] Verify folder is blue in project navigator

- [ ] **Update Info.plist**
  - [ ] Add location permission strings
  - [ ] Add App Transport Security exception
  - [ ] Verify in Info tab of target settings

---

## Phase 3: Implement WKWebView

- [ ] **Create WebView.swift**
  - [ ] New File → Swift File → "WebView.swift"
  - [ ] Copy code from iOS_BUILD_GUIDE.md
  - [ ] Build (⌘B) - should succeed

- [ ] **Update ContentView.swift**
  - [ ] Replace content with code from guide
  - [ ] Add LocationManager class
  - [ ] Build (⌘B) - should succeed

- [ ] **Add any missing imports**
  - [ ] WebKit framework
  - [ ] CoreLocation framework

---

## Phase 4: Build and Test

- [ ] **First build**
  - [ ] Select iPhone 14 Pro simulator
  - [ ] Product → Build (⌘B)
  - [ ] Fix any build errors
  - [ ] Build succeeds

- [ ] **Run on simulator**
  - [ ] Product → Run (⌘R)
  - [ ] App launches
  - [ ] Map displays
  - [ ] No crash on launch

- [ ] **Test in Safari Web Inspector**
  - [ ] Safari → Develop → Simulator → index.html
  - [ ] Console shows: `✓ Offline mode enabled`
  - [ ] No JavaScript errors
  - [ ] Check Network tab (should load local files)

- [ ] **Test functionality**
  - [ ] Drop pin on map → works
  - [ ] Pin in Utah → shows BLM camping allowed
  - [ ] Pin in Nevada → shows BLM camping allowed
  - [ ] Pin in Yosemite → shows NPS no camping
  - [ ] Pin in Los Angeles → shows not federal land
  - [ ] "Clear Pin" button → works

- [ ] **Test location**
  - [ ] Tap "Use My Location"
  - [ ] Simulator: Features → Location → Custom Location
  - [ ] Enter: 38.5, -109.5 (Moab, UT)
  - [ ] Pin appears and shows BLM result

- [ ] **Check offline mode**
  - [ ] Safari Inspector → Console
  - [ ] Look for: `Using offline cache...`
  - [ ] Verify each query shows state being loaded
  - [ ] Results show "📱 Offline Mode" badge

---

## Phase 5: Test on Physical Device

- [ ] **Connect iPhone**
  - [ ] USB connection established
  - [ ] Device appears in Xcode

- [ ] **Trust certificate**
  - [ ] Settings → General → VPN & Device Management
  - [ ] Trust your developer profile

- [ ] **Build and run**
  - [ ] Select your device in Xcode
  - [ ] Product → Run (⌘R)
  - [ ] App installs successfully
  - [ ] App launches

- [ ] **Test on device**
  - [ ] Map loads and is responsive
  - [ ] Touch gestures work (pan, zoom)
  - [ ] Drop pin works
  - [ ] Location permission requested
  - [ ] "Use My Location" works with GPS
  - [ ] Results display correctly
  - [ ] Offline mode confirmed in logs

- [ ] **Test in airplane mode**
  - [ ] Enable airplane mode
  - [ ] Close and reopen app
  - [ ] Drop pin in western US
  - [ ] Should still work (offline data)
  - [ ] Map tiles won't load (unless you downloaded them)

---

## Phase 6: Polish and Optimize

- [ ] **Add app icon**
  - [ ] Create 1024×1024 PNG icon
  - [ ] Use appicon.co to generate all sizes
  - [ ] Add to Assets.xcassets → AppIcon

- [ ] **Add launch screen**
  - [ ] Assets.xcassets → New Launch Screen
  - [ ] Design simple splash screen
  - [ ] Test on device

- [ ] **Performance testing**
  - [ ] Test with 20+ different locations
  - [ ] Verify queries are fast (<1 second)
  - [ ] Check memory usage (Xcode → Debug Navigator)
  - [ ] No memory leaks

- [ ] **Error handling**
  - [ ] Test with invalid coordinates (90, 180)
  - [ ] Test in states without data (NY, FL)
  - [ ] Verify graceful degradation

- [ ] **UI improvements**
  - [ ] Buttons are touch-friendly (44pt min)
  - [ ] Text is readable
  - [ ] Colors match branding
  - [ ] Loading states are clear

---

## Phase 7: Prepare for Distribution

- [ ] **Testing**
  - [ ] Test all 11 western states
  - [ ] Test edge cases (state borders)
  - [ ] Test various land types (BLM, USFS, NPS, etc.)
  - [ ] Have friends beta test

- [ ] **Beta distribution (Optional)**
  - [ ] Archive app: Product → Archive
  - [ ] Upload to TestFlight
  - [ ] Invite beta testers
  - [ ] Collect feedback

- [ ] **App Store preparation**
  - [ ] Screenshots (required sizes)
  - [ ] App description written
  - [ ] Keywords researched
  - [ ] Privacy policy (if needed)
  - [ ] Support URL

---

## Phase 8: App Store Submission (Optional)

- [ ] **Apple Developer Account**
  - [ ] Sign up ($99/year)
  - [ ] Accept agreements

- [ ] **App Store Connect**
  - [ ] Create new app
  - [ ] Upload metadata
  - [ ] Add screenshots
  - [ ] Set pricing (Free recommended)

- [ ] **Submit for review**
  - [ ] Archive and upload
  - [ ] Submit to App Review
  - [ ] Wait for approval (~1-2 days)

- [ ] **Launch!**
  - [ ] App approved
  - [ ] Set release date
  - [ ] Publish to App Store
  - [ ] Share with the world! 🎉

---

## Troubleshooting Reference

### If app won't build:
1. Clean build folder: Product → Clean Build Folder
2. Delete derived data: Xcode → Preferences → Locations → Derived Data
3. Restart Xcode
4. Check that WebApp folder is blue (folder reference)

### If web view is blank:
1. Check Safari Web Inspector for errors
2. Verify index.html path in WebView.swift
3. Check that all files copied to bundle
4. Try hardcoded path to test

### If offline mode not working:
1. Check data/federal_lands/ exists in bundle
2. Verify index.json loads (check Safari Inspector)
3. Check file paths are relative (no leading /)
4. Test in browser first to isolate issue

### If location not working:
1. Check Info.plist has permission strings
2. Verify location permission granted in Settings
3. Test on physical device (simulator GPS is limited)
4. Check that LocationManager is initialized

---

## Success Criteria

Your app is ready when:

✅ Builds without errors  
✅ Launches on simulator and device  
✅ Map displays correctly  
✅ Offline mode confirmed (console logs)  
✅ Can drop pins and see results  
✅ Shows correct camping rules for different land types  
✅ Location permission works  
✅ "Use My Location" button works  
✅ Tested in 5+ western states  
✅ No crashes or major bugs  
✅ Works in airplane mode (with cached data)  

---

## Time Estimates

- Phase 1 (Data Setup): 30-60 minutes
- Phase 2 (Xcode Setup): 15-30 minutes
- Phase 3 (Code Implementation): 30-45 minutes
- Phase 4 (Testing): 1-2 hours
- Phase 5 (Device Testing): 30 minutes
- Phase 6 (Polish): 2-4 hours
- Phase 7 (Beta Testing): 1-2 weeks
- Phase 8 (App Store): 1-2 weeks

**Total**: ~1-2 weeks from start to App Store

---

## Resources

- **Guide**: iOS_BUILD_GUIDE.md - Detailed instructions
- **Setup**: OFFLINE_SETUP.md - Quick start guide
- **Tests**: TEST_LOCATIONS.md - Known test coordinates
- **Summary**: OFFLINE_CONVERSION_SUMMARY.md - Technical overview

---

## Notes

Use this space for your own notes, issues encountered, or reminders:

```
Date: _________

Notes:




Issues:




To-Do:



```

---

**Good luck building your app!** 🏕️📱

Remember: Take it one phase at a time. Test thoroughly after each phase before moving to the next.
