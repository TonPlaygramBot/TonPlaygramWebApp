#!/usr/bin/env python3
"""Cross-check candidate footprints against local licensed handoff data (Shapely 2.x)."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET

from shapely.geometry import Polygon, shape
from shapely.strtree import STRtree

def find_candidates(queue, lines, bounds):
    candidates = {}
    west, south, east, north = bounds
    wanted = {r["id"] for r in queue["candidates"]}
    for line in lines:
        geometry = shape(json.loads(line)["geometry"])
        if geometry.geom_type != "Polygon" or geometry.is_empty or not geometry.is_valid:
            continue
        if not (west <= geometry.bounds[0] and geometry.bounds[2] <= east
                and south <= geometry.bounds[1] and geometry.bounds[3] <= north):
            continue
        key = hashlib.sha256(geometry.normalize().wkb).hexdigest()[:16]
        if key in wanted:
            candidates[key] = geometry
    if candidates.keys() != wanted:
        raise ValueError(f"Missing candidate footprints: {sorted(wanted - candidates.keys())}")
    return candidates

def osm_buildings(path):
    root = ET.parse(path).getroot()
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.findall("node")}
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        if tags.get("building") in {None, "no"} and tags.get("building:part") in {None, "no"}:
            continue
        refs = [n.get("ref") for n in w.findall("nd")]
        if len(refs) < 4 or refs[0] != refs[-1] or not all(r in nodes for r in refs):
            continue
        p = Polygon([nodes[r] for r in refs])
        if p.is_valid and not p.is_empty:
            yield p, {"id": w.get("id"), "height": tags.get("height"), "num_floors": tags.get("building:levels")}

def check(candidates, features):
    geometries, details = zip(*features) if features else ([], [])
    index = STRtree(geometries)
    result = {}
    for ident, p in candidates.items():
        hits = []
        for i in index.query(p, predicate="intersects"):
            g = geometries[i]
            overlap = p.intersection(g).area
            if not overlap:
                continue
            ratio = overlap / (p.area + g.area - overlap)
            hits.append({"iou": round(ratio, 4), **details[i]})
        result[ident] = sorted(hits, key=lambda h: (-h["iou"], str(h["id"])))
    return result

def source_rows(path):
    for row in json.loads(Path(path).read_text()):
        p = shape(row["geometry"])
        if p.geom_type in {"Polygon","MultiPolygon"} and p.is_valid and not p.is_empty:
            yield p, {k: v for k, v in row.items() if k != "geometry"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("queue", type=Path)
    parser.add_argument("microsoft_tile", type=Path)
    parser.add_argument("osm_xml", type=Path)
    parser.add_argument("--bounds", type=float, nargs=4, required=True,
                        metavar=("WEST", "SOUTH", "EAST", "NORTH"))
    parser.add_argument("--overture-buildings", type=Path)
    parser.add_argument("--overture-parts", type=Path)
    args = parser.parse_args()
    west, south, east, north = args.bounds
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        parser.error("Expected ordered geographic bounds")
    queue = json.loads(args.queue.read_text())
    with gzip.open(args.microsoft_tile, "rt") as lines:
        candidates = find_candidates(queue, lines, args.bounds)
    result = {"osmWays": check(candidates, list(osm_buildings(args.osm_xml)))}
    for kind, source in (("building", args.overture_buildings), ("building_part", args.overture_parts)):
        if source is not None:
            result[kind] = check(candidates, list(source_rows(source)))
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
