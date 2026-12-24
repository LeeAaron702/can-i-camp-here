#!/usr/bin/env python3
"""Build data/packs/nv/ (meta, ownership, overlays, roads) from data/raw/nv/.

    python3 pipeline/fetch_nv.py && python3 pipeline/build_nv.py

Format: see CONTRACT.md. Coordinates are WGS84 rounded to 5 decimals. Source
geometry was generalised by the servers at ~8 m; nothing coarser is applied here.
Each feature is one polygon: rings[0] is the outer ring, the rest are holes
(readers may use an even-odd test over all rings). Large complex polygons are
cut into tiles so a bounding-box prefilter stays effective.
"""
import json, os, sys, math, datetime
import shapely
from shapely.geometry import shape, box, Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw", "nv")
OUT = os.path.join(ROOT, "data", "packs", "nv")
ND = 5
TILE_PTS, TILE_DEG = 500, 0.1      # cut polygons with more points than this until tiles are this small
REC_RADIUS_M = 150                 # recreation site points become circles of this radius

INDEX = json.load(open(os.path.join(RAW, "_index.json")))
MISSING = []


def load(layer_id):
    p = os.path.join(RAW, layer_id + ".geojson")
    if not os.path.exists(p) or layer_id not in INDEX:
        MISSING.append(layer_id)
        print("  MISSING layer", layer_id)
        return []
    return json.load(open(p))["features"]


def polys(g):
    """All polygons inside any geometry, made valid."""
    if g is None or g.is_empty:
        return []
    if not g.is_valid:
        g = shapely.make_valid(g)
    if g.geom_type == "Polygon":
        return [g]
    if g.geom_type in ("MultiPolygon", "GeometryCollection"):
        out = []
        for p in g.geoms:
            out += polys(p)
        return out
    return []


def npts(p):
    return len(p.exterior.coords) + sum(len(r.coords) for r in p.interiors)


def tiles(p):
    """Cut a big complex polygon in halves until each piece is small or simple."""
    w, s, e, n = p.bounds
    if npts(p) <= TILE_PTS or max(e - w, n - s) <= TILE_DEG:
        return [p]
    if e - w >= n - s:
        m = round((w + e) / 2, 3)
        halves = [box(w - 1, s - 1, m, n + 1), box(m, s - 1, e + 1, n + 1)]
    else:
        m = round((s + n) / 2, 3)
        halves = [box(w - 1, s - 1, e + 1, m), box(w - 1, m, e + 1, n + 1)]
    out = []
    for h in halves:
        for q in polys(p.intersection(h)):
            out += tiles(q)
    return out


def ring(coords):
    out = []
    for x, y in coords:
        pt = [round(x, ND), round(y, ND)]
        if not out or out[-1] != pt:
            out.append(pt)
    return out if len(out) >= 4 else None


def to_feature(p, props):
    ext = ring(p.exterior.coords)
    if not ext:
        return None
    rings = [ext] + [r for r in (ring(i.coords) for i in p.interiors) if r]
    xs = [c[0] for c in ext]
    ys = [c[1] for c in ext]
    f = dict(props)
    f["bbox"] = [min(xs), min(ys), max(xs), max(ys)]
    f["rings"] = rings
    return f


class Clipper:
    def __init__(self, nv):
        self.nv, self.prep, self.bounds = nv, prep(nv), box(*nv.bounds)

    def clip(self, geom):
        out = []
        for p in polys(geom):
            if not p.intersects(self.bounds):
                continue
            if self.prep.contains(p):
                out.append(p)
            elif self.prep.intersects(p):
                out += polys(p.intersection(self.nv))
        return [p for p in out if p.area > 1e-10]   # drop slivers under ~1 m2


# ---- unit names: PAD-US (USGS Protected Areas Database) carries a unit name for every polygon ----
# The BLM ownership layer says which agency manages a polygon but not which unit it is. Each
# ownership polygon of these classes is cut by the PAD-US units of the same manager and takes
# the unit's name; what no unit covers keeps the agency's generic name.
PADUS_MGR = {"National Park Service": "NPS", "U.S. Fish and Wildlife Service": "FWS",
             "Department of Defense": "DOD", "Army Corps of Engineers": "DOD", "Department of Energy": "DOE",
             "American Indian Lands": "TRIBAL", "Bureau of Reclamation": "BOR",
             "State Park and Recreation": "STATE_PARK", "State Fish and Wildlife": "STATE_WILDLIFE"}
