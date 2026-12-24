# Nevada rules: sources (checked 2026-12-24)

## Read this first: nothing could be opened

This session's network blocked every source host (ecfr.gov, blm.gov, fs.usda.gov, nps.gov, fws.gov,
govinfo.gov, federalregister.gov, leg.state.nv.us, parks.nv.gov, law.cornell.edu and others all refused).
No page was opened and read in full, so **every rule in `nv.json` is `"verified": false`**.

What I could do was run web searches, which return short excerpts of pages. Each rule carries an `evidence` field:

- `primary_excerpt` (22 rules): the search returned text of the cited primary page that supports the key facts.
- `secondary_excerpt` (14 rules): supported only by a mirror, press or third-party page, or only partly by the primary page.
- `memory` (32 rules): written from my own knowledge; no excerpt seen this session.

To finish verification, allow those hosts and open each `source_url`.

`nv.json` also has a top-level `notices` list (not in the contract) holding the statewide fire restriction pointer,
and some unit rules have an `aliases` list of other names for the same unit.

## Pages whose text the search returned (primary)

| Source | What it supports |
|---|---|
| https://www.blm.gov/southern-nevada-district-recreation | BLM Nevada stay limit: 14 days in a 28-day interval, then move outside a 25-mile radius (43 CFR 8365.1-6); map of the Las Vegas Valley camping closure |
| https://www.blm.gov/nevada/recreation | Free dispersed camping, 14-day limit, no property unattended over 10 days |
| https://www.blm.gov/programs/recreation/camping | National BLM rule: 14 days in 28, limits vary by office, not where posted closed |
| https://www.govinfo.gov/content/pkg/FR-1998-02-26/pdf/98-4929.pdf | 1998 Las Vegas Field Office occupancy and camping closure (Las Vegas Valley) |
| https://www.fs.usda.gov/r04/humboldt-toiyabe/alerts/camping-occupancy-and-use-restrictions-forest-wide | Humboldt-Toiyabe forest-wide order (2024): no camping over 14 days in any 30-day period |
| https://www.fs.usda.gov/r04/humboldt-toiyabe/alerts/occupancy-and-use-restrictions-lee-canyon-meadows-spring-mountains | Lee Canyon Meadows order: camping, fires, off-road vehicles prohibited (order text seen is dated 2013) |
| https://www.fs.usda.gov/r05/laketahoebasin/alerts/camping-overnight-stay-restriction | Lake Tahoe Basin Forest Order 19-24-05: camping only in listed sites, dispersed camping not permitted |
| https://www.blm.gov/nevada/red-rock-canyon-nca/recreation | Red Rock: developed campground only; no camping on Scenic Drive, base of escarpment or canyons; campground closed June 1 to Aug 31 |
| https://www.blm.gov/visit/logandale-trails | Logandale Trails: 14-day stay limit, free |
| https://www.blm.gov/visit/big-dune-0 | Big Dune: 14-day stay limit |
| https://www.blm.gov/visit/sand-mountain-recreation-area | Sand Mountain: $40 for 1 to 7 days, $90 annual, designated camping areas only, 48-hour unattended property rule |
| https://www.blm.gov/programs/national-conservation-lands/nevada/basin-and-range-national-monument | Basin and Range NM: free camping, maximum 14-day stay |
| https://www.blm.gov/visit/black-rock-desert-high-rock-canyon-emigrant-trails-national-conservation-area | Black Rock NCA: camping unrestricted except designated sites in Soldier Meadows ACEC and High Rock Canyon; no fires on the playa floor |
| https://www.blm.gov/sites/blm.gov/files/uploads/Programs_NationalConservationLands_WildernessAreas_NV_Mt.%20Charleston%20Wilderness%20Fact%20Sheet%20Web%20Opt.pdf | Mt. Charleston Wilderness: 14-day stay, groups of 12, no campfires |
| https://www.nps.gov/deva/planyourvisit/backcamp.htm | Death Valley: roadside camping on dirt roads one mile from pavement, permit roads, 100 yards from water, 30 days per year |
| https://www.nps.gov/grba/planyourvisit/camping-regulations.htm and /backcountry-camping.htm, /primitive-campgrounds.htm | Great Basin: Snake Creek primitive sites, mandatory free backcountry registration, no camping at trailheads or along other roads |
| https://www.nps.gov/tusk/learn/management/laws-policies.htm | Tule Springs: camping not permitted, open sunrise to sunset |
| https://www.nps.gov/lake/learn/news/lake-mead-national-recreation-area-announces-government-wash-vehicle-access-overnight-camping-restrictions.htm | Lake Mead: Government Wash overnight camping closure (2024) |
| https://www.nps.gov/lake/planyourvisit/campgrounds.htm | Lake Mead: vehicle camping in campgrounds or primitive areas on the backcountry maps; vehicles on designated roads |
| https://www.fws.gov/refuge/desert/visit-us/rules-policies | Desert NWR: car camping in existing turnouts on designated roads, 14 consecutive days in 28, 100 yards from water |
| https://www.fws.gov/refuge/sheldon/visit-us/rules-policies and /locations/sheldon-national-wildlife-refuge/camping | Sheldon NWR: designated campgrounds or backcountry permit, 14 days in 30, no camping on roads or pull-offs |
| https://www.fws.gov/refuge/ash-meadows/visit-us/rules-policies | Ash Meadows NWR: overnight camping prohibited |
| https://parks.nv.gov/parks/valley-of-fire | Valley of Fire: two campgrounds, 14 days in 30 enforced, Dec 1 to 14 closure |

