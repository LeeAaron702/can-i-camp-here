#!/usr/bin/env node
// Unit-rule coverage: for every unit rule in rules/<st>.json, how many pack features it fires on
// (by name or alias, or by the feature's own rule id). A unit rule with zero features never fires.
//   node engine/coverage.js [packDir] [rulesFile]
const path = require('path');
const { loadPack, loadRules, _internals } = require('./verdict.js');
const root = path.join(__dirname, '..');
const args = process.argv.slice(2).filter((a) => a !== '--list');
const pack = loadPack(args[0] || path.join(root, 'data', 'packs', 'nv'));
const rules = loadRules(args[1] || path.join(root, 'rules', 'nv.json'));
const unitRules = rules.rules.filter((r) => r.applies && r.applies.unit);
let zero = [];
console.log('answer own  ovl  rule id                              unit');
for (const r of unitRules) {
  const names = _internals.unitNames(r), a = r.applies;
  const own = pack.ownership.features.filter((f) => (!a.cls || a.cls === f.cls) && _internals.unitMatches(names, [f.name])).length;
  const ovl = pack.overlays.features.filter((f) => f.rule === r.id || ((!a.kind || a.kind === f.kind) && _internals.unitMatches(names, [f.name, f.unit]))).length;
  if (!own && !ovl) zero.push(r.id);
  console.log(`${r.answer.padEnd(6)} ${String(own).padStart(4)} ${String(ovl).padStart(4)}  ${r.id.padEnd(36)} ${a.unit}`);
}
console.log(`\n${unitRules.length - zero.length} of ${unitRules.length} unit rules match pack geometry.`);
if (zero.length) console.log('No geometry: ' + zero.join(', '));
// Named park, refuge, military and state units in the pack that fall back to their class rule.
const seen = {};
for (const f of pack.ownership.features) {
  if (!/^(NPS|FWS|STATE_PARK|STATE_WILDLIFE|DOD|DOE|TRIBAL)$/.test(f.cls) || f.src !== 'padus_units') continue;
  if (!unitRules.some((r) => _internals.unitMatches(_internals.unitNames(r), [f.name]))) seen[f.cls + ': ' + f.name] = 1;
}
console.log('\nNamed units with no unit rule (class rule applies): ' + Object.keys(seen).length);
if (process.argv.includes('--list')) console.log(Object.keys(seen).sort().join('\n'));
