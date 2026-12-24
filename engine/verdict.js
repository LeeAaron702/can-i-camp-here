/*
 * Can I Camp Here: verdict engine.
 * Plain JS, no dependencies. Node: require('./verdict.js'). Browser: globalThis.CampVerdict.
 *
 *   verdict(lat, lon, pack, rules, now) -> {answer, headline, land, overlays, reasons, stay, nearestRoad}
 *   loadPack(dir)  (Node only)  loadRules(file)  (Node only)
 *
 * Safety order: no beats check beats yes. Missing, old or conflicting data answers "check".
 * Private, tribal, military, DOE and unknown land is never "yes".
 */
(function (root) {
  'use strict';

  var CELL = 0.05;            // grid index cell, degrees
  var BORDER_M = 30;          // "you are on a boundary" distance
  var ROAD_M = 300;           // nearest motor-vehicle-use-map road search radius
  var STALE_DAYS = 548;       // pack older than this: a yes becomes check
  var RANK = { yes: 0, check: 1, no: 2 };
  var NEVER_YES = { PRIVATE: 1, TRIBAL: 1, DOD: 1, DOE: 1, UNKNOWN: 1, WATER: 1 };
  // A yes needs positive evidence: land of a class that has a general dispersed-camping rule.
  var OPEN = { BLM: 1, USFS: 1 };
  // Developed recreation overlays carry a `site` field (camp, dispersed, trailhead, day_use, other).
  // A dispersed camping area or a plain trailhead does not downgrade a yes; a day-use site is a no;
  // everything else (and a feature with no site field) caps at "check": marked sites only.
  var SITE_OPEN = { dispersed: 1, trailhead: 1 };
  // What counts as "one of its sites" inside a designated-sites-only unit (rule.outside_listed_sites).
  var SITE_LISTED = { camp: 1, dispersed: 1 };

  var BLM_URL = 'https://www.ecfr.gov/current/title-43/section-8365.1-2';
  var FS_URL = 'https://www.ecfr.gov/current/title-36/part-261';
  var D = '2026-12-24';

  // Built-in rule set, same shape as rules/<st>.json. The rules file overrides these.
  var DEFAULT_RULES = { rules: [
    { id: 'default-blm', applies: { cls: 'BLM' }, answer: 'yes',
      headline: 'Yes: BLM public land, dispersed camping allowed',
      text: 'Dispersed camping is allowed on BLM public land unless posted or closed. Stay limit: 14 days in any 28-day period, then move at least 25 miles. Camp on already-used sites and stay off closed areas.',
      cite: '43 CFR 8365.1-2; 43 CFR 8365.1-6 (BLM Nevada supplementary rules)', source_url: BLM_URL, checked: D,
      stay: { days: 14, window_days: 28, move_miles: 25 } },
    { id: 'default-usfs', applies: { cls: 'USFS' }, answer: 'check',
      headline: 'Check first: national forest land',
      text: 'Dispersed camping is generally allowed on national forest land, but each forest sets its own stay limit (commonly 14 or 16 days) and closes some areas by forest order. No rule for this unit is loaded: check the forest orders and the motor vehicle use map before you set up.',
      cite: '36 CFR 261.58 (occupancy and use orders); 36 CFR 261.13 (motor vehicle use)', source_url: FS_URL, checked: D,
      stay: { days: 14, window_days: 30, move_miles: null } },
    { id: 'default-nps', applies: { cls: 'NPS' }, answer: 'no',
      headline: 'No: National Park Service land, designated sites only',
      text: 'Camping in National Park Service units is allowed only in designated campgrounds or sites, or with a backcountry permit where the park issues one. You cannot camp at an arbitrary spot.',
      cite: '36 CFR 2.10(a), (b)(10)', source_url: 'https://www.ecfr.gov/current/title-36/section-2.10', checked: D, stay: null },
    { id: 'default-fws', applies: { cls: 'FWS' }, answer: 'check',
      headline: 'Check first: national wildlife refuge',
      text: 'National wildlife refuges are closed to camping unless the refuge has specifically opened an area to it. Check this refuge\'s rules.',
      cite: '50 CFR 26.31; 50 CFR 25.21', source_url: 'https://www.ecfr.gov/current/title-50/section-26.31', checked: D, stay: null },
    { id: 'default-dod', applies: { cls: 'DOD' }, answer: 'no',
      headline: 'No: military land',
      text: 'This is Department of Defense land. Entry without authorization is a federal offense; no public camping.',
      cite: '18 U.S.C. 1382', source_url: 'https://www.govinfo.gov/link/uscode/18/1382', checked: D, stay: null },
    { id: 'default-doe', applies: { cls: 'DOE' }, answer: 'no',
      headline: 'No: Department of Energy land',
      text: 'This is Department of Energy land (in Nevada, the Nevada National Security Site and related areas). Closed to the public.',
      cite: '42 U.S.C. 2278a; 10 CFR Part 860', source_url: 'https://www.ecfr.gov/current/title-10/part-860', checked: D, stay: null },
    { id: 'default-bor', applies: { cls: 'BOR' }, answer: 'check',
      headline: 'Check first: Bureau of Reclamation land',
      text: 'Camping on Reclamation land is allowed only where not closed or posted, up to 14 days in any 30-day period, and much Reclamation land is managed by a partner with its own rules. Check with the managing office.',
      cite: '43 CFR 423.33', source_url: 'https://www.ecfr.gov/current/title-43/section-423.33', checked: D,
      stay: { days: 14, window_days: 30, move_miles: null } },
    { id: 'default-other-fed', applies: { cls: 'OTHER_FED' }, answer: 'check',
      headline: 'Check first: other federal land',
      text: 'Federal land managed by an agency with no general dispersed-camping rule. Check with the managing agency.',
      cite: 'No general rule', source_url: '', checked: D, stay: null },
    { id: 'default-state', applies: { cls: 'STATE' }, answer: 'check',
      headline: 'Check first: State of Nevada land',
      text: 'State land (state park, wildlife management area or other state holding). State parks allow camping in designated campgrounds only; other state land has its own rules. Check with the managing agency.',
      cite: 'NAC 407.130 (state parks); NAC 504 (wildlife management areas)', source_url: 'https://www.leg.state.nv.us/nac/NAC-407.html', checked: D, stay: null },
    { id: 'default-state-park', applies: { cls: 'STATE_PARK' }, answer: 'check',
      headline: 'Check first: state park, designated campgrounds only',
      text: 'Nevada state parks allow camping only in designated campgrounds or sites, with a fee.',
      cite: 'NAC 407.130', source_url: 'https://www.leg.state.nv.us/nac/NAC-407.html', checked: D, stay: null },
    { id: 'default-state-wildlife', applies: { cls: 'STATE_WILDLIFE' }, answer: 'check',
      headline: 'Check first: state wildlife management area',
      text: 'Camping on Nevada wildlife management areas is limited to designated areas and seasons. Check the area\'s rules.',
      cite: 'NAC 504.135 to 504.170', source_url: 'https://www.leg.state.nv.us/nac/NAC-504.html', checked: D, stay: null },
    { id: 'default-tribal', applies: { cls: 'TRIBAL' }, answer: 'no',
      headline: 'No: tribal land',
      text: 'This is tribal (reservation or trust) land. No camping without the tribe\'s permission or permit.',
      cite: '25 CFR Part 11; tribal code', source_url: '', checked: D, stay: null },
    { id: 'default-local', applies: { cls: 'LOCAL' }, answer: 'check',
      headline: 'Check first: city or county land',
      text: 'Local government land. Camping is usually limited to designated campgrounds; check the local ordinance.',
      cite: 'Local ordinance', source_url: '', checked: D, stay: null },
    { id: 'default-private', applies: { cls: 'PRIVATE' }, answer: 'no',
      headline: 'No: private or unknown ownership',
      text: 'The ownership data shows this as private land or does not show a public owner. You need the landowner\'s permission to camp.',
      cite: 'NRS 207.200 (trespass)', source_url: 'https://www.leg.state.nv.us/nrs/NRS-207.html#NRS207Sec200', checked: D, stay: null },
    { id: 'default-water', applies: { cls: 'WATER' }, answer: 'no',
      headline: 'No: open water', text: 'This point is on water.', cite: '', source_url: '', checked: D, stay: null },

    { id: 'default-wilderness', applies: { kind: 'WILDERNESS' }, answer: 'yes',
      headline: 'On foot only: designated wilderness, no vehicles',
      text: 'Designated wilderness: camping is allowed on foot or horseback, but no motor vehicles, bicycles or other mechanical transport. You cannot drive or ride to a campsite here.',
      cite: 'Wilderness Act, 16 U.S.C. 1133(c); 43 CFR 6302.20; 36 CFR 261.18', source_url: 'https://www.ecfr.gov/current/title-43/section-6302.20', checked: D, stay: null },
    { id: 'default-wsa', applies: { kind: 'WSA' }, answer: 'yes',
      headline: 'Wilderness study area: vehicles on existing routes only',
      text: 'Wilderness study area: camping is allowed, but vehicles must stay on existing primitive routes and you may not create new disturbance. Camp on foot or right beside an existing route.',
      cite: 'FLPMA sec. 603(c), 43 U.S.C. 1782(c); BLM Manual 6330', source_url: 'https://www.govinfo.gov/link/uscode/43/1782', checked: D, stay: null },
    { id: 'default-nca', applies: { kind: 'NCA' }, answer: 'check',
      headline: 'Check first: national conservation area',
      text: 'National conservation areas have their own management plan; several restrict camping to designated sites or zones. Check this area\'s rules.',
      cite: 'Area management plan; 43 CFR 8365.1-6', source_url: BLM_URL, checked: D, stay: null },
    { id: 'default-nm', applies: { kind: 'NM' }, answer: 'check',
      headline: 'Check first: national monument',
      text: 'National monuments have their own management plan and may limit camping to designated or previously used sites. Check this monument\'s rules.',
      cite: 'Monument proclamation and management plan', source_url: '', checked: D, stay: null },
    { id: 'default-nra', applies: { kind: 'NRA' }, answer: 'check',
      headline: 'Check first: national recreation area',
      text: 'National recreation areas often limit camping to campgrounds or designated dispersed sites. Check this area\'s rules.',
      cite: 'Area order or management plan', source_url: '', checked: D, stay: null },
    { id: 'default-acec', applies: { kind: 'ACEC' }, answer: 'check',
      headline: 'Check first: area of critical environmental concern',
      text: 'Areas of critical environmental concern carry special management that can restrict camping or vehicles. Check with the BLM field office.',
      cite: '43 CFR 1610.7-2; resource management plan', source_url: 'https://www.ecfr.gov/current/title-43/section-1610.7-2', checked: D, stay: null },
    { id: 'default-np-unit', applies: { kind: 'NP_UNIT' }, answer: 'no',
      headline: 'No: National Park Service unit, designated sites only',
      text: 'Camping in National Park Service units is allowed only in designated campgrounds or sites, or with a backcountry permit where the park issues one.',
      cite: '36 CFR 2.10(a), (b)(10)', source_url: 'https://www.ecfr.gov/current/title-36/section-2.10', checked: D, stay: null },
    { id: 'default-refuge', applies: { kind: 'REFUGE' }, answer: 'check',
      headline: 'Check first: national wildlife refuge',
      text: 'National wildlife refuges are closed to camping unless the refuge has specifically opened an area to it.',
      cite: '50 CFR 26.31; 50 CFR 25.21', source_url: 'https://www.ecfr.gov/current/title-50/section-26.31', checked: D, stay: null },
    { id: 'default-state-park-overlay', applies: { kind: 'STATE_PARK' }, answer: 'check',
      headline: 'Check first: state park, designated campgrounds only',
      text: 'Nevada state parks allow camping only in designated campgrounds or sites, with a fee.',
      cite: 'NAC 407.130', source_url: 'https://www.leg.state.nv.us/nac/NAC-407.html', checked: D, stay: null },
    { id: 'default-closure', applies: { kind: 'CLOSURE' }, answer: 'no',
      headline: 'No: closed area', text: 'This area is closed by order of the managing agency.',
      cite: 'Closure order (43 CFR 8364.1 or 36 CFR 261.50)', source_url: '', checked: D, stay: null },
    { id: 'default-no-camp', applies: { kind: 'NO_CAMP' }, answer: 'no',
      headline: 'No: camping prohibited here', text: 'Camping is prohibited in this area by order of the managing agency.',
      cite: 'Agency order', source_url: '', checked: D, stay: null },
    { id: 'default-developed-rec', applies: { kind: 'DEVELOPED_REC' }, answer: 'check',
      headline: 'Check first: developed recreation site',
      text: 'You are at or next to a developed recreation site. Camping here is limited to designated sites, often with a fee and a shorter stay limit; day-use sites do not allow camping at all.',
      cite: '43 CFR 8365.2-3; 36 CFR 261.16', source_url: 'https://www.ecfr.gov/current/title-43/section-8365.2-3', checked: D, stay: null },
    { id: 'default-special-rule', applies: { kind: 'SPECIAL_RULE' }, answer: 'check',
      headline: 'Check first: special management area',
      text: 'This area has special management rules that may restrict camping. Check with the managing office.',
      cite: 'Area order or management plan', source_url: '', checked: D, stay: null }
  ] };

  // ---------- geometry ----------

  function inRings(lon, lat, rings) {           // even-odd over all rings: holes and multi-part work
    var inside = false;
    for (var r = 0; r < rings.length; r++) {
      var ring = rings[r];
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var yi = ring[i][1], yj = ring[j][1];
        if ((yi > lat) !== (yj > lat)) {
          var xi = ring[i][0], xj = ring[j][0];
          if (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
        }
      }
    }
    return inside;
  }

  function inBbox(lon, lat, b) { return lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]; }

  function metersPerDeg(lat) {
    return { x: 111320 * Math.cos(lat * Math.PI / 180), y: 110574 };
  }

  function distToLineM(lon, lat, line) {        // local flat-earth metres; fine below a few km
    var m = metersPerDeg(lat), best = Infinity;
    for (var i = 0; i < line.length - 1; i++) {
      var ax = (line[i][0] - lon) * m.x, ay = (line[i][1] - lat) * m.y;
      var bx = (line[i + 1][0] - lon) * m.x, by = (line[i + 1][1] - lat) * m.y;
      var dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      var t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      var px = ax + t * dx, py = ay + t * dy, d = px * px + py * py;
      if (d < best) best = d;
    }
    if (line.length === 1) {
      var ex = (line[0][0] - lon) * m.x, ey = (line[0][1] - lat) * m.y;
      best = ex * ex + ey * ey;
    }
    return Math.sqrt(best);
  }

  // ---------- grid index (built once per layer, cached on the layer object) ----------

  function gridIndex(layer, padDeg) {
    if (!layer || !layer.features) return null;
    if (layer.__grid) return layer.__grid;
    var cells = new Map(), feats = layer.features, pad = padDeg || 0;
    for (var i = 0; i < feats.length; i++) {
      var b = feats[i].bbox;
      if (!b) continue;
      var x0 = Math.floor((b[0] - pad) / CELL), x1 = Math.floor((b[2] + pad) / CELL);
      var y0 = Math.floor((b[1] - pad) / CELL), y1 = Math.floor((b[3] + pad) / CELL);
      for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) {
        var k = x * 100003 + y, a = cells.get(k);
        if (a) a.push(i); else cells.set(k, [i]);
      }
    }
    Object.defineProperty(layer, '__grid', { value: cells, enumerable: false, configurable: true });
    return cells;
  }

  function candidates(layer, lon, lat, padDeg) {
    var g = gridIndex(layer, padDeg);
    if (!g) return [];
    return g.get(Math.floor(lon / CELL) * 100003 + Math.floor(lat / CELL)) || [];
  }

  function polysAt(layer, lon, lat) {
    var out = [], idx = candidates(layer, lon, lat, 0);
    for (var i = 0; i < idx.length; i++) {
      var f = layer.features[idx[i]];
      if (inBbox(lon, lat, f.bbox) && inRings(lon, lat, f.rings)) out.push(f);
    }
    return out;
  }

  function nearestRoad(pack, lon, lat) {
    var layer = pack.roads;
    if (!layer || !layer.features) return null;
    var pad = ROAD_M / 85000;                    // generous: metres to degrees of longitude at 42N
    var idx = candidates(layer, lon, lat, pad), best = null, bestD = ROAD_M;
    for (var i = 0; i < idx.length; i++) {
      var f = layer.features[idx[i]], b = f.bbox;
      if (lon < b[0] - pad || lon > b[2] + pad || lat < b[1] - pad || lat > b[3] + pad) continue;
      var d = distToLineM(lon, lat, f.line);
      if (d <= bestD) { bestD = d; best = f; }
    }
    if (!best) return null;
    // No "dispersed" value: the published motor vehicle use map data has no such field.
    return { name: best.name || best.id || 'unnamed road', id: best.id || null,
      seasonal: best.seasonal || null, dates: best.dates || null, symbol: best.symbol || null,
      meters: Math.round(bestD) };
  }

  // ---------- rules ----------

  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

  // Exact match on the normalised name (also without a trailing "(...)"): never a substring,
  // so "High Rock Canyon" does not capture the whole "Black Rock Desert-High Rock Canyon ..." area.
  // ruleUnit may be one name or a list (the rule's unit and its aliases).
  function unitMatches(ruleUnit, names) {
    var us = (Array.isArray(ruleUnit) ? ruleUnit : [ruleUnit]).map(norm).filter(Boolean);
    if (!us.length) return false;
    for (var i = 0; i < names.length; i++) {
      if (!names[i]) continue;
      var a = norm(names[i]), b = norm(String(names[i]).replace(/\s*\([^)]*\)\s*$/, ''));
      for (var k = 0; k < us.length; k++) if (a === us[k] || b === us[k]) return true;
    }
    return false;
  }

  function unitNames(rule) {
    var a = rule.applies || {}, al = rule.aliases || a.aliases || [];
    return [a.unit].concat(Array.isArray(al) ? al : [al]);
  }

  function ruleKey(r) {
    var a = r.applies || {};
    return a.unit ? 'unit:' + norm(a.unit) : a.kind ? 'kind:' + a.kind + (a.site ? ':' + a.site : '') : a.cls ? 'cls:' + a.cls : 'id:' + r.id;
  }

  // The rules file overrides the built-in defaults key by key (same class, kind or unit).
  function mergeRules(rules) {
    var cached = rules && rules.__merged;
    if (cached) return cached;
    var file = (rules && rules.rules) || [], seen = {}, out = [];
    for (var i = 0; i < file.length; i++) { seen[ruleKey(file[i])] = 1; out.push(file[i]); }
    for (var j = 0; j < DEFAULT_RULES.rules.length; j++) {
      if (!seen[ruleKey(DEFAULT_RULES.rules[j])]) out.push(DEFAULT_RULES.rules[j]);
    }
    if (rules && typeof rules === 'object') {
      Object.defineProperty(rules, '__merged', { value: out, enumerable: false, configurable: true });
    }
    return out;
  }

  function strictest(list) {
    var best = null;
    for (var i = 0; i < list.length; i++) {
      if (RANK[list[i].answer] === undefined) continue;
      if (!best || RANK[list[i].answer] > RANK[best.answer]) best = list[i];
    }
    return best;
  }

  function pick(all, test) { var o = []; for (var i = 0; i < all.length; i++) if (test(all[i].applies || {}, all[i])) o.push(all[i]); return o; }

  // Rule for one piece of land or one overlay: a unit rule beats the class or kind rule.
  // A kind rule may be narrowed to one site type (applies: {kind: 'DEVELOPED_REC', site: 'day_use'});
  // it then beats the plain kind rule for that site type and never applies to another.
  function ruleFor(all, key, value, names, ruleId, site) {
    if (ruleId) { var byId = pick(all, function (a, r) { return r.id === ruleId; }); if (byId.length) return { rule: strictest(byId), unit: true }; }
    var units = pick(all, function (a, r) { return a.unit && unitMatches(unitNames(r), names) && (!a[key] || a[key] === value); });
    if (units.length) return { rule: strictest(units), unit: true };
    if (site) {
      var bySite = pick(all, function (a) { return !a.unit && a[key] === value && a.site === site; });
      if (bySite.length) return { rule: strictest(bySite), unit: false, site: true };
    }
    var gen = pick(all, function (a) { return !a.unit && a[key] === value && !a.site; });
    return { rule: strictest(gen), unit: false };
  }

  function ruleById(all, id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }

  // ---------- built-up context (context.json) ----------

  // Share (0..1) of private + local-government land within about 1.5 km, from the pack's grid; null when
  // the pack has no grid. Rows are run-length coded: a letter per level, then the run length if over 1.
  // A capital letter means city or county land lies within the same distance (a town, not a ranch).
  function builtUp(pack, lon, lat) {
    var c = pack.context || (pack.meta && pack.meta.context), b = c && c.builtup;
    if (!b || !b.rows || !b.dx || !b.dy) return null;
    var i = Math.floor((lon - b.w) / b.dx), j = Math.floor((lat - b.s) / b.dy);
    if (i < 0 || j < 0 || i >= b.nx || j >= b.rows.length) return { share: 0, town: false, threshold: b.threshold, radius_m: b.radius_m };
    var row = b.rows[j], x = 0, level = 0, town = false, re = /([a-zA-Z])(\d*)/g, m;
    while ((m = re.exec(row))) {
      x += m[2] ? +m[2] : 1;
      if (i < x) { var c = m[1].charCodeAt(0); town = c < 97; level = c - (town ? 65 : 97); break; }
    }
    return { share: level / (b.levels || 20), town: town, threshold: b.threshold, radius_m: b.radius_m || 1500, src: b.src };
  }

  // ---------- land lookup ----------

  function landAt(pack, lon, lat) {
    var hits = polysAt(pack.ownership, lon, lat);
    if (!hits.length) return { cls: 'PRIVATE', name: 'Private or unknown (no public owner on record)', src: null, unknown: true, all: [] };
    var top = hits[0];
    for (var i = 0; i < hits.length; i++) if (hits[i].cls === 'WATER') { top = hits[i]; hits = [top]; break; }   // water is mapped on top of its owner
    return { cls: top.cls, name: top.name || top.cls, src: top.src || null, unknown: false, all: hits };
  }

  function landAnswer(all, land) {
    // Overlapping ownership polygons that disagree: take the strictest.
    var worst = null;
    var list = land.all.length ? land.all : [land];
    for (var i = 0; i < list.length; i++) {
      var r = ruleFor(all, 'cls', list[i].cls, [list[i].name]);
      var ans = r.rule ? r.rule.answer : 'check';
      if (NEVER_YES[list[i].cls] && ans === 'yes') ans = 'check';
      if (!worst || RANK[ans] > RANK[worst.answer]) worst = { answer: ans, rule: r.rule, unit: r.unit, f: list[i] };
    }
    worst.away = outsideAnswer(worst.rule, worst.f.cls, worst.answer) || worst.answer;   // away from any listed site
    return worst;
  }

  // The answer a designated-sites-only rule gives at a spot that is not one of its sites, or null when
  // the rule has no such field. Tribal land is a no away from a designated campground whatever the
  // rule's general answer is.
  function outsideAnswer(rule, cls, answer) {
    var out = rule && rule.outside_listed_sites;
    if (RANK[out] === undefined) out = null;
    if (!out && cls === 'TRIBAL' && answer !== 'no') out = 'no';
    return out;
  }

  function sourceDate(pack, src) {
    var s = (pack.meta && pack.meta.sources) || [];
    for (var i = 0; i < s.length; i++) if (s[i].id === src) return s[i].date || null;
    return (pack.meta && pack.meta.built) || null;
  }

  function reasonFrom(rule, dataDate, extra) {
    return { ruleId: rule.id, text: (extra ? extra + ' ' : '') + rule.text, cite: rule.cite || '',
      source_url: rule.source_url || '', dataDate: dataDate || rule.checked || null };
  }

  function note(id, text, dataDate) { return { ruleId: id, text: text, cite: '', source_url: '', dataDate: dataDate || null }; }

  function seasonOpen(dates, now) {             // "MM/DD-MM/DD"; null when unknown
    var m = /^(\d\d)\/(\d\d)-(\d\d)\/(\d\d)$/.exec(dates || '');
    if (!m) return null;
    var d = (now.getMonth() + 1) * 100 + now.getDate(), a = +m[1] * 100 + +m[2], b = +m[3] * 100 + +m[4];
    return a <= b ? (d >= a && d <= b) : (d >= a || d <= b);
  }

  // ---------- the verdict ----------

  function verdict(lat, lon, pack, rules, now) {
    now = now ? new Date(now) : new Date();
    var all = mergeRules(rules);
    var res = { answer: 'check', headline: '', land: { cls: 'UNKNOWN', name: 'Unknown' }, overlays: [], reasons: [], stay: null, nearestRoad: null };
    var built = pack && pack.meta && pack.meta.built;

    if (typeof lat !== 'number' || typeof lon !== 'number' || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      res.headline = 'Check first: no valid position';
      res.reasons.push(note('no-position', 'No valid GPS position was given.', null));
      return res;
    }
    if (!pack || !pack.meta || !pack.ownership || !pack.ownership.features) {
      res.headline = 'Check first: no map data loaded';
      res.reasons.push(note('no-pack', 'The offline land data for this area is not loaded, so nothing can be said about this spot.', null));
      return res;
    }
    var cov = pack.meta.coverage, bb = pack.meta.bbox;
    if ((bb && !inBbox(lon, lat, bb)) || !cov || !cov.length || !inRings(lon, lat, cov)) {
      res.headline = 'Check first: no data here yet';
      res.reasons.push(note('outside-coverage', 'This point is outside the area covered by the ' + (pack.meta.state || '') + ' data pack. No data here yet.', built));
      return res;
    }

    // 1. Who manages the land.
    var land = landAt(pack, lon, lat);
    var la = landAnswer(all, land);
    res.land = { cls: land.cls, name: land.name };
    if (land.all.length > 1) {
      var classes = {}; land.all.forEach(function (f) { classes[f.cls] = 1; });
      if (Object.keys(classes).length > 1) {
        res.land = { cls: la.f.cls, name: la.f.name || la.f.cls };
        res.reasons.push(note('ownership-conflict', 'The ownership data overlaps here (' + Object.keys(classes).join(', ') + '); the strictest reading is used.', sourceDate(pack, la.f.src)));
      }
    }
    var cls = res.land.cls;

    // 2. Overlays (designations on top of ownership).
    var ovs = pack.overlays && pack.overlays.features ? polysAt(pack.overlays, lon, lat) : [];
    var seenOv = {};
    ovs = ovs.filter(function (o) { var k = o.kind + '|' + o.name; if (seenOv[k]) return false; seenOv[k] = 1; return true; });
    if (cls === 'NPS' && !ovs.some(function (o) { return o.kind === 'NP_UNIT'; })) ovs.push({ kind: 'NP_UNIT', name: res.land.name, unit: res.land.name, src: la.f.src, implied: true });
    if (cls === 'FWS' && !ovs.some(function (o) { return o.kind === 'REFUGE'; })) ovs.push({ kind: 'REFUGE', name: res.land.name, unit: res.land.name, src: la.f.src, implied: true });
    if (cls === 'STATE_PARK' && !ovs.some(function (o) { return o.kind === 'STATE_PARK'; })) ovs.push({ kind: 'STATE_PARK', name: res.land.name, unit: res.land.name, src: la.f.src, implied: true });
    res.overlays = ovs.map(function (o) { return { kind: o.kind, name: o.name || o.kind }; });

    // 3. Rules: one for the land, one per overlay; a unit rule beats a class or kind rule.
    var applied = [];
    var ovRules = ovs.map(function (o) {
      var r = ruleFor(all, 'kind', o.kind, [o.name, o.unit], o.rule, o.site);
      // A unit of another owner laid over this land (the two sources disagree): that owner's class
      // rule applies when it is at least as strict as the generic one (tribal and military: no).
      if (!r.unit && o.cls) {
        var rc = ruleFor(all, 'cls', o.cls, [o.name, o.unit]);
        if (rc.rule && (!r.rule || RANK[rc.rule.answer] >= RANK[r.rule.answer])) r = { rule: rc.rule, unit: false, cls: o.cls };
      }
      return { o: o, rule: r.rule, unit: r.unit, site: r.site, cls: r.cls };
    });
    var unitFromOverlay = ovRules.some(function (x) { return x.unit && x.rule; });
    // A recreation management area with no rule of its own is a planning zone: the rule of the named
    // unit it lies in (a conservation area, monument or named ACEC with its own rule) speaks for it.
    ovRules = ovRules.filter(function (x) { return !(x.o.rec === 'srma' && !x.unit && unitFromOverlay); });
    // A dispersed camping area or plain trailhead is information, not a restriction.
    var openSites = ovRules.filter(function (x) { return x.o.kind === 'DEVELOPED_REC' && SITE_OPEN[x.o.site] && !x.unit && !x.site; });
    ovRules = ovRules.filter(function (x) { return openSites.indexOf(x) < 0; });
    var listed = ovs.filter(function (o) { return o.kind === 'DEVELOPED_REC' && SITE_LISTED[o.site || 'camp']; })[0];
    var landCounts = true;
    // A unit rule for the designation the point sits in replaces the generic agency rule,
    // but never for land that can never be a yes.
    // Only on open-class land (BLM, national forest): a monument's "yes" must not open a state,
    // refuge or local parcel that happens to lie inside it.
    if (unitFromOverlay && !la.unit && OPEN[cls] && !land.unknown) landCounts = false;
    if (la.rule && landCounts) applied.push({ rule: la.rule, answer: la.answer, date: sourceDate(pack, la.f.src), land: true });
    else if (!la.rule) applied.push({ rule: null, answer: 'check', land: true });
    ovRules.forEach(function (x) {
      if (x.rule) applied.push({ rule: x.rule, answer: x.rule.answer, date: sourceDate(pack, x.o.src), ov: x.o, cls: x.cls });
      else applied.push({ rule: null, answer: 'check', ov: x.o });
    });
    applied.forEach(function (a) {
      // Day-use site: no overnight camping, whatever the general developed-site rule says.
      if (a.ov && a.ov.kind === 'DEVELOPED_REC' && a.ov.site === 'day_use' && a.answer !== 'no') {
        a.answer = 'no'; a.headline = 'No: day-use site, no overnight camping';
        a.extra = 'This is a day-use site: no overnight camping here.';
      }
      // Designated-sites-only unit: at one of its sites the rule's own answer stands (never better
      // than check); anywhere else in the unit the rule's outside_listed_sites answer applies.
      var out = a.rule ? outsideAnswer(a.rule, a.ov ? a.cls : cls, a.answer) : null;
      if (!out || (a.ov && a.ov.kind === 'DEVELOPED_REC')) return;
      var where = a.ov ? (a.ov.name || a.ov.kind) : res.land.name;
      if (listed) {
        if (a.answer === 'yes') a.answer = 'check';
        a.extra = 'You are at ' + (listed.name || 'a designated site') + ': camp only in a marked site; fees and stay limits may apply.';
      } else {
        a.answer = out; a.outside = true;
        a.extra = 'This spot is not at a campground or designated site on the map.';
        if (out === 'no') a.headline = 'No: ' + where + ' allows camping only at its designated sites, and this is not one';
        else if (out === 'check') a.headline = 'Check first: ' + where + ' allows camping only at designated sites';
      }
    });

    var answer = 'yes', lead = null;
    applied.forEach(function (a) {
      if (RANK[a.answer] === undefined) a.answer = 'check';
      if (!lead || RANK[a.answer] > RANK[answer]) { answer = a.answer; lead = a; }
    });
    // Same strictness: the land rule leads unless an overlay adds a restriction worth the headline.
    var headline = lead && lead.rule ? (lead.headline || lead.rule.headline) : 'Check first: no rule on file for this land';
    var landApplied = applied.filter(function (a) { return a.land; })[0];

    applied.sort(function (a, b) { return RANK[b.answer] - RANK[a.answer]; });
    applied.forEach(function (a) {
      if (a.rule) res.reasons.push(reasonFrom(a.rule, a.date, (a.ov ? '[' + (a.ov.name || a.ov.kind) + ']' : '[' + res.land.name + ']') + (a.extra ? ' ' + a.extra : '')));
      else res.reasons.push(note('no-rule', 'No rule is on file for ' + (a.ov ? a.ov.kind + ' ' + (a.ov.name || '') : cls) + '; check with the managing agency.', built));
    });
    openSites.forEach(function (x) {
      res.reasons.push(note('rec-site-info', 'You are at or next to ' + (x.o.name || 'a recreation site') + (x.o.site === 'dispersed'
        ? ', a dispersed camping area: camping here follows the general rule for this land.'
        : ', a trailhead or staging area with no fee: it does not change the general rule for this land. Do not block the parking area, and obey any posted no-camping sign.'), sourceDate(pack, x.o.src)));
    });

    // Stay limit: from the strictest rule that carries one, preferring unit rules.
    var stayRule = applied.filter(function (a) { return a.rule && a.rule.stay && a.answer !== 'no'; })
      .sort(function (a, b) { return (b.rule.applies && b.rule.applies.unit ? 1 : 0) - (a.rule.applies && a.rule.applies.unit ? 1 : 0); })[0];
    res.stay = answer === 'no' ? null : (stayRule ? stayRule.rule.stay : null);

    // 4. Hard floor: these classes are never a yes, whatever a rule says.
    if (answer === 'yes' && (NEVER_YES[cls] || land.unknown)) {
      answer = 'check'; headline = 'Check first: not public land';
      res.reasons.unshift(note('never-yes', 'This land class (' + cls + ') is never treated as open to camping without permission.', built));
    }
    // A yes needs positive evidence: open-class land (BLM or national forest) whose own rule,
    // or the rule of the unit it lies in, says yes. Anything else is at best a check.
    if (answer === 'yes' && (!OPEN[cls] || (la.answer !== 'yes' || la.away !== 'yes') && landCounts)) {
      answer = 'check'; headline = 'Check first: no general camping rule covers this land';
      res.reasons.unshift(note('no-positive-evidence', 'Nothing on file says dispersed camping is allowed on this land (' + res.land.name + '). Check with the managing agency.', built));
    }

    // 5. Wilderness, developed sites and study areas.
    var wild = ovs.filter(function (o) { return o.kind === 'WILDERNESS'; })[0];
    var wsa = ovs.filter(function (o) { return o.kind === 'WSA'; })[0];
    var dev = ovs.filter(function (o) { return o.kind === 'DEVELOPED_REC' && !SITE_OPEN[o.site]; })[0];
    if (answer === 'yes' && dev) {
      answer = 'check'; headline = 'Check first: developed recreation site, marked sites only';
      res.reasons.unshift(note('developed-site', 'You are at or next to ' + (dev.name || 'a developed recreation site') + '. Camp only in a marked site there, or move well away from it.', sourceDate(pack, dev.src)));
    } else if (answer === 'yes' && wild) {
      // Camping is legal here, but only for someone who walks in: not a yes for a parked vehicle.
      answer = 'check'; headline = 'Check first: on foot only, no vehicles: ' + (wild.name || 'designated wilderness');
      res.reasons.unshift(note('foot-only', 'This point is inside ' + (wild.name || 'designated wilderness') + '. Camping is allowed only if you walk or ride a horse in: no motor vehicles, bicycles or carts past the boundary.', sourceDate(pack, wild.src)));
    } else if (answer === 'yes' && wsa) headline = 'Yes, vehicles on existing routes only: ' + (wsa.name || 'wilderness study area');

    // 6. Boundary: within ~30 m of a border between a yes-class and a no-class.
    if (answer !== 'check') {
      var m = metersPerDeg(lat), other = null, myLand = landApplied && landApplied.rule ? landApplied.answer : la.away;
      for (var ring = 0; ring < 2 && !other; ring++) {
        var rad = ring === 0 ? BORDER_M : BORDER_M / 2;
        for (var k = 0; k < 8 && !other; k++) {
          var ang = (k + ring * 0.5) * Math.PI / 4;
          var sl = landAt(pack, lon + rad * Math.cos(ang) / m.x, lat + rad * Math.sin(ang) / m.y);
          if (sl.cls === land.cls && sl.name === land.name) continue;
          var sa = landAnswer(all, sl).away;
          if ((myLand === 'yes' && sa === 'no') || (myLand === 'no' && sa === 'yes') ||
              (myLand === 'yes' && (NEVER_YES[sl.cls] || sl.unknown))) other = sl;
        }
      }
      // A yes within the tolerance of a closure, no-camping area or other "no" overlay is not safe.
      var nearNo = null;
      if (answer === 'yes' && !other && pack.overlays && pack.overlays.features) {
        var here = {}; ovs.forEach(function (o) { here[o.kind + '|' + o.name] = 1; });
        for (var k2 = 0; k2 < 8 && !nearNo; k2++) {
          var a2 = k2 * Math.PI / 4;
          var near = polysAt(pack.overlays, lon + BORDER_M * Math.cos(a2) / m.x, lat + BORDER_M * Math.sin(a2) / m.y);
          for (var n2 = 0; n2 < near.length && !nearNo; n2++) {
            if (here[near[n2].kind + '|' + near[n2].name]) continue;
            if (near[n2].kind === 'DEVELOPED_REC') { if (near[n2].site === 'day_use') nearNo = near[n2]; continue; }
            var nr = ruleFor(all, 'kind', near[n2].kind, [near[n2].name, near[n2].unit], near[n2].rule).rule;
            if (!nr && near[n2].cls) nr = ruleFor(all, 'cls', near[n2].cls, [near[n2].name]).rule;
            if (nr && (nr.outside_listed_sites || nr.answer) === 'no') nearNo = near[n2];
          }
        }
        if (nearNo) {
          answer = 'check'; headline = 'Check first: you are on the edge of a no-camping area';
          res.reasons.unshift(note('boundary', 'You are within about ' + BORDER_M + ' m of ' + (nearNo.name || nearNo.kind) + ', where camping is not allowed. GPS and map error are larger than that: confirm which side you are on.', sourceDate(pack, nearNo.src)));
        }
      }
      // A "no" that comes from an overlay (closure, park unit) stays a no.
      var noFromOverlay = answer === 'no' && applied.some(function (a) { return a.ov && a.answer === 'no'; });
      if (other && !noFromOverlay) {
        answer = 'check';
        headline = 'Check first: you are on a boundary';
        res.reasons.unshift(note('boundary', 'You are within about ' + BORDER_M + ' m of the line between ' + res.land.name + ' (' + cls + ') and ' + other.name + ' (' + other.cls + '). GPS and map error are larger than that: confirm which side you are on.', sourceDate(pack, la.f.src)));
      }
    }

    // 7. Motor vehicle use map roads (national forest land).
    res.nearestRoad = nearestRoad(pack, lon, lat);
    if (cls === 'USFS' && answer !== 'no') {
      var rd = pack.roads && pack.roads.features ? sourceDate(pack, pack.roads.src || 'fs_mvum_roads') : null;
      if (!pack.roads || !pack.roads.features) {
        res.reasons.push(note('mvum-missing', 'Motor vehicle use map roads are not in this data pack: check the forest\'s motor vehicle use map before driving off a road to camp.', built));
        if (answer === 'yes') { answer = 'check'; headline = 'Check first: road data missing'; }
      } else if (res.nearestRoad) {
        var r = res.nearestRoad, txt = 'Nearest motor vehicle use map road: ' + r.name + (r.id && r.id !== r.name ? ' (' + r.id + ')' : '') + ', about ' + r.meters + ' m away' + (r.symbol ? ' (' + r.symbol + ')' : '') + '.';
        txt += ' For information only: the published map data does not say whether you may park off this road to camp; the forest\'s printed motor vehicle use map decides.';
        var open = r.seasonal && /season/i.test(r.seasonal) ? seasonOpen(r.dates, now) : null;
        if (open === false) txt += ' This road is seasonal (open ' + r.dates + ') and is closed to vehicles on this date.';
        else if (open === true) txt += ' This road is seasonal (open ' + r.dates + ').';
        else if (r.seasonal && /season/i.test(r.seasonal)) txt += ' This road is seasonal: check its open dates.';
        res.reasons.push({ ruleId: 'mvum-road', text: txt, cite: '36 CFR 261.13; 36 CFR 212.51', source_url: 'https://www.ecfr.gov/current/title-36/section-261.13', dataDate: rd });
      } else if (!wild) {
        res.reasons.push({ ruleId: 'mvum-no-road', text: 'No motor vehicle use map road within ' + ROAD_M + ' m. Driving off designated roads is prohibited on national forest land: you can camp here only on foot.', cite: '36 CFR 261.13', source_url: 'https://www.ecfr.gov/current/title-36/section-261.13', dataDate: rd });
      }
    }

    // 8. Missing overlay layer or stale pack: a yes is not safe.
    if (answer === 'yes' && (!pack.overlays || !pack.overlays.features)) {
      answer = 'check'; headline = 'Check first: designation data missing';
      res.reasons.unshift(note('overlays-missing', 'Wilderness, monument and closure layers are not in this data pack, so special restrictions cannot be ruled out.', built));
    }
    // 9. Built-up area: a public parcel hemmed in by private and city land is not a plain yes.
    if (answer === 'yes') {
      var bu = builtUp(pack, lon, lat);
      if (bu && typeof bu.threshold === 'number' && bu.town && bu.share >= bu.threshold) {
        var br = ruleById(all, 'nv-built-up') || ruleById(all, 'built-up');
        var fact = 'About ' + Math.round(bu.share * 100) + '% of the land within ' + (bu.radius_m / 1000) + ' km of this point is private or city/county land, and city or county land lies within that distance.';
        answer = 'check';
        headline = (br && br.headline) || 'Check first: small public parcel inside a built-up area';
        res.reasons.unshift(br ? reasonFrom(br, sourceDate(pack, bu.src), fact)
          : note('built-up', fact + ' Small public parcel inside a built-up area: city and county camping bans usually apply. Check the local ordinance and with the managing office before you camp.', sourceDate(pack, bu.src)));
      }
    }
    if (answer === 'yes' && built) {
      var age = (now.getTime() - new Date(built + 'T00:00:00Z').getTime()) / 86400000;
      if (age > STALE_DAYS) {
        answer = 'check'; headline = 'Check first: map data is out of date';
        res.reasons.unshift(note('stale-data', 'This data pack was built on ' + built + ' and is more than ' + Math.round(STALE_DAYS / 30) + ' months old. Update it before relying on a yes.', built));
      }
    }

    res.answer = answer;
    res.headline = headline;
    if (answer === 'no') res.stay = null;
    return res;
  }

  // ---------- Node helpers ----------

  function loadPack(dir) {
    var fs = require('fs'), path = require('path');
    function read(name, required) {
      var p = path.join(dir, name);
      if (!fs.existsSync(p)) { if (required) throw new Error('pack file missing: ' + p); return null; }
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
    return { meta: read('meta.json', true), ownership: read('ownership.json', true), overlays: read('overlays.json', false), roads: read('roads.json', false), context: read('context.json', false) };
  }

  function loadRules(file) {
    var fs = require('fs');
    if (!file || !fs.existsSync(file)) return null;
    try { var r = JSON.parse(fs.readFileSync(file, 'utf8')); return r && Array.isArray(r.rules) ? r : null; }
    catch (e) { return null; }
  }

  var api = { verdict: verdict, loadPack: loadPack, loadRules: loadRules, DEFAULT_RULES: DEFAULT_RULES,
    _internals: { inRings: inRings, distToLineM: distToLineM, unitMatches: unitMatches, unitNames: unitNames, ruleFor: ruleFor, norm: norm, mergeRules: mergeRules, seasonOpen: seasonOpen, builtUp: builtUp } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CampVerdict = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
