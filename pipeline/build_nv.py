#!/usr/bin/env python3
"""Build data/packs/nv/ (meta, ownership, overlays, roads) from data/raw/nv/.

    python3 pipeline/fetch_nv.py && python3 pipeline/build_nv.py

Format: see CONTRACT.md. Coordinates are WGS84 rounded to 5 decimals. Source
geometry was generalised by the servers at ~8 m; nothing coarser is applied here.
Each feature is one polygon: rings[0] is the outer ring, the rest are holes
(readers may use an even-odd test over all rings). Large complex polygons are
cut into tiles so a bounding-box prefilter stays effective.
"""
import json, os, re, sys, math, datetime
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
COVER_PAD = 0.003                  # degrees (~300 m): the pack reaches this far past the county outline, so a
                                   # point on the state line is never "outside coverage" (the strip holds real data)
# Built-up context grid (context.json): share of private + local-government land within BUILTUP_R_M.
BUILTUP_R_M = 1500
FINE_DX, FINE_DY = 0.003, 0.00225  # ~250 m raster the share is computed on
CTX_DX, CTX_DY = 0.006, 0.0045     # ~500 m cells stored in the pack (2 x 2 fine cells)
BUILTUP_THRESHOLD = 0.6            # chosen from the distribution printed by the build: with city or county land
                                   # nearby, 0.019% of BLM cells are at or over it (open desert 0, checkerboard ~0.5)
BUILTUP_FLOOR = 0.5                # shares below this are stored as 0
BUILTUP_LEVELS = 20
TOWN_LOCAL_CELLS = 1               # this many ~250 m cells of local-government land within the radius mark a town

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
    feats, counts, open_parts, named, blm_parts = [], {}, [], {}, []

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
                blm_parts.append(p)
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
    return feats, counts, open_parts, {k: sorted(v) for k, v in named.items()}, blm_parts


LABEL = {"NPS": "National Park Service land", "FWS": "National wildlife refuge (US Fish and Wildlife Service)"}

NCA_OFFICIAL = {"Black Rock Desert / High Rock Canyon":
                "Black Rock Desert-High Rock Canyon Emigrant Trails National Conservation Area"}
# Recreation management areas kept as named overlays (the rest are planning zones, not rules).
REC_AREA_SUBTYPES = ("SRMA", "OHV Designated Area")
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


# What a recreation site means for camping (the `site` field of a DEVELOPED_REC overlay):
#   camp       developed or fee campground, cabin: marked sites only             -> caps at check
#   dispersed  the agency's own "camping area" (undeveloped, no fee)             -> does not downgrade a yes
#   trailhead  trailhead or staging area with no fee                             -> does not downgrade a yes
#   day_use    picnic or day-use site, visitor centre, resort, residence tract   -> no overnight camping
#   other      any other developed site                                          -> caps at check
FS_SITE = {"CAMPGROUND": "camp", "GROUP CAMPGROUND": "camp", "HORSE CAMP": "camp", "LOOKOUT/CABIN": "camp",
           "CAMPING AREA": "dispersed", "TRAILHEAD": "trailhead", "OHV STAGING AREA": "trailhead",
           "DAY USE AREA": "day_use", "PICNIC SITE": "day_use", "GROUP PICNIC SITE": "day_use",
           "INTERPRETIVE SITE": "day_use", "INTERPRETIVE SITE (ADMIN)": "day_use",
           "INTERPRETIVE VISITOR CENTER (MAJOR)": "day_use", "INTERPRETIVE VISITOR CENTER (MINOR)": "day_use",
           "INFO SITE/FEE STATION": "day_use", "OBSERVATION SITE": "day_use", "SWIMMING SITE": "day_use",
           "SNOWPARK": "day_use", "SNOWPLAY AREA": "day_use", "SKI AREA ALPINE": "day_use",
           "TARGET RANGE": "day_use", "HOTEL, LODGE, RESORT": "day_use", "RECREATION RESIDENCE": "day_use",
           "ORGANIZATION SITE": "day_use", "OTHER RECREATION CONCESSION SITE": "day_use",
           "SPECIALIZED SPORT SITE": "day_use", "DOCUMENTARY SITE": "day_use"}
