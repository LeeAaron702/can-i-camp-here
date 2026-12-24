#!/usr/bin/env node
/* Writes engine/fixtures/parity.json: seeded random Nevada points with this engine's
 * answers. Any other host for the engine (the iPhone app's JavaScriptCore, for one)
 * must give the same answers for every point. These are not test labels: they say
 * what the engine answers, not what is true on the ground.
 * Usage: node engine/make_parity.js [count=1000] [seed=20261224]
 */
const path = require('path'), fs = require('fs');
const { verdict, loadPack, loadRules } = require('./verdict.js');
const root = path.join(__dirname, '..');
const pack = loadPack(path.join(root, 'data', 'packs', 'nv'));
const rules = loadRules(path.join(root, 'rules', 'nv.json'));
const count = Number(process.argv[2] || 1000);
let s = Number(process.argv[3] || 20261224) >>> 0;
function rnd() { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }
const b = pack.meta.bbox; // [minLon, minLat, maxLon, maxLat]
const now = '2026-07-01T12:00:00Z';
const out = [];
for (let i = 0; i < count; i++) {
  const lon = +(b[0] + rnd() * (b[2] - b[0])).toFixed(5), lat = +(b[1] + rnd() * (b[3] - b[1])).toFixed(5);
  const v = verdict(lat, lon, pack, rules, new Date(now));
  out.push({ lat, lon, answer: v.answer, land: v.land && v.land.cls, rules: (v.reasons || []).map(r => r.ruleId) });
}
const dir = path.join(__dirname, 'fixtures');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'parity.json'), JSON.stringify({ now, packBuilt: pack.meta.built, count, points: out }));
const tally = out.reduce((t, p) => (t[p.answer] = (t[p.answer] || 0) + 1, t), {});
console.log('wrote', out.length, 'points', JSON.stringify(tally));
