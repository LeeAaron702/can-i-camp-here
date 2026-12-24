# Nevada rules: sources (checked 2026-12-24)

## Convention (applied to every rule)

- `yes`: dispersed camping is allowed at that spot under the general rule.
- `check`: only at designated sites, by permit or fee, subject to a seasonal or closure order, or reachable only on foot (designated wilderness and wilderness study areas).
- `no`: camping is not allowed at that spot at all.
- `outside_listed_sites: "no"`: the unit or class allows camping only in designated campgrounds or sites. The rule's `answer` (`check`) is for a listed site; anywhere else in the unit the answer is `no`. It is not set on units that allow backcountry or roadside camping away from developed areas.

## Status

83 rules. **51 are `verified: true`, `evidence: "primary_opened"`**: their key facts were read on the cited agency page,
opened from this machine on 2026-12-24 (curl with a browser user agent). 32 are `verified: false`; see the end.
Hosts that open: www.blm.gov, www.fs.usda.gov, www.nps.gov, www.fws.gov, parks.nv.gov, www.ecfr.gov. Refused by this session's network:
www.leg.state.nv.us (NRS, NAC), www.clarkcountynv.gov, pyramidlake.us, and so also the city and county code sites.

`evidence` values: `primary_opened` (verified), `primary_partial` (some facts read on an opened primary page; the text says which were not),
`primary_excerpt`, `secondary_excerpt`, `memory`.

The engine matches `applies.unit` and `aliases` by exact normalised name against the pack's ownership name and overlay `name`/`unit`.

## Second pass (designated-sites flag, local, state, tribal, built-up, recreation areas, ACECs)

