// Unit tests with made-up shapes: these find bugs, they are not a score.
const test = require('node:test');
const assert = require('node:assert');
const { verdict, DEFAULT_RULES, _internals } = require('../verdict.js');

const NOW = new Date('2026-12-24T12:00:00Z');
const sq = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
const poly = (props, w, s, e, n, holes) => Object.assign({ bbox: [w, s, e, n], rings: [sq(w, s, e, n)].concat(holes || []), src: 'own' }, props);

function makePack(extra) {
  // A 1 x 1 degree made-up world at lon -117..-116, lat 39..40.
  const pack = {
    meta: { state: 'XX', bbox: [-117, 39, -116, 40], built: '2026-12-01',
      sources: [{ id: 'own', name: 'ownership', url: 'u', date: '2026-11-30' }, { id: 'ov', name: 'overlays', url: 'u', date: '2026-10-01' }],
      coverage: [sq(-117, 39, -116, 40)] },
    ownership: { features: [
      poly({ cls: 'BLM', name: 'BLM public land' }, -117, 39, -116.5, 39.5, [sq(-116.8, 39.2, -116.7, 39.3)]), // private hole
      poly({ cls: 'PRIVATE', name: 'Private land' }, -116.8, 39.2, -116.7, 39.3),
      poly({ cls: 'USFS', name: 'Test National Forest' }, -116.5, 39, -116, 39.5),
      poly({ cls: 'NPS', name: 'Test National Park' }, -117, 39.5, -116.8, 40),
      poly({ cls: 'DOD', name: 'Test Range' }, -116.8, 39.5, -116.6, 40),
      poly({ cls: 'TRIBAL', name: 'Test Reservation' }, -116.6, 39.5, -116.4, 40),
      poly({ cls: 'FWS', name: 'Test Refuge' }, -116.4, 39.5, -116.2, 40),
      poly({ cls: 'DOE', name: 'Test Site' }, -116.2, 39.5, -116.1, 40),
      // -116.1..-116, 39.5..40 has no feature: unknown
    ] },
    overlays: { features: [
      Object.assign(poly({ kind: 'WILDERNESS', name: 'Made Up Wilderness', unit: 'BLM' }, -116.95, 39.05, -116.9, 39.1), { src: 'ov' }),
      Object.assign(poly({ kind: 'DEVELOPED_REC', name: 'Some Campground (campground)', unit: 'BLM' }, -116.6, 39.05, -116.59, 39.06), { src: 'ov' }),
      Object.assign(poly({ kind: 'CLOSURE', name: 'Closed Canyon', unit: 'BLM' }, -116.58, 39.05, -116.57, 39.06), { src: 'ov' }),
      Object.assign(poly({ kind: 'NM', name: 'Open Monument', unit: 'Open Monument' }, -116.95, 39.4, -116.85, 39.45), { src: 'ov' }),
    ] },
    roads: { src: 'own', features: [
      { name: 'Ridge Road', id: '101', dispersed: null, seasonal: 'seasonal', dates: '05/01-11/30', symbol: 'Roads open to all Vehicles, Seasonal',
        bbox: [-116.4, 39.25, -116.3, 39.25], line: [[-116.4, 39.25], [-116.3, 39.25]] },
    ] },
  };
  return Object.assign(pack, extra || {});
}
const v = (lat, lon, pack, rules) => verdict(lat, lon, pack || makePack(), rules === undefined ? null : rules, NOW);

test('result has the contract shape', () => {
  const r = v(39.35, -116.9);
  assert.deepStrictEqual(Object.keys(r).sort(), ['answer', 'headline', 'land', 'nearestRoad', 'overlays', 'reasons', 'stay'].sort());
  for (const k of ['ruleId', 'text', 'cite', 'source_url', 'dataDate']) assert.ok(k in r.reasons[0], k);
});

test('open BLM land is yes with the 14/28/25 stay limit and a cited rule', () => {
  const r = v(39.35, -116.9);
  assert.strictEqual(r.answer, 'yes');
  assert.strictEqual(r.land.cls, 'BLM');
  assert.deepStrictEqual(r.stay, { days: 14, window_days: 28, move_miles: 25 });
  assert.match(r.reasons[0].cite, /8365\.1-2/);
  assert.strictEqual(r.reasons[0].dataDate, '2026-11-30');
});

test('a hole in a polygon is not part of it: private inholding is no', () => {
  const r = v(39.25, -116.75);
  assert.strictEqual(r.land.cls, 'PRIVATE');
  assert.strictEqual(r.answer, 'no');
  assert.strictEqual(r.stay, null);
});

