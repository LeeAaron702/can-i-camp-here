#!/usr/bin/env node
/* Writes the STUB pack and rules: made-up shapes for layout work only. Run: node web/dev-stub/make-pack.js */
'use strict';
var fs = require('fs'), path = require('path');
var out = path.join(__dirname, 'pack');
fs.mkdirSync(out, { recursive: true });
function box(w, s, e, n) { return [[w, s], [e, s], [e, n], [w, n], [w, s]]; }
function bboxOf(rings) {
  var b = [180, 90, -180, -90];
  rings.forEach(function (r) { r.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); });
  return b;
}
function own(cls, name, rings) { return { cls: cls, name: name, src: 'stub', bbox: bboxOf(rings), rings: rings }; }
function ovl(kind, name, unit, rings) { return { kind: kind, name: name, unit: unit, src: 'stub', bbox: bboxOf(rings), rings: rings }; }
var outline = [[-120, 42], [-114.04, 42], [-114.05, 36.19], [-114.4, 36.14], [-114.74, 36.02], [-114.63, 35.0], [-120, 39], [-120, 42]];
var inset = [[-119.85, 41.9], [-114.2, 41.9], [-114.2, 36.6], [-114.95, 36.5], [-115.0, 35.4], [-114.9, 35.35], [-119.85, 39.05], [-119.85, 41.9]];
var mead = [[-114.9, 36.35], [-114.4, 36.5], [-114.1, 36.3], [-114.45, 36.1], [-114.72, 36.0], [-114.66, 35.6], [-114.85, 35.6], [-114.9, 36.0], [-114.9, 36.35]];
var ownership = { features: [
  own('BLM', 'Demo BLM district', [inset]),
  own('USFS', 'Demo national forest (Spring Mountains)', [box(-115.95, 35.95, -115.45, 36.45)]),
  own('USFS', 'Demo national forest (central)', [box(-117.4, 38.6, -116.9, 39.6)]),
  own('USFS', 'Demo national forest (north-east)', [box(-115.7, 40.2, -115.2, 41.0)]),
  own('DOD', 'Demo military range', [box(-116.9, 37.2, -115.3, 37.9)]),
  own('DOE', 'Demo energy site', [box(-116.55, 36.65, -115.9, 37.2)]),
  own('FWS', 'Demo wildlife refuge', [box(-115.5, 36.4, -114.95, 37.1)]),
  own('NPS', 'Demo Lake Mead area', [mead]),
  own('WATER', 'Demo lake', [[[-114.78, 36.03], [-114.72, 36.02], [-114.6, 36.1], [-114.4, 36.15], [-114.35, 36.3], [-114.45, 36.35], [-114.55, 36.2], [-114.75, 36.12], [-114.78, 36.03]]]),
  own('PRIVATE', 'Demo city (Las Vegas valley)', [box(-115.35, 35.95, -114.95, 36.35)]),
  own('LOCAL', 'Demo county park', [box(-115.12, 36.2, -115.02, 36.3)]),
  own('PRIVATE', 'Demo city (Reno)', [box(-119.95, 39.3, -119.6, 39.7)]),
  own('TRIBAL', 'Demo tribal land', [box(-119.7, 39.8, -119.3, 40.3)]),
  own('WATER', 'Demo desert lake', [box(-119.62, 39.9, -119.45, 40.2)]),
  own('STATE_PARK', 'Demo state park', [box(-114.62, 36.55, -114.42, 36.7)]),
  own('STATE', 'Demo state trust land', [box(-117.9, 40.2, -117.6, 40.5)]),
  own('STATE_WILDLIFE', 'Demo wildlife management area', [box(-119.2, 38.85, -118.95, 39.05)]),
  own('BOR', 'Demo reclamation land', [box(-118.9, 39.35, -118.6, 39.6)]),
  own('OTHER_FED', 'Demo other federal land', [box(-116.2, 40.55, -116.0, 40.7)])
] };
var overlays = { features: [
  ovl('NCA', 'Demo Red Rock Canyon NCA', 'Red Rock Canyon NCA', [box(-115.53, 36.0, -115.38, 36.3)]),
  ovl('NRA', 'Demo Lake Mead NRA', 'Lake Mead NRA', [mead]),
  ovl('WILDERNESS', 'Demo wilderness', 'Demo wilderness', [box(-117.3, 38.7, -117.05, 39.0)]),
  ovl('CLOSURE', 'Demo fire closure', 'Demo fire closure', [box(-115.5, 40.4, -115.3, 40.7)])
] };
function road(name, id, dispersed, seasonal, line) { return { name: name, id: id, dispersed: dispersed, seasonal: seasonal, bbox: bboxOf([line]), line: line }; }
var roads = { features: [
  road('Demo Lovell Canyon Rd', '537', 'DISPERSED CAMPING ALLOWED WITHIN 150 FEET', 'yearlong', [[-115.565, 36.02], [-115.572, 36.06], [-115.5785, 36.09], [-115.585, 36.13], [-115.6, 36.18]]),
  road('Demo spur 537A', '537A', null, 'seasonal', [[-115.5785, 36.09], [-115.62, 36.1], [-115.66, 36.085]]),
  road('Demo ridge road', '017', 'NO DISPERSED CAMPING', 'yearlong', [[-117.3, 38.65], [-117.2, 38.9], [-117.1, 39.3], [-117.0, 39.55]])
] };
var meta = { state: 'NV', stub: true, bbox: [-120, 35, -114.04, 42], built: '2026-12-24', sources: [{ id: 'stub', name: 'Made-up shapes for layout work', url: '', date: '2026-12-24' }], coverage: [outline] };
function rule(id, applies, answer, headline, text, stay) {
  return { id: id, applies: applies, answer: answer, headline: headline, text: 'Demo rule, not real: ' + text, cite: 'Demo citation (made up)', source_url: 'https://example.com/demo-rule', checked: '2026-12-24', stay: stay || null };
}
var S14 = { days: 14, window_days: 28, move_miles: 25 };
var rules = { stub: true, rules: [
  rule('demo-blm', { cls: 'BLM' }, 'yes', 'Dispersed camping is generally allowed on this public land', 'camping outside developed sites is allowed for a limited stay.', S14),
  rule('demo-usfs', { cls: 'USFS' }, 'yes', 'Dispersed camping is generally allowed in this national forest', 'camp along roads the motor vehicle use map shows as open to dispersed camping.', { days: 14, window_days: 30, move_miles: 5 }),
  rule('demo-nps', { cls: 'NPS' }, 'check', 'Park Service land: camping only where the park says', 'camping is limited to campgrounds and marked backcountry sites.'),
  rule('demo-fws', { cls: 'FWS' }, 'check', 'Wildlife refuge: ask the refuge first', 'each refuge sets its own camping rules.'),
  rule('demo-dod', { cls: 'DOD' }, 'no', 'Military land: no public camping', 'the public may not enter or camp.'),
  rule('demo-doe', { cls: 'DOE' }, 'no', 'Energy department land: no public camping', 'the public may not enter or camp.'),
  rule('demo-tribal', { cls: 'TRIBAL' }, 'no', 'Tribal land: no camping without the tribe\'s permit', 'a tribal permit is needed.'),
  rule('demo-private', { cls: 'PRIVATE' }, 'no', 'Private or unknown land: not without the owner\'s say-so', 'no public right to camp.'),
  rule('demo-local', { cls: 'LOCAL' }, 'no', 'City or county land: no camping', 'local codes ban overnight camping.'),
  rule('demo-state', { cls: 'STATE' }, 'check', 'State land: check with the state lands office', 'rules differ by parcel.'),
  rule('demo-state-park', { cls: 'STATE_PARK' }, 'check', 'State park: campgrounds only', 'camping is allowed only in the park campground.'),
  rule('demo-state-wildlife', { cls: 'STATE_WILDLIFE' }, 'check', 'Wildlife area: check posted rules', 'camping rules are posted for each area.'),
  rule('demo-bor', { cls: 'BOR' }, 'check', 'Reclamation land: check first', 'camping is allowed only where signed.'),
  rule('demo-other-fed', { cls: 'OTHER_FED' }, 'check', 'Federal land with no rule on file', 'no rule is on file.'),
  rule('demo-water', { cls: 'WATER' }, 'no', 'That is water', 'no camping on open water.'),
  rule('demo-redrock', { unit: 'Red Rock Canyon NCA' }, 'no', 'Inside a conservation area: camp only in the developed campground', 'dispersed camping is closed in the core area.'),
  rule('demo-nra', { kind: 'NRA' }, 'check', 'National recreation area: marked sites only', 'camp only where the recreation area marks it.'),
  rule('demo-wilderness', { kind: 'WILDERNESS' }, 'check', 'Wilderness: on foot only, check local limits', 'no vehicles; group and site limits may apply.', S14),
  rule('demo-closure', { kind: 'CLOSURE' }, 'no', 'Closed area', 'a closure order is in force.')
] };
function w(name, obj) { fs.writeFileSync(path.join(out, name), JSON.stringify(obj)); }
w('meta.json', meta); w('ownership.json', ownership); w('overlays.json', overlays); w('roads.json', roads);
fs.writeFileSync(path.join(__dirname, 'rules.json'), JSON.stringify(rules, null, 1));
console.log('stub pack written to', out);
