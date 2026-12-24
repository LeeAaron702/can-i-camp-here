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

test('wilderness on BLM: yes, and the headline says on foot, no vehicles', () => {
  const r = v(39.075, -116.925);
  assert.strictEqual(r.answer, 'yes');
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
  assert.strictEqual(near.nearestRoad.dispersed, null);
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
