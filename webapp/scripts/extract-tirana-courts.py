"""Read outdoor, single-sport Tirana pitches from the reviewed Albania extract."""
import argparse
import hashlib
import json
import math
from pathlib import Path

import osmium

SHA = "93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf"
OUT = Path(__file__).with_name("tirana-court-outlines.mjs")


def extract(path):
    with path.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != SHA:
            raise ValueError("Expected the 12 December 2026 Albania extract")
    ways = (osmium.FileProcessor(str(path)).with_locations()
            .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
            .with_filter(osmium.filter.TagFilter(("leisure", "pitch"))))
    rows = []
    for way in ways:
        if not way.is_closed() or len(way.nodes) < 5:
            continue
        tags = way.tags
        sport = tags.get("sport")
        if sport not in ("soccer", "tennis", "basketball", "volleyball", "beachvolleyball"):
            continue
        if (any(tags.get(k, "no") != "no" for k in ("covered", "building", "indoor"))
                or tags.get("level", "0") != "0" or tags.get("layer", "0") != "0"):
            continue
        ring = [[round((n.lon - 19.8188) * 111320 * math.cos(math.radians(41.3275)), 2),
                 round((41.3275 - n.lat) * 111320, 2)] for n in way.nodes][:-1]
        if all(-5624 < x < 4983 and -5322 < z < 4774 for x, z in ring):
            rows.append([way.id, sport, tags.get("surface"), ring])
    header = ("// © OpenStreetMap contributors, ODbL. Extracted by extract-tirana-courts.py.\n"
              "// OSM way, sport, optional surface and source ring in city coordinates.\n"
              "export const OUTLINES = [\n")
    return header + "".join("  " + json.dumps(row, separators=(",", ":")) + ",\n"
                            for row in sorted(rows)) + "];\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = extract(args.source)
    if args.check:
        if data != OUT.read_text():
            raise SystemExit("Pitch extract has changed")
    else:
        OUT.write_text(data)
