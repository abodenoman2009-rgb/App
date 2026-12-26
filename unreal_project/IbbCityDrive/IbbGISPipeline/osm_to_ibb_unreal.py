"""
IBB CITY DRIVE - OpenStreetMap / GeoJSON to Unreal Engine 5 Import Pipeline.

Transforms licensed OpenStreetMap road ways and Digital Elevation Model (DEM)
heights into a consistent local Unreal Engine centimeter coordinate JSON file
anchored at central Ibb City, Yemen (13.9667 N, 44.1667 E).

Usage:
  python3 osm_to_ibb_unreal.py --osm ibb_roads.geojson --out ibb_ue5_splines.json
"""

import argparse
import json
import math
from pathlib import Path

ORIGIN_LAT = 13.9667
ORIGIN_LON = 44.1667
ORIGIN_ELEV_M = 2050.0
METERS_PER_DEG_LAT = 110640.0
METERS_PER_DEG_LON = 108100.0

ROAD_WIDTH_DEFAULTS = {
    "trunk": 1400.0,
    "primary": 1300.0,
    "secondary": 1100.0,
    "tertiary": 900.0,
    "residential": 700.0,
    "unclassified": 650.0,
}


def latlon_to_ue_cm(lat: float, lon: float, elev_m: float = ORIGIN_ELEV_M):
    east_m = (lon - ORIGIN_LON) * METERS_PER_DEG_LON
    north_m = (lat - ORIGIN_LAT) * METERS_PER_DEG_LAT
    up_m = elev_m - ORIGIN_ELEV_M
    return {
        "x": round(east_m * 100.0, 2),
        "y": round(-north_m * 100.0, 2),
        "z": round(up_m * 100.0, 2),
    }


def convert_geojson(input_path: Path, output_path: Path) -> None:
    data = json.loads(input_path.read_text(encoding="utf-8"))
    roads = []
    buildings = []
    total_len_m = 0.0

    for feat in data.get("features", []):
        props = feat.get("properties", {})
        geom = feat.get("geometry", {})
        gtype = geom.get("type")

        if gtype == "LineString" and "highway" in props:
            hw = props["highway"]
            coords = geom.get("coordinates", [])
            ue_pts = [latlon_to_ue_cm(c[1], c[0], c[2] if len(c) > 2 else ORIGIN_ELEV_M) for c in coords]
            seg_len = 0.0
            for i in range(1, len(ue_pts)):
                dx = (ue_pts[i]["x"] - ue_pts[i - 1]["x"]) / 100.0
                dy = (ue_pts[i]["y"] - ue_pts[i - 1]["y"]) / 100.0
                seg_len += math.hypot(dx, dy)
            total_len_m += seg_len
            roads.append({
                "osm_id": feat.get("id", props.get("@id", "")),
                "name": props.get("name:ar") or props.get("name") or hw,
                "highway": hw,
                "width_cm": ROAD_WIDTH_DEFAULTS.get(hw, 700.0),
                "lanes": int(props.get("lanes", 2)) if str(props.get("lanes", "")).isdigit() else 2,
                "points_ue_cm": ue_pts,
                "length_m": round(seg_len, 2),
            })
        elif gtype == "Polygon" and "building" in props:
            ring = geom.get("coordinates", [[]])[0]
            ue_ring = [latlon_to_ue_cm(c[1], c[0], c[2] if len(c) > 2 else ORIGIN_ELEV_M) for c in ring]
            levels = props.get("building:levels")
            height_m = float(levels) * 3.2 if levels and str(levels).replace(".", "").isdigit() else 10.5
            buildings.append({
                "osm_id": feat.get("id", props.get("@id", "")),
                "name": props.get("name:ar") or props.get("name") or "",
                "levels": levels or 3,
                "height_cm": round(height_m * 100.0, 1),
                "footprint_ue_cm": ue_ring,
            })

    out = {
        "origin_wgs84": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON, "elev_m": ORIGIN_ELEV_M},
        "source_attribution": "OpenStreetMap contributors (ODbL). Verify DEM attribution before redistribution.",
        "validation_summary": {
            "road_count": len(roads),
            "building_count": len(buildings),
            "total_road_km": round(total_len_m / 1000.0, 3),
        },
        "roads": roads,
        "buildings": buildings,
    }
    output_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Exported {len(roads)} roads ({out['validation_summary']['total_road_km']} km) and {len(buildings)} buildings to {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Convert OSM GeoJSON to UE5 Ibb City splines JSON")
    parser.add_argument("--osm", required=True, type=Path, help="Input OSM GeoJSON file")
    parser.add_argument("--out", required=True, type=Path, help="Output UE5 JSON path")
    args = parser.parse_args()
    convert_geojson(args.osm, args.out)
