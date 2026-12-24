# Handoff: build the Can I Camp Here iPhone app

This is for a Claude Code session running on Lee's Mac, where Xcode and the iPhone simulator live. A cloud session built everything below on the branch `claude/camp-verdict-engine` and keeps working on the data, the rules and the score. You build the app around it.

## The goal

A native iPhone app for boondockers, overlanders and truck-camper owners. At the user's GPS point it answers **yes**, **no** or **check first**, cites the rule, runs a 14-day stay clock and shows fire restrictions, with no signal, at $29.99 a year. Nevada first; the other states arrive as data packs with no app change.

## What already exists on this branch

| Path | What it is |
|---|---|
| `CONTRACT.md` | The data pack, rules and engine formats. Read it first. |
| `engine/verdict.js` | The verdict engine. Plain JavaScript, no dependencies. In Node: `require`. Anywhere else it sets `globalThis.CampVerdict`. `verdict(lat, lon, pack, rules, now)` returns `{answer, headline, land, overlays, reasons, stay, nearestRoad}`. |
| `data/packs/nv/` | The Nevada pack (about 16 MB): `meta.json`, `ownership.json`, `overlays.json`, `roads.json`, `context.json`. |
| `rules/nv.json`, `rules/SOURCES.md` | The Nevada rules with citations, and which are confirmed on an agency's own page. |
| `engine/test/` | Unit tests: `node --test engine/test/*.test.js`. |
| `engine/make_parity.js` | Writes `engine/fixtures/parity.json`: 1,000 seeded Nevada points with the engine's answers. |
| `web/` | The try-it page (`node web/build.js`, then serve `web/dist`). It is the working reference for what a verdict screen shows. |
| `pipeline/` | Builds the pack from public map services. You do not need to run it. |

The files at the repository root (`app.js`, `index.html`, `iOS_BUILD_GUIDE.md` and the rest) are the old prototype. Its live land lookup no longer works, because the public service it called now demands a login. Do not build on it.

## Rules that cannot bend

1. **A wrong yes is a ticket for the user.** When data is missing, old or in conflict, the answer is check first. Never yes on private or closed land.
2. **One engine.** The app must give the same answer as `engine/verdict.js` for every point. The simplest way to guarantee that is to run that same file inside the app (JavaScriptCore does it) rather than rewrite it. If you do rewrite it, the parity check below still has to pass.
3. **Every verdict shows its rule, its source and the date of the data.**
4. **Everything works in airplane mode**: the verdict, the map, the stay clock and the last known fire restrictions.
5. **Do not edit `engine/`, `rules/`, `data/` or `pipeline/`.** The cloud session owns them and scores them against hidden test points. If you find an engine bug, write it in `ios/ENGINE_NOTES.md` and carry on.
6. Put all app work under `ios/`. Commit there on this branch. Open no pull request unless Lee asks.

## What to build

- The app, under `ios/`, as an Xcode project that builds from the command line with `xcodebuild` and runs in the iPhone simulator.
- The Nevada pack, rules and engine bundled inside the app, loaded once and indexed off the main thread.
- A verdict screen for the current GPS point and for any point the user taps or types.
- A map of land status drawn from the pack itself, so it works with no signal.
- A stay clock: start a stay at a spot, count down the limit from the rule's `stay` field, warn before it ends, and say how far the rule requires moving.
- Fire restrictions: show the `notices` entries from the rules file and their dates. A live feed comes later.
- The $29.99 yearly subscription, testable in the simulator with a local StoreKit configuration file. Decide what stays free; a free verdict a day is one way to let people trust it before paying.
- Data packs versioned by their `meta.json` build date, so a newer pack or another state can be dropped in later.

The design is yours.

## How it is checked

1. **Parity.** Run `node engine/make_parity.js`, then an Xcode unit test that feeds every point in `engine/fixtures/parity.json` through the app's engine with the same `now` and the same pack. All 1,000 answers must match. Re-run it whenever you pull new engine, rules or pack commits.
2. **Speed on a phone.** Cold start to first verdict, and the time for one verdict after load. Report both from the simulator, and later from a real iPhone.
3. **Airplane mode.** With the network off in the simulator: verdict, map, stay clock and notices all work.
4. **The five places on the try-it page** (open desert near Tonopah, the Las Vegas Strip, Red Rock Canyon, Lovell Canyon, Lake Mead) give the same answers in the app as on the page.
5. **A purchase** goes through in the simulator's StoreKit test environment, and the paid state survives a relaunch.

The accuracy score is not yours to measure. The cloud session scores the engine against real Nevada points held outside this repository: 76.5% exact agreement on 285 points with one wrong yes after three rounds, against a bar of 98% and zero wrong yes. Pull this branch to pick up each improvement.

## What only Lee can do

- Join the Apple Developer Program ($99 a year) and sign its agreements.
- Choose the bundle identifier and the App Store name.
- Install the TestFlight build on his own iPhone.
- Check three verdicts against the signs on the ground next time he is out in the camper.
- Submit to the App Store.

Until the developer account exists, build and test in the simulator only.

## Report back

When a first version runs in the simulator, tell Lee: the parity result, the two speed numbers, a screenshot of a yes, a no and a check first, and what you need from him.
