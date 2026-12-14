"""Summarise segment checks within 500 m of named OSM places in the game.

Distances are from the source place node to the segment midpoint. The circles
overlap and are deliberately independent of administrative boundaries.
"""
from collections import Counter, defaultdict
import csv
import hashlib
import json
import sys

import osmium
from extract_street_segments import X_SCALE

PLACES = {"neighbourhood", "quarter", "suburb", "city", "village", "locality", "hamlet"}
RADIUS = 50000  # centimetres


def midpoint_index(audit):
    cells = defaultdict(list)

    def put(a, b, status):
        x, z = ((round(p * 100) + round(q * 100)) / 2 for p, q in zip(a, b))
        cells[x // RADIUS, z // RADIUS].append((x, z, status))

    for row in audit["report"]:
        put(row[0], row[1], "changed" if row[12] else row[5])
    for row in audit["sourceOnly"]:
        put(row[0], row[1], "only")
    return cells


def counts(cells, x, z):
    local = Counter(
        status
        for i in range(-1, 2) for j in range(-1, 2)
        for u, v, status in cells[x // RADIUS + i, z // RADIUS + j]
        if (x-u)**2 + (z-v)**2 <= RADIUS**2
    )
    checked = local.total() - local["only"]
    matched = local["matched"] + local["changed"]
    return checked, matched, local["changed"], checked - matched, local["only"]


def verify_places(pbf, report, csv_path):
    with open(report, encoding="utf-8") as stream:
        audit = json.load(stream)
    with open(pbf, "rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != audit["stats"]["sha256"]:
            raise ValueError("Street report and place nodes must use the same PBF")
    cells = midpoint_index(audit)
    source = (osmium.FileProcessor(pbf)
              .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE))
              .with_filter(osmium.filter.KeyFilter("place")))
    rows = []
    for node in source:
        if not node.location.valid() or node.tags["place"] not in PLACES:
            continue
        name = node.tags.get("name:sq") or node.tags.get("name")
        if not name:
            continue
        x = round((node.lon - 19.8188) * X_SCALE, 2)
        z = round((41.3275 - node.lat) * 111320, 2)
        if not (-5000 <= x <= 3600 and -3500 <= z <= 3100):
            continue
        if name.lstrip().startswith(("=", "+", "-", "@")):
            name = "'" + name
        rows.append([name, node.tags["place"], RADIUS // 100,
                     *counts(cells, round(x * 100), round(z * 100)),
                     f"https://www.openstreetmap.org/node/{node.id}/history/{node.version}",
                     f"© OpenStreetMap contributors · ODbL 1.0 · {audit['stats']['date'][:10]}. "
                     "Sipas mesit të segmentit. Zonat mund të mbivendosen."])
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["Zona (pikë OSM)", "Lloji sipas OSM", "Rrezja në metra", "Segmente në lojë",
                         "Përputhje", "Prej tyre materiale të rishikuara", "Për verifikim",
                         "Vetëm në burim", "Pika e referencës", "Shënim"])
        writer.writerows(sorted(rows, key=lambda row: row[0].lower()))


if __name__ == "__main__":
    verify_places(*sys.argv[1:])