**`outside_listed_sites: "no"` is on:** nv-state-park-designated, nv-kind-state-park, nv-unit-ltbmu, nv-unit-red-rock, nv-unit-high-rock-canyon, nv-unit-soldier-meadows, nv-unit-government-wash, nv-unit-pahranagat, nv-unit-stillwater, nv-unit-valley-of-fire, nv-unit-cave-lake, nv-unit-spring-valley, nv-unit-spring-mountains-corridors.
Deliberately not set, because the opened page allows camping away from developed sites: Great Basin National Park (backcountry on foot, with limits),
Sloan Canyon (primitive camping in the plan's camping zone and the wilderness), Lake Mead, Death Valley, Desert and Sheldon refuges, Sand Mountain,
Gold Butte, Basin and Range, Black Rock, Spring Mountains NRA as a whole (dispersed sites on the back roads; the developed canyons have their own rule,
`nv-unit-spring-mountains-corridors`, which matches no map feature yet). Red Rock has the flag although the BLM page also points to dispersed sites off
Lovell Canyon Road: the rule text names that exception. Tule Springs, Ash Meadows, Moapa Valley, Ruby Lake and Nellis Dunes are plain `no`.

| Source opened | Rules | What it says |
|---|---|---|
| ecfr.gov 43 CFR 8365.1-7 | nv-built-up, nv-local | "State and local laws and ordinances shall apply and be enforced by the appropriate State and local authorities" on public lands |
| blm.gov/programs/recreation/camping | nv-kind-special-rule, nv-built-up | "Most BLM lands allow dispersed camping unless an area is posted 'Closed to Camping' or has specific restrictions"; rules vary by local area |
| blm.gov/visit/nellis-dunes | nv-unit-nellis-dunes (new, `no`) | "This area is closed to camping and target shooting" |
| blm.gov/visit/walker-lake-recreation-area | nv-unit-walker-lake (new, `check`) | Fees at Sportsman's Beach ($6 developed, $4 primitive per night); dispersed camping at Tamarack and Twenty Mile beaches |
| blm.gov/visit/moon-rocks-ohv-area; announcement of Aug. 11, 2026 fire closure | nv-unit-moon-rocks (new, `yes`) | "Dispersed camping is allowed unless marked as prohibited"; no fee; stay limit 14 days |
| blm.gov press release, Hungry Valley OHV area improvements | nv-unit-hungry-valley (new, `check`, partial) | Fence to limit user-created expansion of camping areas; 19,050 acres |
| blm.gov/visit/wilson-canyon | nv-unit-wilson-canyon (new, `yes`) | No designated campsites; overnight RVs and trailers in staging areas; no fee; 14 days |
| blm.gov/visit/water-canyon-recreation-area | nv-unit-water-canyon (new, `check`) | Sites for overnight camping, no charge; "Camping is limited to three days in the recreation area" |
| blm.gov Sloan Canyon Approved RMP (2006) PDF | nv-unit-sloan (now verified) | REC 16 to 19, WLD 20 to 22: primitive camping only in the Camping Map areas and the wilderness; petroglyph area day use only; not within a quarter mile of water; overnight parking permit |
| blm.gov press release approving the Piute-Eldorado ACEC plan; preliminary draft plan PDF sec. 2.4.4 | nv-unit-piute-eldorado-acec (new, `yes`) | Camping is a popular use; "Dispersed camping opportunities ... are found throughout the ACEC"; no change to open or closed routes designated in 1998 |
| blm.gov/visit/gold-butte-national-monument; Gold Butte route EA NV-052-2006-433 PDF | nv-unit-gold-butte-acec (new, `yes`, partial; Parts A, B, C) | Camping at Whitney Pocket and Cabin Canyon; 14 days within 28; "motorized use is limited to designated roads and trails in the ... desert tortoise" ACECs |
| blm.gov press release, Black Rock playa temporary restrictions (2021) | nv-unit-burning-man-closure | Camping limited to the flat, un-vegetated playa surface during the restriction; yearly dates not read |

Changes in this pass:

- **nv-local: `check` to `no`.** Clark County (Feb. 1, 2025), City of Las Vegas and Washoe County ordinances ban camping on public property. Read only in press and
  State Bar of Nevada reports (search excerpts); the county and city code hosts are refused here. A county-run campground would need its own unit rule.
- **nv-state-land: `check` to `no`.** No public right to camp on state land without authorization (NRS 322). From memory: the legislature's site is refused here.
- **Tribal: nv-tribal stays `no`; nv-unit-pyramid-lake `check` to `no`.** The map cannot tell a permitted beach from the rest of the reservation; the text names the
  permit office (ranger station, Sutcliffe). No other tribe has a unit rule.
- **nv-built-up (new, `kind: BUILT_UP`, `check`).** Federal part verified (43 CFR 8365.1-7, 8364.1, BLM camping page); local ordinances as for nv-local.
- **nv-kind-special-rule** rewritten and verified; aliases added to Sand Mountain, Logandale, Big Dune, Las Vegas Valley SRMA and the Burning Man closure.
- **nv-kind-wilderness, nv-kind-wsa, nv-unit-mt-charleston-wilderness: `yes` to `check`** (walk in only; no vehicles to the campsite).
- **ACECs with no camping statement on an opened agency page, left to the generic `check`:** Mormon Mesa, Coyote Springs, Rainbow Gardens, Amargosa Mesquite,
  Ash Meadows ACEC, Big Dune ACEC, Rhyolite/Bullfrog, Gold Butte Townsite, Whitney Pocket ACEC, Devil's Throat and the rest. The Las Vegas RMP (1998) and its
  2019 record of decision are on eplanning.blm.gov, which is not among the hosts that open.
- **Not found on a BLM page:** Pine Nut Mountains (no visit page), Knott Creek Reservoir (the field office lists it as "page pending"). No rule written.
  The pack's `Wilson` overlay was not aliased to Wilson Canyon: its identity was not confirmed.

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
| nv-dod-closed | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-tribal | Each tribe's own code | Tribal offices |
| nv-state-park-designated | NAC 407 text | leg.state.nv.us (three park pages on parks.nv.gov do confirm campgrounds only) |
| nv-state-wildlife | NAC 504 and each area's rules | ndow.org, leg.state.nv.us |
| nv-state-land | NRS 322 text | leg.state.nv.us |
| nv-local | Text of the Clark County, Las Vegas and Washoe County ordinances | Clark County Code title 12, Las Vegas Municipal Code ch. 10.86, Washoe County Code ch. 50 (municode / county sites) |
| nv-private | Written from memory or a secondary source; not opened (secondary_excerpt) | The managing agency's own page or order |
| nv-other-fed | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-kind-acec | Per-ACEC prescriptions | Each resource management plan (eplanning.blm.gov) |
| nv-kind-nca | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-kind-nm | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-kind-nra | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-kind-state-park | Same | Same |
| nv-built-up | Same local ordinances; the 1998 Las Vegas Valley closure text | As above; govinfo.gov FR Doc. 98-4929 |
| nv-unit-spring-mountains | Same | Same |
| nv-unit-mt-charleston-wilderness | Group size of 12 | Wilderness fact sheet or wilderness.net |
| nv-unit-lv-valley-closure | The 1998 closure text and boundary | govinfo.gov FR Doc. 98-4929; BLM Las Vegas Field Office |
| nv-unit-lv-valley-srma | Same | Same |
| nv-unit-high-rock-canyon | Seasonal closure dates | Black Rock NCA plan or Black Rock Field Office |
| nv-unit-ruby-lake | No camping text on the refuge pages that opened | Ruby Lake refuge brochure or 50 CFR 32.47 |
| nv-unit-pyramid-lake | Current open beaches and permit rules | pyramidlake.us or plpt.nsn.us |
| nv-unit-nttr | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-nellis | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-creech | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-tonopah-test-range | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-fallon-range | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-hawthorne | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-nnss | Written from memory or a secondary source; not opened (memory) | The managing agency's own page or order |
| nv-unit-burning-man-closure | This year's closure dates and area | Federal Register notice; BLM Black Rock Field Office |
| nv-unit-spring-mountains-corridors | Where roadside camping is barred in Kyle, Lee and Deer Creek canyons; no polygon in the pack | Spring Mountains NRA plan and motor vehicle use map; 702-872-5486 |
| nv-unit-hungry-valley | Which camp areas are defined | BLM Sierra Front Field Office decision record (eplanning.blm.gov) |
| nv-unit-gold-butte-acec | The 1998 plan's ACEC prescriptions | Las Vegas RMP (eplanning.blm.gov) |
