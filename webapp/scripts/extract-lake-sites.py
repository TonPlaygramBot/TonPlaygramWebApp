"""Reproduce the six surveyed Lake Park outlines from the reviewed Geofabrik PBF."""
import argparse
import hashlib
import json
import math
from pathlib import Path

import osmium

SOURCE = "93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf"
PIERS = {477566386, 477566387, 668630372}
WETLANDS = {473807161, 473807162, 1445972982}
OUT = Path(__file__).resolve().parents[1] / "src/games/tirana-environment/parkLakeSites.mjs"


def extract(path):
    with path.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != SOURCE:
            raise ValueError("This inventory requires the reviewed 12 December 2026 extract")
    data = {}
    for w in (osmium.FileProcessor(str(path)).with_locations()
              .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
              .with_filter(osmium.filter.TagFilter(("man_made", "pier"), ("natural", "wetland")))):
        if w.id not in PIERS | WETLANDS:
            continue
        if not w.is_closed() or len(w.nodes) < 4:
            raise ValueError(f"Open or incomplete outline {w.id}")
        ring = [[round((n.lon - 19.8188) * 111320 * math.cos(math.radians(41.3275)), 2),
                 round((41.3275 - n.lat) * 111320, 2)] for n in w.nodes]
        seasonal = ", seasonal:true" if w.tags.get("seasonal") == "yes" else ""
        points = json.dumps(ring[:-1], separators=(",", ":"))
        data[w.id] = f"  {{way:{w.id}{seasonal}, ring:{points}}},"
    lines = ["// © OpenStreetMap contributors, ODbL. Reviewed 12 Dec 2026 Albania extract.",
             "// Source ways in WORLD metres. Closing vertex omitted, source order preserved."]
    for name, ids in [("PIERS", PIERS), ("WETLANDS", WETLANDS)]:
        lines.append(f"export const {name} = [")
        lines.extend(data[i] for i in sorted(ids))
        lines.append("];")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = extract(args.pbf)
    if args.check:
        if OUT.read_text(encoding="utf-8") != output:
            raise SystemExit("Mapped pier or wetland outline changed")
        print("All six lake outlines match")
    else:
        OUT.write_text(output, encoding="utf-8")
