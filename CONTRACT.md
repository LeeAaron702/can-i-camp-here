# Build contract (v1, Nevada first)

Goal: at a GPS point answer **yes**, **no** or **check** (check first), cite the rule, and work with no signal.
A wrong yes is a ticket: when data is missing, old or in conflict, answer `check`. Never `yes` on private, tribal, military or closed land.

## Pack (written by `pipeline/`, read by `engine/`), one folder per state: `data/packs/<st>/`
- `meta.json`: `{state, bbox:[w,s,e,n], built:"YYYY-MM-DD", sources:[{id,name,url,date}], coverage:[rings]}`. A point outside `coverage` gets `check` ("no data here yet").
- `ownership.json`: `{features:[{cls, name, src, bbox:[w,s,e,n], rings:[[[lon,lat],...],...]}]}`; `cls` one of
  `BLM, USFS, NPS, FWS, DOD, BOR, DOE, STATE, STATE_PARK, STATE_WILDLIFE, TRIBAL, LOCAL, PRIVATE, OTHER_FED, WATER`. `src` is a source id from meta. Coordinates rounded to 5 decimals. Land in coverage with no feature is `PRIVATE/unknown` and must not be `yes`.
- `overlays.json`: same shape, with `kind` instead of `cls`: `WILDERNESS, WSA, NCA, NM, NRA, ACEC, NP_UNIT, REFUGE, STATE_PARK, CLOSURE, NO_CAMP, DEVELOPED_REC, SPECIAL_RULE`, plus `unit` (managing unit name) and optional `rule` (id in rules file). A unit rule matches a feature when the rule's `applies.unit` or one of its `aliases` equals the feature's `name` or `unit` (exact, after lower-casing and dropping punctuation).
  Optional overlay fields: `site` on `DEVELOPED_REC` (`camp`, `dispersed`, `trailhead`, `day_use`, `other`: a dispersed camping area or plain trailhead does not downgrade a yes, a day-use site is `no`, the rest cap at `check`); `rec: "srma"` on BLM recreation management areas (with no unit rule they take the `SPECIAL_RULE` kind rule, unless the point is in a named unit with its own rule); `cls` on a unit of another owner laid over BLM or forest land (that owner's class rule applies).
- `context.json`: `{builtup:{w,s,dx,dy,nx,ny,radius_m,levels,threshold,rows:[...]}}`: share of private + local-government land within `radius_m`, per grid cell, rows south to north, run-length coded (letter `a`.. = level, then run length). A `yes` in a cell at or over `threshold` becomes `check` (rule id `nv-built-up` cited when the rules file has it). Loaded as `pack.context`.
- `roads.json` (USFS motor vehicle use map roads): `{features:[{name, id, seasonal, dates, symbol, bbox, line:[[lon,lat],...]}]}`. The published MVUM service has no dispersed-camping field, so there is no `dispersed` value: a nearby road is supporting information only.

## Rules (`rules/<st>.json`, written by the rules researcher)
`{rules:[{id, applies:{cls|kind|unit}, answer:"yes"|"no"|"check", headline, text, cite, source_url, checked:"YYYY-MM-DD", stay:{days,window_days,move_miles}|null}]}`. Optional `outside_listed_sites:"no"|"check"` on a designated-sites-only rule: inside a camp or dispersed-camping `DEVELOPED_REC` site the rule's `answer` stands, anywhere else in the unit this answer applies (tribal land is `no` away from a site in any case). A kind rule may carry `applies.site` to cover one site type only. Unit-specific rules beat class rules; `no` beats `check` beats `yes`. A `yes` needs positive evidence: BLM or national forest land whose own rule (or the rule of the unit it lies in) says yes, no stricter overlay, not in a developed recreation site, not within 30 m of a no-class or no-camping area. Designated wilderness is `check` (walk in only).

## Engine (`engine/verdict.js`, plain JS, no dependencies, runs in Node and the browser)
`verdict(lat, lon, pack, rules, now) -> {answer, headline, land:{cls,name}, overlays:[{kind,name}], reasons:[{ruleId, text, cite, source_url, dataDate}], stay:{days,window_days,move_miles}|null, nearestRoad:{name,id,meters,seasonal,dates,symbol}|null}`
`loadPack(dir)` for Node. Tests in `engine/test/` run with `node --test`.

## Held-back test
A separate agent holds labelled real points outside this repo. Builders never read them and get only a score. Made-up coordinates are for finding bugs, never a score to reach.