test('never-yes classes and class defaults', () => {
  assert.strictEqual(v(39.75, -116.9).answer, 'no');     // NPS
  assert.strictEqual(v(39.75, -116.7).answer, 'no');     // DOD
  assert.strictEqual(v(39.75, -116.5).answer, 'no');     // tribal
  assert.strictEqual(v(39.75, -116.3).answer, 'check');  // refuge
  assert.strictEqual(v(39.75, -116.15).answer, 'no');    // DOE
});

test('land in coverage with no feature is private/unknown and never yes', () => {
  const r = v(39.75, -116.05);
  assert.strictEqual(r.land.cls, 'PRIVATE');
  assert.notStrictEqual(r.answer, 'yes');
});

test('outside coverage answers check', () => {
  const r = v(41, -116.5);
  assert.strictEqual(r.answer, 'check');
  assert.match(r.headline, /no data here yet/i);
  assert.strictEqual(v(39.5, -110).answer, 'check');
});

test('bad input answers check, never throws', () => {
  assert.strictEqual(v(NaN, -116.5).answer, 'check');
  assert.strictEqual(verdict(39.3, -116.9, null, null, NOW).answer, 'check');
  assert.strictEqual(verdict(39.3, -116.9, { meta: {} }, null, NOW).answer, 'check');
});

test('a rules file can never make private, tribal, DOD or DOE land a yes', () => {
  const rules = { rules: ['PRIVATE', 'TRIBAL', 'DOD', 'DOE'].map((c) => ({ id: 'bad-' + c, applies: { cls: c }, answer: 'yes', headline: 'yes', text: 't', cite: 'c', source_url: '', checked: '2026-01-01', stay: null })) };
  for (const [lat, lon] of [[39.25, -116.75], [39.75, -116.5], [39.75, -116.7], [39.75, -116.15], [39.75, -116.05]]) {
    assert.notStrictEqual(v(lat, lon, makePack(), rules).answer, 'yes');
  }
});

test('wilderness on BLM: check (walk in only), and the headline says on foot, no vehicles', () => {
  const r = v(39.075, -116.925);
  assert.strictEqual(r.answer, 'check');
  assert.strictEqual(r.reasons[0].ruleId, 'foot-only');
  assert.match(r.headline, /foot/i);
  assert.match(r.headline, /no vehicles/i);
  assert.deepStrictEqual(r.overlays, [{ kind: 'WILDERNESS', name: 'Made Up Wilderness' }]);
  assert.ok(r.reasons.some((x) => x.dataDate === '2026-10-01'));
});

test('no beats check beats yes across overlays', () => {
  assert.strictEqual(v(39.055, -116.595).answer, 'check');   // developed rec on BLM
  assert.strictEqual(v(39.055, -116.575).answer, 'no');      // closure on BLM
  assert.strictEqual(v(39.055, -116.575).stay, null);
});

test('USFS without a unit rule is check; a unit rule beats the class rule', () => {
  assert.strictEqual(v(39.25, -116.35).answer, 'check');
  const rules = { rules: [{ id: 'u-test', applies: { unit: 'Test National Forest' }, answer: 'yes', headline: 'Yes here', text: 't', cite: 'order 1', source_url: 'x', checked: '2026-01-01', stay: { days: 16, window_days: 30, move_miles: null } }] };
  const r = v(39.25, -116.35, makePack(), rules);
  assert.strictEqual(r.answer, 'yes');
  assert.strictEqual(r.stay.days, 16);
  assert.strictEqual(r.reasons[0].ruleId, 'u-test');
});

test('rules file overrides a default class rule; defaults fill the rest', () => {
  const rules = { rules: [{ id: 'f-blm', applies: { cls: 'BLM' }, answer: 'check', headline: 'h', text: 't', cite: 'c', source_url: '', checked: '2026-01-01', stay: null }] };
  assert.strictEqual(v(39.35, -116.9, makePack(), rules).answer, 'check');
  assert.strictEqual(v(39.75, -116.7, makePack(), rules).answer, 'no');
});

test('unit rule on an overlay replaces the kind rule, but check still beats yes elsewhere', () => {
  assert.strictEqual(v(39.42, -116.9).answer, 'check');      // default: national monument is check
  const rules = { rules: [{ id: 'u-mon', applies: { unit: 'Open Monument' }, answer: 'yes', headline: 'Yes', text: 't', cite: 'c', source_url: '', checked: '2026-01-01', stay: null }] };
  assert.strictEqual(v(39.42, -116.9, makePack(), rules).answer, 'yes');
});