PADUS_TYPE = {"Local Government": "LOCAL", "Regional Agency Special District": "LOCAL", "State": "STATE"}
# Source spelling -> the unit's official name (rules match on the official name or its aliases).
PADUS_NAME = {"Fallon Range Complex": "Fallon Range Training Complex",
              "Fallon Naval Air Station": "Naval Air Station Fallon",
              "State Parkring Valley State Park": "Spring Valley State Park"}   # a find-and-replace slip in the source
OWN_FEATCLASS = ("Fee", "Proclamation")      # not easements or designations laid over another owner
NAME_PAD = {"NPS": 0.002, "FWS": 0.002, "DOD": 0.002, "DOE": 0.002, "TRIBAL": 0.002, "BOR": 0.0005,
            "STATE": 0.0003}                 # degrees: slack for the two sources' borders not lining up
OVERLAY_KIND = {"NPS": "NP_UNIT", "FWS": "REFUGE", "STATE_PARK": "STATE_PARK"}   # the rest: SPECIAL_RULE


def padus_units(clip):
    """([(cls, name, geometry clipped to the state)], [state park designations]) from PAD-US.

    The first list is ownership-type records (fee and proclamation boundaries). The second is state
    parks recorded only as a designation over someone else's land (overlay only)."""
    out, desig = [], []
    for f in load("padus_units"):
        p = f["properties"]
        if not f.get("geometry"):
            continue
        if p.get("FeatClass") not in OWN_FEATCLASS:
            if p.get("FeatClass") == "Designation" and p.get("MngNm_Desc") == "State Park and Recreation":
                parts = clip.clip(shape(f["geometry"]))
                if parts:
                    desig.append(("STATE_PARK", " ".join((p.get("Unit_Nm") or "State park").split()), unary_union(parts)))
            continue
        cls = PADUS_MGR.get(p.get("MngNm_Desc")) or PADUS_TYPE.get(p.get("MngTp_Desc"))
        name = " ".join((p.get("Unit_Nm") or "").split())
        if not cls or not name:
            continue
        if p.get("DesTp_Desc") == "Military Land":
            cls = "DOD"                      # e.g. a naval air station on Reclamation-held land
        parts = clip.clip(shape(f["geometry"]))
        g = unary_union(parts) if parts else None
        if g is not None and g.area > 1e-5:      # under ~10 ha inside the state: a border sliver of a neighbour's unit
            out.append((cls, PADUS_NAME.get(name, name), g))
        elif g is not None and cls in ("LOCAL", "STATE_PARK", "STATE_WILDLIFE", "STATE") and g.area > 1e-9:
            out.append((cls, PADUS_NAME.get(name, name), g))   # small parks are real
    return out, desig


def split_by_units(p, units, tree, pad):
    """Cut polygon p by the named units; returns [(name or None, polygon)]."""
    hits = sorted((units[i] for i in tree.query(p)), key=lambda u: u[2].area)   # small units claim first
    out, rest = [], p
    for cls, name, g in hits:
        if rest.is_empty:
            break
        if not g.intersects(rest):
            continue
        gb = g.buffer(pad)
        for q in polys(rest.intersection(gb)):
            if q.area > 1e-10:
                out.append((cls, name, q))
        rest = rest.difference(gb)
    out += [(None, None, q) for q in polys(rest) if q.area > 1e-10]
    return out