## Text seen only through a mirror or third party (secondary)

| Source | What it supports |
|---|---|
| https://www.law.cornell.edu/regulations/nevada/NAC-407-080 (official: https://www.leg.state.nv.us/nac/NAC-407.html) | State parks: designated camping areas only, 14 days in 30; Cave Lake and Spring Valley 7 days in 30 (NAC 407.225, 407.340) |
| https://www.law.cornell.edu/regulations/nevada/NAC-504-145 (official: https://www.leg.state.nv.us/nac/NAC-504.html) | Wildlife management areas: camping prohibited except listed sites, 8-day limit on camping facilities |
| https://www.law.cornell.edu/cfr/text/43/423.33 and FindLaw copy | Reclamation: 14 days in 30; the two copies differ on whether the 10-mile move rule is in force |
| https://www.law.cornell.edu/cfr/text/36/261.13 | Forest Service: motor vehicles only as the motor vehicle use map designates |
| https://law.justia.com/codes/nevada/chapter-207/statute-207-200 and FindLaw copy | NRS 207.200 trespass, fluorescent orange paint warning, misdemeanor |
| https://birdandhike.com/Areas/Sloan_Area/_Sloan_Area.htm (2017) | Sloan Canyon: overnight camping only in North McCullough Wilderness and south-east part |
| AAA and DesertUSA copies of National Park Service text | Lake Mead: 15 days per backcountry area, 30 days in campgrounds, 90 days per 12 months |
| Las Vegas Review-Journal, KTNV, Nevada Independent, KUNR | Clark County (Feb. 1, 2025), Las Vegas and Washoe County public camping bans |
| BLM and DCNR press releases; forestry.nv.gov | Fire restrictions are regional and posted at nevadafireinfo.org/restrictions-and-closures; Spring Mountains year-round restrictions |
| https://www.blm.gov/avi-kwa-ame-national-monument, https://www.blm.gov/programs/national-conservation-lands/nevada/gold-butte | Only that camping continues in these monuments; no unit stay limit text seen |

## Rules I could not verify (written from memory, or with a doubt)

- **Spring Mountains NRA**: no official page seen that lists where dispersed camping is banned (Kyle, Lee, Deer Creek corridors) or allowed (Lovell Canyon, Mack's Canyon, Champion Road). Most important gap.
- **Sloan Canyon NCA**: only a 2017 third-party page; the resource management plan text was not seen.
- **Red Rock Canyon NCA** backcountry permit terms (elevation limit, where to get it): not confirmed.
- **Las Vegas Valley camping closure**: 1998 notice seen in excerpt only; current boundary map not seen.
- **Humboldt-Toiyabe**: distance you may drive off a road to camp not found; depends on each district's motor vehicle use map.
- **Lake Mead NRA**: the Superintendent's Compendium text itself was not seen; one result said backpack camps must be half a mile from a road.
- **Gold Butte NM, Avi Kwa Ame NM**: stay limit taken from the statewide BLM rule, not from a unit page.
- **High Rock Canyon** seasonal closure dates and **Burning Man** closure dates: not confirmed for 2026 or 2027.
- **Reclamation** 10-mile move rule (43 CFR 423.33): unsure it is in force.
- **All federal class rules** citing CFR or U.S. Code (36 CFR 2.10, 261.58; 43 CFR 8365.1-2; 50 CFR 25-27; 16 U.S.C. 1133(c); 18 U.S.C. 1382; 10 CFR 860): eCFR and govinfo were blocked; citations are from memory.
- **Wilderness study areas, areas of critical environmental concern, state land (NRS 322), tribal land, other federal land**: from memory.
- **Pahranagat, Ruby Lake, Stillwater, Moapa Valley refuges; Pyramid Lake; all military and Department of Energy units**: from memory.
- **Clark County, Las Vegas, Washoe County** code section numbers: not confirmed against the codes.
- **Current fire restriction stage**: not retrievable; nevadafireinfo.org did not come up in search.
