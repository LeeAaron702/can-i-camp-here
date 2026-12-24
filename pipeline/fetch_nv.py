#!/usr/bin/env python3
"""Download the raw public layers for the Nevada pack into data/raw/nv/.

Sources are ArcGIS REST services of the BLM (gis.blm.gov, national and Nevada
state office), the US Forest Service (apps.fs.usda.gov) and the USGS Protected
Areas Database of the US as hosted on services.arcgis.com (unit names for parks,
refuges, military, tribal, state and local land). Every layer is queried by Nevada's bounding box,
paged with resultOffset, as GeoJSON in WGS84. Downloads are cached: delete a
file in data/raw/nv/ (or pass --force) to fetch it again.

    python3 pipeline/fetch_nv.py [--force]
"""
import json, os, sys, time, datetime, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw", "nv")
BBOX = (-120.01, 34.99, -114.03, 42.01)  # Nevada, with a small margin
BLM = "https://gis.blm.gov/arcgis/rest/services"
FS = "https://apps.fs.usda.gov/arcx/rest/services/EDW"
BLM_NV = "https://gis.blm.gov/nvarcgis/rest/services"
PADUS = "https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/PADUS_Protection_Status_by_GAP_Status_Code/FeatureServer/0"
# PAD-US managers that the BLM ownership layer leaves unnamed or lumps together.
PADUS_WHERE = ("MngNm_Desc IN ('National Park Service','U.S. Fish and Wildlife Service','Department of Defense',"
               "'Department of Energy','American Indian Lands','Bureau of Reclamation','Army Corps of Engineers') "
               "OR MngTp_Desc IN ('State','Local Government','Regional Agency Special District')")
# Server-side generalisation in degrees (~7-9 m in Nevada): keeps borders honest.
OFFSET = 0.00008

# id, name, layer url, where, out fields, geometry kind, fetch mode
LAYERS = [
    dict(id="nv_counties", name="Census Bureau county boundaries (Nevada outline), served by BLM",
         url=BLM + "/admin_boundaries/BOC_Natl_CountyBoundaries/MapServer/0", where="STATEFP='32'",
         fields="NAME,STATEFP,GEOID", bbox=False, offset=0.00002),
    dict(id="blm_sma", name="BLM National Surface Management Agency (ownership)",
         url=BLM + "/lands/BLM_Natl_SMA_LimitedScale/MapServer/1", fields="*", by_id=True),
    dict(id="blm_wilderness", name="BLM NLCS Wilderness Areas",
         url=BLM + "/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/0", fields="NLCS_NAME,ADMIN_ST,DESIG_DATE"),
    dict(id="blm_wsa", name="BLM NLCS Wilderness Study Areas",
         url=BLM + "/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/1", fields="NLCS_NAME,ADMIN_ST,WSA_RCMND"),
    dict(id="blm_nm_nca", name="BLM NLCS National Monuments, National Conservation Areas and similar",
         url=BLM + "/lands/BLM_Natl_NLCS_NM_NCA_poly/MapServer/1", fields="NCA_NAME,Label,sma_code,STATE_ADMN,STATE_GEOG"),
    dict(id="blm_acec", name="BLM Areas of Critical Environmental Concern (designated)",
         url=BLM + "/lands/BLM_Natl_ACEC/MapServer/0", fields="ACEC_NAME,LUP_NAME,ROD_DATE,ADMIN_ST"),
    dict(id="blm_rec_poly", name="BLM Recreation Sites (polygons)",
         url=BLM + "/recreation/BLM_Natl_Recs_poly/MapServer/1",
         fields="FET_TYPE,FET_SUBTYPE,FET_NAME,ADMIN_ST,UNIT_NAME,GIS_ACRES"),
    dict(id="blm_rec_camp_pts", name="BLM Recreation Sites: campgrounds (points)",
         url=BLM + "/recreation/BLM_Natl_Recs_pts/MapServer/2", fields="*", points=True),
    dict(id="nv_sma_water", name="BLM Nevada Surface Management Agency: water bodies",
         url=BLM_NV + "/BLM_Nevada_Surface_Management_Agency/BLM_Nevada_Surface_Management_Agency/MapServer/0",
         where="ABBR='WTR'", fields="NAME,ABBR", bbox=False, by_id=True),
    dict(id="padus_units", name="USGS Protected Areas Database of the US (PAD-US), named units of park, refuge, "
                                "military, tribal, state and local managers",
         url=PADUS, where=PADUS_WHERE, page=200,
         fields="Category,FeatClass,Unit_Nm,Pub_Access,MngTp_Desc,MngNm_Desc,DesTp_Desc,GIS_Acres"),
    dict(id="fs_forests", name="USFS Administrative Forest Boundaries",
         url=FS + "/EDW_ForestSystemBoundaries_01/MapServer/0", fields="forestname,forestorgcode"),
    dict(id="fs_wilderness", name="USFS National Wilderness Areas",
         url=FS + "/EDW_Wilderness_01/MapServer/0", fields="wildernessname,boundarystatus"),
    dict(id="fs_designated", name="USFS Other National Designated Areas (NRAs etc.)",
         url=FS + "/EDW_OtherNationalDesignatedArea_01/MapServer/0", fields="areatype,areaname,fullname"),
    dict(id="fs_special", name="USFS Special Interest Management Areas",
         url=FS + "/EDW_SpecialInterestManagementArea_01/MapServer/0", fields="areatype,areaname,actiondate"),
    dict(id="fs_rec_sites", name="USFS Recreation Sites (INFRA, points)",
         url=FS + "/EDW_RecInfraRecreationSites_02/MapServer/0", points=True,
         fields="site_name,site_type,development_status,development_scale,fee_charged,managing_org,edw_last_modify"),
    dict(id="fs_mvum_roads", name="USFS Motor Vehicle Use Map: Roads",
         url=FS + "/EDW_MVUM_01/MapServer/1", page=1000,
         fields="id,name,symbol,mvum_symbol_name,seasonal,passengervehicle_datesopen,"
                "highclearancevehicle_datesopen,forestname,districtname,sbs_symbol_name,routestatus"),
]


