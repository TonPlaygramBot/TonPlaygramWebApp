"""Extract current street centre lines and surface tags from an offline Geofabrik PBF.

Coordinates use the same centimetre rounding and axis order as the shared world.
Node order is retained for left/right and incline tags.
"""
import gzip
import hashlib
import json
import math
import sys
import osmium

X_SCALE = 111320 * math.cos(math.radians(41.3275))
KEYS = ("name", "highway", "surface", "smoothness", "service", "footway",
        "sidewalk", "sidewalk:both", "sidewalk:left", "sidewalk:right",
        "sidewalk:both:surface", "sidewalk:left:surface", "sidewalk:right:surface",
        "sidewalk:surface", "tactile_paving", "incline", "layer", "bridge", "tunnel",
        "covered", "ford", "access", "motor_vehicle", "lanes", "area", "construction",
        "indoor", "level", "oneway")


def extract(path, out):
    source = (osmium.FileProcessor(path).with_locations()
              .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
              .with_filter(osmium.filter.KeyFilter("highway")))
    with open(path, "rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    date = source.header.get("osmosis_replication_timestamp")
    print(json.dumps(dict(sha256=digest, date=date)), file=out)
    for way in source:
        if len(way.nodes) < 2:
            continue
        points, intersects = [], False
        for n in way.nodes:
            if not n.location.valid():
                points.append(None)
                continue
            x = round((n.lon - 19.8188) * X_SCALE, 2)
            z = round((41.3275 - n.lat) * 111320, 2)
            if -5010 <= x <= 3610 and -3510 <= z <= 3110:
                intersects = True
            points.append([x, z, str(n.ref)])
        if intersects:
            print(json.dumps([str(way.id), way.version, {k: way.tags[k] for k in KEYS if k in way.tags},
                              points], ensure_ascii=False, separators=(",", ":")), file=out)


if __name__ == "__main__":
    with gzip.open(sys.argv[2], "wt", encoding="utf-8", compresslevel=2) as dest:
        extract(sys.argv[1], dest)
