#!/usr/bin/env python3
"""Offline gap triage, not an importer. Requires Shapely 2.x."""
import argparse
import collections
import gzip
import hashlib
import json
import math
from pathlib import Path

from shapely.affinity import affine_transform
from shapely.geometry import LineString, Polygon, box, shape
from shapely.strtree import STRtree

# Independently defined bounding box for the two requested corridor neighborhoods.
DEFAULT_BOUNDS = (19.8260, 41.3240, 19.8394, 41.3264)


def scan(worlds, lines, bounds=DEFAULT_BOUNDS):
    """Find plausible footprint gaps without mistaking candidates for verified buildings."""
    lat, lon = worlds[0]["origin"]
    if any(w["origin"] != [lat, lon] for w in worlds):
        raise ValueError("World origins differ; align the layers before comparing them")
    sy = 111320.0
    sx = sy * math.cos(math.radians(lat))

    def project(g):
        return affine_transform(g, [sx, 0, 0, -sy, -lon * sx, lat * sy])

    scope = project(box(*bounds))
    building_scope, road_scope = scope.buffer(15), scope.buffer(30)
    buildings, roads = {}, {}
    for world in worlds:
        for row in world["buildings"]:
            if len(row.get("p", [])) < 3:
                continue
            p = Polygon(row["p"])
            if p.is_valid and p.intersects(building_scope):
                buildings[p.wkb] = p
        for road in world["roads"]:
            if road.get("bridge") or road.get("tunnel") or road["a"] == road["b"]:
                continue
            segment = LineString([road["a"], road["b"]])
            if segment.intersects(road_scope):
                corridor = segment.buffer(max(4.0, (road.get("w") or road.get("width") or 6.0) / 2.0 + 2.0))
                roads[corridor.wkb] = corridor
    occupied, circulation = STRtree(list(buildings.values())), STRtree(list(roads.values()))
    counts = collections.Counter()
    candidates = []
    seen = set()
    for line in lines:
        row = json.loads(line)
        raw = shape(row["geometry"])
        if raw.geom_type != "Polygon" or raw.is_empty or not raw.is_valid:
            continue
        if not (bounds[0] <= raw.bounds[0] <= raw.bounds[2] <= bounds[2]
                and bounds[1] <= raw.bounds[1] <= raw.bounds[3] <= bounds[3]):
            continue
        identity = hashlib.sha256(raw.normalize().wkb).hexdigest()
        if identity in seen:
            continue
        seen.add(identity)
        p = project(raw)
        if not scope.covers(p):
            continue
        counts["in_scope"] += 1
        if p.area < 55:
            counts["below_review_area"] += 1
        elif len(occupied.query(p.buffer(2), predicate="intersects")):
            counts["near_existing_building"] += 1
        elif len(circulation.query(p, predicate="intersects")):
            counts["near_circulation"] += 1
        else:
            counts["candidate"] += 1
            candidates.append({
                "id": identity[:16],
                "reviewCenter": [round(raw.centroid.y, 7), round(raw.centroid.x, 7)],
                "areaM2": round(p.area, 2),
                "sourceHeightM": row.get("properties", {}).get("height"),
                "sourceConfidence": row.get("properties", {}).get("confidence"),
                "status": "needs_current_structure_and_height_verification",
            })
    return {"counts": dict(sorted(counts.items())), "candidates": sorted(
        candidates, key=lambda r: (-r["areaM2"], r["id"]))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("world_snapshot", type=Path, help="JSON array of runtime world exports")
    parser.add_argument("footprints", type=Path, help="Local Microsoft tile, gzip GeoJSONL")
    parser.add_argument("--bounds", nargs=4, type=float, default=DEFAULT_BOUNDS,
                        metavar=("WEST", "SOUTH", "EAST", "NORTH"))
    args = parser.parse_args()
    worlds = json.loads(args.world_snapshot.read_text())
    if not worlds or not (-180 <= args.bounds[0] < args.bounds[2] <= 180
                          and -90 <= args.bounds[1] < args.bounds[3] <= 90):
        parser.error("Expected at least one world and ordered geographic bounds")
    with gzip.open(args.footprints, "rt") as f:
        print(json.dumps(scan(worlds, f, args.bounds), indent=2))


if __name__ == "__main__":
    main()
