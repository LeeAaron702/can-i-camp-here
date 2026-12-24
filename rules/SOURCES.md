# Nevada rules: sources (checked 2026-12-24)

## Status

73 rules. **43 are `verified: true`, `evidence: "primary_opened"`**: their key facts were read on the cited primary page,
opened from this machine on 2026-12-24 (curl with a browser user agent; fs.usda.gov refuses plain agents, and the
Fish and Wildlife Service pages moved from `/refuge/<name>/visit-us/rules-policies` to `/locations/<name>-national-wildlife-refuge/rules-and-policies`).
30 are still `verified: false`; each is listed at the end with the host or document that would settle it.

`evidence` values: `primary_opened` (verified), `primary_partial` (some facts read on an opened primary page; the text says which were not),
`primary_excerpt`, `secondary_excerpt`, `memory` (unchanged from the first pass, not opened).

The engine matches `applies.unit` and `aliases` by exact normalised name against the pack's ownership name and overlay `name`/`unit`.
No unit was renamed and no alias was dropped.

## Pages opened and what each supports

| Source | Rules | What the page says |
|---|---|---|
| ecfr.gov 43 CFR 8365.1-2, 8365.1-6, 8364.1, 8365.2-3, 8341.1 | nv-blm-dispersed, kind closure, no-camp, developed-rec | Camp no longer than the authorized officer permits; 10 days unattended property; State Director supplementary rules; closure orders; developed-site rules |
| https://www.blm.gov/southern-nevada-district-recreation | nv-blm-dispersed and BLM units | "not ... more than fourteen (14) days within a Twenty-eight (28) consecutive day interval ... relocate to a site outside of at least a 25-mile radius" (43 CFR 8365.1-6) |
| https://www.blm.gov/nevada/recreation | nv-blm-dispersed, nv-kind-wsa | Free dispersed camping, 14-day limit, 10 days unattended; drive on existing or designated routes; wilderness study areas "may allow limited mechanized and motorized travel on existing primitive routes" |
| https://www.blm.gov/programs/recreation/camping | nv-blm-dispersed | Dispersed camping allowed unless posted closed |
| ecfr.gov 43 CFR 6302.20, 36 CFR 261.18 | nv-kind-wilderness | No motor vehicles or mechanical transport; tents for overnight camping allowed |
| ecfr.gov 43 CFR 423.33 | nv-bor | 14 days in 30 and move at least 10 miles: in force (as amended Nov. 21, 2023) |
| ecfr.gov 36 CFR 2.10 | nv-nps-designated, nv-kind-np-unit | Camping outside designated sites or areas prohibited |
| ecfr.gov 50 CFR 25.21, 26.21, 26.31, 27.31 | nv-fws-closed-unless-open, nv-kind-refuge | Refuges closed until opened; trespass; vehicles on designated routes |
| ecfr.gov 10 CFR part 860 | nv-doe-closed | Trespass on posted Department of Energy property |
| ecfr.gov 36 CFR 261.58, 261.13, 261.16, 261.52 | USFS rules | Camping limits and closures by order; motor vehicle use map; developed sites |
| fs.usda.gov/r04/humboldt-toiyabe/alerts/camping-occupancy-and-use-restrictions-forest-wide | nv-unit-htnf, nv-usfs-dispersed | Order 04-17-24-04: no camping over 14 days in any 30 consecutive days; April 9, 2024 to April 8, 2029 |
| .../alerts/occupancy-and-use-restrictions-lee-canyon-meadows-spring-mountains | nv-unit-lee-canyon-meadows | Order 04-17-25-10 (July 28, 2025 to July 28, 2030): camping, tents, fires, night use prohibited |
| .../alerts/occupancy-and-use-restrictions-carson-ranger-district | nv-unit-carson-staging-closure (new) | Order 04-17-01-26-02: no camping within half a mile of 12 listed staging areas |
| .../alerts/occupancy-and-use-restrictions-whites-thomas-jones-and-galena-creek | nv-unit-galena-creek-closure (new) | Order 04-17-09-12: no camping in those drainages outside the Mount Rose Wilderness |
| .../alerts/year-round-fire-restrictions-spring-mountains-national-recreation-area | Spring Mountains, notice | Year-round campfire ban, areas and exemptions |
| .../recreation/spring-mountains-national-recreation-area, .../maps-guides | Spring Mountains, nv-unit-htnf | Campground list; the motor vehicle use map is the legal document |
| fs.usda.gov/r05/laketahoebasin/alerts/camping-overnight-stay-restriction | nv-unit-ltbmu | Order 19-24-05 (June 28, 2024 to Dec. 1, 2027) and Exhibit A list |
| fs.usda.gov/r05/inyo/recreation/camping-cabins | nv-unit-inyo (new) | 14 consecutive days at one location, 28 days per calendar year, then move 10 miles |
| blm.gov/nevada/red-rock-canyon-nca/recreation, /programs/national-conservation-lands/nevada/red-rock-canyon | nv-unit-red-rock | Developed campground only, none on or from the Scenic Loop Drive; bivy and late exit permits; campground Sept. 1 to May 31; dispersed camping off Lovell Canyon Road |
| blm.gov/visit/logandale-trails, /visit/big-dune-0 | Logandale, Big Dune | Stay limit 14 days |
| blm.gov/visit/sand-mountain-recreation-area | Sand Mountain | $40 for 1 to 7 days, $90 annual; primitive camping at base of dunes |
| blm.gov/visit/gold-butte-national-monument, /programs/national-conservation-lands/nevada/gold-butte | Gold Butte | 14 days within 28; Whitney Pocket and Cabin Canyon camping; open roads only |
| blm.gov/programs/national-conservation-lands/nevada/basin-and-range-national-monument | Basin and Range | Free camping, maximum 14-day stay |
| blm.gov/avi-kwa-ame-national-monument | Avi Kwa Ame | Camping access continues; no unit stay limit, so the district rule applies |
| blm.gov/programs/national-conservation-lands/nevada/black-rock-desert-high-rock-canyon-emigrant-trails-nca | Black Rock, Soldier Meadows, High Rock Canyon | Designated campsites in Soldier Meadows ACEC and High Rock Canyon; dispersed camping everywhere else; no fires on the playa floor |
| nps.gov/lake/learn/management/superintendent-s-compendium.htm, /planyourvisit/backcountry.htm, Government Wash news release | Lake Mead, Government Wash | Vehicle camping only in campgrounds and designated backcountry sites; 15 days then move one mile, 30 days per 12 months; backpackers half a mile from roads; Government Wash now a listed campground |
| nps.gov/grba/planyourvisit/backcountry-camping.htm, camping-regulations.htm, primitive-campgrounds.htm | Great Basin | Backcountry limits, mandatory registration area, Snake Creek sites, 14-day stay |
| nps.gov/deva/planyourvisit/backcamp.htm | Death Valley | Roadside camping one mile from pavement, permit roads, closed areas, 100 yards from water |
| nps.gov/tusk/learn/management/laws-policies.htm | Tule Springs | Camping not permitted |
| fws.gov/locations/desert-national-wildlife-refuge/rules-and-policies, /backpacking | Desert NWR | Turnouts on designated roads, Desert Pass, 100 yards from water, 14 consecutive days in 28 |
| fws.gov/locations/sheldon-national-wildlife-refuge/rules-and-policies, /camping, /backpacking | Sheldon | Designated campgrounds up to 14 days; not on roads or pull-offs; backcountry permit, half a mile from roads |
| fws.gov/locations/ash-meadows-national-wildlife-refuge/rules-and-policies | Ash Meadows | Overnight camping prohibited |
| fws.gov/locations/pahranagat-national-wildlife-refuge/camping | Pahranagat | 15 designated sites; 14 days within a 31-day period |
| fws.gov/locations/stillwater-national-wildlife-refuge/camping and /rules-and-policies | Stillwater | Designated areas only; no campfires |
| fws.gov/locations/moapa-valley-national-wildlife-refuge/rules-and-policies | Moapa Valley | Camping prohibited |
| fws.gov/locations/anaho-island-national-wildlife-refuge/rules-and-policies | nv-unit-anaho-island (new) | Closed to all public access |
| parks.nv.gov/parks/valley-of-fire, /cave-lake, /spring-valley | Three state parks | Designated campgrounds only; 14 in 30 (Valley of Fire), 7 in 30 (Cave Lake, Spring Valley) |