test('unit names match exactly, not as substrings', () => {
  const m = _internals.unitMatches;
  assert.ok(m('Mt. Charleston Wilderness', ['Mt Charleston Wilderness']));
  assert.ok(m('Some Campground', ['Some Campground (campground)']));
  assert.ok(!m('High Rock Canyon', ['Black Rock Desert-High Rock Canyon Emigrant Trails National Conservation Area']));
  assert.ok(!m('', ['x']));
});

test('within 30 m of a yes/no ownership border answers check on both sides', () => {
  const dLon = 20 / (111320 * Math.cos(39.35 * Math.PI / 180));   // 20 m in degrees of longitude
  const inside = v(39.25, -116.8 - dLon);          // BLM, 20 m from the private inholding
  assert.strictEqual(inside.answer, 'check');
  assert.match(inside.headline, /boundary/i);
  assert.strictEqual(inside.reasons[0].ruleId, 'boundary');
  assert.strictEqual(v(39.25, -116.8 + dLon).answer, 'check');     // private side
  assert.strictEqual(v(39.25, -116.8 - 4 * dLon).answer, 'yes');   // 80 m away is fine
  assert.strictEqual(v(39.25, -116.8 + 4 * dLon).answer, 'no');
});

test('a tile cut between two pieces of the same land is not a boundary', () => {
  const pack = makePack();
  pack.ownership.features = [
    poly({ cls: 'BLM', name: 'BLM public land' }, -117, 39, -116.5, 39.25),
    poly({ cls: 'BLM', name: 'BLM public land' }, -117, 39.25, -116.5, 39.5),
  ];
  assert.strictEqual(v(39.2501, -116.9, pack).answer, 'yes');
});

test('nearest MVUM road within 300 m is reported with distance and season', () => {
  const near = v(39.251, -116.35);                 // about 110 m north of the road
  assert.ok(near.nearestRoad);
  assert.strictEqual(near.nearestRoad.name, 'Ridge Road');
  assert.ok(Math.abs(near.nearestRoad.meters - 111) < 5, String(near.nearestRoad.meters));
  assert.ok(!('dispersed' in near.nearestRoad));   // the published map data has no such field
  const txt = near.reasons.find((x) => x.ruleId === 'mvum-road').text;
  assert.match(txt, /closed to vehicles/);          // 24 December is outside 05/01-11/30
  const far = v(39.26, -116.35);                   // about 1.1 km away
  assert.strictEqual(far.nearestRoad, null);
  assert.ok(far.reasons.some((x) => x.ruleId === 'mvum-no-road'));
});

test('season window helper handles windows that wrap the new year', () => {
  const s = _internals.seasonOpen;
  assert.strictEqual(s('05/01-11/30', new Date(2026, 6, 1)), true);
  assert.strictEqual(s('05/01-11/30', new Date(2026, 11, 24)), false);
  assert.strictEqual(s('11/01-03/31', new Date(2026, 11, 24)), true);
  assert.strictEqual(s('garbage', new Date()), null);
});

test('missing layers and stale packs turn a yes into check', () => {
  assert.strictEqual(v(39.35, -116.9, makePack({ overlays: null })).answer, 'check');
  const rules = { rules: [{ id: 'u', applies: { cls: 'USFS' }, answer: 'yes', headline: 'h', text: 't', cite: 'c', source_url: '', checked: '2026-01-01', stay: null }] };
  assert.strictEqual(v(39.25, -116.35, makePack({ roads: null }), rules).answer, 'check');
  const old = makePack(); old.meta.built = '2023-01-01';
  const r = v(39.35, -116.9, old);
  assert.strictEqual(r.answer, 'check');
  assert.strictEqual(r.reasons[0].ruleId, 'stale-data');
  assert.strictEqual(v(39.25, -116.75, old).answer, 'no');   // a no stays a no
});

test('overlapping ownership that disagrees takes the strictest', () => {
  const pack = makePack();
  pack.ownership.features.push(poly({ cls: 'DOD', name: 'Overlap Range' }, -116.95, 39.3, -116.85, 39.4));
  const r = v(39.35, -116.9, pack);
  assert.strictEqual(r.answer, 'no');
  assert.strictEqual(r.land.cls, 'DOD');
});

test('point-in-polygon edge cases', () => {
  const inR = _internals.inRings;
  const tri = [[[0, 0], [10, 0], [0, 10], [0, 0]]];
  assert.ok(inR(1, 1, tri));
  assert.ok(!inR(6, 6, tri));
  assert.ok(!inR(-1, 1, tri));
  const two = [sq(0, 0, 1, 1), sq(5, 5, 6, 6)];      // multi-part
  assert.ok(inR(5.5, 5.5, two));
  assert.ok(!inR(3, 3, two));
});