AGENCY = {
    "BLM": ("BLM", "BLM public land"), "USFS": ("USFS", "National forest land"),
    "NPS": ("NPS", None), "FWS": ("FWS", None),
    "DOD": ("DOD", "Department of Defense land"), "NAVY": ("DOD", "US Navy land"),
    "USAF": ("DOD", "US Air Force land"), "ARMY": ("DOD", "US Army land"),
    "USACE": ("DOD", "US Army Corps of Engineers land"), "USMC": ("DOD", "US Marine Corps land"),
    "DOE": ("DOE", "Department of Energy land"), "USBR": ("BOR", "Bureau of Reclamation land"),
    "BOR": ("BOR", "Bureau of Reclamation land"), "BIA": ("TRIBAL", "Tribal land (Bureau of Indian Affairs)"),
    "ST": ("STATE", "State land"), "LG": ("LOCAL", "Local government land"),
    "PVT": ("PRIVATE", "Private land"), "UND": ("PRIVATE", "Undetermined ownership (private or unknown)"),
}


def build_ownership(clip, units):
    forests = [(prep(shape(f["geometry"])), f["properties"]["forestname"]) for f in load("fs_forests") if f.get("geometry")]
    feats, counts, open_parts, named = [], {}, [], {}

    def emit(geom, cls, name, src):
        for t in tiles(geom):
            ft = to_feature(t, {"cls": cls, "name": name, "src": src})
            if ft:
                feats.append(ft)
                counts[cls] = counts.get(cls, 0) + 1

    by_cls = {}
    for u in units:
        by_cls.setdefault(u[0], []).append(u)
    # state parks and wildlife areas cut state land; everything else cuts its own class
    cutters = {c: by_cls.get(c, []) for c in ("NPS", "FWS", "DOD", "DOE", "TRIBAL", "BOR")}
    cutters["STATE"] = by_cls.get("STATE_PARK", []) + by_cls.get("STATE_WILDLIFE", [])
    trees = {c: shapely.STRtree([u[2] for u in us]) for c, us in cutters.items() if us}
    # State and local units on land the ownership layer calls private or Reclamation take their own class.
    local = [u for u in units if u[0] in ("LOCAL", "STATE_PARK", "STATE_WILDLIFE", "STATE")]
    local_union = unary_union([u[2] for u in local]) if local else None
    local_prep = prep(local_union) if local else None
    local_tree = shapely.STRtree([u[2] for u in local]) if local else None

    for f in load("blm_sma"):
        if not f.get("geometry"):
            continue
        code = (f["properties"].get("ADMIN_AGENCY_CODE") or "UND").strip()
        cls, label = AGENCY.get(code, ("OTHER_FED", "Other federal land (%s)" % code))
        for p in clip.clip(shape(f["geometry"])):
            if cls == "USFS":
                rp = p.representative_point()
                emit(p, cls, next((n for g, n in forests if g.contains(rp)), "National forest land"), "blm_sma")
                open_parts.append(p)
            elif cls == "BLM":
                emit(p, cls, label, "blm_sma")
                open_parts.append(p)
            elif cls in trees:
                for ucls, name, q in split_by_units(p, cutters[cls], trees[cls], NAME_PAD[cls]):
                    out_cls = ucls if (cls == "STATE" and ucls) else cls
                    emit(q, out_cls, name or label or LABEL[cls], "padus_units" if name else "blm_sma")
                    if name:
                        named[out_cls] = named.get(out_cls, set()) | {name}
            elif cls in ("PRIVATE", "BOR") and local and local_prep.intersects(p):
                # The ownership layer shows this as private (or Reclamation); PAD-US names a state or local owner.
                for i in local_tree.query(p):
                    for q in polys(local[i][2].intersection(p)):
                        if q.area > 1e-10:
                            emit(q, local[i][0], local[i][1], "padus_units")
                            named[local[i][0]] = named.get(local[i][0], set()) | {local[i][1]}
                for q in polys(p.difference(local_union)):
                    if q.area > 1e-10:
                        emit(q, cls, label, "blm_sma")
            else:
                emit(p, cls, label or LABEL.get(cls, cls), "blm_sma")
    # Water bodies (Nevada state ownership layer), laid over whoever manages the lake bed.
    for f in load("nv_sma_water"):
        if f.get("geometry"):
            for p in clip.clip(shape(f["geometry"])):
                emit(p, "WATER", "Open water", "nv_sma_water")
    return feats, counts, open_parts, {k: sorted(v) for k, v in named.items()}


