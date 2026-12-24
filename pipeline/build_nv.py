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


# ---- names for units the ownership layer leaves unnamed (hand-labelled, by position) ----
def nps_name(x, y):
    if y > 36.25 and -115.5 < x < -115.05: return "Tule Springs Fossil Beds National Monument"
    if x > -115.05 and y < 36.9: return "Lake Mead National Recreation Area"
    if x > -114.6 and y > 38.5: return "Great Basin National Park"
    if x < -116.2 and 36.0 < y < 37.7: return "Death Valley National Park"
    return "National Park Service land"


def fws_name(x, y):
    if y > 41.2 and x < -118.4: return "Sheldon National Wildlife Refuge"
    if 39.9 < y < 40.5 and -115.7 < x < -115.2: return "Ruby Lake National Wildlife Refuge"
    if 39.3 < y < 40.0 and -118.8 < x < -118.1: return "Stillwater National Wildlife Refuge"
    if 39.85 < y < 40.05 and -119.6 < x < -119.4: return "Anaho Island National Wildlife Refuge"
    if 36.3 < y < 36.55 and -116.45 < x < -116.2: return "Ash Meadows National Wildlife Refuge"
    if 37.18 < y < 37.4 and -115.2 < x < -115.05: return "Pahranagat National Wildlife Refuge"
    if 36.65 < y < 36.75 and -114.8 < x < -114.65: return "Moapa Valley National Wildlife Refuge"
    if 36.2 < y < 37.4 and -116.0 < x < -114.85: return "Desert National Wildlife Refuge"
    return "National wildlife refuge (US Fish and Wildlife Service)"


def dod_name(x, y):
    if 38.3 < y < 38.75 and -118.95 < x < -118.35: return "Hawthorne Army Depot"
    if 38.9 < y < 40.2 and -118.9 < x < -117.5: return "Fallon Range Training Complex"
    if 36.5 < y < 36.65 and -115.8 < x < -115.55: return "Creech Air Force Base"
    if 36.15 < y < 36.45 and -115.15 < x < -114.8: return "Nellis Air Force Base"
    if 36.4 < y < 38.1 and -117.2 < x < -114.9: return "Nevada Test and Training Range"
    return None


def tribal_name(x, y):
    if 39.6 < y < 40.6 and -119.95 < x < -119.1: return "Pyramid Lake Paiute Reservation"
    return None


def state_park(x, y):
    if 36.33 < y < 36.56 and -114.72 < x < -114.38: return "Valley of Fire State Park"
    if 39.16 < y < 39.22 and -114.73 < x < -114.66: return "Cave Lake State Park"
    if 37.99 < y < 38.08 and -114.24 < x < -114.14: return "Spring Valley State Park"
    return None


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


def build_ownership(clip):
    forests = [(prep(shape(f["geometry"])), f["properties"]["forestname"]) for f in load("fs_forests") if f.get("geometry")]
    feats, counts = [], {}
    for f in load("blm_sma"):
        if not f.get("geometry"):
            continue
        code = (f["properties"].get("ADMIN_AGENCY_CODE") or "UND").strip()
        cls, label = AGENCY.get(code, ("OTHER_FED", "Other federal land (%s)" % code))
        for p in clip.clip(shape(f["geometry"])):
            rp = p.representative_point()
            name = label
            if cls == "NPS": name = nps_name(rp.x, rp.y)
            elif cls == "FWS": name = fws_name(rp.x, rp.y)
            elif cls == "USFS":
                name = next((n for g, n in forests if g.contains(rp)), "National forest land")
            elif cls == "DOD": name = dod_name(rp.x, rp.y) or label
            elif cls == "DOE": name = "Nevada National Security Site"
            elif cls == "TRIBAL": name = tribal_name(rp.x, rp.y) or label
            elif cls == "STATE" and state_park(rp.x, rp.y):
                cls_f, name = "STATE_PARK", state_park(rp.x, rp.y)
            cls_f = "STATE_PARK" if (cls == "STATE" and name.endswith("State Park")) else cls
            for t in tiles(p):
                ft = to_feature(t, {"cls": cls_f, "name": name, "src": "blm_sma"})
                if ft:
                    feats.append(ft)
                    counts[cls_f] = counts.get(cls_f, 0) + 1
    return feats, counts


NCA_OFFICIAL = {"Black Rock Desert / High Rock Canyon":
                "Black Rock Desert-High Rock Canyon Emigrant Trails National Conservation Area"}
# Recreation management areas kept as named overlays (the rest are planning zones, not rules).
REC_NAMED = {"Big Dune": "Big Dune", "Las Vegas Valley": "Las Vegas Valley SRMA",
             "Sand Mountain Recreation Area OHV": "Sand Mountain Recreation Area"}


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


def build_overlays(clip):
    feats, counts = [], {}

    def add(geom, kind, name, unit, src, do_clip=True):
        parts = clip.clip(geom) if do_clip else polys(geom)
        for p in parts:
            for t in tiles(p):
                ft = to_feature(t, {"kind": kind, "name": name, "unit": unit, "src": src})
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
            add(shape(f["geometry"]), "DEVELOPED_REC", "%s (%s)" % ((p.get("FET_NAME") or "BLM site").strip(), p["FET_SUBTYPE"].lower()), "BLM", "blm_rec_poly")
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
                          "dispersed": None,   # the published MVUM road data carries no dispersed-camping field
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

    own, own_counts = build_ownership(clip)
    ov, ov_counts = build_overlays(clip)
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
        "missing_layers": MISSING,
        "notes": [
            "Ownership is the BLM Surface Management Agency layer: a surface manager, not a title search. Small private inholdings and recent exchanges can be missing.",
            "State land is not split into state parks and wildlife areas; local government land is mostly absent from the source and reads as private.",
            "NPS, FWS, military, DOE, Pyramid Lake and three state park names are hand-labelled by position because the source leaves them blank.",
            "MVUM roads carry no dispersed-camping attribute in the published service; dispersed is null.",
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