DAY_USE_MAX_ACRES = 500            # a bigger "day use area" polygon is a trail system, not a site


def fs_site(p):
    site = FS_SITE.get((p.get("site_type") or "").upper(), "other")
    if site in ("dispersed", "trailhead") and p.get("fee_charged") == "Y":
        return "camp" if site == "dispersed" else "other"     # a fee site has its own rules
    return site


def blm_poly_site(p):
    # The BLM polygon layer has one type field (campground or day use area); the agency's own feature
    # name tells a primitive "camping area" or a trailhead from a developed campground.
    name = (p.get("FET_NAME") or "").lower()
    if p.get("FET_SUBTYPE") == "Campground" and re.search(r"camping areas?\b", name):
        return "dispersed"
    if p.get("FET_SUBTYPE") == "Campground" and re.search(r"trailhead|\bnth\b|\bsth\b", name):
        return "trailhead"
    if p.get("FET_SUBTYPE") == "Campground" or re.search(r"campground|campsite|group site", name):
        return "camp"
    return "day_use" if (p.get("GIS_ACRES") or 0) <= DAY_USE_MAX_ACRES else "other"


def acres(g):
    """Rough area in acres of a WGS84 geometry (flat-earth at its own latitude)."""
    if g.is_empty:
        return 0.0
    return g.area * 111320 * math.cos(math.radians(g.centroid.y)) * 110574 / 4046.86


def circle(x, y, r_m):
    kx, ky = 111320 * math.cos(math.radians(y)), 110574
    return Polygon([(x + r_m * math.cos(a * math.pi / 8) / kx, y + r_m * math.sin(a * math.pi / 8) / ky) for a in range(16)])


def build_overlays(clip, units, desig, open_parts, rule_ids, blm_parts):
    feats, counts, srma = [], {}, []

    def add(geom, kind, name, unit, src, do_clip=True, rule=None, extra=None):
        parts = clip.clip(geom) if do_clip else polys(geom)
        props = {"kind": kind, "name": name, "unit": unit, "src": src}
        if extra:
            props.update(extra)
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
        fname = " ".join((p.get("FET_NAME") or "").split())
        if f.get("geometry") and p.get("FET_SUBTYPE") in ("Campground", "Day Use Area"):
            add(shape(f["geometry"]), "DEVELOPED_REC", "%s (%s)" % (fname or "BLM site", p["FET_SUBTYPE"].lower()),
                (p.get("UNIT_NAME") or "").strip() or "BLM", "blm_rec_poly", extra={"site": blm_poly_site(p)})
        elif f.get("geometry") and p.get("ADMIN_ST") == "NV" and fname in REC_CLOSED:
            kind, n, unit, rule_opts = REC_CLOSED[fname]
            g = shape(f["geometry"])
            add(g, kind, n, unit, "blm_rec_poly", rule=next((r for r in rule_opts if r in rule_ids), None), extra={"rec": "srma"})
            srma.append((n, unit, p.get("FET_SUBTYPE"), g))
        elif f.get("geometry") and p.get("ADMIN_ST") == "NV" and p.get("FET_SUBTYPE") in REC_AREA_SUBTYPES:
            # Every Nevada special recreation management area and designated OHV area: these carry their
            # own rules (fees, closures, limits). The feature name is the zone, `unit` the area it belongs to;
            # a unit rule can match either. Extensive recreation management areas (ERMA) are left out:
            # they are the ordinary remainder of a district, not a rule area.
            n = REC_NAMED.get(fname, fname)
            unit = REC_NAMED.get(fname) or " ".join((p.get("UNIT_NAME") or "").split()) or n
            g = shape(f["geometry"])
            add(g, "SPECIAL_RULE", n, unit, "blm_rec_poly", extra={"rec": "srma"})
            srma.append((n, unit, p.get("FET_SUBTYPE"), g))
    for src, namef, sitef in (
            ("blm_rec_camp_pts", lambda p: "%s (campground)" % (p.get("FET_NAME") or "BLM campground").strip(), lambda p: "camp"),
            ("fs_rec_sites", lambda p: "%s (%s)" % ((p.get("site_name") or "USFS site").strip().title(),
                                                    (p.get("site_type") or "recreation site").lower()), fs_site)):
        unit = "BLM" if src.startswith("blm") else "USFS"
        for f in load(src):
            g = f.get("geometry")
            if not g or g["type"] != "Point":
                continue
            x, y = g["coordinates"][:2]
            if clip.prep.contains(Point(x, y)):
                site = sitef(f["properties"])
                counts["site:" + site] = counts.get("site:" + site, 0) + 1
                add(circle(x, y, REC_RADIUS_M), "DEVELOPED_REC", namef(f["properties"]), unit, src, do_clip=False,
                    extra={"site": site})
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
        # `cls` says whose unit this is, so the engine can apply that owner's rule (tribal, military: no).
        add(core, OVERLAY_KIND.get(cls, "SPECIAL_RULE"), name, name, "padus_units", do_clip=False, extra={"cls": cls})
    for cls, name, g in desig:                # state parks designated over another owner's land
        add(g, "STATE_PARK", name, name, "padus_units", do_clip=False)
    return feats, counts, srma_report(srma, blm_parts, clip)


