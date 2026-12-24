#!/usr/bin/env node
// Sanity check only (not a score): verdicts for well-known Nevada places.
const path = require('path');
const { verdict, loadPack, loadRules } = require('./verdict.js');
const root = path.join(__dirname, '..');
const pack = loadPack(path.join(root, 'data', 'packs', 'nv'));
const rules = loadRules(path.join(root, 'rules', 'nv.json'));
const places = [
  ['Black Rock Desert playa (BLM, NCA)', 40.8830, -119.0650],
  ['Open BLM desert east of Tonopah', 38.0700, -116.9000],
  ['Las Vegas Strip (private)', 36.1147, -115.1728],
  ['Great Basin NP, Wheeler Peak', 38.9858, -114.3139],
  ['Lake Mead NRA, Boulder Beach', 36.0370, -114.8010],
  ['Nevada National Security Site (DOE)', 37.0600, -116.0500],
  ['Nellis range / Area 51 (DOD)', 37.2400, -115.8100],
  ['Red Rock Canyon NCA scenic loop', 36.1460, -115.4300],
  ['Mt. Charleston Wilderness summit (USFS)', 36.2716, -115.6955],
  ['Lamoille Canyon, Ruby Mtns (USFS)', 40.6050, -115.3750],
  ['Desert NWR, Corn Creek', 36.4380, -115.3590],
  ['Pyramid Lake (Paiute tribal)', 40.0300, -119.5600],
  ['Valley of Fire State Park', 36.4300, -114.5130],
  ['Sheldon NWR', 41.8500, -119.3000],
  ['Gold Butte NM', 36.2800, -114.2000],
  ['Reno downtown (private)', 39.5296, -119.8138],
  ['Salt Lake City (outside coverage)', 40.7608, -111.8910],
];
const t0 = process.hrtime.bigint();
verdict(39, -117, pack, rules);                       // builds the grid index
const tIdx = Number(process.hrtime.bigint() - t0) / 1e6;
for (const [name, lat, lon] of places) {
  const v = verdict(lat, lon, pack, rules);
  console.log(`${v.answer.toUpperCase().padEnd(5)} ${name}\n      ${v.headline} | land ${v.land.cls}: ${v.land.name}` +
    (v.overlays.length ? ` | ${v.overlays.map(o => o.kind + ':' + o.name).join(', ')}` : '') +
    (v.nearestRoad ? ` | road ${v.nearestRoad.name} ${v.nearestRoad.meters} m` : '') +
    `\n      ${v.reasons[0] ? v.reasons[0].cite + ' [' + v.reasons[0].dataDate + ']' : ''}`);
}
const N = 20000, b = pack.meta.bbox; let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const t1 = process.hrtime.bigint(); const tally = { yes: 0, no: 0, check: 0 };
for (let i = 0; i < N; i++) tally[verdict(b[1] + rnd() * (b[3] - b[1]), b[0] + rnd() * (b[2] - b[0]), pack, rules).answer]++;
const ms = Number(process.hrtime.bigint() - t1) / 1e6 / N;
console.log(`\nrules: ${rules ? 'rules/nv.json' : 'built-in defaults'} | index build ${tIdx.toFixed(0)} ms | ${ms.toFixed(3)} ms per lookup over ${N} random points`, tally);