LABEL = {"NPS": "National Park Service land", "FWS": "National wildlife refuge (US Fish and Wildlife Service)"}

NCA_OFFICIAL = {"Black Rock Desert / High Rock Canyon":
                "Black Rock Desert-High Rock Canyon Emigrant Trails National Conservation Area"}
# Recreation management areas kept as named overlays (the rest are planning zones, not rules).
REC_NAMED = {"Big Dune": "Big Dune", "Sand Mountain Recreation Area OHV": "Sand Mountain Recreation Area"}
# The Las Vegas Field Office camping closure covers the BLM land of the urban Las Vegas Valley. The
# closure map itself is not published as data (the disposal-boundary service needs a login), so the
# Las Vegas Valley special recreation management area, the BLM's own polygon for that land, stands in.
# It is linked to the first of these rule ids that the rules file has: the rules researcher's rule for
# the recreation area polygon if there is one, else the closure rule itself.
REC_CLOSED = {"Las Vegas Valley": ("SPECIAL_RULE", "Las Vegas Valley SRMA", "Las Vegas Valley SRMA",
                                   ("nv-unit-lv-valley-srma", "nv-unit-lv-valley-closure"))}


def nca_kind(p):
    name = (p.get("NCA_NAME") or "").strip()
    name = NCA_OFFICIAL.get(name, name)
    code = p.get("sma_code") or ""
    if code == "BLM_NM" or "Monument" in name or name.startswith("Avi Kwa Ame"):
        return "NM", name if "Monument" in name else name + " National Monument"
    if code == "BLM_NCA" or "Conservation Area" in name:
        return "NCA", name if "Conservation Area" in name else name + " National Conservation Area"
    return "SPECIAL_RULE", name


def circle(x, y, r_m):
    kx, ky = 111320 * math.cos(math.radians(y)), 110574
    return Polygon([(x + r_m * math.cos(a * math.pi / 8) / kx, y + r_m * math.sin(a * math.pi / 8) / ky) for a in range(16)])