def srma_report(srma, blm_parts, clip):
    """Print each recreation management area's size and the share of Nevada BLM land they cover."""
    if not srma:
        return {}
    blm_acres = sum(acres(p) for p in blm_parts)
    union = unary_union([unary_union(clip.clip(g)) for _, _, _, g in srma])
    up = prep(union)
    covered = sum(acres(p if up.contains(p) else p.intersection(union)) for p in blm_parts if up.intersects(p))
    print("recreation management areas (SRMA, OHV) as SPECIAL_RULE overlays: %d" % len(srma))
    for n, unit, sub, g in sorted(srma, key=lambda t: -acres(t[3])):
        print("   %10.0f acres  %-4s %-48s unit: %s" % (acres(g), sub[:4], n, unit))
    print("   BLM land in Nevada: %.1f M acres; inside these areas: %.2f M acres (%.1f%%)"
          % (blm_acres / 1e6, covered / 1e6, 100 * covered / blm_acres))
    return {"count": len(srma), "blm_acres": round(blm_acres), "blm_acres_inside": round(covered),
            "share_of_blm": round(covered / blm_acres, 4),
            "areas": [{"name": n, "unit": unit, "type": sub, "acres": round(acres(g))} for n, unit, sub, g in srma]}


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


def rle(row):
    """Run-length code one row of small integers: a letter per level, followed by the run length if over 1."""
    out, i, n = [], 0, len(row)
    while i < n:
        j = i
        while j < n and row[j] == row[i]:
            j += 1
        out.append(chr(97 + int(row[i])) + (str(j - i) if j - i > 1 else ""))
        i = j
    return "".join(out)


