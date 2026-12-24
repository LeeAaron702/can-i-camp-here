/* STUB engine for layout work only. Made-up logic over made-up shapes.
   The real engine is ../engine/verdict.js (see CONTRACT.md). */
(function (root) {
  'use strict';
  function inRing(lon, lat, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function inRings(lon, lat, rings) {
    var inside = false;
    for (var i = 0; i < rings.length; i++) if (inRing(lon, lat, rings[i])) inside = !inside;
    return inside;
  }
  function hit(lon, lat, f) {
    var b = f.bbox;
    if (b && (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3])) return false;
    return inRings(lon, lat, f.rings);
  }
  function segMeters(lon, lat, a, b) {
    var kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540;
    var px = (lon - a[0]) * kx, py = (lat - a[1]) * ky, vx = (b[0] - a[0]) * kx, vy = (b[1] - a[1]) * ky;
    var t = (vx * vx + vy * vy) ? Math.max(0, Math.min(1, (px * vx + py * vy) / (vx * vx + vy * vy))) : 0;
    var dx = px - t * vx, dy = py - t * vy;
    return Math.sqrt(dx * dx + dy * dy);
  }
  var RANK = { yes: 0, check: 1, no: 2 };
  function verdict(lat, lon, pack, rules, now) {
    var meta = pack.meta || {};
    var out = { answer: 'check', headline: '', land: { cls: 'PRIVATE', name: 'unknown' }, overlays: [], reasons: [], stay: null, nearestRoad: null };
    if (!inRings(lon, lat, meta.coverage || [])) {
      out.headline = 'No data here yet';
      out.reasons.push({ ruleId: 'no-coverage', text: 'This point is outside the area the data pack covers.', cite: '', source_url: '', dataDate: meta.built });
      return out;
    }
    var i, f, own = (pack.ownership && pack.ownership.features) || [];
    for (i = 0; i < own.length; i++) if (hit(lon, lat, own[i])) out.land = { cls: own[i].cls, name: own[i].name };
    var ov = (pack.overlays && pack.overlays.features) || [], hits = [];
    for (i = 0; i < ov.length; i++) if (hit(lon, lat, ov[i])) { hits.push(ov[i]); out.overlays.push({ kind: ov[i].kind, name: ov[i].name }); }
    var list = (rules && rules.rules) || [], picked = [];
    function find(test) { for (var k = 0; k < list.length; k++) if (test(list[k].applies || {})) return list[k]; return null; }
    var r = find(function (a) { return a.cls === out.land.cls; });
    if (r) picked.push(r);
    hits.forEach(function (h) {
      var u = find(function (a) { return a.unit && a.unit === h.unit; }) || (h.rule && find(function () { return false; })) || find(function (a) { return a.kind === h.kind; });
      if (u) picked.push(u);
    });
    if (!picked.length) { out.headline = 'No rule on file for this land'; return out; }
    var top = picked[0];
    picked.forEach(function (p) { if (RANK[p.answer] > RANK[top.answer]) top = p; });
    out.answer = top.answer; out.headline = top.headline;
    out.stay = top.answer === 'no' ? null : (top.stay || (picked[0] && picked[0].stay) || null);
    picked.sort(function (a, b) { return RANK[b.answer] - RANK[a.answer]; });
    out.reasons = picked.map(function (p) { return { ruleId: p.id, text: p.text, cite: p.cite, source_url: p.source_url, dataDate: p.checked }; });
    var roads = (pack.roads && pack.roads.features) || [], best = null;
    for (i = 0; i < roads.length; i++) {
      f = roads[i];
      for (var j = 1; j < f.line.length; j++) {
        var m = segMeters(lon, lat, f.line[j - 1], f.line[j]);
        if (!best || m < best.meters) best = { name: f.name, dispersed: f.dispersed, meters: Math.round(m) };
      }
    }
    out.nearestRoad = best;
    return out;
  }
  var api = { verdict: verdict, STUB: true };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CampVerdict = api;
})(typeof self !== 'undefined' ? self : this);