## What changed, and why

- **nv-unit-ltbmu: `no` to `check`.** Order 19-24-05 allows camping in listed campgrounds (Nevada Beach, Zephyr Cove), the Mount Rose Wilderness and the Tahoe Rim Trail corridor. The engine lets a land `no` beat a campground overlay's `check`, so a `no` here blocked the campgrounds. The rule carries `outside_listed_sites: "no"` as a hint; the engine does not read it yet. Stay is now 14 days per calendar year.
- **nv-unit-government-wash: `no` to `check`.** The 2024 closure is confirmed, but the compendium (updated Dec. 17, 2026) and backcountry page now list a Government Wash campground (7 free sites, opened Nov. 20, 2026).
- **nv-unit-lake-mead stay:** 15 days, then move one mile (was no move distance), 30 days per 12 months in the backcountry, from the compendium. The park's backcountry page says half a mile and 90 days; the compendium is the legal text.
- **nv-unit-death-valley stay removed** (was 30 days per year): the opened page gives no stay limit; the figure is in the compendium, not opened.
- **nv-unit-sheldon stay:** 14 days with no window (page does not say "in 30"). **nv-unit-pahranagat:** 14 in 31. **nv-unit-mt-charleston-wilderness:** 14 in 30 from the forest order.
- **nv-unit-red-rock:** removed the claim of a general backcountry camping permit and the "base of the escarpment" wording; the page offers only the campground and climbers' bivy and late exit permits.
- **nv-unit-sand-mountain:** removed the 48-hour unattended property claim (not on the page).
- **nv-bor:** the 10-mile move rule is in force.
- **New rules:** nv-unit-inyo, nv-unit-anaho-island, nv-unit-carson-staging-closure, nv-unit-galena-creek-closure (the last two match no map feature yet: the pack has no polygon for them), nv-unit-lv-valley-srma (`check`; the pack's "Las Vegas Valley SRMA" overlay matched no rule or alias; it is the recreation area, not the closure boundary, so it is not a `no`).
- Nothing was removed.

## Still not verified

| Rule | What is missing | Host or document that would settle it |
|---|---|---|
| nv-unit-spring-mountains | Where dispersed camping is barred in the Kyle, Lee and Deer Creek corridors and allowed elsewhere. No such order is on the forest's alerts list; Lovell Canyon is confirmed by the BLM | Spring Mountains NRA motor vehicle use map and General Management Plan (fs.usda.gov PDF), or the NRA office, 702-872-5486 |
| nv-unit-mt-charleston-wilderness | Group size of 12 | The wilderness fact sheet PDF or wilderness.net |
| nv-unit-sloan | Any camping rule: the BLM unit page says nothing about camping | Sloan Canyon NCA Resource Management Plan (2006), eplanning.blm.gov |
| nv-unit-lv-valley-closure, nv-unit-lv-valley-srma | The 1998 closure text and its boundary; the district page shows only shooting and off-highway vehicle closure maps | govinfo.gov FR Doc. 98-4929 (63 FR, Feb. 26, 1998); BLM Las Vegas Field Office |
| nv-unit-high-rock-canyon | Seasonal closure dates | Black Rock NCA resource management plan (eplanning.blm.gov) or Black Rock Field Office |
| nv-unit-ruby-lake | No camping text on the refuge's pages that opened | Ruby Lake refuge brochure (fws.gov PDF) or 50 CFR 32.47 |
| nv-state-park-designated, nv-kind-state-park, nv-state-wildlife | NAC 407 and NAC 504 text | leg.state.nv.us (blocked); ndow.org (blocked) |
| nv-state-land, nv-private, nv-local | NRS 322, NRS 207.200, county and city codes | leg.state.nv.us; municode / county code sites |
| nv-dod-closed and the military units, nv-unit-nnss | 18 U.S.C. 1382; range boundaries and designation notices | uscode.house.gov or govinfo.gov; nnss.gov |
| nv-tribal, nv-unit-pyramid-lake | Tribal camping permit rules (the FWS Anaho Island page confirms a tribal permit is required to visit the reservation) | plpt.nsn.us / pyramidlake.us |
| nv-other-fed, nv-kind-acec, nv-kind-nca, nv-kind-nm, nv-kind-nra, nv-kind-special-rule | Generic pointers with no single source | Each unit's resource management plan |
| nv-unit-burning-man-closure | Closure dates for the coming event | federalregister.gov temporary closure notice |
| notice nv-fire-restrictions | Current restriction stage | nevadafireinfo.org |

Also not settled: the Humboldt-Toiyabe publishes no single distance for driving off a road to camp; it is set road by road on each district's motor vehicle use map (PDFs on fs.usda.gov). The 2025 BLM Amargosa Valley closure order (PDF linked from the Southern Nevada District page) was not read and may touch land near Big Dune.