def build_context(cov, own):
    """Built-up context: for ~500 m cells, the share of private + local-government land within 1.5 km.

    Ownership is rasterised at ~250 m (cell centres); land in coverage with no polygon counts as private.
    The share is taken over the cells inside coverage in a 1.5 km disc. Open desert is 0; the railroad
    checkerboard is about 0.5; only a public parcel hemmed in by private or city land gets near 1."""
    import numpy as np
    w, s, e, n = cov.bounds
    nx, ny = int(math.ceil((e - w) / FINE_DX / 2)) * 2, int(math.ceil((n - s) / FINE_DY / 2)) * 2
    xs, ys = w + (np.arange(nx) + 0.5) * FINE_DX, s + (np.arange(ny) + 0.5) * FINE_DY
    code = np.zeros((ny, nx), np.uint8)          # 0 nothing, 1 other public, 2 private or local, 3 BLM, 4 USFS
    local = np.zeros((ny, nx), bool)             # city, county or district land: the sign of a town
    val = {"PRIVATE": 2, "LOCAL": 2, "BLM": 3, "USFS": 4}
    for ft in own:
        b = ft["bbox"]
        i0, i1 = max(0, int((b[0] - w) / FINE_DX)), min(nx, int((b[2] - w) / FINE_DX) + 1)
        j0, j1 = max(0, int((b[1] - s) / FINE_DY)), min(ny, int((b[3] - s) / FINE_DY) + 1)
        if i0 >= i1 or j0 >= j1:
            continue
        X, Y = np.meshgrid(xs[i0:i1], ys[j0:j1])
        m = shapely.contains_xy(Polygon(ft["rings"][0], ft["rings"][1:]), X, Y)
        v, sub = val.get(ft["cls"], 1), code[j0:j1, i0:i1]
        if ft["cls"] == "LOCAL":
            local[j0:j1, i0:i1] |= m
        if v == 2:
            sub[m & (sub == 0)] = 2              # a public polygon over the same cell wins (water over its owner)
        else:
            sub[m] = v
    X, Y = np.meshgrid(xs, ys)
    shapely.prepare(cov)
    inside = shapely.contains_xy(cov, X, Y)
    priv = (inside & ((code == 2) | (code == 0))).astype(np.float32)
    loc = (inside & local).astype(np.float32)
    insf = inside.astype(np.float32)
    rx = BUILTUP_R_M / (111320 * math.cos(math.radians((s + n) / 2)) * FINE_DX)
    ry = BUILTUP_R_M / (110574 * FINE_DY)
    num, den, nloc = np.zeros_like(priv), np.zeros_like(priv), np.zeros_like(priv)

    def shifted(a, dx, dy):
        out = np.zeros_like(a)
        ys0, ys1 = max(0, dy), min(ny, ny + dy)
        xs0, xs1 = max(0, dx), min(nx, nx + dx)
        out[ys0:ys1, xs0:xs1] = a[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
        return out

    for dy in range(-int(ry), int(ry) + 1):
        for dx in range(-int(rx), int(rx) + 1):
            if (dx / rx) ** 2 + (dy / ry) ** 2 <= 1:
                num += shifted(priv, dx, dy)
                den += shifted(insf, dx, dy)
                nloc += shifted(loc, dx, dy)
    share = np.where(den > 0, num / np.maximum(den, 1), 0)
    town = nloc >= TOWN_LOCAL_CELLS              # local-government land within the radius
    # the distribution on BLM and national forest land, to choose the threshold from
    stats = {}
    for name, v in (("BLM", 3), ("USFS", 4)):
        sel = (code == v) & inside
        cells, tw = share[sel], town[sel]
        ts = (0.3, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9)
        stats[name] = {"cells": int(cells.size),
                       "share_at_least": {("%.2f" % t): int((cells >= t).sum()) for t in ts},
                       "share_at_least_with_local_land_nearby": {("%.2f" % t): int(((cells >= t) & tw).sum()) for t in ts}}
        print("built-up share on %s land: %d cells of ~250 m (second column: with local-government land within %d m)"
              % (name, cells.size, BUILTUP_R_M))
        for t in ts:
            c, ct = int((cells >= t).sum()), int(((cells >= t) & tw).sum())
            print("   share >= %.2f: %7d cells (%.3f%%)   %6d (%.3f%%)" % (t, c, 100.0 * c / max(1, cells.size), ct, 100.0 * ct / max(1, cells.size)))
    coarse = share.reshape(ny // 2, 2, nx // 2, 2).mean(axis=(1, 3))
    ctown = town.reshape(ny // 2, 2, nx // 2, 2).any(axis=(1, 3))
    q = np.where(coarse >= BUILTUP_FLOOR, np.rint(coarse * BUILTUP_LEVELS), 0).astype(np.int16)
    q = np.where((q > 0) & ctown, q - 32, q)     # capital letter: local-government land nearby (a town)
    flagged = stats["BLM"]["share_at_least_with_local_land_nearby"]["%.2f" % BUILTUP_THRESHOLD]
    return {"builtup": {
        "what": "share of private + local-government land within %d m, on a grid; rows run south to north, "
                "each row west to east, run-length coded: a letter (a = 0 ... %s = 1.0, steps of 1/%d) then the "
                "run length when over 1. Shares below %.2f are stored as 0. A capital letter means city, county "
                "or district land lies within the same distance: the sign of a town rather than a ranch. "
                "The engine turns a yes into check only on a capital letter at or over the threshold."
                % (BUILTUP_R_M, chr(97 + BUILTUP_LEVELS), BUILTUP_LEVELS, BUILTUP_FLOOR),
        "w": round(w, 6), "s": round(s, 6), "dx": CTX_DX, "dy": CTX_DY, "nx": nx // 2, "ny": ny // 2,
        "radius_m": BUILTUP_R_M, "levels": BUILTUP_LEVELS, "threshold": BUILTUP_THRESHOLD, "src": "blm_sma",
        "stats": stats, "blm_share_flagged": round(flagged / max(1, stats["BLM"]["cells"]), 5),
        "rows": [rle(r) for r in q]}}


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
    # Coverage reaches ~300 m past the outline: the county lines, the ownership layer and the park
    # boundaries do not agree to the metre on the state line, and the strip holds the neighbours' real data.
    cov = nv.buffer(COVER_PAD)
    cov = Polygon(max(polys(cov), key=lambda p: p.area).exterior)
    clip = Clipper(cov)

    rules_path = os.path.join(ROOT, "rules", "nv.json")
    rule_ids = {r["id"] for r in json.load(open(rules_path))["rules"]} if os.path.exists(rules_path) else set()
    units, desig = padus_units(clip)
    own, own_counts, open_parts, named, blm_parts = build_ownership(clip, units)
    ov, ov_counts, srma = build_overlays(clip, units, desig, open_parts, rule_ids, blm_parts)
    roads = build_roads(clip)
    context = build_context(cov, own)

    sizes = {
        "ownership.json": dump("ownership.json", {"features": own}),
        "overlays.json": dump("overlays.json", {"features": ov}),
        "roads.json": dump("roads.json", {"src": "fs_mvum_roads", "features": roads}),
        "context.json": dump("context.json", context),
    }
    sources = []
    for k, v in INDEX.items():
        if k == "nv_state":
            continue
        sources.append({"id": k, "name": v["name"], "url": v["url"], "date": v["retrieved"],
                        "date_kind": "retrieved from the live service on this date; the service publishes no edition date",
                        "features_downloaded": v["count"]})
    w, s, e, n = cov.bounds
    meta = {
        "state": "NV", "bbox": [round(w, ND), round(s, ND), round(e, ND), round(n, ND)],
        "built": datetime.date.today().isoformat(), "sources": sources,
        "coverage": [ring(cov.simplify(0.00002).exterior.coords)],
        "coverage_note": "Nevada county outline (Census Bureau) widened by about %d m" % round(COVER_PAD * 100000),
        "recreation_management_areas": srma,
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
            "Recreation site points are drawn as %d m circles. Each developed recreation overlay has a `site` field (camp, dispersed, trailhead, day_use, other) from the source's site type and fee fields." % REC_RADIUS_M,
            "BLM special recreation management areas and designated OHV areas are SPECIAL_RULE overlays (rec: srma); extensive recreation management areas are left out.",
            "context.json holds the built-up grid: share of private + local-government land within %d m, in ~500 m cells." % BUILTUP_R_M,
            "The pack reaches about 300 m past the state outline, with the neighbouring states' real ownership data in that strip.",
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