test('every default rule is well formed', () => {
  for (const r of DEFAULT_RULES.rules) {
    assert.ok(r.id && r.applies && r.headline && r.text, r.id);
    assert.ok(['yes', 'no', 'check'].includes(r.answer), r.id);
  }
});

// ---------- round two: unit rules, closures, forest land, state and local land, water ----------

const R2 = { rules: [
  { id: 'r-blm', applies: { cls: 'BLM' }, answer: 'yes', headline: 'Yes: BLM', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: { days: 14, window_days: 28, move_miles: 25 } },
  { id: 'r-usfs', applies: { cls: 'USFS' }, answer: 'yes', headline: 'Yes: forest', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: { days: 14, window_days: 30, move_miles: null } },
  { id: 'r-wild', applies: { kind: 'WILDERNESS' }, answer: 'yes', headline: 'On foot only', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
  { id: 'r-dev-yes', applies: { kind: 'DEVELOPED_REC' }, answer: 'yes', headline: 'Yes (wrongly) at a developed site', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
  { id: 'r-valley', applies: { unit: 'Made Up Valley Camping Closure' }, aliases: ['Made Up Valley', 'Made Up Valley Disposal Boundary'], answer: 'no', headline: 'No: valley closure', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
  { id: 'r-monument', applies: { unit: 'Open Monument' }, answer: 'yes', headline: 'Yes: monument', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
  { id: 'r-nra', applies: { unit: 'Made Up Mountains National Recreation Area' }, aliases: ['Made Up Mountains NRA'], answer: 'check', headline: 'Check: recreation area', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
  { id: 'r-basin', applies: { unit: 'Made Up Basin Management Unit' }, aliases: ['Made Up Basin'], answer: 'no', headline: 'No: basin', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
  { id: 'r-park', applies: { unit: 'Made Up Fossil Beds National Monument' }, answer: 'no', headline: 'No: day use only', text: 't', cite: 'c', source_url: '', checked: '2026-12-24', stay: null },
] };
const ov = (props, w, s, e, n) => Object.assign(poly(props, w, s, e, n), { src: 'ov' });
function pack2(ownExtra, ovExtra) {
  const p = makePack();
  p.ownership.features = p.ownership.features.concat(ownExtra || []);
  p.overlays.features = p.overlays.features.concat(ovExtra || []);
  return p;
}

test('a unit rule fires through its aliases, on an overlay name and on a land name', () => {
  assert.ok(_internals.unitMatches(_internals.unitNames(R2.rules[4]), ['Made Up Valley']));
  assert.ok(!_internals.unitMatches(_internals.unitNames(R2.rules[4]), ['Made Up Valley East']));   // never a substring
  const p = pack2([], [ov({ kind: 'SPECIAL_RULE', name: 'Made Up Valley', unit: 'BLM' }, -116.9, 39.3, -116.85, 39.35)]);
  const r = v(39.325, -116.875, p, R2);
  assert.strictEqual(r.answer, 'no');
  assert.strictEqual(r.reasons[0].ruleId, 'r-valley');
  const land = pack2([poly({ cls: 'NPS', name: 'Made Up Fossil Beds National Monument' }, -116.1, 39.5, -116, 40)]);
  assert.strictEqual(v(39.75, -116.05, land, R2).answer, 'no');
  assert.strictEqual(v(39.75, -116.05, land, R2).reasons[0].ruleId, 'r-park');
});

test('an overlay that carries a rule id uses that rule whatever it is called', () => {
  const p = pack2([], [ov({ kind: 'NO_CAMP', name: 'Urban interface zone 3', unit: 'BLM', rule: 'r-valley' }, -116.9, 39.3, -116.85, 39.35)]);
  const r = v(39.325, -116.875, p, R2);
  assert.strictEqual(r.answer, 'no');
  assert.strictEqual(r.reasons[0].ruleId, 'r-valley');
  // a rule id that is not in the rules file falls back to the kind rule: still a no for NO_CAMP
  const q = pack2([], [ov({ kind: 'NO_CAMP', name: 'Zone', unit: 'BLM', rule: 'gone' }, -116.9, 39.3, -116.85, 39.35)]);
  assert.strictEqual(v(39.325, -116.875, q, R2).answer, 'no');
});

test('wilderness is check (walk in only) even when the rules file says yes, on BLM and on forest land', () => {
  const p = pack2([], [ov({ kind: 'WILDERNESS', name: 'Forest Wilderness', unit: 'USFS' }, -116.3, 39.05, -116.25, 39.1)]);
  for (const [lat, lon] of [[39.075, -116.925], [39.075, -116.275]]) {
    const r = v(lat, lon, p, R2);
    assert.strictEqual(r.answer, 'check');
    assert.match(r.headline, /foot/i);
  }
});

test('ordinary forest land takes the forest rule; a recreation area or basin unit overrides it', () => {
  const p = pack2([poly({ cls: 'USFS', name: 'Made Up Basin Management Unit' }, -116.1, 39.5, -116, 40)],
    [ov({ kind: 'NRA', name: 'Made Up Mountains National Recreation Area', unit: 'Made Up Mountains National Recreation Area' }, -116.2, 39.3, -116.1, 39.4)]);
  assert.strictEqual(v(39.15, -116.45, p, R2).answer, 'yes');           // plain forest, no road nearby
  assert.strictEqual(v(39.35, -116.15, p, R2).answer, 'check');         // inside the recreation area
  assert.strictEqual(v(39.35, -116.15, p, R2).reasons[0].ruleId, 'r-nra');
  assert.strictEqual(v(39.75, -116.05, p, R2).answer, 'no');            // the basin unit, by land name
});

test('a unit yes does not open land of a class with no general camping rule', () => {
  const p = pack2([poly({ cls: 'STATE', name: 'State land' }, -116.1, 39.5, -116, 40), poly({ cls: 'LOCAL', name: 'County park' }, -116.1, 39.5, -116, 40)],
    [ov({ kind: 'NM', name: 'Open Monument', unit: 'Open Monument' }, -116.1, 39.5, -116, 40)]);
  p.ownership.features.pop();                                             // state only
  assert.strictEqual(v(39.75, -116.05, p, R2).answer, 'check');
  assert.strictEqual(v(39.425, -116.9, p, R2).answer, 'yes');           // the same monument on BLM land
  const q = pack2([poly({ cls: 'LOCAL', name: 'County park' }, -116.1, 39.5, -116, 40)],
    [ov({ kind: 'NM', name: 'Open Monument', unit: 'Open Monument' }, -116.1, 39.5, -116, 40)]);
  assert.strictEqual(v(39.75, -116.05, q, R2).answer, 'check');
});

test('a developed recreation site is never a yes, even if a rule says so', () => {
  const r = v(39.055, -116.595, makePack(), R2);
  assert.strictEqual(r.answer, 'check');
  assert.strictEqual(r.reasons[0].ruleId, 'developed-site');
});

test('a yes within 30 m of a no-camping overlay becomes check; 200 m away it stays yes', () => {
  const p = pack2([], [ov({ kind: 'NO_CAMP', name: 'Made Up Valley', unit: 'BLM' }, -116.9, 39.3, -116.85, 39.35)]);
  const edge = v(39.325, -116.9002, p, R2);                              // about 17 m west of the area
  assert.strictEqual(edge.answer, 'check');
  assert.strictEqual(edge.reasons[0].ruleId, 'boundary');
  assert.strictEqual(v(39.325, -116.9024, p, R2).answer, 'yes');        // about 200 m west
  assert.strictEqual(v(39.325, -116.899, p, R2).answer, 'no');          // inside
});

test('water mapped over public land is no, with no ownership-conflict note', () => {
  const p = pack2([poly({ cls: 'WATER', name: 'Made Up Lake' }, -116.95, 39.3, -116.9, 39.35)]);
  const r = v(39.325, -116.925, p, R2);
  assert.strictEqual(r.answer, 'no');
  assert.strictEqual(r.land.cls, 'WATER');
  assert.ok(!r.reasons.some((x) => x.ruleId === 'ownership-conflict'));
});

test('state parks, wildlife areas, other state land and local land are check, never yes or private', () => {
  const p = makePack();
  p.ownership.features = [
    poly({ cls: 'STATE_PARK', name: 'Made Up State Park' }, -117, 39, -116.8, 39.2),
    poly({ cls: 'STATE_WILDLIFE', name: 'Made Up Wildlife Management Area' }, -116.8, 39, -116.6, 39.2),
    poly({ cls: 'STATE', name: 'State land' }, -116.6, 39, -116.4, 39.2),
    poly({ cls: 'LOCAL', name: 'Made Up County Park' }, -116.4, 39, -116.2, 39.2),
  ];
  for (const lon of [-116.9, -116.7, -116.5, -116.3]) assert.strictEqual(v(39.1, lon, p).answer, 'check', String(lon));
  assert.strictEqual(v(39.1, -116.3, p).land.cls, 'LOCAL');
  assert.deepStrictEqual(v(39.1, -116.9, p).overlays, [{ kind: 'STATE_PARK', name: 'Made Up State Park' }]);
});

// ---- recreation site types, designated-sites-only units, named ACECs, recreation areas, built-up ----

const ovl = (props, w, s, e, n) => Object.assign(poly(props, w, s, e, n), { src: 'ov' });
function packWith(overlays, extra) {
  const p = makePack(extra);
  p.overlays.features = p.overlays.features.concat(overlays);
  return p;
}

test('A: a dispersed camping area or plain trailhead does not downgrade a yes; a campground still does', () => {
  const p = packWith([
    ovl({ kind: 'DEVELOPED_REC', name: 'Flat Camping Area (camping area)', unit: 'BLM', site: 'dispersed' }, -116.95, 39.3, -116.94, 39.31),
    ovl({ kind: 'DEVELOPED_REC', name: 'Ridge Trailhead (trailhead)', unit: 'BLM', site: 'trailhead' }, -116.93, 39.3, -116.92, 39.31),
    ovl({ kind: 'DEVELOPED_REC', name: 'Fee Campground (campground)', unit: 'BLM', site: 'camp' }, -116.91, 39.3, -116.9, 39.31),
    ovl({ kind: 'DEVELOPED_REC', name: 'Boat Ramp (boating site)', unit: 'BLM', site: 'other' }, -116.89, 39.3, -116.88, 39.31),
  ]);
  const d = v(39.305, -116.945, p), t = v(39.305, -116.925, p);
  assert.strictEqual(d.answer, 'yes');
  assert.ok(d.reasons.some((x) => x.ruleId === 'rec-site-info'));
  assert.strictEqual(t.answer, 'yes');
  assert.strictEqual(v(39.305, -116.905, p).answer, 'check');
  assert.strictEqual(v(39.305, -116.885, p).answer, 'check');
  // a feature with no site field (an old pack) keeps the cautious reading
  assert.strictEqual(v(39.055, -116.595).answer, 'check');
});

test('A: a day-use site is no, and a site-specific rule in the rules file is used for it only', () => {
  const p = packWith([
    ovl({ kind: 'DEVELOPED_REC', name: 'Creek Picnic Site (picnic site)', unit: 'BLM', site: 'day_use' }, -116.95, 39.3, -116.94, 39.31),
    ovl({ kind: 'DEVELOPED_REC', name: 'Fee Campground (campground)', unit: 'BLM', site: 'camp' }, -116.91, 39.3, -116.9, 39.31),
  ]);
  const r = v(39.305, -116.945, p);
  assert.strictEqual(r.answer, 'no');
  assert.match(r.headline, /day-use/);
  assert.strictEqual(r.stay, null);
  const rules = { rules: [{ id: 'x-day-use', applies: { kind: 'DEVELOPED_REC', site: 'day_use' }, answer: 'no', headline: 'No: day use only', text: 't', cite: 'c' }] };
  assert.strictEqual(v(39.305, -116.945, p, rules).reasons[0].ruleId, 'x-day-use');
  assert.strictEqual(v(39.305, -116.905, p, rules).answer, 'check');
  assert.ok(!v(39.305, -116.905, p, rules).reasons.some((x) => x.ruleId === 'x-day-use'));
});

test('B: in a designated-sites-only unit, a campground is check and anywhere else is the rule\'s outside answer', () => {
  const rules = { rules: [
    { id: 'x-park', applies: { unit: 'Test National Park' }, answer: 'check', outside_listed_sites: 'no', headline: 'Check first: Test National Park campgrounds', text: 't', cite: 'c' },
    { id: 'x-nca', applies: { unit: 'Sites Only Conservation Area' }, answer: 'check', outside_listed_sites: 'no', headline: 'Check first: sites only', text: 't', cite: 'c' },
  ] };
  const p = packWith([
    ovl({ kind: 'DEVELOPED_REC', name: 'Park Campground (campground)', unit: 'NPS', site: 'camp' }, -116.95, 39.7, -116.94, 39.71),
    ovl({ kind: 'DEVELOPED_REC', name: 'Park Trailhead (trailhead)', unit: 'NPS', site: 'trailhead' }, -116.93, 39.7, -116.92, 39.71),
    ovl({ kind: 'NCA', name: 'Sites Only Conservation Area', unit: 'Sites Only Conservation Area' }, -116.99, 39.2, -116.9, 39.3),
    ovl({ kind: 'DEVELOPED_REC', name: 'NCA Campground (campground)', unit: 'BLM', site: 'camp' }, -116.95, 39.22, -116.94, 39.23),
  ]);
  const camp = v(39.705, -116.945, p, rules), away = v(39.8, -116.9, p, rules);
  assert.strictEqual(camp.answer, 'check');
  assert.strictEqual(away.answer, 'no');
  assert.match(away.headline, /^No: Test National Park/);
  assert.strictEqual(away.reasons[0].ruleId, 'x-park');
  assert.strictEqual(v(39.705, -116.925, p, rules).answer, 'no');     // a trailhead is not a campsite
  // BLM land inside a sites-only conservation area
  assert.strictEqual(v(39.225, -116.945, p, rules).answer, 'check');
  assert.strictEqual(v(39.27, -116.95, p, rules).answer, 'no');
  // without the field the rule's answer stands everywhere
  const plain = { rules: [{ id: 'x-park', applies: { unit: 'Test National Park' }, answer: 'check', headline: 'h', text: 't', cite: 'c' }] };
  assert.strictEqual(v(39.8, -116.9, p, plain).answer, 'check');
});

test('B: a class rule with outside_listed_sites is honoured exactly (local land), and plain BLM beside it is warned', () => {
  const p = makePack();
  p.ownership.features.push(poly({ cls: 'LOCAL', name: 'City Park' }, -116.1, 39.5, -116, 40));
  const rules = { rules: [{ id: 'x-local', applies: { cls: 'LOCAL' }, answer: 'check', outside_listed_sites: 'no', headline: 'Check first: local land', text: 't', cite: 'c' }] };
  assert.strictEqual(v(39.7, -116.05, p, rules).answer, 'no');
  assert.strictEqual(v(39.7, -116.05, p).answer, 'check');
  const q = packWith([ovl({ kind: 'NCA', name: 'Sites Only Conservation Area', unit: 'Sites Only Conservation Area' }, -116.99, 39.2, -116.9, 39.3)]);
  const r2 = { rules: [{ id: 'x-nca', applies: { unit: 'Sites Only Conservation Area' }, answer: 'check', outside_listed_sites: 'no', headline: 'h', text: 't', cite: 'c' }] };
  assert.strictEqual(v(39.25, -116.9 + 0.0002, q, r2).answer, 'check');   // ~17 m outside the unit
  assert.strictEqual(v(39.25, -116.88, q, r2).answer, 'yes');
});

test('C: a unit rule for a named ACEC beats the generic ACEC rule, unless another overlay is stricter', () => {
  const p = packWith([
    ovl({ kind: 'ACEC', name: 'Open Mesa ACEC', unit: 'BLM' }, -116.95, 39.3, -116.9, 39.35),
    ovl({ kind: 'ACEC', name: 'Other ACEC', unit: 'BLM' }, -116.88, 39.3, -116.85, 39.35),
    ovl({ kind: 'CLOSURE', name: 'Closed Wash', unit: 'BLM' }, -116.95, 39.3, -116.94, 39.31),
  ]);
  const rules = { rules: [
    { id: 'x-kind-acec', applies: { kind: 'ACEC' }, answer: 'check', headline: 'Check first: ACEC', text: 't', cite: 'c' },
    { id: 'x-open-mesa', applies: { unit: 'Open Mesa' }, aliases: ['Open Mesa ACEC'], answer: 'yes', headline: 'Yes: Open Mesa', text: 't', cite: 'c', stay: { days: 14, window_days: 28, move_miles: 25 } },
  ] };
  const r = v(39.33, -116.92, p, rules);
  assert.strictEqual(r.answer, 'yes');
  assert.strictEqual(r.reasons[0].ruleId, 'x-open-mesa');
  assert.ok(!r.reasons.some((x) => x.ruleId === 'x-kind-acec'));
  assert.strictEqual(v(39.33, -116.86, p, rules).answer, 'check');     // an ACEC with no rule of its own
  assert.strictEqual(v(39.305, -116.945, p, rules).answer, 'no');      // closure inside the named ACEC
});

test('D: a recreation management area with no rule is check; a named one takes its rule; inside a named unit the unit speaks', () => {
  const p = packWith([
    ovl({ kind: 'SPECIAL_RULE', name: 'Dry Lake Zone', unit: 'Dry Lake SRMA', rec: 'srma' }, -116.95, 39.3, -116.9, 39.35),
    ovl({ kind: 'SPECIAL_RULE', name: 'Dune Zone 2', unit: 'Open Dunes', rec: 'srma' }, -116.88, 39.3, -116.85, 39.35),
    ovl({ kind: 'SPECIAL_RULE', name: 'Monument Front Country', unit: 'Monument SRMA', rec: 'srma' }, -116.95, 39.4, -116.85, 39.45),
  ]);
  const rules = { rules: [
    { id: 'x-dunes', applies: { unit: 'Open Dunes' }, answer: 'yes', headline: 'Yes: Open Dunes', text: 't', cite: 'c' },
    { id: 'x-mon', applies: { unit: 'Open Monument' }, answer: 'yes', headline: 'Yes: Open Monument', text: 't', cite: 'c' },
  ] };
  const a = v(39.33, -116.92, p, rules);
  assert.strictEqual(a.answer, 'check');
  assert.strictEqual(a.reasons[0].ruleId, 'default-special-rule');
  assert.strictEqual(v(39.33, -116.86, p, rules).answer, 'yes');
  assert.strictEqual(v(39.42, -116.9, p, rules).answer, 'yes');        // planning zone inside a monument with its own rule
  assert.strictEqual(v(39.42, -116.9, p).answer, 'check');             // no unit rule anywhere: the cautious reading
  assert.strictEqual(v(39.35, -116.8, p, rules).answer, 'yes');        // ordinary BLM land away from all of it
});

test('D: a public parcel in a built-up cell is check with the share stated; open desert stays yes', () => {
  // 4 x 4 cells of 0.25 degrees; only the cell holding (39.35, -116.9) is over the threshold
  const context = { builtup: { w: -117, s: 39, dx: 0.25, dy: 0.25, nx: 4, ny: 4, radius_m: 1500, levels: 20, threshold: 0.75, src: 'own',
    rows: ['a4', 'kRa2', 'ara2', 'a4'] } };
  const p = makePack({ context });
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => _internals.builtUp(p, -117 + 0.25 * i + 0.1, 39.3).share), [0.5, 0.85, 0, 0]);
  assert.deepStrictEqual([0, 1].map((j) => _internals.builtUp(p, -116.7, 39.3 + 0.25 * j).town), [true, false]);
  const r = v(39.35, -116.7, p);
  assert.strictEqual(r.land.cls, 'BLM');
  assert.strictEqual(r.answer, 'check');
  assert.match(r.headline, /built-up/);
  assert.match(r.reasons[0].text, /85%/);
  assert.strictEqual(v(39.15, -116.9, p).answer, 'yes');               // share 0
  assert.strictEqual(v(39.35, -116.9, p).answer, 'yes');               // share 0.5: checkerboard, under the threshold
  assert.strictEqual(v(39.25, -116.75, p).answer, 'no');               // private stays no, not softened to check
  // same share with no city or county land nearby (a ranch block, lower-case letter): still yes
  const ranch = makePack({ context: { builtup: Object.assign({}, context.builtup, { rows: ['a4', 'kra2', 'a4', 'a4'] }) } });
  assert.strictEqual(v(39.35, -116.7, ranch).answer, 'yes');
  const rules = { rules: [{ id: 'nv-built-up', applies: {}, answer: 'check', headline: 'Check first: built-up area', text: 'City bans apply.', cite: 'Local code' }] };
  const c = v(39.35, -116.7, p, rules);
  assert.strictEqual(c.reasons[0].ruleId, 'nv-built-up');
  assert.match(c.reasons[0].text, /85%.*City bans apply/);
  assert.strictEqual(v(39.35, -116.9, p, rules).answer, 'yes');        // the citation rule never applies by itself
  assert.strictEqual(v(39.35, -116.7).answer, 'yes');                  // no grid in the pack: no built-up check
});

test('F: tribal land is no away from a designated campground, even under a unit rule that says check', () => {
  const rules = { rules: [{ id: 'x-res', applies: { unit: 'Test Reservation' }, answer: 'check', headline: 'Check first: tribal permit', text: 't', cite: 'c' }] };
  const p = packWith([
    ovl({ kind: 'DEVELOPED_REC', name: 'Lake Campground (campground)', unit: 'Tribe', site: 'camp' }, -116.55, 39.7, -116.54, 39.71),
    ovl({ kind: 'SPECIAL_RULE', name: 'Other Reservation', unit: 'Other Reservation', cls: 'TRIBAL' }, -116.95, 39.3, -116.9, 39.35),
  ]);
  assert.strictEqual(v(39.8, -116.5, p, rules).answer, 'no');
  assert.strictEqual(v(39.705, -116.545, p, rules).answer, 'check');
  assert.strictEqual(v(39.8, -116.5, p).answer, 'no');
  // a reservation that the second source lays over land the first calls BLM: the tribal rule applies
  const o = v(39.33, -116.92, p);
  assert.strictEqual(o.answer, 'no');
  assert.strictEqual(o.reasons[0].ruleId, 'default-tribal');
});
