#!/usr/bin/env python3
"""Build a citywide review queue for both map variants, without editing either game."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import importlib.util
import json
import math
from pathlib import Path

spec = importlib.util.spec_from_file_location("tirana_gaps", Path(__file__).with_name("audit-tirana-building-gaps.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

CELL_METERS = 500


def cell_index(x, z):
    return math.floor(x / CELL_METERS), math.floor(z / CELL_METERS)


def grid_inputs(worlds):
    lat, lon = worlds[0]["origin"]
    if any(w["origin"] != [lat, lon] for w in worlds):
        raise ValueError("World origins differ; align the layers before comparing them")
    active = set()
    sy = 111320.0
    sx = sy * math.cos(math.radians(lat))

    # Index each cell a world input could intersect, including boundary-crossing segments.
    def add(points):
        if not points:
            return
        min_x, min_z = cell_index(min(p[0] for p in points), min(p[1] for p in points))
        max_x, max_z = cell_index(max(p[0] for p in points), max(p[1] for p in points))
        active.update((x, z) for x in range(min_x, max_x + 1) for z in range(min_z, max_z + 1))

    for world in worlds:
        for building in world["buildings"]:
            add(building["p"])
        for road in world["roads"]:
            add((road["a"], road["b"]))

    if not active:
        raise ValueError("No map cells found")
    x0, x1 = min(x for x, _ in active), max(x for x, _ in active) + 1
    z0, z1 = min(z for _, z in active), max(z for _, z in active) + 1
    bounds = (lon + x0 * CELL_METERS / sx, lat - z1 * CELL_METERS / sy,
              lon + x1 * CELL_METERS / sx, lat - z0 * CELL_METERS / sy)
    return active, bounds, (lat, lon, sx, sy)


def report(worlds, lines, *, sample_limit=3):
    active, bounds, (lat, lon, sx, sy) = grid_inputs(worlds)
    results = audit.scan(worlds, lines, bounds)
    groups = defaultdict(list)
    outside = 0
    for candidate in results["candidates"]:
        y, x = candidate["reviewCenter"]
        cell = cell_index((x - lon) * sx, (lat - y) * sy)
        if cell in active:
            groups[cell].append(candidate)
        else:
            outside += 1
    return {
        "method": "development_only_candidates_within_active_map_cells",
        "cellMeters": CELL_METERS,
        "bounds": [round(x, 8) for x in bounds],
        "origin": [lat, lon],
        "activeCells": len(active),
        "cellsWithCandidates": len(groups),
        "boundingRectangleSourceCounts": results["counts"],
        "candidatesInActiveCells": sum(map(len, groups.values())),
        "candidatesOutsideActiveCells": outside,
        "cells": [
            {"cell": [x, z], "candidateCount": len(groups[x, z]),
             "priority": groups[x, z][:sample_limit] }
            for x, z in sorted(active)
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("worlds", type=Path)
    parser.add_argument("tiles", type=Path, nargs="*")
    parser.add_argument("--bounds-only", action="store_true")
    parser.add_argument("--sample-limit", type=int, default=3)
    args = parser.parse_args()
    worlds = json.loads(args.worlds.read_text())
    if not worlds or args.sample_limit < 0 or not (args.tiles or args.bounds_only):
        parser.error("Expected world snapshots and at least one source tile unless showing bounds")
    if args.bounds_only:
        print(json.dumps(grid_inputs(worlds)[1]))
        return
    def lines():
        for tile in args.tiles:
            with gzip.open(tile, "rt") as f:
                yield from f
    result = report(worlds, lines(), sample_limit=args.sample_limit)
    result["sourceTiles"] = []
    for tile in args.tiles:
        with tile.open("rb") as f:
            result["sourceTiles"].append({"file": tile.name, "sha256": hashlib.file_digest(f, "sha256").hexdigest()})
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