def build_overlays(clip, units, desig, open_parts, rule_ids):
    feats, counts = [], {}

    def add(geom, kind, name, unit, src, do_clip=True, rule=None):
        parts = clip.clip(geom) if do_clip else polys(geom)
        props = {"kind": kind, "name": name, "unit": unit, "src": src}
        if rule and rule in rule_ids:
            props["rule"] = rule
        for p in parts:
            for t in tiles(p):
                ft = to_feature(t, props)
                if ft:
                    feats.append(ft)
                    counts[kind] = counts.get(kind, 0) + 1

    for f in load("blm_wilderness"):
        if f.get("geometry"):
            n = (f["properties"].get("NLCS_NAME") or "Wilderness").strip()
            add(shape(f["geometry"]), "WILDERNESS", n, "BLM", "blm_wilderness")
    for f in load("fs_wilderness"):
        if f.get("geometry"):
            n = (f["properties"].get("wildernessname") or "Wilderness").strip()
            add(shape(f["geometry"]), "WILDERNESS", n, "USFS", "fs_wilderness")
    for f in load("blm_wsa"):
        if f.get("geometry"):
            n = (f["properties"].get("NLCS_NAME") or "Wilderness Study Area").strip()
            add(shape(f["geometry"]), "WSA", n, "BLM", "blm_wsa")
    for f in load("blm_nm_nca"):
        if f.get("geometry"):
            kind, n = nca_kind(f["properties"])
            add(shape(f["geometry"]), kind, n, n, "blm_nm_nca")
    for f in load("blm_acec"):
        if f.get("geometry"):
            n = (f["properties"].get("ACEC_NAME") or "ACEC").strip()
            add(shape(f["geometry"]), "ACEC", n if "ACEC" in n else n + " ACEC", "BLM", "blm_acec")
    for f in load("fs_designated"):
        if not f.get("geometry"):
            continue
        t, n = f["properties"].get("areatype") or "", f["properties"].get("fullname") or f["properties"].get("areaname")
        if "Trail" in t:
            continue
        kind = {"National Recreation Area": "NRA", "Wilderness Study Area": "WSA", "National Monument": "NM"}.get(t, "SPECIAL_RULE")
        add(shape(f["geometry"]), kind, n, n, "fs_designated")
    for f in load("fs_special"):
        if f.get("geometry"):
            p = f["properties"]
            n = "%s %s" % ((p.get("areaname") or "").strip().title(), p.get("areatype") or "")
            add(shape(f["geometry"]), "SPECIAL_RULE", n.strip(), "USFS", "fs_special")
    for f in load("blm_rec_poly"):
        p = f["properties"]
        if f.get("geometry") and p.get("FET_SUBTYPE") in ("Campground", "Day Use Area"):
            add(shape(f["geometry"]), "DEVELOPED_REC", "%s (%s)" % ((p.get("FET_NAME") or "BLM site").strip(), p["FET_SUBTYPE"].lower()),
                (p.get("UNIT_NAME") or "").strip() or "BLM", "blm_rec_poly")
        elif f.get("geometry") and p.get("ADMIN_ST") == "NV" and (p.get("FET_NAME") or "").strip() in REC_CLOSED:
            kind, n, unit, rule_opts = REC_CLOSED[p["FET_NAME"].strip()]
            add(shape(f["geometry"]), kind, n, unit, "blm_rec_poly", rule=next((r for r in rule_opts if r in rule_ids), None))
        elif f.get("geometry") and p.get("ADMIN_ST") == "NV" and (p.get("FET_NAME") or "").strip() in REC_NAMED:
            n = REC_NAMED[p["FET_NAME"].strip()]
            add(shape(f["geometry"]), "SPECIAL_RULE", n, n, "blm_rec_poly")
    for src, namef in (("blm_rec_camp_pts", lambda p: "%s (campground)" % (p.get("FET_NAME") or "BLM campground").strip()),
                       ("fs_rec_sites", lambda p: "%s (%s)" % ((p.get("site_name") or "USFS site").strip().title(), (p.get("site_type") or "recreation site").lower()))):
        unit = "BLM" if src.startswith("blm") else "USFS"
        for f in load(src):
            g = f.get("geometry")
            if not g or g["type"] != "Point":
                continue
            x, y = g["coordinates"][:2]
            if clip.prep.contains(Point(x, y)):
                add(circle(x, y, REC_RADIUS_M), "DEVELOPED_REC", namef(f["properties"]), unit, src, do_clip=False)
    # Where PAD-US puts a park, refuge, range, reservation, state or local unit on land the ownership
    # layer calls BLM or national forest, the two sources disagree: lay the unit over it, so its rule
    # (or a check) applies. Strips narrower than ~100 m are border misalignment, not a disagreement.
    tree = shapely.STRtree(open_parts)
    for cls, name, g in units:
        pieces = []
        for i in tree.query(g):
            q = open_parts[i].intersection(g)
            if not q.is_empty:
                pieces.append(q)
        if not pieces:
            continue
        core = unary_union(pieces).buffer(-0.0005).buffer(0.0005)
        if core.is_empty:
            continue
        add(core, OVERLAY_KIND.get(cls, "SPECIAL_RULE"), name, name, "padus_units", do_clip=False)
    for cls, name, g in desig:                # state parks designated over another owner's land
        add(g, "STATE_PARK", name, name, "padus_units", do_clip=False)
    return feats, counts


def build_roads(clip):
    feats = []
    for f in load("fs_mvum_roads"):
        g = f.get("geometry")
        if not g:
            continue
        p = f["properties"]
        lines = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
        for ln in lines:
            pts = []
            for c in ln:
                pt = [round(c[0], ND), round(c[1], ND)]
                if not pts or pts[-1] != pt:
                    pts.append(pt)
            if len(pts) < 2:
                continue
            xs, ys = [c[0] for c in pts], [c[1] for c in pts]
            bb = [min(xs), min(ys), max(xs), max(ys)]
            if not clip.prep.intersects(shapely.LineString(pts)):
                continue
            dates = p.get("highclearancevehicle_datesopen") or p.get("passengervehicle_datesopen")
            feats.append({"name": (p.get("name") or "").strip().title() or p.get("id"), "id": p.get("id"),
                          "seasonal": p.get("seasonal"), "dates": dates, "symbol": p.get("mvum_symbol_name"),
                          "forest": p.get("forestname"), "bbox": bb, "line": pts})
    return feats


