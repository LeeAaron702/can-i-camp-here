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
// Overlay kinds in the pack with no rule in the rules file (the engine's built-in default, or "check", applies).
const kinds = {};
for (const f of pack.overlays.features) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
const noRule = Object.keys(kinds).filter((k) => !rules.rules.some((r) => r.applies && r.applies.kind === k && !r.applies.unit));
console.log('\nOverlay kinds in the pack: ' + Object.keys(kinds).sort().map((k) => k + ' ' + kinds[k]).join(', '));
console.log('Overlay kinds with no kind rule in the rules file: ' + (noRule.length ? noRule.sort().join(', ') : 'none'));
const sites = {};
for (const f of pack.overlays.features) if (f.kind === 'DEVELOPED_REC') sites[f.site || '(no site field)'] = (sites[f.site || '(no site field)'] || 0) + 1;
console.log('Developed recreation overlays by site type: ' + Object.keys(sites).sort().map((k) => k + ' ' + sites[k]).join(', '));
// Named ACECs and recreation management areas that fall back to the generic kind rule.
const generic = (test) => {
  const out = {};
  for (const f of pack.overlays.features) {
    if (!test(f) || f.rule) continue;
    if (!unitRules.some((r) => (!r.applies.kind || r.applies.kind === f.kind) && _internals.unitMatches(_internals.unitNames(r), [f.name, f.unit]))) out[f.name + (f.unit && f.unit !== f.name && f.unit !== 'BLM' ? ' [unit: ' + f.unit + ']' : '')] = 1;
  }
  return Object.keys(out).sort();
};
const acecs = generic((f) => f.kind === 'ACEC'), recs = generic((f) => f.rec === 'srma');
console.log('\nACECs with no unit rule (generic ACEC rule applies): ' + acecs.length);
console.log('Recreation management areas with no unit rule (generic SPECIAL_RULE applies): ' + recs.length);
if (process.argv.includes('--list')) console.log('ACEC:\n  ' + acecs.join('\n  ') + '\nRecreation areas:\n  ' + recs.join('\n  '));
const bu = pack.context && pack.context.builtup;
console.log(bu ? `Built-up grid: threshold ${bu.threshold}, ${(100 * bu.blm_share_flagged).toFixed(3)}% of BLM cells flagged; rule nv-built-up ${rules.rules.some((r) => r.id === 'nv-built-up') ? 'present' : 'MISSING from the rules file (engine uses its own note)'}`
  : 'Built-up grid: context.json is not in this pack.');
// Rules with outside_listed_sites, and whether any listed camping site lies in the pack at all.
const outs = rules.rules.filter((r) => r.outside_listed_sites);
console.log('Rules with outside_listed_sites: ' + (outs.length ? outs.map((r) => r.id + '=' + r.outside_listed_sites).join(', ') : 'none'));
// Named park, refuge, military and state units in the pack that fall back to their class rule.
const seen = {};
for (const f of pack.ownership.features) {
  if (!/^(NPS|FWS|STATE_PARK|STATE_WILDLIFE|DOD|DOE|TRIBAL)$/.test(f.cls) || f.src !== 'padus_units') continue;
  if (!unitRules.some((r) => _internals.unitMatches(_internals.unitNames(r), [f.name]))) seen[f.cls + ': ' + f.name] = 1;
}
console.log('\nNamed units with no unit rule (class rule applies): ' + Object.keys(seen).length);
if (process.argv.includes('--list')) console.log(Object.keys(seen).sort().join('\n'));
