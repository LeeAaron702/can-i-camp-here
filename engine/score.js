#!/usr/bin/env node
// Scorer hook: node engine/score.js <points.json>
// points.json: [{id, lat, lon, expected:"yes"|"no"|"check", cat}]. Prints aggregate numbers only:
// never coordinates, ids or per-point results.
const path = require('path'), fs = require('fs');
const { verdict, loadPack, loadRules } = require('./verdict.js');
const file = process.argv[2];
if (!file) { console.error('usage: node engine/score.js <points.json> [packDir] [rulesFile]'); process.exit(2); }
const root = path.join(__dirname, '..');
const pack = loadPack(process.argv[3] || path.join(root, 'data', 'packs', 'nv'));
const rules = loadRules(process.argv[4] || path.join(root, 'rules', 'nv.json'));
let pts;
try { pts = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('could not read points file'); process.exit(2); }
if (!Array.isArray(pts)) pts = pts.points || [];
let total = 0, agree = 0, wrongYes = 0, wrongNo = 0, yesForCheck = 0, errors = 0;
const cats = {};
for (const p of pts) {
  let got;
  try { got = verdict(Number(p.lat), Number(p.lon), pack, rules).answer; } catch (e) { got = 'error'; errors++; }
  total++;
  const c = cats[p.cat || 'uncategorised'] || (cats[p.cat || 'uncategorised'] = { n: 0, ok: 0 });
  c.n++;
  if (got === p.expected) { agree++; c.ok++; }
  if (got === 'yes' && p.expected === 'no') wrongYes++;
  if (got === 'yes' && p.expected === 'check') yesForCheck++;
  if (got === 'no' && p.expected === 'yes') wrongNo++;
}
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : '0.0') + '%';
console.log(`total ${total}`);
console.log(`agreement ${pct(agree, total)} (${agree}/${total})`);
console.log(`wrong-yes ${wrongYes} (engine yes, expected no)`);
console.log(`wrong-no ${wrongNo} (engine no, expected yes)`);
console.log(`yes-where-check-expected ${yesForCheck}`);
if (errors) console.log(`engine errors ${errors}`);
console.log('by cat:');
for (const k of Object.keys(cats).sort()) console.log(`  ${k}: ${pct(cats[k].ok, cats[k].n)} (${cats[k].ok}/${cats[k].n})`);
console.log(`rules: ${rules ? 'rules file' : 'built-in defaults'}; pack built ${pack.meta.built}`);