def dump(name, obj):
    p = os.path.join(OUT, name)
    with open(p, "w") as f:
        json.dump(obj, f, separators=(",", ":"))
    return os.path.getsize(p)


def main():
    os.makedirs(OUT, exist_ok=True)
    counties = [shape(f["geometry"]) for f in load("nv_counties") if f.get("geometry")]
    if len(counties) != 17:
        sys.exit("need the 17 Nevada counties for the coverage outline, got %d" % len(counties))
    nv = unary_union([c.buffer(0) for c in counties]).buffer(1e-6).buffer(-1e-6)
    nv = max(polys(nv), key=lambda p: p.area)
    nv = Polygon(nv.exterior)   # no interior gaps
    clip = Clipper(nv)

    rules_path = os.path.join(ROOT, "rules", "nv.json")
    rule_ids = {r["id"] for r in json.load(open(rules_path))["rules"]} if os.path.exists(rules_path) else set()
    units, desig = padus_units(clip)
    own, own_counts, open_parts, named = build_ownership(clip, units)
    ov, ov_counts = build_overlays(clip, units, desig, open_parts, rule_ids)
    roads = build_roads(clip)

    sizes = {
        "ownership.json": dump("ownership.json", {"features": own}),
        "overlays.json": dump("overlays.json", {"features": ov}),
        "roads.json": dump("roads.json", {"src": "fs_mvum_roads", "features": roads}),
    }
    sources = []
    for k, v in INDEX.items():
        if k == "nv_state":
            continue
        sources.append({"id": k, "name": v["name"], "url": v["url"], "date": v["retrieved"],
                        "date_kind": "retrieved from the live service on this date; the service publishes no edition date",
                        "features_downloaded": v["count"]})
    w, s, e, n = nv.bounds
    meta = {
        "state": "NV", "bbox": [round(w, ND), round(s, ND), round(e, ND), round(n, ND)],
        "built": datetime.date.today().isoformat(), "sources": sources,
        "coverage": [ring(nv.exterior.coords)],
        "counts": {"ownership": own_counts, "overlays": ov_counts, "roads": len(roads)},
        "named_units": named,
        "missing_layers": MISSING,
        "notes": [
            "Ownership is the BLM Surface Management Agency layer: a surface manager, not a title search. Small private inholdings and recent exchanges can be missing.",
            "Park, refuge, military, DOE, tribal, state park, state wildlife area and local government names come from the PAD-US unit name field: ownership polygons are cut by the PAD-US units of the same manager.",
            "Local government land, state parks and state wildlife areas are also PAD-US fee land lying on land the BLM layer calls private or Reclamation.",
            "Where PAD-US puts such a unit on land the BLM layer calls BLM or national forest, the unit is added as an overlay so the stricter reading applies.",
            "The Las Vegas Valley camping closure is drawn with the BLM's Las Vegas Valley special recreation management area polygon; the closure map itself is not published as data.",
            "Water bodies come from the BLM Nevada state ownership layer and lie on top of the managing agency's polygon.",
            "MVUM roads carry no dispersed-camping attribute in the published service; roads are supporting information only.",
            "Recreation site points are drawn as %d m circles." % REC_RADIUS_M,
            "Temporary closures and fire restrictions are not included.",
        ],
    }
    sizes["meta.json"] = dump("meta.json", meta)
    print("ownership:", len(own), own_counts)
    print("overlays: ", len(ov), ov_counts)
    print("roads:    ", len(roads))
    for k, v in sizes.items():
        print("  %-15s %.2f MB" % (k, v / 1e6))
    print("  total           %.2f MB" % (sum(sizes.values()) / 1e6))
    if MISSING:
        print("MISSING LAYERS:", MISSING)


if __name__ == "__main__":
    main()