def get(url, params, tries=5):
    data = urllib.parse.urlencode(params).encode()
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": "camp-pack-builder/1.0"})
            with urllib.request.urlopen(req, timeout=180) as r:
                d = json.loads(r.read().decode("utf-8"))
            if isinstance(d, dict) and d.get("error"):
                raise RuntimeError(str(d["error"])[:300])
            return d
        except Exception as e:  # network or server error: back off and retry
            last = e
            time.sleep(2 + 4 * i)
    raise RuntimeError("giving up on %s: %s" % (url, last))


def base_params(layer):
    p = {"where": layer.get("where", "1=1"), "outFields": layer.get("fields", "*"), "outSR": "4326"}
    if layer.get("bbox", True):
        p.update(geometry=",".join(map(str, BBOX)), geometryType="esriGeometryEnvelope",
                 inSR="4326", spatialRel="esriSpatialRelIntersects")
    return p


def geom_params(layer):
    if layer.get("points"):
        return {"geometryPrecision": "6"}
    return {"geometryPrecision": "6", "maxAllowableOffset": str(layer.get("offset", OFFSET))}


def fetch_paged(layer):
    feats, off, page = [], 0, layer.get("page", 500)
    while True:
        p = base_params(layer)
        p.update(geom_params(layer))
        p.update(f="geojson", resultOffset=str(off), resultRecordCount=str(page), orderByFields="")
        d = get(layer["url"] + "/query", p)
        got = d.get("features", [])
        feats += got
        more = d.get("exceededTransferLimit") or (d.get("properties") or {}).get("exceededTransferLimit")
        print("   %s: +%d (total %d)" % (layer["id"], len(got), len(feats)), flush=True)
        if not got or (len(got) < page and not more):
            break
        off += len(got)
    return feats


def fetch_by_id(layer):
    """Heavy dissolved polygons: list the object ids, then fetch them one at a time."""
    p = base_params(layer)
    p.update(returnIdsOnly="true", f="json")
    ids = sorted(get(layer["url"] + "/query", p).get("objectIds") or [])
    print("   %s: %d object ids" % (layer["id"], len(ids)), flush=True)

    def one(oid):
        q = {"objectIds": str(oid), "outFields": layer.get("fields", "*"), "outSR": "4326", "f": "geojson"}
        q.update(geom_params(layer))
        return get(layer["url"] + "/query", q).get("features", [])

    feats = []
    with ThreadPoolExecutor(max_workers=3) as ex:
        for i, fs in enumerate(ex.map(one, ids)):
            feats += fs
            if i % 20 == 0:
                print("   %s: %d/%d" % (layer["id"], i + 1, len(ids)), flush=True)
    if len(feats) != len(ids):
        raise RuntimeError("%s: expected %d features, got %d" % (layer["id"], len(ids), len(feats)))
    return feats


def main():
    force = "--force" in sys.argv
    os.makedirs(RAW, exist_ok=True)
    idx_path = os.path.join(RAW, "_index.json")
    index = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    failed = []
    for layer in LAYERS:
        out = os.path.join(RAW, layer["id"] + ".geojson")
        if os.path.exists(out) and not force and layer["id"] in index:
            print("cached  ", layer["id"])
            continue
        print("fetching", layer["id"], flush=True)
        try:
            feats = fetch_by_id(layer) if layer.get("by_id") else fetch_paged(layer)
        except Exception as e:
            print("FAILED  ", layer["id"], e)
            failed.append(layer["id"])
            continue
        with open(out, "w") as f:
            json.dump({"type": "FeatureCollection", "features": feats}, f)
        index[layer["id"]] = {"name": layer["name"], "url": layer["url"], "count": len(feats),
                              "retrieved": datetime.date.today().isoformat()}
        json.dump(index, open(idx_path, "w"), indent=1)
        print("   wrote %s (%d features, %.1f MB)" % (out, len(feats), os.path.getsize(out) / 1e6))
    if failed:
        print("FAILED LAYERS:", ", ".join(failed))
        sys.exit(2)


if __name__ == "__main__":
    main()
